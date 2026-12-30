import React, { useMemo, useState } from 'react';
import {
  Activity,
  Flame,
  Gauge,
  Timer,
  Zap,
  Info,
  BarChart3,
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
  ReferenceLine,
} from 'recharts';
import { TimeframeOption } from '../../../types';
import { getTimeframeDays } from '../utils/reportCalculator';
import {
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from './AthleteWorkoutHistorySection';
import {
  calculateIntensityEffortDensity,
  IntensityEffortTimelinePoint,
} from '../../../utils/analytics/intensityAndWorkDistribution';

interface IntensityEffortDensityCardProps {
  athleteId: string;
  timeframe: TimeframeOption;
  currentRangeLabel: string;
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
}

interface CustomTooltipPayloadItem {
  payload?: IntensityEffortTimelinePoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}

const IntensityEffortTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const pt = payload[0].payload;

  return (
    <div className="p-3 rounded-2xl bg-slate-950/95 border border-slate-700 shadow-2xl text-xs space-y-1.5 min-w-[195px]">
      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
        <span className="font-black text-white">{pt.label}</span>
        <span className="text-[10px] font-mono text-slate-400">
          {pt.sessionsCount > 1 ? `${pt.sessionsCount} sedute` : `${pt.workingSets} serie`}
        </span>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-300 font-semibold">Intensità (%e1RM)</span>
          <span className="font-mono font-black text-white">
            {pt.avgRelativeIntensityPct !== null ? `${pt.avgRelativeIntensityPct}%` : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-cyan-300 font-semibold">Effort (RPE)</span>
          <span className="font-mono font-black text-white">
            {pt.avgRpe !== null ? pt.avgRpe.toFixed(1) : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">INOL (Prilepin)</span>
          <span className="font-mono font-bold text-slate-200">{pt.inol.toFixed(2)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Stimulating Sets</span>
          <span className="font-mono font-bold text-emerald-300">{pt.stimulatingSets}</span>
        </div>
        {pt.setsPerMinute !== null && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800/80">
            <span className="text-slate-400">Densità</span>
            <span className="font-mono font-bold text-slate-200">
              {pt.setsPerMinute} set/m • {pt.kgPerMinute} kg/m
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const IntensityEffortDensityCard: React.FC<IntensityEffortDensityCardProps> = ({
  athleteId,
  timeframe,
  currentRangeLabel,
  sessions,
  logs,
  exerciseMetaMap,
}) => {
  const [chartMode, setChartMode] = useState<'intensity_rpe' | 'density_inol'>('intensity_rpe');
  const timeframeDays = getTimeframeDays(timeframe);

  const report = useMemo(
    () =>
      calculateIntensityEffortDensity({
        athleteId,
        sessions,
        logs,
        exerciseMetaMap,
        timeframeDays,
        periodLabel: currentRangeLabel,
      }),
    [athleteId, sessions, logs, exerciseMetaMap, timeframeDays, currentRangeLabel]
  );

  const inolBadge = useMemo(() => {
    switch (report.inolZone) {
      case 'optimal':
        return {
          label: 'INOL Ottimale',
          cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
        };
      case 'heavy':
        return {
          label: 'INOL Alto (Stress Elevato)',
          cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
        };
      case 'light':
        return {
          label: 'INOL Leggero / Buffer',
          cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
        };
      default:
        return {
          label: 'INOL N/D',
          cls: 'bg-slate-800 text-slate-400 border-slate-700',
        };
    }
  }, [report.inolZone]);

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-[#0c1018] border border-slate-800 shadow-xl space-y-6">
      {/* ─── HEADER ─── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Gauge className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                Intensità, Effort &amp; Densità
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${inolBadge.cls}`}
              >
                {inolBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Carichi relativi (%e1RM), effort (RPE/Stimulating Sets), indice INOL e densità reale ({report.periodLabel})
            </p>
          </div>
        </div>

        {/* Toggle Modalità Grafico */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setChartMode('intensity_rpe')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              chartMode === 'intensity_rpe'
                ? 'bg-[var(--color-primary)] text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            %e1RM vs RPE
          </button>
          <button
            type="button"
            onClick={() => setChartMode('density_inol')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              chartMode === 'density_inol'
                ? 'bg-[var(--color-primary)] text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Densità &amp; INOL
          </button>
        </div>
      </div>

      {/* ─── 4 KPI PRINCIPALI ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Intensità Media</span>
            <Zap className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400 font-mono">
            {report.avgRelativeIntensityPct !== null ? `${report.avgRelativeIntensityPct}%` : '—'}
          </div>
          <p className="text-[11px] text-slate-500">
            % media su e1RM ({report.weightedSetsCount} set zavorrati)
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Effort (RPE)</span>
            <Flame className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-cyan-300 font-mono">
            {report.avgRpe !== null ? report.avgRpe.toFixed(1) : '—'}
          </div>
          <p className="text-[11px] text-slate-500">
            Copertura log RPE: <strong className="text-slate-300">{report.rpeCoveragePct}%</strong>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Stimulating Sets</span>
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 font-mono">
            {report.rpeLoggedSetsCount > 0 ? report.stimulatingSetsCount : '—'}
          </div>
          <p className="text-[11px] text-slate-500">
            {report.stimulatingSetsPct !== null
              ? `${report.stimulatingSetsPct}% delle serie RPE ≥ 7`
              : 'RPE/RIR non ancora loggati'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Densità &amp; INOL</span>
            <Timer className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            {report.avgSetsPerMinute !== null
              ? `${report.avgSetsPerMinute} s/m`
              : report.avgSessionInol !== null
              ? `${report.avgSessionInol} INOL`
              : '—'}
          </div>
          <p className="text-[11px] text-slate-500">
            {report.avgKgPerMinute !== null
              ? `${report.avgKgPerMinute} kg/min • INOL ${report.avgSessionInol ?? '—'}`
              : report.avgSessionInol !== null
              ? `Media INOL/seduta (${report.sessionsAnalyzed} sedute)`
              : 'Nessuna seduta nel periodo'}
          </p>
        </div>
      </div>

      {/* ─── GRAFICO DUAL-CURVE RECHARTS ─── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/85 border border-slate-800/90 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <BarChart3 className="w-4 h-4 text-amber-400" />
            <span>
              {chartMode === 'intensity_rpe'
                ? 'Curva Dual-Axis: Intensità Relativa (%e1RM) vs Effort (RPE)'
                : 'Densità di Tonnellaggio (kg/min) & Indice di Stress INOL'}
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-semibold">
            {chartMode === 'intensity_rpe' ? (
              <>
                <span className="flex items-center gap-1.5 text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> %e1RM Media
                </span>
                <span className="flex items-center gap-1.5 text-cyan-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> RPE Medio
                </span>
                <span className="flex items-center gap-1.5 text-slate-400">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-700" /> Serie
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/70" /> kg / min
                </span>
                <span className="flex items-center gap-1.5 text-rose-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> INOL
                </span>
              </>
            )}
          </div>
        </div>

        {report.timeline.length > 0 ? (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'intensity_rpe' ? (
                <ComposedChart
                  data={report.timeline}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="pct"
                    domain={[45, 100]}
                    stroke="#f59e0b"
                    tick={{ fill: '#fbbf24', fontSize: 11 }}
                    tickFormatter={(v: number) => `${v}%`}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="rpe"
                    orientation="right"
                    domain={[5, 10]}
                    stroke="#22d3ee"
                    tick={{ fill: '#67e8f9', fontSize: 11 }}
                    tickLine={false}
                  />
                  <Tooltip content={<IntensityEffortTooltip />} />
                  <ReferenceLine
                    yAxisId="pct"
                    y={75}
                    stroke="#f59e0b"
                    strokeOpacity={0.25}
                    strokeDasharray="4 4"
                  />
                  <Bar
                    yAxisId="pct"
                    dataKey="workingSets"
                    fill="#334155"
                    fillOpacity={0.35}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                  />
                  <Line
                    yAxisId="pct"
                    type="monotone"
                    dataKey="avgRelativeIntensityPct"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#f59e0b', stroke: '#0c1018', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5 }}
                    connectNulls
                  />
                  <Line
                    yAxisId="rpe"
                    type="monotone"
                    dataKey="avgRpe"
                    stroke="#22d3ee"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#22d3ee', stroke: '#0c1018', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5 }}
                    connectNulls
                  />
                </ComposedChart>
              ) : (
                <ComposedChart
                  data={report.timeline}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="kgm"
                    stroke="#f59e0b"
                    tick={{ fill: '#fbbf24', fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="inol"
                    orientation="right"
                    stroke="#fb7185"
                    tick={{ fill: '#fda4af', fontSize: 11 }}
                    tickLine={false}
                  />
                  <Tooltip content={<IntensityEffortTooltip />} />
                  <ReferenceLine
                    yAxisId="inol"
                    y={2}
                    stroke="#f43f5e"
                    strokeOpacity={0.35}
                    strokeDasharray="4 4"
                  />
                  <Bar
                    yAxisId="kgm"
                    dataKey="kgPerMinute"
                    fill="#f59e0b"
                    fillOpacity={0.55}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                  <Line
                    yAxisId="inol"
                    type="monotone"
                    dataKey="inol"
                    stroke="#fb7185"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#fb7185', stroke: '#0c1018', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5 }}
                    connectNulls
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-400">
            Nessuna seduta completata con carichi registrati nel periodo selezionato ({report.periodLabel}).
          </div>
        )}
      </div>

      {/* ─── ORGANIZZAZIONE DELLO STIMOLO: ZONE RIPETIZIONI & ZONE RPE ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ZONE RIPETIZIONI */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-white font-mono">
              Organizzazione per Zona Ripetizioni
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {report.totalWorkingSets} serie
            </span>
          </div>

          {/* Barra 100% */}
          <div className="h-3 w-full rounded-full overflow-hidden bg-slate-900 border border-slate-800 flex">
            {report.repZones.map((z) =>
              z.pct > 0 ? (
                <div
                  key={z.id}
                  style={{ width: `${z.pct}%`, backgroundColor: z.barHex }}
                  title={`${z.rangeLabel}: ${z.pct}% (${z.sets} serie)`}
                  className="h-full transition-all"
                />
              ) : null
            )}
          </div>

          <div className="space-y-2.5">
            {report.repZones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between gap-2 text-xs p-2 rounded-xl bg-slate-900/60 border border-slate-800/70"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: z.barHex }}
                  />
                  <span className={`font-bold shrink-0 font-mono ${z.colorClass}`}>
                    {z.rangeLabel}
                  </span>
                  <span className="text-slate-400 truncate">{z.label}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono">
                  <span className="text-slate-400 text-[11px]">{z.sets} set</span>
                  <span className="font-black text-white w-10 text-right">{z.pct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ZONE EFFORT (RPE) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-white font-mono">
              Organizzazione per Zona Effort (RPE)
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {report.rpeLoggedSetsCount} serie con RPE
            </span>
          </div>

          <div className="h-3 w-full rounded-full overflow-hidden bg-slate-900 border border-slate-800 flex">
            {report.rpeZones.map((z) =>
              z.pct > 0 ? (
                <div
                  key={z.id}
                  style={{ width: `${z.pct}%`, backgroundColor: z.barHex }}
                  title={`${z.rangeLabel}: ${z.pct}% (${z.sets} serie)`}
                  className="h-full transition-all"
                />
              ) : null
            )}
          </div>

          <div className="space-y-2.5">
            {report.rpeZones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between gap-2 text-xs p-2 rounded-xl bg-slate-900/60 border border-slate-800/70"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: z.barHex }}
                  />
                  <span className={`font-bold shrink-0 font-mono ${z.colorClass}`}>
                    {z.rangeLabel}
                  </span>
                  <span className="text-slate-400 truncate">{z.label}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono">
                  <span className="text-slate-400 text-[11px]">{z.sets} set</span>
                  <span className="font-black text-white w-10 text-right">{z.pct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── LETTURA RAPIDA COACH ─── */}
      {report.insights.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-slate-200">
            {report.insights.map((ins, i) => (
              <p key={i} className="leading-relaxed">
                • {ins}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
