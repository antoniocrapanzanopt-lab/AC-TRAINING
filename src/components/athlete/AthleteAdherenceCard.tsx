import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Dumbbell,
  CheckCircle2,
  MessageSquare,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { AdherenceScoreResult } from '../../services/adherenceService';
import { AdherenceRankBadge } from '../common/AdherenceRankBadge';

interface AthleteAdherenceCardProps {
  adherence: AdherenceScoreResult;
  loading?: boolean;
  isUpdating?: boolean;
}

const getTierPalette = (score: number) => {
  if (score >= 90) {
    return {
      stroke: '#10b981',
      strokeSecondary: '#2dd4bf',
      glowBg: 'bg-emerald-500/20',
      textAccent: 'text-emerald-600 dark:text-emerald-400',
      ringTrack: 'rgba(16, 185, 129, 0.16)',
      barGradient: 'from-emerald-500 to-teal-400',
      borderHover: 'hover:border-emerald-400/50',
      borderBase: 'border-emerald-500/30',
      dotColor: 'bg-emerald-400',
    };
  }
  if (score >= 75) {
    return {
      stroke: '#22d3ee',
      strokeSecondary: '#38bdf8',
      glowBg: 'bg-cyan-500/20',
      textAccent: 'text-cyan-600 dark:text-cyan-400',
      ringTrack: 'rgba(34, 211, 238, 0.16)',
      barGradient: 'from-cyan-400 to-sky-400',
      borderHover: 'hover:border-cyan-400/50',
      borderBase: 'border-cyan-500/30',
      dotColor: 'bg-cyan-400',
    };
  }
  if (score >= 50) {
    return {
      stroke: '#f59e0b',
      strokeSecondary: '#facc15',
      glowBg: 'bg-amber-500/20',
      textAccent: 'text-amber-600 dark:text-amber-400',
      ringTrack: 'rgba(245, 158, 11, 0.18)',
      barGradient: 'from-amber-500 to-yellow-400',
      borderHover: 'hover:border-amber-400/50',
      borderBase: 'border-amber-500/30',
      dotColor: 'bg-amber-400',
    };
  }
  return {
    stroke: '#f43f5e',
    strokeSecondary: '#fb7185',
    glowBg: 'bg-rose-500/20',
    textAccent: 'text-rose-600 dark:text-rose-400',
    ringTrack: 'rgba(244, 63, 94, 0.18)',
    barGradient: 'from-rose-500 to-pink-400',
    borderHover: 'hover:border-rose-400/50',
    borderBase: 'border-rose-500/30',
    dotColor: 'bg-rose-400',
  };
};

export const AthleteAdherenceCard: React.FC<AthleteAdherenceCardProps> = ({
  adherence,
  loading = false,
  isUpdating = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (loading && !adherence) {
    return (
      <div className="p-4 sm:p-5 rounded-3xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] animate-pulse flex items-center gap-4">
        <div className="w-[74px] h-[74px] rounded-full bg-[var(--color-surface-strong)] shrink-0" />
        <div className="flex-1 space-y-2.5">
          <div className="h-4 w-36 bg-[var(--color-surface-strong)] rounded-lg" />
          <div className="h-3 w-52 max-w-full bg-[var(--color-surface-strong)] rounded-lg" />
          <div className="h-1.5 w-full bg-[var(--color-surface-strong)] rounded-full" />
        </div>
      </div>
    );
  }

  const { score, message, pillars } = adherence;
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const palette = getTierPalette(clampedScore);

  // Parametri SVG anello radiale (r = 31, circonferenza ~194.78)
  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clampedScore / 100) * circumference;
  const gradientId = `adherence-ring-grad-${clampedScore}`;

  const pillarItems = [
    {
      key: 'workouts',
      shortLabel: 'Sedute',
      fullLabel: 'Costanza (40%)',
      score: pillars.workouts.score,
      detail: pillars.workouts.label,
      icon: Dumbbell,
      barClass: 'bg-amber-400',
      textClass: 'text-amber-600 dark:text-amber-400',
      iconClass: 'text-amber-500 dark:text-amber-400',
    },
    {
      key: 'sets',
      shortLabel: 'Serie',
      fullLabel: 'Compilazione Serie (30%)',
      score: pillars.sets.score,
      detail: pillars.sets.label,
      icon: CheckCircle2,
      barClass: 'bg-emerald-400',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      iconClass: 'text-emerald-500 dark:text-emerald-400',
    },
    {
      key: 'feedback',
      shortLabel: 'Feedback',
      fullLabel: 'Feedback & RPE (20%)',
      score: pillars.feedback.score,
      detail: pillars.feedback.detail,
      icon: MessageSquare,
      barClass: 'bg-cyan-400',
      textClass: 'text-cyan-600 dark:text-cyan-400',
      iconClass: 'text-cyan-500 dark:text-cyan-400',
    },
    {
      key: 'checkins',
      shortLabel: 'Check-in',
      fullLabel: 'Check-in (10%)',
      score: pillars.checkins.score,
      detail: pillars.checkins.label,
      icon: ClipboardCheck,
      barClass: 'bg-sky-400',
      textClass: 'text-sky-600 dark:text-sky-400',
      iconClass: 'text-sky-500 dark:text-sky-400',
    },
  ];

  return (
    <section
      aria-label="Indice di Aderenza"
      className={`relative rounded-3xl bg-[var(--color-panel)] border ${palette.borderBase} ${palette.borderHover} shadow-lg overflow-hidden transition-all duration-300`}
    >
      {/* Glow ambientale discreto (visibile soprattutto in dark mode) */}
      <div
        className={`hidden dark:block pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full blur-3xl opacity-60 ${palette.glowBg}`}
      />
      <div className="hidden dark:block pointer-events-none absolute -bottom-16 -right-12 w-48 h-48 rounded-full blur-3xl bg-cyan-500/10" />

      {/* Linea accent superiore sottile */}
      <div className={`h-[2px] w-full bg-gradient-to-r ${palette.barGradient} opacity-80`} />

      <div className="relative p-4 sm:p-5 space-y-4">
        {/* ── BLOCCO HERO: GAUGE RADIALE + GRADO + MESSAGGIO ── */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="w-full flex items-center gap-3.5 sm:gap-5 text-left cursor-pointer group select-none"
        >
          {/* Anello radiale SVG con score */}
          <div className="relative w-[76px] h-[76px] sm:w-[86px] sm:h-[86px] shrink-0 flex items-center justify-center">
            <svg
              viewBox="0 0 76 76"
              className="w-full h-full -rotate-90 drop-shadow-[0_0_10px_rgba(0,0,0,0.25)]"
            >
              <defs>
                <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={palette.stroke} />
                  <stop offset="100%" stopColor={palette.strokeSecondary} />
                </linearGradient>
              </defs>
              {/* Traccia di fondo */}
              <circle
                cx="38"
                cy="38"
                r={radius}
                fill="none"
                stroke={palette.ringTrack}
                strokeWidth="7"
              />
              {/* Arco progresso */}
              <circle
                cx="38"
                cy="38"
                r={radius}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>

            {/* Valore centrale */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-xl sm:text-2xl font-black font-mono leading-none tracking-tight ${palette.textAccent}`}>
                {clampedScore}
              </span>
              <span className="text-[9px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mt-0.5">
                / 100
              </span>
            </div>

            {/* Indicatore aggiornamento live */}
            {isUpdating && (
              <span
                className={`absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full ${palette.dotColor} ring-2 ring-[var(--color-panel)] animate-pulse`}
                title="Sincronizzazione in corso..."
              />
            )}
          </div>

          {/* Info Testuali + Badge Grado */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--color-text-muted)] flex items-center gap-1.5">
                <Sparkles className={`w-3 h-3 shrink-0 ${palette.textAccent}`} />
                <span>Indice Aderenza</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--color-text-muted)] group-hover:text-[var(--color-text)] transition-colors shrink-0">
                <span className="hidden min-[380px]:inline">{isExpanded ? 'Chiudi' : 'Dettagli'}</span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <AdherenceRankBadge adherence={clampedScore} variant="compact" size="sm" />
            </div>

            <p className={`text-xs text-[var(--color-text-muted)] leading-snug ${isExpanded ? '' : 'line-clamp-2'}`}>
              {message}
            </p>
          </div>
        </button>

        {/* ── STRISCIA 4 PILASTRI SEMPRE VISIBILE (COMPATTA E RESPONSIVE) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[var(--color-border)]/70">
          {pillarItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="rounded-xl bg-[var(--color-surface-strong)]/70 border border-[var(--color-border)]/60 px-2.5 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--color-text-muted)] truncate">
                    <Icon className={`w-3 h-3 shrink-0 ${item.iconClass}`} />
                    <span className="truncate">{item.shortLabel}</span>
                  </span>
                  <span className={`text-[11px] font-black font-mono ${item.textClass} shrink-0`}>
                    {item.score}%
                  </span>
                </div>
                <div className="h-1 w-full bg-[var(--color-surface)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${item.barClass}`}
                    style={{ width: `${Math.max(4, Math.min(100, item.score))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* ── DETTAGLIO ESTESO DEI 4 FATTORI (ESPANDIBILE) ── */}
        {isExpanded && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--color-border)]/60 animate-in fade-in duration-200">
            {pillarItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={`${item.key}-detail`}
                  className="p-3 rounded-2xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-black text-[var(--color-text)] flex items-center gap-1.5 min-w-0">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${item.iconClass}`} />
                      <span className="truncate">{item.fullLabel}</span>
                    </span>
                    <span className={`font-mono font-black shrink-0 ${item.textClass}`}>
                      {item.score}%
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
