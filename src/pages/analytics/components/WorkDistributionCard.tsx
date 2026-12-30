import React, { useMemo, useState } from 'react';
import {
  Layers,
  Scale,
  Dumbbell,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowLeftRight,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ExerciseItem } from '../../../types/exercise';
import { TimeframeOption } from '../../../types';
import { getTimeframeDays } from '../utils/reportCalculator';
import {
  RawWorkoutSession,
  RawExerciseLogItem,
  ExerciseMeta,
} from './AthleteWorkoutHistorySection';
import {
  calculateWorkDistributionFromLogs,
  calculateWorkDistributionFromProgram,
  PatternBalancePair,
} from '../../../utils/analytics/intensityAndWorkDistribution';

interface WorkDistributionCardProps {
  athleteId: string;
  activeWorkoutId?: string;
  timeframe: TimeframeOption;
  currentRangeLabel: string;
  sessions: RawWorkoutSession[];
  logs: RawExerciseLogItem[];
  exerciseMetaMap: Map<string, ExerciseMeta>;
  libraryExercises: ExerciseItem[];
}

interface DonutTooltipPayload {
  name?: string;
  value?: number;
  payload?: { setsPct?: number; tonnageKg?: number };
}

const RoleDonutTooltip: React.FC<{ active?: boolean; payload?: DonutTooltipPayload[] }> = ({
  active,
  payload,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <div className="px-3 py-2 rounded-xl bg-slate-950/95 border border-slate-700 shadow-xl text-xs space-y-0.5">
      <div className="font-black text-white">{item.name}</div>
      <div className="font-mono text-amber-300 font-bold">
        {item.value} serie ({item.payload?.setsPct ?? 0}%)
      </div>
      {item.payload?.tonnageKg && item.payload.tonnageKg > 0 ? (
        <div className="font-mono text-slate-400 text-[11px]">
          {item.payload.tonnageKg.toLocaleString('it-IT')} kg
        </div>
      ) : null}
    </div>
  );
};

export const WorkDistributionCard: React.FC<WorkDistributionCardProps> = ({
  athleteId,
  activeWorkoutId,
  timeframe,
  currentRangeLabel,
  sessions,
  logs,
  exerciseMetaMap,
  libraryExercises,
}) => {
  const [sourceMode, setSourceMode] = useState<'executed' | 'prescribed'>('executed');
  const timeframeDays = getTimeframeDays(timeframe);

  const executedReport = useMemo(
    () =>
      calculateWorkDistributionFromLogs({
        athleteId,
        sessions,
        logs,
        exerciseMetaMap,
        libraryExercises,
        timeframeDays,
      }),
    [athleteId, sessions, logs, exerciseMetaMap, libraryExercises, timeframeDays]
  );

  const prescribedReport = useMemo(() => {
    if (!activeWorkoutId) return null;
    const activeExercises: Array<{
      name: string;
      sets: number;
      is_warmup?: boolean;
      exercise_catalog_id?: string | null;
    }> = [];

    exerciseMetaMap.forEach((meta) => {
      if (meta.workout_id === activeWorkoutId && (meta.week_number || 1) === 1) {
        activeExercises.push({
          name: meta.name,
          sets: meta.sets || 0,
          is_warmup: meta.is_warmup,
          exercise_catalog_id: meta.exercise_catalog_id,
        });
      }
    });

    if (activeExercises.length === 0) return null;
    return calculateWorkDistributionFromProgram({
      exercises: activeExercises,
      libraryExercises,
    });
  }, [activeWorkoutId, exerciseMetaMap, libraryExercises]);

  const effectiveSource =
    sourceMode === 'prescribed' && prescribedReport
      ? 'prescribed'
      : executedReport.totalWorkingSets > 0
      ? 'executed'
      : prescribedReport
      ? 'prescribed'
      : 'executed';

  const report =
    effectiveSource === 'prescribed' && prescribedReport ? prescribedReport : executedReport;

  const pieData = useMemo(
    () =>
      report.roles
        .filter((r) => r.sets > 0)
        .map((r) => ({
          name: r.role,
          value: r.sets,
          setsPct: r.setsPct,
          tonnageKg: r.tonnageKg,
          colorHex: r.colorHex,
        })),
    [report.roles]
  );

  const renderBalanceBadge = (status: PatternBalancePair['status']) => {
    switch (status) {
      case 'balanced':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
            <CheckCircle2 className="w-3 h-3" /> Bilanciato
          </span>
        );
      case 'watch':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
            <AlertTriangle className="w-3 h-3" /> Attenzione
          </span>
        );
      case 'imbalanced':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/35">
            <ShieldAlert className="w-3 h-3" /> Squilibrio
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
            N/D
          </span>
        );
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-[#0c1018] border border-slate-800 shadow-xl space-y-6">
      {/* ─── HEADER ─── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                Distribuzione del Lavoro &amp; Equilibri Motori
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-900 text-amber-300 border border-slate-700">
                {report.totalWorkingSets} serie • {report.classifiedSetsPct}% mappate
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Rapporto Fondamentali / Complementari / Isolamento, assi spinta-trazione, attrezzatura e simmetria ({currentRangeLabel})
            </p>
          </div>
        </div>

        {/* Toggle Fonte Dati */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setSourceMode('executed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              effectiveSource === 'executed'
                ? 'bg-[var(--color-primary)] text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Logbook Reale ({executedReport.totalWorkingSets}s)
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('prescribed')}
            disabled={!prescribedReport}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              effectiveSource === 'prescribed'
                ? 'bg-[var(--color-primary)] text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Scheda Attiva (W1)
          </button>
        </div>
      </div>

      {/* ─── SEZIONE 1: RUOLI ESERCIZI (DONUT + DETTAGLIO) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4 p-4 rounded-2xl bg-slate-950/85 border border-slate-800/90 flex flex-col items-center justify-center">
          {pieData.length > 0 ? (
            <div className="h-[220px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.colorHex} />
                    ))}
                  </Pie>
                  <Tooltip content={<RoleDonutTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-black text-white font-mono">
                  {report.totalWorkingSets}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Serie Totali
                </span>
              </div>
            </div>
          ) : (
            <div className="py-16 text-center text-xs text-slate-400">
              Nessuna serie allenante trovata.
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-2.5">
          {report.roles.map((r) => (
            <div
              key={r.role}
              className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black border ${r.badgeClass}`}
                  >
                    {r.role}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {r.exercisesCount} {r.exercisesCount === 1 ? 'esercizio' : 'esercizi'}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="text-slate-300 font-bold">{r.sets} serie</span>
                  <span className="text-amber-400 font-black w-10 text-right">{r.setsPct}%</span>
                  {report.totalTonnageKg > 0 && (
                    <span className="text-slate-400 text-[11px] hidden sm:inline">
                      ({r.tonnagePct}% tonn.)
                    </span>
                  )}
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${r.setsPct}%`, backgroundColor: r.colorHex }}
                />
              </div>

              {r.topExercises.length > 0 && (
                <p className="text-[11px] text-slate-400 truncate">
                  Top: <span className="text-slate-300">{r.topExercises.join(' • ')}</span>
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ─── SEZIONE 2: EQUILIBRI PATTERN MOTORI ─── */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white font-mono">
          <Scale className="w-4 h-4 text-amber-400" />
          <span>Bilanciamento Assi &amp; Pattern Motori</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {report.patternBalances.map((pair) => (
            <div
              key={pair.id}
              className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800/90 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-black text-white leading-snug">{pair.title}</span>
                {renderBalanceBadge(pair.status)}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-amber-300 truncate pr-2">
                    {pair.leftLabel} ({pair.leftSets}s)
                  </span>
                  <span className="text-sky-300 truncate pl-2 text-right">
                    ({pair.rightSets}s) {pair.rightLabel}
                  </span>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden flex border border-slate-800">
                  {pair.leftSets + pair.rightSets > 0 ? (
                    <>
                      <div
                        className="h-full bg-amber-400 transition-all"
                        style={{ width: `${pair.leftPct}%` }}
                      />
                      <div
                        className="h-full bg-sky-400 transition-all"
                        style={{ width: `${pair.rightPct}%` }}
                      />
                    </>
                  ) : (
                    <div className="h-full w-full bg-slate-800/60" />
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{pair.leftPct}%</span>
                  <span className="text-slate-300 font-bold">
                    {pair.ratio !== null ? `Ratio ${pair.ratio}:1` : '—'}
                  </span>
                  <span>{pair.rightPct}%</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">{pair.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ─── SEZIONE 3: ATTREZZATURA & SIMMETRIA ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ATTREZZATURA */}
        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white font-mono">
            <Dumbbell className="w-4 h-4 text-amber-400" />
            <span>Attrezzatura (Pesi Liberi vs Macchine/Cavi)</span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden flex border border-slate-800">
            {report.equipmentGroups.map((g) =>
              g.setsPct > 0 ? (
                <div
                  key={g.id}
                  style={{ width: `${g.setsPct}%`, backgroundColor: g.colorHex }}
                  className="h-full"
                  title={`${g.label}: ${g.setsPct}%`}
                />
              ) : null
            )}
          </div>

          <div className="space-y-1.5">
            {report.equipmentGroups.map((g) => (
              <div key={g.id} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: g.colorHex }}
                  />
                  <span className="text-slate-300 truncate">{g.label}</span>
                </div>
                <span className="font-mono font-bold text-white shrink-0">
                  {g.sets}s <span className="text-slate-400">({g.setsPct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* SIMMETRIA */}
        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/90 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white font-mono">
            <ArrowLeftRight className="w-4 h-4 text-purple-400" />
            <span>Simmetria (Bilaterale vs Unilaterale)</span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden flex border border-slate-800">
            {report.symmetryGroups.map((s) =>
              s.setsPct > 0 ? (
                <div
                  key={s.id}
                  style={{ width: `${s.setsPct}%`, backgroundColor: s.colorHex }}
                  className="h-full"
                  title={`${s.label}: ${s.setsPct}%`}
                />
              ) : null
            )}
          </div>

          <div className="space-y-1.5">
            {report.symmetryGroups.map((s) => (
              <div key={s.id} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: s.colorHex }}
                  />
                  <span className="text-slate-300">{s.label}</span>
                </div>
                <span className="font-mono font-bold text-white">
                  {s.sets}s <span className="text-slate-400">({s.setsPct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
