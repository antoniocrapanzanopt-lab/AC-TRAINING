import { supabase } from '../lib/supabase';
import { isCompletedSession } from './workoutProgressService';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'diamond';

export interface UnlockableBadge {
  id: string;
  title: string;
  description: string;
  tier: BadgeTier;
  bonusPoints: number;
  icon:
    | 'flame'
    | 'calendar'
    | 'shield'
    | 'dumbbell'
    | 'award'
    | 'crown'
    | 'message'
    | 'clipboard'
    | 'trophy'
    | 'sunrise'
    | 'weekend'
    | 'repeat'
    | 'camera'
    | 'target'
    | 'zap';
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
  progressLabel: string;
}

export interface AthleteAchievementsResult {
  athleteId: string;
  badges: UnlockableBadge[];
  unlockedCount: number;
  totalCount: number;
  bonusPoints: number;
  maxBonusPoints: number;
  totalCompletedSessions: number;
  consecutivePerfectWeeks: number;
  computedAt: string;
}

export const MAX_BADGE_BONUS_POINTS = 50;

const CACHE_TTL_MS = 5 * 60 * 1000;
const achievementsCache = new Map<string, { result: AthleteAchievementsResult; timestamp: number }>();
const inFlightAchievements = new Map<string, Promise<AthleteAchievementsResult>>();

export function getCachedAchievements(
  athleteId: string,
  targetSessionsPerWeek = 3
): AthleteAchievementsResult | null {
  const safeTarget = Math.max(1, Math.min(7, Math.round(targetSessionsPerWeek || 3)));
  const cached = achievementsCache.get(`${athleteId}::${safeTarget}`);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.result;
  }
  return null;
}

export function invalidateAchievementsCache(athleteId?: string) {
  if (athleteId) {
    achievementsCache.delete(athleteId);
    for (const key of Array.from(achievementsCache.keys())) {
      if (key.startsWith(`${athleteId}::`)) achievementsCache.delete(key);
    }
  } else {
    achievementsCache.clear();
  }
}

if (typeof window !== 'undefined') {
  const clear = () => invalidateAchievementsCache();
  window.addEventListener('athlete_workout_completed', clear);
}

/**
 * Converte una data ISO in una chiave settimanale ISO (lunedì della settimana: YYYY-MM-DD).
 */
function getWeekStartKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return '';
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() - day + 1);
  return utc.toISOString().slice(0, 10);
}

/**
 * Calcola il numero massimo di settimane consecutive che soddisfano una soglia minima.
 */
function computeMaxConsecutiveWeeks(
  weekCounts: Map<string, number>,
  minCountPerWeek: number
): number {
  const qualifiedWeeks = Array.from(weekCounts.entries())
    .filter(([, count]) => count >= minCountPerWeek)
    .map(([weekKey]) => weekKey)
    .sort();

  if (qualifiedWeeks.length === 0) return 0;

  let maxStreak = 1;
  let currentStreak = 1;

  for (let i = 1; i < qualifiedWeeks.length; i++) {
    const prev = new Date(`${qualifiedWeeks[i - 1]}T00:00:00Z`).getTime();
    const curr = new Date(`${qualifiedWeeks[i]}T00:00:00Z`).getTime();
    const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
    if (diffDays === 7) {
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 1;
    }
  }

  return maxStreak;
}

/**
 * Calcola il numero massimo di mesi di calendario consecutivi presenti in un Set di chiavi YYYY-MM.
 */
function computeMaxConsecutiveMonths(monthKeys: Set<string>): number {
  if (monthKeys.size === 0) return 0;
  const sortedIndices = Array.from(monthKeys)
    .map((key) => {
      const [y, m] = key.split('-').map(Number);
      if (!y || !m) return null;
      return y * 12 + (m - 1);
    })
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  if (sortedIndices.length === 0) return 0;

  let maxStreak = 1;
  let currentStreak = 1;

  for (let i = 1; i < sortedIndices.length; i++) {
    if (sortedIndices[i] === sortedIndices[i - 1] + 1) {
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else if (sortedIndices[i] !== sortedIndices[i - 1]) {
      currentStreak = 1;
    }
  }

  return maxStreak;
}

/**
 * Calcola il numero massimo di sedute consecutive con RPE o nota compilati.
 */
function computeMaxConsecutiveFeedbackSessions(
  sessions: { start_time: string; rpe?: number | null; notes?: string | null }[]
): number {
  const sorted = [...sessions].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  let maxStreak = 0;
  let currentStreak = 0;
  for (const s of sorted) {
    const hasFeedback =
      (s.rpe !== null && s.rpe !== undefined && Number(s.rpe) > 0) ||
      Boolean(s.notes && s.notes.trim().length >= 2);
    if (hasFeedback) {
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }
  return maxStreak;
}

/**
 * Calcola il numero massimo di sedute consecutive con almeno minSets serie registrate.
 */
function computeMaxConsecutiveHighLogSessions(
  sessions: { id: string; start_time: string }[],
  logsCountBySession: Map<string, number>,
  minSets = 8
): number {
  const sorted = [...sessions].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  let maxStreak = 0;
  let currentStreak = 0;
  for (const s of sorted) {
    if ((logsCountBySession.get(s.id) || 0) >= minSets) {
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }
  return maxStreak;
}

/**
 * Calcola tutti i badge di sblocco permanenti direttamente dai dati reali su Supabase.
 * Il bonus totale sommato al rango è sempre limitato a MAX_BADGE_BONUS_POINTS (+50 pt) -> scala 0–150.
 */
export async function fetchAthleteAchievements(
  athleteId: string,
  targetSessionsPerWeek = 3,
  forceRefresh = false
): Promise<AthleteAchievementsResult> {
  const safeTarget = Math.max(1, Math.min(7, Math.round(targetSessionsPerWeek || 3)));
  const cacheKey = `${athleteId}::${safeTarget}`;

  if (!athleteId) {
    return {
      athleteId: 'unknown',
      badges: [],
      unlockedCount: 0,
      totalCount: 0,
      bonusPoints: 0,
      maxBonusPoints: MAX_BADGE_BONUS_POINTS,
      totalCompletedSessions: 0,
      consecutivePerfectWeeks: 0,
      computedAt: new Date().toISOString(),
    };
  }

  if (!forceRefresh) {
    const cached = achievementsCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.result;
    }
  }

  // Deduplica richieste identiche già in volo
  if (!forceRefresh && inFlightAchievements.has(cacheKey)) {
    return inFlightAchievements.get(cacheKey)!;
  }

  const fetchPromise = (async (): Promise<AthleteAchievementsResult> => {
  try {
    const twentyEightDaysAgo = new Date();
    twentyEightDaysAgo.setDate(twentyEightDaysAgo.getDate() - 28);
    const dateLimitDay = twentyEightDaysAgo.toISOString().slice(0, 10);

    const [sessionsRes, metricsRes, maxLiftsRes, photosRes] = await Promise.all([
      supabase
        .from('workout_sessions')
        .select('id, status, start_time, end_time, rpe, notes')
        .eq('athlete_id', athleteId)
        .order('start_time', { ascending: false })
        .limit(1100),
      supabase
        .from('athlete_metrics')
        .select('id, date, weight_kg, waist_cm, hips_cm')
        .eq('athlete_id', athleteId)
        .order('date', { ascending: false })
        .limit(600),
      supabase
        .from('athlete_max_lifts')
        .select('id')
        .eq('athlete_id', athleteId)
        .limit(1),
      supabase
        .from('athlete_progress_photos')
        .select('id')
        .eq('athlete_id', athleteId)
        .limit(1),
    ]);

    const completedSessions = (sessionsRes.data || []).filter((s) => isCompletedSession(s));
    const totalCompleted = completedSessions.length;

    // Conta serie per sessione solo se possibile raggiungere Precisione Totale (>=10 sedute)
    // e solo sulle ultime 15 sedute completate (4x più leggero rispetto a 60)
    const logsCountBySession = new Map<string, number>();
    if (totalCompleted >= 10) {
      const recentSessionIds = completedSessions.slice(0, 15).map((s) => s.id);
      const { data: logsData } = await supabase
        .from('exercise_logs')
        .select('session_id')
        .in('session_id', recentSessionIds);
      if (logsData) {
        for (const row of logsData) {
          logsCountBySession.set(row.session_id, (logsCountBySession.get(row.session_id) || 0) + 1);
        }
      }
    }

    // Raggruppa allenamenti per settimana, mattina presto e weekend
    const weekCounts = new Map<string, number>();
    let earlyBirdCount = 0;
    let weekendCount = 0;

    for (const s of completedSessions) {
      const key = getWeekStartKey(s.start_time);
      if (key) {
        weekCounts.set(key, (weekCounts.get(key) || 0) + 1);
      }
      const d = new Date(s.start_time);
      if (!isNaN(d.getTime())) {
        if (d.getHours() < 9) earlyBirdCount += 1;
        const day = d.getDay();
        if (day === 0 || day === 6) weekendCount += 1;
      }
    }

    // Analisi metriche: peso >= 3x/settimana (deduplicato per giorno) e circonferenze vita/fianchi per mese
    const allMetrics = metricsRes.data || [];
    const hasRecentCheckin = allMetrics.some((m) => m.date >= dateLimitDay);

    const weightDaysByWeek = new Map<string, Set<string>>();
    const circMonths = new Set<string>();

    for (const m of allMetrics) {
      const dateStr = (m.date || '').slice(0, 10);
      if (!dateStr) continue;

      if (m.weight_kg !== null && m.weight_kg !== undefined && Number(m.weight_kg) > 0) {
        const wk = getWeekStartKey(`${dateStr}T12:00:00Z`);
        if (wk) {
          const daysSet = weightDaysByWeek.get(wk) || new Set<string>();
          daysSet.add(dateStr);
          weightDaysByWeek.set(wk, daysSet);
        }
      }

      const hasWaist = m.waist_cm !== null && m.waist_cm !== undefined && Number(m.waist_cm) > 0;
      const hasHips = m.hips_cm !== null && m.hips_cm !== undefined && Number(m.hips_cm) > 0;
      if (hasWaist || hasHips) {
        circMonths.add(dateStr.slice(0, 7)); // YYYY-MM
      }
    }

    const weightCountsByWeek = new Map<string, number>();
    weightDaysByWeek.forEach((daysSet, wk) => {
      weightCountsByWeek.set(wk, daysSet.size);
    });

    const maxWeightWeeks3x = computeMaxConsecutiveWeeks(weightCountsByWeek, 3);
    const maxCircMonths = computeMaxConsecutiveMonths(circMonths);

    const consecutivePerfectWeeks = computeMaxConsecutiveWeeks(weekCounts, safeTarget);
    const maxFeedbackStreak = computeMaxConsecutiveFeedbackSessions(completedSessions);
    const maxPrecisionStreak = computeMaxConsecutiveHighLogSessions(completedSessions, logsCountBySession, 8);
    const hasRecordedMaxLift = Boolean(maxLiftsRes.data && maxLiftsRes.data.length > 0);
    const hasProgressPhoto = Boolean(photosRes.data && photosRes.data.length > 0);

    const badges: UnlockableBadge[] = [
      // ─── BRONZO (+1 pt ciascuno · 6×1 = 6 pt) ───
      {
        id: 'first_flame',
        title: 'Prima Fiamma',
        description: 'Completa il tuo primo allenamento registrato.',
        tier: 'bronze',
        bonusPoints: 1,
        icon: 'flame',
        unlocked: totalCompleted >= 1,
        progressCurrent: Math.min(1, totalCompleted),
        progressTarget: 1,
        progressLabel: totalCompleted >= 1 ? 'Preso' : `${totalCompleted}/1`,
      },
      {
        id: 'club_10',
        title: 'Club 10',
        description: 'Raggiungi 10 allenamenti completati.',
        tier: 'bronze',
        bonusPoints: 1,
        icon: 'dumbbell',
        unlocked: totalCompleted >= 10,
        progressCurrent: Math.min(10, totalCompleted),
        progressTarget: 10,
        progressLabel: totalCompleted >= 10 ? 'Preso' : `${totalCompleted}/10`,
      },
      {
        id: 'checkin_punctual',
        title: 'Check-in Puntuale',
        description: 'Registra peso o misure negli ultimi 28 giorni.',
        tier: 'bronze',
        bonusPoints: 1,
        icon: 'clipboard',
        unlocked: hasRecentCheckin,
        progressCurrent: hasRecentCheckin ? 1 : 0,
        progressTarget: 1,
        progressLabel: hasRecentCheckin ? 'Preso' : '0/1',
      },
      {
        id: 'early_bird',
        title: 'Mattiniero',
        description: 'Completa 3 allenamenti iniziati prima delle 09:00.',
        tier: 'bronze',
        bonusPoints: 1,
        icon: 'sunrise',
        unlocked: earlyBirdCount >= 3,
        progressCurrent: Math.min(3, earlyBirdCount),
        progressTarget: 3,
        progressLabel: earlyBirdCount >= 3 ? 'Preso' : `${earlyBirdCount}/3`,
      },
      {
        id: 'weekend_warrior',
        title: 'Guerriero Weekend',
        description: 'Completa 4 allenamenti di sabato o domenica.',
        tier: 'bronze',
        bonusPoints: 1,
        icon: 'weekend',
        unlocked: weekendCount >= 4,
        progressCurrent: Math.min(4, weekendCount),
        progressTarget: 4,
        progressLabel: weekendCount >= 4 ? 'Preso' : `${weekendCount}/4`,
      },
      {
        id: 'circ_1m',
        title: 'Circonferenze 1 Mese',
        description: 'Registra vita o fianchi per 1 mese.',
        tier: 'bronze',
        bonusPoints: 1,
        icon: 'clipboard',
        unlocked: maxCircMonths >= 1,
        progressCurrent: Math.min(1, maxCircMonths),
        progressTarget: 1,
        progressLabel: maxCircMonths >= 1 ? 'Preso' : `${maxCircMonths}/1 mese`,
      },

      // ─── ARGENTO (+1 pt ciascuno · 7×1 = 7 pt) ───
      {
        id: 'perfect_week',
        title: 'Settimana Perfetta',
        description: `Raggiungi il target di ${safeTarget} sedute in una settimana.`,
        tier: 'silver',
        bonusPoints: 1,
        icon: 'calendar',
        unlocked: consecutivePerfectWeeks >= 1,
        progressCurrent: Math.min(1, consecutivePerfectWeeks),
        progressTarget: 1,
        progressLabel: consecutivePerfectWeeks >= 1 ? 'Preso' : '0/1 sett.',
      },
      {
        id: 'double_consistency',
        title: 'Costanza Doppia',
        description: `Rispetta il target di ${safeTarget} sedute/sett. per 2 settimane di fila.`,
        tier: 'silver',
        bonusPoints: 1,
        icon: 'repeat',
        unlocked: consecutivePerfectWeeks >= 2,
        progressCurrent: Math.min(2, consecutivePerfectWeeks),
        progressTarget: 2,
        progressLabel: consecutivePerfectWeeks >= 2 ? 'Preso' : `${consecutivePerfectWeeks}/2 sett.`,
      },
      {
        id: 'club_25',
        title: 'Club 25',
        description: 'Raggiungi 25 allenamenti completati.',
        tier: 'silver',
        bonusPoints: 1,
        icon: 'award',
        unlocked: totalCompleted >= 25,
        progressCurrent: Math.min(25, totalCompleted),
        progressTarget: 25,
        progressLabel: totalCompleted >= 25 ? 'Preso' : `${totalCompleted}/25`,
      },
      {
        id: 'athlete_voice',
        title: 'Voce dell\'Atleta',
        description: 'Lascia RPE o note per 5 allenamenti consecutivi.',
        tier: 'silver',
        bonusPoints: 1,
        icon: 'message',
        unlocked: maxFeedbackStreak >= 5,
        progressCurrent: Math.min(5, maxFeedbackStreak),
        progressTarget: 5,
        progressLabel: maxFeedbackStreak >= 5 ? 'Preso' : `${maxFeedbackStreak}/5`,
      },
      {
        id: 'progress_shot',
        title: 'Scatto di Progresso',
        description: 'Carica almeno 1 foto progresso nel tuo profilo.',
        tier: 'silver',
        bonusPoints: 1,
        icon: 'camera',
        unlocked: hasProgressPhoto,
        progressCurrent: hasProgressPhoto ? 1 : 0,
        progressTarget: 1,
        progressLabel: hasProgressPhoto ? 'Preso' : '0/1',
      },
      {
        id: 'weight_1m',
        title: 'Peso Costante 1 Mese',
        description: 'Registra il peso almeno 3 volte/sett. per 1 mese (4 sett. di fila).',
        tier: 'silver',
        bonusPoints: 1,
        icon: 'clipboard',
        unlocked: maxWeightWeeks3x >= 4,
        progressCurrent: Math.min(4, maxWeightWeeks3x),
        progressTarget: 4,
        progressLabel: maxWeightWeeks3x >= 4 ? 'Preso' : `${maxWeightWeeks3x}/4 sett.`,
      },
      {
        id: 'circ_3m',
        title: 'Circonferenze 3 Mesi',
        description: 'Registra vita o fianchi per 3 mesi consecutivi.',
        tier: 'silver',
        bonusPoints: 1,
        icon: 'clipboard',
        unlocked: maxCircMonths >= 3,
        progressCurrent: Math.min(3, maxCircMonths),
        progressTarget: 3,
        progressLabel: maxCircMonths >= 3 ? 'Preso' : `${maxCircMonths}/3 mesi`,
      },

      // ─── ORO (+2 pt ciascuno · 6×2 = 12 pt) ───
      {
        id: 'iron_month',
        title: 'Mese di Ferro',
        description: `Mantieni il target di ${safeTarget} sedute/sett. per 4 settimane di fila.`,
        tier: 'gold',
        bonusPoints: 2,
        icon: 'shield',
        unlocked: consecutivePerfectWeeks >= 4,
        progressCurrent: Math.min(4, consecutivePerfectWeeks),
        progressTarget: 4,
        progressLabel: consecutivePerfectWeeks >= 4 ? 'Preso' : `${consecutivePerfectWeeks}/4 sett.`,
      },
      {
        id: 'club_50',
        title: 'Club 50',
        description: 'Raggiungi 50 allenamenti completati.',
        tier: 'gold',
        bonusPoints: 2,
        icon: 'trophy',
        unlocked: totalCompleted >= 50,
        progressCurrent: Math.min(50, totalCompleted),
        progressTarget: 50,
        progressLabel: totalCompleted >= 50 ? 'Preso' : `${totalCompleted}/50`,
      },
      {
        id: 'strength_rising',
        title: 'Forza in Crescita',
        description: 'Registra almeno un massimale/record nella sezione 1RM.',
        tier: 'gold',
        bonusPoints: 2,
        icon: 'zap',
        unlocked: hasRecordedMaxLift,
        progressCurrent: hasRecordedMaxLift ? 1 : 0,
        progressTarget: 1,
        progressLabel: hasRecordedMaxLift ? 'Preso' : '0/1',
      },
      {
        id: 'total_precision',
        title: 'Precisione Totale',
        description: '10 sedute consecutive con almeno 8 serie registrate.',
        tier: 'gold',
        bonusPoints: 2,
        icon: 'target',
        unlocked: maxPrecisionStreak >= 10,
        progressCurrent: Math.min(10, maxPrecisionStreak),
        progressTarget: 10,
        progressLabel: maxPrecisionStreak >= 10 ? 'Preso' : `${maxPrecisionStreak}/10`,
      },
      {
        id: 'weight_3m',
        title: 'Peso Costante 3 Mesi',
        description: 'Registra il peso almeno 3 volte/sett. per 3 mesi (12 sett. di fila).',
        tier: 'gold',
        bonusPoints: 2,
        icon: 'clipboard',
        unlocked: maxWeightWeeks3x >= 12,
        progressCurrent: Math.min(12, maxWeightWeeks3x),
        progressTarget: 12,
        progressLabel: maxWeightWeeks3x >= 12 ? 'Preso' : `${maxWeightWeeks3x}/12 sett.`,
      },
      {
        id: 'circ_6m',
        title: 'Circonferenze 6 Mesi',
        description: 'Registra vita o fianchi per 6 mesi consecutivi.',
        tier: 'gold',
        bonusPoints: 2,
        icon: 'clipboard',
        unlocked: maxCircMonths >= 6,
        progressCurrent: Math.min(6, maxCircMonths),
        progressTarget: 6,
        progressLabel: maxCircMonths >= 6 ? 'Preso' : `${maxCircMonths}/6 mesi`,
      },

      // ─── DIAMANTE (5×2 + 5×3 = 25 pt · TOTALE ESATTO = 50 pt) ───
      {
        id: 'club_100',
        title: 'Club 100',
        description: 'Raggiungi il traguardo leggendario di 100 allenamenti.',
        tier: 'diamond',
        bonusPoints: 2,
        icon: 'crown',
        unlocked: totalCompleted >= 100,
        progressCurrent: Math.min(100, totalCompleted),
        progressTarget: 100,
        progressLabel: totalCompleted >= 100 ? 'Preso' : `${totalCompleted}/100`,
      },
      {
        id: 'club_500',
        title: 'Club 500',
        description: 'Raggiungi 500 allenamenti completati.',
        tier: 'diamond',
        bonusPoints: 3,
        icon: 'crown',
        unlocked: totalCompleted >= 500,
        progressCurrent: Math.min(500, totalCompleted),
        progressTarget: 500,
        progressLabel: totalCompleted >= 500 ? 'Preso' : `${totalCompleted}/500`,
      },
      {
        id: 'club_1000',
        title: 'Club 1000',
        description: 'Traguardo mitico: 1000 allenamenti completati.',
        tier: 'diamond',
        bonusPoints: 3,
        icon: 'crown',
        unlocked: totalCompleted >= 1000,
        progressCurrent: Math.min(1000, totalCompleted),
        progressTarget: 1000,
        progressLabel: totalCompleted >= 1000 ? 'Preso' : `${totalCompleted}/1000`,
      },
      {
        id: 'unstoppable_8w',
        title: 'Inarrestabile',
        description: `Rispetta il target di ${safeTarget} sedute/sett. per 8 settimane di fila.`,
        tier: 'diamond',
        bonusPoints: 2,
        icon: 'flame',
        unlocked: consecutivePerfectWeeks >= 8,
        progressCurrent: Math.min(8, consecutivePerfectWeeks),
        progressTarget: 8,
        progressLabel: consecutivePerfectWeeks >= 8 ? 'Preso' : `${consecutivePerfectWeeks}/8 sett.`,
      },
      {
        id: 'iron_3m',
        title: 'Mese di Ferro · 3 Mesi',
        description: `Target di ${safeTarget} sedute/sett. rispettato per 12 settimane di fila.`,
        tier: 'diamond',
        bonusPoints: 2,
        icon: 'shield',
        unlocked: consecutivePerfectWeeks >= 12,
        progressCurrent: Math.min(12, consecutivePerfectWeeks),
        progressTarget: 12,
        progressLabel: consecutivePerfectWeeks >= 12 ? 'Preso' : `${consecutivePerfectWeeks}/12 sett.`,
      },
      {
        id: 'iron_6m',
        title: 'Mese di Ferro · 6 Mesi',
        description: `Target di ${safeTarget} sedute/sett. rispettato per 24 settimane di fila.`,
        tier: 'diamond',
        bonusPoints: 3,
        icon: 'shield',
        unlocked: consecutivePerfectWeeks >= 24,
        progressCurrent: Math.min(24, consecutivePerfectWeeks),
        progressTarget: 24,
        progressLabel: consecutivePerfectWeeks >= 24 ? 'Preso' : `${consecutivePerfectWeeks}/24 sett.`,
      },
      {
        id: 'iron_12m',
        title: 'Mese di Ferro · 12 Mesi',
        description: `Target di ${safeTarget} sedute/sett. rispettato per 48 settimane di fila.`,
        tier: 'diamond',
        bonusPoints: 3,
        icon: 'shield',
        unlocked: consecutivePerfectWeeks >= 48,
        progressCurrent: Math.min(48, consecutivePerfectWeeks),
        progressTarget: 48,
        progressLabel: consecutivePerfectWeeks >= 48 ? 'Preso' : `${consecutivePerfectWeeks}/48 sett.`,
      },
      {
        id: 'weight_6m',
        title: 'Peso Costante 6 Mesi',
        description: 'Registra il peso almeno 3 volte/sett. per 6 mesi (24 sett. di fila).',
        tier: 'diamond',
        bonusPoints: 2,
        icon: 'clipboard',
        unlocked: maxWeightWeeks3x >= 24,
        progressCurrent: Math.min(24, maxWeightWeeks3x),
        progressTarget: 24,
        progressLabel: maxWeightWeeks3x >= 24 ? 'Preso' : `${maxWeightWeeks3x}/24 sett.`,
      },
      {
        id: 'weight_12m',
        title: 'Peso Costante 12 Mesi',
        description: 'Registra il peso almeno 3 volte/sett. per 12 mesi (48 sett. di fila).',
        tier: 'diamond',
        bonusPoints: 3,
        icon: 'clipboard',
        unlocked: maxWeightWeeks3x >= 48,
        progressCurrent: Math.min(48, maxWeightWeeks3x),
        progressTarget: 48,
        progressLabel: maxWeightWeeks3x >= 48 ? 'Preso' : `${maxWeightWeeks3x}/48 sett.`,
      },
      {
        id: 'circ_12m',
        title: 'Circonferenze 12 Mesi',
        description: 'Registra vita o fianchi per 12 mesi consecutivi.',
        tier: 'diamond',
        bonusPoints: 2,
        icon: 'clipboard',
        unlocked: maxCircMonths >= 12,
        progressCurrent: Math.min(12, maxCircMonths),
        progressTarget: 12,
        progressLabel: maxCircMonths >= 12 ? 'Preso' : `${maxCircMonths}/12 mesi`,
      },
    ];

    const bonusPoints = Math.min(
      MAX_BADGE_BONUS_POINTS,
      badges.filter((b) => b.unlocked).reduce((acc, b) => acc + b.bonusPoints, 0)
    );

    const result: AthleteAchievementsResult = {
      athleteId,
      badges,
      unlockedCount: badges.filter((b) => b.unlocked).length,
      totalCount: badges.length,
      bonusPoints,
      maxBonusPoints: MAX_BADGE_BONUS_POINTS,
      totalCompletedSessions: totalCompleted,
      consecutivePerfectWeeks,
      computedAt: new Date().toISOString(),
    };

    achievementsCache.set(cacheKey, { result, timestamp: Date.now() });
    return result;
  } catch (err) {
    console.error('[achievementsService] Errore calcolo badge:', err);
    return {
      athleteId,
      badges: [],
      unlockedCount: 0,
      totalCount: 0,
      bonusPoints: 0,
      maxBonusPoints: MAX_BADGE_BONUS_POINTS,
      totalCompletedSessions: 0,
      consecutivePerfectWeeks: 0,
      computedAt: new Date().toISOString(),
    };
  } finally {
    inFlightAchievements.delete(cacheKey);
  }
  })();

  inFlightAchievements.set(cacheKey, fetchPromise);
  return fetchPromise;
}
