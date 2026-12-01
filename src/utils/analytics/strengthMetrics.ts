import { ExerciseItem, ExerciseRole, SystemicCost } from '../../types/exercise';
import {
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from '../../pages/analytics/components/AthleteWorkoutHistorySection';

export interface ExerciseSetPerformance {
  setNumber: number;
  reps: number;
  weightKg: number;
  rpe: number | null;
  rir: number | null;
  e1RM: number;
  e1RMRpeAdjusted: number;
  tonnageKg: number;
  isWarmup: boolean;
}

export interface ExerciseSessionPerformance {
  sessionId: string;
  dateIso: string;
  dateFormatted: string;
  label: string;
  workoutId?: string;
  workoutTitle: string;
  weekNum?: number;
  dayName?: string;
  maxWeightKg: number;
  avgWeightKg: number;
  maxReps: number;
  avgReps: number;
  totalVolumeKg: number;
  setsCount: number;
  workingSetsCount: number;
  bestE1RM: number;
  bestE1RMRpeAdjusted: number;
  avgRpe: number | null;
  setsSummary: string;
  prescribedSummary?: string;
  isPR: boolean;
  sets: ExerciseSetPerformance[];
}

export interface RepRangePRRecord {
  bracketLabel: string;
  minReps: number;
  maxReps: number;
  weightKg: number;
  reps: number;
  e1RM: number;
  dateFormatted: string;
}

export type ExerciseTrendStatus =
  | 'progressing'
  | 'stable'
  | 'plateau'
  | 'regressing'
  | 'insufficient_data';

export interface CanonicalExerciseAnalytics {
  key: string;
  name: string;
  catalogId?: string | null;
  category?: string;
  role?: ExerciseRole | null;
  systemicCost?: SystemicCost | null;
  equipment?: string;
  isInActiveWorkout: boolean;
  dayName?: string;
  prescribedSets?: number;
  prescribedReps?: string;
  prescribedRir?: string;
  isBodyweight: boolean;
  sessions: ExerciseSessionPerformance[];
  repRangePRs: RepRangePRRecord[];
  allTimeBestE1RM: number;
  allTimeBestE1RMDate?: string;
  allTimeBestWeightKg: number;
  allTimeBestVolumeKg: number;
  latestE1RM: number;
  deltaE1RMKg: number;
  deltaE1RMPercent: number;
  trendStatus: ExerciseTrendStatus;
  plateauSessionsCount: number;
}

/**
 * Chiave canonica normalizzata per evitare mismatch maiuscole/minuscole o spazi doppi
 * tra workout_exercises, exercise_logs e catalogo exercises.
 */
export function normalizeExerciseKey(name: string): string {
  return (name || '').toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Estrae l'RPE numerico da una riga di exercise_logs (prima dalla colonna strutturata,
 * poi fallback su regex retrocompatibile nelle note legacy "RPE: 8.5").
 */
export function extractSetRpe(log: { rpe?: number | null; notes?: string }): number | null {
  if (typeof log.rpe === 'number' && !isNaN(log.rpe) && log.rpe >= 1 && log.rpe <= 10) {
    return Math.round(log.rpe * 10) / 10;
  }
  if (log.notes) {
    const match = log.notes.match(/RPE:\s*([\d]+(?:[.,][\d]+)?)/i);
    if (match) {
      const parsed = parseFloat(match[1].replace(',', '.'));
      if (!isNaN(parsed) && parsed >= 1 && parsed <= 10) {
        return Math.round(parsed * 10) / 10;
      }
    }
  }
  return null;
}

/**
 * Formula Brzycki standard per stima 1RM (affidabile per 1–15 reps con carico > 0).
 */
export function calculateBrzycki1RM(weightKg: number, reps: number): number {
  if (!weightKg || weightKg <= 0 || !reps || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  const clampedReps = Math.min(reps, 15);
  const raw = weightKg * (36 / (37 - clampedReps));
  return Math.round(raw * 10) / 10;
}

/**
 * Stima 1RM aggiustata per RPE/RIR (stile Helms / Tuchscherer):
 * incorpora le ripetizioni in riserva (RIR = 10 - RPE) nelle ripetizioni effettive al cedimento,
 * evitando cali artificiali dell'e1RM durante settimane di accumulo o deload a buffer alto.
 */
export function calculateRpeAdjustedE1RM(
  weightKg: number,
  reps: number,
  rpe?: number | null
): number {
  if (!weightKg || weightKg <= 0 || !reps || reps <= 0) return 0;
  if (rpe !== undefined && rpe !== null && rpe >= 5.5 && rpe <= 10) {
    const rir = Math.max(0, 10 - rpe);
    const effectiveReps = Math.min(15, reps + rir);
    if (effectiveReps <= 1) return Math.round(weightKg * 10) / 10;
    const raw = weightKg * (36 / (37 - effectiveReps));
    return Math.round(raw * 10) / 10;
  }
  return calculateBrzycki1RM(weightKg, reps);
}

/**
 * Costruisce il catalogo completo di performance per ogni esercizio dell'atleta,
 * aggregando lo storico in continuità attraverso tutti i mesocicli e le schede.
 */
export function buildCanonicalExerciseCatalog(params: {
  athleteId: string;
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
  activeWorkoutId?: string;
  activeWorkoutTitle?: string;
  keyExerciseNames?: string[];
  libraryExercises?: ExerciseItem[];
}): Map<string, CanonicalExerciseAnalytics> {
  const {
    athleteId,
    sessions,
    logs,
    exerciseMetaMap,
    activeWorkoutId,
    activeWorkoutTitle = 'Scheda Attiva',
    keyExerciseNames = [],
    libraryExercises = [],
  } = params;

  // Indici veloci libreria esercizi
  const libById = new Map<string, ExerciseItem>();
  const libByNormName = new Map<string, ExerciseItem>();
  libraryExercises.forEach((ex) => {
    libById.set(ex.id, ex);
    libByNormName.set(normalizeExerciseKey(ex.name), ex);
  });

  const resolveLibExercise = (name: string, catalogId?: string | null): ExerciseItem | undefined => {
    if (catalogId && libById.has(catalogId)) return libById.get(catalogId);
    return libByNormName.get(normalizeExerciseKey(name));
  };

  interface MutableExerciseBucket {
    key: string;
    name: string;
    catalogId?: string | null;
    lib?: ExerciseItem;
    isInActiveWorkout: boolean;
    dayName?: string;
    prescribedSets?: number;
    prescribedReps?: string;
    prescribedRir?: string;
    sessions: ExerciseSessionPerformance[];
  }

  const buckets = new Map<string, MutableExerciseBucket>();

  const ensureBucket = (
    rawName: string,
    opts?: {
      catalogId?: string | null;
      isInActiveWorkout?: boolean;
      dayName?: string;
      prescribedSets?: number;
      prescribedReps?: string;
      prescribedRir?: string;
    }
  ): MutableExerciseBucket => {
    const cleanName = rawName.trim() || 'Esercizio';
    const lib = resolveLibExercise(cleanName, opts?.catalogId);
    const key = lib ? `cat:${lib.id}` : `name:${normalizeExerciseKey(cleanName)}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      // Controlla eventuale chiave per nome se precedentemente creato senza catalog match
      const nameFallbackKey = `name:${normalizeExerciseKey(cleanName)}`;
      const existingByName = buckets.get(nameFallbackKey);
      if (existingByName) {
        bucket = existingByName;
      } else {
        bucket = {
          key,
          name: lib?.name || cleanName,
          catalogId: lib?.id || opts?.catalogId || null,
          lib,
          isInActiveWorkout: Boolean(opts?.isInActiveWorkout),
          dayName: opts?.dayName,
          prescribedSets: opts?.prescribedSets,
          prescribedReps: opts?.prescribedReps,
          prescribedRir: opts?.prescribedRir,
          sessions: [],
        };
        buckets.set(key, bucket);
      }
    }

    if (opts?.isInActiveWorkout) {
      bucket.isInActiveWorkout = true;
      if (opts.dayName && !bucket.dayName) bucket.dayName = opts.dayName;
      if (opts.prescribedSets && !bucket.prescribedSets) bucket.prescribedSets = opts.prescribedSets;
      if (opts.prescribedReps && !bucket.prescribedReps) bucket.prescribedReps = opts.prescribedReps;
      if (opts.prescribedRir && !bucket.prescribedRir) bucket.prescribedRir = opts.prescribedRir;
    }

    return bucket;
  };

  // 1. Popola prima tutti gli esercizi della scheda attiva dell'atleta
  exerciseMetaMap.forEach((meta) => {
    if (!meta.name || !meta.name.trim()) return;
    const isForActive = activeWorkoutId ? meta.workout_id === activeWorkoutId : false;
    if (isForActive) {
      ensureBucket(meta.name, {
        catalogId: meta.exercise_catalog_id,
        isInActiveWorkout: true,
        dayName: meta.day_name,
        prescribedSets: meta.sets,
        prescribedReps: meta.reps_target,
        prescribedRir: meta.rir_target,
      });
    }
  });

  // Integra esercizi chiave del report se non già presenti
  keyExerciseNames.forEach((name) => {
    if (name && name.trim()) {
      ensureBucket(name, { isInActiveWorkout: false });
    }
  });

  // 2. Indicizza log per sessionId in O(N)
  const logsBySession = new Map<string, RawExerciseLogItem[]>();
  logs.forEach((l) => {
    if (!logsBySession.has(l.session_id)) logsBySession.set(l.session_id, []);
    logsBySession.get(l.session_id)!.push(l);
  });

  // 3. Processa cronologicamente tutte le sessioni completate dell'atleta
  const athleteSessions = sessions
    .filter((s) => s.athlete_id === athleteId && (s.end_time || s.start_time))
    .sort(
      (a, b) =>
        new Date(a.start_time || a.end_time || 0).getTime() -
        new Date(b.start_time || b.end_time || 0).getTime()
    );

  athleteSessions.forEach((sess) => {
    const sessLogs = logsBySession.get(sess.id);
    if (!sessLogs || sessLogs.length === 0) return;

    const sessGroups = new Map<
      string,
      {
        displayName: string;
        catalogId?: string | null;
        prescribedSummary?: string;
        sets: ExerciseSetPerformance[];
      }
    >();

    sessLogs.forEach((l) => {
      const meta = l.exercise_id ? exerciseMetaMap.get(l.exercise_id) : undefined;
      const exName = (meta?.name || 'Esercizio').trim();
      const lib = resolveLibExercise(exName, meta?.exercise_catalog_id);
      const canonicalKey = lib ? `cat:${lib.id}` : `name:${normalizeExerciseKey(exName)}`;

      if (!sessGroups.has(canonicalKey)) {
        const prescribedSummary =
          meta?.sets && meta?.reps_target
            ? `${meta.sets}×${meta.reps_target}${meta.rir_target ? ` @ ${meta.rir_target}` : ''}`
            : undefined;
        sessGroups.set(canonicalKey, {
          displayName: lib?.name || exName,
          catalogId: lib?.id || meta?.exercise_catalog_id || null,
          prescribedSummary,
          sets: [],
        });
      }

      const reps = Math.max(0, Number(l.reps_completed) || 0);
      const weightKg = Math.max(0, Number(l.weight_kg) || 0);
      const rpe = extractSetRpe(l);
      const rir =
        typeof l.rir === 'number' && !isNaN(l.rir)
          ? l.rir
          : rpe !== null && rpe >= 5
          ? Math.round(Math.max(0, 10 - rpe) * 10) / 10
          : null;
      const isWarmup = Boolean(l.is_warmup || meta?.is_warmup);

      const e1RM =
        !isWarmup && weightKg > 0 && reps >= 1 && reps <= 15
          ? typeof l.estimated_1rm === 'number' && l.estimated_1rm > 0
            ? Math.round(l.estimated_1rm * 10) / 10
            : calculateBrzycki1RM(weightKg, reps)
          : 0;
      const e1RMRpeAdjusted =
        !isWarmup && weightKg > 0 && reps >= 1 && reps <= 15
          ? calculateRpeAdjustedE1RM(weightKg, reps, rpe)
          : 0;

      const group = sessGroups.get(canonicalKey)!;
      group.sets.push({
        setNumber: Number(l.set_number) || group.sets.length + 1,
        reps,
        weightKg,
        rpe,
        rir,
        e1RM,
        e1RMRpeAdjusted,
        tonnageKg: isWarmup ? 0 : Math.round(weightKg * reps * 10) / 10,
        isWarmup,
      });
    });

    const dt = new Date(sess.end_time || sess.start_time || Date.now());
    const dateIso = dt.toISOString();
    const dateFormatted = dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
    const workoutTitle = sess.workouts?.title?.trim() || activeWorkoutTitle;

    sessGroups.forEach(({ displayName, catalogId, prescribedSummary, sets }) => {
      sets.sort((a, b) => a.setNumber - b.setNumber);
      const bucket = ensureBucket(displayName, {
        catalogId,
        isInActiveWorkout: activeWorkoutId ? sess.workout_id === activeWorkoutId : false,
        dayName: sess.day_name,
      });

      const workingSets = sets.filter((s) => !s.isWarmup);
      const effectiveSets = workingSets.length > 0 ? workingSets : sets;

      const weights = effectiveSets.map((s) => s.weightKg);
      const weightedOnly = weights.filter((w) => w > 0);
      const repsList = effectiveSets.map((s) => s.reps);
      const rpeList = effectiveSets.map((s) => s.rpe).filter((r): r is number => r !== null);

      const maxW = weights.length > 0 ? Math.max(...weights) : 0;
      const avgW =
        weightedOnly.length > 0
          ? Math.round((weightedOnly.reduce((a, b) => a + b, 0) / weightedOnly.length) * 10) / 10
          : 0;
      const maxR = repsList.length > 0 ? Math.max(...repsList) : 0;
      const avgR =
        repsList.length > 0
          ? Math.round((repsList.reduce((a, b) => a + b, 0) / repsList.length) * 10) / 10
          : 0;
      const totalVol = Math.round(effectiveSets.reduce((sum, s) => sum + s.tonnageKg, 0));
      const bestE1RM = effectiveSets.reduce((m, s) => Math.max(m, s.e1RM), 0);
      const bestE1RMRpeAdjusted = effectiveSets.reduce((m, s) => Math.max(m, s.e1RMRpeAdjusted), 0);
      const avgRpe =
        rpeList.length > 0
          ? Math.round((rpeList.reduce((a, b) => a + b, 0) / rpeList.length) * 10) / 10
          : null;

      // Sintesi leggibile serie
      const sameWeight = weights.every((w) => w === weights[0]);
      const sameReps = repsList.every((r) => r === repsList[0]);
      let setsSummary = '';
      if (maxW > 0) {
        setsSummary =
          sameWeight && sameReps
            ? `${effectiveSets.length}×${repsList[0]} @ ${weights[0]} kg`
            : `${effectiveSets.length} serie • Top ${maxW} kg × ${
                effectiveSets.find((s) => s.weightKg === maxW)?.reps || maxR
              }`;
      } else {
        setsSummary = sameReps
          ? `${effectiveSets.length}×${repsList[0]} reps (Corpo Libero)`
          : `${effectiveSets.length} serie (Max ${maxR} reps)`;
      }

      bucket.sessions.push({
        sessionId: sess.id,
        dateIso,
        dateFormatted,
        label: sess.week_number ? `W${sess.week_number} · ${dateFormatted}` : dateFormatted,
        workoutId: sess.workout_id,
        workoutTitle,
        weekNum: sess.week_number,
        dayName: sess.day_name,
        maxWeightKg: maxW,
        avgWeightKg: avgW,
        maxReps: maxR,
        avgReps: avgR,
        totalVolumeKg: totalVol,
        setsCount: sets.length,
        workingSetsCount: effectiveSets.length,
        bestE1RM,
        bestE1RMRpeAdjusted,
        avgRpe,
        setsSummary,
        prescribedSummary,
        isPR: false,
        sets,
      });
    });
  });

  // 4. Finalizza PR storici, rep-range PR e Plateau Detector per ogni esercizio
  const result = new Map<string, CanonicalExerciseAnalytics>();

  const repBrackets: Array<{ label: string; min: number; max: number }> = [
    { label: '1RM', min: 1, max: 1 },
    { label: '3RM', min: 2, max: 4 },
    { label: '5RM', min: 5, max: 6 },
    { label: '8RM', min: 7, max: 9 },
    { label: '10+RM', min: 10, max: 15 },
  ];

  buckets.forEach((bucket) => {
    const isBodyweight =
      bucket.sessions.length > 0 && bucket.sessions.every((s) => s.maxWeightKg === 0);

    let runningBestE1RM = 0;
    let allTimeBestE1RM = 0;
    let allTimeBestE1RMDate: string | undefined;
    let allTimeBestWeightKg = 0;
    let allTimeBestVolumeKg = 0;

    const bracketBest = new Map<string, RepRangePRRecord>();

    bucket.sessions.forEach((sess) => {
      if (sess.bestE1RM > runningBestE1RM) {
        if (runningBestE1RM > 0) {
          sess.isPR = true;
        }
        runningBestE1RM = sess.bestE1RM;
      }
      if (sess.bestE1RM > allTimeBestE1RM) {
        allTimeBestE1RM = sess.bestE1RM;
        allTimeBestE1RMDate = sess.dateFormatted;
      }
      if (sess.maxWeightKg > allTimeBestWeightKg) {
        allTimeBestWeightKg = sess.maxWeightKg;
      }
      if (sess.totalVolumeKg > allTimeBestVolumeKg) {
        allTimeBestVolumeKg = sess.totalVolumeKg;
      }

      sess.sets.forEach((st) => {
        if (st.isWarmup || st.weightKg <= 0 || st.reps <= 0) return;
        const bracket = repBrackets.find((b) => st.reps >= b.min && st.reps <= b.max);
        if (!bracket) return;
        const prev = bracketBest.get(bracket.label);
        if (
          !prev ||
          st.weightKg > prev.weightKg ||
          (st.weightKg === prev.weightKg && st.reps > prev.reps)
        ) {
          bracketBest.set(bracket.label, {
            bracketLabel: bracket.label,
            minReps: bracket.min,
            maxReps: bracket.max,
            weightKg: st.weightKg,
            reps: st.reps,
            e1RM: st.e1RM,
            dateFormatted: sess.dateFormatted,
          });
        }
      });
    });

    // Trend & Plateau Detector sulle sedute con e1RM valido (o maxReps per bodyweight)
    const seriesValues = bucket.sessions
      .map((s) => (isBodyweight ? s.maxReps : s.bestE1RM))
      .filter((v) => v > 0);

    const firstVal = seriesValues.length > 0 ? seriesValues[0] : 0;
    const latestVal = seriesValues.length > 0 ? seriesValues[seriesValues.length - 1] : 0;
    const deltaE1RMKg = Math.round((latestVal - firstVal) * 10) / 10;
    const deltaE1RMPercent =
      firstVal > 0 ? Math.round(((latestVal - firstVal) / firstVal) * 1000) / 10 : 0;

    let plateauSessionsCount = 0;
    if (seriesValues.length >= 3) {
      const last = seriesValues[seriesValues.length - 1];
      let streak = 1;
      for (let i = seriesValues.length - 2; i >= 0; i--) {
        if (last <= seriesValues[i] * 1.005) {
          streak++;
        } else {
          break;
        }
      }
      if (streak >= 3) {
        plateauSessionsCount = streak;
      }
    }

    let trendStatus: ExerciseTrendStatus = 'insufficient_data';
    if (seriesValues.length >= 2) {
      const recentWindow = seriesValues.slice(-3);
      const recentStart = recentWindow[0];
      const recentEnd = recentWindow[recentWindow.length - 1];
      const recentDiffPct = recentStart > 0 ? ((recentEnd - recentStart) / recentStart) * 100 : 0;

      if (plateauSessionsCount >= 3 && recentDiffPct >= -2) {
        trendStatus = 'plateau';
      } else if (recentDiffPct > 1.5) {
        trendStatus = 'progressing';
      } else if (recentDiffPct < -2.5) {
        trendStatus = 'regressing';
      } else {
        trendStatus = 'stable';
      }
    }

    const repRangePRs = repBrackets
      .map((b) => bracketBest.get(b.label))
      .filter((r): r is RepRangePRRecord => Boolean(r));

    result.set(bucket.key, {
      key: bucket.key,
      name: bucket.name,
      catalogId: bucket.catalogId,
      category: bucket.lib?.category,
      role: bucket.lib?.ruolo_esercizio,
      systemicCost: bucket.lib?.costo_sistemico,
      equipment: bucket.lib?.equipment,
      isInActiveWorkout: bucket.isInActiveWorkout,
      dayName: bucket.dayName,
      prescribedSets: bucket.prescribedSets,
      prescribedReps: bucket.prescribedReps,
      prescribedRir: bucket.prescribedRir,
      isBodyweight,
      sessions: bucket.sessions,
      repRangePRs,
      allTimeBestE1RM,
      allTimeBestE1RMDate,
      allTimeBestWeightKg,
      allTimeBestVolumeKg,
      latestE1RM: latestVal,
      deltaE1RMKg,
      deltaE1RMPercent,
      trendStatus,
      plateauSessionsCount,
    });
  });

  return result;
}
