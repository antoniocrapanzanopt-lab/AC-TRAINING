import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  Check,
  Clock,
  ShieldAlert,
  Sparkles,
  WifiOff,
  Info,
  Plus,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Eye,
  Zap,
} from 'lucide-react';


import { WorkoutTemplate, WorkoutExercise, ExerciseLog } from '../../types/workout';
import { getCircuitConfig, CircuitDayConfig } from '../../utils/circuitConfig';
import { computeDayExerciseGroups } from '../../components/workouts/WorkoutBuilderModal';
import { extractGroupTagFromNotes, hydrateGroupTagsForExercises } from '../../utils/noteCleaner';
import { Layers, Repeat } from 'lucide-react';
import { useWorkouts } from '../../context/WorkoutsContext';
import { useExercises } from '../../context/ExercisesContext';
import { useToast } from '../../context/ToastContext';
import { useMetrics } from '../../context/MetricsContext';
import { useAuth } from '../../context/AuthContext';
import { useAthletes } from '../../context/AthletesContext';
import { ExerciseCard } from '../../components/workouts/ExerciseCard';
import { ExerciseExecutionModal } from '../../components/workouts/ExerciseExecutionModal';
import { InteractiveRestTimer } from '../../components/workouts/InteractiveRestTimer';
import { WorkoutCelebrationModal } from '../../components/workouts/WorkoutCelebrationModal';
import { SkipWorkoutModal } from '../../components/workouts/SkipWorkoutModal';
import {
  fetchAthletePreviousExerciseHistory,
  PreviousExerciseHistory,
  normalizeName,
  selectContextualPreviousHistory,
} from '../../utils/workoutHistoryResolver';
import {
  parseWeightToNumber,
  parseRepsToNumber
} from '../../utils/weightParser';
import {
  initOrResumeAudioContext,
  playCountdownBeep,
  playRestCompleteTone,
  isRestAudioEnabled,
} from '../../utils/soundEffects';
import {
  saveActiveWorkoutDraft,
  getActiveWorkoutDraft,
  clearActiveWorkoutDraft,
  queueCompletedWorkoutForSync,
  syncPendingWorkoutsWithServer,
  ActiveWorkoutDraft,
  PendingCompletedWorkout,
} from '../../lib/offline/offlineWorkoutStorage';
import { useScreenWakeLock } from '../../hooks/useScreenWakeLock';

interface WorkoutPlayerProps {
  workout: WorkoutTemplate;
  exercises: WorkoutExercise[];
  targetAthleteId?: string;
  targetWeekNumber?: number;
  targetDayName?: string;
  isReadOnlyPreview?: boolean;
  simulationBanner?: string;
  onSimulationComplete?: () => void;
  onClose: () => void;
}

export const WorkoutPlayer: React.FC<WorkoutPlayerProps> = ({
  workout,
  exercises,
  targetAthleteId,
  targetWeekNumber,
  targetDayName,
  isReadOnlyPreview = false,
  simulationBanner,
  onSimulationComplete,
  onClose,
}) => {
  // Mantiene lo schermo dello smartphone sempre acceso durante l'esecuzione dell'allenamento
  useScreenWakeLock(true);

  const { startWorkoutSession, endWorkoutSession, saveExerciseLogs } = useWorkouts();
  const { exercises: catalogExercises } = useExercises();
  const { showSuccess, showError, showWarning } = useToast();
  const { checkAndUpdateAutoPR } = useMetrics();
  const { user } = useAuth();
  const { athletes } = useAthletes();

  // Stato mini-guida flottante attiva SOLO in modalità simulazione (tour interattivo)
  const [simTipIdx, setSimTipIdx] = useState(0);
  const [simTipMin, setSimTipMin] = useState(true);

  // Atleta Corrente
  const currentAthlete = user
    ? athletes.find((a) => (a.email && a.email.toLowerCase() === user.email.toLowerCase()) || (user.id && a.auth_user_id === user.id))
    : null;

  // Precedenza assoluta all'ID della tabella 'athletes'
  // MAI usare auth_user_id prima di athletes.id, altrimenti le foreign key di workout_sessions falliscono
  const athleteId = targetAthleteId || user?.athleteId || currentAthlete?.id || (user?.role === 'athlete' ? user?.id : null) || 'ath-local';

  const totalWeeks = workout?.total_weeks || 1;
  const currentWeekNumber = useMemo(() => {
    const candidate = targetWeekNumber || exercises?.[0]?.week_number || 1;
    const maxW = totalWeeks > 0 ? totalWeeks : 1;
    return Math.min(maxW, Math.max(1, candidate));
  }, [targetWeekNumber, exercises, totalWeeks]);

  // Sanitizzazione di sicurezza: una sessione di allenamento appartiene a 1 solo Giorno e 1 sola Settimana
  const activeExercises = useMemo(() => {
    if (!exercises || exercises.length === 0) return [];

    const explicitTargetDay = (targetDayName || exercises[0]?.day_name || '').trim().toLowerCase();

    const singleDayExercises = exercises.filter((ex) => {
      const exDay = (ex.day_name || '').trim().toLowerCase();
      return explicitTargetDay ? exDay === explicitTargetDay : true;
    });

    const list = singleDayExercises.length > 0 ? singleDayExercises : exercises;
    return hydrateGroupTagsForExercises(
      list.map((ex) => {
        const { groupTag } = extractGroupTagFromNotes(ex.notes);
        return {
          ...ex,
          group_tag: ex.group_tag || groupTag,
          week_number: currentWeekNumber,
        };
      })
    );
  }, [exercises, currentWeekNumber, targetDayName]);

  const dayGroupInfos = useMemo(() => {
    return computeDayExerciseGroups(activeExercises);
  }, [activeExercises]);

  const currentDayName = useMemo(() => {
    return targetDayName || activeExercises?.[0]?.day_name || exercises?.[0]?.day_name || 'Giorno 1';
  }, [targetDayName, activeExercises, exercises]);

  // Stato Connessione Realtime
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [lastSavedText, setLastSavedText] = useState<string>('Salvato');

  // ── MODALITÀ HIIT / CIRCUITO (Realtime listener + DB notes support) ──
  const [circuitPing, setCircuitPing] = useState(0);

  useEffect(() => {
    const handleUpdate = () => setCircuitPing(p => p + 1);
    window.addEventListener('circuit-config-changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('circuit-config-changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const circuitConfig = useMemo<CircuitDayConfig>(() => {
    return getCircuitConfig(workout?.id, currentDayName, activeExercises);
  }, [workout?.id, currentDayName, activeExercises, circuitPing]);

  const isCircuitMode = circuitConfig.isCircuit;
  const [currentRound, setCurrentRound] = useState(1);
  const [extraRounds, setExtraRounds] = useState(0);
  const effectiveTotalRounds = circuitConfig.totalRounds + extraRounds;
  const [isRoundRestActive, setIsRoundRestActive] = useState(false);
  const roundRestEndRef = useRef<number | null>(null);
  const lastRoundRestBeepSecRef = useRef<number | null>(null);
  const lastRestBeepSecRef = useRef<number | null>(null);
  const [roundRestRemaining, setRoundRestRemaining] = useState<number | null>(null);

  const [activeExerciseModalIndex, setActiveExerciseModalIndex] = useState<number | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isWorkoutStarted, setIsWorkoutStarted] = useState(false);
  const [isSkipModalOpen, setIsSkipModalOpen] = useState(false);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [restTimer, setRestTimer] = useState<number | null>(null);
  const [totalRestSeconds, setTotalRestSeconds] = useState<number>(90);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // LOGS: Dati immessi per ogni set
  const [logs, setLogs] = useState<Record<string, { reps: string; weight: string; rpe: string }[]>>({});
  // SERIE COMPLETATE: Tracciamento booleano per ogni esercizio/set
  const [completedSets, setCompletedSets] = useState<Record<string, boolean[]>>({});
  // NOTE FEEDBACK: Note dell'atleta per singolo esercizio
  const [exerciseNotes, setExerciseNotes] = useState<Record<string, string>>({});

  // Individua l'indice dell'esercizio attivo corrente (il primo non ancora completato nel giro/sessione)
  const currentActiveExerciseIndex = useMemo(() => {
    const firstUnfinished = activeExercises.findIndex((ex) => {
      const isDone = isCircuitMode
        ? Boolean(completedSets[ex.id]?.[0])
        : Boolean(completedSets[ex.id]?.length === ex.sets && completedSets[ex.id].every(Boolean));
      return !isDone;
    });
    return firstUnfinished !== -1 ? firstUnfinished : 0;
  }, [activeExercises, completedSets, isCircuitMode]);

  // STORICO SESSIONI PRECEDENTI (GHOST LOG)
  const [previousHistoryMap, setPreviousHistoryMap] = useState<Record<string, PreviousExerciseHistory>>({});

  // Risolutore unificato per lo storico esercizi (priorità a exercise_catalog_id, poi ID istanza, poi nome normalizzato)
  const resolvePreviousHistory = useCallback((ex?: WorkoutExercise): PreviousExerciseHistory | undefined => {
    if (!ex) return undefined;
    const catId = ex.exercise_catalog_id;
    const exId = ex.id;
    const exName = ex.name;
    let base: PreviousExerciseHistory | undefined;
    if (catId && previousHistoryMap[`cat_${catId}`]) base = previousHistoryMap[`cat_${catId}`];
    if (!base && catId && previousHistoryMap[catId]) base = previousHistoryMap[catId];
    if (!base && exId && previousHistoryMap[exId]) base = previousHistoryMap[exId];
    if (!base) {
      const norm = normalizeName(exName || '');
      if (norm && previousHistoryMap[norm]) base = previousHistoryMap[norm];
    }
    if (!base) {
      const lower = (exName || '').toLowerCase().trim();
      if (lower && previousHistoryMap[lower]) base = previousHistoryMap[lower];
    }
    if (!base && exName && previousHistoryMap[exName]) {
      base = previousHistoryMap[exName];
    }
    return selectContextualPreviousHistory(base, {
      dayName: ex.day_name || currentDayName,
      sets: ex.sets,
      repsTarget: ex.reps_target,
      notes: ex.notes,
    });
  }, [previousHistoryMap, currentDayName]);

  // Rileva se l'atleta ha inserito almeno un dato o spuntato una serie
  const hasAnyProgress = useMemo(() => {
    const hasAnySet = Object.values(completedSets).some((sets) => sets && sets.some(Boolean));
    if (hasAnySet) return true;
    return Object.values(logs).some((arr) =>
      arr && arr.some((l) => Boolean((l.weight && l.weight.trim()) || (l.reps && l.reps.trim()) || (l.rpe && l.rpe.trim())))
    );
  }, [completedSets, logs]);

  // CELEBRATION SCREEN STATE
  const [celebrationData, setCelebrationData] = useState<{
    workoutTitle: string;
    durationMinutes: number;
    totalVolumeKg: number;
    completedSetsCount: number;
    totalSetsCount: number;
    newPRs: string[];
    earnedXP: number;
  } | null>(null);

  // Questionario Post-Allenamento State
  const [showQuestionnaireModal, setShowQuestionnaireModal] = useState(false);
  const [difficulty, setDifficulty] = useState<number>(3);
  const [jointPain, setJointPain] = useState<number>(1);
  const [pump, setPump] = useState<number>(3);
  const [painReports, setPainReports] = useState<Array<{ id: string; exercise: string; bodyPart: string }>>([
    { id: 'pain-1', exercise: '', bodyPart: '' },
  ]);

  const handleAddPainReport = () => {
    setPainReports((prev) => [
      ...prev,
      { id: `pain-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, exercise: '', bodyPart: '' },
    ]);
  };

  const handleRemovePainReport = (id: string) => {
    setPainReports((prev) => (prev.length > 1 ? prev.filter((p) => p.id !== id) : prev));
  };

  const handleUpdatePainReport = (id: string, field: 'exercise' | 'bodyPart', value: string) => {
    setPainReports((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  const startTimestampRef = useRef<number>(Date.now());
  const restEndTimestampRef = useRef<number | null>(null);
  const hasInitializedRef = useRef<boolean>(false);
  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  // Snapshot per autosave continuo senza causare re-render a catena
  const draftStateRef = useRef({
    logs,
    completedSets,
    exerciseNotes,
    elapsedTime,
    sessionId,
    difficulty,
    jointPain,
    pump,
    painReports,
  });

  useEffect(() => {
    draftStateRef.current = {
      logs,
      completedSets,
      exerciseNotes,
      elapsedTime,
      sessionId,
      difficulty,
      jointPain,
      pump,
      painReports,
    };
  }, [logs, completedSets, exerciseNotes, elapsedTime, sessionId, difficulty, jointPain, pump, painReports]);

  // ── 1. GESTIONE STATO ONLINE/OFFLINE & AUTO-SYNC ──
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      const res = await syncPendingWorkoutsWithServer();
      if (res.syncedCount > 0) {
        showSuccess('Sincronizzazione completata', `${res.syncedCount} allenamento/i offline sincronizzato/i col server.`);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showSuccess]);

  // ── 2. INIZIALIZZAZIONE & RECUPERO BOZZA LOCALE ANTI-PERDITA DATI ──
  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    // Controlla se esiste una bozza locale per questo atleta e workout (saltato in anteprima Coach)
    const savedDraft = isReadOnlyPreview ? null : getActiveWorkoutDraft(athleteId);
    const hasAnyCompletedSet = savedDraft?.completedSets && Object.values(savedDraft.completedSets).some((arr) => arr.some(Boolean));

    if (savedDraft && (savedDraft.workout?.id === workout.id || savedDraft.workout?.title === workout.title) && (hasAnyCompletedSet || (savedDraft.elapsedSeconds && savedDraft.elapsedSeconds > 0))) {
      // Ripristina lo stato precedente solo se era un allenamento effettivamente iniziato
      setLogs(savedDraft.logs || {});
      setCompletedSets(savedDraft.completedSets || {});
      setExerciseNotes(savedDraft.exerciseNotes || {});
      setSessionId(savedDraft.sessionId || null);

      if (savedDraft.startTimestamp) {
        startTimestampRef.current = savedDraft.startTimestamp;
        const diffSec = Math.floor((Date.now() - savedDraft.startTimestamp) / 1000);
        const currentElapsed = Math.max(savedDraft.elapsedSeconds || 0, diffSec);
        setElapsedTime(currentElapsed);
        if (currentElapsed > 0 || hasAnyCompletedSet) {
          setIsWorkoutStarted(true);
          setIsTimerRunning(true);
        }
      }

      setLastSavedText(`Ripristinato alle ${new Date(savedDraft.lastSavedTimestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`);
    } else {
      // Inizializza in MODALITÀ CONSULTAZIONE / ANTEPRIMA (Timer fermo, nessuna sessione avviata)
      const initialLogs: Record<string, { reps: string; weight: string; rpe: string }[]> = {};
      activeExercises.forEach((ex) => {
        initialLogs[ex.id] = Array.from({ length: ex.sets || 1 }, () => ({ reps: '', weight: '', rpe: '' }));
      });
      setLogs(initialLogs);
      setIsWorkoutStarted(false);
      setIsTimerRunning(false);
      setElapsedTime(0);

      // Carica storico prestazioni precedenti (Ghost Log)
      if (athleteId && athleteId !== 'ath-local') {
        fetchAthletePreviousExerciseHistory(athleteId).then((history) => {
          setPreviousHistoryMap(history);
        });
      }
    }
  }, [athleteId, workout, activeExercises]);

  // Carica SEMPRE lo storico delle prestazioni precedenti dell'atleta (Ghost Log)
  useEffect(() => {
    if (athleteId && athleteId !== 'ath-local') {
      fetchAthletePreviousExerciseHistory(athleteId).then((history) => {
        setPreviousHistoryMap(history);
      });
    }
  }, [athleteId]);

  // ── 3. AUTOSAVE LOCALE DEBOUNCED ANTI-FREEZE ──
  const flushAutosave = useCallback(() => {
    if (isReadOnlyPreview) return;
    if (!athleteId) return;
    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
      autosaveTimeoutRef.current = null;
    }
    const current = draftStateRef.current;
    const hasAnyCompletedSet = Object.values(current.completedSets || {}).some((arr) => arr.some(Boolean));

    // Se l'allenamento non è stato avviato e non ci sono serie fatte, cancella la bozza
    if (!isWorkoutStarted && !hasAnyCompletedSet && current.elapsedTime === 0) {
      clearActiveWorkoutDraft(athleteId);
      window.dispatchEvent(new Event('athlete_draft_updated'));
      return;
    }

    const draft: ActiveWorkoutDraft = {
      draftId: `draft-${athleteId}-${workout.id}`,
      sessionId: current.sessionId,
      athleteId,
      workout,
      exercises: activeExercises,
      targetAthleteId,
      startTimestamp: startTimestampRef.current,
      lastSavedTimestamp: Date.now(),
      elapsedSeconds: current.elapsedTime,
      activeExerciseIdx: 0,
      logs: current.logs,
      completedSets: current.completedSets,
      exerciseNotes: current.exerciseNotes,
      difficulty: current.difficulty,
      jointPain: current.jointPain,
      pump: current.pump,
      jointPainNotes: current.painReports ? current.painReports.map(p => `${p.exercise}: ${p.bodyPart}`).join(', ') : '',
      syncStatus: navigator.onLine ? 'local_saved' : 'pending_sync',
    };

    saveActiveWorkoutDraft(draft);
    window.dispatchEvent(new Event('athlete_draft_updated'));
    const timeStr = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    setLastSavedText(`Salvato alle ${timeStr}`);
  }, [athleteId, workout, activeExercises, targetAthleteId, isWorkoutStarted]);

  const scheduleAutosave = useCallback((immediate = false) => {
    if (immediate) {
      flushAutosave();
    } else {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
      autosaveTimeoutRef.current = setTimeout(() => {
        flushAutosave();
      }, 600);
    }
  }, [flushAutosave]);

  useEffect(() => {
    return () => {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
    };
  }, []);

  // Cronometro Allenamento Globale
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setElapsedTime(Math.floor((Date.now() - startTimestampRef.current) / 1000));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning]);

  // Cronometro Recupero Tra Serie (con countdown acustico 3-2-1 prima della ripartenza)
  useEffect(() => {
    const checkTimer = () => {
      if (!restEndTimestampRef.current) {
        lastRestBeepSecRef.current = null;
        setRestTimer((prev) => (prev !== null ? null : prev));
        return;
      }
      const remaining = Math.max(0, Math.ceil((restEndTimestampRef.current - Date.now()) / 1000));
      if (remaining > 0) {
        if (remaining <= 3 && lastRestBeepSecRef.current !== remaining) {
          lastRestBeepSecRef.current = remaining;
          if (isRestAudioEnabled()) {
            playCountdownBeep(remaining === 1 ? 880 : 660, 0.09);
          }
          if (navigator.vibrate) {
            navigator.vibrate(35);
          }
        } else if (remaining > 3) {
          lastRestBeepSecRef.current = null;
        }
        setRestTimer(remaining);
      } else {
        restEndTimestampRef.current = null;
        lastRestBeepSecRef.current = null;
        setRestTimer(null);
        if (isRestAudioEnabled()) {
          playRestCompleteTone();
        }
        if (navigator.vibrate) {
          navigator.vibrate([120, 60, 200]);
        }
      }
    };

    const interval = setInterval(checkTimer, 150);

    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        checkTimer();
        setElapsedTime(Math.floor((Date.now() - startTimestampRef.current) / 1000));
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, []);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartOrResumeTimer = useCallback(() => {
    setIsWorkoutStarted(true);
    startTimestampRef.current = Date.now() - elapsedTime * 1000;
    setIsTimerRunning(true);

    if (!isReadOnlyPreview && !sessionId && navigator.onLine) {
      const weekNum = currentWeekNumber;
      const dayName = currentDayName;
      startWorkoutSession(workout.id, targetAthleteId || athleteId, weekNum, dayName).then((res) => {
        if (res.session) {
          setSessionId(res.session.id);
        } else if (res.error) {
          showError('Errore', 'Impossibile avviare la sessione sul server.');
        }
      });
    }

    if (isCircuitMode) {
      initOrResumeAudioContext();
      setActiveExerciseModalIndex(currentActiveExerciseIndex);
    }

    scheduleAutosave(true);
    showSuccess(
      isCircuitMode ? 'Circuito HIIT Avviato' : 'Allenamento Avviato',
      isCircuitMode ? 'Timer del circuito attivo! Dai il massimo 🔥' : 'Cronometro partito! Buon allenamento 💪'
    );
  }, [elapsedTime, sessionId, workout.id, targetAthleteId, athleteId, startWorkoutSession, scheduleAutosave, showSuccess, showError, isCircuitMode, currentActiveExerciseIndex]);

  const handlePauseTimer = useCallback(() => {
    setIsTimerRunning(false);
    scheduleAutosave(true);
  }, [scheduleAutosave]);

  const handleResetTimer = useCallback(() => {
    setIsTimerRunning(false);
    setIsWorkoutStarted(false);
    setElapsedTime(0);
    startTimestampRef.current = Date.now();

    // Re-inizializza i log vuoti
    const resetLogs: Record<string, { reps: string; weight: string; rpe: string }[]> = {};
    activeExercises.forEach((ex) => {
      resetLogs[ex.id] = Array.from({ length: ex.sets || 1 }, () => ({ reps: '', weight: '', rpe: '' }));
    });
    setLogs(resetLogs);
    setCompletedSets({});
    setExerciseNotes({});

    // Cancella esplicitamente la bozza locale in modo che la dashboard non mostri più "Riprendi allenamento"
    clearActiveWorkoutDraft(athleteId);
    window.dispatchEvent(new Event('athlete_draft_updated'));

    showSuccess('Sessione Resettata', 'Il cronometro e i dati sono stati azzerati.');
  }, [athleteId, activeExercises, showSuccess]);

  const handleLogChange = useCallback((exerciseId: string, setIndex: number, field: 'reps' | 'weight' | 'rpe', value: string) => {
    setLogs((prev) => {
      const updatedSets = [...(prev[exerciseId] || [])];
      updatedSets[setIndex] = { ...updatedSets[setIndex], [field]: value };
      return { ...prev, [exerciseId]: updatedSets };
    });
    scheduleAutosave(false);
  }, [scheduleAutosave]);

  const handleAddSet = useCallback((exerciseId: string) => {
    setLogs((prev) => {
      const current = prev[exerciseId] || [];
      return { ...prev, [exerciseId]: [...current, { reps: '', weight: '', rpe: '' }] };
    });
    setCompletedSets((prev) => {
      const current = prev[exerciseId] || [];
      return { ...prev, [exerciseId]: [...current, false] };
    });
    scheduleAutosave(false);
  }, [scheduleAutosave]);

  const handleRemoveSet = useCallback((exerciseId: string, setIndex: number) => {
    setLogs((prev) => {
      const current = prev[exerciseId] || [];
      if (setIndex < 0 || setIndex >= current.length) return prev;
      const updated = current.filter((_, idx) => idx !== setIndex);
      return { ...prev, [exerciseId]: updated };
    });
    setCompletedSets((prev) => {
      const current = prev[exerciseId] || [];
      if (setIndex < 0 || setIndex >= current.length) return prev;
      const updated = current.filter((_, idx) => idx !== setIndex);
      return { ...prev, [exerciseId]: updated };
    });
    scheduleAutosave(false);
  }, [scheduleAutosave]);

  const handleToggleSetComplete = useCallback((exerciseId: string, setIdx: number, restSeconds: number) => {
    setCompletedSets((prev) => {
      const currentList = prev[exerciseId] ? [...prev[exerciseId]] : [];
      const isNowCompleted = !currentList[setIdx];
      currentList[setIdx] = isNowCompleted;

      if (isNowCompleted) {
        initOrResumeAudioContext();
        if (!isWorkoutStarted) {
          setIsWorkoutStarted(true);
          setIsTimerRunning(true);
          startTimestampRef.current = Date.now() - elapsedTime * 1000;
          if (!isReadOnlyPreview && !sessionId && navigator.onLine) {
            const weekNum = currentWeekNumber;
            const dayName = currentDayName;
            startWorkoutSession(workout.id, targetAthleteId || athleteId, weekNum, dayName).then((res) => {
              if (res.session) {
                setSessionId(res.session.id);
              }
            });
          }
        }
        if (!isCircuitMode) {
          initOrResumeAudioContext();
          const safeRest = restSeconds > 0 ? restSeconds : 90;
          lastRestBeepSecRef.current = null;
          restEndTimestampRef.current = Date.now() + safeRest * 1000;
          setTotalRestSeconds(safeRest);
          setRestTimer(safeRest);
          if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        }
      }

      return { ...prev, [exerciseId]: currentList };
    });
    scheduleAutosave(true); // Salvataggio immediato al completamento della serie
  }, [scheduleAutosave, isWorkoutStarted, elapsedTime, sessionId, activeExercises, startWorkoutSession, workout.id, targetAthleteId, athleteId, currentWeekNumber, isCircuitMode]);

  const handleSkipRest = useCallback(() => {
    setRestTimer(null);
    restEndTimestampRef.current = null;
    lastRestBeepSecRef.current = null;
  }, []);

  const handleAddRestTime = useCallback((seconds: number) => {
    if (restEndTimestampRef.current) {
      const newEnd = restEndTimestampRef.current + seconds * 1000;
      restEndTimestampRef.current = newEnd;
      const remaining = Math.max(0, Math.ceil((newEnd - Date.now()) / 1000));
      setRestTimer(remaining);
      setTotalRestSeconds((prev) => Math.max(prev + seconds, remaining));
    }
  }, []);

  const handleNoteChange = useCallback((exerciseId: string, val: string) => {
    setExerciseNotes((prev) => ({ ...prev, [exerciseId]: val }));
    scheduleAutosave(false);
  }, [scheduleAutosave]);

  // ── CIRCUITO: Timer recupero tra giri (con countdown acustico 3-2-1) ──
  useEffect(() => {
    if (!isCircuitMode) return;
    const interval = setInterval(() => {
      if (!roundRestEndRef.current) {
        lastRoundRestBeepSecRef.current = null;
        setRoundRestRemaining(null);
        return;
      }
      const rem = Math.max(0, Math.ceil((roundRestEndRef.current - Date.now()) / 1000));
      if (rem > 0) {
        if (rem <= 3 && lastRoundRestBeepSecRef.current !== rem) {
          lastRoundRestBeepSecRef.current = rem;
          if (isRestAudioEnabled()) {
            playCountdownBeep(rem === 1 ? 880 : 660, 0.09);
          }
          if (navigator.vibrate) {
            navigator.vibrate(40);
          }
        } else if (rem > 3) {
          lastRoundRestBeepSecRef.current = null;
        }
        setRoundRestRemaining(rem);
      } else {
        roundRestEndRef.current = null;
        lastRoundRestBeepSecRef.current = null;
        setRoundRestRemaining(null);
        setIsRoundRestActive(false);
        if (isRestAudioEnabled()) playRestCompleteTone();
        if (navigator.vibrate) navigator.vibrate([120, 60, 200, 60, 200]);
        // Avanza automaticamente al prossimo giro azzerando eventuali recuperi residui del giro precedente
        setRestTimer(null);
        setCompletedSets({});
        setCurrentRound(prev => prev + 1);
        setActiveExerciseModalIndex(0);
      }
    }, 150);
    return () => clearInterval(interval);
  }, [isCircuitMode]);

  // Avanza al giro successivo (resetta i completedSets e incrementa currentRound)
  const handleStartNextRound = useCallback(() => {
    initOrResumeAudioContext();
    setRestTimer(null);
    setCompletedSets({});
    setCurrentRound(prev => prev + 1);
    setIsRoundRestActive(false);
    roundRestEndRef.current = null;
    lastRoundRestBeepSecRef.current = null;
    setRoundRestRemaining(null);
    // Riapri il primo esercizio automaticamente
    setActiveExerciseModalIndex(0);
  }, []);

  // Aggiunge tempo al recupero tra giri del circuito (+15s)
  const handleAddRoundRestTime = useCallback((seconds: number) => {
    if (!roundRestEndRef.current) return;
    initOrResumeAudioContext();
    const newEnd = roundRestEndRef.current + seconds * 1000;
    roundRestEndRef.current = newEnd;
    const rem = Math.max(1, Math.ceil((newEnd - Date.now()) / 1000));
    if (rem > 3) {
      lastRoundRestBeepSecRef.current = null;
    }
    setRoundRestRemaining(rem);
  }, []);

  // Aggiunge una serie/giro extra a fine circuito (ripetibile a ogni completamento)
  const handleAddExtraRound = useCallback(() => {
    initOrResumeAudioContext();
    setExtraRounds(prev => prev + 1);
    if (circuitConfig.restBetweenRoundsSec > 0) {
      lastRoundRestBeepSecRef.current = null;
      setIsRoundRestActive(true);
      roundRestEndRef.current = Date.now() + circuitConfig.restBetweenRoundsSec * 1000;
      setRoundRestRemaining(circuitConfig.restBetweenRoundsSec);
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    } else {
      setCompletedSets({});
      setCurrentRound(prev => prev + 1);
      setIsRoundRestActive(false);
      roundRestEndRef.current = null;
      lastRoundRestBeepSecRef.current = null;
      setRoundRestRemaining(null);
      setActiveExerciseModalIndex(0);
    }
  }, [circuitConfig.restBetweenRoundsSec]);

  // Resetta il circuito da capo (Giro 1, cancella serie completate e azzera giri extra)
  const handleResetCircuit = useCallback(() => {
    setCurrentRound(1);
    setExtraRounds(0);
    setIsRoundRestActive(false);
    roundRestEndRef.current = null;
    lastRoundRestBeepSecRef.current = null;
    setRoundRestRemaining(null);
    setCompletedSets({});
    setActiveExerciseModalIndex(null);
  }, []);

  // Rilevazione completamento giro: tutti gli esercizi del giro completati
  const isCurrentRoundCompleted = useMemo(() => {
    if (!isCircuitMode) return false;
    return activeExercises.every(ex => {
      // In circuit mode ogni esercizio ha 1 "serie" per giro (la serie 0 = il giro corrente)
      return Boolean(completedSets[ex.id]?.[0]);
    });
  }, [isCircuitMode, activeExercises, completedSets]);

  // Quando il giro si completa, avvia automaticamente il recupero tra giri
  useEffect(() => {
    if (!isCircuitMode || !isCurrentRoundCompleted || isRoundRestActive) return;
    if (currentRound < effectiveTotalRounds) {
      lastRoundRestBeepSecRef.current = null;
      setIsRoundRestActive(true);
      roundRestEndRef.current = Date.now() + circuitConfig.restBetweenRoundsSec * 1000;
      setRoundRestRemaining(circuitConfig.restBetweenRoundsSec);
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    }
  }, [isCircuitMode, isCurrentRoundCompleted, isRoundRestActive, currentRound, effectiveTotalRounds, circuitConfig.restBetweenRoundsSec]);

  const handleOpenFinishFlow = () => {
    setShowQuestionnaireModal(true);
  };

  // ── 4. SALVATAGGIO RESILIENTE CON FALLBACK OFFLINE E TRANSAZIONALITÀ ──
  const executeWorkoutSave = async () => {
    if (isReadOnlyPreview) {
      setShowQuestionnaireModal(false);
      setIsTimerRunning(false);
      if (onSimulationComplete) {
        showSuccess(
          'Simulazione completata!',
          'Ottimo lavoro: nessun dato è stato salvato sul tuo profilo reale.'
        );
        onSimulationComplete();
      } else {
        showWarning(
          'Modalità Anteprima (Sola Lettura)',
          'Test completato: nessuna sessione o log è stato salvato sul profilo del cliente.'
        );
        onClose();
      }
      return;
    }
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsTimerRunning(false);
    setIsSaving(true);
    setShowQuestionnaireModal(false);

    try {
      // 1. Assicura che esista una sessione valida su Supabase
      let effectiveSessionId = sessionId;
      if (!effectiveSessionId && navigator.onLine) {
        try {
          const weekNum = currentWeekNumber;
          const dayName = currentDayName;
          const startRes = await startWorkoutSession(workout.id, targetAthleteId || athleteId, weekNum, dayName);
          if (startRes.session?.id) {
            effectiveSessionId = startRes.session.id;
            setSessionId(effectiveSessionId);
          } else {
            console.warn('[WARN] startWorkoutSession non ha restituito id, autogenerazione per auto-healing:', startRes.error);
            effectiveSessionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}`;
            setSessionId(effectiveSessionId);
          }
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Errore sconosciuto';
          console.warn('[WARN] Errore avvio sessione, procedo con id autogenerato:', msg);
          effectiveSessionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}`;
          setSessionId(effectiveSessionId);
        }
      } else if (!effectiveSessionId) {
        effectiveSessionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}`;
        setSessionId(effectiveSessionId);
      }

      const logsToSave: Partial<ExerciseLog>[] = [];
      const prResults: string[] = [];
      const bestLoadsMap = new Map<string, { exerciseId: string; exerciseName: string; weightKg: number; reps: number }>();

      for (const ex of activeExercises) {
        const exLogs = logs[ex.id] || [];
        const userFeedback = exerciseNotes[ex.id]?.trim();
        const completedMap = completedSets[ex.id] || [];
        const totalSetsToProcess = Math.max(ex.sets || 1, exLogs.length, completedMap.length);

        for (let idx = 0; idx < totalSetsToProcess; idx++) {
          const setLog = exLogs[idx] || { reps: '', weight: '', rpe: '' };
          const isCompleted = !!completedMap[idx];

          const repsNum = parseRepsToNumber(setLog.reps, 0);
          const parsedWeight = parseWeightToNumber(setLog.weight);
          const weightNum = parsedWeight.weightKg;
          const hasExplicitWeight = setLog.weight !== undefined && setLog.weight !== null && String(setLog.weight).trim() !== '';

          // Un set è valido se completato, o se l'atleta ha inserito reps, carico (anche 0kg per corpo libero), o RPE
          const hasRealData = repsNum > 0 || hasExplicitWeight || Boolean(setLog.rpe && setLog.rpe.trim());
          const shouldSave = hasRealData || isCompleted;

          if (shouldSave) {
            const noteParts: string[] = [];
            const rawRpe = setLog.rpe ? parseFloat(String(setLog.rpe).replace(',', '.')) : NaN;
            const validRpe = !isNaN(rawRpe) && rawRpe >= 1 && rawRpe <= 10 ? Math.round(rawRpe * 10) / 10 : null;
            const derivedRir = validRpe !== null && validRpe >= 5 ? Math.round(Math.max(0, 10 - validRpe) * 10) / 10 : null;
            const effectiveReps = repsNum > 0 ? repsNum : (isCompleted ? parseRepsToNumber(ex.reps_target, 10) : 0);
            const effectiveWeight = hasExplicitWeight ? weightNum : (isCompleted ? 0 : undefined);
            const computedE1RM =
              effectiveWeight !== undefined && effectiveWeight > 0 && effectiveReps >= 1 && effectiveReps <= 15
                ? (effectiveReps === 1
                    ? Math.round(effectiveWeight * 100) / 100
                    : Math.round(effectiveWeight * (36 / (37 - effectiveReps)) * 100) / 100)
                : null;

            if (setLog.rpe) noteParts.push(`RPE: ${setLog.rpe}`);
            if (parsedWeight.note) noteParts.push(parsedWeight.note);
            if (userFeedback && idx === 0) noteParts.push(`Feedback: ${userFeedback}`);

            logsToSave.push({
              session_id: effectiveSessionId || 'offline-pending',
              exercise_id: ex.id,
              set_number: idx + 1,
              reps_completed: effectiveReps,
              weight_kg: effectiveWeight,
              rpe: validRpe,
              rir: derivedRir,
              is_warmup: Boolean(ex.is_warmup),
              estimated_1rm: computedE1RM,
              notes: noteParts.length > 0 ? noteParts.join(' | ') : undefined,
            });

            // Raggruppa i migliori carichi per il check PR veloce (risolve il vero catalog ID da public.exercises)
            if (weightNum > 0 && repsNum > 0 && !ex.is_warmup) {
              const prevBest = bestLoadsMap.get(ex.id);
              if (!prevBest || weightNum > prevBest.weightKg || (weightNum === prevBest.weightKg && repsNum > prevBest.reps)) {
                const catalogMatch = ex.exercise_catalog_id
                  ? ex.exercise_catalog_id
                  : catalogExercises.find((ce) => ce.name.trim().toLowerCase() === ex.name.trim().toLowerCase())?.id || null;
                bestLoadsMap.set(ex.id, {
                  exerciseId: catalogMatch || '',
                  exerciseName: ex.name,
                  weightKg: weightNum,
                  reps: repsNum,
                });
              }
            }
          }
        }
      }

      // Check PR in parallelo non bloccante (1 sola chiamata per esercizio, usando solo catalog ID valido o null)
      if (athleteId && athleteId !== 'ath-local' && bestLoadsMap.size > 0 && navigator.onLine) {
        try {
          const prPromises = Array.from(bestLoadsMap.values()).map((item) =>
            checkAndUpdateAutoPR(athleteId, item.exerciseId || null, item.exerciseName, item.weightKg, item.reps)
              .then((res) => (res.isNewPR ? `${item.exerciseName}: ${res.calculated1RM} kg 1RM!` : null))
              .catch(() => null)
          );
          const prOutputs = await Promise.all(prPromises);
          prOutputs.forEach((res) => {
            if (res) prResults.push(res);
          });
        } catch (_) {}
      }

      const validPainReports = painReports.filter((p) => p.exercise.trim() || p.bodyPart.trim());
      const painDetailsFormatted = validPainReports
        .map((p, idx) => `[#${idx + 1} Esercizio: ${p.exercise || 'Non specificato'} — Zona: ${p.bodyPart || 'Non specificata'}]`)
        .join('; ');

      const completedRoundsCount = isCircuitMode
        ? (isCurrentRoundCompleted ? currentRound : Math.max(0, currentRound - 1))
        : 0;
      const circuitSummaryNote = isCircuitMode
        ? ` | Circuito HIIT: ${completedRoundsCount}/${circuitConfig.totalRounds} serie${
            extraRounds > 0 ? ` (+${extraRounds} extra)` : ''
          }`
        : '';

      const questionnaireNotes = `Questionario: Fatica ${difficulty}/5, Dolore Articolare ${jointPain}/5, Pump ${pump}/5${
        painDetailsFormatted ? ` — Fastidi: ${painDetailsFormatted}` : ''
      }${circuitSummaryNote}`;
      const nowIso = new Date().toISOString();
      const startIso = new Date(startTimestampRef.current).toISOString();
      const weekNum = currentWeekNumber;
      const dayName = currentDayName;

      // Backup locale istantaneo dei log completati
      if (effectiveSessionId) {
        try {
          const localLogsMap = JSON.parse(localStorage.getItem('builder_completed_session_logs') || '{}');
          localLogsMap[effectiveSessionId] = logsToSave;
          localStorage.setItem('builder_completed_session_logs', JSON.stringify(localLogsMap));
        } catch (_) {}
      }

      // SE ONLINE: Salva su Supabase con controllo transazionale rigoroso
      if (navigator.onLine && effectiveSessionId) {
        if (logsToSave.length > 0) {
          try {
            const logsRes = await saveExerciseLogs(logsToSave);
            if (!logsRes.success) {
              console.warn('[WARN] Errore parziale salvataggio exercise_logs su Supabase:', logsRes.error);
              showWarning('Carichi parziali salvati', 'Alcune serie potrebbero non essere state sincronizzate, ma la sessione verrà registrata regolarmente.');
            }
          } catch (logErr) {
            console.warn('[WARN] Eccezione salvataggio carichi:', logErr);
          }
        }
        const endRes = await endWorkoutSession(
          effectiveSessionId,
          questionnaireNotes,
          difficulty * 2,
          weekNum,
          dayName,
          workout.id,
          targetAthleteId || athleteId,
          {
            durationSeconds: Math.max(0, Math.round(elapsedTime)),
            fatigueScore: difficulty,
            jointPainScore: jointPain,
            pumpScore: pump,
          }
        );
        if (!endRes.success) {
          console.error('[CRITICAL] endWorkoutSession ha fallito l\'update su Supabase:', endRes.error);
          showError('Errore Completamento', endRes.error || 'Impossibile contrassegnare la sessione come completata.');
          setIsSaving(false);
          isSubmittingRef.current = false;
          return;
        }
      } else if (!navigator.onLine) {
        // SE OFFLINE: accoda per sincronizzazione futura (la sessione DB reale verrà creata/risolta al ritorno online)
        const pendingItem: PendingCompletedWorkout = {
          id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sessionId: effectiveSessionId || null,
          athleteId,
          athleteName: currentAthlete ? `${currentAthlete.firstName} ${currentAthlete.lastName}` : user?.name || 'Atleta',
          workoutId: workout.id,
          workoutTitle: workout.title,
          weekNumber: weekNum,
          dayName,
          startTime: startIso,
          endTime: nowIso,
          durationMinutes: Math.max(1, Math.round(elapsedTime / 60)),
          rpe: difficulty * 2,
          notes: questionnaireNotes,
          difficulty,
          jointPain,
          pump,
          jointPainNotes: painDetailsFormatted,
          logsToSave: logsToSave as PendingCompletedWorkout['logsToSave'],
          createdAt: Date.now(),
        };
        queueCompletedWorkoutForSync(pendingItem);
      }

      // Alert questionario per il coach se presente dolore o fatica estrema
      if (jointPain >= 3 || validPainReports.length > 0 || difficulty >= 4) {
        try {
          const existingAlerts = JSON.parse(localStorage.getItem('builder_copilot_critical_notes') || '[]');
          const isHighSeverity = jointPain >= 4 || validPainReports.some((p) => /dolore|pizzico|infortunio|male|strappo/i.test(p.bodyPart));

          const newAlerts = validPainReports.length > 0
            ? validPainReports.map((p, pIdx) => ({
                id: `cn-q-${Date.now()}-${pIdx}-${Math.random().toString(36).slice(2, 6)}`,
                athleteId,
                athleteName: currentAthlete ? `${currentAthlete.firstName} ${currentAthlete.lastName}` : user?.name || 'Atleta',
                workoutTitle: workout.title,
                weekNumber: weekNum,
                dayName,
                exerciseName: p.exercise || 'Esercizio con fastidio',
                noteText: `Questionario Fine Workout — Dolori Articolari: ${jointPain}/5 | Esercizio: "${p.exercise || 'Non specificato'}" | Zona: "${p.bodyPart || 'Non specificata'}"`,
                severity: isHighSeverity ? ('high' as const) : ('medium' as const),
                date: 'Oggi',
                category: 'pain',
              }))
            : [{
                id: `cn-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                athleteId,
                athleteName: currentAthlete ? `${currentAthlete.firstName} ${currentAthlete.lastName}` : user?.name || 'Atleta',
                workoutTitle: workout.title,
                weekNumber: weekNum,
                dayName,
                exerciseName: 'Questionario Fine Workout',
                noteText: `Questionario Fine Workout — Fatica: ${difficulty}/5 | Dolori Articolari: ${jointPain}/5`,
                severity: isHighSeverity ? ('high' as const) : ('medium' as const),
                date: 'Oggi',
                category: 'pain',
              }];

          localStorage.setItem('builder_copilot_critical_notes', JSON.stringify([...newAlerts, ...existingAlerts]));
          window.dispatchEvent(new Event('copilot_notes_updated'));
        } catch (_) {}
      }

      // Calcola Volume Totale Sollevato & Serie per la Celebration Screen direttamente dai log effettivi salvati
      const calculatedVolumeKg = logsToSave.reduce(
        (sum, item) => sum + ((Number(item.weight_kg) || 0) * (Number(item.reps_completed) || 0)),
        0
      );

      const completedSetsTotal = activeExercises.reduce((acc, ex) => {
        const completedMap = completedSets[ex.id] || [];
        return acc + completedMap.filter(Boolean).length;
      }, 0);

      const totalSetsPlanned = activeExercises.reduce((acc, ex) => {
        const exLogs = logs[ex.id] || [];
        const completedMap = completedSets[ex.id] || [];
        return acc + Math.max(ex.sets || 0, exLogs.length, completedMap.length);
      }, 0);

      // Aggiorna progresso locale e rimuovi bozza attiva
      try {
        const norm = (s: string) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const keys = [
          `builder_progress_${athleteId}_${workout.id}`,
          `builder_progress_${targetAthleteId || athleteId}_${workout.id}`,
        ];
        keys.forEach((pk) => {
          const existing = JSON.parse(localStorage.getItem(pk) || '{}');
          existing[`${weekNum}-${dayName}`] = true;
          existing[`${weekNum}-${norm(dayName)}`] = true;
          localStorage.setItem(pk, JSON.stringify(existing));
        });
      } catch (_) {}

      clearActiveWorkoutDraft(athleteId);
      if (targetAthleteId) clearActiveWorkoutDraft(targetAthleteId);
      if (user?.athleteId) clearActiveWorkoutDraft(user.athleteId);
      if (user?.id) clearActiveWorkoutDraft(user.id);
      window.dispatchEvent(new Event('athlete_workout_completed'));
      window.dispatchEvent(new Event('athlete_draft_updated'));

      // Apri la Celebration Screen solo a salvataggio avvenuto
      setCelebrationData({
        workoutTitle: workout.title,
        durationMinutes: Math.max(1, Math.round(elapsedTime / 60)),
        totalVolumeKg: Math.round(calculatedVolumeKg),
        completedSetsCount: completedSetsTotal > 0 ? completedSetsTotal : logsToSave.length,
        totalSetsCount: totalSetsPlanned,
        newPRs: prResults,
        earnedXP: 100 + (prResults.length * 50),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore imprevisto durante il salvataggio';
      console.error('[CRITICAL] Errore in executeWorkoutSave:', msg, err);
      showError('Errore Salvataggio', 'Impossibile completare la sessione: i dati rimangono salvati nella bozza per evitare perdite.');
    } finally {
      setIsSaving(false);
      isSubmittingRef.current = false;
    }
  };

  return (
    <div className="fixed inset-0 bg-[var(--color-surface)] dark:bg-gradient-to-b dark:from-[var(--color-surface)] dark:via-cyan-950/20 dark:to-[var(--color-surface)] z-50 flex flex-col font-sans overflow-hidden">
      {isReadOnlyPreview && (
        <div
          className={
            simulationBanner
              ? 'bg-slate-950 border-b border-cyan-400/60 px-3 py-1.5 text-center text-[11px] font-black text-cyan-300 tracking-wide shrink-0'
              : 'bg-zinc-950 border-b border-amber-500/50 px-3 py-1.5 text-center text-[11px] font-black text-amber-400 tracking-wide shrink-0'
          }
        >
          {simulationBanner ||
            'ANTEPRIMA CLIENTE • SOLA LETTURA — Puoi testare il Workout Player senza salvare dati sul profilo del cliente'}
        </div>
      )}
      {/* ── HEADER LIVE ELEGANTE & SPAZIOSO ── */}
      <div className="bg-[var(--color-surface)] px-2.5 sm:px-6 lg:px-8 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pb-2.5 sm:pb-4 relative z-20 shrink-0">
        <div className="max-w-4xl xl:max-w-5xl mx-auto flex items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                flushAutosave();
                onClose();
              }}
              className="min-w-[38px] min-h-[38px] w-9.5 h-9.5 sm:w-11 sm:h-11 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-xl sm:rounded-2xl bg-[var(--color-surface-strong)] hover:bg-[var(--color-panel)] border border-[var(--color-border)] flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 shadow-sm"
              title="Chiudi sessione"
              aria-label="Chiudi sessione"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {!isWorkoutStarted ? (
              /* STATO ANTEPRIMA: SOLO GIORNO + SETTIMANA + ICONA OCCHIO */
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <h1 className="text-base sm:text-2xl font-black text-white truncate">
                  {currentDayName}
                </h1>
                <span className="text-xs sm:text-base text-slate-300 font-bold shrink-0">
                  • Settimana {currentWeekNumber}
                </span>
                <span className="p-1 sm:p-1.5 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30 shrink-0" title="Anteprima scheda">
                  <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </span>
              </div>
            ) : (
              /* STATO WORKOUT AVVIATO: CRONOMETRO & STATO SYNC */
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {/* Timer Badge Pulito & Armonioso */}
                <div className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border transition-colors shrink-0 ${
                  isTimerRunning
                    ? 'bg-[var(--color-surface-strong)] border-cyan-400/35 text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-strong)] border-amber-400/40 text-amber-300'
                }`}>
                  <span className="font-mono text-xs sm:text-sm font-black flex items-center gap-1.5">
                    <Clock className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isTimerRunning ? 'text-cyan-400' : 'text-amber-400'}`} />
                    {formatTime(elapsedTime)}
                  </span>

                  {/* Divider */}
                  <div className="w-px h-3.5 bg-[var(--color-border)] mx-0.5" />

                  {/* Pulsante Pausa / Riprendi */}
                  <button
                    type="button"
                    onClick={isTimerRunning ? handlePauseTimer : handleStartOrResumeTimer}
                    className={`p-1 rounded-lg transition-colors active:scale-95 cursor-pointer flex items-center justify-center ${
                      isTimerRunning
                        ? 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-panel)]'
                        : 'text-cyan-400 hover:bg-cyan-400/15 gap-1 px-1.5'
                    }`}
                    title={isTimerRunning ? 'Metti in pausa il cronometro' : 'Riprendi il cronometro'}
                  >
                    {isTimerRunning ? (
                      <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                        <span className="text-[11px] font-bold hidden sm:inline">Riprendi</span>
                      </>
                    )}
                  </button>

                  {/* Pulsante Reset */}
                  <button
                    type="button"
                    onClick={handleResetTimer}
                    className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-lg hover:bg-[var(--color-panel)] transition-colors active:scale-95 cursor-pointer"
                    title="Azzera il cronometro"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Badge Stato Salvataggio sobrio */}
                <span className="text-xs hidden md:flex items-center gap-1.5 font-medium">
                  {isOnline ? (
                    <span className="flex items-center gap-1.5 text-[var(--color-text-muted)]" title={lastSavedText}>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      <span>{lastSavedText}</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-amber-400 font-semibold">
                      <WifiOff className="w-3.5 h-3.5" />
                      <span>Offline</span>
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Destra: Azioni Header */}
          <div className="flex items-center gap-1.5 shrink-0">
            {(isWorkoutStarted || hasAnyProgress) && (
              <button
                type="button"
                onClick={handleOpenFinishFlow}
                disabled={isSaving}
                className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span className="hidden sm:inline">Completa</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* REST TIMER PRO INTERATTIVO & SATINATO */}
      {restTimer !== null && restTimer >= 0 && (
        <InteractiveRestTimer
          remainingSeconds={restTimer}
          totalSeconds={totalRestSeconds}
          onSkip={handleSkipRest}
          onAddTime={handleAddRestTime}
        />
      )}

      {/* ── BANNER RECUPERO TRA GIRI (CIRCUIT MODE) ─────────────────────── */}
      {isCircuitMode && isRoundRestActive && roundRestRemaining !== null && roundRestRemaining > 0 && (() => {
        const isFinalCountdown = roundRestRemaining <= 3;
        const restDenominator = Math.max(circuitConfig.restBetweenRoundsSec, roundRestRemaining, 1);
        return (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40 flex flex-col items-center justify-center gap-6 px-6">
            <div className="flex flex-col items-center gap-4 text-center max-w-sm w-full">
              <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center transition-colors ${
                isFinalCountdown
                  ? 'bg-amber-500/20 border-amber-400 animate-pulse'
                  : 'bg-purple-500/20 border-purple-500/60'
              }`}>
                <Zap className={`w-8 h-8 ${isFinalCountdown ? 'text-amber-400' : 'text-purple-400'}`} />
              </div>
              <h2 className="text-2xl font-black text-white">
                {isFinalCountdown ? 'Preparati! Si riparte...' : `Giro ${currentRound} completato! 🔥`}
              </h2>
              <p className="text-slate-300 text-sm">
                Recupero prima del Giro {currentRound + 1} di {effectiveTotalRounds}
                {extraRounds > 0 && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                    Extra
                  </span>
                )}
              </p>
              {/* Cerchio countdown */}
              <div className="relative w-36 h-36">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke={isFinalCountdown ? 'rgb(245 158 11 / 0.25)' : 'rgb(88 28 135 / 0.3)'}
                    strokeWidth="8"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke={isFinalCountdown ? 'rgb(251 191 36)' : 'rgb(168 85 247)'}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 44}`}
                    strokeDashoffset={`${2 * Math.PI * 44 * (1 - roundRestRemaining / restDenominator)}`}
                    className="transition-all duration-200"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span
                    className={`font-black font-mono transition-all ${
                      isFinalCountdown ? 'text-5xl text-amber-400 scale-110' : 'text-3xl text-white'
                    }`}
                  >
                    {isFinalCountdown ? roundRestRemaining : `${roundRestRemaining}s`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleStartNextRound}
                className="w-full px-8 py-3.5 rounded-2xl bg-purple-500 hover:bg-purple-400 text-white font-black text-base shadow-lg shadow-purple-500/30 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Zap className="w-5 h-5" />
                Inizia Giro {currentRound + 1}
              </button>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleAddRoundRestTime(15)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer transition-colors"
                >
                  +15s recupero
                </button>
                <button
                  type="button"
                  onClick={handleStartNextRound}
                  className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                >
                  Salta recupero
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── BANNER FINE CIRCUITO: TERMINA O AGGIUNGI UN'ALTRA SERIE (RIPETIBILE) ── */}
      {isCircuitMode && isCurrentRoundCompleted && currentRound >= effectiveTotalRounds && !isRoundRestActive && isWorkoutStarted && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40 flex flex-col items-center justify-center gap-6 px-6">
          <div className="flex flex-col items-center gap-4 text-center max-w-sm w-full p-6 rounded-3xl bg-[var(--color-panel)] border border-[var(--color-border)] shadow-2xl">
            <div className="text-5xl">🏆</div>
            <div className="space-y-1.5">
              <h2 className="text-2xl font-black text-[var(--color-text)]">Circuito Completato!</h2>
              <p className="text-[var(--color-text-muted)] text-sm leading-relaxed">
                {extraRounds > 0
                  ? `Hai completato ${currentRound} serie (${circuitConfig.totalRounds} previste + ${extraRounds} extra). Vuoi finire o aggiungerne ancora una?`
                  : `Hai completato tutte le ${effectiveTotalRounds} serie previste. Vuoi finire o aggiungere un'altra serie?`}
              </p>
            </div>

            <div className="w-full space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleAddExtraRound}
                className="w-full px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base shadow-lg shadow-amber-500/25 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Plus className="w-5 h-5 stroke-[3]" />
                <span>Aggiungi 1 Serie (Giro {currentRound + 1})</span>
              </button>

              <button
                type="button"
                onClick={handleOpenFinishFlow}
                className="w-full px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base shadow-lg shadow-emerald-500/25 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5 stroke-[3]" />
                <span>Termina e Salva</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCROLLABLE EXERCISES LIST - OTTIMIZZATO PER SPAZIO E LARGHEZZA */}
      <div className={`flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 ${!isWorkoutStarted ? 'pb-36' : 'pb-28'} bg-[var(--color-surface)]`}>
        <div className="max-w-4xl xl:max-w-5xl mx-auto space-y-3 sm:space-y-4">

          {/* ── HEADER CIRCUITO / HIIT ────────────────────────────────────── */}
          {isCircuitMode && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-purple-50/80 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/30 rounded-2xl shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-500/20 border border-purple-200 dark:border-purple-500/40 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                </div>
                <div>
                  <div className="text-xs text-purple-700 dark:text-purple-300 font-extrabold uppercase tracking-wider">Modalità HIIT / Circuito</div>
                  <div className="text-slate-900 dark:text-white font-black text-sm">
                    {activeExercises.length} esercizi × {effectiveTotalRounds} giri
                    {extraRounds > 0 && (
                      <span className="ml-1.5 text-[11px] font-bold text-amber-500">
                        (+{extraRounds} extra)
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (!isWorkoutStarted) {
                      handleStartOrResumeTimer();
                    } else {
                      initOrResumeAudioContext();
                      setActiveExerciseModalIndex(currentActiveExerciseIndex);
                    }
                  }}
                  className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-black text-xs rounded-xl shadow-md shadow-purple-600/30 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all force-text-white"
                  title="Avvia il timer automatico del circuito"
                >
                  <Play className="w-3.5 h-3.5 fill-white text-white" />
                  <span className="text-white">{isWorkoutStarted ? 'Riprendi Circuito' : 'Avvia Circuito'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Vuoi davvero resettare il circuito e ricominciare dal Giro 1?')) {
                      handleResetCircuit();
                    }
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 hover:text-amber-600 dark:hover:text-amber-300 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-xs"
                  title="Resetta il circuito e ricomincia dal Giro 1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Resetta Circuito</span>
                </button>

                <div className="flex flex-col items-end gap-0.5">
                  <div className="text-purple-700 dark:text-purple-300 font-black text-lg">
                    Giro <span className="text-slate-900 dark:text-white text-xl">{Math.min(currentRound, effectiveTotalRounds)}</span>
                    <span className="text-slate-500 dark:text-slate-400 text-base"> / {effectiveTotalRounds}</span>
                  </div>
                {/* Mini progress giri */}
                <div className="flex gap-1">
                  {Array.from({ length: effectiveTotalRounds }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 w-6 rounded-full transition-all ${
                        i < currentRound - 1
                          ? 'bg-emerald-500'
                          : i === currentRound - 1
                          ? isCurrentRoundCompleted ? 'bg-emerald-500' : 'bg-purple-500 dark:bg-purple-400 animate-pulse'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

          {(() => {
            const elements: React.ReactNode[] = [];
            let i = 0;

            while (i < activeExercises.length) {
              const ex = activeExercises[i];
              const gInfo = dayGroupInfos[i];
              const isGrouped = Boolean(gInfo?.isGrouped);

              if (!isGrouped) {
                const isCompleted = isCircuitMode
                  ? Boolean(completedSets[ex.id]?.[0])
                  : Boolean(completedSets[ex.id]?.length === ex.sets && completedSets[ex.id].every(Boolean));
                const isActive = i === currentActiveExerciseIndex;
                const currentIdx = i;

                elements.push(
                  <ExerciseCard
                    key={ex.id}
                    exercise={isCircuitMode ? { ...ex, sets: 1 } : ex}
                    index={currentIdx}
                    groupInfo={gInfo}
                    isActive={isActive}
                    isCompleted={isCompleted}
                    completedSetsMap={completedSets[ex.id] || []}
                    previousHistory={resolvePreviousHistory(ex)}
                    onOpenExecutionModal={() => setActiveExerciseModalIndex(currentIdx)}
                    circuitMode={isCircuitMode}
                    circuitRound={currentRound}
                    circuitTotalRounds={circuitConfig.totalRounds}
                  />
                );
                if (Boolean(simulationBanner) && currentIdx === 0) {
                  elements.push(
                    <div
                      key="sim-inline-legend"
                      className="rounded-2xl border border-cyan-400/45 bg-slate-950/90 p-3 sm:p-4 space-y-2.5 shadow-lg"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-300">
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          Legenda rapida della scheda qui sopra
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 hidden sm:inline">
                          Solo nella simulazione
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="flex items-start gap-2 rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2">
                          <span className="px-1.5 py-0.5 rounded-md bg-cyan-400/15 border border-cyan-400/40 text-cyan-300 font-black text-[10px] shrink-0">
                            Video 3D
                          </span>
                          <span className="text-slate-300 leading-snug text-[11px]">
                            Mostra l’esecuzione tecnica dell’esercizio.
                          </span>
                        </div>
                        <div className="flex items-start gap-2 rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2">
                          <span className="px-1.5 py-0.5 rounded-md bg-cyan-400 text-slate-950 font-black text-[10px] shrink-0">
                            Inizia &gt;
                          </span>
                          <span className="text-slate-300 leading-snug text-[11px]">
                            Apre la schermata per registrare kg, rip e note.
                          </span>
                        </div>
                        <div className="flex items-start gap-2 rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2">
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-white font-black font-mono text-[10px] shrink-0">
                            3×8-10
                          </span>
                          <span className="text-slate-300 leading-snug text-[11px]">
                            Numero di serie e ripetizioni obiettivo per serie.
                          </span>
                        </div>
                        <div className="flex items-start gap-2 rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2">
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/45 text-amber-300 font-black font-mono text-[10px] shrink-0">
                            60kg
                          </span>
                          <span className="text-slate-300 leading-snug text-[11px]">
                            Peso indicativo consigliato di partenza.
                          </span>
                        </div>
                        <div className="flex items-start gap-2 rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2">
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-200 font-black font-mono text-[10px] shrink-0">
                            RIR 2
                          </span>
                          <span className="text-slate-300 leading-snug text-[11px]">
                            Lascia ~2 ripetizioni in riserva (equivale a RPE 8).
                          </span>
                        </div>
                        <div className="flex items-start gap-2 rounded-xl bg-slate-900/90 border border-slate-800 px-2.5 py-2">
                          <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 font-black font-mono text-[10px] shrink-0">
                            90s
                          </span>
                          <span className="text-slate-300 leading-snug text-[11px]">
                            Recupero: parte il timer automatico quando salvi.
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }
                i++;
                continue;
              }

              // Raccogli tutti gli esercizi appartenenti allo stesso blocco Jump Serie / Circuito
              const groupIndices: number[] = [i];
              let j = i + 1;
              while (
                j < activeExercises.length &&
                dayGroupInfos[j]?.isGrouped &&
                dayGroupInfos[j]?.groupTag === gInfo.groupTag
              ) {
                groupIndices.push(j);
                j++;
              }

              const isSuperset = gInfo.groupType === 'superset';
              const groupExercises = groupIndices.map((idx) => activeExercises[idx]);

              elements.push(
                <div
                  key={`group-block-${gInfo.groupTag}-${i}`}
                  className={`rounded-2xl p-2.5 sm:p-3 space-y-2 border shadow-sm transition-all my-3 ${
                    isSuperset
                      ? 'bg-amber-400/[0.04] border-amber-400/40'
                      : 'bg-[var(--color-surface-strong)]/60 border-[var(--color-border)]'
                  }`}
                >
                  {/* Header compatto del Blocco Super Serie / Circuito */}
                  <div
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border ${
                      isSuperset
                        ? 'bg-amber-400/10 border-amber-400/30 text-[var(--color-text)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)]'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-black ${
                        isSuperset
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-100'
                      }`}
                    >
                      {isSuperset ? <Layers className="w-4 h-4 stroke-[2.5]" /> : <Repeat className="w-4 h-4 stroke-[2.5]" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black uppercase tracking-wider">
                        {isSuperset
                          ? `Super Serie · ${gInfo.baseLetter}1 + ${gInfo.baseLetter}2`
                          : `Circuito ${gInfo.baseLetter} · ${groupExercises.length} esercizi`}
                      </div>
                      <p className="text-[11px] text-[var(--color-text-muted)] font-medium mt-0.5">
                        Alterna 1 serie per esercizio fino a completare il blocco.
                      </p>
                    </div>
                  </div>

                  {/* Schede Esercizi del Gruppo con connettore visivo tra l'una e l'altra */}
                  <div className="space-y-2">
                    {groupIndices.map((idx, posInArr) => {
                      const groupEx = activeExercises[idx];
                      const groupExInfo = dayGroupInfos[idx];
                      const isCompleted = isCircuitMode
                        ? Boolean(completedSets[groupEx.id]?.[0])
                        : Boolean(completedSets[groupEx.id]?.length === groupEx.sets && completedSets[groupEx.id].every(Boolean));
                      const isActive = idx === currentActiveExerciseIndex;
                      const otherNames = groupExercises
                        .filter((_, k) => k !== posInArr)
                        .map((e) => e.name)
                        .join(' + ');

                      return (
                        <React.Fragment key={groupEx.id}>
                          <ExerciseCard
                            exercise={isCircuitMode ? { ...groupEx, sets: 1 } : groupEx}
                            index={idx}
                            groupInfo={groupExInfo}
                            pairedExerciseName={otherNames}
                            isActive={isActive}
                            isCompleted={isCompleted}
                            completedSetsMap={completedSets[groupEx.id] || []}
                            previousHistory={resolvePreviousHistory(groupEx)}
                            onOpenExecutionModal={() => setActiveExerciseModalIndex(idx)}
                            circuitMode={isCircuitMode}
                            circuitRound={currentRound}
                            circuitTotalRounds={circuitConfig.totalRounds}
                          />
                          {posInArr < groupIndices.length - 1 && (
                            <div className="flex items-center justify-center py-0.5">
                              <div
                                className={`px-3 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1.5 ${
                                  isSuperset
                                    ? 'bg-amber-400/10 border-amber-400/35 text-amber-500 dark:text-amber-300'
                                    : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)]'
                                }`}
                              >
                                <Repeat className="w-3 h-3 shrink-0" />
                                <span>
                                  {groupEx.rest_seconds
                                    ? `Rec. ${groupEx.rest_seconds}s poi passa al prossimo`
                                    : 'Passa subito al prossimo'}
                                </span>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              );

              i = j;
            }

            return elements;
          })()}


          {/* Pulsante Termina e Salva Allenamento a fine scheda per atleti */}
          {(isWorkoutStarted || hasAnyProgress) && (
            <div className="pt-4 pb-2">
              <button
                type="button"
                onClick={handleOpenFinishFlow}
                disabled={isSaving}
                className="w-full py-4 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-500/25 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Check className="w-5 h-5 stroke-[3]" />
                <span>Termina e Salva Allenamento</span>
              </button>
            </div>
          )}

          {/* Card di supporto Imprevisto / Modulazione Seduta */}
          {!isWorkoutStarted && (
            <div className="p-4 sm:p-5 rounded-3xl bg-[var(--color-surface)]/90 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left mt-8 shadow-sm">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5 shadow-sm">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-black text-[var(--color-text)]">
                    Hai un imprevisto o non ti senti al 100%?
                  </h4>
                  <p className="text-xs text-[var(--color-text-muted)] mt-1 leading-relaxed max-w-xl">
                    Comunica subito al tuo coach se oggi non puoi allenarti: adatteremo il percorso e la frequenza settimanale senza alcuno stress.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSkipModalOpen(true)}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-xs sm:text-sm font-black transition-all active:scale-95 cursor-pointer shrink-0 self-start sm:self-auto shadow-sm flex items-center gap-2"
              >
                <span>Comunica Imprevisto</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── BARRA FISSA IN BASSO PER INIZIARE ALLENAMENTO (SOLO QUANDO NON AVVIATO) ── */}
      {!isWorkoutStarted && (
        <div className="fixed bottom-0 left-0 right-0 p-4 sm:p-5 bg-[var(--color-surface)]/95 backdrop-blur-xl border-t border-[var(--color-border)] shadow-2xl z-30">
          <div className="max-w-4xl xl:max-w-5xl mx-auto">
            <button
              type="button"
              onClick={handleStartOrResumeTimer}
              className={`w-full py-4 sm:py-5 px-6 rounded-2xl font-black text-base sm:text-lg flex items-center justify-center gap-3 shadow-xl active:scale-[0.98] transition-all cursor-pointer ${
                isCircuitMode
                  ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-600/30'
                  : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-slate-950 shadow-[var(--color-primary)]/25'
              }`}
            >
              {isCircuitMode ? (
                <Zap className="w-5 h-5 sm:w-6 sm:h-6 fill-white text-white" />
              ) : (
                <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
              )}
              <span>{isCircuitMode ? 'Avvia Circuito HIIT' : 'Inizia Allenamento'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ── MODALE DI COMPILAZIONE FOCALIZZATA ESERCIZIO ── */}
      {activeExerciseModalIndex !== null && activeExercises[activeExerciseModalIndex] && (() => {
        const currentEx = activeExercises[activeExerciseModalIndex];
        const currentGroupInfo = dayGroupInfos[activeExerciseModalIndex];
        const groupMembers = currentGroupInfo?.isGrouped && currentGroupInfo.groupTag
          ? activeExercises
              .map((item, i) => ({ exercise: item, index: i, groupInfo: dayGroupInfos[i] }))
              .filter((m) => m.groupInfo?.groupTag === currentGroupInfo.groupTag)
          : [];

        return (
          <ExerciseExecutionModal
            key={`${currentEx.id}_${currentRound}`}
            isOpen={true}
            exercise={isCircuitMode ? { ...currentEx, sets: 1 } : currentEx}
            exerciseIndex={activeExerciseModalIndex}
            totalExercises={activeExercises.length}
            groupInfo={currentGroupInfo}
            groupMembers={groupMembers}
            onSelectExerciseIndex={(targetIdx) => setActiveExerciseModalIndex(targetIdx)}
            logs={logs[currentEx.id] || []}
            completedSetsMap={completedSets[currentEx.id] || []}
            noteFeedback={exerciseNotes[currentEx.id] || ''}
            previousHistory={resolvePreviousHistory(currentEx)}
            currentWorkoutId={workout.id}
            restTimer={restTimer}
            totalRestSeconds={totalRestSeconds}
            onSkipRest={handleSkipRest}
            onAddRestTime={handleAddRestTime}
            onLogChange={(setIdx, field, val) => handleLogChange(currentEx.id, setIdx, field, val)}
            onNoteFeedbackChange={(val) => handleNoteChange(currentEx.id, val)}
            onToggleSetComplete={(setIdx) => handleToggleSetComplete(currentEx.id, setIdx, currentEx.rest_seconds)}
            onAddSet={() => handleAddSet(currentEx.id)}
            onRemoveSet={(setIdx) => handleRemoveSet(currentEx.id, setIdx)}
            onNavigateNext={() => {
              setActiveExerciseModalIndex((prev) =>
                prev !== null && prev < activeExercises.length - 1 ? prev + 1 : null
              );
            }}
            onNavigatePrev={() => {
              setActiveExerciseModalIndex((prev) =>
                prev !== null && prev > 0 ? prev - 1 : 0
              );
            }}
            hasNext={activeExerciseModalIndex < activeExercises.length - 1}
            hasPrev={activeExerciseModalIndex > 0}
            onClose={() => setActiveExerciseModalIndex(null)}
            onFinishWorkout={handleOpenFinishFlow}
            isCircuitMode={isCircuitMode}
            circuitRound={currentRound}
            circuitTotalRounds={effectiveTotalRounds}
            nextExercise={activeExercises[activeExerciseModalIndex + 1]}
            nextExerciseName={activeExercises[activeExerciseModalIndex + 1]?.name}
            onResetCircuit={handleResetCircuit}
          />
        );
      })()}

      {/* ── QUESTIONARIO POST-ALLENAMENTO MODAL ── */}
      {showQuestionnaireModal && (() => {
        let totalSetsPlanned = 0;
        let setsWithWeightAndReps = 0;
        let emptyExercisesCount = 0;

        activeExercises.forEach((ex) => {
          const exLogs = logs[ex.id] || [];
          const completedMap = completedSets[ex.id] || [];
          const totalExSets = Math.max(ex.sets || 1, exLogs.length, completedMap.length);
          totalSetsPlanned += totalExSets;
          let exerciseHasAnyWeight = false;

          for (let i = 0; i < totalExSets; i++) {
            const l = exLogs[i];
            const isDone = !!completedMap[i];
            let w = parseWeightToNumber(l?.weight).weightKg;
            let r = parseRepsToNumber(l?.reps, 0);

            if (isDone && w === 0 && ex.target_weight) {
              w = parseWeightToNumber(ex.target_weight).weightKg;
            }
            if (isDone && w === 0) {
              const hist = resolvePreviousHistory(ex);
              const histSet = hist?.sets?.[i] || hist?.sets?.[hist.sets.length - 1];
              if (histSet?.weightKg) {
                w = parseWeightToNumber(histSet.weightKg).weightKg;
              }
            }
            if (isDone && r === 0 && ex.reps_target) {
              r = parseRepsToNumber(ex.reps_target, 10);
            }
            if (isDone && r === 0) {
              const hist = resolvePreviousHistory(ex);
              const histSet = hist?.sets?.[i] || hist?.sets?.[hist.sets.length - 1];
              r = parseRepsToNumber(histSet?.reps, 10);
            }

            if (w > 0 && r > 0) {
              setsWithWeightAndReps++;
              exerciseHasAnyWeight = true;
            }
          }

          if (!exerciseHasAnyWeight) {
            emptyExercisesCount++;
          }
        });

        const isCompletelyEmpty = setsWithWeightAndReps === 0;
        const isPartiallyEmpty = setsWithWeightAndReps > 0 && setsWithWeightAndReps < totalSetsPlanned;
        const hasMissingData = isCompletelyEmpty || isPartiallyEmpty;

        return (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-3xl p-6 max-w-md w-full space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-2xl bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 flex items-center justify-center text-[var(--color-primary)] mx-auto shadow-md">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-black text-[var(--color-text)]">Com'è andato l'allenamento?</h3>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Aiuta il coach e l'IA a regolare i carichi e il recupero per la prossima sessione.
                </p>
              </div>

              {/* Avviso Serie / Carichi Non Registrati o Parziali */}
              {hasMissingData && (
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-1.5 text-xs animate-in fade-in">
                  <div className="flex items-center gap-1.5 text-amber-600 font-bold">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>
                      {isCompletelyEmpty
                        ? 'Non hai inserito i carichi usati oggi'
                        : `Compilazione incompleta (${setsWithWeightAndReps}/${totalSetsPlanned} serie registrate)`}
                    </span>
                  </div>
                  <p className="text-[var(--color-text)] text-[11px] leading-relaxed">
                    {isCompletelyEmpty
                      ? 'Non hai inserito i carichi usati oggi. Inserire i pesi e le ripetizioni aiuta il tuo coach a monitorare i tuoi progressi!'
                      : `Hai lasciato ${emptyExercisesCount > 0 ? `${emptyExercisesCount} esercizio/i` : 'alcune serie'} senza carichi o ripetizioni. Completa tutti gli esercizi per consentire al coach di tracciare l'andamento reale!`}
                  </p>
                </div>
              )}

            {/* Fatica Percepita */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-[var(--color-text)]">Fatica complessiva (RPE):</span>
                <span className="text-[var(--color-primary)] font-mono font-bold">{difficulty} / 5</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDifficulty(val)}
                    className={`py-2.5 rounded-xl font-black text-xs border transition-all cursor-pointer ${
                      difficulty === val
                        ? 'bg-[var(--color-primary)] text-slate-950 border-[var(--color-primary)] shadow-md scale-105'
                        : 'bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            {/* Dolori Articolari / Fastidi */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-[var(--color-text)] flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                  Dolori o fastidi articolari:
                </span>
                <span className={`font-mono font-bold ${jointPain >= 3 ? 'text-rose-500' : 'text-[var(--color-text-muted)]'}`}>
                  {jointPain} / 5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setJointPain(val)}
                    className={`py-2.5 rounded-xl font-black text-xs border transition-all cursor-pointer ${
                      jointPain === val
                        ? val >= 3
                          ? 'bg-rose-500 text-white border-rose-400 shadow-md scale-105'
                          : 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md scale-105'
                        : 'bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            {/* Dettaglio Dolore: Supporto Multi-Esercizio */}
            {jointPain >= 2 && (
              <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-500">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Dettaglio Fastidi Articolari ({painReports.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPainReport}
                    className="px-2.5 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-600 text-[11px] font-bold border border-rose-500/40 flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Aggiungi esercizio</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {painReports.map((report, rIdx) => (
                    <div
                      key={report.id}
                      className="p-3 bg-[var(--color-surface)] border border-rose-500/30 rounded-xl space-y-2 relative group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-500">
                          Esercizio #{rIdx + 1}
                        </span>
                        {painReports.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePainReport(report.id)}
                            className="text-[var(--color-text-muted)] hover:text-rose-500 p-1 rounded-lg transition-colors cursor-pointer"
                            title="Rimuovi questo esercizio"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Dropdown Esercizio */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider block">
                          Su quale esercizio?
                        </label>
                        <select
                          value={report.exercise}
                          onChange={(e) => handleUpdatePainReport(report.id, 'exercise', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-rose-500/40 text-[var(--color-text)] text-xs focus:outline-none focus:border-rose-500 cursor-pointer"
                        >
                          <option value="">-- Seleziona esercizio --</option>
                          {activeExercises.map((ex) => (
                            <option key={ex.id} value={ex.name}>
                              {ex.name}
                            </option>
                          ))}
                          <option value="Generale / Più esercizi">Generale / Più esercizi</option>
                        </select>
                      </div>

                      {/* Input Zona / Articolazione */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider block">
                          Dove hai sentito fastidio?
                        </label>
                        <input
                          type="text"
                          value={report.bodyPart}
                          onChange={(e) => handleUpdatePainReport(report.id, 'bodyPart', e.target.value)}
                          placeholder="Es: spalla anteriore destra, gomito interno..."
                          className="w-full px-3 py-2 rounded-xl bg-[var(--color-surface-strong)] border border-rose-500/40 text-[var(--color-text)] text-xs placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-rose-500"
                        />
                        {/* Chip Rapidi */}
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {['Spalla', 'Gomito', 'Lombare', 'Ginocchio', 'Anca', 'Polso'].map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => {
                                const cur = report.bodyPart;
                                handleUpdatePainReport(
                                  report.id,
                                  'bodyPart',
                                  cur ? `${cur}, ${chip}` : chip
                                );
                              }}
                              className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-600 text-[10px] font-bold hover:bg-rose-500/30 cursor-pointer"
                            >
                              +{chip}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pump Muscolare */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-[var(--color-text)]">Pump muscolare & attivazione:</span>
                <span className="text-sky-600 font-mono font-bold">{pump} / 5</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPump(val)}
                    className={`py-2.5 rounded-xl font-black text-xs border transition-all cursor-pointer ${
                      pump === val
                        ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-md scale-105'
                        : 'bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            {/* Pulsanti Azione Modale */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowQuestionnaireModal(false)}
                className="flex-1 py-3 rounded-2xl bg-[var(--color-surface-strong)] hover:bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] font-bold text-xs border border-[var(--color-border)] transition-colors cursor-pointer"
              >
                Torna alla scheda
              </button>
              <button
                type="button"
                onClick={executeWorkoutSave}
                disabled={isSaving}
                className="flex-1 py-3 rounded-2xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-slate-950 font-black text-xs transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <div className="w-4 h-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                ) : (
                  <Check className="w-4 h-4 stroke-[3]" />
                )}
                <span>Salva ed Esci</span>
              </button>
            </div>
          </div>
        </div>
      );
    })()}

      {/* ── CELEBRATION SCREEN & CONDIVISIONE RISULTATO ── */}
      {celebrationData && (
        <WorkoutCelebrationModal
          workoutTitle={celebrationData.workoutTitle}
          durationMinutes={celebrationData.durationMinutes}
          totalVolumeKg={celebrationData.totalVolumeKg}
          completedSetsCount={celebrationData.completedSetsCount}
          totalSetsCount={celebrationData.totalSetsCount}
          newPRs={celebrationData.newPRs}
          earnedXP={celebrationData.earnedXP}
          athleteName={currentAthlete?.firstName || user?.name || 'Campione'}
          onClose={() => {
            setCelebrationData(null);
            window.dispatchEvent(new Event('athlete_workout_completed'));
            window.dispatchEvent(new Event('athlete_draft_updated'));
            onClose();
          }}
        />
      )}

      {/* ── MODALE SALTO SEDUTA CON GIUSTIFICAZIONE ── */}
      {isSkipModalOpen && (
        <SkipWorkoutModal
          isOpen={isSkipModalOpen}
          onClose={() => setIsSkipModalOpen(false)}
          workout={workout}
          weekNumber={currentWeekNumber}
          dayName={currentDayName}
          athleteId={targetAthleteId || athleteId}
          onSuccess={() => {
            clearActiveWorkoutDraft(targetAthleteId || athleteId);
            onClose();
          }}
        />
      )}

      {/* ── GUIDA INTERATTIVA FLOTTANTE (ATTIVA SOLO IN MODALITÀ SIMULAZIONE) ── */}
      {Boolean(simulationBanner) && (() => {
        const simTips = [
          {
            badge: '1/5 · Leggi i parametri',
            title: 'Cosa significano i numeri sull’esercizio',
            text: '3 SERIE × 8-10 = blocchi e ripetizioni · 60kg = carico target · RIR 2 = lascia ~2 ripetizioni pulite in riserva · 90s = recupero tra le serie.',
          },
          {
            badge: '2/5 · Entra nella compilazione',
            title: 'Premi «Inizia >» o «Video 3D»',
            text: 'Tocca «Video 3D» per vedere la tecnica corretta. Tocca «Inizia >» su Panca Piana per aprire la schermata dove registri le serie.',
          },
          {
            badge: '3/5 · Compila kg e ripetizioni',
            title: 'Spunta ogni serie svolta',
            text: 'Inserisci il peso reale usato e le ripetizioni chiuse, poi spunta la serie: parte subito in automatico il timer di recupero (90s).',
          },
          {
            badge: '4/5 · Note, RPE e progressi',
            title: 'Lascia sempre il tuo feedback',
            text: 'Usa le note per segnalare dolori o aumenti di carico e a fine seduta scegli l’RPE (1–10): aiuta il Coach e alza il tuo punteggio.',
          },
          {
            badge: '5/5 · Imprevisto o Fine',
            title: 'Come chiudere la seduta',
            text: 'Se non puoi allenarti premi «Comunica Imprevisto». Quando finisci premi «Termina Allenamento»: in questa prova non salva nulla sul profilo.',
          },
        ];
        const tip = simTips[simTipIdx] || simTips[0];

        if (simTipMin) {
          return (
            <div className="fixed bottom-[max(5.5rem,calc(env(safe-area-inset-bottom,0px)+5.2rem))] right-3 z-[999] pointer-events-auto">
              <button
                type="button"
                onClick={() => setSimTipMin(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-950/95 border border-cyan-400/70 text-cyan-300 text-xs font-black shadow-2xl cursor-pointer hover:bg-slate-900"
              >
                <Info className="w-4 h-4 shrink-0" />
                <span>Guida ({simTipIdx + 1}/5)</span>
              </button>
            </div>
          );
        }

        return (
          <div className="fixed inset-x-0 bottom-[max(5.5rem,calc(env(safe-area-inset-bottom,0px)+5.2rem))] z-[999] px-3 flex justify-center pointer-events-none">
            <div className="w-full max-w-lg rounded-2xl bg-slate-950/96 border-2 border-cyan-400/75 shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-xl p-3.5 space-y-2 pointer-events-auto">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-cyan-400/20 text-cyan-300 text-[9px] font-black uppercase tracking-wider">
                    {tip.badge}
                  </span>
                  <h4 className="text-xs sm:text-sm font-black text-white mt-0.5">
                    {tip.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSimTipMin(true)}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer shrink-0"
                  title="Riduci guida"
                >
                  Riduci
                </button>
              </div>

              <p className="text-[11px] sm:text-xs text-slate-200 leading-snug">
                {tip.text}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
                <div className="flex items-center gap-1">
                  {simTips.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSimTipIdx(i)}
                      aria-label={`Consiglio ${i + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === simTipIdx ? 'w-5 bg-cyan-400' : 'w-1.5 bg-slate-700'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {simTipIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => setSimTipIdx((p) => Math.max(0, p - 1))}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      Indietro
                    </button>
                  )}
                  {simTipIdx < simTips.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setSimTipIdx((p) => Math.min(simTips.length - 1, p + 1))}
                      className="px-3 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[11px] font-black cursor-pointer"
                    >
                      Avanti
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (onSimulationComplete) onSimulationComplete();
                        else onClose();
                      }}
                      className="px-3 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-black cursor-pointer"
                    >
                      Prosegui Tour
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
