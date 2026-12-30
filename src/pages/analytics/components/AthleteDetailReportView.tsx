import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Calendar,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  Activity,
  Dumbbell,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  Zap,
  FileText,
  Clock,
  Compass,
  FilePlus2,
  RotateCcw,
  Pencil,
  Loader2,
  LayoutGrid,
  Flame,
  History,
  Gauge,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { isPainFeedback } from '../../../utils/painAnalysis';
import { useToast } from '../../../context/ToastContext';
import {
  CoachWorkoutSessionEditModal,
  EditableWorkoutSession,
} from './CoachWorkoutSessionEditModal';
import {
  TimeframeOption,
  AthleteReportSummary,
  Athlete,
} from '../../../types';
import { ExerciseItem } from '../../../types/exercise';
import { AthleteSelectDropdown } from './AthleteSelectDropdown';
import {
  AthleteWorkoutHistorySection,
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from './AthleteWorkoutHistorySection';
import { AthleteVolumeAnalyticsSection } from './AthleteVolumeAnalyticsSection';
import { ExerciseStrengthAnalyticsCard } from './ExerciseStrengthAnalyticsCard';
import { IntensityEffortDensityCard } from './IntensityEffortDensityCard';
import { WorkDistributionCard } from './WorkDistributionCard';
import { AthleteAdherenceBadge } from '../../../components/coach/AthleteAdherenceBadge';
import { fetchAthleteAdherenceData, AdherenceScoreResult } from '../../../services/adherenceService';

type AthleteAnalyticsTab = 'panoramica' | 'volume' | 'intensita_lavoro' | 'forza_logbook';

interface AthleteDetailReportViewProps {
  athleteReport: AthleteReportSummary;
  allAthletes: Athlete[];
  allReports?: AthleteReportSummary[];
  timeframe: TimeframeOption;
  currentRangeLabel: string;
  previousRangeLabel: string;
  sessions?: RawWorkoutSession[];
  logs?: RawExerciseLogItem[];
  exerciseMetaMap?: Map<string, ExerciseMeta>;
  libraryExercises?: ExerciseItem[];
  onDataUpdated?: () => Promise<void> | void;
  onTimeframeChange: (tf: TimeframeOption) => void;
  onSelectAthlete: (athleteId: string) => void;
  onBackToOverview: () => void;
  onNavigateToChat: (athleteId: string) => void;
  onNavigateToWorkouts: (athleteId: string) => void;
  onOpenCopilot: (athleteId: string, athleteName: string, workoutTitle: string) => void;
}

export const AthleteDetailReportView: React.FC<AthleteDetailReportViewProps> = ({
  athleteReport,
  allAthletes,
  allReports,
  timeframe,
  currentRangeLabel,
  previousRangeLabel,
  sessions = [],
  logs = [],
  exerciseMetaMap = new Map(),
  libraryExercises = [],
  onDataUpdated = () => {},
  onTimeframeChange,
  onSelectAthlete,
  onBackToOverview,
  onNavigateToChat,
  onNavigateToWorkouts,
  onOpenCopilot,
}) => {
  const isUnassigned = athleteReport.programStatus === 'unassigned';

  const { showSuccess, showError } = useToast();
  const [activeAnalyticsTab, setActiveAnalyticsTab] = useState<AthleteAnalyticsTab>('panoramica');
  const [adherenceData, setAdherenceData] = React.useState<AdherenceScoreResult | null>(null);
  const [editingSession, setEditingSession] = useState<EditableWorkoutSession | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [resolvingSessionId, setResolvingSessionId] = useState<string | null>(null);
  const [localResolvedMap, setLocalResolvedMap] = useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (!athleteReport.athleteId) return;
    let isMounted = true;
    fetchAthleteAdherenceData(athleteReport.athleteId).then((res) => {
      if (isMounted) setAdherenceData(res);
    });
    return () => { isMounted = false; };
  }, [athleteReport.athleteId]);

  const timeframeButtons: { id: TimeframeOption; label: string; short: string }[] = [
    { id: 'weekly', label: 'Settimanale', short: '7gg' },
    { id: 'monthly', label: 'Mensile', short: '30gg' },
    { id: 'bimonthly', label: 'Bimestrale', short: '2 mesi' },
    { id: 'six_months', label: 'Semestrale', short: '6 mesi' },
    { id: 'yearly', label: 'Annuale', short: '1 anno' },
  ];

  // Identifica l'ID del workout attivo dell'atleta (preferendo athleteReport.workoutId rispetto alle sessioni)
  const activeWorkoutId = useMemo(() => {
    if (athleteReport.workoutId) return athleteReport.workoutId;
    const athSessions = sessions.filter((s) => s.athlete_id === athleteReport.athleteId && s.workout_id);
    if (athSessions.length > 0) {
      return athSessions[0].workout_id;
    }
    return undefined;
  }, [athleteReport.workoutId, sessions, athleteReport.athleteId]);

  const keyExerciseNames = useMemo(
    () => athleteReport.keyExercises.map((k) => k.name),
    [athleteReport.keyExercises]
  );

  // 2. Matrice Rispetto Settimane di Allenamento
  const weeklyAdherenceMatrix = React.useMemo(() => {
    const totalWeeks = Math.max(athleteReport.totalWeeks || 4, 1);

    // Filtra e ordina cronologicamente le sessioni completate dell'atleta
    const athleteSessions = sessions
      .filter((s) => s.athlete_id === athleteReport.athleteId && s.end_time)
      .sort((a, b) => new Date(a.start_time || a.end_time || 0).getTime() - new Date(b.start_time || b.end_time || 0).getTime());

    // Calcola se ci sono settimane con un ritmo programmato più alto (es. schede a 4 o 5 giorni)
    const sessionsPerWeekCount = new Map<number, number>();
    athleteSessions.forEach((s) => {
      const w = s.week_number || 1;
      sessionsPerWeekCount.set(w, (sessionsPerWeekCount.get(w) || 0) + 1);
    });
    let maxWeekSessions = 0;
    sessionsPerWeekCount.forEach((c) => {
      if (c > maxWeekSessions) maxWeekSessions = c;
    });

    const targetSessionsPerWeek = Math.max(
      athleteReport.daysPerWeek && athleteReport.daysPerWeek > 0 ? athleteReport.daysPerWeek : 3,
      maxWeekSessions > 0 && maxWeekSessions <= 7 ? maxWeekSessions : 0
    );

    // Rileva se i week_number nel DB sono affidabili o se sono tutti appiattiti allo stesso valore (es. tutte week 1)
    const distinctDbWeeks = new Set(
      athleteSessions.map((s) => s.week_number).filter((w): w is number => typeof w === 'number' && w > 0)
    );
    const hasFlattenedWeeks = athleteSessions.length > targetSessionsPerWeek && distinctDbWeeks.size <= 1;

    // Mappa ciascuna sessione alla settimana coerente lungo il blocco
    const sessionWeekMap = new Map<string, number>();
    athleteSessions.forEach((sess, idx) => {
      let assignedWeek: number;
      if (!hasFlattenedWeeks && sess.week_number && sess.week_number >= 1 && sess.week_number <= totalWeeks) {
        assignedWeek = sess.week_number;
      } else {
        // Ripartizione cronologica naturale lungo le settimane del blocco
        assignedWeek = Math.min(totalWeeks, Math.floor(idx / targetSessionsPerWeek) + 1);
      }
      sessionWeekMap.set(sess.id, assignedWeek);
    });

    const list: Array<{
      weekNum: number;
      completedCount: number;
      targetCount: number;
      status: 'completed' | 'in_progress' | 'pending' | 'missed';
    }> = [];

    for (let w = 1; w <= totalWeeks; w++) {
      const weekSessions = athleteSessions.filter((s) => sessionWeekMap.get(s.id) === w);
      const rawCount = weekSessions.length;
      const completedCount = rawCount;

      let status: 'completed' | 'in_progress' | 'pending' | 'missed' = 'pending';

      if (w < athleteReport.currentWeek) {
        status = rawCount >= targetSessionsPerWeek ? 'completed' : rawCount > 0 ? 'in_progress' : 'missed';
      } else if (w === athleteReport.currentWeek) {
        status = rawCount >= targetSessionsPerWeek ? 'completed' : rawCount > 0 ? 'in_progress' : 'pending';
      } else {
        status = rawCount > 0 ? (rawCount >= targetSessionsPerWeek ? 'completed' : 'in_progress') : 'pending';
      }

      list.push({
        weekNum: w,
        completedCount,
        targetCount: targetSessionsPerWeek,
        status,
      });
    }

    return list;
  }, [athleteReport.totalWeeks, athleteReport.currentWeek, athleteReport.daysPerWeek, sessions, athleteReport.athleteId]);

  const weeklyBreakdown = weeklyAdherenceMatrix;

  // 3. Elenco Segnalazioni Dolori e Fastidi mirati
  const painList = useMemo(() => {
    const list: Array<{
      sessionId?: string;
      rawSession?: RawWorkoutSession;
      sessionTitle: string;
      dateFormatted: string;
      text: string;
      isResolved: boolean;
    }> = [];

    const athleteSessions = sessions
      .filter((s) => s.athlete_id === athleteReport.athleteId && s.end_time)
      .sort((a, b) => new Date(b.start_time || 0).getTime() - new Date(a.start_time || 0).getTime());

    athleteSessions.forEach((sess) => {
      const sessNotes = sess.notes || '';
      const sessionLogs = logs.filter((l) => l.session_id === sess.id);
      const painLogInSession = sessionLogs.find((l) => isPainFeedback(l.notes));

      const hasPainInNotes = isPainFeedback(sessNotes);
      const hasPain = hasPainInNotes || Boolean(painLogInSession);

      if (hasPain) {
        const dt = new Date(sess.end_time || sess.start_time || Date.now());
        const hasResolvedTag = sessNotes.includes('[RISOLTO');
        const isLocallyMarked = localResolvedMap[sess.id];
        const isResolved = isLocallyMarked !== undefined ? isLocallyMarked : hasResolvedTag;

        let displayNote = sessNotes;
        if (!hasPainInNotes && painLogInSession) {
          const exMeta = painLogInSession.exercise_id ? exerciseMetaMap.get(painLogInSession.exercise_id) : undefined;
          displayNote = `${exMeta?.name || 'Esercizio'}: "${painLogInSession.notes}"`;
        }

        list.push({
          sessionId: sess.id,
          rawSession: sess,
          sessionTitle: `${sess.day_name || 'Seduta'} (W${sess.week_number || 1})`,
          dateFormatted: dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' }),
          text: displayNote,
          isResolved,
        });
      }
    });

    // Se presente sintesi generale ma lista vuota, aggiungi la sintesi
    if (list.length === 0 && athleteReport.painDetailsSummary) {
      list.push({
        sessionTitle: 'Segnalazione Questionario',
        dateFormatted: 'Recente',
        text: athleteReport.painDetailsSummary,
        isResolved: false,
      });
    }

    return list;
  }, [sessions, logs, exerciseMetaMap, athleteReport.athleteId, athleteReport.painDetailsSummary, localResolvedMap]);

  const unresolvedPainCount = painList.filter((p) => !p.isResolved).length;

  // Apertura modale correzione per la specifica seduta segnalata
  const handleOpenCorrectionForSession = (rawSession: RawWorkoutSession) => {
    const sessionLogs = logs.filter((l) => l.session_id === rawSession.id);
    const exMap = new Map<string, {
      exerciseId: string;
      name: string;
      sets: {
        logId?: string;
        setNumber: number;
        reps: number;
        weightKg: number;
        rpe?: string;
        notes?: string;
      }[];
    }>();

    sessionLogs.forEach((log) => {
      const meta = log.exercise_id ? exerciseMetaMap.get(log.exercise_id) : undefined;
      const exName = meta?.name || 'Esercizio';
      const exId = log.exercise_id || exName;
      if (!exMap.has(exId)) {
        exMap.set(exId, {
          exerciseId: log.exercise_id || '',
          name: exName,
          sets: [],
        });
      }
      const entry = exMap.get(exId)!;
      let extractedRpe: string | undefined = undefined;
      if (log.notes && log.notes.includes('RPE:')) {
        const match = log.notes.match(/RPE:\s*([\d.]+)/i);
        if (match) extractedRpe = match[1];
      }
      entry.sets.push({
        logId: log.id,
        setNumber: Number(log.set_number) || entry.sets.length + 1,
        reps: Number(log.reps_completed) || 0,
        weightKg: Number(log.weight_kg) || 0,
        rpe: extractedRpe,
        notes: log.notes,
      });
    });

    const exercises = Array.from(exMap.values()).map((item) => {
      item.sets.sort((a, b) => a.setNumber - b.setNumber);
      return {
        exerciseId: item.exerciseId,
        name: item.name,
        sets: item.sets,
      };
    });

    const dt = new Date(rawSession.start_time || rawSession.end_time || Date.now());
    const editable: EditableWorkoutSession = {
      id: rawSession.id,
      athleteId: rawSession.athlete_id,
      athleteName: athleteReport.athleteName,
      workoutId: rawSession.workout_id,
      workoutTitle: rawSession.workouts?.title || athleteReport.workoutTitle,
      dayName: rawSession.day_name || 'Seduta',
      weekNumber: rawSession.week_number || 1,
      startTime: rawSession.start_time,
      endTime: rawSession.end_time,
      dateFormatted: dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' }),
      timeFormatted: dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      durationMinutes: rawSession.start_time && rawSession.end_time
        ? Math.max(1, Math.round((new Date(rawSession.end_time).getTime() - new Date(rawSession.start_time).getTime()) / 60000))
        : 60,
      rpe: rawSession.rpe,
      notes: rawSession.notes,
      exercises,
    };

    setEditingSession(editable);
    setIsEditModalOpen(true);
  };

  // Toggle Segna come Risolto / Riapri
  const handleToggleResolvePain = async (item: { sessionId?: string; text: string; isResolved: boolean }) => {
    if (!item.sessionId) {
      showError('Nessuna sessione specifica associata a questo messaggio.');
      return;
    }
    const nextResolved = !item.isResolved;
    setResolvingSessionId(item.sessionId);

    // Aggiornamento ottimistico
    setLocalResolvedMap((prev) => ({
      ...prev,
      [item.sessionId!]: nextResolved,
    }));

    try {
      let updatedNotes = item.text || '';
      if (nextResolved) {
        if (!updatedNotes.includes('[RISOLTO DAL COACH')) {
          const dateTag = new Date().toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
          updatedNotes = updatedNotes.trim()
            ? `${updatedNotes}\n[RISOLTO DAL COACH — ${dateTag}]`
            : `[RISOLTO DAL COACH — ${dateTag}]`;
        }
      } else {
        updatedNotes = updatedNotes.replace(/\n?\[RISOLTO DAL COACH[^\]]*\]/gi, '').trim();
      }

      const { error } = await supabase
        .from('workout_sessions')
        .update({ notes: updatedNotes || null })
        .eq('id', item.sessionId);

      if (error) {
        throw error;
      }

      showSuccess(
        nextResolved
          ? 'Fastidio contrassegnato come risolto con successo!'
          : 'Segnalazione riaperta.'
      );

      if (onDataUpdated) {
        await onDataUpdated();
      }
    } catch (err: unknown) {
      console.error('Errore aggiornamento stato fastidio:', err);
      // Rollback
      setLocalResolvedMap((prev) => ({
        ...prev,
        [item.sessionId!]: item.isResolved,
      }));
      showError(err instanceof Error ? err.message : 'Impossibile aggiornare lo stato del fastidio.');
    } finally {
      setResolvingSessionId(null);
    }
  };

  const handleSessionSaved = async () => {
    if (onDataUpdated) {
      await onDataUpdated();
    }
  };

  const getTrendBadge = () => {
    if (isUnassigned) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 shadow-sm">
          <FilePlus2 className="w-3.5 h-3.5 text-indigo-400" />
          <span>Programma non assegnato</span>
        </span>
      );
    }
    if (athleteReport.programStatus === 'pending_start') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-sm">
          <Calendar className="w-3.5 h-3.5 text-sky-400" />
          <span>In attesa di inizio</span>
        </span>
      );
    }

    const hasPreviousData = athleteReport.completedSessions.previous > 0 || athleteReport.totalVolumeKg.previous > 0;

    if (!hasPreviousData && athleteReport.completedSessions.current > 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-amber-500/10 shadow-md">
          <Activity className="w-3.5 h-3.5 text-amber-400" />
          <span>Nuova Baseline Iniziale</span>
        </span>
      );
    }

    switch (athleteReport.trend) {
      case 'positive':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-emerald-500/10 shadow-md">
            <TrendingUp className="w-4 h-4" />
            <span>Trend Positivo (+{athleteReport.totalVolumeKg.deltaPercent}%)</span>
          </span>
        );
      case 'negative':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-rose-500/10 shadow-md">
            <TrendingDown className="w-4 h-4" />
            <span>Trend in Calo ({athleteReport.totalVolumeKg.deltaPercent}%)</span>
          </span>
        );
      case 'stable':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-amber-500/10 shadow-md">
            <Minus className="w-4 h-4" />
            <span>Trend Stabile</span>
          </span>
        );
    }
  };


  return (
    <div className="space-y-6">
      {/* ─── 1. TOP BAR: TORNA ALLA PANORAMICA + SELETTORE ATLETA ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-3xl bg-[#0c1018] border border-slate-800 shadow-xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToOverview}
            className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Panoramica Squadra</span>
          </button>
        </div>

        {/* Switcher Veloce Atleta Custom */}
        <div className="flex items-center gap-2.5 self-stretch sm:self-auto">
          <span className="text-xs font-bold text-slate-400 hidden md:inline">Atleta:</span>
          <AthleteSelectDropdown
            athletes={allAthletes}
            selectedAthleteId={athleteReport.athleteId}
            onSelectAthlete={onSelectAthlete}
            athletesReports={allReports}
          />
        </div>
      </div>

      {/* ─── 2. BARRA ORIZZONTE TEMPORALE DEDICATA (SENZA TRONCAMENTI) ─── */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#0c1018] border border-slate-800 shadow-xl space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center font-bold">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-white uppercase tracking-wider text-[11px]">
              Orizzonte Temporale:
            </span>
          </div>
          <p className="text-slate-400 font-medium text-xs">
            Periodo Corrente: <strong className="text-white">{currentRangeLabel}</strong> vs{' '}
            <span className="text-slate-400">Precedente: {previousRangeLabel}</span>
          </p>
        </div>

        {/* 5 Pulsanti Orizzonte Temporale Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-slate-950/90 border border-slate-800/90">
          {timeframeButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => onTimeframeChange(btn.id)}
              className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 ${
                timeframe === btn.id
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-lg shadow-amber-500/20 scale-[1.01]'
                  : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-850'
              }`}
            >
              <span>{btn.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ─── 3. HEADER ATLETA: NOME, SCHEDA, HEALTH SCORE, SINTESI ─── */}
      <div className="p-5 sm:p-7 rounded-3xl bg-slate-950/90 border border-slate-800 shadow-2xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-amber-500/30 flex items-center justify-center text-amber-300 font-black text-xl sm:text-2xl shadow-lg shrink-0">
              {athleteReport.avatarUrl ? (
                <img
                  src={athleteReport.avatarUrl}
                  alt={athleteReport.athleteName}
                  className="w-full h-full object-cover rounded-2xl"
                />
              ) : (
                athleteReport.athleteName.substring(0, 2).toUpperCase()
              )}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {athleteReport.athleteName}
                </h2>
                {getTrendBadge()}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold flex-wrap">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Dumbbell className="w-3.5 h-3.5 text-amber-400" />
                  {athleteReport.workoutTitle}
                </span>
                {!isUnassigned && (
                  <>
                    <span>•</span>
                    <span>
                      {athleteReport.blockProgressPercent === 0
                        ? `Settimana 1 di ${athleteReport.totalWeeks} (0% Blocco • In attesa di avvio)`
                        : `Settimana ${athleteReport.currentWeek} di ${athleteReport.totalWeeks} (${athleteReport.blockProgressPercent}% Blocco)`}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Official Adherence Score Card */}
          <div className="shrink-0 self-start md:self-auto">
            {adherenceData ? (
              <AthleteAdherenceBadge adherence={adherenceData} size="md" />
            ) : (
              <div className="flex items-center gap-4 bg-slate-950/80 p-3.5 px-5 rounded-2xl border border-slate-800">
                <div className="text-left">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                    Indice Aderenza
                  </span>
                  <span className="text-xs text-slate-500 font-medium">Ufficiale (28 gg)</span>
                </div>
                <div className="text-2xl font-black font-mono px-3.5 py-1 rounded-xl border border-slate-800 text-slate-400">
                  {isUnassigned ? '--/100' : '...'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sintesi Narrativa IA dell'Andamento */}
        <div className={`p-4 sm:p-5 rounded-2xl border space-y-2 relative ${
          isUnassigned
            ? 'bg-indigo-500/10 border-indigo-500/25'
            : 'bg-amber-500/10 border-amber-500/25'
        }`}>
          <div className={`flex items-center gap-2 ${isUnassigned ? 'text-indigo-400' : 'text-amber-400'}`}>
            <Sparkles className="w-4 h-4" />
            <span className="text-xs font-black uppercase tracking-wider">
              {isUnassigned ? 'Stato Atleta' : `Sintesi IA dell'Andamento (${currentRangeLabel} vs ${previousRangeLabel})`}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-medium">
            {athleteReport.aiNarrativeSummary}
          </p>
        </div>

        {/* SE UNASSIGNED: BOX AZIONE IN EVIDENZA */}
        {isUnassigned && (
          <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <h4 className="text-sm font-black text-white">Nessun dato di allenamento disponibile</h4>
              <p className="text-xs text-slate-400">
                Assegna una scheda di allenamento dal catalogo o creane una personalizzata per iniziare il monitoraggio.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateToWorkouts(athleteReport.athleteId)}
                className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center gap-2 transition-all shadow-lg hover:shadow-indigo-500/25 cursor-pointer active:scale-95"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Assegna programma</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateToChat(athleteReport.athleteId)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-2 transition-all border border-slate-700 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-purple-400" />
                <span>Contatta</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── 3. SE NON ASSEGNATO, STOP QUI (EVITA GRAFICI VUOTI O FALSE COMPARAZIONI) ─── */}
      {!isUnassigned && (
        <>
          {/* ─── BARRA SUB-TAB DATA LAB ATLETA ─── */}
          <div className="p-1.5 rounded-2xl bg-[#0c1018] border border-slate-800 shadow-lg flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveAnalyticsTab('panoramica')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeAnalyticsTab === 'panoramica'
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Panoramica & Copilot</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAnalyticsTab('volume')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeAnalyticsTab === 'volume'
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>Volume & Mappe Distretti</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAnalyticsTab('intensita_lavoro')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeAnalyticsTab === 'intensita_lavoro'
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Gauge className="w-4 h-4" />
              <span>Intensità, Effort &amp; Lavoro</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAnalyticsTab('forza_logbook')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeAnalyticsTab === 'forza_logbook'
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Forza (e1RM) & Logbook</span>
            </button>
          </div>

          {/* ═══ TAB: VOLUME & MAPPE DISTRETTI ═══ */}
          {activeAnalyticsTab === 'volume' && (
            <AthleteVolumeAnalyticsSection
              athleteId={athleteReport.athleteId}
              activeWorkoutId={activeWorkoutId}
              timeframe={timeframe}
              currentRangeLabel={currentRangeLabel}
              sessions={sessions}
              logs={logs}
              exerciseMetaMap={exerciseMetaMap}
              libraryExercises={libraryExercises}
            />
          )}

          {/* ═══ TAB: INTENSITÀ, EFFORT & DISTRIBUZIONE LAVORO ═══ */}
          {activeAnalyticsTab === 'intensita_lavoro' && (
            <div className="space-y-6">
              <IntensityEffortDensityCard
                athleteId={athleteReport.athleteId}
                timeframe={timeframe}
                currentRangeLabel={currentRangeLabel}
                sessions={sessions}
                logs={logs}
                exerciseMetaMap={exerciseMetaMap}
              />
              <WorkDistributionCard
                athleteId={athleteReport.athleteId}
                activeWorkoutId={activeWorkoutId}
                timeframe={timeframe}
                currentRangeLabel={currentRangeLabel}
                sessions={sessions}
                logs={logs}
                exerciseMetaMap={exerciseMetaMap}
                libraryExercises={libraryExercises}
              />
            </div>
          )}

          {/* ═══ TAB: FORZA (e1RM) & LOGBOOK ═══ */}
          {activeAnalyticsTab === 'forza_logbook' && (
            <div className="space-y-6">
              <ExerciseStrengthAnalyticsCard
                athleteId={athleteReport.athleteId}
                activeWorkoutId={activeWorkoutId}
                activeWorkoutTitle={athleteReport.workoutTitle}
                keyExerciseNames={keyExerciseNames}
                sessions={sessions}
                logs={logs}
                exerciseMetaMap={exerciseMetaMap}
                libraryExercises={libraryExercises}
              />
              <AthleteWorkoutHistorySection
                athleteId={athleteReport.athleteId}
                athleteName={athleteReport.athleteName}
                activeWorkoutTitle={athleteReport.workoutTitle}
                sessions={sessions}
                logs={logs}
                exerciseMetaMap={exerciseMetaMap}
                onDataUpdated={onDataUpdated}
                onNavigateToWorkouts={onNavigateToWorkouts}
                onNavigateToChat={onNavigateToChat}
                onOpenCopilot={(aId) => {
                  onOpenCopilot(
                    aId,
                    athleteReport.athleteName,
                    athleteReport.workoutTitle
                  );
                }}
              />
            </div>
          )}

          {/* ═══ TAB: PANORAMICA & COPILOT ═══ */}
          {activeAnalyticsTab === 'panoramica' && (
          <>
          {/* ─── COMPARAZIONE DATI: 4 METRICHE CHIAVE (PERIODO CORRENTE VS PRECEDENTE) ─── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* METRICA 1: ADERENZA */}
            <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Aderenza Scheda</span>
                <Activity className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black text-white font-mono">{athleteReport.attendance.current}%</span>
                {athleteReport.completedSessions.previous > 0 ? (
                  <span
                    className={`text-xs font-bold ${
                      athleteReport.attendance.deltaPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {athleteReport.attendance.deltaPercent >= 0 ? '+' : ''}
                    {athleteReport.attendance.deltaPercent}% vs prec.
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-slate-500">
                    Baseline
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                <span>Sessioni: {athleteReport.completedSessions.current}</span>
                <span className="text-slate-500">Prec: {athleteReport.completedSessions.previous}</span>
              </div>
            </div>

        {/* METRICA 2: FATICA / RPE MEDIO */}
        <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Fatica & RPE Medio</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-white font-mono">
              {athleteReport.avgRpe.current > 0 ? athleteReport.avgRpe.current : 'N/D'}
            </span>
            {athleteReport.avgRpe.current > 0 && athleteReport.avgRpe.previous > 0 ? (
              <span
                className={`text-xs font-bold ${
                  athleteReport.avgRpe.deltaRaw <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {athleteReport.avgRpe.deltaRaw > 0 ? `+${athleteReport.avgRpe.deltaRaw}` : athleteReport.avgRpe.deltaRaw} RPE
              </span>
            ) : (
              <span className="text-[11px] font-bold text-slate-500">
                {athleteReport.avgRpe.current > 0 ? 'Media Periodo' : 'Nessun RPE'}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
            <span>Dolori: {athleteReport.painReportsCount.current}</span>
            <span className="text-slate-500">Prec: {athleteReport.painReportsCount.previous}</span>
          </div>
        </div>

        {/* METRICA 3: TONNELLAGGIO REALE & RITMO */}
        <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tonnellaggio Reale</span>
            <Dumbbell className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-white font-mono">
              {athleteReport.totalVolumeKg.current > 0
                ? athleteReport.totalVolumeKg.current >= 1000
                  ? `${(athleteReport.totalVolumeKg.current / 1000).toFixed(1)}t`
                  : `${Math.round(athleteReport.totalVolumeKg.current)} kg`
                : '0 kg'}
            </span>
            {athleteReport.totalVolumeKg.previous > 0 ? (
              <span
                className={`text-xs font-bold ${
                  athleteReport.totalVolumeKg.deltaPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {athleteReport.totalVolumeKg.deltaPercent >= 0 ? '+' : ''}
                {athleteReport.totalVolumeKg.deltaPercent}%
              </span>
            ) : (
              <span className="text-[11px] font-bold text-emerald-400">
                {athleteReport.completedSessions.current} sedute
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
            <span>{Math.round(athleteReport.totalVolumeKg.current).toLocaleString('it-IT')} kg esatti</span>
            <span className="text-slate-500">Target: {athleteReport.totalWeeks * (athleteReport.daysPerWeek || 3)} sed.</span>
          </div>
        </div>

        {/* METRICA 4: AVANZAMENTO BLOCCO */}
        <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Avanzamento Blocco</span>
            <Activity className="w-4 h-4 text-purple-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-white font-mono">{athleteReport.blockProgressPercent}%</span>
            <span className="text-xs font-bold text-purple-400">
              Sett. {athleteReport.currentWeek}/{athleteReport.totalWeeks}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden mt-2">
            <div
              className="h-full bg-[var(--color-primary)] transition-all duration-500"
              style={{ width: `${athleteReport.blockProgressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* ─── 4. STRUMENTI DECISIONALI COACH: FORZA (e1RM), RISPETTO SETTIMANE & DOLORI ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* PARTE 1: NUOVO MOTORE FORZA STIMATA (e1RM) & CARICHI MULTI-BLOCCO */}
        <div className="lg:col-span-7">
          <ExerciseStrengthAnalyticsCard
            athleteId={athleteReport.athleteId}
            activeWorkoutId={activeWorkoutId}
            activeWorkoutTitle={athleteReport.workoutTitle}
            keyExerciseNames={keyExerciseNames}
            sessions={sessions}
            logs={logs}
            exerciseMetaMap={exerciseMetaMap}
            libraryExercises={libraryExercises}
          />
        </div>

        {/* PARTE 2: RISPETTO SETTIMANE DI ALLENAMENTO + SEGNALAZIONI DOLORI & FASTIDI */}
        <div className="lg:col-span-5 space-y-6 flex flex-col justify-between">
          {/* A. RISPETTO DELLE SETTIMANE DI ALLENAMENTO */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-950/90 border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">Rispetto Settimane di Allenamento</h4>
                  <p className="text-xs text-slate-400">Presenze e sedute svolte blocco per blocco</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-purple-300 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-full">
                {athleteReport.totalWeeks} Settimane
              </span>
            </div>

            {/* Matrice Settimanale Visuale */}
            <div className="space-y-2.5">
              {weeklyBreakdown.map((w) => (
                <div
                  key={w.weekNum}
                  className={`p-3 rounded-2xl border flex items-center justify-between text-xs transition-all ${
                    w.status === 'completed'
                      ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200'
                      : w.status === 'in_progress'
                      ? 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                      : w.status === 'missed'
                      ? 'bg-rose-950/20 border-rose-500/30 text-rose-200'
                      : 'bg-slate-900/40 border-slate-800/70 text-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-slate-900 flex items-center justify-center font-mono font-bold text-[11px] text-white">
                      W{w.weekNum}
                    </span>
                    <span className="font-bold text-white">Settimana {w.weekNum}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold flex items-center gap-1.5">
                      <span>{w.completedCount}/{w.targetCount} sedute</span>
                    </span>
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                      w.status === 'completed'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : w.status === 'in_progress'
                        ? 'bg-amber-500/20 text-amber-300'
                        : w.status === 'missed'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}>
                      {w.status === 'completed'
                        ? 'Completata'
                        : w.status === 'in_progress'
                        ? 'In corso'
                        : w.status === 'missed'
                        ? 'Incompleta'
                        : 'Da svolgere'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* B. SEGNALAZIONI EVENTUALI DOLORI E FASTIDI */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-950/90 border border-slate-800 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className={`w-4 h-4 ${unresolvedPainCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
                <h4 className="text-sm font-black text-white">Segnalazioni Dolori & Fastidi</h4>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                unresolvedPainCount > 0
                  ? 'bg-rose-500/10 text-rose-300 border-rose-500/30 animate-pulse'
                  : painList.length > 0
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              }`}>
                {unresolvedPainCount > 0
                  ? `${unresolvedPainCount} Da Risolvere`
                  : painList.length > 0
                  ? 'Tutti Risolti ✓'
                  : 'Nessun Dolore'}
              </span>
            </div>

            {painList.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-emerald-950/15 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-medium">L'atleta non ha registrato alcun dolore articolare o fastidio nelle note/questionari.</span>
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {painList.map((item, pIdx) => {
                  const isResolving = item.sessionId === resolvingSessionId;
                  return (
                    <div
                      key={item.sessionId || pIdx}
                      className={`p-3.5 rounded-2xl border text-xs transition-all space-y-2.5 ${
                        item.isResolved
                          ? 'bg-emerald-950/15 border-emerald-500/30 text-emerald-100 opacity-90'
                          : 'bg-rose-950/20 border-rose-500/30 text-rose-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.isResolved ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <span className={`font-bold truncate ${item.isResolved ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {item.sessionTitle || 'Seduta'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-slate-400 font-mono">{item.dateFormatted}</span>
                          {item.isResolved ? (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              Risolto ✓
                            </span>
                          ) : (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              Attivo
                            </span>
                          )}
                        </div>
                      </div>

                      <p className={`text-[11px] leading-snug pl-6 ${item.isResolved ? 'text-emerald-200/80 line-through decoration-emerald-500/60' : 'text-rose-100/90'}`}>
                        "{item.text.replace(/\n?\[RISOLTO DAL COACH[^\]]*\]/gi, '').trim()}"
                      </p>

                      {/* BARRA AZIONI OPERATIVE RAPIDE */}
                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-800/60 pl-6 flex-wrap">
                        {/* 1. Applica correzioni alla seduta */}
                        {item.rawSession && (
                          <button
                            type="button"
                            onClick={() => handleOpenCorrectionForSession(item.rawSession!)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-sm"
                            title="Modifica carichi, serie o correggi le note per questa seduta"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Correggi Seduta</span>
                          </button>
                        )}

                        {/* 2. Modifica la scheda dell'atleta */}
                        <button
                          type="button"
                          onClick={() => onNavigateToWorkouts(athleteReport.athleteId)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
                          title="Apri la scheda per sostituire o rimuovere l'esercizio che crea dolore"
                        >
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                          <span>Modifica Scheda</span>
                        </button>

                        {/* 3. Segna come Risolto / Riapri */}
                        {item.sessionId && (
                          <button
                            type="button"
                            disabled={isResolving}
                            onClick={() => handleToggleResolvePain(item)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                              item.isResolved
                                ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 shadow-sm'
                            }`}
                          >
                            {isResolving ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : item.isResolved ? (
                              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            )}
                            <span>{item.isResolved ? 'Riapri' : 'Segna come Risolto'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── 5. EVENTI RILEVANTI & INTERVENTI COPILOT NEL PERIODO ─── */}
      {athleteReport.recentEvents.length > 0 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-slate-950/90 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm sm:text-base font-black text-white">Eventi Rilevanti & Segnalazioni</h4>
            <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
              {athleteReport.recentEvents.length} Eventi
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {athleteReport.recentEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-start gap-3 text-xs"
              >
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
                  {ev.type === 'pain' ? <ShieldAlert className="w-4 h-4 text-rose-400" /> : <Sparkles className="w-4 h-4" />}
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="font-bold text-white truncate">{ev.title}</h5>
                    <span className="text-[10px] text-slate-500 font-mono shrink-0">{ev.dateFormatted}</span>
                  </div>
                  <p className="text-slate-400 text-[11px] leading-relaxed line-clamp-2">{ev.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── 6. CRONOLOGIA ALLENAMENTI & ADOZIONE CORREZIONI COACH ─── */}
      <AthleteWorkoutHistorySection
        athleteId={athleteReport.athleteId}
        athleteName={athleteReport.athleteName}
        activeWorkoutTitle={athleteReport.workoutTitle}
        sessions={sessions}
        logs={logs}
        exerciseMetaMap={exerciseMetaMap}
        onDataUpdated={onDataUpdated}
        onNavigateToWorkouts={onNavigateToWorkouts}
        onNavigateToChat={onNavigateToChat}
        onOpenCopilot={(aId) => {
          onOpenCopilot(
            aId,
            athleteReport.athleteName,
            athleteReport.workoutTitle
          );
        }}
      />

      {/* ─── 7. DIREZIONE CONSIGLIATA ("COME PROSEGUIRE") & AZIONI OPERATIVE RAPIDE ─── */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-[#0c1018] via-slate-950 to-slate-950 border-2 border-[var(--color-primary)]/40 shadow-2xl space-y-6 relative">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 flex items-center justify-center text-[var(--color-primary)] shadow-md">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
              Direzione Consigliata • Come Proseguire
            </h3>
            <p className="text-xs text-slate-400">
              Raccomandazione strategica basata sull'analisi comparativa dei dati e della risposta dell'atleta
            </p>
          </div>
        </div>

        {/* 2 Colonne: Cosa Funziona vs Cosa Richiede Attenzione */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* COSA STA FUNZIONANDO */}
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" />
              <span>Cosa sta funzionando</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-200">
              {athleteReport.whatIsWorking.map((w, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-400 font-black">•</span>
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* COSA RICHIEDE ATTENZIONE */}
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-2.5">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-xs uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4" />
              <span>Cosa richiede attenzione</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-200">
              {athleteReport.whatNeedsAttention.map((w, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-amber-400 font-black">•</span>
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* BOX STRATEGIA & AZIONI OPERATIVE RAPIDE */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-primary)] block">
              Azione Raccomandata per il Prossimo Periodo:
            </span>
            <h4 className="text-base sm:text-lg font-black text-white">
              {athleteReport.recommendedActionLabel}
            </h4>
            <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
              {athleteReport.recommendedActionDescription}
            </p>
          </div>

          {/* 3 Bottoni Operativi Diretti */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => onNavigateToChat(athleteReport.athleteId)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition-all shadow-md cursor-pointer active:scale-95"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Invia in Chat</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenCopilot(
                  athleteReport.athleteId,
                  athleteReport.athleteName,
                  athleteReport.workoutTitle
                )
              }
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-slate-950 font-black text-xs transition-all shadow-md cursor-pointer active:scale-95"
            >
              <Zap className="w-4 h-4 fill-slate-950" />
              <span>Apri Copilot</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToWorkouts(athleteReport.athleteId)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs transition-all cursor-pointer active:scale-95"
            >
              <FileText className="w-4 h-4" />
              <span>Modifica Scheda</span>
            </button>
          </div>
        </div>
      </div>
      </>
      )}
      </>
      )}
      {/* MODALE DIRETTO PER LA CORREZIONE DELLA SEDUTA APERTO DALLE SEGNALAZIONI DOLORI */}
      {isEditModalOpen && editingSession && (
        <CoachWorkoutSessionEditModal
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingSession(null);
          }}
          session={editingSession}
          athleteName={athleteReport.athleteName}
          onSessionSaved={handleSessionSaved}
        />
      )}
    </div>
  );
};
