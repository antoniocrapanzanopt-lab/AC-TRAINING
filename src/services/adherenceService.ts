import { supabase } from '../lib/supabase';
import { getAdherenceRank } from '../utils/adherenceRanks';
import { isCompletedSession } from './workoutProgressService';

export interface AdherencePillar {
  name: string;
  weightPercent: number;
  score: number; // 0 - 100
  label: string;
  detail: string;
}

export interface AdherenceScoreResult {
  athleteId: string;
  score: number; // 0 - 100
  level: 'optimal' | 'good' | 'attention' | 'critical';
  label: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  message: string;
  periodLabel: string; // 'Ultimi 28 giorni'
  targetSessionsPerWeek: number;
  splitDaysCount: number;
  isTargetConfigured: boolean;
  isCalibrating: boolean;
  pillars: {
    workouts: AdherencePillar;
    sets: AdherencePillar;
    feedback: AdherencePillar;
    checkins: AdherencePillar;
  };
  stats: {
    totalWorkoutsPrescribed: number;
    totalWorkoutsCompleted: number;
    totalWorkoutsSkippedMotivated: number;
    totalSetsPrescribed: number;
    totalSetsLogged: number;
    totalSetsWithFeedback: number;
    hasCheckinCompleted: boolean;
  };
  debug?: {
    resolvedAthleteIds: string[];
    sessionsFound: number;
    logsFound: number;
    onboardingStatus: string;
    workoutScore: number;
    setsScore: number;
    feedbackScore: number;
    checkinScore: number;
    finalFormula: string;
  };
  calculatedAt: string;
}

export interface AdherenceInputs {
  athleteId: string;
  totalPrescribedSessions: number;
  completedSessions: number;
  skippedWithReasonSessions: number;
  totalPrescribedSets: number;
  loggedSets: number;
  weightedFeedbackPoints: number; // 0..loggedSets (0.6 per session RPE, 1.0 per note/log feedback)
  hasCompletedCheckinOrOnboarding: boolean;
  targetSessionsPerWeek?: number;
  splitDaysCount?: number;
  isTargetConfigured?: boolean;
  isCalibrating?: boolean;
  checkinDetailLabel?: string;
  debugMeta?: {
    resolvedAthleteIds: string[];
    sessionsFound: number;
    logsFound: number;
    onboardingStatus: string;
  };
}

interface AssignedWorkoutExerciseRow {
  id?: string;
  sets?: number | null;
  day_name?: string | null;
  week_number?: number | null;
}

interface AssignedWorkoutRow {
  id: string;
  athlete_id: string;
  workout_id: string;
  is_active: boolean;
  target_sessions_per_week?: number | null;
  workouts?: {
    title?: string;
    total_weeks?: number;
    workout_exercises?: AssignedWorkoutExerciseRow[];
  } | null;
}

interface SessionRow {
  id: string;
  athlete_id: string;
  status?: string | null;
  skip_reason?: string | null;
  start_time: string;
  end_time?: string | null;
  rpe?: number | null;
  notes?: string | null;
  day_name?: string | null;
  week_number?: number | null;
}

// ─── CACHE IN MEMORIA & IN-FLIGHT DEDUPING ────────────────────────────────────
// Nessun dato atleta salvato in localStorage (in linea con AGENTS.md).
const CACHE_TTL_MS = 90 * 1000; // 90 secondi
const adherenceMemoryCache = new Map<string, { result: AdherenceScoreResult; timestamp: number }>();
const inFlightRequests = new Map<string, Promise<AdherenceScoreResult>>();

// Rileva se la migration target_sessions_per_week è stata applicata sul DB corrente
let targetColumnSupported: boolean | null = null;

/**
 * Invalida la cache in memoria per uno o tutti gli atleti.
 */
export function invalidateAdherenceCache(athleteId?: string) {
  if (athleteId) {
    adherenceMemoryCache.delete(athleteId);
  } else {
    adherenceMemoryCache.clear();
  }
}

// Ascolta eventi globali per invalidare automaticamente la cache
if (typeof window !== 'undefined') {
  const clearOnEvent = () => invalidateAdherenceCache();
  window.addEventListener('athlete_workout_completed', clearOnEvent);
  window.addEventListener('athlete_workout_skipped', clearOnEvent);
  window.addEventListener('pending_sync_queue_updated', clearOnEvent);
}

/**
 * Determina la frequenza settimanale target:
 * 1) Valore esplicito impostato dal Coach (target_sessions_per_week: 1..7)
 * 2) Altrimenti numero giorni unici della scheda se ≤ 4
 * 3) Per split da 5–6+ giorni senza target esplicito: fallback conservativo a 4×/sett
 *    per non penalizzare gli atleti che ruotano la scheda su 3–4 sedute settimanali.
 */
function resolveWeeklyTarget(
  explicitTarget: number | null | undefined,
  splitDaysCount: number
): { targetPerWeek: number; isConfigured: boolean } {
  if (
    typeof explicitTarget === 'number' &&
    Number.isFinite(explicitTarget) &&
    explicitTarget >= 1 &&
    explicitTarget <= 7
  ) {
    return { targetPerWeek: Math.round(explicitTarget), isConfigured: true };
  }
  if (splitDaysCount <= 0) {
    return { targetPerWeek: 3, isConfigured: false };
  }
  if (splitDaysCount <= 4) {
    return { targetPerWeek: splitDaysCount, isConfigured: false };
  }
  return { targetPerWeek: 4, isConfigured: false };
}

/**
 * Estrae le metriche strutturali di una scheda assegnata:
 * numero giorni unici e mappa delle serie prescritte per singolo giorno/settimana.
 */
function extractWorkoutStructure(exercises: AssignedWorkoutExerciseRow[] | undefined) {
  const safeExercises = exercises || [];
  const uniqueDays = new Set<string>();
  const setsByWeekDay = new Map<string, number>();
  const setsByDayMax = new Map<string, number>();

  for (const ex of safeExercises) {
    const day = (ex.day_name || 'Giorno A').trim();
    const week = ex.week_number || 1;
    const setsCount = Math.max(0, Number(ex.sets) || 0);

    uniqueDays.add(day);
    const weekDayKey = `${week}::${day.toLowerCase()}`;
    setsByWeekDay.set(weekDayKey, (setsByWeekDay.get(weekDayKey) || 0) + setsCount);
  }

  // Per ogni giorno calcola il totale di riferimento (prima settimana o media arrotondata)
  setsByWeekDay.forEach((totalSets, key) => {
    const [, dayLower] = key.split('::');
    if (!setsByDayMax.has(dayLower) || totalSets > (setsByDayMax.get(dayLower) || 0)) {
      setsByDayMax.set(dayLower, totalSets);
    }
  });

  const dayTotals = Array.from(setsByDayMax.values()).filter((v) => v > 0);
  const avgSetsPerSession =
    dayTotals.length > 0
      ? Math.max(1, Math.round(dayTotals.reduce((acc, v) => acc + v, 0) / dayTotals.length))
      : 12;

  return {
    splitDaysCount: uniqueDays.size,
    setsByWeekDay,
    setsByDayMax,
    avgSetsPerSession,
  };
}

/**
 * Calcola le serie effettivamente prescritte per una lista di sessioni reali,
 * basandosi sul giorno/settimana effettivamente svolto dall'atleta.
 */
function computePrescribedSetsForSessions(
  sessions: SessionRow[],
  structure: ReturnType<typeof extractWorkoutStructure>
): number {
  const completed = sessions.filter((s) => isCompletedSession(s));
  if (completed.length === 0) return 0;

  let total = 0;
  for (const s of completed) {
    const dayLower = (s.day_name || '').trim().toLowerCase();
    const weekNum = s.week_number || 1;
    const weekDaySets = dayLower ? structure.setsByWeekDay.get(`${weekNum}::${dayLower}`) : undefined;
    const dayFallbackSets = dayLower ? structure.setsByDayMax.get(dayLower) : undefined;
    total += weekDaySets && weekDaySets > 0
      ? weekDaySets
      : dayFallbackSets && dayFallbackSets > 0
      ? dayFallbackSets
      : structure.avgSetsPerSession;
  }

  return Math.max(1, total);
}

/**
 * Calcola il punteggio di feedback pesato (0..loggedSets):
 * - Nota per singola serie: 1.0 (feedback pieno)
 * - Nota di sessione significativa (≥ 2 caratteri): 1.0
 * - Solo RPE di sessione (> 0): 0.7 (incoraggia anche note sintetiche)
 */
function computeFeedbackScoreInputs(
  sessions: SessionRow[],
  logs: { session_id: string; notes?: string | null }[]
): { loggedSets: number; weightedFeedbackPoints: number } {
  const loggedSets = logs.length;
  if (loggedSets === 0) {
    return { loggedSets: 0, weightedFeedbackPoints: 0 };
  }

  const sessionWeightMap = new Map<string, number>();
  for (const s of sessions) {
    const hasMeaningfulNote = Boolean(s.notes && s.notes.trim().length >= 2);
    const hasRpe = s.rpe !== null && s.rpe !== undefined && Number(s.rpe) > 0;
    if (hasMeaningfulNote) {
      sessionWeightMap.set(s.id, 1.0);
    } else if (hasRpe) {
      sessionWeightMap.set(s.id, 0.7);
    } else {
      sessionWeightMap.set(s.id, 0);
    }
  }

  let weighted = 0;
  for (const l of logs) {
    const hasLogNote = Boolean(l.notes && l.notes.trim().length >= 2);
    if (hasLogNote) {
      weighted += 1.0;
    } else {
      weighted += sessionWeightMap.get(l.session_id) || 0;
    }
  }

  return { loggedSets, weightedFeedbackPoints: weighted };
}

/**
 * Aggiorna la frequenza target settimanale (1-7) per una scheda assegnata.
 * Ritorna { ok, needsMigration? } in modo sicuro.
 */
export async function updateAssignedWorkoutTargetFrequency(
  assignmentId: string,
  targetSessionsPerWeek: number | null,
  athleteId?: string
): Promise<{ ok: boolean; needsMigration?: boolean; error?: string }> {
  try {
    const sanitized =
      targetSessionsPerWeek === null
        ? null
        : Math.min(7, Math.max(1, Math.round(targetSessionsPerWeek)));

    const { error } = await supabase
      .from('athlete_assigned_workouts')
      .update({ target_sessions_per_week: sanitized })
      .eq('id', assignmentId);

    if (error) {
      const msg = error.message || '';
      if (msg.toLowerCase().includes('target_sessions_per_week') || error.code === '42703') {
        targetColumnSupported = false;
        return {
          ok: false,
          needsMigration: true,
          error: 'Esegui prima la migration 20270102_adherence_target_frequency.sql su Supabase.',
        };
      }
      return { ok: false, error: msg };
    }

    targetColumnSupported = true;
    invalidateAdherenceCache(athleteId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Errore imprevisto' };
  }
}

/**
 * Calcola l'Indice Aderenza deterministico (0-100).
 * FORMULA UFFICIALE:
 * - 40% Costanza Sedute (su target settimanale reale × 4 settimane)
 * - 30% Compilazione Serie (sulle serie reali dei giorni effettivamente svolti)
 * - 20% Feedback & RPE (note per serie/sessione e RPE)
 * - 10% Check-in Periodico (ultimi 28 giorni)
 */
export function computeAdherenceScore(inputs: AdherenceInputs): AdherenceScoreResult {
  const {
    athleteId,
    totalPrescribedSessions,
    completedSessions,
    skippedWithReasonSessions,
    totalPrescribedSets,
    loggedSets,
    weightedFeedbackPoints,
    hasCompletedCheckinOrOnboarding,
    targetSessionsPerWeek = 3,
    splitDaysCount = targetSessionsPerWeek,
    isTargetConfigured = false,
    isCalibrating = false,
    checkinDetailLabel,
    debugMeta,
  } = inputs;

  // 1. Pilastro Sedute (40%)
  const effectivePrescribed = Math.max(1, totalPrescribedSessions);
  const effectiveCompleted = completedSessions + skippedWithReasonSessions * 0.5;
  const workoutScore = Math.min(100, Math.max(0, Math.round((effectiveCompleted / effectivePrescribed) * 100)));

  // 2. Pilastro Compilazione Serie (30%)
  // Se l'atleta non ha ancora svolto sedute, il punteggio serie è 0 (evita falsi positivi).
  const effectiveSetsPrescribed = completedSessions > 0 ? Math.max(1, totalPrescribedSets) : Math.max(1, totalPrescribedSets);
  const setsScore =
    completedSessions === 0 && loggedSets === 0
      ? 0
      : Math.min(100, Math.max(0, Math.round((loggedSets / effectiveSetsPrescribed) * 100)));

  // 3. Pilastro Feedback & RPE (20%)
  let feedbackScore = 0;
  if (loggedSets > 0) {
    feedbackScore = Math.min(100, Math.max(0, Math.round((weightedFeedbackPoints / loggedSets) * 100)));
  }

  // 4. Pilastro Check-in Periodico (10%)
  const checkinScore = hasCompletedCheckinOrOnboarding ? 100 : 0;

  // Score finale unificato
  const rawWeighted = workoutScore * 0.40 + setsScore * 0.30 + feedbackScore * 0.20 + checkinScore * 0.10;
  const totalScore = Math.min(100, Math.max(0, Math.round(rawWeighted)));

  const rankResult = getAdherenceRank(totalScore);
  const rankName = isCalibrating ? 'In avvio' : (rankResult.rank?.name || 'Iniziato');

  // Palette unificata in tutta l'app (coerente con AthleteAdherenceCard)
  let level: AdherenceScoreResult['level'] = 'optimal';
  let colorClass = 'text-emerald-400';
  let bgClass = 'bg-emerald-500/15';
  let borderClass = 'border-emerald-500/30';
  let message = 'Eccellenza assoluta! Stai guidando il percorso ai vertici dell\'aderenza.';

  if (isCalibrating) {
    level = 'attention';
    colorClass = 'text-cyan-400';
    bgClass = 'bg-cyan-500/15';
    borderClass = 'border-cyan-500/30';
    message = 'Prime sedute in corso: completa la prima settimana per calibrare il tuo grado!';
  } else if (totalScore < 50) {
    level = 'critical';
    colorClass = 'text-rose-400';
    bgClass = 'bg-rose-500/15';
    borderClass = 'border-rose-500/30';
    message = 'Ogni seduta conta: riprendi il ritmo e confrontati con il tuo coach per salire di grado!';
  } else if (totalScore < 75) {
    level = 'attention';
    colorClass = 'text-amber-400';
    bgClass = 'bg-amber-500/15';
    borderClass = 'border-amber-500/30';
    message = 'Buona base di lavoro: con un po\' di regolarità in più sbloccherai il prossimo grado!';
  } else if (totalScore < 90) {
    level = 'good';
    colorClass = 'text-cyan-400';
    bgClass = 'bg-cyan-500/15';
    borderClass = 'border-cyan-500/30';
    message = 'Prestazioni solide! Continua a registrare carichi e feedback per puntare all\'eccellenza.';
  }

  const rotationSuffix =
    splitDaysCount > targetSessionsPerWeek
      ? ` · rotazione ${splitDaysCount} gg`
      : '';

  const workoutsDetail =
    skippedWithReasonSessions > 0
      ? `${skippedWithReasonSessions} motivate · Target ${targetSessionsPerWeek}×/sett${rotationSuffix}`
      : `Target ${targetSessionsPerWeek}×/sett${rotationSuffix}`;

  const roundedFeedbackLogs = Math.round(weightedFeedbackPoints);

  return {
    athleteId,
    score: totalScore,
    level,
    label: rankName,
    colorClass,
    bgClass,
    borderClass,
    message,
    periodLabel: 'Ultimi 28 giorni',
    targetSessionsPerWeek,
    splitDaysCount,
    isTargetConfigured,
    isCalibrating,
    pillars: {
      workouts: {
        name: 'Sedute',
        weightPercent: 40,
        score: workoutScore,
        label: `${completedSessions}/${effectivePrescribed} svolte`,
        detail: workoutsDetail,
      },
      sets: {
        name: 'Compilazione',
        weightPercent: 30,
        score: setsScore,
        label:
          completedSessions === 0
            ? '0 serie registrate'
            : `${loggedSets}/${effectiveSetsPrescribed} serie`,
        detail:
          completedSessions === 0
            ? 'In attesa della 1ª seduta'
            : 'Serie reali dei giorni svolti',
      },
      feedback: {
        name: 'Feedback',
        weightPercent: 20,
        score: feedbackScore,
        label: `${feedbackScore}% accuratezza`,
        detail: 'Note per esercizio e RPE seduta',
      },
      checkins: {
        name: 'Check-in',
        weightPercent: 10,
        score: checkinScore,
        label: hasCompletedCheckinOrOnboarding ? 'Aggiornato' : 'Da aggiornare',
        detail: checkinDetailLabel || 'Misure o check-in ultimi 28 gg',
      },
    },
    stats: {
      totalWorkoutsPrescribed: effectivePrescribed,
      totalWorkoutsCompleted: completedSessions,
      totalWorkoutsSkippedMotivated: skippedWithReasonSessions,
      totalSetsPrescribed: effectiveSetsPrescribed,
      totalSetsLogged: loggedSets,
      totalSetsWithFeedback: roundedFeedbackLogs,
      hasCheckinCompleted: hasCompletedCheckinOrOnboarding,
    },
    debug: {
      resolvedAthleteIds: debugMeta?.resolvedAthleteIds || [athleteId],
      sessionsFound: debugMeta?.sessionsFound || completedSessions,
      logsFound: debugMeta?.logsFound || loggedSets,
      onboardingStatus: debugMeta?.onboardingStatus || (hasCompletedCheckinOrOnboarding ? 'completed' : 'pending'),
      workoutScore,
      setsScore,
      feedbackScore,
      checkinScore,
      finalFormula: `(${workoutScore}*0.40)+(${setsScore}*0.30)+(${feedbackScore}*0.20)+(${checkinScore}*0.10)=${rawWeighted.toFixed(2)}->${totalScore}`,
    },
    calculatedAt: new Date().toISOString(),
  };
}

/**
 * Helper sicuro per leggere athlete_assigned_workouts con fallback se target_sessions_per_week
 * non è ancora presente sul database.
 */
async function fetchActiveAssignments(
  athleteIds: string[],
  singleAthlete = false
): Promise<AssignedWorkoutRow[]> {
  const selectWithTarget =
    'id, athlete_id, workout_id, is_active, target_sessions_per_week, workouts(title, total_weeks, workout_exercises(id, sets, day_name, week_number))';
  const selectFallback =
    'id, athlete_id, workout_id, is_active, workouts(title, total_weeks, workout_exercises(id, sets, day_name, week_number))';

  const runQuery = async (cols: string) => {
    let q = supabase
      .from('athlete_assigned_workouts')
      .select(cols)
      .eq('is_active', true);
    q = singleAthlete ? q.eq('athlete_id', athleteIds[0]).limit(1) : q.in('athlete_id', athleteIds);
    return await q;
  };

  if (targetColumnSupported !== false) {
    const res = await runQuery(selectWithTarget);
    if (!res.error) {
      targetColumnSupported = true;
      return (res.data || []) as unknown as AssignedWorkoutRow[];
    }
    const msg = (res.error.message || '').toLowerCase();
    if (msg.includes('target_sessions_per_week') || res.error.code === '42703') {
      targetColumnSupported = false;
    } else {
      console.warn('[adherenceService] Warning query assegnazioni:', res.error.message);
      return [];
    }
  }

  const fallbackRes = await runQuery(selectFallback);
  if (fallbackRes.error) {
    console.warn('[adherenceService] Warning fallback assegnazioni:', fallbackRes.error.message);
    return [];
  }
  return (fallbackRes.data || []) as unknown as AssignedWorkoutRow[];
}

/**
 * Recupera l'Indice Aderenza per un singolo atleta (strict ultimi 28 giorni, zero fallback storici).
 */
export async function fetchAthleteAdherenceData(
  athleteId: string,
  forceRefresh = false
): Promise<AdherenceScoreResult> {
  if (!athleteId) {
    return computeAdherenceScore({
      athleteId: 'unknown',
      totalPrescribedSessions: 12,
      completedSessions: 0,
      skippedWithReasonSessions: 0,
      totalPrescribedSets: 144,
      loggedSets: 0,
      weightedFeedbackPoints: 0,
      hasCompletedCheckinOrOnboarding: false,
      isCalibrating: true,
    });
  }

  const now = Date.now();
  if (!forceRefresh) {
    const cached = adherenceMemoryCache.get(athleteId);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      return cached.result;
    }
  }

  if (inFlightRequests.has(athleteId)) {
    return inFlightRequests.get(athleteId)!;
  }

  const fetchPromise = (async () => {
    try {
      const matchingIds = new Set<string>([athleteId]);
      const twentyEightDaysAgo = new Date();
      twentyEightDaysAgo.setDate(twentyEightDaysAgo.getDate() - 28);
      const dateLimitIso = twentyEightDaysAgo.toISOString();
      const dateLimitDay = dateLimitIso.slice(0, 10);

      // 1. Query principali in parallelo
      const [sessionsRes, assignedList, athRecordRes] = await Promise.all([
        supabase
          .from('workout_sessions')
          .select('id, athlete_id, status, skip_reason, start_time, end_time, rpe, notes, day_name, week_number')
          .eq('athlete_id', athleteId)
          .gte('start_time', dateLimitIso),
        fetchActiveAssignments([athleteId], true),
        supabase
          .from('athletes')
          .select('id, auth_user_id, created_at')
          .or(`id.eq.${athleteId},auth_user_id.eq.${athleteId}`)
          .maybeSingle(),
      ]);

      if (athRecordRes.data) {
        if (athRecordRes.data.id) matchingIds.add(athRecordRes.data.id);
        if (athRecordRes.data.auth_user_id) matchingIds.add(athRecordRes.data.auth_user_id);
      }

      const idList = Array.from(matchingIds);

      // 2. Check-in periodico reale (ultimi 28 giorni): metriche corporee oppure onboarding aggiornato di recente
      const [metricsRecentRes, onboardingRecentRes] = await Promise.all([
        supabase
          .from('athlete_metrics')
          .select('id, date')
          .in('athlete_id', idList)
          .gte('date', dateLimitDay)
          .limit(1),
        supabase
          .from('athlete_onboarding_responses')
          .select('id, status, updated_at')
          .in('athlete_id', idList)
          .eq('status', 'completed')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const createdAtMs = athRecordRes.data?.created_at
        ? new Date(athRecordRes.data.created_at).getTime()
        : null;
      const isNewAthleteFirst28 = createdAtMs !== null && Date.now() - createdAtMs < 28 * 24 * 60 * 60 * 1000;
      const isNewAthleteFirst7 = createdAtMs !== null && Date.now() - createdAtMs < 7 * 24 * 60 * 60 * 1000;

      const hasRecentMetricCheckin = Boolean(metricsRecentRes.data && metricsRecentRes.data.length > 0);
      const onboardingUpdatedMs = onboardingRecentRes.data?.updated_at
        ? new Date(onboardingRecentRes.data.updated_at).getTime()
        : null;
      const hasRecentOnboarding =
        onboardingRecentRes.data?.status === 'completed' &&
        (isNewAthleteFirst28 || (onboardingUpdatedMs !== null && Date.now() - onboardingUpdatedMs <= 28 * 24 * 60 * 60 * 1000));

      const hasCompletedCheckin = hasRecentMetricCheckin || hasRecentOnboarding;
      const checkinDetailLabel = hasRecentMetricCheckin
        ? 'Misure aggiornate negli ultimi 28 gg'
        : hasRecentOnboarding
        ? 'Onboarding completato di recente'
        : 'Registra peso o check-in (ultimi 28 gg)';

      // 3. Se auth_user_id è diverso, controlla sessioni sull'id alternativo (MA sempre entro gli ultimi 28 gg!)
      let sessions: SessionRow[] = (sessionsRes.data || []) as SessionRow[];
      if (sessions.length === 0 && matchingIds.size > 1) {
        const { data: fallbackSessions } = await supabase
          .from('workout_sessions')
          .select('id, athlete_id, status, skip_reason, start_time, end_time, rpe, notes, day_name, week_number')
          .in('athlete_id', idList)
          .gte('start_time', dateLimitIso);
        if (fallbackSessions) sessions = fallbackSessions as SessionRow[];
      }

      const completedSessions = sessions.filter((s) => isCompletedSession(s)).length;
      const skippedWithReasonSessions = sessions.filter(
        (s) => s.status === 'skipped' && Boolean(s.skip_reason)
      ).length;

      // 4. Struttura scheda attiva & frequenza target settimanale
      const assignment = assignedList[0] || null;
      const structure = extractWorkoutStructure(assignment?.workouts?.workout_exercises);
      const { targetPerWeek, isConfigured } = resolveWeeklyTarget(
        assignment?.target_sessions_per_week,
        structure.splitDaysCount
      );
      const totalPrescribedSessions = targetPerWeek * 4;

      // 5. Log degli esercizi nelle sessioni reali degli ultimi 28 giorni
      const sessionIds = sessions.map((s) => s.id);
      let logs: { session_id: string; notes?: string | null }[] = [];
      if (sessionIds.length > 0) {
        const { data: logsData } = await supabase
          .from('exercise_logs')
          .select('session_id, notes')
          .in('session_id', sessionIds);
        if (logsData) logs = logsData;
      }

      const { loggedSets, weightedFeedbackPoints } = computeFeedbackScoreInputs(sessions, logs);

      // 6. Serie prescritte REALI per i giorni effettivamente svolti (non numero fisso 14)
      const totalPrescribedSets =
        completedSessions > 0
          ? Math.max(loggedSets > 0 ? Math.min(loggedSets, computePrescribedSetsForSessions(sessions, structure)) : 1, computePrescribedSetsForSessions(sessions, structure))
          : Math.max(1, totalPrescribedSessions * structure.avgSetsPerSession);

      // 7. Stato di calibrazione per nuovi iscritti o atleti senza scheda attiva
      const isCalibrating =
        !assignment || (isNewAthleteFirst7 && completedSessions < 2);

      const result = computeAdherenceScore({
        athleteId,
        totalPrescribedSessions,
        completedSessions,
        skippedWithReasonSessions,
        totalPrescribedSets,
        loggedSets,
        weightedFeedbackPoints,
        hasCompletedCheckinOrOnboarding: hasCompletedCheckin,
        targetSessionsPerWeek: targetPerWeek,
        splitDaysCount: structure.splitDaysCount,
        isTargetConfigured: isConfigured,
        isCalibrating,
        checkinDetailLabel,
        debugMeta: {
          resolvedAthleteIds: idList,
          sessionsFound: sessions.length,
          logsFound: loggedSets,
          onboardingStatus: hasCompletedCheckin ? 'recent_ok' : 'due',
        },
      });

      adherenceMemoryCache.set(athleteId, { result, timestamp: Date.now() });
      return result;
    } catch (err) {
      console.error('[adherenceService] Errore:', err);
      return computeAdherenceScore({
        athleteId,
        totalPrescribedSessions: 12,
        completedSessions: 0,
        skippedWithReasonSessions: 0,
        totalPrescribedSets: 144,
        loggedSets: 0,
        weightedFeedbackPoints: 0,
        hasCompletedCheckinOrOnboarding: false,
      });
    } finally {
      inFlightRequests.delete(athleteId);
    }
  })();

  inFlightRequests.set(athleteId, fetchPromise);
  return fetchPromise;
}

/**
 * Caricamento Batch Consolidato (allineato al 100% con fetchAthleteAdherenceData).
 */
export async function fetchBatchAthletesAdherence(
  athleteIds: string[]
): Promise<Record<string, AdherenceScoreResult>> {
  const resultRecord: Record<string, AdherenceScoreResult> = {};
  if (!athleteIds || athleteIds.length === 0) return resultRecord;

  const uniqueIds = Array.from(new Set(athleteIds.filter(Boolean)));
  const idsToFetch: string[] = [];
  const now = Date.now();

  uniqueIds.forEach((id) => {
    const cached = adherenceMemoryCache.get(id);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      resultRecord[id] = cached.result;
    } else {
      idsToFetch.push(id);
    }
  });

  if (idsToFetch.length === 0) {
    return resultRecord;
  }

  try {
    const twentyEightDaysAgo = new Date();
    twentyEightDaysAgo.setDate(twentyEightDaysAgo.getDate() - 28);
    const dateLimitIso = twentyEightDaysAgo.toISOString();
    const dateLimitDay = dateLimitIso.slice(0, 10);

    const [sessionsRes, assignedList, metricsRes, onboardingRes, athletesRes] = await Promise.all([
      supabase
        .from('workout_sessions')
        .select('id, athlete_id, status, skip_reason, start_time, end_time, rpe, notes, day_name, week_number')
        .in('athlete_id', idsToFetch)
        .gte('start_time', dateLimitIso),
      fetchActiveAssignments(idsToFetch, false),
      supabase
        .from('athlete_metrics')
        .select('athlete_id, date')
        .in('athlete_id', idsToFetch)
        .gte('date', dateLimitDay),
      supabase
        .from('athlete_onboarding_responses')
        .select('athlete_id, status, updated_at')
        .in('athlete_id', idsToFetch)
        .eq('status', 'completed'),
      supabase
        .from('athletes')
        .select('id, created_at')
        .in('id', idsToFetch),
    ]);

    const allSessions = (sessionsRes.data || []) as SessionRow[];
    const allMetrics = metricsRes.data || [];
    const allOnboarding = onboardingRes.data || [];
    const allAthletes = athletesRes.data || [];

    const sessionsByAthlete = new Map<string, SessionRow[]>();
    allSessions.forEach((s) => {
      const list = sessionsByAthlete.get(s.athlete_id) || [];
      list.push(s);
      sessionsByAthlete.set(s.athlete_id, list);
    });

    const assignedByAthlete = new Map<string, AssignedWorkoutRow>();
    assignedList.forEach((a) => {
      if (!assignedByAthlete.has(a.athlete_id)) {
        assignedByAthlete.set(a.athlete_id, a);
      }
    });

    const createdAtMap = new Map<string, number>();
    allAthletes.forEach((ath) => {
      if (ath.created_at) {
        createdAtMap.set(ath.id, new Date(ath.created_at).getTime());
      }
    });

    const recentMetricAthletes = new Set<string>();
    allMetrics.forEach((m) => {
      recentMetricAthletes.add(m.athlete_id);
    });

    const recentOnboardingAthletes = new Set<string>();
    allOnboarding.forEach((o) => {
      const updatedMs = o.updated_at ? new Date(o.updated_at).getTime() : 0;
      const createdMs = createdAtMap.get(o.athlete_id) || 0;
      const isFirst28 = createdMs > 0 && now - createdMs < 28 * 24 * 60 * 60 * 1000;
      if (isFirst28 || now - updatedMs <= 28 * 24 * 60 * 60 * 1000) {
        recentOnboardingAthletes.add(o.athlete_id);
      }
    });

    const allSessionIds = allSessions.map((s) => s.id);
    let allLogs: { session_id: string; notes?: string | null }[] = [];
    if (allSessionIds.length > 0) {
      const { data: logsData } = await supabase
        .from('exercise_logs')
        .select('session_id, notes')
        .in('session_id', allSessionIds);
      if (logsData) allLogs = logsData;
    }

    const logsBySession = new Map<string, { session_id: string; notes?: string | null }[]>();
    allLogs.forEach((l) => {
      const list = logsBySession.get(l.session_id) || [];
      list.push(l);
      logsBySession.set(l.session_id, list);
    });

    idsToFetch.forEach((athId) => {
      const sessions = sessionsByAthlete.get(athId) || [];
      const completedSessions = sessions.filter((s) => isCompletedSession(s)).length;
      const skippedWithReasonSessions = sessions.filter(
        (s) => s.status === 'skipped' && Boolean(s.skip_reason)
      ).length;

      const assignment = assignedByAthlete.get(athId) || null;
      const structure = extractWorkoutStructure(assignment?.workouts?.workout_exercises);
      const { targetPerWeek, isConfigured } = resolveWeeklyTarget(
        assignment?.target_sessions_per_week,
        structure.splitDaysCount
      );
      const totalPrescribedSessions = targetPerWeek * 4;

      const athleteLogs: { session_id: string; notes?: string | null }[] = [];
      sessions.forEach((s) => {
        const sessionLogs = logsBySession.get(s.id);
        if (sessionLogs) athleteLogs.push(...sessionLogs);
      });

      const { loggedSets, weightedFeedbackPoints } = computeFeedbackScoreInputs(sessions, athleteLogs);
      const totalPrescribedSets =
        completedSessions > 0
          ? computePrescribedSetsForSessions(sessions, structure)
          : Math.max(1, totalPrescribedSessions * structure.avgSetsPerSession);

      const hasMetric = recentMetricAthletes.has(athId);
      const hasOnboarding = recentOnboardingAthletes.has(athId);
      const createdMs = createdAtMap.get(athId) || 0;
      const isNewFirst7 = createdMs > 0 && now - createdMs < 7 * 24 * 60 * 60 * 1000;
      const isCalibrating = !assignment || (isNewFirst7 && completedSessions < 2);

      const scoreResult = computeAdherenceScore({
        athleteId: athId,
        totalPrescribedSessions,
        completedSessions,
        skippedWithReasonSessions,
        totalPrescribedSets,
        loggedSets,
        weightedFeedbackPoints,
        hasCompletedCheckinOrOnboarding: hasMetric || hasOnboarding,
        targetSessionsPerWeek: targetPerWeek,
        splitDaysCount: structure.splitDaysCount,
        isTargetConfigured: isConfigured,
        isCalibrating,
        checkinDetailLabel: hasMetric
          ? 'Misure aggiornate negli ultimi 28 gg'
          : hasOnboarding
          ? 'Onboarding completato di recente'
          : 'Registra peso o check-in (ultimi 28 gg)',
      });

      adherenceMemoryCache.set(athId, { result: scoreResult, timestamp: Date.now() });
      resultRecord[athId] = scoreResult;
    });

    return resultRecord;
  } catch (err) {
    console.error('[adherenceService] Errore fetchBatchAthletesAdherence:', err);
    idsToFetch.forEach((id) => {
      if (!resultRecord[id]) {
        resultRecord[id] = computeAdherenceScore({
          athleteId: id,
          totalPrescribedSessions: 12,
          completedSessions: 0,
          skippedWithReasonSessions: 0,
          totalPrescribedSets: 144,
          loggedSets: 0,
          weightedFeedbackPoints: 0,
          hasCompletedCheckinOrOnboarding: false,
        });
      }
    });
    return resultRecord;
  }
}
