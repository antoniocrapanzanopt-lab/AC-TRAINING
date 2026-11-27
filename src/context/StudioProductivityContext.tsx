import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  ProductivityTask,
  DailyReview,
  ReelAudit,
  MonthlyCommunicationFocus,
  TimeQuadrant,
  PomodoroPhase,
  PomodoroTarget,
  COMMUNICATION_CRITERIA,
  getCurrentMonthKey,
} from '../types/productivity';
import {
  getProductivityTasks,
  createProductivityTask,
  updateProductivityTask,
  deleteProductivityTask,
  getDailyReviews,
  upsertDailyReview,
  getReelAudits,
  createReelAudit,
  deleteReelAudit,
  getMonthlyFocus,
  upsertMonthlyFocus,
  deleteMonthlyFocus,
  CreateProductivityTaskInput,
  UpsertDailyReviewInput,
  CreateReelAuditInput,
  UpsertMonthlyFocusInput,
  isSchemaMigrationMissingError,
} from '../services/productivityService';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  initOrResumeAudioContext,
  playCountdownBeep,
  playRestCompleteTone,
  isRestAudioEnabled,
} from '../utils/soundEffects';

export const POMODORO_WORK_SECONDS = 25 * 60;
export const POMODORO_BREAK_SECONDS = 5 * 60;

interface StudioProductivityContextValue {
  tasks: ProductivityTask[];
  dailyReviews: DailyReview[];
  reelAudits: ReelAudit[];
  monthlyFocus: MonthlyCommunicationFocus | null;
  isLoading: boolean;
  schemaMissing: boolean;
  refreshAll: () => Promise<void>;

  // Azioni Task / Serbatoi / Top 3
  addTask: (input: CreateProductivityTaskInput) => Promise<ProductivityTask | null>;
  updateTaskTitle: (taskId: string, title: string) => Promise<void>;
  moveTaskQuadrant: (taskId: string, quadrant: TimeQuadrant) => Promise<void>;
  toggleTaskComplete: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  assignToTop3: (taskId: string, dateKey: string) => Promise<boolean>;
  removeFromTop3: (taskId: string) => Promise<void>;

  // Check Serale
  saveDailyReview: (input: UpsertDailyReviewInput) => Promise<DailyReview | null>;

  // Audit Reel & Focus del Mese
  saveReelAudit: (
    input: CreateReelAuditInput,
    applyAsMonthlyFocus: boolean,
    actionRule?: string | null
  ) => Promise<ReelAudit | null>;
  removeReelAudit: (auditId: string) => Promise<void>;
  saveMonthlyFocus: (input: UpsertMonthlyFocusInput) => Promise<MonthlyCommunicationFocus | null>;
  clearMonthlyFocus: () => Promise<void>;

  // Motore Pomodoro 25/5 persistente tra le tab di Content Studio
  pomodoroPhase: PomodoroPhase;
  pomodoroRemainingSec: number;
  isPomodoroRunning: boolean;
  activePomodoroTarget: PomodoroTarget | null;
  pomodorosTodayCount: number;
  startPomodoro: (target?: PomodoroTarget | null) => void;
  togglePausePomodoro: () => void;
  resetPomodoro: () => void;
  skipPomodoroPhase: () => void;
  clearPomodoroTarget: () => void;
}

const StudioProductivityContext = createContext<StudioProductivityContextValue | undefined>(
  undefined
);

export const StudioProductivityProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, loading: authLoading } = useAuth();
  const { showSuccess, showError } = useToast();

  const [tasks, setTasks] = useState<ProductivityTask[]>([]);
  const [dailyReviews, setDailyReviews] = useState<DailyReview[]>([]);
  const [reelAudits, setReelAudits] = useState<ReelAudit[]>([]);
  const [monthlyFocus, setMonthlyFocus] = useState<MonthlyCommunicationFocus | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [schemaMissing, setSchemaMissing] = useState<boolean>(false);

  // Stato Pomodoro 25/5
  const [pomodoroPhase, setPomodoroPhase] = useState<PomodoroPhase>('work');
  const [pomodoroRemainingSec, setPomodoroRemainingSec] = useState<number>(POMODORO_WORK_SECONDS);
  const [isPomodoroRunning, setIsPomodoroRunning] = useState<boolean>(false);
  const [activePomodoroTarget, setActivePomodoroTarget] = useState<PomodoroTarget | null>(null);
  const [pomodorosTodayCount, setPomodorosTodayCount] = useState<number>(0);

  const phaseRef = useRef<PomodoroPhase>('work');
  const endTimeMsRef = useRef<number | null>(null);
  const pausedRemainingMsRef = useRef<number | null>(POMODORO_WORK_SECONDS * 1000);
  const lastBeepSecRef = useRef<number | null>(null);
  const activeTargetRef = useRef<PomodoroTarget | null>(null);
  activeTargetRef.current = activePomodoroTarget;

  const refreshAll = useCallback(async () => {
    if (authLoading || !user || user.role === 'athlete') return;

    setIsLoading(true);
    try {
      const monthKey = getCurrentMonthKey();
      const [tasksRes, reviewsRes, auditsRes, focusRes] = await Promise.all([
        getProductivityTasks(),
        getDailyReviews(14),
        getReelAudits(20),
        getMonthlyFocus(monthKey),
      ]);
      setTasks(tasksRes);
      setDailyReviews(reviewsRes);
      setReelAudits(auditsRes);
      setMonthlyFocus(focusRes);
      setSchemaMissing(false);
    } catch (err: unknown) {
      if (isSchemaMigrationMissingError(err)) {
        setSchemaMissing(true);
      } else {
        const msg = err instanceof Error ? err.message : 'Errore caricamento dati produttività';
        console.warn('StudioProductivity refreshAll error:', msg);
      }
    } finally {
      setIsLoading(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleErrorFeedback = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (isSchemaMigrationMissingError(err)) {
        setSchemaMissing(true);
        showError('Esegui la migration Supabase 20261125 per attivare la persistenza.');
        return;
      }
      const msg = err instanceof Error ? err.message : fallbackMessage;
      showError(msg);
    },
    [showError]
  );

  // ─── TASK / SERBATOI / TOP 3 ──────────────────────────────────────────────

  const addTask = useCallback(
    async (input: CreateProductivityTaskInput): Promise<ProductivityTask | null> => {
      if (!input.title.trim()) return null;
      try {
        const created = await createProductivityTask(input);
        setTasks((prev) => [created, ...prev]);
        return created;
      } catch (err: unknown) {
        handleErrorFeedback(err, 'Errore creazione attività.');
        return null;
      }
    },
    [handleErrorFeedback]
  );

  const updateTaskTitle = useCallback(
    async (taskId: string, title: string) => {
      const clean = title.trim();
      if (!clean) return;
      const previous = tasks;
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, title: clean } : t)));
      try {
        const updated = await updateProductivityTask(taskId, { title: clean });
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      } catch (err: unknown) {
        setTasks(previous);
        handleErrorFeedback(err, 'Errore aggiornamento titolo.');
      }
    },
    [tasks, handleErrorFeedback]
  );

  const moveTaskQuadrant = useCallback(
    async (taskId: string, quadrant: TimeQuadrant) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target || target.quadrant === quadrant) return;

      const previous = tasks;
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, quadrant } : t)));
      try {
        const updated = await updateProductivityTask(taskId, { quadrant });
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      } catch (err: unknown) {
        setTasks(previous);
        handleErrorFeedback(err, 'Errore spostamento nel serbatoio.');
      }
    },
    [tasks, handleErrorFeedback]
  );

  const toggleTaskComplete = useCallback(
    async (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;

      const nextCompleted = !target.is_completed;
      const completedAt = nextCompleted ? new Date().toISOString() : null;
      const previous = tasks;

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, is_completed: nextCompleted, completed_at: completedAt } : t
        )
      );

      try {
        const updated = await updateProductivityTask(taskId, {
          is_completed: nextCompleted,
          completed_at: completedAt,
        });
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      } catch (err: unknown) {
        setTasks(previous);
        handleErrorFeedback(err, 'Errore aggiornamento completamento.');
      }
    },
    [tasks, handleErrorFeedback]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      const previous = tasks;
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      if (activeTargetRef.current?.id === taskId) {
        setActivePomodoroTarget(null);
      }

      try {
        await deleteProductivityTask(taskId);
      } catch (err: unknown) {
        setTasks(previous);
        handleErrorFeedback(err, 'Errore eliminazione attività.');
      }
    },
    [tasks, handleErrorFeedback]
  );

  const assignToTop3 = useCallback(
    async (taskId: string, dateKey: string): Promise<boolean> => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return false;
      if (target.top3_date === dateKey && target.top3_slot) return true;

      const usedSlots = new Set<number>(
        tasks
          .filter((t) => t.id !== taskId && t.top3_date === dateKey && t.top3_slot)
          .map((t) => Number(t.top3_slot))
      );

      const freeSlot = ([1, 2, 3] as const).find((slot) => !usedSlots.has(slot));
      if (!freeSlot) {
        showError('Hai già fissato 3 attività prioritarie per questa giornata. Rimuovine una prima di aggiungerne altre.');
        return false;
      }

      const previous = tasks;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, top3_date: dateKey, top3_slot: freeSlot, due_date: dateKey }
            : t
        )
      );

      try {
        const updated = await updateProductivityTask(taskId, {
          top3_date: dateKey,
          top3_slot: freeSlot,
          due_date: dateKey,
        });
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
        showSuccess(`Assegnata allo Slot #${freeSlot} delle 3 attività!`);
        return true;
      } catch (err: unknown) {
        setTasks(previous);
        handleErrorFeedback(err, 'Errore assegnazione Top 3.');
        return false;
      }
    },
    [tasks, showError, showSuccess, handleErrorFeedback]
  );

  const removeFromTop3 = useCallback(
    async (taskId: string) => {
      const previous = tasks;
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, top3_date: null, top3_slot: null } : t))
      );
      try {
        const updated = await updateProductivityTask(taskId, {
          top3_date: null,
          top3_slot: null,
        });
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      } catch (err: unknown) {
        setTasks(previous);
        handleErrorFeedback(err, 'Errore rimozione dalla Top 3.');
      }
    },
    [tasks, handleErrorFeedback]
  );

  // ─── CHECK SERALE ─────────────────────────────────────────────────────────

  const saveDailyReview = useCallback(
    async (input: UpsertDailyReviewInput): Promise<DailyReview | null> => {
      try {
        const saved = await upsertDailyReview(input);
        setDailyReviews((prev) => {
          const filtered = prev.filter((r) => r.review_date !== saved.review_date);
          return [saved, ...filtered].sort((a, b) =>
            b.review_date.localeCompare(a.review_date)
          );
        });
        showSuccess('Check serale salvato! Ottimo lavoro sulla chiusura giornata.');
        return saved;
      } catch (err: unknown) {
        handleErrorFeedback(err, 'Errore salvataggio check serale.');
        return null;
      }
    },
    [showSuccess, handleErrorFeedback]
  );

  // ─── AUDIT REEL 3-LIVELLI & FOCUS DEL MESE ────────────────────────────────

  const saveMonthlyFocus = useCallback(
    async (input: UpsertMonthlyFocusInput): Promise<MonthlyCommunicationFocus | null> => {
      try {
        const saved = await upsertMonthlyFocus(input);
        if (saved.month_key === getCurrentMonthKey()) {
          setMonthlyFocus(saved);
        }
        showSuccess(`Focus Unico del Mese impostato: ${saved.element_label}`);
        return saved;
      } catch (err: unknown) {
        handleErrorFeedback(err, 'Errore impostazione focus mensile.');
        return null;
      }
    },
    [showSuccess, handleErrorFeedback]
  );

  const saveReelAudit = useCallback(
    async (
      input: CreateReelAuditInput,
      applyAsMonthlyFocus: boolean,
      actionRule?: string | null
    ): Promise<ReelAudit | null> => {
      try {
        const created = await createReelAudit(input);
        setReelAudits((prev) => [created, ...prev]);

        if (applyAsMonthlyFocus && input.selected_focus_key) {
          const meta = COMMUNICATION_CRITERIA.find(
            (c) => c.key === input.selected_focus_key
          );
          if (meta) {
            const focusSaved = await upsertMonthlyFocus({
              month_key: getCurrentMonthKey(),
              category: meta.category,
              element_key: meta.key,
              element_label: meta.label,
              action_rule: actionRule ?? input.selected_focus_note ?? null,
              source_audit_id: created.id,
            });
            setMonthlyFocus(focusSaved);
          }
        }

        showSuccess(
          applyAsMonthlyFocus
            ? 'Audit Reel salvato e Focus Unico del Mese aggiornato!'
            : 'Audit Reel salvato nello storico!'
        );
        return created;
      } catch (err: unknown) {
        handleErrorFeedback(err, 'Errore salvataggio audit Reel.');
        return null;
      }
    },
    [showSuccess, handleErrorFeedback]
  );

  const removeReelAudit = useCallback(
    async (auditId: string) => {
      const previous = reelAudits;
      setReelAudits((prev) => prev.filter((a) => a.id !== auditId));
      try {
        await deleteReelAudit(auditId);
      } catch (err: unknown) {
        setReelAudits(previous);
        handleErrorFeedback(err, 'Errore eliminazione audit.');
      }
    },
    [reelAudits, handleErrorFeedback]
  );

  const clearMonthlyFocus = useCallback(async () => {
    if (!monthlyFocus) return;
    const previous = monthlyFocus;
    setMonthlyFocus(null);
    try {
      await deleteMonthlyFocus(previous.id);
      showSuccess('Focus mensile rimosso.');
    } catch (err: unknown) {
      setMonthlyFocus(previous);
      handleErrorFeedback(err, 'Errore rimozione focus mensile.');
    }
  }, [monthlyFocus, showSuccess, handleErrorFeedback]);

  // ─── MOTORE POMODORO 25 / 5 ───────────────────────────────────────────────

  const incrementTaskPomodoro = useCallback(async (taskId: string) => {
    setTasks((prev) => {
      const found = prev.find((t) => t.id === taskId);
      if (!found) return prev;
      const nextCount = (found.pomodoros_completed || 0) + 1;
      void updateProductivityTask(taskId, { pomodoros_completed: nextCount }).catch(() => {
        // Ignora errore silenzioso su incremento background
      });
      return prev.map((t) =>
        t.id === taskId ? { ...t, pomodoros_completed: nextCount } : t
      );
    });
  }, []);

  useEffect(() => {
    if (!isPomodoroRunning) return;

    const interval = setInterval(() => {
      if (!endTimeMsRef.current) return;
      const remainingMs = endTimeMsRef.current - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

      if (remainingSec <= 3 && remainingSec >= 1 && lastBeepSecRef.current !== remainingSec) {
        lastBeepSecRef.current = remainingSec;
        if (isRestAudioEnabled()) {
          playCountdownBeep(remainingSec === 1 ? 880 : 660, 0.09);
        }
        if (navigator.vibrate) navigator.vibrate(35);
      }

      if (remainingSec > 0) {
        setPomodoroRemainingSec(remainingSec);
        return;
      }

      // Fase completata!
      lastBeepSecRef.current = null;
      if (isRestAudioEnabled()) {
        playRestCompleteTone();
      }
      if (navigator.vibrate) navigator.vibrate([120, 60, 200]);

      if (phaseRef.current === 'work') {
        setPomodorosTodayCount((c) => c + 1);
        const currentTarget = activeTargetRef.current;
        if (currentTarget?.type === 'task') {
          void incrementTaskPomodoro(currentTarget.id);
        }
        showSuccess('Blocco da 25 minuti completato! Iniziano 5 minuti di riposo.');

        phaseRef.current = 'break';
        setPomodoroPhase('break');
        endTimeMsRef.current = Date.now() + POMODORO_BREAK_SECONDS * 1000;
        pausedRemainingMsRef.current = null;
        setPomodoroRemainingSec(POMODORO_BREAK_SECONDS);
      } else {
        showSuccess('Riposo terminato! Pronto per il prossimo blocco da 25 minuti.');
        phaseRef.current = 'work';
        setPomodoroPhase('work');
        setIsPomodoroRunning(false);
        endTimeMsRef.current = null;
        pausedRemainingMsRef.current = POMODORO_WORK_SECONDS * 1000;
        setPomodoroRemainingSec(POMODORO_WORK_SECONDS);
      }
    }, 200);

    return () => clearInterval(interval);
  }, [isPomodoroRunning, incrementTaskPomodoro, showSuccess]);

  const startPomodoro = useCallback((target?: PomodoroTarget | null) => {
    initOrResumeAudioContext();
    if (target !== undefined) {
      setActivePomodoroTarget(target);
    }
    phaseRef.current = 'work';
    setPomodoroPhase('work');
    lastBeepSecRef.current = null;
    endTimeMsRef.current = Date.now() + POMODORO_WORK_SECONDS * 1000;
    pausedRemainingMsRef.current = null;
    setPomodoroRemainingSec(POMODORO_WORK_SECONDS);
    setIsPomodoroRunning(true);
  }, []);

  const togglePausePomodoro = useCallback(() => {
    initOrResumeAudioContext();
    setIsPomodoroRunning((prev) => {
      if (prev) {
        const remMs = endTimeMsRef.current ? Math.max(0, endTimeMsRef.current - Date.now()) : 0;
        pausedRemainingMsRef.current = remMs;
        endTimeMsRef.current = null;
        return false;
      }
      const defaultMs =
        (phaseRef.current === 'work' ? POMODORO_WORK_SECONDS : POMODORO_BREAK_SECONDS) * 1000;
      const resumeMs =
        pausedRemainingMsRef.current && pausedRemainingMsRef.current > 0
          ? pausedRemainingMsRef.current
          : defaultMs;
      endTimeMsRef.current = Date.now() + resumeMs;
      pausedRemainingMsRef.current = null;
      lastBeepSecRef.current = null;
      return true;
    });
  }, []);

  const resetPomodoro = useCallback(() => {
    setIsPomodoroRunning(false);
    phaseRef.current = 'work';
    setPomodoroPhase('work');
    endTimeMsRef.current = null;
    pausedRemainingMsRef.current = POMODORO_WORK_SECONDS * 1000;
    lastBeepSecRef.current = null;
    setPomodoroRemainingSec(POMODORO_WORK_SECONDS);
  }, []);

  const skipPomodoroPhase = useCallback(() => {
    initOrResumeAudioContext();
    lastBeepSecRef.current = null;
    if (phaseRef.current === 'work') {
      phaseRef.current = 'break';
      setPomodoroPhase('break');
      setPomodoroRemainingSec(POMODORO_BREAK_SECONDS);
      if (isPomodoroRunning) {
        endTimeMsRef.current = Date.now() + POMODORO_BREAK_SECONDS * 1000;
        pausedRemainingMsRef.current = null;
      } else {
        endTimeMsRef.current = null;
        pausedRemainingMsRef.current = POMODORO_BREAK_SECONDS * 1000;
      }
    } else {
      phaseRef.current = 'work';
      setPomodoroPhase('work');
      setPomodoroRemainingSec(POMODORO_WORK_SECONDS);
      if (isPomodoroRunning) {
        endTimeMsRef.current = Date.now() + POMODORO_WORK_SECONDS * 1000;
        pausedRemainingMsRef.current = null;
      } else {
        endTimeMsRef.current = null;
        pausedRemainingMsRef.current = POMODORO_WORK_SECONDS * 1000;
      }
    }
  }, [isPomodoroRunning]);

  const clearPomodoroTarget = useCallback(() => {
    setActivePomodoroTarget(null);
  }, []);

  return (
    <StudioProductivityContext.Provider
      value={{
        tasks,
        dailyReviews,
        reelAudits,
        monthlyFocus,
        isLoading,
        schemaMissing,
        refreshAll,
        addTask,
        updateTaskTitle,
        moveTaskQuadrant,
        toggleTaskComplete,
        deleteTask,
        assignToTop3,
        removeFromTop3,
        saveDailyReview,
        saveReelAudit,
        removeReelAudit,
        saveMonthlyFocus,
        clearMonthlyFocus,
        pomodoroPhase,
        pomodoroRemainingSec,
        isPomodoroRunning,
        activePomodoroTarget,
        pomodorosTodayCount,
        startPomodoro,
        togglePausePomodoro,
        resetPomodoro,
        skipPomodoroPhase,
        clearPomodoroTarget,
      }}
    >
      {children}
    </StudioProductivityContext.Provider>
  );
};

export const useStudioProductivity = (): StudioProductivityContextValue => {
  const ctx = useContext(StudioProductivityContext);
  if (!ctx) {
    throw new Error('useStudioProductivity must be used within StudioProductivityProvider');
  }
  return ctx;
};
