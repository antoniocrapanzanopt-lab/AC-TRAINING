import React, { useMemo, useState } from 'react';
import { X, History, Dumbbell, Award, Calendar, Zap, TrendingUp } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { PreviousExerciseHistory, PastSessionHistoryEntry, isRampingOrMavProtocol } from '../../utils/workoutHistoryResolver';

interface ExerciseHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  exerciseName: string;
  history?: PreviousExerciseHistory;
  currentWorkoutId?: string;
  onApplySessionLoads?: (session: PastSessionHistoryEntry) => void;
}

type HistoryFilter = 'all' | 'current_workout' | 'last_30_days';

const INITIAL_VISIBLE_CARDS = 4;

export const ExerciseHistoryModal: React.FC<ExerciseHistoryModalProps> = ({
  isOpen,
  onClose,
  exerciseName,
  history,
  currentWorkoutId,
  onApplySessionLoads,
}) => {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [showAllSessions, setShowAllSessions] = useState(false);

  const pastSessions = history?.allPastSessions || [];

  const hasCurrentWorkoutSessions = useMemo(
    () => Boolean(currentWorkoutId && pastSessions.some((s) => s.workoutId === currentWorkoutId)),
    [currentWorkoutId, pastSessions]
  );

  const hasOlderWorkoutSessions = useMemo(
    () => Boolean(currentWorkoutId && pastSessions.some((s) => s.workoutId !== currentWorkoutId)),
    [currentWorkoutId, pastSessions]
  );

  const filteredSessions = useMemo(() => {
    if (filter === 'current_workout' && currentWorkoutId) {
      return pastSessions.filter((s) => s.workoutId === currentWorkoutId);
    }
    if (filter === 'last_30_days') {
      const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
      return pastSessions.filter((s) => {
        const ts = new Date(s.sessionDate).getTime();
        return Number.isFinite(ts) && ts >= cutoffMs;
      });
    }
    return pastSessions;
  }, [filter, currentWorkoutId, pastSessions]);

  const chartData = useMemo(() => {
    return [...filteredSessions]
      .sort((a, b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime())
      .map((sess) => {
        const sortedSets = [...sess.sets].sort((a, b) => a.setNumber - b.setNumber);
        const maxKg = sortedSets.reduce((m, s) => Math.max(m, s.weightKg || 0), 0);
        const totalReps = sortedSets.reduce((sum, s) => sum + (s.reps || 0), 0);
        const weightsSet = new Set(sortedSets.map((s) => s.weightKg || 0));
        const repsDetail =
          weightsSet.size <= 1
            ? sortedSets.map((s) => s.reps || 0).join(' - ')
            : sortedSets.map((s) => `${s.weightKg || 0}×${s.reps || 0}`).join(' · ');
        return {
          label: sess.formattedDate,
          week: sess.weekNumber ? `S${sess.weekNumber}` : '',
          maxKg,
          totalReps,
          repsDetail,
        };
      })
      .filter((pt) => pt.maxKg > 0 || pt.totalReps > 0);
  }, [filteredSessions]);

  const visibleSessions = useMemo(() => {
    if (showAllSessions) return filteredSessions;
    return filteredSessions.slice(0, INITIAL_VISIBLE_CARDS);
  }, [filteredSessions, showAllSessions]);

  if (!isOpen) return null;

  // Calcolo miglior carico mai registrato su questo esercizio
  let maxWeightKg = 0;
  let maxRepsAtMaxWeight = 0;

  pastSessions.forEach((sess) => {
    sess.sets.forEach((s) => {
      const w = s.weightKg || 0;
      const r = s.reps || 0;
      if (w > maxWeightKg || (w === maxWeightKg && r > maxRepsAtMaxWeight)) {
        maxWeightKg = w;
        maxRepsAtMaxWeight = r;
      }
    });
  });

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 font-sans">
      <div className="bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header Modal */}
        <div className="p-4 sm:p-5 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface)] gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                Storico carichi precedenti
              </span>
              <h3 className="text-base sm:text-lg font-black text-[var(--color-text)] break-words line-clamp-2 leading-snug">
                {exerciseName}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] w-11 h-11 text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-strong)] rounded-2xl transition-all active:scale-95 flex items-center justify-center cursor-pointer shrink-0"
            title="Chiudi"
            aria-label="Chiudi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overview KPI / Record Badge + Filtri rapidi */}
        {pastSessions.length > 0 && (
          <div className="px-4 sm:px-5 pt-4 space-y-2.5">
            {maxWeightKg > 0 && (
              <div className="p-3.5 rounded-2xl bg-[var(--color-surface-strong)] border border-amber-500/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Award className="w-5 h-5 text-amber-500 shrink-0" />
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">Miglior carico storico</span>
                    <span className="text-sm font-black text-[var(--color-text)]">
                      {maxWeightKg} kg <span className="text-xs font-normal text-[var(--color-text-muted)]">× {maxRepsAtMaxWeight} reps</span>
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-[10px] font-black shrink-0">
                  {pastSessions.length} {pastSessions.length === 1 ? 'seduta' : 'sedute'}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  filter === 'all'
                    ? 'bg-amber-400 text-zinc-950 border-amber-400 font-black'
                    : 'bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                Tutte ({pastSessions.length})
              </button>
              {hasCurrentWorkoutSessions && hasOlderWorkoutSessions && (
                <button
                  type="button"
                  onClick={() => setFilter('current_workout')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    filter === 'current_workout'
                      ? 'bg-amber-400 text-zinc-950 border-amber-400 font-black'
                      : 'bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  Questa scheda
                </button>
              )}
              <button
                type="button"
                onClick={() => setFilter('last_30_days')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  filter === 'last_30_days'
                    ? 'bg-amber-400 text-zinc-950 border-amber-400 font-black'
                    : 'bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                Ultimi 30 gg
              </button>
            </div>
          </div>
        )}

        {/* Sessions List + Grafico andamento */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1 bg-[var(--color-bg)]">
          {/* Grafico compatto progressione kg & ripetizioni */}
          {chartData.length >= 2 && (
            <div className="p-3.5 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-border)] space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--color-text)]">
                  <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
                  <span>Andamento kg & ripetizioni</span>
                </span>
                <div className="inline-flex items-center gap-3 text-[10px] font-bold text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span>kg</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-zinc-400 dark:bg-zinc-200" />
                    <span>reps tot.</span>
                  </span>
                </div>
              </div>

              <div className="h-[160px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 6, right: -12, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="exerciseLoadGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#facc15" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#facc15" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" opacity={0.35} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#a1a1aa', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      yAxisId="kg"
                      tick={{ fill: '#facc15', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      domain={['dataMin - 2', 'dataMax + 2']}
                    />
                    <YAxis
                      yAxisId="reps"
                      orientation="right"
                      tick={{ fill: '#a1a1aa', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      domain={[0, 'dataMax + 2']}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const point = payload[0]?.payload as {
                          label: string;
                          week: string;
                          maxKg: number;
                          totalReps: number;
                          repsDetail: string;
                        } | undefined;
                        if (!point) return null;
                        return (
                          <div className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 shadow-xl text-xs space-y-1">
                            <p className="font-black text-amber-400">
                              {point.label}{point.week ? ` · ${point.week}` : ''}
                            </p>
                            <p className="text-zinc-200 font-semibold">
                              Carico max: <strong className="text-amber-300 font-mono">{point.maxKg} kg</strong>
                            </p>
                            <p className="text-zinc-200 font-semibold">
                              Reps totali: <strong className="text-white font-mono">{point.totalReps}</strong>
                            </p>
                            {point.repsDetail && (
                              <p className="text-zinc-400 font-mono text-[11px] pt-0.5 border-t border-zinc-800">
                                Serie: {point.repsDetail}
                              </p>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Area
                      yAxisId="kg"
                      type="monotone"
                      dataKey="maxKg"
                      stroke="#facc15"
                      strokeWidth={2.5}
                      fill="url(#exerciseLoadGrad)"
                      dot={{ r: 3.5, fill: '#facc15', stroke: '#09090b', strokeWidth: 1.5 }}
                      activeDot={{ r: 5, fill: '#facc15', stroke: '#ffffff', strokeWidth: 1.5 }}
                    />
                    <Line
                      yAxisId="reps"
                      type="monotone"
                      dataKey="totalReps"
                      stroke="#e4e4e7"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      dot={{ r: 3, fill: '#e4e4e7', stroke: '#09090b', strokeWidth: 1 }}
                      activeDot={{ r: 4.5, fill: '#ffffff', stroke: '#09090b', strokeWidth: 1.5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {filteredSessions.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Dumbbell className="w-10 h-10 text-[var(--color-text-muted)] mx-auto" />
              <p className="text-sm font-bold text-[var(--color-text)]">
                {pastSessions.length === 0
                  ? 'Nessuna sessione precedente trovata'
                  : 'Nessuna sessione in questo filtro'}
              </p>
              <p className="text-xs text-[var(--color-text-muted)] max-w-xs mx-auto">
                {pastSessions.length === 0
                  ? 'Questo esercizio non è mai stato completato in precedenza da questo atleta. I carichi verranno salvati alla fine di questa sessione.'
                  : 'Prova a selezionare "Tutte" per visualizzare lo storico completo anche delle schede precedenti.'}
              </p>
            </div>
          ) : (
            visibleSessions.map((sess, idx) => (
              <div
                key={sess.sessionId || idx}
                className={`p-4 rounded-2xl border transition-all ${
                  idx === 0 && filter === 'all'
                    ? 'bg-[var(--color-panel)] border-amber-400/50 shadow-sm'
                    : 'bg-[var(--color-panel)] border-[var(--color-border)]'
                }`}
              >
                <div className="flex items-start justify-between pb-2.5 mb-2.5 border-b border-[var(--color-border)] gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Calendar className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                      <span className="text-xs font-black text-[var(--color-text)]">{sess.formattedDate}</span>
                      {sess.weekNumber && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] text-[10px] font-bold border border-[var(--color-border)]">
                          Sett. {sess.weekNumber}
                        </span>
                      )}
                      {sess.dayName && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-surface-strong)] text-[var(--color-text)] text-[10px] font-bold border border-[var(--color-border)]">
                          {sess.dayName}
                        </span>
                      )}
                      {idx === 0 && filter === 'all' && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[10px] font-black border border-amber-400/40">
                          Ultima volta
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {sess.workoutTitle && (
                        <span className="text-[10px] font-semibold text-[var(--color-text-muted)] truncate min-w-0 max-w-full sm:max-w-[230px]">
                          {sess.workoutTitle}
                        </span>
                      )}
                      {isRampingOrMavProtocol(sess.repsTarget, sess.exerciseNotes) ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-bold border border-amber-500/30">
                          MAV / Ramping
                        </span>
                      ) : sess.repsTarget ? (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] text-[9px] font-bold border border-[var(--color-border)]">
                          {sess.setsPrescribed || sess.sets.length}×{sess.repsTarget}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {onApplySessionLoads && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplySessionLoads(sess);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-sm"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Applica</span>
                    </button>
                  )}
                </div>

                {/* Tabella Serie */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {sess.sets.map((s, sIdx) => (
                    <div
                      key={sIdx}
                      className="p-2 rounded-xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-center space-y-0.5"
                    >
                      <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">
                        Set {s.setNumber}
                      </span>
                      <span className="text-xs font-black text-amber-600 dark:text-[var(--color-primary)] block font-mono">
                        {s.weightKg || 0} kg
                      </span>
                      <span className="text-[10px] font-medium text-[var(--color-text)] block">
                        {s.reps || 0} reps
                      </span>
                    </div>
                  ))}
                </div>

                {/* Note della sessione se presenti */}
                {sess.notes && (
                  <div className="mt-2.5 pt-2 border-t border-[var(--color-border)] flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20">
                    <span className="font-black text-amber-500 shrink-0">💬 Nota:</span>
                    <span className="italic text-slate-800 dark:text-slate-200">{sess.notes}</span>
                  </div>
                )}
              </div>
            ))
          )}

          {filteredSessions.length > INITIAL_VISIBLE_CARDS && (
            <button
              type="button"
              onClick={() => setShowAllSessions((prev) => !prev)}
              className="w-full py-2.5 rounded-xl bg-[var(--color-panel)] hover:bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)] transition-colors cursor-pointer"
            >
              {showAllSessions
                ? 'Mostra solo ultime 4 sedute'
                : `Mostra tutte le sedute (${filteredSessions.length})`}
            </button>
          )}
        </div>

        {/* Footer Modal */}
        <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-surface)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--color-surface-strong)] hover:bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-bold border border-[var(--color-border)] transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
