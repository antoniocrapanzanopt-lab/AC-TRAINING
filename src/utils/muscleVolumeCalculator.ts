import { ExerciseItem } from '../types/exercise';
import { WorkoutExercise } from '../types/workout';

export type MuscleGroup =
  | 'Quadricipiti'
  | 'Femorali'
  | 'Glutei'
  | 'Petto'
  | 'Dorso'
  | 'Spalle'
  | 'Bicipiti'
  | 'Tricipiti'
  | 'Trapezio'
  | 'Polpacci'
  | 'Addome'
  | 'Lombari'
  | 'Avambracci';

export type SpecialExerciseCategory =
  | 'Full Body'
  | 'Conditioning'
  | 'Core'
  | 'Mobilità / Prehab'
  | 'Tecnica'
  | 'Non Classificato';

export interface UnclassifiedExerciseInfo {
  name: string;
  sets: number;
  day: string;
  category?: string;
  classificationType: SpecialExerciseCategory;
  reasonLabel: string;
}

export interface MuscleBenchmark {
  name: string;
  mv: string;       // Volume di Mantenimento
  mvMin: number;
  mev: string;      // Volume Minimo Efficace
  mevMin: number;
  mevMax: number;
  mav: string;      // Volume Massimo Adattivo (Target Ipertrofia Ottimale)
  mavMin: number;
  mavMax: number;
  mrv: string;      // Volume Massimo Recuperabile
  mrvMin: number;
  frq: string;      // Frequenza ideale (es. 2–4x / week)
  reps: string;     // Range ripetizioni ideale (es. 6–20)
  rir: string;      // Range RIR ideale (es. 1–3)
}

export type VolumeStatusType =
  | 'under_mv'
  | 'under_mev'
  | 'in_mev'
  | 'in_mav'
  | 'near_mrv'
  | 'above_mrv';

export interface MuscleVolumeDetail {
  muscleGroup: MuscleGroup;
  directSets: number;
  indirectSets: number;
  totalSets: number; // directSets + indirectSets
  effectiveVolume: number; // directSets + (indirectSets * 0.5)
  frequencyDays: string[]; // giorni in cui viene stimolato (es. ['Giorno A', 'Giorno C'])
  exerciseCount: number;
  exercisesList: {
    name: string;
    sets: number;
    type: 'direct' | 'indirect';
    day: string;
  }[];
  benchmark: MuscleBenchmark;
  statusType: VolumeStatusType;
  status: 'low' | 'optimal' | 'high';
  statusLabel: string;
}

export interface VolumeSummaryResult {
  scope: 'day' | 'week' | 'mesocycle';
  scopeLabel: string;
  totalSetsAllMuscles: number;
  totalDirectSets: number;
  totalIndirectSets: number;
  muscleDetails: MuscleVolumeDetail[];
  mostTrainedMuscles: MuscleVolumeDetail[];
  unclassifiedExercises: UnclassifiedExerciseInfo[];
  needsReviewCount: number;
}

// ═════════════════════════════════════════════════════════════════════════════
// BENCHMARK SCIENTIFICI NATIVI PER DISTRETTO MUSCOLARE (MV, MEV, MAV, MRV, FRQ, REPS, RIR)
// ═════════════════════════════════════════════════════════════════════════════
export const MUSCLE_BENCHMARKS: Record<MuscleGroup, MuscleBenchmark> = {
  Quadricipiti: {
    name: 'Quads',
    mv: '6',
    mvMin: 6,
    mev: '8–12',
    mevMin: 8,
    mevMax: 12,
    mav: '12–18',
    mavMin: 12,
    mavMax: 18,
    mrv: '20+',
    mrvMin: 20,
    frq: '1.5–3x',
    reps: '6–20',
    rir: '1–3',
  },
  Femorali: {
    name: 'Femorali',
    mv: '4',
    mvMin: 4,
    mev: '6–10',
    mevMin: 6,
    mevMax: 10,
    mav: '10–16',
    mavMin: 10,
    mavMax: 16,
    mrv: '20+',
    mrvMin: 20,
    frq: '2–3x',
    reps: '6–20',
    rir: '1–3',
  },
  Glutei: {
    name: 'Glutei',
    mv: '0',
    mvMin: 0,
    mev: '0–4',
    mevMin: 0,
    mevMax: 4,
    mav: '4–12',
    mavMin: 4,
    mavMax: 12,
    mrv: '16+',
    mrvMin: 16,
    frq: '2–3x',
    reps: '6–20',
    rir: '1–3',
  },
  Petto: {
    name: 'Pettorali',
    mv: '8',
    mvMin: 8,
    mev: '10–12',
    mevMin: 10,
    mevMax: 12,
    mav: '12–20',
    mavMin: 12,
    mavMax: 20,
    mrv: '22+',
    mrvMin: 22,
    frq: '2–4x',
    reps: '6–20',
    rir: '1–3',
  },
  Dorso: {
    name: 'Dorsali',
    mv: '8',
    mvMin: 8,
    mev: '10–14',
    mevMin: 10,
    mevMax: 14,
    mav: '14–22',
    mavMin: 14,
    mavMax: 22,
    mrv: '25+',
    mrvMin: 25,
    frq: '2–4x',
    reps: '6–20',
    rir: '1–3',
  },
  Spalle: {
    name: 'Deltoidi',
    mv: '0–6',
    mvMin: 0,
    mev: '6–8',
    mevMin: 6,
    mevMax: 8,
    mav: '16–22',
    mavMin: 16,
    mavMax: 22,
    mrv: '26+',
    mrvMin: 26,
    frq: '2–6x',
    reps: '8–20',
    rir: '0–2',
  },
  Bicipiti: {
    name: 'Bicipiti',
    mv: '0–6',
    mvMin: 0,
    mev: '8–14',
    mevMin: 8,
    mevMax: 14,
    mav: '14–20',
    mavMin: 14,
    mavMax: 20,
    mrv: '26+',
    mrvMin: 26,
    frq: '2–6x',
    reps: '8–15',
    rir: '0–2',
  },
  Tricipiti: {
    name: 'Tricipiti',
    mv: '0–4',
    mvMin: 0,
    mev: '6–10',
    mevMin: 6,
    mevMax: 10,
    mav: '10–14',
    mavMin: 10,
    mavMax: 14,
    mrv: '18+',
    mrvMin: 18,
    frq: '2–4x',
    reps: '8–20',
    rir: '0–2',
  },
  Trapezio: {
    name: 'Traps',
    mv: '0',
    mvMin: 0,
    mev: '1–12',
    mevMin: 1,
    mevMax: 12,
    mav: '12–20',
    mavMin: 12,
    mavMax: 20,
    mrv: '26+',
    mrvMin: 26,
    frq: '2–6x',
    reps: '8–20',
    rir: '0–2',
  },
  Polpacci: {
    name: 'Polpacci',
    mv: '0–6',
    mvMin: 0,
    mev: '8–12',
    mevMin: 8,
    mevMax: 12,
    mav: '12–16',
    mavMin: 12,
    mavMax: 16,
    mrv: '20+',
    mrvMin: 20,
    frq: '2–4x',
    reps: '8–20',
    rir: '0–2',
  },
  Addome: {
    name: 'Addome / Abs',
    mv: '0',
    mvMin: 0,
    mev: '1–15',
    mevMin: 1,
    mevMax: 15,
    mav: '16–20',
    mavMin: 16,
    mavMax: 20,
    mrv: '25+',
    mrvMin: 25,
    frq: '2–6x',
    reps: '8–20',
    rir: '0–2',
  },
  Lombari: {
    name: 'Lombari',
    mv: '0–4',
    mvMin: 0,
    mev: '4–8',
    mevMin: 4,
    mevMax: 8,
    mav: '8–14',
    mavMin: 8,
    mavMax: 14,
    mrv: '18+',
    mrvMin: 18,
    frq: '2–3x',
    reps: '8–15',
    rir: '1–3',
  },
  Avambracci: {
    name: 'Avambracci',
    mv: '0–4',
    mvMin: 0,
    mev: '4–8',
    mevMin: 4,
    mevMax: 8,
    mav: '8–14',
    mavMin: 8,
    mavMax: 14,
    mrv: '18+',
    mrvMin: 18,
    frq: '2–4x',
    reps: '10–25',
    rir: '0–2',
  },
};

// Mappatura automatica delle sinergie muscolari biomeccaniche
const BIOMECHANICAL_SYNERGIES: Record<string, { direct: MuscleGroup[]; indirect: MuscleGroup[] }> = {
  panca: { direct: ['Petto'], indirect: ['Tricipiti', 'Spalle'] },
  chest: { direct: ['Petto'], indirect: ['Tricipiti', 'Spalle'] },
  spinte: { direct: ['Petto'], indirect: ['Tricipiti', 'Spalle'] },
  dip: { direct: ['Petto', 'Tricipiti'], indirect: ['Spalle'] },
  croci: { direct: ['Petto'], indirect: ['Spalle'] },
  pushup: { direct: ['Petto'], indirect: ['Tricipiti', 'Spalle', 'Addome'] },
  piegamenti: { direct: ['Petto'], indirect: ['Tricipiti', 'Spalle', 'Addome'] },

  trazioni: { direct: ['Dorso'], indirect: ['Bicipiti', 'Spalle'] },
  lat: { direct: ['Dorso'], indirect: ['Bicipiti'] },
  pulldown: { direct: ['Dorso'], indirect: ['Bicipiti'] },
  rematore: { direct: ['Dorso'], indirect: ['Bicipiti', 'Lombari'] },
  row: { direct: ['Dorso'], indirect: ['Bicipiti'] },
  pulley: { direct: ['Dorso'], indirect: ['Bicipiti'] },
  pull: { direct: ['Dorso'], indirect: ['Bicipiti'] },

  military: { direct: ['Spalle'], indirect: ['Tricipiti'] },
  overhead: { direct: ['Spalle'], indirect: ['Tricipiti'] },
  shoulder: { direct: ['Spalle'], indirect: ['Tricipiti'] },
  lento: { direct: ['Spalle'], indirect: ['Tricipiti'] },
  alzate: { direct: ['Spalle'], indirect: [] },
  deltoid: { direct: ['Spalle'], indirect: [] },

  squat: { direct: ['Quadricipiti'], indirect: ['Glutei', 'Lombari', 'Addome'] },
  press: { direct: ['Quadricipiti'], indirect: ['Glutei'] },
  pressa: { direct: ['Quadricipiti'], indirect: ['Glutei'] },
  affondi: { direct: ['Quadricipiti', 'Glutei'], indirect: ['Femorali'] },
  lunge: { direct: ['Quadricipiti', 'Glutei'], indirect: ['Femorali'] },
  leg_ext: { direct: ['Quadricipiti'], indirect: [] },
  extension: { direct: ['Quadricipiti'], indirect: [] },
  quad: { direct: ['Quadricipiti'], indirect: [] },

  stacco: { direct: ['Femorali', 'Glutei'], indirect: ['Lombari', 'Dorso', 'Trapezio'] },
  deadlift: { direct: ['Femorali', 'Glutei'], indirect: ['Lombari', 'Dorso', 'Trapezio'] },
  leg_curl: { direct: ['Femorali'], indirect: [] },
  curl_femorale: { direct: ['Femorali'], indirect: [] },
  rdl: { direct: ['Femorali', 'Glutei'], indirect: ['Lombari'] },
  hip_thrust: { direct: ['Glutei'], indirect: ['Femorali'] },
  thrust: { direct: ['Glutei'], indirect: ['Femorali'] },

  curl: { direct: ['Bicipiti'], indirect: ['Avambracci'] },
  hammer: { direct: ['Bicipiti', 'Avambracci'], indirect: [] },
  biceps: { direct: ['Bicipiti'], indirect: [] },

  pushdown: { direct: ['Tricipiti'], indirect: [] },
  french: { direct: ['Tricipiti'], indirect: [] },
  skull: { direct: ['Tricipiti'], indirect: [] },
  triceps: { direct: ['Tricipiti'], indirect: [] },

  shrug: { direct: ['Trapezio'], indirect: [] },
  scrollata: { direct: ['Trapezio'], indirect: [] },
  traps: { direct: ['Trapezio'], indirect: [] },

  calf: { direct: ['Polpacci'], indirect: [] },
  polpacci: { direct: ['Polpacci'], indirect: [] },

  crunch: { direct: ['Addome'], indirect: [] },
  plank: { direct: ['Addome'], indirect: ['Lombari', 'Spalle'] },
  situp: { direct: ['Addome'], indirect: [] },
  leg_raise: { direct: ['Addome'], indirect: [] },
  abs: { direct: ['Addome'], indirect: [] },
};

export function identifyMuscleInvolvement(
  exerciseName: string,
  libraryExercise?: ExerciseItem
): { direct: MuscleGroup[]; indirect: MuscleGroup[]; specialCategory?: SpecialExerciseCategory } {
  // Controlla se appartiene a categorie di allenamento speciali (es. Conditioning, Mobilità, Full Body, Tecnica)
  const nameLower = exerciseName.toLowerCase();

  if (
    nameLower.includes('corsa') ||
    nameLower.includes('cardio') ||
    nameLower.includes('tapis') ||
    nameLower.includes('cyclette') ||
    nameLower.includes('airbike') ||
    nameLower.includes('vogatore') ||
    nameLower.includes('hiit') ||
    nameLower.includes('conditioning') ||
    nameLower.includes('salto')
  ) {
    return { direct: [], indirect: [], specialCategory: 'Conditioning' };
  }

  if (
    nameLower.includes('mobilit') ||
    nameLower.includes('stretching') ||
    nameLower.includes('prehab') ||
    nameLower.includes('foam roller') ||
    nameLower.includes('riscaldamento') ||
    nameLower.includes('warmup') ||
    nameLower.includes('flessibilit')
  ) {
    return { direct: [], indirect: [], specialCategory: 'Mobilità / Prehab' };
  }

  if (nameLower.includes('tecnica') || nameLower.includes('propedeutic') || nameLower.includes('drill')) {
    return { direct: [], indirect: [], specialCategory: 'Tecnica' };
  }

  if (nameLower.includes('burpee') || nameLower.includes('clean') || nameLower.includes('snatch') || nameLower.includes('thruster') || nameLower.includes('kettlebell swing')) {
    return { direct: [], indirect: [], specialCategory: 'Full Body' };
  }

  // 1. Controlla muscoli coinvolti mappati nella scheda esercizio
  if (libraryExercise && libraryExercise.muscoli_coinvolti && libraryExercise.muscoli_coinvolti.length > 0) {
    const direct: MuscleGroup[] = [];
    const indirect: MuscleGroup[] = [];

    libraryExercise.muscoli_coinvolti.forEach((m) => {
      const g = mapStringToMuscleGroup(m.muscolo);
      if (g) {
        if (m.ruolo === 'Target') {
          if (!direct.includes(g)) direct.push(g);
        } else {
          if (!indirect.includes(g)) indirect.push(g);
        }
      }
    });

    if (direct.length > 0) {
      return {
        direct,
        indirect: indirect.filter((g) => !direct.includes(g)),
      };
    }
  }

  // 2. Fallback su sinergie biomeccaniche
  for (const [key, map] of Object.entries(BIOMECHANICAL_SYNERGIES)) {
    if (nameLower.includes(key)) {
      return map;
    }
  }

  // 3. Fallback su categoria della libreria
  if (libraryExercise?.category) {
    const directCategory = mapStringToMuscleGroup(libraryExercise.category);
    if (directCategory) {
      return { direct: [directCategory], indirect: [] };
    }
  }

  // Nessuna classificazione anatomica valida trovata -> needs review
  return { direct: [], indirect: [], specialCategory: 'Non Classificato' };
}

export function mapStringToMuscleGroup(name: string): MuscleGroup | null {
  const s = name.toLowerCase();
  if (s.includes('pettor') || s.includes('petto') || s.includes('chest')) return 'Petto';
  if (s.includes('dorsal') || s.includes('dorso') || s.includes('gran dorsale') || s.includes('lat')) return 'Dorso';
  if (s.includes('spall') || s.includes('deltoid') || s.includes('shoulder')) return 'Spalle';
  if (s.includes('quadricipit') || s.includes('vasto') || s.includes('quad')) return 'Quadricipiti';
  if (s.includes('ischiocrural') || s.includes('femorali') || s.includes('hamstring')) return 'Femorali';
  if (s.includes('glute')) return 'Glutei';
  if (s.includes('polpacc') || s.includes('gastrocnem') || s.includes('soleo') || s.includes('calf')) return 'Polpacci';
  if (s.includes('bicipit') || s.includes('brachial') || s.includes('biceps')) return 'Bicipiti';
  if (s.includes('tricipit') || s.includes('triceps')) return 'Tricipiti';
  if (s.includes('trapez') || s.includes('shrug') || s.includes('traps')) return 'Trapezio';
  if (s.includes('addom') || s.includes('core') || s.includes('obliqu') || s.includes('abs') || s.includes('retto')) return 'Addome';
  if (s.includes('lombar') || s.includes('erettor')) return 'Lombari';
  if (s.includes('avambracc') || s.includes('forearm')) return 'Avambracci';
  return null;
}

export function calculateMuscleVolumeSummary(params: {
  exercises: Partial<WorkoutExercise>[];
  libraryExercises?: ExerciseItem[];
  scope: 'day' | 'week' | 'mesocycle';
  activeWeek?: number;
  activeDay?: string;
  totalWeeks?: number;
}): VolumeSummaryResult {
  const {
    exercises,
    libraryExercises = [],
    scope,
    activeWeek = 1,
    activeDay = 'Giorno A',
    totalWeeks = 1,
  } = params;

  let filteredExercises = exercises.filter((ex) => (ex.name || '').trim().length > 0);

  let scopeLabel = `Settimana ${activeWeek}`;
  if (scope === 'day') {
    filteredExercises = filteredExercises.filter(
      (ex) => (ex.week_number || 1) === activeWeek && (ex.day_name || 'Giorno A') === activeDay
    );
    scopeLabel = `${activeDay} (Sett. ${activeWeek})`;
  } else if (scope === 'week') {
    filteredExercises = filteredExercises.filter((ex) => (ex.week_number || 1) === activeWeek);
    scopeLabel = `Settimana ${activeWeek} (Tutte le sedute)`;
  } else if (scope === 'mesocycle') {
    scopeLabel = `Intero Programma (${totalWeeks} Settimane)`;
  }

  const allGroups: MuscleGroup[] = [
    'Quadricipiti',
    'Femorali',
    'Glutei',
    'Petto',
    'Dorso',
    'Spalle',
    'Bicipiti',
    'Tricipiti',
    'Trapezio',
    'Polpacci',
    'Addome',
    'Lombari',
    'Avambracci',
  ];

  const detailsMap: Record<MuscleGroup, MuscleVolumeDetail> = {} as Record<MuscleGroup, MuscleVolumeDetail>;
  allGroups.forEach((g) => {
    detailsMap[g] = createEmptyDetail(g);
  });

  const unclassifiedExercises: UnclassifiedExerciseInfo[] = [];

  let totalSetsAll = 0;
  let totalDirectSets = 0;
  let totalIndirectSets = 0;

  filteredExercises.forEach((ex) => {
    const rawSets = Number(ex.sets) || 0;
    if (rawSets <= 0) return;

    const libEx = libraryExercises.find(
      (l) => l.name.toLowerCase().trim() === (ex.name || '').toLowerCase().trim()
    );

    const { direct, indirect, specialCategory } = identifyMuscleInvolvement(ex.name || '', libEx);
    const dayName = ex.day_name || 'Seduta';

    // Se non ha nessun distretto muscolare associato, lo registriamo come esercizio non classificato / speciale
    if (direct.length === 0 && indirect.length === 0) {
      unclassifiedExercises.push({
        name: ex.name || 'Esercizio senza nome',
        sets: rawSets,
        day: dayName,
        category: libEx?.category,
        classificationType: specialCategory || 'Non Classificato',
        reasonLabel:
          specialCategory === 'Conditioning'
            ? 'Lavoro Cardiovascolare / Conditioning'
            : specialCategory === 'Mobilità / Prehab'
            ? 'Mobilità Articolare / Prehab'
            : specialCategory === 'Full Body'
            ? 'Movimento Globale Multi-distretto (Full Body)'
            : specialCategory === 'Tecnica'
            ? 'Esercizio Tecnico / Propedeutico'
            : 'Distretto muscolare non specificato in Libreria',
      });
      return;
    }

    totalSetsAll += rawSets;

    direct.forEach((g) => {
      detailsMap[g].directSets += rawSets;
      detailsMap[g].totalSets += rawSets;
      detailsMap[g].effectiveVolume += rawSets;
      detailsMap[g].exerciseCount += 1;
      if (!detailsMap[g].frequencyDays.includes(dayName)) {
        detailsMap[g].frequencyDays.push(dayName);
      }
      detailsMap[g].exercisesList.push({
        name: ex.name || 'Esercizio',
        sets: rawSets,
        type: 'direct',
        day: dayName,
      });
      totalDirectSets += rawSets;
    });

    indirect.forEach((g) => {
      detailsMap[g].indirectSets += rawSets;
      detailsMap[g].totalSets += rawSets;
      detailsMap[g].effectiveVolume += rawSets * 0.5;
      detailsMap[g].exerciseCount += 1;
      if (!detailsMap[g].frequencyDays.includes(dayName)) {
        detailsMap[g].frequencyDays.push(dayName);
      }
      detailsMap[g].exercisesList.push({
        name: ex.name || 'Esercizio',
        sets: rawSets,
        type: 'indirect',
        day: dayName,
      });
      totalIndirectSets += rawSets;
    });
  });

  // Valutazione automatica dello stato basata sui benchmark scientifici
  const muscleDetails: MuscleVolumeDetail[] = Object.values(detailsMap)
    .filter((d) => d.totalSets > 0)
    .map((d) => {
      const b = d.benchmark;
      const weeklyVolume =
        scope === 'mesocycle'
          ? d.directSets / Math.max(totalWeeks, 1)
          : scope === 'day'
          ? d.directSets * 2.5
          : d.directSets;

      let statusType: VolumeStatusType = 'in_mav';
      let status: 'low' | 'optimal' | 'high' = 'optimal';
      let statusLabel = 'Dentro MAV (Ottimale)';

      if (weeklyVolume < b.mvMin && b.mvMin > 0) {
        statusType = 'under_mv';
        status = 'low';
        statusLabel = `Sotto MV (< ${b.mvMin} set)`;
      } else if (weeklyVolume < b.mevMin) {
        statusType = 'under_mev';
        status = 'low';
        statusLabel = `Sotto MEV (< ${b.mevMin} set)`;
      } else if (weeklyVolume >= b.mevMin && weeklyVolume < b.mavMin) {
        statusType = 'in_mev';
        status = 'optimal';
        statusLabel = `Dentro MEV (${b.mev} set)`;
      } else if (weeklyVolume >= b.mavMin && weeklyVolume <= b.mavMax) {
        statusType = 'in_mav';
        status = 'optimal';
        statusLabel = `Dentro MAV (${b.mav} set ⭐)`;
      } else if (weeklyVolume > b.mavMax && weeklyVolume <= b.mrvMin) {
        statusType = 'near_mrv';
        status = 'high';
        statusLabel = `Vicino MRV (${weeklyVolume.toFixed(0)}/${b.mrvMin} set)`;
      } else {
        statusType = 'above_mrv';
        status = 'high';
        statusLabel = `Sopra MRV (> ${b.mrvMin} set ⚠️)`;
      }

      return {
        ...d,
        statusType,
        status,
        statusLabel,
      };
    })
    .sort((a, b) => b.effectiveVolume - a.effectiveVolume);

  const needsReviewCount = unclassifiedExercises.filter(
    (e) => e.classificationType === 'Non Classificato'
  ).length;

  return {
    scope,
    scopeLabel,
    totalSetsAllMuscles: totalSetsAll,
    totalDirectSets,
    totalIndirectSets,
    muscleDetails,
    mostTrainedMuscles: muscleDetails.slice(0, 4),
    unclassifiedExercises,
    needsReviewCount,
  };
}

function createEmptyDetail(muscleGroup: MuscleGroup): MuscleVolumeDetail {
  return {
    muscleGroup,
    directSets: 0,
    indirectSets: 0,
    totalSets: 0,
    effectiveVolume: 0,
    frequencyDays: [],
    exerciseCount: 0,
    exercisesList: [],
    benchmark: MUSCLE_BENCHMARKS[muscleGroup],
    statusType: 'under_mv',
    status: 'low',
    statusLabel: 'Nessun volume',
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// CALCOLATORE VOLUME REALE ESEGUITO (LOGBOOK) + CONFRONTO PROGRAMMATO VS ESEGUITO
// ═════════════════════════════════════════════════════════════════════════════

export interface ExecutedWeeklyVolumePoint {
  weekKey: string;
  weekLabel: string;
  weekStartIso: string;
  totalWorkingSets: number;
  totalTonnageKg: number;
  sessionsCount: number;
  byMuscleDirect: Partial<Record<MuscleGroup, number>>;
  byMuscleEffective: Partial<Record<MuscleGroup, number>>;
}

export interface PrescribedVsExecutedMuscleRow {
  muscleGroup: MuscleGroup;
  prescribedDirectWeekly: number;
  prescribedEffectiveWeekly: number;
  executedDirectWeekly: number;
  executedIndirectWeekly: number;
  executedEffectiveWeekly: number;
  compliancePercent: number | null;
  frequencyPerWeek: number;
  benchmark: MuscleBenchmark;
  statusType: VolumeStatusType;
  status: 'low' | 'optimal' | 'high';
  statusLabel: string;
  exercisesList: Array<{
    name: string;
    sets: number;
    type: 'direct' | 'indirect';
    day: string;
  }>;
}

export interface ExecutedMuscleVolumeReport {
  executedSummary: VolumeSummaryResult;
  prescribedSummary: VolumeSummaryResult | null;
  weeklyTrend: ExecutedWeeklyVolumePoint[];
  comparisonRows: PrescribedVsExecutedMuscleRow[];
  totalWorkingSetsInPeriod: number;
  analyzedWeeksCount: number;
  periodLabel: string;
}

export interface ExecutedLogInput {
  id: string;
  session_id: string;
  exercise_id?: string;
  reps_completed: number;
  weight_kg: number;
  is_warmup?: boolean;
}

export interface ExecutedSessionInput {
  id: string;
  athlete_id: string;
  workout_id?: string;
  start_time: string;
  end_time?: string;
  day_name?: string;
  week_number?: number;
}

export interface ExecutedExerciseMetaInput {
  name: string;
  day_name?: string;
  week_number?: number;
  workout_id?: string;
  sets?: number;
  exercise_catalog_id?: string | null;
  is_warmup?: boolean;
}

const ALL_MUSCLE_GROUPS: MuscleGroup[] = [
  'Quadricipiti',
  'Femorali',
  'Glutei',
  'Petto',
  'Dorso',
  'Spalle',
  'Bicipiti',
  'Tricipiti',
  'Trapezio',
  'Polpacci',
  'Addome',
  'Lombari',
  'Avambracci',
];

function getIsoWeekStart(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7; // 1 = Monday .. 7 = Sunday
  d.setUTCDate(d.getUTCDate() - (dayNum - 1));
  return d;
}

function evaluateMuscleStatus(weeklyVolume: number, b: MuscleBenchmark): {
  statusType: VolumeStatusType;
  status: 'low' | 'optimal' | 'high';
  statusLabel: string;
} {
  if (weeklyVolume <= 0) {
    return { statusType: 'under_mv', status: 'low', statusLabel: 'Nessun volume' };
  }
  if (weeklyVolume < b.mvMin && b.mvMin > 0) {
    return { statusType: 'under_mv', status: 'low', statusLabel: `Sotto MV (< ${b.mvMin} set)` };
  }
  if (weeklyVolume < b.mevMin) {
    return { statusType: 'under_mev', status: 'low', statusLabel: `Sotto MEV (< ${b.mevMin} set)` };
  }
  if (weeklyVolume >= b.mevMin && weeklyVolume < b.mavMin) {
    return { statusType: 'in_mev', status: 'optimal', statusLabel: `Dentro MEV (${b.mev} set)` };
  }
  if (weeklyVolume >= b.mavMin && weeklyVolume <= b.mavMax) {
    return { statusType: 'in_mav', status: 'optimal', statusLabel: `Dentro MAV (${b.mav} set ⭐)` };
  }
  if (weeklyVolume > b.mavMax && weeklyVolume <= b.mrvMin) {
    return { statusType: 'near_mrv', status: 'high', statusLabel: `Vicino MRV (${weeklyVolume.toFixed(1)}/${b.mrvMin} set)` };
  }
  return { statusType: 'above_mrv', status: 'high', statusLabel: `Sopra MRV (> ${b.mrvMin} set ⚠️)` };
}

/**
 * Calcola il volume reale eseguito dal logbook dell'atleta, raggruppato per settimana ISO,
 * confrontandolo sia con i benchmark MV/MEV/MAV/MRV sia con il volume programmato nella scheda attiva.
 */
export function calculateExecutedMuscleVolume(params: {
  athleteId: string;
  sessions: ExecutedSessionInput[];
  logs: ExecutedLogInput[];
  exerciseMetaMap: Map<string, ExecutedExerciseMetaInput>;
  libraryExercises?: ExerciseItem[];
  activeWorkoutId?: string;
  timeframeDays: number;
  periodLabel?: string;
}): ExecutedMuscleVolumeReport {
  const {
    athleteId,
    sessions,
    logs,
    exerciseMetaMap,
    libraryExercises = [],
    activeWorkoutId,
    timeframeDays,
    periodLabel = `Ultimi ${timeframeDays} giorni`,
  } = params;

  const nowMs = Date.now();
  const minMs = nowMs - timeframeDays * 24 * 60 * 60 * 1000;

  const libById = new Map<string, ExerciseItem>();
  const libByName = new Map<string, ExerciseItem>();
  libraryExercises.forEach((ex) => {
    libById.set(ex.id, ex);
    libByName.set(ex.name.toLowerCase().trim(), ex);
  });

  const periodSessions = sessions
    .filter((s) => {
      if (s.athlete_id !== athleteId) return false;
      const t = new Date(s.end_time || s.start_time || 0).getTime();
      return t >= minMs && t <= nowMs;
    })
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const sessionMap = new Map<string, ExecutedSessionInput>();
  periodSessions.forEach((s) => sessionMap.set(s.id, s));

  const periodLogs = logs.filter((l) => sessionMap.has(l.session_id) && !l.is_warmup);

  // Raggruppa per settimana ISO
  const weeklyBuckets = new Map<
    string,
    {
      weekKey: string;
      weekStartIso: string;
      weekLabel: string;
      sessionIds: Set<string>;
      totalWorkingSets: number;
      totalTonnageKg: number;
      byMuscleDirect: Partial<Record<MuscleGroup, number>>;
      byMuscleEffective: Partial<Record<MuscleGroup, number>>;
    }
  >();

  // Accumulatori globali sul periodo (poi divisi per numero di settimane effettive)
  const totalsMap: Record<MuscleGroup, {
    directSets: number;
    indirectSets: number;
    effectiveVolume: number;
    sessionIds: Set<string>;
    exercisesAgg: Map<string, { name: string; sets: number; type: 'direct' | 'indirect'; day: string }>;
  }> = {} as Record<MuscleGroup, {
    directSets: number;
    indirectSets: number;
    effectiveVolume: number;
    sessionIds: Set<string>;
    exercisesAgg: Map<string, { name: string; sets: number; type: 'direct' | 'indirect'; day: string }>;
  }>;

  ALL_MUSCLE_GROUPS.forEach((g) => {
    totalsMap[g] = {
      directSets: 0,
      indirectSets: 0,
      effectiveVolume: 0,
      sessionIds: new Set<string>(),
      exercisesAgg: new Map(),
    };
  });

  const unclassifiedMap = new Map<string, UnclassifiedExerciseInfo>();
  let totalWorkingSetsInPeriod = 0;

  periodLogs.forEach((log) => {
    const sess = sessionMap.get(log.session_id);
    if (!sess) return;
    const meta = log.exercise_id ? exerciseMetaMap.get(log.exercise_id) : undefined;
    if (meta?.is_warmup) return;

    const exName = (meta?.name || 'Esercizio').trim();
    const libEx =
      (meta?.exercise_catalog_id ? libById.get(meta.exercise_catalog_id) : undefined) ||
      libByName.get(exName.toLowerCase());

    const dt = new Date(sess.end_time || sess.start_time);
    const weekStart = getIsoWeekStart(dt);
    const weekStartIso = weekStart.toISOString().slice(0, 10);
    const weekLabel = weekStart.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });

    if (!weeklyBuckets.has(weekStartIso)) {
      weeklyBuckets.set(weekStartIso, {
        weekKey: weekStartIso,
        weekStartIso,
        weekLabel,
        sessionIds: new Set<string>(),
        totalWorkingSets: 0,
        totalTonnageKg: 0,
        byMuscleDirect: {},
        byMuscleEffective: {},
      });
    }
    const wb = weeklyBuckets.get(weekStartIso)!;
    wb.sessionIds.add(sess.id);
    wb.totalWorkingSets += 1;
    const w = Number(log.weight_kg) || 0;
    const r = Number(log.reps_completed) || 0;
    if (w > 0 && r > 0) {
      wb.totalTonnageKg += w * r;
    }

    totalWorkingSetsInPeriod += 1;

    const { direct, indirect, specialCategory } = identifyMuscleInvolvement(exName, libEx);
    const dayName = sess.day_name || meta?.day_name || 'Seduta';

    if (direct.length === 0 && indirect.length === 0) {
      const uKey = exName.toLowerCase();
      const existing = unclassifiedMap.get(uKey);
      if (existing) {
        existing.sets += 1;
      } else {
        unclassifiedMap.set(uKey, {
          name: exName,
          sets: 1,
          day: dayName,
          category: libEx?.category,
          classificationType: specialCategory || 'Non Classificato',
          reasonLabel:
            specialCategory === 'Conditioning'
              ? 'Lavoro Cardiovascolare / Conditioning'
              : specialCategory === 'Mobilità / Prehab'
              ? 'Mobilità Articolare / Prehab'
              : specialCategory === 'Full Body'
              ? 'Movimento Globale Multi-distretto'
              : 'Distretto muscolare non mappato in Libreria',
        });
      }
      return;
    }

    direct.forEach((g) => {
      wb.byMuscleDirect[g] = (wb.byMuscleDirect[g] || 0) + 1;
      wb.byMuscleEffective[g] = (wb.byMuscleEffective[g] || 0) + 1;

      const t = totalsMap[g];
      t.directSets += 1;
      t.effectiveVolume += 1;
      t.sessionIds.add(sess.id);
      const exKey = `${exName.toLowerCase()}|direct`;
      const prev = t.exercisesAgg.get(exKey);
      if (prev) prev.sets += 1;
      else t.exercisesAgg.set(exKey, { name: exName, sets: 1, type: 'direct', day: dayName });
    });

    indirect.forEach((g) => {
      wb.byMuscleEffective[g] = (wb.byMuscleEffective[g] || 0) + 0.5;

      const t = totalsMap[g];
      t.indirectSets += 1;
      t.effectiveVolume += 0.5;
      t.sessionIds.add(sess.id);
      const exKey = `${exName.toLowerCase()}|indirect`;
      const prev = t.exercisesAgg.get(exKey);
      if (prev) prev.sets += 1;
      else t.exercisesAgg.set(exKey, { name: exName, sets: 1, type: 'indirect', day: dayName });
    });
  });

  const weeklyTrend: ExecutedWeeklyVolumePoint[] = Array.from(weeklyBuckets.values())
    .sort((a, b) => a.weekStartIso.localeCompare(b.weekStartIso))
    .map((wb) => ({
      weekKey: wb.weekKey,
      weekStartIso: wb.weekStartIso,
      weekLabel: wb.weekLabel,
      totalWorkingSets: wb.totalWorkingSets,
      totalTonnageKg: Math.round(wb.totalTonnageKg),
      sessionsCount: wb.sessionIds.size,
      byMuscleDirect: wb.byMuscleDirect,
      byMuscleEffective: wb.byMuscleEffective,
    }));

  // Numero settimane effettive nel periodo (almeno 1 se esistono sessioni)
  const analyzedWeeksCount = Math.max(1, weeklyTrend.length);

  // Calcola volume programmato settimanale dalla scheda attiva (Settimana 1 o media settimane)
  let prescribedSummary: VolumeSummaryResult | null = null;
  if (activeWorkoutId) {
    const activePlannedExercises: Partial<WorkoutExercise>[] = [];
    const distinctWeeks = new Set<number>();
    exerciseMetaMap.forEach((meta, id) => {
      if (meta.workout_id === activeWorkoutId && !meta.is_warmup && (meta.sets || 0) > 0) {
        const wn = meta.week_number || 1;
        distinctWeeks.add(wn);
        activePlannedExercises.push({
          id,
          name: meta.name,
          sets: meta.sets || 3,
          day_name: meta.day_name || 'Giorno A',
          week_number: wn,
        });
      }
    });

    if (activePlannedExercises.length > 0) {
      const targetWeek = Math.min(...Array.from(distinctWeeks));
      prescribedSummary = calculateMuscleVolumeSummary({
        exercises: activePlannedExercises,
        libraryExercises,
        scope: 'week',
        activeWeek: targetWeek,
        totalWeeks: Math.max(1, distinctWeeks.size),
      });
    }
  }

  const prescribedByMuscle = new Map<MuscleGroup, MuscleVolumeDetail>();
  if (prescribedSummary) {
    prescribedSummary.muscleDetails.forEach((d) => prescribedByMuscle.set(d.muscleGroup, d));
  }

  const muscleDetails: MuscleVolumeDetail[] = [];
  const comparisonRows: PrescribedVsExecutedMuscleRow[] = [];

  let sumDirectWeekly = 0;
  let sumIndirectWeekly = 0;

  ALL_MUSCLE_GROUPS.forEach((g) => {
    const t = totalsMap[g];
    const b = MUSCLE_BENCHMARKS[g];
    const prescribed = prescribedByMuscle.get(g);

    const execDirectW = Math.round((t.directSets / analyzedWeeksCount) * 10) / 10;
    const execIndirectW = Math.round((t.indirectSets / analyzedWeeksCount) * 10) / 10;
    const execTotalW = Math.round((execDirectW + execIndirectW) * 10) / 10;
    const execEffectiveW = Math.round((t.effectiveVolume / analyzedWeeksCount) * 10) / 10;
    const freqW = Math.round((t.sessionIds.size / analyzedWeeksCount) * 10) / 10;

    const evalState = evaluateMuscleStatus(execEffectiveW, b);

    const exList = Array.from(t.exercisesAgg.values())
      .map((item) => ({
        ...item,
        sets: Math.round((item.sets / analyzedWeeksCount) * 10) / 10,
      }))
      .sort((a, bItem) => bItem.sets - a.sets);

    if (t.directSets > 0 || t.indirectSets > 0) {
      sumDirectWeekly += execDirectW;
      sumIndirectWeekly += execIndirectW;
      muscleDetails.push({
        muscleGroup: g,
        directSets: execDirectW,
        indirectSets: execIndirectW,
        totalSets: execTotalW,
        effectiveVolume: execEffectiveW,
        frequencyDays: Array.from(t.sessionIds),
        exerciseCount: t.exercisesAgg.size,
        exercisesList: exList,
        benchmark: b,
        ...evalState,
      });
    }

    if (t.directSets > 0 || t.indirectSets > 0 || (prescribed && prescribed.totalSets > 0)) {
      const prescDirect = prescribed?.directSets ?? 0;
      const prescEffective = prescribed?.effectiveVolume ?? 0;
      const compliancePercent =
        prescEffective > 0
          ? Math.round((execEffectiveW / prescEffective) * 100)
          : null;

      comparisonRows.push({
        muscleGroup: g,
        prescribedDirectWeekly: prescDirect,
        prescribedEffectiveWeekly: prescEffective,
        executedDirectWeekly: execDirectW,
        executedIndirectWeekly: execIndirectW,
        executedEffectiveWeekly: execEffectiveW,
        compliancePercent,
        frequencyPerWeek: freqW,
        benchmark: b,
        ...evalState,
        exercisesList: exList,
      });
    }
  });

  muscleDetails.sort((a, b) => b.effectiveVolume - a.effectiveVolume);
  comparisonRows.sort((a, b) => Math.max(b.executedEffectiveWeekly, b.prescribedEffectiveWeekly) - Math.max(a.executedEffectiveWeekly, a.prescribedEffectiveWeekly));

  const unclassifiedExercises = Array.from(unclassifiedMap.values());
  const needsReviewCount = unclassifiedExercises.filter(
    (e) => e.classificationType === 'Non Classificato'
  ).length;

  const executedSummary: VolumeSummaryResult = {
    scope: 'week',
    scopeLabel: `Media Settimanale Reale (${periodLabel} • ${analyzedWeeksCount} sett.)`,
    totalSetsAllMuscles: Math.round((totalWorkingSetsInPeriod / analyzedWeeksCount) * 10) / 10,
    totalDirectSets: Math.round(sumDirectWeekly * 10) / 10,
    totalIndirectSets: Math.round(sumIndirectWeekly * 10) / 10,
    muscleDetails,
    mostTrainedMuscles: muscleDetails.slice(0, 4),
    unclassifiedExercises,
    needsReviewCount,
  };

  return {
    executedSummary,
    prescribedSummary,
    weeklyTrend,
    comparisonRows,
    totalWorkingSetsInPeriod,
    analyzedWeeksCount,
    periodLabel,
  };
}
