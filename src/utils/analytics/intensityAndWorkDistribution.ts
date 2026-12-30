import { ExerciseItem, ExerciseRole, ExerciseEquipment, Bilaterality } from '../../types/exercise';
import { WorkoutExercise } from '../../types/workout';
import {
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from '../../pages/analytics/components/AthleteWorkoutHistorySection';
import {
  normalizeExerciseKey,
  extractSetRpe,
  calculateBrzycki1RM,
} from './strengthMetrics';

// ─── TIPI PILASTRO 3: INTENSITÀ, EFFORT & DENSITÀ ──────────────────────────

export interface IntensityEffortTimelinePoint {
  key: string;
  label: string;
  dateIso: string;
  avgRelativeIntensityPct: number | null;
  avgRpe: number | null;
  inol: number;
  stimulatingSets: number;
  workingSets: number;
  tonnageKg: number;
  setsPerMinute: number | null;
  kgPerMinute: number | null;
  sessionsCount: number;
}

export interface RepZoneBucket {
  id: 'strength_1_5' | 'hypertrophy_6_10' | 'metabolic_11_15' | 'pump_16_plus';
  label: string;
  rangeLabel: string;
  sets: number;
  pct: number;
  tonnageKg: number;
  colorClass: string;
  barHex: string;
}

export interface RpeZoneBucket {
  id: 'low_under_7' | 'moderate_7_8' | 'hard_85_9' | 'max_95_10';
  label: string;
  rangeLabel: string;
  sets: number;
  pct: number;
  colorClass: string;
  barHex: string;
}

export interface IntensityEffortDensityReport {
  periodLabel: string;
  sessionsAnalyzed: number;
  totalWorkingSets: number;
  weightedSetsCount: number;
  totalTonnageKg: number;
  avgRelativeIntensityPct: number | null;
  avgRpe: number | null;
  rpeLoggedSetsCount: number;
  rpeCoveragePct: number;
  stimulatingSetsCount: number;
  stimulatingSetsPct: number | null;
  avgSessionInol: number | null;
  weeklyInol: number | null;
  inolZone: 'light' | 'optimal' | 'heavy' | 'no_data';
  avgSessionDurationMin: number | null;
  avgSetsPerMinute: number | null;
  avgKgPerMinute: number | null;
  validDensitySessionsCount: number;
  timeline: IntensityEffortTimelinePoint[];
  repZones: RepZoneBucket[];
  rpeZones: RpeZoneBucket[];
  insights: string[];
}

// ─── TIPI PILASTRO 5: DISTRIBUZIONE DEL LAVORO ─────────────────────────────

export type RoleBucketKey =
  | 'Fondamentale'
  | 'Complementare'
  | 'Isolamento'
  | 'Tecnico'
  | 'Prehab / Riabilitativo'
  | 'Non Classificato';

export interface RoleDistributionItem {
  role: RoleBucketKey;
  sets: number;
  setsPct: number;
  tonnageKg: number;
  tonnagePct: number;
  exercisesCount: number;
  topExercises: string[];
  colorHex: string;
  badgeClass: string;
}

export interface PatternBalancePair {
  id: 'horizontal_push_pull' | 'vertical_push_pull' | 'knee_vs_hip';
  title: string;
  leftLabel: string;
  rightLabel: string;
  leftSets: number;
  rightSets: number;
  leftPct: number;
  rightPct: number;
  ratio: number | null;
  status: 'balanced' | 'watch' | 'imbalanced' | 'no_data';
  note: string;
}

export interface EquipmentGroupItem {
  id: 'free_weights' | 'machines_cables' | 'bodyweight' | 'other';
  label: string;
  sets: number;
  setsPct: number;
  tonnageKg: number;
  colorHex: string;
}

export interface SymmetryGroupItem {
  id: 'Bilaterale' | 'Unilaterale' | 'Alternato';
  label: string;
  sets: number;
  setsPct: number;
  colorHex: string;
}

export interface WorkDistributionReport {
  source: 'executed' | 'prescribed';
  totalWorkingSets: number;
  totalTonnageKg: number;
  classifiedSetsPct: number;
  roles: RoleDistributionItem[];
  patternBalances: PatternBalancePair[];
  equipmentGroups: EquipmentGroupItem[];
  symmetryGroups: SymmetryGroupItem[];
}

// ─── HELPER INTERNI ────────────────────────────────────────────────────────

interface ResolvedCatalogMatch {
  name: string;
  role: RoleBucketKey;
  pattern: string;
  equipment: ExerciseEquipment | null;
  bilaterality: Bilaterality | null;
  isClassified: boolean;
}

function buildLibraryLookup(libraryExercises: ExerciseItem[]): {
  byId: Map<string, ExerciseItem>;
  byName: Map<string, ExerciseItem>;
} {
  const byId = new Map<string, ExerciseItem>();
  const byName = new Map<string, ExerciseItem>();

  for (const ex of libraryExercises) {
    if (ex.id) byId.set(ex.id, ex);
    const key = normalizeExerciseKey(ex.name);
    if (key && !byName.has(key)) {
      byName.set(key, ex);
    }
  }

  return { byId, byName };
}

function inferRoleFromName(name: string): RoleBucketKey {
  const n = normalizeExerciseKey(name);
  if (
    /\b(squat|stacco|deadlift|panca piana|bench press|military press|overhead press|trazioni|pull-up|chin-up|hip thrust|rematore bilanciere|dip)\b/i.test(
      n
    )
  ) {
    return 'Fondamentale';
  }
  if (
    /\b(curl|estensioni|extension|pushdown|croci|fly|alzate|raise|leg extension|leg curl|calf|polpacci|abductor|adductor|pullover|kickback|shrug|scrollate)\b/i.test(
      n
    )
  ) {
    return 'Isolamento';
  }
  if (
    /\b(face pull|rotator|extrac|mobilit|stretch|plank|copenhagen|wall sit|prehab|band pull)\b/i.test(
      n
    )
  ) {
    return 'Prehab / Riabilitativo';
  }
  if (
    /\b(press|row|rematore|pulley|lat machine|affondi|lunge|split squat|step-up|rdl|rumeno|good morning|pressa|leg press|hack squat|chest press|shoulder press)\b/i.test(
      n
    )
  ) {
    return 'Complementare';
  }
  return 'Non Classificato';
}

function inferPatternFromName(name: string): string {
  const n = normalizeExerciseKey(name);
  if (/\b(panca|bench|chest press|push-up|piegamenti|floor press)\b/i.test(n)) {
    return 'Spinta Orizzontale';
  }
  if (/\b(rematore|row|pulley|t-bar|face pull)\b/i.test(n)) {
    return 'Trazione Orizzontale';
  }
  if (/\b(military|lento avanti|shoulder press|overhead press|dip|arnold press)\b/i.test(n)) {
    return 'Spinta Verticale';
  }
  if (/\b(trazioni|pull-up|chin-up|lat machine|pulldown|pullover)\b/i.test(n)) {
    return 'Trazione Verticale';
  }
  if (/\b(squat|pressa|leg press|hack squat|affondi|lunge|step-up|sissy)\b/i.test(n)) {
    return 'Squat / Accosciata';
  }
  if (/\b(stacco|deadlift|rdl|rumeno|hip thrust|glute bridge|good morning|hyperextension|back extension)\b/i.test(n)) {
    return "Hinge / Cerniera d'Anca";
  }
  return '';
}

function inferEquipmentFromName(name: string): ExerciseEquipment | null {
  const n = normalizeExerciseKey(name);
  if (/\b(bilanciere|barbell|ez)\b/i.test(n)) return 'Bilanciere';
  if (/\b(manubr|dumbbell|db)\b/i.test(n)) return 'Manubri';
  if (/\b(cavo|cavi|cable|pulley|pushdown|lat machine|pulldown)\b/i.test(n)) return 'Cavi';
  if (/\b(multipower|smith)\b/i.test(n)) return 'Multipower';
  if (/\b(machine|macchina|pressa|leg press|leg extension|leg curl|hack|pec deck|abductor|adductor)\b/i.test(n)) {
    return 'Macchina';
  }
  if (/\b(kettlebell|kb)\b/i.test(n)) return 'Kettlebell';
  if (/\b(trap bar|hex bar)\b/i.test(n)) return 'Trap Bar';
  if (/\b(corpo libero|trazioni|pull-up|chin-up|dip|push-up|piegamenti|plank)\b/i.test(n)) {
    return 'Corpo Libero';
  }
  return null;
}

function inferBilateralityFromName(name: string): Bilaterality | null {
  const n = normalizeExerciseKey(name);
  if (/\b(unilaterale|singolo|singola|single leg|single arm|bulgar|bulgarian|one arm|monopodalic)\b/i.test(n)) {
    return 'Unilaterale';
  }
  if (/\b(alternat|camminat|walking)\b/i.test(n)) {
    return 'Alternato';
  }
  return 'Bilaterale';
}

function resolveExerciseClassification(
  name: string,
  catalogId: string | null | undefined,
  lookup: { byId: Map<string, ExerciseItem>; byName: Map<string, ExerciseItem> }
): ResolvedCatalogMatch {
  const norm = normalizeExerciseKey(name);
  let matched: ExerciseItem | undefined =
    (catalogId ? lookup.byId.get(catalogId) : undefined) || lookup.byName.get(norm);

  if (!matched && norm.length >= 4) {
    // Match parziale sicuro per varianti di naming
    for (const [libKey, item] of lookup.byName.entries()) {
      if (libKey.includes(norm) || norm.includes(libKey)) {
        matched = item;
        break;
      }
    }
  }

  if (matched) {
    const rawRole: ExerciseRole | null | undefined =
      matched.ruolo_esercizio ?? matched.parametri_chiave?.ruolo_esercizio;
    const rawPattern =
      matched.pattern_movimento ?? matched.parametri_chiave?.pattern_movimento ?? '';

    return {
      name: matched.name,
      role: rawRole || inferRoleFromName(name),
      pattern: rawPattern || inferPatternFromName(name),
      equipment: matched.equipment || inferEquipmentFromName(name),
      bilaterality: matched.bilateralita || inferBilateralityFromName(name),
      isClassified: true,
    };
  }

  const inferredRole = inferRoleFromName(name);
  return {
    name,
    role: inferredRole,
    pattern: inferPatternFromName(name),
    equipment: inferEquipmentFromName(name),
    bilaterality: inferBilateralityFromName(name),
    isClassified: inferredRole !== 'Non Classificato',
  };
}

function getSessionDurationMinutes(session: RawWorkoutSession): number | null {
  const extended = session as RawWorkoutSession & { duration_seconds?: number | null };
  if (typeof extended.duration_seconds === 'number' && extended.duration_seconds > 0) {
    const mins = extended.duration_seconds / 60;
    if (mins >= 10 && mins <= 240) return Math.round(mins * 10) / 10;
  }
  if (session.start_time && session.end_time) {
    const startMs = new Date(session.start_time).getTime();
    const endMs = new Date(session.end_time).getTime();
    if (!isNaN(startMs) && !isNaN(endMs) && endMs > startMs) {
      const mins = (endMs - startMs) / 60000;
      if (mins >= 10 && mins <= 240) return Math.round(mins * 10) / 10;
    }
  }
  return null;
}

function getIsoWeekKey(date: Date): { key: string; label: string } {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const label = d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
  return { key, label };
}

function classifyEquipmentBucket(eq: ExerciseEquipment | null): EquipmentGroupItem['id'] {
  if (!eq) return 'other';
  if (eq === 'Bilanciere' || eq === 'Manubri' || eq === 'Kettlebell' || eq === 'Trap Bar') {
    return 'free_weights';
  }
  if (eq === 'Macchina' || eq === 'Cavi' || eq === 'Multipower') {
    return 'machines_cables';
  }
  if (eq === 'Corpo Libero' || eq === 'Elastici') {
    return 'bodyweight';
  }
  return 'other';
}

function classifyPatternCategory(
  pattern: string
):
  | 'horizontal_push'
  | 'horizontal_pull'
  | 'vertical_push'
  | 'vertical_pull'
  | 'knee_dominant'
  | 'hip_dominant'
  | null {
  const p = pattern.toLowerCase();
  if (!p) return null;
  if (p.includes('spinta orizzontale')) return 'horizontal_push';
  if (p.includes('trazione orizzontale')) return 'horizontal_pull';
  if (p.includes('spinta verticale')) return 'vertical_push';
  if (p.includes('trazione verticale')) return 'vertical_pull';
  if (p.includes('squat') || p.includes('accosciata') || p.includes('affondo') || p.includes('split')) {
    return 'knee_dominant';
  }
  if (p.includes('hinge') || p.includes('cerniera') || p.includes('anca')) {
    return 'hip_dominant';
  }
  return null;
}

function evaluatePatternBalance(
  id: PatternBalancePair['id'],
  title: string,
  leftLabel: string,
  rightLabel: string,
  leftSets: number,
  rightSets: number,
  minGoodRatio: number,
  maxGoodRatio: number
): PatternBalancePair {
  const total = leftSets + rightSets;
  if (total === 0) {
    return {
      id,
      title,
      leftLabel,
      rightLabel,
      leftSets: 0,
      rightSets: 0,
      leftPct: 50,
      rightPct: 50,
      ratio: null,
      status: 'no_data',
      note: 'Nessuna serie registrata su questo asse motorio nel periodo.',
    };
  }

  const leftPct = Math.round((leftSets / total) * 100);
  const rightPct = 100 - leftPct;

  if (rightSets === 0 || leftSets === 0) {
    const dominant = leftSets > 0 ? leftLabel : rightLabel;
    const missing = leftSets > 0 ? rightLabel : leftLabel;
    return {
      id,
      title,
      leftLabel,
      rightLabel,
      leftSets,
      rightSets,
      leftPct,
      rightPct,
      ratio: rightSets === 0 ? null : 0,
      status: total >= 4 ? 'imbalanced' : 'watch',
      note: `Presente solo ${dominant}: manca lavoro di compensazione su ${missing}.`,
    };
  }

  const ratio = Math.round((leftSets / rightSets) * 100) / 100;
  let status: PatternBalancePair['status'] = 'balanced';
  let note = `Rapporto ${ratio}:1 ben bilanciato tra ${leftLabel} e ${rightLabel}.`;

  if (ratio < minGoodRatio * 0.7 || ratio > maxGoodRatio * 1.35) {
    status = 'imbalanced';
    note =
      ratio > maxGoodRatio
        ? `Forte prevalenza di ${leftLabel} (${ratio}:1) — valuta di aumentare ${rightLabel}.`
        : `Forte prevalenza di ${rightLabel} (${ratio}:1) — valuta di aumentare ${leftLabel}.`;
  } else if (ratio < minGoodRatio || ratio > maxGoodRatio) {
    status = 'watch';
    note =
      ratio > maxGoodRatio
        ? `Leggera dominanza di ${leftLabel} (${ratio}:1) rispetto a ${rightLabel}.`
        : `Leggera dominanza di ${rightLabel} (${ratio}:1) rispetto a ${leftLabel}.`;
  }

  return {
    id,
    title,
    leftLabel,
    rightLabel,
    leftSets,
    rightSets,
    leftPct,
    rightPct,
    ratio,
    status,
    note,
  };
}

// ─── FUNZIONE 1: CALCOLO PILASTRO 3 (INTENSITÀ, EFFORT & DENSITÀ) ──────────

export function calculateIntensityEffortDensity(params: {
  athleteId: string;
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
  timeframeDays: number;
  periodLabel: string;
}): IntensityEffortDensityReport {
  const { athleteId, sessions, logs, exerciseMetaMap, timeframeDays, periodLabel } = params;

  const allCompletedAthleteSessions = sessions
    .filter((s) => s.athlete_id === athleteId && Boolean(s.end_time))
    .sort((a, b) => new Date(a.start_time || 0).getTime() - new Date(b.start_time || 0).getTime());

  const allSessionIds = new Set(allCompletedAthleteSessions.map((s) => s.id));
  const logsBySession = new Map<string, RawExerciseLogItem[]>();

  for (const log of logs) {
    if (!allSessionIds.has(log.session_id)) continue;
    const list = logsBySession.get(log.session_id) || [];
    list.push(log);
    logsBySession.set(log.session_id, list);
  }

  // 1. Calcola il miglior e1RM storico per ogni esercizio canonico (su tutto lo storico dell'atleta)
  const bestE1RMByExerciseKey = new Map<string, number>();

  for (const sess of allCompletedAthleteSessions) {
    const sLogs = logsBySession.get(sess.id) || [];
    for (const log of sLogs) {
      const meta = log.exercise_id ? exerciseMetaMap.get(log.exercise_id) : undefined;
      if (log.is_warmup || meta?.is_warmup) continue;

      const weight = Number(log.weight_kg) || 0;
      const reps = Number(log.reps_completed) || 0;
      if (weight <= 0 || reps <= 0) continue;

      const exKey = meta?.exercise_catalog_id
        ? `cat:${meta.exercise_catalog_id}`
        : `name:${normalizeExerciseKey(meta?.name || log.exercise_id || 'unknown')}`;

      const setE1RM =
        typeof log.estimated_1rm === 'number' && log.estimated_1rm > 0
          ? log.estimated_1rm
          : calculateBrzycki1RM(weight, reps);

      if (setE1RM > (bestE1RMByExerciseKey.get(exKey) || 0)) {
        bestE1RMByExerciseKey.set(exKey, setE1RM);
      }
    }
  }

  // 2. Filtra le sessioni nel periodo selezionato
  const cutoffMs = Date.now() - timeframeDays * 24 * 60 * 60 * 1000;
  const periodSessions = allCompletedAthleteSessions.filter((s) => {
    const ts = new Date(s.end_time || s.start_time || 0).getTime();
    return ts >= cutoffMs;
  });

  // Raggruppa per singola seduta se <= 14 sedute (o timeframe <= 30gg), altrimenti per settimana
  const groupByWeek = timeframeDays > 35 && periodSessions.length > 14;

  interface BucketAccumulator {
    key: string;
    label: string;
    dateIso: string;
    relIntensitySum: number;
    relIntensityCount: number;
    rpeSum: number;
    rpeCount: number;
    inolSum: number;
    stimulatingSets: number;
    workingSets: number;
    tonnageKg: number;
    durationMinutesSum: number;
    validDensitySetsSum: number;
    validDensityTonnageSum: number;
    sessionsCount: number;
  }

  const timelineMap = new Map<string, BucketAccumulator>();

  let totalWorkingSets = 0;
  let weightedSetsCount = 0;
  let totalTonnageKg = 0;
  let relIntensityTotalSum = 0;
  let relIntensityTotalCount = 0;
  let rpeTotalSum = 0;
  let rpeLoggedSetsCount = 0;
  let stimulatingSetsCount = 0;
  let totalInol = 0;
  let totalValidDurationMin = 0;
  let validDensitySessionsCount = 0;
  let validDensitySetsTotal = 0;
  let validDensityTonnageTotal = 0;

  const repCounts: Record<RepZoneBucket['id'], { sets: number; tonnageKg: number }> = {
    strength_1_5: { sets: 0, tonnageKg: 0 },
    hypertrophy_6_10: { sets: 0, tonnageKg: 0 },
    metabolic_11_15: { sets: 0, tonnageKg: 0 },
    pump_16_plus: { sets: 0, tonnageKg: 0 },
  };

  const rpeCounts: Record<RpeZoneBucket['id'], number> = {
    low_under_7: 0,
    moderate_7_8: 0,
    hard_85_9: 0,
    max_95_10: 0,
  };

  for (const sess of periodSessions) {
    const sLogs = logsBySession.get(sess.id) || [];
    const sessDate = new Date(sess.end_time || sess.start_time || Date.now());
    const bucketInfo = groupByWeek
      ? getIsoWeekKey(sessDate)
      : {
          key: sess.id,
          label: sessDate.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' }),
        };

    const acc = timelineMap.get(bucketInfo.key) || {
      key: bucketInfo.key,
      label: bucketInfo.label,
      dateIso: sessDate.toISOString(),
      relIntensitySum: 0,
      relIntensityCount: 0,
      rpeSum: 0,
      rpeCount: 0,
      inolSum: 0,
      stimulatingSets: 0,
      workingSets: 0,
      tonnageKg: 0,
      durationMinutesSum: 0,
      validDensitySetsSum: 0,
      validDensityTonnageSum: 0,
      sessionsCount: 0,
    };

    acc.sessionsCount += 1;

    let sessWorkingSets = 0;
    let sessTonnage = 0;
    let sessHasSetRpe = false;

    for (const log of sLogs) {
      const meta = log.exercise_id ? exerciseMetaMap.get(log.exercise_id) : undefined;
      if (log.is_warmup || meta?.is_warmup) continue;

      const reps = Number(log.reps_completed) || 0;
      const weight = Number(log.weight_kg) || 0;
      if (reps <= 0 && weight <= 0) continue;

      sessWorkingSets += 1;
      totalWorkingSets += 1;
      acc.workingSets += 1;

      const tonnage = weight > 0 && reps > 0 ? weight * reps : 0;
      sessTonnage += tonnage;
      totalTonnageKg += tonnage;
      acc.tonnageKg += tonnage;

      if (weight > 0) {
        weightedSetsCount += 1;
      }

      // Zona Ripetizioni
      if (reps > 0) {
        if (reps <= 5) {
          repCounts.strength_1_5.sets += 1;
          repCounts.strength_1_5.tonnageKg += tonnage;
        } else if (reps <= 10) {
          repCounts.hypertrophy_6_10.sets += 1;
          repCounts.hypertrophy_6_10.tonnageKg += tonnage;
        } else if (reps <= 15) {
          repCounts.metabolic_11_15.sets += 1;
          repCounts.metabolic_11_15.tonnageKg += tonnage;
        } else {
          repCounts.pump_16_plus.sets += 1;
          repCounts.pump_16_plus.tonnageKg += tonnage;
        }
      }

      // Intensità Relativa (%e1RM) e Indice INOL
      if (weight > 0 && reps > 0) {
        const exKey = meta?.exercise_catalog_id
          ? `cat:${meta.exercise_catalog_id}`
          : `name:${normalizeExerciseKey(meta?.name || log.exercise_id || 'unknown')}`;
        const best1RM = bestE1RMByExerciseKey.get(exKey) || 0;
        if (best1RM > 0) {
          const relPct = Math.min(100, (weight / best1RM) * 100);
          relIntensityTotalSum += relPct;
          relIntensityTotalCount += 1;
          acc.relIntensitySum += relPct;
          acc.relIntensityCount += 1;

          // INOL di Prilepin: reps / max(5, 100 - %1RM)
          const denom = Math.max(5, 100 - relPct);
          const setInol = Math.min(2.5, reps / denom);
          totalInol += setInol;
          acc.inolSum += setInol;
        }
      }

      // Effort (RPE / RIR)
      const setRpe = extractSetRpe(log);
      const rirFromCol =
        typeof log.rir === 'number' && !isNaN(log.rir) && log.rir >= 0 && log.rir <= 6
          ? log.rir
          : null;
      const effectiveRpe =
        setRpe !== null ? setRpe : rirFromCol !== null ? Math.min(10, 10 - rirFromCol) : null;

      if (effectiveRpe !== null) {
        sessHasSetRpe = true;
        rpeLoggedSetsCount += 1;
        rpeTotalSum += effectiveRpe;
        acc.rpeSum += effectiveRpe;
        acc.rpeCount += 1;

        if (effectiveRpe >= 7) {
          stimulatingSetsCount += 1;
          acc.stimulatingSets += 1;
        }

        if (effectiveRpe < 7) {
          rpeCounts.low_under_7 += 1;
        } else if (effectiveRpe <= 8) {
          rpeCounts.moderate_7_8 += 1;
        } else if (effectiveRpe <= 9) {
          rpeCounts.hard_85_9 += 1;
        } else {
          rpeCounts.max_95_10 += 1;
        }
      }
    }

    // Fallback controllato su session.rpe SOLO se la seduta non ha alcun RPE per serie
    if (
      !sessHasSetRpe &&
      sessWorkingSets > 0 &&
      typeof sess.rpe === 'number' &&
      sess.rpe >= 1 &&
      sess.rpe <= 10
    ) {
      acc.rpeSum += sess.rpe * sessWorkingSets;
      acc.rpeCount += sessWorkingSets;
      rpeTotalSum += sess.rpe * sessWorkingSets;
      rpeLoggedSetsCount += sessWorkingSets;
      if (sess.rpe >= 7) {
        stimulatingSetsCount += sessWorkingSets;
        acc.stimulatingSets += sessWorkingSets;
      }
      if (sess.rpe < 7) rpeCounts.low_under_7 += sessWorkingSets;
      else if (sess.rpe <= 8) rpeCounts.moderate_7_8 += sessWorkingSets;
      else if (sess.rpe <= 9) rpeCounts.hard_85_9 += sessWorkingSets;
      else rpeCounts.max_95_10 += sessWorkingSets;
    }

    // Densità seduta (solo durate realistiche 10–240 min)
    const durationMin = getSessionDurationMinutes(sess);
    if (durationMin !== null && sessWorkingSets > 0) {
      validDensitySessionsCount += 1;
      totalValidDurationMin += durationMin;
      validDensitySetsTotal += sessWorkingSets;
      validDensityTonnageTotal += sessTonnage;
      acc.durationMinutesSum += durationMin;
      acc.validDensitySetsSum += sessWorkingSets;
      acc.validDensityTonnageSum += sessTonnage;
    }

    timelineMap.set(bucketInfo.key, acc);
  }

  const timeline: IntensityEffortTimelinePoint[] = Array.from(timelineMap.values())
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
    .map((b) => ({
      key: b.key,
      label: b.label,
      dateIso: b.dateIso,
      avgRelativeIntensityPct:
        b.relIntensityCount > 0
          ? Math.round((b.relIntensitySum / b.relIntensityCount) * 10) / 10
          : null,
      avgRpe: b.rpeCount > 0 ? Math.round((b.rpeSum / b.rpeCount) * 10) / 10 : null,
      inol: Math.round(b.inolSum * 100) / 100,
      stimulatingSets: b.stimulatingSets,
      workingSets: b.workingSets,
      tonnageKg: Math.round(b.tonnageKg),
      setsPerMinute:
        b.durationMinutesSum > 0
          ? Math.round((b.validDensitySetsSum / b.durationMinutesSum) * 100) / 100
          : null,
      kgPerMinute:
        b.durationMinutesSum > 0 ? Math.round(b.validDensityTonnageSum / b.durationMinutesSum) : null,
      sessionsCount: b.sessionsCount,
    }));

  const avgRelativeIntensityPct =
    relIntensityTotalCount > 0
      ? Math.round((relIntensityTotalSum / relIntensityTotalCount) * 10) / 10
      : null;

  const avgRpe =
    rpeLoggedSetsCount > 0 ? Math.round((rpeTotalSum / rpeLoggedSetsCount) * 10) / 10 : null;

  const rpeCoveragePct =
    totalWorkingSets > 0 ? Math.round((rpeLoggedSetsCount / totalWorkingSets) * 100) : 0;

  const stimulatingSetsPct =
    rpeLoggedSetsCount > 0 ? Math.round((stimulatingSetsCount / rpeLoggedSetsCount) * 100) : null;

  const avgSessionInol =
    periodSessions.length > 0 && relIntensityTotalCount > 0
      ? Math.round((totalInol / periodSessions.length) * 100) / 100
      : null;

  const weeksInPeriod = Math.max(1, timeframeDays / 7);
  const weeklyInol =
    relIntensityTotalCount > 0 ? Math.round((totalInol / weeksInPeriod) * 100) / 100 : null;

  let inolZone: IntensityEffortDensityReport['inolZone'] = 'no_data';
  if (avgSessionInol !== null) {
    if (avgSessionInol < 1.0) inolZone = 'light';
    else if (avgSessionInol <= 2.2) inolZone = 'optimal';
    else inolZone = 'heavy';
  }

  const avgSessionDurationMin =
    validDensitySessionsCount > 0
      ? Math.round(totalValidDurationMin / validDensitySessionsCount)
      : null;
  const avgSetsPerMinute =
    totalValidDurationMin > 0
      ? Math.round((validDensitySetsTotal / totalValidDurationMin) * 100) / 100
      : null;
  const avgKgPerMinute =
    totalValidDurationMin > 0 ? Math.round(validDensityTonnageTotal / totalValidDurationMin) : null;

  const totalRepClassifiedSets =
    repCounts.strength_1_5.sets +
    repCounts.hypertrophy_6_10.sets +
    repCounts.metabolic_11_15.sets +
    repCounts.pump_16_plus.sets;

  const repZones: RepZoneBucket[] = [
    {
      id: 'strength_1_5',
      label: 'Forza / Tensione Massimale',
      rangeLabel: '1–5 rep',
      sets: repCounts.strength_1_5.sets,
      pct:
        totalRepClassifiedSets > 0
          ? Math.round((repCounts.strength_1_5.sets / totalRepClassifiedSets) * 100)
          : 0,
      tonnageKg: Math.round(repCounts.strength_1_5.tonnageKg),
      colorClass: 'text-rose-300',
      barHex: '#f43f5e',
    },
    {
      id: 'hypertrophy_6_10',
      label: 'Ipertrofia Meccanica',
      rangeLabel: '6–10 rep',
      sets: repCounts.hypertrophy_6_10.sets,
      pct:
        totalRepClassifiedSets > 0
          ? Math.round((repCounts.hypertrophy_6_10.sets / totalRepClassifiedSets) * 100)
          : 0,
      tonnageKg: Math.round(repCounts.hypertrophy_6_10.tonnageKg),
      colorClass: 'text-amber-300',
      barHex: '#f59e0b',
    },
    {
      id: 'metabolic_11_15',
      label: 'Ipertrofia Metabolica',
      rangeLabel: '11–15 rep',
      sets: repCounts.metabolic_11_15.sets,
      pct:
        totalRepClassifiedSets > 0
          ? Math.round((repCounts.metabolic_11_15.sets / totalRepClassifiedSets) * 100)
          : 0,
      tonnageKg: Math.round(repCounts.metabolic_11_15.tonnageKg),
      colorClass: 'text-sky-300',
      barHex: '#38bdf8',
    },
    {
      id: 'pump_16_plus',
      label: 'Resistenza / Pump',
      rangeLabel: '16+ rep',
      sets: repCounts.pump_16_plus.sets,
      pct:
        totalRepClassifiedSets > 0
          ? Math.round((repCounts.pump_16_plus.sets / totalRepClassifiedSets) * 100)
          : 0,
      tonnageKg: Math.round(repCounts.pump_16_plus.tonnageKg),
      colorClass: 'text-emerald-300',
      barHex: '#10b981',
    },
  ];

  const rpeZones: RpeZoneBucket[] = [
    {
      id: 'low_under_7',
      label: 'Buffer Alto / Deload',
      rangeLabel: 'RPE < 7',
      sets: rpeCounts.low_under_7,
      pct: rpeLoggedSetsCount > 0 ? Math.round((rpeCounts.low_under_7 / rpeLoggedSetsCount) * 100) : 0,
      colorClass: 'text-slate-300',
      barHex: '#64748b',
    },
    {
      id: 'moderate_7_8',
      label: 'Accumulo Sostenibile (RIR 2–3)',
      rangeLabel: 'RPE 7–8',
      sets: rpeCounts.moderate_7_8,
      pct:
        rpeLoggedSetsCount > 0 ? Math.round((rpeCounts.moderate_7_8 / rpeLoggedSetsCount) * 100) : 0,
      colorClass: 'text-emerald-300',
      barHex: '#10b981',
    },
    {
      id: 'hard_85_9',
      label: 'Stimolo Alto (RIR 1–1.5)',
      rangeLabel: 'RPE 8.5–9',
      sets: rpeCounts.hard_85_9,
      pct: rpeLoggedSetsCount > 0 ? Math.round((rpeCounts.hard_85_9 / rpeLoggedSetsCount) * 100) : 0,
      colorClass: 'text-amber-300',
      barHex: '#f59e0b',
    },
    {
      id: 'max_95_10',
      label: 'Cedimento / Picco (RIR 0–0.5)',
      rangeLabel: 'RPE 9.5–10',
      sets: rpeCounts.max_95_10,
      pct: rpeLoggedSetsCount > 0 ? Math.round((rpeCounts.max_95_10 / rpeLoggedSetsCount) * 100) : 0,
      colorClass: 'text-rose-300',
      barHex: '#f43f5e',
    },
  ];

  // Insight sintetici automatici
  const insights: string[] = [];
  if (avgRelativeIntensityPct !== null) {
    if (avgRelativeIntensityPct >= 82) {
      insights.push(
        `Intensità media alta (${avgRelativeIntensityPct}% e1RM): blocco orientato a forza neurale / picco.`
      );
    } else if (avgRelativeIntensityPct >= 68) {
      insights.push(
        `Intensità media nella fascia ipertrofica ottimale (${avgRelativeIntensityPct}% e1RM).`
      );
    } else {
      insights.push(
        `Intensità media moderata (${avgRelativeIntensityPct}% e1RM): stimolo metabolico / alto volume.`
      );
    }
  }
  if (avgRpe !== null && stimulatingSetsPct !== null) {
    if (avgRpe >= 9.1) {
      insights.push(
        `Effort medio molto vicino al cedimento (RPE ${avgRpe}) — monitora fatica sistemica e recupero.`
      );
    } else if (avgRpe >= 7.5) {
      insights.push(
        `${stimulatingSetsPct}% delle serie con RPE rilevato sono Stimulating Sets (RPE ≥ 7, media ${avgRpe}).`
      );
    } else {
      insights.push(
        `Effort medio conservativo (RPE ${avgRpe}): margine ampio per progredire carico o densità.`
      );
    }
  } else if (totalWorkingSets > 0 && rpeLoggedSetsCount === 0) {
    insights.push(
      'Nessun RPE registrato nel periodo: invita l’atleta a inserire RPE/RIR nel Player per attivare gli Stimulating Sets.'
    );
  }
  if (avgSetsPerMinute !== null && avgKgPerMinute !== null) {
    insights.push(
      `Densità reale: ${avgSetsPerMinute} serie/min (${avgKgPerMinute} kg/min) su una durata media di ${avgSessionDurationMin} min.`
    );
  }

  return {
    periodLabel,
    sessionsAnalyzed: periodSessions.length,
    totalWorkingSets,
    weightedSetsCount,
    totalTonnageKg: Math.round(totalTonnageKg),
    avgRelativeIntensityPct,
    avgRpe,
    rpeLoggedSetsCount,
    rpeCoveragePct,
    stimulatingSetsCount,
    stimulatingSetsPct,
    avgSessionInol,
    weeklyInol,
    inolZone,
    avgSessionDurationMin,
    avgSetsPerMinute,
    avgKgPerMinute,
    validDensitySessionsCount,
    timeline,
    repZones,
    rpeZones,
    insights,
  };
}

// ─── FUNZIONE 2: CALCOLO PILASTRO 5 (DISTRIBUZIONE DEL LAVORO) ─────────────

const ROLE_META: Record<
  RoleBucketKey,
  { colorHex: string; badgeClass: string; order: number }
> = {
  Fondamentale: {
    colorHex: '#f59e0b',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    order: 1,
  },
  Complementare: {
    colorHex: '#38bdf8',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    order: 2,
  },
  Isolamento: {
    colorHex: '#a855f7',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
    order: 3,
  },
  Tecnico: {
    colorHex: '#10b981',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    order: 4,
  },
  'Prehab / Riabilitativo': {
    colorHex: '#2dd4bf',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
    order: 5,
  },
  'Non Classificato': {
    colorHex: '#64748b',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    order: 6,
  },
};

function aggregateWorkDistribution(
  items: Array<{
    name: string;
    catalogId?: string | null;
    sets: number;
    tonnageKg: number;
  }>,
  libraryExercises: ExerciseItem[],
  source: 'executed' | 'prescribed'
): WorkDistributionReport {
  const lookup = buildLibraryLookup(libraryExercises);

  const roleAcc = new Map<
    RoleBucketKey,
    { sets: number; tonnageKg: number; exercises: Map<string, number> }
  >();
  const patternCounts = {
    horizontal_push: 0,
    horizontal_pull: 0,
    vertical_push: 0,
    vertical_pull: 0,
    knee_dominant: 0,
    hip_dominant: 0,
  };
  const equipAcc: Record<EquipmentGroupItem['id'], { sets: number; tonnageKg: number }> = {
    free_weights: { sets: 0, tonnageKg: 0 },
    machines_cables: { sets: 0, tonnageKg: 0 },
    bodyweight: { sets: 0, tonnageKg: 0 },
    other: { sets: 0, tonnageKg: 0 },
  };
  const symAcc: Record<SymmetryGroupItem['id'], number> = {
    Bilaterale: 0,
    Unilaterale: 0,
    Alternato: 0,
  };

  let totalWorkingSets = 0;
  let totalTonnageKg = 0;
  let classifiedSets = 0;

  for (const item of items) {
    if (item.sets <= 0) continue;
    const cls = resolveExerciseClassification(item.name, item.catalogId, lookup);

    totalWorkingSets += item.sets;
    totalTonnageKg += item.tonnageKg;
    if (cls.isClassified) classifiedSets += item.sets;

    const rEntry = roleAcc.get(cls.role) || {
      sets: 0,
      tonnageKg: 0,
      exercises: new Map<string, number>(),
    };
    rEntry.sets += item.sets;
    rEntry.tonnageKg += item.tonnageKg;
    rEntry.exercises.set(item.name, (rEntry.exercises.get(item.name) || 0) + item.sets);
    roleAcc.set(cls.role, rEntry);

    const patCat = classifyPatternCategory(cls.pattern);
    if (patCat) {
      patternCounts[patCat] += item.sets;
    }

    const eqBucket = classifyEquipmentBucket(cls.equipment);
    equipAcc[eqBucket].sets += item.sets;
    equipAcc[eqBucket].tonnageKg += item.tonnageKg;

    const symKey: SymmetryGroupItem['id'] = cls.bilaterality || 'Bilaterale';
    symAcc[symKey] += item.sets;
  }

  const allRoleKeys: RoleBucketKey[] = [
    'Fondamentale',
    'Complementare',
    'Isolamento',
    'Tecnico',
    'Prehab / Riabilitativo',
    'Non Classificato',
  ];

  const roles: RoleDistributionItem[] = allRoleKeys
    .map((role) => {
      const data = roleAcc.get(role);
      const sets = data ? Math.round(data.sets * 10) / 10 : 0;
      const tonnageKg = data ? Math.round(data.tonnageKg) : 0;
      const topExercises = data
        ? Array.from(data.exercises.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([n]) => n)
        : [];
      return {
        role,
        sets,
        setsPct: totalWorkingSets > 0 ? Math.round((sets / totalWorkingSets) * 100) : 0,
        tonnageKg,
        tonnagePct: totalTonnageKg > 0 ? Math.round((tonnageKg / totalTonnageKg) * 100) : 0,
        exercisesCount: data ? data.exercises.size : 0,
        topExercises,
        colorHex: ROLE_META[role].colorHex,
        badgeClass: ROLE_META[role].badgeClass,
      };
    })
    .filter((r) => r.sets > 0 || ['Fondamentale', 'Complementare', 'Isolamento'].includes(r.role));

  const patternBalances: PatternBalancePair[] = [
    evaluatePatternBalance(
      'horizontal_push_pull',
      'Piano Orizzontale (Petto vs Dorso)',
      'Spinta Orizzontale',
      'Trazione Orizzontale',
      Math.round(patternCounts.horizontal_push * 10) / 10,
      Math.round(patternCounts.horizontal_pull * 10) / 10,
      0.75,
      1.25
    ),
    evaluatePatternBalance(
      'vertical_push_pull',
      'Piano Verticale (Spalle/Dip vs Trazioni/Lat)',
      'Spinta Verticale',
      'Trazione Verticale',
      Math.round(patternCounts.vertical_push * 10) / 10,
      Math.round(patternCounts.vertical_pull * 10) / 10,
      0.6,
      1.2
    ),
    evaluatePatternBalance(
      'knee_vs_hip',
      'Arti Inferiori (Ginocchio vs Anca)',
      'Dominante Ginocchio (Squat)',
      'Dominante Anca (Hinge)',
      Math.round(patternCounts.knee_dominant * 10) / 10,
      Math.round(patternCounts.hip_dominant * 10) / 10,
      0.75,
      1.45
    ),
  ];

  const rawEquipmentGroups: EquipmentGroupItem[] = [
    {
      id: 'free_weights',
      label: 'Pesi Liberi (Bilanciere / Manubri)',
      sets: Math.round(equipAcc.free_weights.sets * 10) / 10,
      setsPct:
        totalWorkingSets > 0 ? Math.round((equipAcc.free_weights.sets / totalWorkingSets) * 100) : 0,
      tonnageKg: Math.round(equipAcc.free_weights.tonnageKg),
      colorHex: '#f59e0b',
    },
    {
      id: 'machines_cables',
      label: 'Macchine, Cavi & Multipower',
      sets: Math.round(equipAcc.machines_cables.sets * 10) / 10,
      setsPct:
        totalWorkingSets > 0
          ? Math.round((equipAcc.machines_cables.sets / totalWorkingSets) * 100)
          : 0,
      tonnageKg: Math.round(equipAcc.machines_cables.tonnageKg),
      colorHex: '#38bdf8',
    },
    {
      id: 'bodyweight',
      label: 'Corpo Libero & Elastici',
      sets: Math.round(equipAcc.bodyweight.sets * 10) / 10,
      setsPct:
        totalWorkingSets > 0 ? Math.round((equipAcc.bodyweight.sets / totalWorkingSets) * 100) : 0,
      tonnageKg: Math.round(equipAcc.bodyweight.tonnageKg),
      colorHex: '#10b981',
    },
    {
      id: 'other',
      label: 'Altro / Non specificato',
      sets: Math.round(equipAcc.other.sets * 10) / 10,
      setsPct:
        totalWorkingSets > 0 ? Math.round((equipAcc.other.sets / totalWorkingSets) * 100) : 0,
      tonnageKg: Math.round(equipAcc.other.tonnageKg),
      colorHex: '#64748b',
    },
  ];
  const equipmentGroups = rawEquipmentGroups.filter((g) => g.sets > 0 || g.id !== 'other');

  const symmetryGroups: SymmetryGroupItem[] = [
    {
      id: 'Bilaterale',
      label: 'Bilaterale',
      sets: Math.round(symAcc.Bilaterale * 10) / 10,
      setsPct: totalWorkingSets > 0 ? Math.round((symAcc.Bilaterale / totalWorkingSets) * 100) : 0,
      colorHex: '#f59e0b',
    },
    {
      id: 'Unilaterale',
      label: 'Unilaterale',
      sets: Math.round(symAcc.Unilaterale * 10) / 10,
      setsPct: totalWorkingSets > 0 ? Math.round((symAcc.Unilaterale / totalWorkingSets) * 100) : 0,
      colorHex: '#a855f7',
    },
    {
      id: 'Alternato',
      label: 'Alternato',
      sets: Math.round(symAcc.Alternato * 10) / 10,
      setsPct: totalWorkingSets > 0 ? Math.round((symAcc.Alternato / totalWorkingSets) * 100) : 0,
      colorHex: '#38bdf8',
    },
  ];

  return {
    source,
    totalWorkingSets: Math.round(totalWorkingSets * 10) / 10,
    totalTonnageKg: Math.round(totalTonnageKg),
    classifiedSetsPct:
      totalWorkingSets > 0 ? Math.round((classifiedSets / totalWorkingSets) * 100) : 0,
    roles,
    patternBalances,
    equipmentGroups,
    symmetryGroups,
  };
}

/**
 * Calcola la Distribuzione del Lavoro dai logbook reali eseguiti nel periodo.
 */
export function calculateWorkDistributionFromLogs(params: {
  athleteId: string;
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
  libraryExercises: ExerciseItem[];
  timeframeDays: number;
}): WorkDistributionReport {
  const { athleteId, sessions, logs, exerciseMetaMap, libraryExercises, timeframeDays } = params;
  const cutoffMs = Date.now() - timeframeDays * 24 * 60 * 60 * 1000;

  const periodSessionIds = new Set(
    sessions
      .filter((s) => {
        if (s.athlete_id !== athleteId || !s.end_time) return false;
        const ts = new Date(s.end_time || s.start_time || 0).getTime();
        return ts >= cutoffMs;
      })
      .map((s) => s.id)
  );

  const grouped = new Map<
    string,
    { name: string; catalogId?: string | null; sets: number; tonnageKg: number }
  >();

  for (const log of logs) {
    if (!periodSessionIds.has(log.session_id)) continue;
    const meta = log.exercise_id ? exerciseMetaMap.get(log.exercise_id) : undefined;
    if (log.is_warmup || meta?.is_warmup) continue;

    const name = meta?.name || 'Esercizio';
    const key = meta?.exercise_catalog_id
      ? `cat:${meta.exercise_catalog_id}`
      : `name:${normalizeExerciseKey(name)}`;

    const weight = Number(log.weight_kg) || 0;
    const reps = Number(log.reps_completed) || 0;
    const tonnage = weight > 0 && reps > 0 ? weight * reps : 0;

    const cur = grouped.get(key) || {
      name,
      catalogId: meta?.exercise_catalog_id ?? null,
      sets: 0,
      tonnageKg: 0,
    };
    cur.sets += 1;
    cur.tonnageKg += tonnage;
    grouped.set(key, cur);
  }

  return aggregateWorkDistribution(Array.from(grouped.values()), libraryExercises, 'executed');
}

/**
 * Calcola la Distribuzione del Lavoro dalla scheda attiva o nel Workout Builder (programmato).
 */
export function calculateWorkDistributionFromProgram(params: {
  exercises: Array<
    Pick<Partial<WorkoutExercise>, 'name' | 'sets' | 'is_warmup' | 'exercise_catalog_id'>
  >;
  libraryExercises: ExerciseItem[];
}): WorkDistributionReport {
  const { exercises, libraryExercises } = params;
  const items = exercises
    .filter((ex) => !ex.is_warmup && Boolean(ex.name) && (Number(ex.sets) || 0) > 0)
    .map((ex) => ({
      name: ex.name || 'Esercizio',
      catalogId: ex.exercise_catalog_id ?? null,
      sets: Number(ex.sets) || 0,
      tonnageKg: 0,
    }));

  return aggregateWorkDistribution(items, libraryExercises, 'prescribed');
}
