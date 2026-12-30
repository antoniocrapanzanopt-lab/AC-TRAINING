import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Dumbbell,
  Calendar,
  Clock,
  ChevronDown,
  ChevronUp,
  Activity,
  CheckCircle2,
  Search,
  X,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isSessionWithinAssignmentCycle } from '../../services/workoutProgressService';

interface PastSessionExercise {
  name: string;
  sets: { setNumber: number; reps: number; weightKg: number }[];
  notes?: string;
}

interface PastSession {
  id: string;
  workoutId?: string | null;
  workoutTitle: string;
  weekNumber: number;
  dayName: string;
  date: string;
  durationMinutes: number | null;
  rpe: number;
  notes?: string;
  status?: 'completed' | 'skipped';
  skipReason?: string;
  skipNotes?: string;
  coachJustified?: boolean | null;
  coachFeedback?: string;
}

export interface SessionRow {
  id: string;
  start_time?: string | null;
  end_time?: string | null;
  week_number?: number | null;
  day_name?: string | null;
  rpe?: number | null;
  notes?: string | null;
  status?: string | null;
  skip_reason?: string | null;
  skip_notes?: string | null;
  coach_justified?: boolean | null;
  coach_feedback?: string | null;
  workout_id?: string | null;
  workouts?: { title?: string; total_weeks?: number } | null;
}

interface AthleteWorkoutHistoryProps {
  athleteId: string;
  athleteIds?: string[];
  activeWorkoutId?: string;
  activeWorkoutTitle?: string;
  activeAssignedDate?: string | null;
  initialSessions?: SessionRow[];
  defaultExpanded?: boolean;
  defaultView?: 'sessions' | 'exercises';
}

interface ExerciseHistorySessionEntry {
  sessionId: string;
  date: string;
  dayName: string;
  weekNumber: number;
  sets: { setNumber: number; reps: number; weightKg: number }[];
  topWeightKg: number;
}

interface ExerciseHistorySummary {
  key: string;
  name: string;
  latestDate: string;
  latestTopWeightKg: number;
  bestWeightKg: number;
  deltaVsPrevKg: number | null;
  sessions: ExerciseHistorySessionEntry[];
}

interface ExerciseLogQueryRow {
  session_id?: string;
  set_number: number;
  reps_completed: number | null;
  weight_kg: number | null;
  notes: string | null;
  workout_exercises: { name?: string; week_number?: number; day_name?: string } | null;
}

type HistoryViewMode = 'sessions' | 'exercises';
type SessionScope = 'active' | 'all';

const INITIAL_VISIBLE_SESSIONS = 8;
const MAX_SESSIONS_FOR_EXERCISE_HISTORY = 60;

const cleanWorkoutTitle = (raw?: string | null, fallback?: string): string => {
  const cleanedFallback = (fallback || 'Programma Personalizzato')
    .replace(/\s*\(copia\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!raw) return cleanedFallback;
  const trimmed = raw
    .replace(/\s*\(copia\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === 'aaaa' ||
    lower === 'allenamento' ||
    lower === 'allenamento svolto'
  ) {
    return cleanedFallback;
  }
  return trimmed;
};

const computeSafeDurationMinutes = (
  startStr?: string | null,
  endStr?: string | null,
  status?: string | null
): number | null => {
  if (status === 'skipped') return null;
  if (!startStr || !endStr) return null;
  const startMs = new Date(String(startStr)).getTime();
  const endMs = new Date(String(endStr)).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null;
  }
  const mins = Math.round((endMs - startMs) / 60000);
  if (!Number.isFinite(mins) || mins < 1 || mins > 240) {
    return null;
  }
  return mins;
};

const formatWeight = (kg: number): string => {
  if (!Number.isFinite(kg)) return '0';
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(1).replace(/\.0$/, '');
};

const formatDateShort = (dateStr: string): string => {
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const AthleteWorkoutHistory: React.FC<AthleteWorkoutHistoryProps> = ({
  athleteId,
  athleteIds,
  activeWorkoutId,
  activeWorkoutTitle,
  activeAssignedDate,
  initialSessions,
  defaultExpanded = false,
  defaultView = 'sessions',
}) => {
  const mapSessions = useCallback(
    (sessionList: SessionRow[]): PastSession[] => {
      const sorted = sessionList.slice().sort((a, b) => {
        const timeA = new Date(a.end_time || a.start_time || 0).getTime();
        const timeB = new Date(b.end_time || b.start_time || 0).getTime();
        return timeB - timeA;
      });

      const mapped = sorted.map((session) => {
        const durationMinutes = computeSafeDurationMinutes(
          session.start_time,
          session.end_time,
          session.status
        );

        const finalTitle = cleanWorkoutTitle(
          session.workouts?.title,
          activeWorkoutTitle
        );

        const rawDateSource = session.end_time || session.start_time;
        const parsedDate = rawDateSource ? new Date(String(rawDateSource)) : new Date();
        const dateStr = Number.isFinite(parsedDate.getTime())
          ? parsedDate.toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);

        const rawW = Number(session.week_number) || 1;
        const totalW = session.workouts?.total_weeks;
        const safeW = totalW && totalW > 0 && rawW > totalW ? totalW : Math.max(1, rawW);

        const statusVal: 'completed' | 'skipped' =
          session.status === 'skipped' ? 'skipped' : 'completed';

        return {
          id: String(session.id),
          workoutId: session.workout_id ? String(session.workout_id) : null,
          workoutTitle: finalTitle,
          weekNumber: safeW,
          dayName: String(session.day_name || 'Giorno 1').trim(),
          date: dateStr,
          durationMinutes,
          rpe: Number(session.rpe) || 0,
          notes: session.notes ? String(session.notes) : undefined,
          status: statusVal,
          skipReason: session.skip_reason ? String(session.skip_reason) : undefined,
          skipNotes: session.skip_notes ? String(session.skip_notes) : undefined,
          coachJustified: session.coach_justified,
          coachFeedback: session.coach_feedback ? String(session.coach_feedback) : undefined,
        };
      });

      // Deduplica se nello stesso giorno solare l'atleta ha salvato 2 volte la stessa seduta
      const deduped: PastSession[] = [];
      const seenKeys = new Set<string>();
      for (const item of mapped) {
        const key = `${item.workoutTitle.toLowerCase()}|w${item.weekNumber}|${item.dayName.toLowerCase()}|${item.date}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          deduped.push(item);
        }
      }

      return deduped;
    },
    [activeWorkoutTitle]
  );

  const [pastSessions, setPastSessions] = useState<PastSession[]>(() => {
    if (initialSessions && initialSessions.length > 0) {
      return mapSessions(initialSessions);
    }
    if (typeof window !== 'undefined' && athleteId) {
      try {
        const cached = localStorage.getItem(`ac_cached_sessions_${athleteId}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return mapSessions(parsed as SessionRow[]);
          }
        }
      } catch {
        // ignore cache error
      }
    }
    return [];
  });

  const [loadingSessions, setLoadingSessions] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(defaultExpanded);
  const [viewMode, setViewMode] = useState<HistoryViewMode>(defaultView);
  const [sessionScope, setSessionScope] = useState<SessionScope>('all');
  const [visibleSessionsCount, setVisibleSessionsCount] = useState<number>(INITIAL_VISIBLE_SESSIONS);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [sessionLogsMap, setSessionLogsMap] = useState<Record<string, PastSessionExercise[]>>({});
  const [loadingLogsId, setLoadingLogsId] = useState<string | null>(null);

  // Stato vista "Per Esercizio"
  const [exerciseSearch, setExerciseSearch] = useState<string>('');
  const [exerciseHistory, setExerciseHistory] = useState<ExerciseHistorySummary[]>([]);
  const [loadingExerciseHistory, setLoadingExerciseHistory] = useState<boolean>(false);
  const [hasLoadedExerciseHistory, setHasLoadedExerciseHistory] = useState<boolean>(false);
  const [expandedExerciseKey, setExpandedExerciseKey] = useState<string | null>(null);

  const idsKey = (athleteIds || []).filter(Boolean).sort().join(',');
  const targetAthleteIds = useMemo(() => {
    return Array.from(new Set([athleteId, ...(athleteIds || [])].filter(Boolean)));
  }, [athleteId, idsKey]);

  const fetchPastSessions = useCallback(async () => {
    if (targetAthleteIds.length === 0) {
      setLoadingSessions(false);
      return;
    }

    setLoadingSessions(true);
    try {
      const primaryRes = await supabase
        .from('workout_sessions')
        .select(`
          id,
          start_time,
          end_time,
          rpe,
          notes,
          workout_id,
          status,
          skip_reason,
          skip_notes,
          coach_justified,
          coach_feedback,
          week_number,
          day_name,
          workouts ( title, total_weeks )
        `)
        .in('athlete_id', targetAthleteIds)
        .not('end_time', 'is', null)
        .order('end_time', { ascending: false });

      let sessionList: Record<string, unknown>[] = [];

      if (primaryRes.error) {
        const fallbackRes = await supabase
          .from('workout_sessions')
          .select(`
            id,
            start_time,
            end_time,
            rpe,
            notes,
            workout_id,
            status,
            week_number,
            day_name,
            workouts ( title, total_weeks )
          `)
          .in('athlete_id', targetAthleteIds)
          .not('end_time', 'is', null)
          .order('end_time', { ascending: false });

        if (fallbackRes.error) throw fallbackRes.error;
        sessionList = (fallbackRes.data || []) as Record<string, unknown>[];
      } else {
        sessionList = (primaryRes.data || []) as Record<string, unknown>[];
      }

      setPastSessions(mapSessions(sessionList as unknown as SessionRow[]));
    } catch (err) {
      console.warn('Errore lettura storico workout atleta:', err);
    } finally {
      setLoadingSessions(false);
    }
  }, [targetAthleteIds, mapSessions]);

  useEffect(() => {
    if (initialSessions && initialSessions.length > 0) {
      setPastSessions(mapSessions(initialSessions));
      setLoadingSessions(false);
    } else if (isHistoryOpen) {
      void fetchPastSessions();
    } else {
      setLoadingSessions(false);
    }
  }, [initialSessions, isHistoryOpen, fetchPastSessions, mapSessions]);

  useEffect(() => {
    if (pastSessions.length === 0 && (!initialSessions || initialSessions.length === 0)) {
      void fetchPastSessions();
    }

    const handleWorkoutCompleted = () => {
      setHasLoadedExerciseHistory(false);
      setTimeout(() => {
        void fetchPastSessions();
      }, 500);
    };

    window.addEventListener('athlete_workout_completed', handleWorkoutCompleted);
    window.addEventListener('athlete_workout_skipped', handleWorkoutCompleted);

    return () => {
      window.removeEventListener('athlete_workout_completed', handleWorkoutCompleted);
      window.removeEventListener('athlete_workout_skipped', handleWorkoutCompleted);
    };
  }, [fetchPastSessions, initialSessions, pastSessions.length]);

  const loadLogsForSession = async (sessionId: string) => {
    if (sessionLogsMap[sessionId] || loadingLogsId === sessionId) return;
    setLoadingLogsId(sessionId);
    try {
      const { data, error } = await supabase
        .from('exercise_logs')
        .select(`
          set_number,
          reps_completed,
          weight_kg,
          notes,
          workout_exercises ( name, week_number, day_name )
        `)
        .eq('session_id', sessionId)
        .order('set_number', { ascending: true });

      if (!error && data) {
        const exMap = new Map<
          string,
          { sets: { setNumber: number; reps: number; weightKg: number }[]; notesSet: Set<string> }
        >();
        (data as unknown as ExerciseLogQueryRow[]).forEach((log) => {
          const exName = log.workout_exercises?.name || 'Esercizio';
          if (!exMap.has(exName)) {
            exMap.set(exName, { sets: [], notesSet: new Set<string>() });
          }
          const entry = exMap.get(exName)!;
          entry.sets.push({
            setNumber: log.set_number,
            reps: log.reps_completed || 0,
            weightKg: log.weight_kg || 0,
          });
          if (log.notes) {
            const match = log.notes.match(/Feedback:\s*([^|]+)/i);
            if (match && match[1]) {
              entry.notesSet.add(match[1].trim());
            } else if (!log.notes.includes('RPE:') && !log.notes.includes('kg')) {
              entry.notesSet.add(log.notes.trim());
            } else {
              entry.notesSet.add(log.notes);
            }
          }
        });

        const exercises: PastSessionExercise[] = Array.from(exMap.entries()).map(
          ([name, { sets, notesSet }]) => ({
            name,
            sets: sets.sort((a, b) => a.setNumber - b.setNumber),
            notes: Array.from(notesSet).join(' • '),
          })
        );

        setSessionLogsMap((prev) => ({ ...prev, [sessionId]: exercises }));
      }
    } catch (err) {
      console.warn('Errore lazy-load logs sessione:', err);
    } finally {
      setLoadingLogsId(null);
    }
  };

  // Carica in un colpo solo lo storico carichi raggruppato per esercizio
  const loadExerciseHistory = useCallback(async () => {
    const completedSessions = pastSessions
      .filter((s) => s.status !== 'skipped')
      .slice(0, MAX_SESSIONS_FOR_EXERCISE_HISTORY);

    if (completedSessions.length === 0) {
      setExerciseHistory([]);
      setHasLoadedExerciseHistory(true);
      return;
    }

    setLoadingExerciseHistory(true);
    try {
      const sessionById = new Map<string, PastSession>();
      completedSessions.forEach((s) => sessionById.set(s.id, s));
      const sessionIds = completedSessions.map((s) => s.id);

      const allRows: ExerciseLogQueryRow[] = [];
      const CHUNK_SIZE = 20;
      const PAGE_SIZE = 1000;

      for (let i = 0; i < sessionIds.length; i += CHUNK_SIZE) {
        const chunk = sessionIds.slice(i, i + CHUNK_SIZE);
        let offset = 0;

        while (true) {
          const { data, error } = await supabase
            .from('exercise_logs')
            .select(`
              session_id,
              set_number,
              reps_completed,
              weight_kg,
              notes,
              workout_exercises ( name, week_number, day_name )
            `)
            .in('session_id', chunk)
            .order('set_number', { ascending: true })
            .range(offset, offset + PAGE_SIZE - 1);

          if (error || !data) break;
          allRows.push(...(data as unknown as ExerciseLogQueryRow[]));
          if (data.length < PAGE_SIZE) break;
          offset += PAGE_SIZE;
        }
      }

      // Mappa: exerciseKey -> { displayName, bySession: Map<sessionId, sets[]> }
      const byExercise = new Map<
        string,
        {
          name: string;
          bySession: Map<string, { setNumber: number; reps: number; weightKg: number }[]>;
        }
      >();

      for (const row of allRows) {
        const sId = typeof row.session_id === 'string' ? row.session_id : '';
        const session = sessionById.get(sId);
        const rawName = row.workout_exercises?.name?.trim();
        if (!session || !rawName) continue;

        const key = rawName.toLowerCase();
        let exEntry = byExercise.get(key);
        if (!exEntry) {
          exEntry = { name: rawName, bySession: new Map() };
          byExercise.set(key, exEntry);
        }

        let setsArr = exEntry.bySession.get(sId);
        if (!setsArr) {
          setsArr = [];
          exEntry.bySession.set(sId, setsArr);
        }
        setsArr.push({
          setNumber: row.set_number || setsArr.length + 1,
          reps: row.reps_completed || 0,
          weightKg: Number(row.weight_kg) || 0,
        });
      }

      const summaries: ExerciseHistorySummary[] = Array.from(byExercise.entries()).map(
        ([key, { name, bySession }]) => {
          const sessions: ExerciseHistorySessionEntry[] = Array.from(bySession.entries())
            .map(([sId, sets]) => {
              const s = sessionById.get(sId)!;
              const sortedSets = sets.sort((a, b) => a.setNumber - b.setNumber);
              const topWeightKg = sortedSets.reduce(
                (max, set) => Math.max(max, set.weightKg),
                0
              );
              return {
                sessionId: sId,
                date: s.date,
                dayName: s.dayName,
                weekNumber: s.weekNumber,
                sets: sortedSets,
                topWeightKg,
              };
            })
            .sort((a, b) => b.date.localeCompare(a.date));

          const latestTopWeightKg = sessions[0]?.topWeightKg || 0;
          const prevTopWeightKg = sessions[1]?.topWeightKg;
          const deltaVsPrevKg =
            sessions.length >= 2 && typeof prevTopWeightKg === 'number'
              ? Number((latestTopWeightKg - prevTopWeightKg).toFixed(1))
              : null;
          const bestWeightKg = sessions.reduce(
            (max, entry) => Math.max(max, entry.topWeightKg),
            0
          );

          return {
            key,
            name,
            latestDate: sessions[0]?.date || '',
            latestTopWeightKg,
            bestWeightKg,
            deltaVsPrevKg,
            sessions,
          };
        }
      );

      summaries.sort((a, b) => {
        const dateDiff = b.latestDate.localeCompare(a.latestDate);
        if (dateDiff !== 0) return dateDiff;
        return a.name.localeCompare(b.name, 'it');
      });

      setExerciseHistory(summaries);
      setHasLoadedExerciseHistory(true);
    } catch (err) {
      console.warn('Errore caricamento storico per esercizio:', err);
    } finally {
      setLoadingExerciseHistory(false);
    }
  }, [pastSessions]);

  useEffect(() => {
    if (
      isHistoryOpen &&
      viewMode === 'exercises' &&
      !hasLoadedExerciseHistory &&
      !loadingExerciseHistory &&
      pastSessions.length > 0
    ) {
      void loadExerciseHistory();
    }
  }, [
    isHistoryOpen,
    viewMode,
    hasLoadedExerciseHistory,
    loadingExerciseHistory,
    pastSessions.length,
    loadExerciseHistory,
  ]);

  // Determina quali sedute appartengono alla scheda attiva
  const { activeSessions, hasBothScopes } = useMemo(() => {
    const cleanedActiveTitle = cleanWorkoutTitle(activeWorkoutTitle).toLowerCase();
    const active = pastSessions.filter((s) => {
      const withinCycle = isSessionWithinAssignmentCycle(
        { end_time: s.date },
        activeAssignedDate
      );
      if (!withinCycle) return false;
      return (
        (Boolean(activeWorkoutId) && s.workoutId === activeWorkoutId) ||
        (Boolean(cleanedActiveTitle) && s.workoutTitle.toLowerCase() === cleanedActiveTitle)
      );
    });
    return {
      activeSessions: active,
      hasBothScopes: active.length > 0 && active.length < pastSessions.length,
    };
  }, [pastSessions, activeWorkoutId, activeWorkoutTitle, activeAssignedDate]);

  const filteredSessions = useMemo(() => {
    if (hasBothScopes && sessionScope === 'active') {
      return activeSessions;
    }
    return pastSessions;
  }, [hasBothScopes, sessionScope, activeSessions, pastSessions]);

  const visibleSessions = useMemo(
    () => filteredSessions.slice(0, visibleSessionsCount),
    [filteredSessions, visibleSessionsCount]
  );

  const filteredExercises = useMemo(() => {
    const q = exerciseSearch.trim().toLowerCase();
    if (!q) return exerciseHistory;
    return exerciseHistory.filter((ex) => ex.name.toLowerCase().includes(q));
  }, [exerciseHistory, exerciseSearch]);

  const handleToggleSession = (sessionId: string) => {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null);
    } else {
      setExpandedSessionId(sessionId);
      void loadLogsForSession(sessionId);
    }
  };

  if (pastSessions.length === 0 && !loadingSessions) {
    return null;
  }

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] shadow-sm space-y-4 transition-all">
      {/* Header Cliccabile */}
      <div
        onClick={() => setIsHistoryOpen((prev) => !prev)}
        className="flex items-center justify-between gap-3 cursor-pointer select-none group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 flex items-center justify-center text-[var(--color-primary)] shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
              Storico Allenamenti & Carichi
            </h3>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              {pastSessions.length}{' '}
              {pastSessions.length === 1 ? 'seduta registrata' : 'sedute registrate'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsHistoryOpen((prev) => !prev);
          }}
          className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
            isHistoryOpen
              ? 'bg-[var(--color-primary)]/15 text-amber-700 dark:text-[var(--color-primary)] border-[var(--color-primary)]/40'
              : 'bg-[var(--color-surface-strong)] hover:bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)]'
          }`}
        >
          <span>{isHistoryOpen ? 'Chiudi' : 'Apri'}</span>
          {isHistoryOpen ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Anteprima compatta quando chiuso */}
      {!isHistoryOpen && pastSessions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--color-border)] text-xs">
          <div className="flex items-center gap-2 text-[var(--color-text-muted)] min-w-0">
            <span className="font-bold text-[var(--color-text)] shrink-0">Ultima:</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--color-surface-strong)] border border-[var(--color-border)] font-semibold text-[var(--color-text)] truncate">
              <Dumbbell className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
              <span className="truncate">{pastSessions[0].dayName}</span>
              <span className="opacity-40">·</span>
              <span className="text-[var(--color-text-muted)] shrink-0">
                {formatDateShort(pastSessions[0].date)}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setViewMode('exercises');
              setIsHistoryOpen(true);
            }}
            className="text-xs font-bold text-amber-700 dark:text-[var(--color-primary)] hover:underline cursor-pointer shrink-0"
          >
            Cerca esercizio →
          </button>
        </div>
      )}

      {/* Contenuto Espanso a 2 Tab: Per Seduta / Per Esercizio */}
      {isHistoryOpen && (
        <div className="space-y-3.5 pt-3 border-t border-[var(--color-border)] animate-in fade-in duration-200">
          {/* Switcher pulito */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setViewMode('sessions')}
              className={`py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                viewMode === 'sessions'
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Per Seduta</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('exercises')}
              className={`py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                viewMode === 'exercises'
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Per Esercizio</span>
            </button>
          </div>

          {loadingSessions ? (
            <div className="py-8 text-center text-[var(--color-text-muted)] text-xs flex flex-col items-center gap-2">
              <div className="w-5 h-5 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
              <span>Caricamento storico…</span>
            </div>
          ) : viewMode === 'sessions' ? (
            /* ─── TAB 1: LISTA PIATTA PER SEDUTA (1 TAP) ─── */
            <div className="space-y-2.5">
              {hasBothScopes && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSessionScope('all');
                      setVisibleSessionsCount(INITIAL_VISIBLE_SESSIONS);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      sessionScope === 'all'
                        ? 'bg-[var(--color-panel)] border-amber-400/60 text-[var(--color-text)]'
                        : 'bg-transparent border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    Tutte ({pastSessions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSessionScope('active');
                      setVisibleSessionsCount(INITIAL_VISIBLE_SESSIONS);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      sessionScope === 'active'
                        ? 'bg-[var(--color-panel)] border-amber-400/60 text-[var(--color-text)]'
                        : 'bg-transparent border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    Scheda attuale ({activeSessions.length})
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {visibleSessions.map((session) => {
                  const isExpanded = expandedSessionId === session.id;
                  const isSkipped = session.status === 'skipped';

                  return (
                    <div
                      key={session.id}
                      className="rounded-xl bg-[var(--color-surface-strong)]/60 border border-[var(--color-border)] overflow-hidden transition-colors hover:border-amber-400/40"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSession(session.id)}
                        className="w-full p-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                              isSkipped
                                ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                                : 'bg-amber-400/10 border-amber-400/30 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {isSkipped ? (
                              <AlertCircle className="w-4 h-4" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs sm:text-sm font-black text-[var(--color-text)] truncate">
                                {session.dayName}
                              </span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--color-panel)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                                Sett. {session.weekNumber}
                              </span>
                              {isSkipped && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
                                  Saltata
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-[11px] text-[var(--color-text-muted)] mt-0.5">
                              <span>{formatDateShort(session.date)}</span>
                              {session.durationMinutes !== null && (
                                <>
                                  <span className="opacity-40">·</span>
                                  <span className="inline-flex items-center gap-0.5 font-semibold">
                                    <Clock className="w-3 h-3" />
                                    {session.durationMinutes} min
                                  </span>
                                </>
                              )}
                              {sessionScope === 'all' && hasBothScopes && (
                                <>
                                  <span className="opacity-40">·</span>
                                  <span className="truncate max-w-[160px]">{session.workoutTitle}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {session.rpe > 0 && !isSkipped && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[var(--color-panel)] border border-[var(--color-border)] text-[var(--color-text)]">
                              RPE {session.rpe}
                            </span>
                          )}
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-[var(--color-primary)]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[var(--color-text-muted)]" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 border-t border-[var(--color-border)] space-y-2 bg-[var(--color-panel)]">
                          {session.notes && (
                            <p className="text-[11px] text-[var(--color-text-muted)] italic">
                              &ldquo;{session.notes}&rdquo;
                            </p>
                          )}

                          {loadingLogsId === session.id ? (
                            <div className="py-3 text-center text-[var(--color-text-muted)] text-xs flex items-center justify-center gap-2">
                              <div className="w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
                              <span>Caricamento carichi…</span>
                            </div>
                          ) : (sessionLogsMap[session.id] || []).length === 0 ? (
                            <p className="text-xs text-[var(--color-text-muted)] italic py-1">
                              {isSkipped
                                ? `Sessione saltata: ${session.skipReason || 'Motivi personali'}`
                                : 'Nessun carico registrato per questa seduta.'}
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {(sessionLogsMap[session.id] || []).map((ex, idx) => (
                                <div
                                  key={`${ex.name}-${idx}`}
                                  className="p-2.5 rounded-lg bg-[var(--color-surface-strong)] border border-[var(--color-border)] space-y-1.5"
                                >
                                  <span className="text-xs font-bold text-[var(--color-text)] block">
                                    {ex.name}
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {ex.sets.map((set, setIdx) => (
                                      <span
                                        key={setIdx}
                                        className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-panel)] border border-[var(--color-border)] text-[var(--color-text)]"
                                      >
                                        {formatWeight(set.weightKg)}kg × {set.reps}
                                      </span>
                                    ))}
                                  </div>
                                  {ex.notes && (
                                    <p className="text-[11px] text-[var(--color-text-muted)]">
                                      Note: {ex.notes}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {filteredSessions.length > visibleSessionsCount && (
                <button
                  type="button"
                  onClick={() => setVisibleSessionsCount((c) => c + 10)}
                  className="w-full py-2 rounded-xl bg-[var(--color-surface-strong)] hover:bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)] transition-colors cursor-pointer"
                >
                  Mostra altre ({filteredSessions.length - visibleSessionsCount})
                </button>
              )}
            </div>
          ) : (
            /* ─── TAB 2: CERCA E CONFRONTA PER ESERCIZIO ─── */
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={exerciseSearch}
                  onChange={(e) => setExerciseSearch(e.target.value)}
                  placeholder="Cerca esercizio (es. Panca, Squat, Rematore)…"
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-amber-400"
                />
                {exerciseSearch && (
                  <button
                    type="button"
                    onClick={() => setExerciseSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                    aria-label="Cancella ricerca"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {loadingExerciseHistory ? (
                <div className="py-8 text-center text-[var(--color-text-muted)] text-xs flex flex-col items-center gap-2">
                  <div className="w-5 h-5 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
                  <span>Raccolta carichi per esercizio…</span>
                </div>
              ) : filteredExercises.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                  {exerciseSearch.trim()
                    ? 'Nessun esercizio trovato con questo nome.'
                    : 'Nessun carico registrato nelle sedute recenti.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredExercises.map((ex) => {
                    const isExpanded = expandedExerciseKey === ex.key;

                    return (
                      <div
                        key={ex.key}
                        className="rounded-xl bg-[var(--color-surface-strong)]/60 border border-[var(--color-border)] overflow-hidden transition-colors hover:border-amber-400/40"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedExerciseKey((prev) => (prev === ex.key ? null : ex.key))
                          }
                          className="w-full p-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="text-xs sm:text-sm font-black text-[var(--color-text)] block truncate">
                              {ex.name}
                            </span>
                            <div className="flex items-center gap-2 text-[11px] text-[var(--color-text-muted)] mt-0.5 flex-wrap">
                              <span>
                                {ex.sessions.length}{' '}
                                {ex.sessions.length === 1 ? 'seduta' : 'sedute'}
                              </span>
                              <span className="opacity-40">·</span>
                              <span>Max {formatWeight(ex.bestWeightKg)} kg</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <span className="text-xs sm:text-sm font-mono font-black text-amber-700 dark:text-amber-400 block leading-tight">
                                {formatWeight(ex.latestTopWeightKg)} kg
                              </span>
                              {ex.deltaVsPrevKg !== null && (
                                <span
                                  className={`text-[10px] font-bold inline-flex items-center gap-0.5 ${
                                    ex.deltaVsPrevKg > 0
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : ex.deltaVsPrevKg < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-[var(--color-text-muted)]'
                                  }`}
                                >
                                  {ex.deltaVsPrevKg > 0 ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : ex.deltaVsPrevKg < 0 ? (
                                    <TrendingDown className="w-3 h-3" />
                                  ) : (
                                    <Minus className="w-3 h-3" />
                                  )}
                                  {ex.deltaVsPrevKg > 0 ? '+' : ''}
                                  {formatWeight(ex.deltaVsPrevKg)} kg
                                </span>
                              )}
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-[var(--color-primary)]" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[var(--color-text-muted)]" />
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-3 pb-3 pt-2 border-t border-[var(--color-border)] bg-[var(--color-panel)] space-y-2">
                            {ex.sessions.map((entry, idx) => {
                              const prevEntry = ex.sessions[idx + 1];
                              const stepDelta = prevEntry
                                ? Number((entry.topWeightKg - prevEntry.topWeightKg).toFixed(1))
                                : null;

                              return (
                                <div
                                  key={entry.sessionId}
                                  className="p-2.5 rounded-lg bg-[var(--color-surface-strong)] border border-[var(--color-border)] space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-bold text-[var(--color-text)]">
                                      {formatDateShort(entry.date)}
                                      <span className="font-medium text-[var(--color-text-muted)]">
                                        {' '}· Sett. {entry.weekNumber}
                                      </span>
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0 font-mono font-bold">
                                      <span className="text-[var(--color-text)]">
                                        Max {formatWeight(entry.topWeightKg)} kg
                                      </span>
                                      {stepDelta !== null && stepDelta !== 0 && (
                                        <span
                                          className={
                                            stepDelta > 0
                                              ? 'text-amber-700 dark:text-amber-400'
                                              : 'text-rose-600 dark:text-rose-400'
                                          }
                                        >
                                          ({stepDelta > 0 ? '+' : ''}
                                          {formatWeight(stepDelta)})
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {entry.sets.map((set, setIdx) => (
                                      <span
                                        key={setIdx}
                                        className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-panel)] border border-[var(--color-border)] text-[var(--color-text)]"
                                      >
                                        {formatWeight(set.weightKg)}kg × {set.reps}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
