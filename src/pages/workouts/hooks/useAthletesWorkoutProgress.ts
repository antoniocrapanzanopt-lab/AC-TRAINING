import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../../../lib/supabase';
import { Athlete } from '../../../types';
import { AthleteAssignedWorkout } from '../../../types/workout';
import {
  isCompletedSession,
  isSessionWithinAssignmentCycle,
  normalizeDayName,
  matchDayNames,
} from '../../../services/workoutProgressService';

export type AthleteProgramStatus =
  | 'completed'
  | 'near_end'
  | 'in_progress'
  | 'just_started'
  | 'not_started'
  | 'no_workout'
  | 'data_error';

export interface AthleteProgressDetail {
  athleteId: string;
  workoutId?: string;
  workoutTitle?: string;
  totalWeeks: number;
  hasActiveWorkout: boolean;
  status: 'loading' | 'success' | 'error';
  errorMessage?: string;
  completedSessions: number;
  plannedSessions: number;
  progressPercentage: number;
  lastWorkoutDateIso: string | null;
  lastWorkoutLabel: string;
  nextSessionLabel: string;
  daysSinceLastWorkout: number | null;
  programStatus: AthleteProgramStatus;
  programStatusLabel: string;
  orderedDays?: string[];
  daysPerWeek?: number;
}

interface WorkoutExerciseRow {
  workout_id: string;
  week_number?: number | null;
  day_name?: string | null;
  order_index?: number | null;
}

interface WorkoutSessionRow {
  id: string;
  athlete_id: string;
  workout_id?: string | null;
  week_number?: number | null;
  day_name?: string | null;
  status?: string | null;
  start_time?: string | null;
  end_time?: string | null;
}

interface FastProgressRpcPayload {
  days_by_workout?: Record<string, string[]>;
  sessions?: WorkoutSessionRow[];
}

// ─── CACHE IN-MEMORY STALE-WHILE-REVALIDATE (SOPRAVVIVE AI CAMBI TAB) ───────
const progressCacheByAthlete = new Map<string, AthleteProgressDetail>();
let lastFetchedSignature = '';
let lastFetchedAtMs = 0;
const STALE_TTL_MS = 45_000;

// Rilevamento sessione RPC turbo (evita errori 404 ripetuti se la migration SQL non è ancora stata eseguita)
let isFastRpcAvailable: boolean | null = null;

function isRpcMissingError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

/**
 * Calcola data relativa in stile italiano: "oggi", "ieri", "X giorni fa", oppure data breve.
 */
function formatRelativeWorkoutDate(dateIso: string): string {
  const date = new Date(dateIso);
  const now = new Date();

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sessionDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((todayStart - sessionDayStart) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return 'oggi';
  if (diffDays === 1) return 'ieri';
  if (diffDays >= 2 && diffDays <= 6) return `${diffDays} giorni fa`;

  return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

function buildCachedInitialMap(athletes: Athlete[]): Map<string, AthleteProgressDetail> {
  const map = new Map<string, AthleteProgressDetail>();
  for (const ath of athletes) {
    const cached = progressCacheByAthlete.get(ath.id);
    if (cached && cached.status === 'success') {
      map.set(ath.id, cached);
    }
  }
  return map;
}

export function useAthletesWorkoutProgress(
  athletes: Athlete[],
  allAssignedWorkouts: AthleteAssignedWorkout[]
) {
  const [progressMap, setProgressMap] = useState<Map<string, AthleteProgressDetail>>(() =>
    buildCachedInitialMap(athletes)
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => athletes.length > 0 && buildCachedInitialMap(athletes).size === 0
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  const retry = useCallback(() => {
    lastFetchedAtMs = 0;
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  // Firma deterministica dei soli input rilevanti: evita ri-lanci a cascata su re-render intermedi
  const { activeAssignmentsMap, workoutIdsArray, athleteIdsArray, querySignature } = useMemo(() => {
    const assignmentsMap = new Map<string, AthleteAssignedWorkout>();
    const targetWorkoutIds = new Set<string>();
    const allTargetAthleteIds = new Set<string>();
    const sigParts: string[] = [];

    for (const ath of athletes) {
      allTargetAthleteIds.add(ath.id);
      if (ath.auth_user_id) {
        allTargetAthleteIds.add(ath.auth_user_id);
      }

      const assignment = allAssignedWorkouts.find(
        (a) =>
          (a.athlete_id === ath.id || (ath.auth_user_id && a.athlete_id === ath.auth_user_id)) &&
          a.is_active &&
          a.workout != null
      );

      if (assignment && assignment.workout) {
        assignmentsMap.set(ath.id, assignment);
        if (assignment.workout.id) targetWorkoutIds.add(assignment.workout.id);
        if (assignment.workout.parent_template_id) {
          targetWorkoutIds.add(assignment.workout.parent_template_id);
        }
        sigParts.push(
          `${ath.id}:${assignment.workout.id}:${assignment.workout.parent_template_id || ''}:${assignment.assigned_date || assignment.start_date || ''}:${assignment.workout.total_weeks || 4}`
        );
      } else {
        sigParts.push(`${ath.id}:none`);
      }
    }

    sigParts.sort();

    return {
      activeAssignmentsMap: assignmentsMap,
      workoutIdsArray: Array.from(targetWorkoutIds),
      athleteIdsArray: Array.from(allTargetAthleteIds),
      querySignature: sigParts.join('|'),
    };
  }, [athletes, allAssignedWorkouts]);

  // Ref per evitare chiusure stantie senza far ripartire l'effetto su cambi di riferimento array
  const latestDataRef = useRef({ athletes, activeAssignmentsMap, workoutIdsArray, athleteIdsArray });
  latestDataRef.current = { athletes, activeAssignmentsMap, workoutIdsArray, athleteIdsArray };

  useEffect(() => {
    let isMounted = true;

    async function fetchProgressData() {
      const {
        athletes: currentAthletes,
        activeAssignmentsMap: currentAssignments,
        workoutIdsArray: currentWorkoutIds,
        athleteIdsArray: currentAthleteIds,
      } = latestDataRef.current;

      if (currentAthletes.length === 0) {
        setProgressMap(new Map());
        setIsLoading(false);
        return;
      }

      // Se abbiamo già la stessa firma fresca in cache (< 45s) e non è un retry manuale, usa subito la cache!
      const now = Date.now();
      const cachedNow = buildCachedInitialMap(currentAthletes);
      if (
        refreshTrigger === 0 &&
        querySignature === lastFetchedSignature &&
        now - lastFetchedAtMs < STALE_TTL_MS &&
        cachedNow.size === currentAthletes.length
      ) {
        setProgressMap(cachedNow);
        setIsLoading(false);
        return;
      }

      setError(null);

      // Mostra subito eventuali dati cached (stale-while-revalidate), mettendo in "loading" SOLO chi non è in cache
      if (cachedNow.size > 0) {
        setProgressMap((prev) => {
          const merged = new Map(prev);
          cachedNow.forEach((val, key) => merged.set(key, val));
          return merged;
        });
      } else {
        setIsLoading(true);
        const initialMap = new Map<string, AthleteProgressDetail>();
        currentAthletes.forEach((ath) => {
          const hasActive = currentAssignments.has(ath.id);
          initialMap.set(ath.id, {
            athleteId: ath.id,
            totalWeeks: Number(currentAssignments.get(ath.id)?.workout?.total_weeks) || 4,
            hasActiveWorkout: hasActive,
            status: hasActive ? 'loading' : 'success',
            completedSessions: 0,
            plannedSessions: 0,
            progressPercentage: 0,
            lastWorkoutDateIso: null,
            lastWorkoutLabel: hasActive ? 'Verifica in corso…' : 'Nessun allenamento registrato',
            nextSessionLabel: hasActive ? 'Verifica in corso…' : 'Nessun avanzamento disponibile',
            daysSinceLastWorkout: null,
            programStatus: hasActive ? 'not_started' : 'no_workout',
            programStatusLabel: hasActive ? 'Verifica in corso…' : 'Nessuna scheda attiva',
          });
        });
        setProgressMap(initialMap);
      }

      try {
        if (currentWorkoutIds.length === 0 || currentAthleteIds.length === 0) {
          if (!isMounted) return;
          const emptyMap = new Map<string, AthleteProgressDetail>();
          currentAthletes.forEach((ath) => {
            const detail: AthleteProgressDetail = {
              athleteId: ath.id,
              totalWeeks: 0,
              hasActiveWorkout: false,
              status: 'success',
              completedSessions: 0,
              plannedSessions: 0,
              progressPercentage: 0,
              lastWorkoutDateIso: null,
              lastWorkoutLabel: 'Nessun allenamento registrato',
              nextSessionLabel: 'Nessun avanzamento disponibile',
              daysSinceLastWorkout: null,
              programStatus: 'no_workout',
              programStatusLabel: 'Nessuna scheda attiva',
            };
            emptyMap.set(ath.id, detail);
            progressCacheByAthlete.set(ath.id, detail);
          });
          lastFetchedSignature = querySignature;
          lastFetchedAtMs = Date.now();
          setProgressMap(emptyMap);
          setIsLoading(false);
          return;
        }

        // 1. Tenta prima la RPC ultra-veloce in Postgres (1 round-trip, ~25ms)
        let daysByWorkout = new Map<string, string[]>();
        let sessionsData: WorkoutSessionRow[] = [];
        let loadedViaRpc = false;

        if (isFastRpcAvailable !== false) {
          const rpcRes = await supabase.rpc('get_coach_athletes_workout_progress', {
            p_workout_ids: currentWorkoutIds,
            p_athlete_ids: currentAthleteIds,
          });

          if (!rpcRes.error && rpcRes.data) {
            isFastRpcAvailable = true;
            loadedViaRpc = true;
            const payload = rpcRes.data as FastProgressRpcPayload;
            const rawDaysObj = payload.days_by_workout || {};
            Object.entries(rawDaysObj).forEach(([wid, days]) => {
              if (Array.isArray(days)) {
                daysByWorkout.set(wid, days);
              }
            });
            sessionsData = Array.isArray(payload.sessions) ? payload.sessions : [];
          } else if (isRpcMissingError(rpcRes.error)) {
            isFastRpcAvailable = false;
          }
        }

        // 2. Fallback snello e ottimizzato (solo week_number = 1 + sessioni filtrate sui soli workout attivi!)
        if (!loadedViaRpc) {
          const [exercisesW1Res, sessionsRes] = await Promise.all([
            supabase
              .from('workout_exercises')
              .select('workout_id, week_number, day_name, order_index')
              .in('workout_id', currentWorkoutIds)
              .eq('week_number', 1)
              .order('order_index', { ascending: true }),
            supabase
              .from('workout_sessions')
              .select('id, athlete_id, workout_id, week_number, day_name, status, start_time, end_time')
              .in('athlete_id', currentAthleteIds)
              .in('workout_id', currentWorkoutIds)
              .not('end_time', 'is', null)
              .order('end_time', { ascending: false })
              .limit(1000),
          ]);

          if (exercisesW1Res.error) {
            throw new Error(`Errore caricamento esercizi: ${exercisesW1Res.error.message}`);
          }
          if (sessionsRes.error) {
            throw new Error(`Errore caricamento sessioni: ${sessionsRes.error.message}`);
          }

          const w1Rows = (exercisesW1Res.data || []) as WorkoutExerciseRow[];
          w1Rows.forEach((ex) => {
            const d = (ex.day_name || '').trim();
            if (!d) return;
            const list = daysByWorkout.get(ex.workout_id) || [];
            if (!list.includes(d)) list.push(d);
            daysByWorkout.set(ex.workout_id, list);
          });

          // Eventuale fallback mirato SOLO per workout senza righe in settimana 1 (es. schede iniziate da W2)
          const missingWorkouts = currentWorkoutIds.filter((wid) => !daysByWorkout.has(wid));
          if (missingWorkouts.length > 0 && missingWorkouts.length <= 20) {
            const extraRes = await supabase
              .from('workout_exercises')
              .select('workout_id, week_number, day_name, order_index')
              .in('workout_id', missingWorkouts)
              .order('week_number', { ascending: true })
              .order('order_index', { ascending: true })
              .limit(500);

            if (!extraRes.error && extraRes.data) {
              (extraRes.data as WorkoutExerciseRow[]).forEach((ex) => {
                const d = (ex.day_name || '').trim();
                if (!d) return;
                const list = daysByWorkout.get(ex.workout_id) || [];
                if (!list.includes(d)) list.push(d);
                daysByWorkout.set(ex.workout_id, list);
              });
            }
          }

          sessionsData = (sessionsRes.data || []) as WorkoutSessionRow[];
        }

        if (!isMounted) return;

        // Raggruppa sessioni per athlete_id
        const sessionsByAthlete = new Map<string, WorkoutSessionRow[]>();
        sessionsData.forEach((sess) => {
          const list = sessionsByAthlete.get(sess.athlete_id) || [];
          list.push(sess);
          sessionsByAthlete.set(sess.athlete_id, list);
        });

        // 3. Elaborazione puntuale per ogni atleta
        const resultMap = new Map<string, AthleteProgressDetail>();

        currentAthletes.forEach((ath) => {
          const activeAssignment = currentAssignments.get(ath.id);

          if (!activeAssignment || !activeAssignment.workout) {
            const detail: AthleteProgressDetail = {
              athleteId: ath.id,
              totalWeeks: 0,
              hasActiveWorkout: false,
              status: 'success',
              completedSessions: 0,
              plannedSessions: 0,
              progressPercentage: 0,
              lastWorkoutDateIso: null,
              lastWorkoutLabel: 'Nessun allenamento registrato',
              nextSessionLabel: 'Nessun avanzamento disponibile',
              daysSinceLastWorkout: null,
              programStatus: 'no_workout',
              programStatusLabel: 'Nessuna scheda attiva',
            };
            resultMap.set(ath.id, detail);
            progressCacheByAthlete.set(ath.id, detail);
            return;
          }

          const workout = activeAssignment.workout;
          const workoutId = workout.id;
          const parentTemplateId = workout.parent_template_id;
          const activeAssignedDate = activeAssignment.assigned_date || activeAssignment.start_date || null;
          const totalWeeks = Math.max(1, Number(workout.total_weeks) || 4);

          const orderedDays =
            daysByWorkout.get(workoutId) ||
            (parentTemplateId ? daysByWorkout.get(parentTemplateId) : undefined) ||
            [];

          const hasRealPlannedData = orderedDays.length > 0;
          const plannedSessions = hasRealPlannedData
            ? Math.max(1, totalWeeks * orderedDays.length)
            : Math.max(1, totalWeeks * 3);

          const athSessions = [
            ...(sessionsByAthlete.get(ath.id) || []),
            ...(ath.auth_user_id ? sessionsByAthlete.get(ath.auth_user_id) || [] : []),
          ];

          const uniqueCompletedKeys = new Set<string>();
          const matchedCompletedSessions: WorkoutSessionRow[] = [];

          athSessions.forEach((s) => {
            const isMatch =
              s.workout_id === workoutId ||
              (parentTemplateId && s.workout_id === parentTemplateId);
            if (!isMatch) return;
            if (!isCompletedSession(s)) return;
            if (!isSessionWithinAssignmentCycle(s, activeAssignedDate)) return;

            const w = Number(s.week_number);
            const rawD = (s.day_name || '').trim();
            const normD = normalizeDayName(rawD);
            if (w > 0 && normD) {
              const matchedPlannedDay = orderedDays.find((d) => matchDayNames(d, rawD));
              const canonicalDay = matchedPlannedDay || rawD;
              const normCanonical = normalizeDayName(canonicalDay);
              uniqueCompletedKeys.add(`${w}-${normCanonical}`);
              matchedCompletedSessions.push(s);
            }
          });

          let plannedCompletedCount = 0;
          if (orderedDays.length > 0 && totalWeeks > 0) {
            for (let w = 1; w <= totalWeeks; w++) {
              for (const day of orderedDays) {
                const normD = normalizeDayName(day);
                if (uniqueCompletedKeys.has(`${w}-${normD}`)) {
                  plannedCompletedCount++;
                }
              }
            }
          }
          const completedSessions =
            orderedDays.length > 0 && totalWeeks > 0
              ? plannedCompletedCount
              : Math.min(plannedSessions, uniqueCompletedKeys.size);

          const progressPercentage: number = (() => {
            if (plannedSessions <= 0) return 0;
            const raw = Math.round((completedSessions / plannedSessions) * 100);
            if (completedSessions < plannedSessions) {
              return Math.min(99, raw);
            }
            return 100;
          })();

          matchedCompletedSessions.sort((a, b) => {
            const timeA = new Date(a.end_time || a.start_time || 0).getTime();
            const timeB = new Date(b.end_time || b.start_time || 0).getTime();
            return timeB - timeA;
          });

          const lastSession = matchedCompletedSessions[0] || null;
          let lastWorkoutDateIso: string | null = null;
          let lastWorkoutLabel = 'Nessuno';

          if (lastSession) {
            lastWorkoutDateIso = lastSession.end_time || lastSession.start_time || null;
            if (lastWorkoutDateIso) {
              lastWorkoutLabel = formatRelativeWorkoutDate(lastWorkoutDateIso);
            }
          }

          let nextSessionLabel = 'Non definita';
          if (orderedDays.length > 0 && totalWeeks > 0) {
            let found = false;
            for (let w = 1; w <= totalWeeks; w++) {
              for (const day of orderedDays) {
                const normD = normalizeDayName(day);
                if (!uniqueCompletedKeys.has(`${w}-${normD}`)) {
                  nextSessionLabel = `Settimana ${w} · ${day}`;
                  found = true;
                  break;
                }
              }
              if (found) break;
            }
            if (!found) {
              if (completedSessions >= plannedSessions && plannedSessions > 0) {
                nextSessionLabel = 'Programma completato';
              } else {
                nextSessionLabel = `Settimana ${totalWeeks} · ${orderedDays[orderedDays.length - 1]}`;
              }
            }
          } else if (orderedDays.length > 0) {
            nextSessionLabel = `Settimana 1 · ${orderedDays[0]}`;
          }

          let daysSinceLastWorkout: number | null = null;
          if (lastWorkoutDateIso) {
            const date = new Date(lastWorkoutDateIso);
            const nowDt = new Date();
            const todayStart = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate()).getTime();
            const sessionDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
            daysSinceLastWorkout = Math.max(0, Math.round((todayStart - sessionDayStart) / (1000 * 60 * 60 * 24)));
          }

          let programStatus: AthleteProgramStatus = 'in_progress';
          let programStatusLabel = 'Programma in corso';

          if (!hasRealPlannedData) {
            programStatus = 'in_progress';
            programStatusLabel =
              completedSessions > 0
                ? 'Avanzamento parziale (dati struttura non disponibili)'
                : 'Non iniziato';
          } else if (completedSessions === 0) {
            programStatus = 'not_started';
            programStatusLabel = 'Non iniziato';
          } else if (completedSessions > plannedSessions) {
            programStatus = 'data_error';
            programStatusLabel = `Dati da verificare (${completedSessions}/${plannedSessions})`;
          } else if (completedSessions === plannedSessions) {
            programStatus = 'completed';
            programStatusLabel = 'Programma completato';
          } else if (progressPercentage >= 75) {
            programStatus = 'near_end';
            programStatusLabel = 'Fine programma vicina';
          } else if (progressPercentage >= 25) {
            programStatus = 'in_progress';
            programStatusLabel = 'Programma in corso';
          } else {
            programStatus = 'just_started';
            programStatusLabel = 'Appena iniziato';
          }

          const detail: AthleteProgressDetail = {
            athleteId: ath.id,
            workoutId,
            workoutTitle: workout.title,
            totalWeeks,
            hasActiveWorkout: true,
            status: 'success',
            completedSessions,
            plannedSessions,
            progressPercentage,
            lastWorkoutDateIso,
            lastWorkoutLabel,
            nextSessionLabel,
            daysSinceLastWorkout,
            programStatus,
            programStatusLabel,
            orderedDays,
            daysPerWeek:
              orderedDays.length || (totalWeeks > 0 ? Math.round(plannedSessions / totalWeeks) : 3),
          };

          resultMap.set(ath.id, detail);
          progressCacheByAthlete.set(ath.id, detail);
        });

        lastFetchedSignature = querySignature;
        lastFetchedAtMs = Date.now();
        setProgressMap(resultMap);
        setIsLoading(false);
      } catch (err: unknown) {
        if (!isMounted) return;
        const msg = err instanceof Error ? err.message : 'Errore sconosciuto nel caricamento dati';
        console.error('[useAthletesWorkoutProgress] Errore:', msg);
        setError(msg);

        // Mantieni i dati in cache se presenti; imposta 'error' solo per chi non era cached
        const errMap = new Map<string, AthleteProgressDetail>();
        currentAthletes.forEach((ath) => {
          const cached = progressCacheByAthlete.get(ath.id);
          if (cached && cached.status === 'success') {
            errMap.set(ath.id, cached);
          } else {
            errMap.set(ath.id, {
              athleteId: ath.id,
              totalWeeks: 0,
              hasActiveWorkout: currentAssignments.has(ath.id),
              status: 'error',
              errorMessage: msg,
              completedSessions: 0,
              plannedSessions: 0,
              progressPercentage: 0,
              lastWorkoutDateIso: null,
              lastWorkoutLabel: 'Non disponibile',
              nextSessionLabel: 'Non disponibile',
              daysSinceLastWorkout: null,
              programStatus: 'not_started',
              programStatusLabel: 'Non disponibile',
            });
          }
        });
        setProgressMap(errMap);
        setIsLoading(false);
      }
    }

    void fetchProgressData();

    return () => {
      isMounted = false;
    };
  }, [querySignature, refreshTrigger]);

  return {
    progressMap,
    isLoading,
    error,
    retry,
  };
}
