import React, { useMemo, useState, useEffect } from 'react';
import {
  Award,
  Dumbbell,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Minus,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ExerciseItem } from '../../../types/exercise';
import {
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from './AthleteWorkoutHistorySection';
import {
  buildCanonicalExerciseCatalog,
  CanonicalExerciseAnalytics,
} from '../../../utils/analytics/strengthMetrics';

type StrengthMetricMode = 'e1rm' | 'e1rm_rpe' | 'max' | 'avg' | 'volume' | 'reps';

interface ExerciseStrengthAnalyticsCardProps {
  athleteId: string;
  activeWorkoutId?: string;
  activeWorkoutTitle: string;
  keyExerciseNames?: string[];
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
  libraryExercises: ExerciseItem[];
}

export const ExerciseStrengthAnalyticsCard: React.FC<ExerciseStrengthAnalyticsCardProps> = ({
  athleteId,
  activeWorkoutId,
  activeWorkoutTitle,
  keyExerciseNames = [],
  sessions,
  logs,
  exerciseMetaMap,
  libraryExercises,
}) => {
  const [metricMode, setMetricMode] = useState<StrengthMetricMode>('e1rm');
  const [selectedKey, setSelectedKey] = useState<string>('');

  const catalog = useMemo(() => {
    return buildCanonicalExerciseCatalog({
      athleteId,
      sessions,
      logs,
      exerciseMetaMap,
      activeWorkoutId,
      activeWorkoutTitle,
      keyExerciseNames,
      libraryExercises,
    });
  }, [
    athleteId,
    sessions,
    logs,
    exerciseMetaMap,
    activeWorkoutId,
    activeWorkoutTitle,
    keyExerciseNames,
    libraryExercises,
  ]);

  const activeExercises = useMemo(() => {
    return Array.from(catalog.values())
      .filter((e) => e.isInActiveWorkout)
      .sort((a, b) => {
        if (a.sessions.length > 0 && b.sessions.length === 0) return -1;
        if (a.sessions.length === 0 && b.sessions.length > 0) return 1;
        return b.sessions.length - a.sessions.length || a.name.localeCompare(b.name);
      });
  }, [catalog]);

  const historyExercises = useMemo(() => {
    return Array.from(catalog.values())
      .filter((e) => !e.isInActiveWorkout && e.sessions.length > 0)
      .sort((a, b) => b.sessions.length - a.sessions.length || a.name.localeCompare(b.name));
  }, [catalog]);

  const allExercises = useMemo(
    () => [...activeExercises, ...historyExercises],
    [activeExercises, historyExercises]
  );

  // Selezione iniziale resiliente (usa la chiave canonica `key`, zero bug maiuscole/minuscole!)
  useEffect(() => {
    if (allExercises.length === 0) {
      setSelectedKey('');
      return;
    }
    if (!selectedKey || !catalog.has(selectedKey)) {
      const firstWithData = allExercises.find((e) => e.sessions.length > 0);
      setSelectedKey(firstWithData ? firstWithData.key : allExercises[0].key);
    }
  }, [allExercises, selectedKey, catalog]);

  const selectedExercise: CanonicalExerciseAnalytics | null = useMemo(() => {
    if (!selectedKey) return null;
    return catalog.get(selectedKey) || null;
  }, [selectedKey, catalog]);

  const chartData = useMemo(() => {
    if (!selectedExercise || selectedExercise.sessions.length === 0) return [];

    return selectedExercise.sessions.map((s) => {
      let value = 0;
      let unit = 'kg';

      if (selectedExercise.isBodyweight) {
        value = s.maxReps;
        unit = 'reps';
      } else if (metricMode === 'e1rm') {
        value = s.bestE1RM > 0 ? s.bestE1RM : s.maxWeightKg;
        unit = 'kg e1RM';
      } else if (metricMode === 'e1rm_rpe') {
        value = s.bestE1RMRpeAdjusted > 0 ? s.bestE1RMRpeAdjusted : s.bestE1RM;
        unit = 'kg e1RM*';
      } else if (metricMode === 'max') {
        value = s.maxWeightKg;
        unit = 'kg';
      } else if (metricMode === 'avg') {
        value = s.avgWeightKg;
        unit = 'kg';
      } else if (metricMode === 'reps') {
        value = s.maxReps;
        unit = 'reps';
      } else if (metricMode === 'volume') {
        value = s.totalVolumeKg;
        unit = 'kg vol.';
      }

      return {
        label: s.dateFormatted,
        fullLabel: s.label,
        workoutTitle: s.workoutTitle,
        value,
        unit,
        tonnageKg: s.totalVolumeKg,
        e1RM: s.bestE1RM,
        e1RMRpe: s.bestE1RMRpeAdjusted,
        avgRpe: s.avgRpe,
        setsSummary: s.setsSummary,
        prescribedSummary: s.prescribedSummary,
        isPR: s.isPR,
      };
    });
  }, [selectedExercise, metricMode]);

  const showTonnageOverlay =
    selectedExercise !== null && !selectedExercise.isBodyweight && metricMode !== 'volume';

  const kpiStats = useMemo(() => {
    if (chartData.length === 0) return null;
    const first = chartData[0];
    const last = chartData[chartData.length - 1];
    const maxVal = Math.max(...chartData.map((d) => d.value), 0);
    const diff = Math.round((last.value - first.value) * 10) / 10;
    const pct = first.value > 0 ? Math.round((diff / first.value) * 1000) / 10 : 0;
    return { first, last, maxVal, diff, pct, unit: first.unit };
  }, [chartData]);

  const renderTrendBadge = (ex: CanonicalExerciseAnalytics) => {
    switch (ex.trendStatus) {
      case 'progressing':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <TrendingUp className="w-3 h-3" /> In Progressione
          </span>
        );
      case 'plateau':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40">
            <AlertTriangle className="w-3 h-3" /> Plateau ({ex.plateauSessionsCount} sedute)
          </span>
        );
      case 'regressing':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
            <TrendingDown className="w-3 h-3" /> Forza in Calo
          </span>
        );
      case 'stable':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            <Minus className="w-3 h-3" /> Stabile
          </span>
        );
      default:
        return null;
    }
  };

  const metricButtons: Array<{ id: StrengthMetricMode; label: string; title: string }> = [
    { id: 'e1rm', label: 'e1RM', title: 'Forza stimata 1RM (Formula Brzycki)' },
    { id: 'e1rm_rpe', label: 'e1RM RPE', title: 'Forza stimata 1RM corretta per RPE/RIR' },
    { id: 'max', label: 'Top Set', title: 'Carico massimo della seduta' },
    { id: 'avg', label: 'Media', title: 'Carico medio serie allenanti' },
    { id: 'volume', label: 'Tonnellaggio', title: 'Tonnellaggio reale sollevato nella seduta' },
    { id: 'reps', label: 'Reps', title: 'Ripetizioni massime registrate' },
  ];

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-slate-950/90 border border-slate-800 shadow-xl space-y-4">
      {/* ─── HEADER + SELETTORE ESERCIZIO CANONICO ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-[var(--color-primary)] shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-black text-white">
              Trend Forza Stimata (e1RM) & Carichi per Esercizio
            </h4>
            <p className="text-xs text-slate-400">
              Storico continuo multi-mesociclo con stima 1RM, PR per rep-range e plateau detector
            </p>
          </div>
        </div>

        {allExercises.length > 0 && (
          <select
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
            aria-label="Seleziona esercizio per visualizzare il trend di forza stimata"
            className="bg-slate-900 border border-slate-700 text-white text-xs font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-[var(--color-primary)] cursor-pointer max-w-[300px] truncate"
          >
            {activeExercises.length > 0 && (
              <optgroup label="⭐ IN SCHEDA ATTIVA">
                {activeExercises.map((ex) => {
                  const lastPt = ex.sessions[ex.sessions.length - 1];
                  const valLabel = lastPt
                    ? ex.isBodyweight
                      ? `· ${lastPt.maxReps} reps`
                      : lastPt.bestE1RM > 0
                      ? `· e1RM ${lastPt.bestE1RM}kg`
                      : `· ${lastPt.maxWeightKg}kg`
                    : '· In attesa';
                  return (
                    <option key={ex.key} value={ex.key}>
                      {ex.dayName ? `[${ex.dayName}] ` : ''}
                      {ex.name} {valLabel}
                    </option>
                  );
                })}
              </optgroup>
            )}
            {historyExercises.length > 0 && (
              <optgroup label="📁 STORICO ALTRI MESOCICLI">
                {historyExercises.map((ex) => (
                  <option key={ex.key} value={ex.key}>
                    {ex.name} ({ex.sessions.length} sedute)
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
      </div>

      {/* ─── BADGE METADATI ESERCIZIO + TOGGLE METRICHE ─── */}
      {selectedExercise && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            {selectedExercise.isInActiveWorkout ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30">
                ⭐ Scheda Attiva {selectedExercise.dayName ? `• ${selectedExercise.dayName}` : ''}
              </span>
            ) : (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                📁 Storico Multi-Blocco
              </span>
            )}
            {selectedExercise.role && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-300 border border-sky-500/25">
                {selectedExercise.role}
              </span>
            )}
            {selectedExercise.systemicCost && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 border border-slate-700">
                SNC: {selectedExercise.systemicCost}
              </span>
            )}
            {selectedExercise.prescribedSets && selectedExercise.prescribedReps && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/25">
                Target: {selectedExercise.prescribedSets}×{selectedExercise.prescribedReps}
                {selectedExercise.prescribedRir ? ` @ ${selectedExercise.prescribedRir}` : ''}
              </span>
            )}
            {renderTrendBadge(selectedExercise)}
          </div>

          {!selectedExercise.isBodyweight && (
            <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 flex-wrap">
              {metricButtons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setMetricMode(btn.id)}
                  title={btn.title}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    metricMode === btn.id
                      ? 'bg-[var(--color-primary)] text-slate-950 font-black shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── CORPO: KPI + GRAFICO RECHARTS + REP-RANGE PR ─── */}
      {!selectedExercise || chartData.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 rounded-2xl bg-slate-900/40 border border-dashed border-slate-800 space-y-2">
          <div className="w-10 h-10 rounded-2xl bg-slate-800/80 mx-auto flex items-center justify-center text-slate-400">
            <Dumbbell className="w-5 h-5" />
          </div>
          <div className="font-bold text-slate-300">
            {selectedExercise?.isInActiveWorkout
              ? `Esercizio in programma (${selectedExercise.name})`
              : 'Nessun dato di carico registrato per questo esercizio'}
          </div>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            La curva di forza stimata (e1RM) e i record per rep-range appariranno automaticamente dalla prima seduta completata.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 4 KPI Chiave */}
          {kpiStats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Partenza</span>
                <span className="text-sm font-black font-mono text-slate-200">
                  {kpiStats.first.value} <span className="text-[10px] font-semibold text-slate-400">{kpiStats.unit}</span>
                </span>
                <span className="text-[9px] text-slate-500 block font-mono">{kpiStats.first.label}</span>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                <span className="text-[10px] text-amber-400 font-bold uppercase block">Record (PR)</span>
                <span className="text-sm font-black font-mono text-amber-300">
                  {kpiStats.maxVal} <span className="text-[10px] font-semibold text-amber-400/80">{kpiStats.unit}</span>
                </span>
                <span className="text-[9px] text-slate-400 block font-mono">
                  {selectedExercise.allTimeBestE1RMDate ? `Picco ${selectedExercise.allTimeBestE1RMDate}` : 'Picco storico'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Ultimo / Attuale</span>
                <span className="text-sm font-black font-mono text-[var(--color-primary)]">
                  {kpiStats.last.value} <span className="text-[10px] font-semibold text-slate-400">{kpiStats.unit}</span>
                </span>
                <span className="text-[9px] text-slate-500 block font-mono">{kpiStats.last.label}</span>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Progressione</span>
                <span
                  className={`text-sm font-black font-mono ${
                    kpiStats.diff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {kpiStats.diff >= 0 ? `+${kpiStats.diff}` : kpiStats.diff}{' '}
                  <span className="text-[10px]">{kpiStats.unit}</span>
                </span>
                <span
                  className={`text-[10px] font-bold block ${
                    kpiStats.pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {kpiStats.pct >= 0 ? `+${kpiStats.pct}%` : `${kpiStats.pct}%`} ({chartData.length} sedute)
                </span>
              </div>
            </div>
          )}

          {/* Grafico Recharts Multi-Asse (Linea Forza + Barre Tonnellaggio) */}
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-[10px] text-slate-400 border-b border-slate-800/60 pb-2 font-mono flex-wrap gap-2">
              <span className="font-bold text-slate-300">
                Serie Storica Multi-Blocco ({chartData.length} registrazioni)
              </span>
              <div className="flex items-center gap-3">
                <span className="text-amber-400 font-bold">
                  ● {metricButtons.find((b) => b.id === metricMode)?.label || 'Valore'}
                </span>
                {showTonnageOverlay && (
                  <span className="text-sky-400/80 font-bold">▮ Tonnellaggio Seduta (kg)</span>
                )}
              </div>
            </div>

            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 12, right: 10, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.65} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke="#f59e0b"
                    tick={{ fontSize: 10, fill: '#fbbf24' }}
                    domain={['auto', 'auto']}
                  />
                  {showTonnageOverlay && (
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#38bdf8"
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}t` : `${v}`)}
                    />
                  )}
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as (typeof chartData)[number];
                      return (
                        <div className="bg-slate-950/95 border border-slate-700 p-3 rounded-2xl shadow-2xl text-xs space-y-1 max-w-[260px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-amber-300">{pt.fullLabel}</span>
                            {pt.isPR && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black border border-amber-400/40">
                                🏆 PR
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{pt.workoutTitle}</div>
                          <div className="text-sm font-black text-white font-mono pt-0.5">
                            {pt.value} {pt.unit}
                          </div>
                          <div className="text-[11px] text-slate-300 font-mono">{pt.setsSummary}</div>
                          {pt.prescribedSummary && (
                            <div className="text-[10px] text-purple-300 font-mono">
                              Prescritto: {pt.prescribedSummary}
                            </div>
                          )}
                          <div className="flex items-center gap-3 text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                            {pt.tonnageKg > 0 && (
                              <span className="text-sky-300 font-mono">
                                Vol: {pt.tonnageKg.toLocaleString('it-IT')} kg
                              </span>
                            )}
                            {pt.avgRpe !== null && (
                              <span className="text-emerald-300 font-mono">RPE {pt.avgRpe}</span>
                            )}
                          </div>
                        </div>
                      );
                    }}
                  />

                  {showTonnageOverlay && (
                    <Bar
                      yAxisId="right"
                      dataKey="tonnageKg"
                      fill="#38bdf8"
                      fillOpacity={0.18}
                      stroke="#38bdf8"
                      strokeOpacity={0.35}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                    />
                  )}

                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="value"
                    stroke="#f59e0b"
                    strokeWidth={3}
                    dot={(dotProps) => {
                      const cx = typeof dotProps.cx === 'number' ? dotProps.cx : 0;
                      const cy = typeof dotProps.cy === 'number' ? dotProps.cy : 0;
                      const isPR = Boolean((dotProps.payload as { isPR?: boolean } | undefined)?.isPR);
                      return (
                        <circle
                          key={`dot-${dotProps.index}`}
                          cx={cx}
                          cy={cy}
                          r={isPR ? 6 : 4}
                          fill={isPR ? '#fbbf24' : '#f59e0b'}
                          stroke={isPR ? '#ffffff' : '#0f172a'}
                          strokeWidth={2}
                        />
                      );
                    }}
                    activeDot={{ r: 7, fill: '#fbbf24', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Strip PR per Rep-Range (1RM / 3RM / 5RM / 8RM / 10+RM) */}
          {selectedExercise.repRangePRs.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  Record Personali per Rep-Range (dal Logbook)
                </span>
                {metricMode === 'e1rm_rpe' && (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-semibold">
                    <Sparkles className="w-3 h-3" /> Stima corretta con RIR/RPE
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {selectedExercise.repRangePRs.map((pr) => (
                  <div
                    key={pr.bracketLabel}
                    className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/90 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-black text-amber-400">{pr.bracketLabel}</span>
                      <span className="text-slate-500 font-mono">{pr.dateFormatted}</span>
                    </div>
                    <div className="text-xs font-black font-mono text-white mt-1">
                      {pr.weightKg} kg × {pr.reps}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      e1RM {pr.e1RM} kg
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
