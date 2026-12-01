import {
  TimeframeOption,
  AthleteReportSummary,
  TeamOverviewReportData,
  ComparisonMetricDelta,
  MuscleGroupDistribution,
  KeyExerciseMetric,
  ReportTrend,
  ReportStrategicAction,
  Athlete,
  DecisionPriorityItem,
} from '../../../types';
import { isPainFeedback } from '../../../utils/painAnalysis';

export interface RawSession {
  id: string;
  athlete_id: string;
  workout_id: string;
  start_time: string;
  end_time?: string;
  notes?: string;
  rpe?: number;
  week_number?: number;
  day_name?: string;
  workouts?: { title?: string; total_weeks?: number };
}

export interface RawExerciseLog {
  id: string;
  session_id: string;
  exercise_id?: string;
  set_number: number;
  reps_completed: number;
  weight_kg: number;
  rpe?: number | null;
  rir?: number | null;
  is_warmup?: boolean;
  estimated_1rm?: number | null;
  notes?: string;
  exercise_name?: string;
}

import { TimelineWorkoutAssignment } from './timelineCalculator';

export type RawAssignment = TimelineWorkoutAssignment;

export function getTimeframeDays(timeframe: TimeframeOption): number {
  switch (timeframe) {
    case 'weekly':
      return 7;
    case 'monthly':
      return 30;
    case 'bimonthly':
      return 60;
    case 'six_months':
      return 180;
    case 'yearly':
      return 365;
    default:
      return 30;
  }
}

export function getTimeframeLabel(timeframe: TimeframeOption): string {
  switch (timeframe) {
    case 'weekly':
      return 'Settimanale (7gg vs 7gg prec.)';
    case 'monthly':
      return 'Mensile (30gg vs 30gg prec.)';
    case 'bimonthly':
      return 'Bimestrale (60gg vs 60gg prec.)';
    case 'six_months':
      return 'Semestrale (180gg vs 180gg prec.)';
    case 'yearly':
      return 'Annuale (365gg vs 365gg prec.)';
    default:
      return 'Mensile';
  }
}

export function calculateDelta(current: number, previous: number): ComparisonMetricDelta {
  const deltaRaw = current - previous;
  let deltaPercent = 0;
  if (previous > 0) {
    deltaPercent = Math.round(((current - previous) / previous) * 1000) / 10;
  } else {
    // Se non ci sono dati nel periodo precedente, non è un incremento del 100% ma la baseline iniziale
    deltaPercent = 0;
  }
  return {
    current: Math.round(current * 10) / 10,
    previous: Math.round(previous * 10) / 10,
    deltaPercent,
    deltaRaw: Math.round(deltaRaw * 10) / 10,
  };
}

export function classifyMuscleGroup(exerciseName: string): string {
  const name = (exerciseName || '').toLowerCase();
  if (/squat|leg press|affondi|bulgar|quad|femorali|leg curl|leg ext|stacco rumeno|rdl|calf|polpacci|hack/.test(name)) {
    return 'Gambe & Femorali';
  }
  if (/panca|chest|petto|croci|dip|push up|inclinata|declinata/.test(name)) {
    return 'Pettorali';
  }
  if (/stacco|trazioni|lat|rematore|row|pulley|dorsali|dorso|pulldown|schiena/.test(name)) {
    return 'Dorso & Schiena';
  }
  if (/military|shoulder|spalle|lento|alzate|deltoidi|arnold/.test(name)) {
    return 'Spalle & Deltoidi';
  }
  if (/curl|bicipiti|tricipiti|french|pushdown|hammer|braccia/.test(name)) {
    return 'Braccia (Bicipiti/Tricipiti)';
  }
  if (/plank|crunch|core|addom|hollow|russian/.test(name)) {
    return 'Addome & Core';
  }
  return 'Generale / Altro';
}

const isPainNote = (text?: string): boolean => {
  return isPainFeedback(text, { ignoreResolved: true });
};

/**
 * Seleziona l'assegnazione corretta per un atleta:
 * 1. Preferisce quella con is_active === true
 * 2. Fallback alla più recente per data (assigned_date o created_at)
 * 3. Ultimo fallback: la prima trovata
 */
export function findActiveAssignment(assignments: RawAssignment[], athleteId: string): RawAssignment | undefined {
  const athleteAssignments = assignments.filter((a) => a.athlete_id === athleteId);
  if (athleteAssignments.length === 0) return undefined;

  // 1. Ordina SEMPRE prima per data decrescente (la più recente in cima)
  const sorted = [...athleteAssignments].sort((a, b) => {
    const dateA = new Date(a.assigned_date || a.start_date || a.created_at || 0).getTime();
    const dateB = new Date(b.assigned_date || b.start_date || b.created_at || 0).getTime();
    return dateB - dateA;
  });

  // 2. Cerca quella esplicitamente attiva tra le più recenti
  const active = sorted.find((a) => a.is_active === true);
  if (active) return active;

  // 3. Fallback alla più recente
  return sorted[0];
}

/**
 * Cerca i giorni allenamento in workoutDaysMap in cascata:
 * workout_id diretto → workout.id → parent_template_id
 */
export function resolveWorkoutDays(
  assignment: RawAssignment | undefined,
  workoutDaysMap: Record<string, string[]> | undefined
): string[] {
  if (!assignment || !workoutDaysMap) return [];
  const ids = [
    assignment.workout_id,
    assignment.workout?.id,
    assignment.workout?.parent_template_id,
  ].filter((id): id is string => Boolean(id));

  // Raccogli in modo univoco tutti i giorni da figlio e genitore (stessa logica dell'AthleteDashboard)
  const uniqueDays = new Set<string>();
  for (const id of ids) {
    const days = workoutDaysMap[id];
    if (days && days.length > 0) {
      days.forEach(d => uniqueDays.add(d));
    }
  }
  
  return Array.from(uniqueDays);
}

export function buildAthleteReport(
  athlete: Athlete,
  timeframe: TimeframeOption,
  sessions: RawSession[],
  logs: RawExerciseLog[],
  assignments: RawAssignment[],
  exerciseNamesMap: Map<string, string>,
  dismissedAlerts?: Set<string>,
  workoutDaysMap?: Record<string, string[]>,
  progressMap?: Map<string, { daysPerWeek?: number; orderedDays?: string[]; plannedSessions?: number; progressPercentage?: number; totalWeeks?: number }>
): AthleteReportSummary {
  const days = getTimeframeDays(timeframe);
  const now = Date.now();
  const currentStartMs = now - days * 24 * 60 * 60 * 1000;
  const previousStartMs = now - 2 * days * 24 * 60 * 60 * 1000;

  // Filtra sessioni atleta (solo sessioni completate con end_time o con effettivi log di serie registrati)
  const athleteSessions = sessions.filter((s) => {
    if (s.athlete_id !== athlete.id) return false;
    const hasLogs = logs.some((l) => l.session_id === s.id && (l.reps_completed > 0 || l.weight_kg >= 0));
    return Boolean(s.end_time || hasLogs);
  });

  // Deduplica eventuali sessioni doppie avviate entro 30 minuti
  const deduplicatedSessions: RawSession[] = [];
  athleteSessions.forEach((sess) => {
    const sessTime = new Date(sess.start_time).getTime();
    const isDuplicate = deduplicatedSessions.some((existing) => {
      const existingTime = new Date(existing.start_time).getTime();
      return Math.abs(sessTime - existingTime) < 30 * 60 * 1000 && sess.workout_id === existing.workout_id;
    });
    if (!isDuplicate) {
      deduplicatedSessions.push(sess);
    }
  });

  const currentSessions = deduplicatedSessions.filter((s) => {
    const t = new Date(s.start_time).getTime();
    return t >= currentStartMs && t <= now;
  });
  const previousSessions = deduplicatedSessions.filter((s) => {
    const t = new Date(s.start_time).getTime();
    return t >= previousStartMs && t < currentStartMs;
  });

  const sessionIdsCurrent = new Set(currentSessions.map((s) => s.id));
  const sessionIdsPrevious = new Set(previousSessions.map((s) => s.id));

  // Logs esercizio
  const currentLogs = logs.filter((l) => sessionIdsCurrent.has(l.session_id));
  const previousLogs = logs.filter((l) => sessionIdsPrevious.has(l.session_id));

  // Scheda Assegnata — usa l'assegnazione attiva (is_active=true) o la più recente
  const assignment = findActiveAssignment(assignments, athlete.id);
  const hasAssignment = Boolean(assignment && (assignment.workout_id || assignment.workout?.title || assignment.workout_title));
  const workoutTitle = assignment?.workout?.title || assignment?.workout_title || 'Nessuna Scheda Assegnata';
  const prog = progressMap?.get(athlete.id);
  const totalWeeks = assignment?.workout?.total_weeks || assignment?.total_weeks || prog?.totalWeeks || 5;

  const totalCompletedInHistory = currentSessions.length + previousSessions.length;
  // Cerca giorni in cascata: workout_id → workout.id → parent_template_id
  const resolvedDays = resolveWorkoutDays(assignment, workoutDaysMap);

  // Rileva giorni unici e ritmo effettivo settimanale direttamente dalle sessioni dell'atleta
  const sessionDays = new Set<string>();
  const sessionsByWeek = new Map<number, number>();
  athleteSessions.forEach((s) => {
    const d = (s.day_name || '').trim();
    if (d) sessionDays.add(d);
    const w = (s as unknown as { week_number?: number }).week_number || 1;
    if (w > 0) sessionsByWeek.set(w, (sessionsByWeek.get(w) || 0) + 1);
  });

  let maxSessionsInAWeek = 0;
  sessionsByWeek.forEach((count) => {
    if (count > maxSessionsInAWeek) maxSessionsInAWeek = count;
  });

  // Risolvi il numero di giorni/sedute a settimana reali (supporta 2, 3, 4, 5, ecc.):
  const progDaysPerWeek = prog?.daysPerWeek || (prog?.orderedDays && prog.orderedDays.length > 0 ? prog.orderedDays.length : undefined);

  let plannedDaysCount = progDaysPerWeek || resolvedDays.length;
  if (plannedDaysCount === 0 && sessionDays.size > 0 && sessionDays.size <= 7) {
    plannedDaysCount = sessionDays.size;
  }
  if (maxSessionsInAWeek > plannedDaysCount && maxSessionsInAWeek <= 7) {
    plannedDaysCount = maxSessionsInAWeek;
  }
  if (plannedDaysCount === 0) {
    plannedDaysCount = 3;
  }

  const targetSessionsPerWeek = Math.max(1, Math.min(7, plannedDaysCount));
  const totalPlannedInBlock = prog?.plannedSessions || Math.max(1, totalWeeks * targetSessionsPerWeek);

  let currentWeek = 1;
  let blockProgressPercent = 0;

  if (hasAssignment) {
    if (totalCompletedInHistory === 0) {
      // Nessun workout svolto: avanzamento blocco a 0%
      currentWeek = 1;
      blockProgressPercent = 0;
    } else {
      currentWeek = Math.min(totalWeeks, Math.max(1, Math.ceil(totalCompletedInHistory / targetSessionsPerWeek)));
      blockProgressPercent = prog?.progressPercentage !== undefined
        ? prog.progressPercentage
        : Math.min(100, Math.max(5, Math.round((totalCompletedInHistory / totalPlannedInBlock) * 100)));
    }
  }

  // Data Inizio / Assegnazione e Giorni Trascorsi
  const effectiveStartDateStr = assignment?.start_date || assignment?.assigned_date;
  let daysSinceStart = 999;
  if (effectiveStartDateStr) {
    const startMs = new Date(effectiveStartDateStr).getTime();
    daysSinceStart = Math.floor((now - startMs) / (24 * 60 * 60 * 1000));
  }
  const isFutureStart = daysSinceStart < 0;

  // ── DETERMINAZIONE DELLO STATO DEL PROGRAMMA E PENULTIMA SETTIMANA ──
  const isPenultimateWeek = hasAssignment && totalWeeks > 1 && totalCompletedInHistory > 0 && currentWeek === totalWeeks - 1;
  let programStatus: AthleteReportSummary['programStatus'] = 'active';
  let programStatusLabel = 'Programma Attivo';

  if (!hasAssignment) {
    programStatus = 'unassigned';
    programStatusLabel = 'Programma non assegnato';
  } else if (isFutureStart) {
    programStatus = 'pending_start';
    programStatusLabel = `In partenza ${new Date(effectiveStartDateStr!).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}`;
  } else if (totalCompletedInHistory === 0) {
    programStatus = 'pending_start';
    programStatusLabel = 'In attesa di inizio';
  } else if (isPenultimateWeek) {
    programStatus = 'penultimate_week';
    programStatusLabel = 'Penultima Settimana';
  } else if (currentWeek >= totalWeeks && blockProgressPercent >= 100) {
    programStatus = 'completed';
    programStatusLabel = 'Blocco Terminato';
  } else {
    programStatus = 'active';
    programStatusLabel = 'Programma Attivo';
  }

  // 1. Sessioni & Aderenza con Pro-Rata Intelligente
  let targetSessionsInPeriod = Math.max(1, Math.round((days / 7) * targetSessionsPerWeek));
  if (hasAssignment && daysSinceStart >= 0 && daysSinceStart < 7) {
    if (daysSinceStart <= 2) {
      targetSessionsInPeriod = 1;
    } else if (daysSinceStart <= 4) {
      targetSessionsInPeriod = 2;
    } else {
      targetSessionsInPeriod = 3;
    }
  }

  let currentAttendancePct = 0;
  if (hasAssignment) {
    if (isFutureStart) {
      currentAttendancePct = 100;
    } else if (totalCompletedInHistory === 0) {
      currentAttendancePct = 0;
    } else {
      currentAttendancePct = Math.min(100, Math.round((currentSessions.length / targetSessionsInPeriod) * 100));
    }
  }

  const previousAttendancePct = hasAssignment
    ? Math.min(100, Math.round((previousSessions.length / targetSessionsInPeriod) * 100))
    : 0;

  const attendance = calculateDelta(currentAttendancePct, previousAttendancePct);
  const completedSessions = calculateDelta(currentSessions.length, previousSessions.length);

  // 2. RPE Medio & Dolori (nessun valore fittizio 7.5: 0 indica assenza di RPE registrato)
  const currentRpeValues = currentSessions.map((s) => s.rpe).filter((r): r is number => typeof r === 'number' && r > 0);
  const previousRpeValues = previousSessions.map((s) => s.rpe).filter((r): r is number => typeof r === 'number' && r > 0);
  const currentAvgRpe = currentRpeValues.length > 0 ? currentRpeValues.reduce((a, b) => a + b, 0) / currentRpeValues.length : 0;
  const previousAvgRpe = previousRpeValues.length > 0 ? previousRpeValues.reduce((a, b) => a + b, 0) / previousRpeValues.length : 0;
  const avgRpe = calculateDelta(currentAvgRpe, previousAvgRpe);

  const currentPainCount = currentSessions.filter((s) => isPainNote(s.notes)).length;
  const previousPainCount = previousSessions.filter((s) => isPainNote(s.notes)).length;
  const painReportsCount = calculateDelta(currentPainCount, previousPainCount);

  // Estrai dettagli specifici di dolori/fastidi (esercizi coinvolti e zone anatomiche)
  let painDetailsSummary = '';
  let latestPainSessionId: string | undefined = undefined;
  let latestPainSessionDate: string | undefined = undefined;

  if (currentPainCount > 0) {
    const painSummaries: string[] = [];

    // A. Cerca nelle note sessione (questionario post-workout)
    const sessionsWithPain = currentSessions.filter((s) => isPainNote(s.notes));
    if (sessionsWithPain.length > 0) {
      const mostRecentPainSession = [...sessionsWithPain].sort(
        (a, b) => new Date(b.end_time || b.start_time).getTime() - new Date(a.end_time || a.start_time).getTime()
      )[0];
      latestPainSessionId = mostRecentPainSession?.id;
      latestPainSessionDate = mostRecentPainSession?.end_time || mostRecentPainSession?.start_time;
    }

    sessionsWithPain.forEach((s) => {
      const text = s.notes || '';
      if (text.includes('Fastidi:')) {
        const fastidiPart = text.split('Fastidi:')[1]?.trim() || '';
        const matches = [...fastidiPart.matchAll(/Esercizio:\s*([^—\];]+)(?:—\s*Zona:\s*([^\];]+))?/gi)];
        if (matches.length > 0) {
          matches.forEach((m) => {
            const ex = m[1]?.trim();
            const zone = m[2]?.trim();
            if (ex && ex !== 'Non specificato') {
              painSummaries.push(zone && zone !== 'Non specificata' ? `${ex} (${zone})` : ex);
            } else if (zone && zone !== 'Non specificata') {
              painSummaries.push(`Zona ${zone}`);
            }
          });
        } else {
          const cleanText = fastidiPart.replace(/[\[\]#0-9]/g, '').trim();
          if (cleanText) painSummaries.push(cleanText);
        }
      } else if (isPainFeedback(text, { ignoreResolved: true }) && !text.toLowerCase().startsWith('questionario:')) {
        painSummaries.push(text.length > 60 ? `${text.slice(0, 57)}...` : text);
      }
    });

    // B. Cerca nelle note dei singoli log esercizio
    currentLogs
      .filter((l) => isPainFeedback(l.notes, { ignoreResolved: true }))
      .forEach((l) => {
        if (!latestPainSessionId && l.session_id) {
          latestPainSessionId = l.session_id;
        }
        const exName = l.exercise_name || (l.exercise_id && exerciseNamesMap.get(l.exercise_id)) || 'Esercizio';
        painSummaries.push(`${exName}: "${l.notes}"`);
      });

    const uniquePainSummaries = Array.from(new Set(painSummaries));
    if (uniquePainSummaries.length > 0) {
      painDetailsSummary = uniquePainSummaries.slice(0, 2).join(' • ');
    }
  }

  // 3. Volume Totale Reale (kg) — nessun carico fittizio di 20kg sulle serie a corpo libero o vuote
  const calcTotalVolume = (logList: RawExerciseLog[]) => {
    return logList.reduce((acc, log) => {
      if (log.is_warmup) return acc;
      const weight = Number(log.weight_kg) || 0;
      const reps = Number(log.reps_completed) || 0;
      if (weight <= 0 || reps <= 0) return acc;
      return acc + weight * reps;
    }, 0);
  };

  const curVol = calcTotalVolume(currentLogs);
  const prevVol = calcTotalVolume(previousLogs);
  const totalVolumeKg = calculateDelta(curVol, prevVol);

  // 4. Volume per Distretto Muscolare (tonnellaggio reale senza pesi fabbricati)
  const groupsList = [
    'Gambe & Femorali',
    'Pettorali',
    'Dorso & Schiena',
    'Spalle & Deltoidi',
    'Braccia (Bicipiti/Tricipiti)',
    'Addome & Core',
  ];

  const muscleGroups: MuscleGroupDistribution[] = groupsList.map((grp) => {
    const curGVol = currentLogs
      .filter((l) => {
        if (l.is_warmup) return false;
        const exName = l.exercise_name || (l.exercise_id && exerciseNamesMap.get(l.exercise_id)) || '';
        return classifyMuscleGroup(exName) === grp;
      })
      .reduce((sum, l) => {
        const w = Number(l.weight_kg) || 0;
        const r = Number(l.reps_completed) || 0;
        return w > 0 && r > 0 ? sum + w * r : sum;
      }, 0);

    const prevGVol = previousLogs
      .filter((l) => {
        if (l.is_warmup) return false;
        const exName = l.exercise_name || (l.exercise_id && exerciseNamesMap.get(l.exercise_id)) || '';
        return classifyMuscleGroup(exName) === grp;
      })
      .reduce((sum, l) => {
        const w = Number(l.weight_kg) || 0;
        const r = Number(l.reps_completed) || 0;
        return w > 0 && r > 0 ? sum + w * r : sum;
      }, 0);

    return {
      group: grp,
      groupName: grp,
      currentKg: Math.round(curGVol),
      previousKg: Math.round(prevGVol),
      deltaPercent: prevGVol > 0 ? Math.round(((curGVol - prevGVol) / prevGVol) * 1000) / 10 : 0,
    };
  });

  // 5. Esercizi Chiave (raggruppati per nome canonico normalizzato così lo storico resta continuo tra settimane/schede)
  const normExKey = (name: string) => name.toLowerCase().trim().replace(/\s+/g, ' ');
  const exNameStats = new Map<string, { displayName: string; cLogs: RawExerciseLog[]; pLogs: RawExerciseLog[] }>();

  currentLogs.forEach((l) => {
    if (l.is_warmup) return;
    const rawName = (l.exercise_name || (l.exercise_id ? exerciseNamesMap.get(l.exercise_id) : undefined) || '').trim();
    if (!rawName) return;
    const k = normExKey(rawName);
    if (!exNameStats.has(k)) exNameStats.set(k, { displayName: rawName, cLogs: [], pLogs: [] });
    exNameStats.get(k)!.cLogs.push(l);
  });

  previousLogs.forEach((l) => {
    if (l.is_warmup) return;
    const rawName = (l.exercise_name || (l.exercise_id ? exerciseNamesMap.get(l.exercise_id) : undefined) || '').trim();
    if (!rawName) return;
    const k = normExKey(rawName);
    if (exNameStats.has(k)) {
      exNameStats.get(k)!.pLogs.push(l);
    }
  });

  const keyExercises: KeyExerciseMetric[] = Array.from(exNameStats.values())
    .sort((a, b) => b.cLogs.length - a.cLogs.length)
    .slice(0, 8)
    .map(({ displayName, cLogs, pLogs }) => {
      const cWeighted = cLogs.filter((l) => Number(l.weight_kg) > 0);
      const pWeighted = pLogs.filter((l) => Number(l.weight_kg) > 0);
      const cMax = cWeighted.reduce((max, l) => (l.weight_kg > max ? l.weight_kg : max), 0);
      const pMax = pWeighted.reduce((max, l) => (l.weight_kg > max ? l.weight_kg : max), 0);
      const cAvg = cWeighted.length > 0 ? cWeighted.reduce((s, l) => s + l.weight_kg, 0) / cWeighted.length : 0;
      const pAvg = pWeighted.length > 0 ? pWeighted.reduce((s, l) => s + l.weight_kg, 0) / pWeighted.length : 0;

      const hasPrev = pWeighted.length > 0 && pMax > 0;
      const deltaPct = hasPrev ? Math.round(((cMax - pMax) / pMax) * 1000) / 10 : 0;

      return {
        name: displayName,
        currentMaxKg: Math.round(cMax * 10) / 10,
        previousMaxKg: Math.round(pMax * 10) / 10,
        currentAvgKg: Math.round(cAvg * 10) / 10,
        previousAvgKg: Math.round(pAvg * 10) / 10,
        deltaPercent: deltaPct,
      };
    });

  // 5b. Serie temporale sessioni (per grafici trend volume & RPE) + Eventi rilevanti reali
  const sortedCurrentSessions = [...currentSessions].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  const timeSeriesData = sortedCurrentSessions.map((sess) => {
    const sLogs = currentLogs.filter((l) => l.session_id === sess.id && !l.is_warmup);
    const vol = calcTotalVolume(sLogs);
    const dt = new Date(sess.end_time || sess.start_time);
    return {
      label: sess.week_number ? `W${sess.week_number} ${sess.day_name || ''}`.trim() : dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' }),
      date: dt.toISOString().slice(0, 10),
      volumeKg: Math.round(vol),
      avgRpe: typeof sess.rpe === 'number' && sess.rpe > 0 ? sess.rpe : 0,
      sessionsCount: 1,
    };
  });

  const recentEvents: AthleteReportSummary['recentEvents'] = [];
  sortedCurrentSessions.slice(-6).reverse().forEach((sess) => {
    const dt = new Date(sess.end_time || sess.start_time);
    const dateFormatted = dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
    if (isPainNote(sess.notes)) {
      recentEvents.push({
        id: `ev-pain-${sess.id}`,
        dateFormatted,
        title: `Fastidio in ${sess.day_name || 'Seduta'}`,
        description: (sess.notes || '').replace(/\n?\[RISOLTO[^\]]*\]/gi, '').trim().slice(0, 140),
        type: 'pain',
      });
    } else if (typeof sess.rpe === 'number' && sess.rpe >= 9) {
      recentEvents.push({
        id: `ev-rpe-${sess.id}`,
        dateFormatted,
        title: `Picco fatica RPE ${sess.rpe}/10`,
        description: `${sess.day_name || 'Seduta'} ${sess.week_number ? `(W${sess.week_number})` : ''} completata ad effort massimale.`,
        type: 'deload',
      });
    }
  });

  // 6. Calcolo Score Complessivo (0-100) — Allineato alla Formula Ufficiale Indice Aderenza (40/30/20/10)
  const hasPreviousPeriod = previousSessions.length > 0 && prevVol > 0;
  let overallScore = 0;
  if (!hasAssignment || totalCompletedInHistory === 0) {
    overallScore = 0;
  } else {
    // 1. Sedute (40%)
    const workoutScore = Math.min(100, Math.round((currentSessions.length / Math.max(1, targetSessionsInPeriod)) * 100));
    // 2. Serie (30%)
    const setsScore = Math.min(100, Math.round((currentLogs.length / Math.max(1, targetSessionsInPeriod * 14)) * 100));
    // 3. Feedback & RPE (20%)
    const feedbackCount = currentLogs.filter((l) => Boolean(l.notes && l.notes.trim().length > 0)).length + currentSessions.filter((s) => Boolean(s.notes || (s.rpe && s.rpe > 0))).length;
    const feedbackScore = currentLogs.length > 0 ? Math.min(100, Math.round((feedbackCount / Math.max(1, currentLogs.length)) * 100)) : (currentSessions.length > 0 ? 80 : 0);
    // 4. Check-in (10%)
    const checkinScore = 100;

    overallScore = Math.min(100, Math.max(0, Math.round(
      workoutScore * 0.40 +
      setsScore * 0.30 +
      feedbackScore * 0.20 +
      checkinScore * 0.10
    )));
  }

  // 7. Trend
  let trend: ReportTrend = 'neutral';
  if (!hasAssignment || totalCompletedInHistory === 0) {
    trend = 'neutral';
  } else if (!hasPreviousPeriod && currentSessions.length > 0) {
    trend = 'stable';
  } else if (overallScore >= 80 && totalVolumeKg.deltaPercent >= 0) {
    trend = 'positive';
  } else if (overallScore < 60 || totalVolumeKg.deltaPercent < -15 || currentPainCount > 1) {
    trend = 'negative';
  } else {
    trend = 'stable';
  }

  // 8. Singola Decisione Consigliata per Card
  let singleDecisionTitle = 'Continua Programma Corrente';
  let singleDecisionRationale = 'I parametri di carico, volume e recupero sono in perfetto equilibrio.';
  let singleDecisionType: AthleteReportSummary['singleDecisionType'] = 'maintain';
  let singleDecisionCtaLabel = 'Apri Copilot';

  const isMissingWeights = hasAssignment && currentSessions.length > 0 && curVol === 0;

  const activeDismissedAlerts: Set<string> = dismissedAlerts || (() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('builder_copilot_dismissed_alerts') : null;
      return saved ? new Set<string>(JSON.parse(saved)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  })();

  const isPainDismissed = activeDismissedAlerts.has(athlete.id) || activeDismissedAlerts.has(`prio-pain-${athlete.id}`);
  const isPenultDismissed = activeDismissedAlerts.has(athlete.id) || activeDismissedAlerts.has(`prio-penult-${athlete.id}`);

  if (!hasAssignment) {
    singleDecisionTitle = 'Assegna Scheda di Allenamento';
    singleDecisionRationale = 'Nessun programma attivo. Crea o assegna un mesociclo per avviare il percorso.';
    singleDecisionType = 'unassigned';
    singleDecisionCtaLabel = 'Assegna Programma';
  } else if (currentSessions.length === 0) {
    singleDecisionTitle = 'In Attesa di Inizio Scheda';
    singleDecisionRationale = `Scheda "${workoutTitle}" pronta. In attesa del primo allenamento registrato da parte di ${athlete.fullName}.`;
    singleDecisionType = 'inactivity';
    singleDecisionCtaLabel = 'Contatta Atleta';
  } else if (isMissingWeights && currentPainCount === 0) {
    singleDecisionTitle = 'Sollecita Compilazione Carichi';
    singleDecisionRationale = 'Sessione completata ma senza carichi registrati (Volume 0 kg). Sollecita l\'inserimento dei dati per tracciare la progressione.';
    singleDecisionType = 'missing_weights';
    singleDecisionCtaLabel = 'Sollecita Compilazione';
  } else if (currentPainCount > 0 && !isPainDismissed) {
    const painSubject = painDetailsSummary ? `su ${painDetailsSummary}` : 'nelle ultime sessioni';
    if (currentPainCount === 1 && totalCompletedInHistory <= 2) {
      singleDecisionTitle = painDetailsSummary ? `Fastidio su ${painDetailsSummary}` : 'Richiedi Video o Check Tecnico';
      singleDecisionRationale = `1° segnalazione di fastidio ${painSubject}: richiedi un video esecutivo o verifica la tecnica prima di modificare la scheda.`;
      singleDecisionType = 'pain';
      singleDecisionCtaLabel = 'Verifica Tecnica';
    } else {
      singleDecisionTitle = painDetailsSummary ? `Fastidio su ${painDetailsSummary}` : 'Sostituisci Esercizio a Rischio';
      singleDecisionRationale = `Segnalato fastidio articolare ${painSubject}. Valuta sostituzione variante o riduzione carico.`;
      singleDecisionType = 'pain';
      singleDecisionCtaLabel = 'Apri Decisione';
    }
  } else if (isPenultimateWeek && !isPenultDismissed) {
    singleDecisionTitle = 'Prepara Prossimo Mesociclo';
    singleDecisionRationale = `L'atleta è alla settimana ${currentWeek} di ${totalWeeks}. Prepara il prossimo blocco per dare continuità.`;
    singleDecisionType = 'penultimate_week';
    singleDecisionCtaLabel = 'Prepara Prossimo Blocco';
  } else if (isPainDismissed) {
    singleDecisionTitle = 'Decisione Applicata • In Monitoraggio';
    singleDecisionRationale = painDetailsSummary
      ? `Intervento registrato per ${painDetailsSummary}. Monitoraggio attivo delle prossime sessioni.`
      : 'Intervento Copilot registrato con successo nel programma.';
    singleDecisionType = 'maintain';
    singleDecisionCtaLabel = 'Gestito';
  } else if (currentAttendancePct < 70) {
    singleDecisionTitle = 'Intervento su Aderenza Bassa';
    singleDecisionRationale = `Aderenza al ${currentAttendancePct}%. Verifica frequenza settimanale o carico di lavoro.`;
    singleDecisionType = 'overload';
    singleDecisionCtaLabel = 'Apri Copilot';
  } else if (currentAvgRpe > 8.8) {
    singleDecisionTitle = 'Scarico Attivo / Deload';
    singleDecisionRationale = `RPE medio molto alto (${avgRpe.current}). Riduci volume del -30% per 1 settimana.`;
    singleDecisionType = 'overload';
    singleDecisionCtaLabel = 'Apri Copilot';
  } else if (overallScore >= 82 && hasPreviousPeriod && totalVolumeKg.deltaPercent >= 5) {
    singleDecisionTitle = 'Incrementa Sovraccarico (+2.5%)';
    singleDecisionRationale = 'Ottima risposta ipertrofica: aumenta i carichi target sui fondamentali.';
    singleDecisionType = 'stimulus';
    singleDecisionCtaLabel = 'Apri Copilot';
  }

  // 9. Sintesi IA Narrativa
  let aiNarrativeSummary = '';
  if (!hasAssignment) {
    aiNarrativeSummary = `L'atleta ${athlete.fullName} non ha ancora un programma di allenamento assegnato. Assegna una scheda per iniziare a raccogliere dati di performance.`;
  } else if (currentSessions.length === 0) {
    aiNarrativeSummary = `Scheda "${workoutTitle}" assegnata. In attesa del primo allenamento registrato da parte di ${athlete.fullName}.`;
  } else {
    aiNarrativeSummary = `Nelle ultime settimane ${athlete.fullName} ha completato ${currentSessions.length} sessioni con un'aderenza del ${currentAttendancePct}%. ${singleDecisionRationale}`;
  }

  // 10. Direzione Strategica
  const whatIsWorking: string[] = [];
  const whatNeedsAttention: string[] = [];
  let recommendedAction: ReportStrategicAction = 'continue';
  let recommendedActionLabel = 'Mantieni il Programma Corrente';
  let recommendedActionDescription = 'I parametri di progressione e recupero sono ottimali.';

  if (!hasAssignment) {
    whatNeedsAttention.push('Programma di allenamento non ancora assegnato.');
    recommendedAction = 'assign_program';
    recommendedActionLabel = 'Assegna Programma';
    recommendedActionDescription = 'Seleziona o crea una scheda di allenamento per avviare il percorso atletico.';
  } else if (currentSessions.length === 0) {
    whatNeedsAttention.push(`Nessuna sessione registrata per la scheda "${workoutTitle}" nel periodo.`);
    recommendedAction = 'contact_athlete';
    recommendedActionLabel = 'Contatta Atleta';
    recommendedActionDescription = 'Invia un messaggio in chat per verificare motivazione o difficoltà di orario.';
  } else {
    if (currentAttendancePct >= 85) {
      whatIsWorking.push(`Ottima costanza e frequenza negli allenamenti (${currentAttendancePct}% aderenza).`);
    }
    if (hasPreviousPeriod && totalVolumeKg.deltaPercent > 0) {
      whatIsWorking.push(`Volume di lavoro in crescita (+${totalVolumeKg.deltaPercent}% rispetto al periodo precedente).`);
    } else if (!hasPreviousPeriod && currentSessions.length > 0) {
      whatIsWorking.push(`Sessione iniziale registrata con successo: baseline carichi e volumi impostata (${curVol.toLocaleString('it-IT')} kg).`);
    }
    if (currentPainCount === 0) {
      whatIsWorking.push('Nessun fastidio articolare o infortunio segnalato.');
    }

    if (currentPainCount > 0) {
      whatNeedsAttention.push(`${currentPainCount} segnalazione/i di fastidio articolare post-allenamento.`);
      recommendedAction = 'change_exercises';
      recommendedActionLabel = 'Sostituisci Esercizi Critici';
      recommendedActionDescription = 'Inserisci varianti articolari guidate per mantenere lo stimolo proteggendo le articolazioni.';
    } else if (isPenultimateWeek) {
      whatNeedsAttention.push(`Blocco giunto alla penultima settimana (${currentWeek} di ${totalWeeks}).`);
      recommendedAction = 'deload';
      recommendedActionLabel = 'Prepara Prossimo Blocco';
      recommendedActionDescription = 'Struttura la nuova progressione per dare continuità all\'atleta.';
    } else if (currentAttendancePct < 70) {
      whatNeedsAttention.push(`Aderenza al ${currentAttendancePct}%, sotto la soglia minima.`);
      recommendedAction = 'contact_athlete';
      recommendedActionLabel = 'Contatta Atleta';
      recommendedActionDescription = 'Invia un messaggio per verificare impegni o difficoltà con la frequenza.';
    } else if (overallScore >= 80 && totalVolumeKg.deltaPercent >= 5) {
      recommendedAction = 'increase_stimulus';
      recommendedActionLabel = 'Aumenta Stimolo & Sovraccarico';
      recommendedActionDescription = 'Incrementa i carichi target del +2.5% o aggiungi 1 serie sui gruppi carenti.';
    }
  }

  if (whatIsWorking.length === 0) whatIsWorking.push('Dati atleta sincronizzati.');
  if (whatNeedsAttention.length === 0) whatNeedsAttention.push('Nessuna criticità rilevata, parametri in perfetto equilibrio.');

  const safeAthleteName =
    athlete.fullName ||
    [athlete.firstName, athlete.lastName].filter(Boolean).join(' ') ||
    athlete.email ||
    'Atleta';

  return {
    athleteId: athlete.id,
    athleteName: safeAthleteName,
    athleteEmail: athlete.email,
    avatarUrl: athlete.avatarUrl,
    workoutTitle,
    workoutId: assignment?.workout_id || assignment?.workout?.id,
    daysPerWeek: targetSessionsPerWeek,
    currentWeek,
    totalWeeks,
    blockProgressPercent,
    programStatus,
    programStatusLabel,
    isPenultimateWeek,
    trend,
    overallScore,
    aiNarrativeSummary,
    singleDecisionTitle,
    singleDecisionRationale,
    singleDecisionType,
    singleDecisionCtaLabel,
    attendance,
    completedSessions,
    avgRpe,
    painReportsCount,
    painDetailsSummary,
    latestPainSessionId,
    latestPainSessionDate,
    totalVolumeKg,
    keyExercises,
    muscleGroups,
    timeSeriesData,
    recentEvents,
    whatIsWorking,
    whatNeedsAttention,
    recommendedAction,
    recommendedActionLabel,
    recommendedActionDescription,
  };
}

export function buildTeamOverviewReport(
  timeframe: TimeframeOption,
  athletes: Athlete[],
  sessions: RawSession[],
  logs: RawExerciseLog[],
  assignments: RawAssignment[],
  exerciseNamesMap: Map<string, string>,
  workoutDaysMap?: Record<string, string[]>,
  progressMap?: Map<string, { daysPerWeek?: number; orderedDays?: string[]; plannedSessions?: number; progressPercentage?: number; totalWeeks?: number }>
): TeamOverviewReportData {
  const days = getTimeframeDays(timeframe);
  const now = new Date();
  const currentStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const previousStart = new Date(Date.now() - 2 * days * 24 * 60 * 60 * 1000);

  const currentRangeLabel = `${currentStart.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })} – ${now.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })}`;
  const previousRangeLabel = `${previousStart.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })} – ${currentStart.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })}`;

  // Lettura alert archiviati / gestiti dal coach
  const dismissedAlerts: Set<string> = (() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('builder_copilot_dismissed_alerts') : null;
      return saved ? new Set<string>(JSON.parse(saved)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  })();

  const athletesReports = athletes.map((ath) =>
    buildAthleteReport(ath, timeframe, sessions, logs, assignments, exerciseNamesMap, dismissedAlerts, workoutDaysMap, progressMap)
  );

  const eligibleReports = athletesReports.filter((a) => a.programStatus !== 'unassigned');
  const unassignedReports = athletesReports.filter((a) => a.programStatus === 'unassigned');
  const penultimateReports = athletesReports.filter((a) => a.isPenultimateWeek);

  const curTeamAtt = eligibleReports.length > 0
    ? eligibleReports.reduce((sum, a) => sum + a.attendance.current, 0) / eligibleReports.length
    : 0;
  const prevTeamAtt = eligibleReports.length > 0
    ? eligibleReports.reduce((sum, a) => sum + a.attendance.previous, 0) / eligibleReports.length
    : 0;

  const curTeamVol = eligibleReports.reduce((sum, a) => sum + a.totalVolumeKg.current, 0);
  const prevTeamVol = eligibleReports.reduce((sum, a) => sum + a.totalVolumeKg.previous, 0);

  const positiveCount = eligibleReports.filter((a) => a.trend === 'positive').length;
  const stableCount = eligibleReports.filter((a) => a.trend === 'stable').length;
  const negativeCount = eligibleReports.filter((a) => a.trend === 'negative').length;
  const activeAlertsCount = eligibleReports.filter((a) => {
    const isPainDismissed = dismissedAlerts.has(a.athleteId) || dismissedAlerts.has(`prio-pain-${a.athleteId}`);
    return (!isPainDismissed && a.painReportsCount.current > 0) || (a.programStatus === 'active' && (a.attendance.current < 70 || a.trend === 'negative'));
  }).length;

  const todayPriorities: DecisionPriorityItem[] = [];

  // 1. Dolori articolari segnalati (TUTTE le segnalazioni attive degli atleti, senza tetto limitante)
  const painAthletes = eligibleReports.filter(
    (a) => a.painReportsCount.current > 0 && !dismissedAlerts.has(a.athleteId) && !dismissedAlerts.has(`prio-pain-${a.athleteId}`)
  );
  painAthletes.forEach((pa) => {
    const painTitle = pa.painDetailsSummary
      ? `Fastidio su ${pa.painDetailsSummary}`
      : `Verifica fastidio articolare per ${pa.athleteName}`;
    const painRationale = pa.painDetailsSummary
      ? `Segnalato fastidio articolare su: ${pa.painDetailsSummary}.`
      : `${pa.painReportsCount.current} segnalazione/i di fastidio registrate nelle ultime sessioni.`;

    todayPriorities.push({
      id: `prio-pain-${pa.athleteId}`,
      athleteId: pa.athleteId,
      athleteName: pa.athleteName,
      sessionId: pa.latestPainSessionId,
      sessionDate: pa.latestPainSessionDate,
      exerciseName: pa.painDetailsSummary,
      title: painTitle,
      rationale: painRationale,
      type: 'pain',
      urgency: 'high',
      ctaLabel: 'Apri Decisione',
      targetAction: 'copilot',
    });
  });

  // 2. Atleti in Penultima Settimana (Priorità Media/Alta)
  const pendingPenultimateReports = penultimateReports.filter(
    (pa) => !dismissedAlerts.has(pa.athleteId) && !dismissedAlerts.has(`prio-penult-${pa.athleteId}`)
  );
  pendingPenultimateReports.forEach((pa) => {
    todayPriorities.push({
      id: `prio-penult-${pa.athleteId}`,
      athleteId: pa.athleteId,
      athleteName: pa.athleteName,
      title: `Prepara prossimo blocco per ${pa.athleteName}`,
      rationale: `L'atleta è alla settimana ${pa.currentWeek} di ${pa.totalWeeks}. Pianifica la nuova scheda per dare continuità.`,
      type: 'penultimate_week',
      urgency: 'medium',
      ctaLabel: 'Prepara Prossimo Blocco',
      targetAction: 'renew',
    });
  });

  // 3. Atleti Da Avviare / Senza Programma
  const pendingUnassignedReports = unassignedReports.filter(
    (a) => !dismissedAlerts.has(a.athleteId) && !dismissedAlerts.has(`prio-unassigned-${a.athleteId}`)
  );
  if (pendingUnassignedReports.length > 0) {
    const firstUnassigned = pendingUnassignedReports[0];
    todayPriorities.push({
      id: `prio-unassigned-${firstUnassigned.athleteId}`,
      athleteId: firstUnassigned.athleteId,
      athleteName: firstUnassigned.athleteName,
      title: `${pendingUnassignedReports.length} Atleti senza programma attivo`,
      rationale: `${firstUnassigned.athleteName} e altri ${pendingUnassignedReports.length - 1} atleti attendono l'assegnazione della scheda.`,
      type: 'unassigned',
      urgency: 'medium',
      ctaLabel: 'Assegna Programma',
      targetAction: 'assign',
    });
  }

  return {
    timeframe,
    timeframeLabel: getTimeframeLabel(timeframe),
    currentRangeLabel,
    previousRangeLabel,
    todayPriorities,
    avgTeamAttendance: calculateDelta(curTeamAtt, prevTeamAtt),
    totalTeamVolumeKg: calculateDelta(curTeamVol, prevTeamVol),
    totalAthletesCount: athletes.length,
    eligibleAthletesCount: eligibleReports.length,
    unassignedAthletesCount: unassignedReports.length,
    penultimateWeekAthletesCount: penultimateReports.length,
    positiveAthletesCount: positiveCount,
    stableAthletesCount: stableCount,
    negativeAthletesCount: negativeCount,
    activeAlertsCount,
    athletesReports,
  };
}
