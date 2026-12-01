import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Flame,
  Layers,
  Radar,
  Target,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { ExerciseItem } from '../../../types/exercise';
import { TimeframeOption } from '../../../types';
import {
  MuscleGroup,
  MUSCLE_BENCHMARKS,
  calculateExecutedMuscleVolume,
} from '../../../utils/muscleVolumeCalculator';
import { getTimeframeDays } from '../utils/reportCalculator';
import {
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from './AthleteWorkoutHistorySection';
import { AnatomicalVolumeHeatmap } from './AnatomicalVolumeHeatmap';
import { MuscleVolumeRadarChart } from '../../../components/workouts/MuscleVolumeRadarChart';

interface AthleteVolumeAnalyticsSectionProps {
  athleteId: string;
  activeWorkoutId?: string;
  timeframe: TimeframeOption;
  currentRangeLabel: string;
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
  libraryExercises: ExerciseItem[];
}

export const AthleteVolumeAnalyticsSection: React.FC<AthleteVolumeAnalyticsSectionProps> = ({
  athleteId,
  activeWorkoutId,
  timeframe,
  currentRangeLabel,
  sessions,
  logs,
  exerciseMetaMap,
  libraryExercises,
}) => {
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(null);
  const [sourceMode, setSourceMode] = useState<'executed' | 'prescribed'>('executed');
  const [detailView, setDetailView] = useState<'table' | 'radar'>('table');
  const [expandedMuscle, setExpandedMuscle] = useState<MuscleGroup | null>(null);

  const timeframeDays = getTimeframeDays(timeframe);

  const report = useMemo(() => {
    return calculateExecutedMuscleVolume({
      athleteId,
      sessions,
      logs,
      exerciseMetaMap,
      libraryExercises,
      activeWorkoutId,
      timeframeDays,
      periodLabel: currentRangeLabel,
    });
  }, [
    athleteId,
    sessions,
    logs,
    exerciseMetaMap,
    libraryExercises,
    activeWorkoutId,
    timeframeDays,
    currentRangeLabel,
  ]);

  const activeDetails =
    sourceMode === 'prescribed' && report.prescribedSummary
      ? report.prescribedSummary.muscleDetails
      : report.executedSummary.muscleDetails;

  const optimalCount = useMemo(
    () => activeDetails.filter((d) => d.statusType === 'in_mav' || d.statusType === 'in_mev').length,
    [activeDetails]
  );

  const aboveMrvCount = useMemo(
    () => activeDetails.filter((d) => d.statusType === 'above_mrv' || d.statusType === 'near_mrv').length,
    [activeDetails]
  );

  const weeklyChartData = useMemo(() => {
    return report.weeklyTrend.map((w) => {
      const setsValue = selectedMuscle
        ? Math.round((w.byMuscleEffective[selectedMuscle] || 0) * 10) / 10
        : w.totalWorkingSets;
      const directValue = selectedMuscle
        ? Math.round((w.byMuscleDirect[selectedMuscle] || 0) * 10) / 10
        : w.totalWorkingSets;

      return {
        weekLabel: w.weekLabel,
        sets: setsValue,
        directSets: directValue,
        tonnageKg: w.totalTonnageKg,
        sessionsCount: w.sessionsCount,
      };
    });
  }, [report.weeklyTrend, selectedMuscle]);

  const selectedBenchmark = selectedMuscle ? MUSCLE_BENCHMARKS[selectedMuscle] : null;

  return (
    <div className="space-y-6">
      {/* ─── HEADER & TOGGLE REALE VS PROGRAMMATO ─── */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#0c1018] border border-slate-800 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
              Volume di Allenamento & Mappe dei Distretti
            </h3>
            <p className="text-xs text-slate-400">
              Serie settimanali effettive dal logbook confrontate con scheda attiva e landmark MV · MEV · MAV · MRV
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setSourceMode('executed')}
              className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer ${
                sourceMode === 'executed'
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Eseguito (Logbook)
            </button>
            <button
              type="button"
              disabled={!report.prescribedSummary}
              onClick={() => setSourceMode('prescribed')}
              className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                sourceMode === 'prescribed'
                  ? 'bg-[var(--color-primary)] text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Programmato (Scheda)
            </button>
          </div>
        </div>
      </div>

      {/* ─── 4 KPI SINTETICI VOLUME ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Serie Allenanti / Sett.
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-amber-400">
              {sourceMode === 'prescribed' && report.prescribedSummary
                ? report.prescribedSummary.totalSetsAllMuscles
                : report.executedSummary.totalSetsAllMuscles}
            </span>
            <span className="text-[11px] text-slate-500 font-semibold">media/sett</span>
          </div>
          <span className="text-[10px] text-slate-500 block">
            {report.totalWorkingSetsInPeriod} serie in {report.analyzedWeeksCount} sett.
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Distretti in Zona Ottimale
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-emerald-400">{optimalCount}</span>
            <span className="text-[11px] text-slate-500 font-semibold">su {activeDetails.length} attivi</span>
          </div>
          <span className="text-[10px] text-emerald-400/80 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Dentro MEV / MAV
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Distretti ad Alto Carico
          </span>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-2xl font-black font-mono ${
                aboveMrvCount > 0 ? 'text-rose-400' : 'text-slate-300'
              }`}
            >
              {aboveMrvCount}
            </span>
            <span className="text-[11px] text-slate-500 font-semibold">vicino/oltre MRV</span>
          </div>
          <span className="text-[10px] text-slate-500 flex items-center gap-1">
            {aboveMrvCount > 0 ? (
              <>
                <AlertTriangle className="w-3 h-3 text-rose-400" /> Monitorare recupero
              </>
            ) : (
              'Nessun sovraccarico MRV'
            )}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Top Distretto Stimolato
          </span>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-lg font-black text-white truncate">
              {activeDetails[0]?.muscleGroup || '—'}
            </span>
          </div>
          <span className="text-[10px] text-amber-400 font-mono font-bold block">
            {activeDetails[0]
              ? `${activeDetails[0].effectiveVolume.toFixed(1)} serie eff./sett`
              : 'Nessun dato'}
          </span>
        </div>
      </div>

      {/* ─── GRID PRINCIPALE: HEATMAP ANATOMICA + TREND SETTIMANALE ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <AnatomicalVolumeHeatmap
            muscleDetails={activeDetails}
            selectedMuscle={selectedMuscle}
            onSelectMuscle={setSelectedMuscle}
          />
        </div>

        <div className="lg:col-span-7 rounded-3xl bg-[#090d14] border border-slate-800/90 p-5 flex flex-col justify-between gap-4 shadow-xl">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <BarChart3 className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider">
                    {selectedMuscle
                      ? `Serie Settimanali: ${selectedMuscle} vs Landmark`
                      : 'Andamento Serie Allenanti Settimanali (Totale)'}
                  </h4>
                  <p className="text-[10px] text-slate-400">
                    {selectedMuscle && selectedBenchmark
                      ? `MEV ${selectedBenchmark.mev} · MAV ${selectedBenchmark.mav} · MRV ${selectedBenchmark.mrv} serie/sett.`
                      : 'Seleziona un muscolo sulla mappa o nei filtri per sovrapporre le soglie MEV/MAV/MRV'}
                  </p>
                </div>
              </div>
            </div>

            {/* Pillole filtro rapido muscoli */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedMuscle(null)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                  selectedMuscle === null
                    ? 'bg-[var(--color-primary)] text-slate-950'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                Tutti i Distretti
              </button>
              {activeDetails.slice(0, 9).map((d) => (
                <button
                  key={d.muscleGroup}
                  type="button"
                  onClick={() =>
                    setSelectedMuscle(selectedMuscle === d.muscleGroup ? null : d.muscleGroup)
                  }
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    selectedMuscle === d.muscleGroup
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {d.muscleGroup} ({d.effectiveVolume.toFixed(0)}s)
                </button>
              ))}
            </div>
          </div>

          {weeklyChartData.length === 0 ? (
            <div className="h-64 rounded-2xl bg-slate-950/70 border border-dashed border-slate-800 flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Layers className="w-7 h-7 text-slate-600" />
              <p className="text-xs font-bold text-slate-300">
                Nessuna serie registrata nel periodo selezionato
              </p>
              <p className="text-[11px] text-slate-500 max-w-sm">
                Appena l&apos;atleta completa le sedute nel Workout Player, qui comparirà l&apos;evoluzione settimanale del volume reale.
              </p>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={weeklyChartData} margin={{ top: 14, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.6} />
                  <XAxis
                    dataKey="weekLabel"
                    stroke="#64748b"
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke="#64748b"
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    allowDecimals={false}
                  />
                  {!selectedMuscle && (
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#475569"
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                    />
                  )}
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as {
                        weekLabel: string;
                        sets: number;
                        directSets: number;
                        tonnageKg: number;
                        sessionsCount: number;
                      };
                      return (
                        <div className="bg-slate-950/95 border border-slate-700 p-3 rounded-2xl shadow-2xl text-xs space-y-1">
                          <div className="font-black text-amber-400">Settimana del {pt.weekLabel}</div>
                          <div className="text-white font-mono font-bold">
                            {selectedMuscle
                              ? `${pt.sets} serie eff. (${pt.directSets} dir.)`
                              : `${pt.sets} serie allenanti`}
                          </div>
                          {!selectedMuscle && pt.tonnageKg > 0 && (
                            <div className="text-sky-300 font-mono">
                              Tonnellaggio: {pt.tonnageKg.toLocaleString('it-IT')} kg
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400">
                            {pt.sessionsCount} {pt.sessionsCount === 1 ? 'seduta' : 'sedute'} svolte
                          </div>
                        </div>
                      );
                    }}
                  />

                  {selectedBenchmark && (
                    <>
                      <ReferenceLine
                        yAxisId="left"
                        y={selectedBenchmark.mevMin}
                        stroke="#38bdf8"
                        strokeDasharray="4 4"
                        label={{ value: `MEV ${selectedBenchmark.mevMin}`, fill: '#38bdf8', fontSize: 10, position: 'insideTopRight' }}
                      />
                      <ReferenceLine
                        yAxisId="left"
                        y={selectedBenchmark.mavMax}
                        stroke="#10b981"
                        strokeDasharray="4 4"
                        label={{ value: `MAV ${selectedBenchmark.mavMax}`, fill: '#10b981', fontSize: 10, position: 'insideTopRight' }}
                      />
                      <ReferenceLine
                        yAxisId="left"
                        y={selectedBenchmark.mrvMin}
                        stroke="#f43f5e"
                        strokeDasharray="4 4"
                        label={{ value: `MRV ${selectedBenchmark.mrvMin}`, fill: '#f43f5e', fontSize: 10, position: 'insideTopRight' }}
                      />
                    </>
                  )}

                  <Bar
                    yAxisId="left"
                    dataKey="sets"
                    name="Serie effettive"
                    fill="#f59e0b"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={42}
                  />
                  {!selectedMuscle && (
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="tonnageKg"
                      name="Tonnellaggio (kg)"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#38bdf8', stroke: '#0f172a', strokeWidth: 1.5 }}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* ─── LIVELLO INFERIORE: TABELLA PROGRAMMATO VS ESEGUITO O RADAR SOVRAPPOSTO ─── */}
      <div className="rounded-3xl bg-[#090d14] border border-slate-800/90 p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-amber-400" />
            <div>
              <h4 className="text-sm font-black text-white uppercase tracking-wider">
                Distribuzione per Gruppo Muscolare (Eseguito vs Programmato)
              </h4>
              <p className="text-[11px] text-slate-400">
                Confronto tra serie medie eseguite a settimana e volume prescritto nella scheda attiva
              </p>
            </div>
          </div>

          <div className="flex items-center p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setDetailView('table')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
                detailView === 'table'
                  ? 'bg-amber-500 text-slate-950 font-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Tabella
            </button>
            <button
              type="button"
              onClick={() => setDetailView('radar')}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
                detailView === 'radar'
                  ? 'bg-amber-500 text-slate-950 font-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Radar className="w-3.5 h-3.5" /> Radar Sovrapposto
            </button>
          </div>
        </div>

        {detailView === 'radar' ? (
          <div className="py-2 flex flex-col items-center">
            {report.executedSummary.muscleDetails.length > 0 ? (
              <MuscleVolumeRadarChart
                muscleDetails={report.executedSummary.muscleDetails}
                compareDetails={report.prescribedSummary?.muscleDetails || null}
                compareLabel="Scheda Programmata (Settimana)"
                selectedMuscle={selectedMuscle}
                onSelectMuscle={(m) =>
                  setSelectedMuscle(selectedMuscle === (m as MuscleGroup) ? null : (m as MuscleGroup))
                }
                scope="week"
              />
            ) : (
              <p className="text-xs text-slate-400 py-8">
                Nessun dato di volume eseguito disponibile per generare il Radar Chart.
              </p>
            )}
          </div>
        ) : report.comparisonRows.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            Nessun distretto muscolare registrato nel periodo selezionato.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-800/80">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-900/90 border-b border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Distretto</th>
                  <th className="py-3 px-3 text-center text-amber-400">Eseguite / sett</th>
                  <th className="py-3 px-3 text-center text-purple-300">Programmate</th>
                  <th className="py-3 px-3 text-center">Aderenza Vol.</th>
                  <th className="py-3 px-3 text-center">Freq/sett</th>
                  <th className="py-3 px-3 text-center text-emerald-400">MAV</th>
                  <th className="py-3 px-3 text-center text-rose-400">MRV</th>
                  <th className="py-3 px-4">Stato Landmark</th>
                  <th className="py-3 px-3 text-right">Dettaglio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {report.comparisonRows.map((row) => {
                  const isOpen = expandedMuscle === row.muscleGroup;
                  const isRowSelected = selectedMuscle === row.muscleGroup;
                  return (
                    <React.Fragment key={row.muscleGroup}>
                      <tr
                        onClick={() => {
                          setSelectedMuscle(isRowSelected ? null : row.muscleGroup);
                          setExpandedMuscle(isOpen ? null : row.muscleGroup);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isRowSelected ? 'bg-amber-500/10' : 'hover:bg-slate-900/50'
                        }`}
                      >
                        <td className="py-3 px-4 font-black text-white whitespace-nowrap">
                          {row.muscleGroup}
                        </td>
                        <td className="py-3 px-3 text-center font-mono whitespace-nowrap">
                          <span className="font-black text-amber-400">
                            {row.executedEffectiveWeekly.toFixed(1)}
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            ({row.executedDirectWeekly}d + {row.executedIndirectWeekly}i)
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-purple-300 font-bold whitespace-nowrap">
                          {row.prescribedEffectiveWeekly > 0
                            ? `${row.prescribedEffectiveWeekly.toFixed(1)}s`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-center font-mono whitespace-nowrap">
                          {row.compliancePercent !== null ? (
                            <span
                              className={`px-2 py-0.5 rounded-md font-black text-[11px] ${
                                row.compliancePercent >= 85 && row.compliancePercent <= 115
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : row.compliancePercent < 70
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {row.compliancePercent}%
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-slate-300">
                          {row.frequencyPerWeek}×
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-emerald-400 font-bold">
                          {row.benchmark.mav}
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-rose-400 font-bold">
                          {row.benchmark.mrv}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                              row.statusType === 'in_mav'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : row.statusType === 'in_mev'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : row.statusType === 'above_mrv'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                                : row.statusType === 'near_mrv'
                                ? 'bg-orange-500/15 text-orange-300 border-orange-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {row.statusType === 'above_mrv' && <Flame className="w-3 h-3" />}
                            {row.statusLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-slate-400">
                          {isOpen ? <ChevronUp className="w-4 h-4 inline text-amber-400" /> : <ChevronDown className="w-4 h-4 inline" />}
                        </td>
                      </tr>
                      {isOpen && row.exercisesList.length > 0 && (
                        <tr className="bg-slate-950/80">
                          <td colSpan={9} className="p-3.5 pl-8">
                            <div className="flex flex-wrap gap-2">
                              {row.exercisesList.map((ex, idx) => (
                                <span
                                  key={`${ex.name}-${idx}`}
                                  className="px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-200 flex items-center gap-1.5"
                                >
                                  <span className="font-bold text-white">{ex.name}</span>
                                  <span className="font-mono text-amber-400 font-black">
                                    {ex.sets}s/sett
                                  </span>
                                  <span className="text-[9px] uppercase text-slate-500">
                                    ({ex.type === 'direct' ? 'dir' : 'ind'})
                                  </span>
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
