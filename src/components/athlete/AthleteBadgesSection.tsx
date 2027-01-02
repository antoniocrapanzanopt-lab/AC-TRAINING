import React, { useEffect, useState, useMemo } from 'react';
import { Trophy, Lock, Zap } from 'lucide-react';
import {
  fetchAthleteAchievements,
  AthleteAchievementsResult,
  BadgeTier,
} from '../../services/achievementsService';
import { BadgeMedallionIcon } from '../common/BadgeMedallionIcon';

interface AthleteBadgesSectionProps {
  athleteId: string;
  targetSessionsPerWeek: number;
  hideHeader?: boolean;
  initialData?: AthleteAchievementsResult | null;
  onLoaded?: (result: AthleteAchievementsResult) => void;
}

const TIER_STYLES: Record<
  BadgeTier,
  {
    label: string;
    cardBg: string;
    border: string;
    accentColor: string;
    pillBg: string;
    pillText: string;
    barGradient: string;
    accentLine: string;
  }
> = {
  bronze: {
    label: 'Bronzo',
    cardBg: 'bg-amber-50/70 dark:bg-gradient-to-br dark:from-amber-950/65 dark:via-slate-950 dark:to-slate-950',
    border: 'border-amber-400/65 dark:border-amber-500/45',
    accentColor: '#f59e0b',
    pillBg: 'bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-400/40',
    pillText: 'text-amber-800 dark:text-amber-300',
    barGradient: 'from-amber-600 to-amber-400',
    accentLine: 'from-amber-500 via-amber-400 to-orange-400',
  },
  silver: {
    label: 'Argento',
    cardBg: 'bg-cyan-50/70 dark:bg-gradient-to-br dark:from-cyan-950/65 dark:via-slate-950 dark:to-slate-950',
    border: 'border-cyan-400/65 dark:border-cyan-400/50',
    accentColor: '#22d3ee',
    pillBg: 'bg-cyan-100 dark:bg-cyan-400/20 border-cyan-300 dark:border-cyan-300/45',
    pillText: 'text-cyan-800 dark:text-cyan-200',
    barGradient: 'from-sky-500 to-cyan-400',
    accentLine: 'from-sky-500 via-cyan-400 to-teal-400',
  },
  gold: {
    label: 'Oro',
    cardBg: 'bg-yellow-50/80 dark:bg-gradient-to-br dark:from-yellow-900/55 dark:via-slate-950 dark:to-slate-950',
    border: 'border-yellow-500/65 dark:border-yellow-400/60',
    accentColor: '#facc15',
    pillBg: 'bg-yellow-100 dark:bg-yellow-400/20 border-yellow-400/70 dark:border-yellow-300/50',
    pillText: 'text-yellow-800 dark:text-yellow-200',
    barGradient: 'from-amber-500 to-yellow-400',
    accentLine: 'from-amber-500 via-yellow-400 to-amber-300',
  },
  diamond: {
    label: 'Diamante',
    cardBg: 'bg-emerald-50/75 dark:bg-gradient-to-br dark:from-emerald-950/75 dark:via-slate-950 dark:to-teal-950/55',
    border: 'border-emerald-400/70 dark:border-emerald-400/60',
    accentColor: '#34d399',
    pillBg: 'bg-emerald-100 dark:bg-emerald-400/20 border-emerald-400/70 dark:border-emerald-300/50',
    pillText: 'text-emerald-800 dark:text-emerald-200',
    barGradient: 'from-emerald-500 to-teal-400',
    accentLine: 'from-emerald-500 via-teal-400 to-cyan-400',
  },
};

export const AthleteBadgesSection: React.FC<AthleteBadgesSectionProps> = ({
  athleteId,
  targetSessionsPerWeek,
  hideHeader = false,
  initialData = null,
  onLoaded,
}) => {
  const [data, setData] = useState<AthleteAchievementsResult | null>(initialData);
  const [loading, setLoading] = useState(!initialData);

  useEffect(() => {
    let active = true;
    if (!athleteId) return;
    if (initialData) {
      setData(initialData);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchAthleteAchievements(athleteId, targetSessionsPerWeek)
      .then((res) => {
        if (active) {
          setData(res);
          onLoaded?.(res);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [athleteId, targetSessionsPerWeek, initialData, onLoaded]);

  const sortedBadges = useMemo(() => {
    if (!data) return [];
    const tierOrder: Record<BadgeTier, number> = { diamond: 4, gold: 3, silver: 2, bronze: 1 };
    return [...data.badges].sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      if (a.unlocked && b.unlocked) return tierOrder[b.tier] - tierOrder[a.tier];
      const pctA = a.progressCurrent / Math.max(1, a.progressTarget);
      const pctB = b.progressCurrent / Math.max(1, b.progressTarget);
      return pctB - pctA;
    });
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-24 rounded-2xl bg-[var(--color-surface-strong)] border border-[var(--color-border)]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-[var(--color-surface-strong)] border border-[var(--color-border)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!data || data.badges.length === 0) return null;

  const overallPct = Math.round((data.bonusPoints / Math.max(1, data.maxBonusPoints)) * 100);
  const motivationLine =
    data.unlockedCount === data.totalCount
      ? 'Bacheca leggendaria: hai sbloccato tutti i +50 punti bonus!'
      : data.unlockedCount === 0
      ? 'Completa la prossima seduta per accendere il tuo primo medaglione!'
      : overallPct >= 60
      ? 'Stai scalando forte verso i ranghi Prestige (101–150)!'
      : 'Ogni medaglione aggiunge punti permanenti al tuo rango (fino a +50 pt).';

  return (
    <div className={hideHeader ? 'space-y-4' : 'space-y-4 pt-3 border-t border-[var(--color-border)]/70'}>
      {/* ── HERO RIEPILOGO BACHECA ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-50 via-white to-cyan-50/70 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 border border-amber-400/50 dark:border-amber-400/35 p-4 shadow-sm dark:shadow-[0_0_28px_rgba(251,191,36,0.12)] space-y-3">
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            {!hideHeader && (
              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                Bacheca Trofei
              </span>
            )}
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black font-mono text-amber-600 dark:text-amber-300 tracking-tight leading-none">
                +{data.bonusPoints}
              </span>
              <span className="text-sm font-black font-mono text-[var(--color-text-muted)]">
                / {data.maxBonusPoints} pt bonus
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] leading-snug">{motivationLine}</p>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-400/15 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300 text-[10px] font-black font-mono">
              <Trophy className="w-3 h-3" />
              {data.unlockedCount}/{data.totalCount}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-100 dark:bg-cyan-400/15 border border-cyan-300 dark:border-cyan-400/35 text-cyan-800 dark:text-cyan-300 text-[10px] font-black font-mono">
              <Zap className="w-3 h-3" />
              {data.totalCompletedSessions} sedute
            </span>
          </div>
        </div>

        <div className="relative space-y-1">
          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-900 border border-[var(--color-border)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-400 transition-all duration-700 ease-out"
              style={{ width: `${Math.max(4, overallPct)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-bold text-[var(--color-text-muted)]">
            <span>Progresso Bonus Trofei</span>
            <span className="font-mono text-amber-700 dark:text-amber-300">{overallPct}%</span>
          </div>
        </div>
      </div>

      {/* ── GRIGLIA MEDAGLIONI COLLEZIONABILI (ANIMATI GPU, SILHOUETTE UNICHE) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in zoom-in-95 duration-200">
        {sortedBadges.map((badge, idx) => {
          const style = TIER_STYLES[badge.tier];
          const isHighTier = badge.tier === 'gold' || badge.tier === 'diamond';
          const isDiamond = badge.tier === 'diamond';
          const animDelay = `${(idx % 5) * 0.35}s`;
          const pct = Math.min(
            100,
            Math.max(0, Math.round((badge.progressCurrent / Math.max(1, badge.progressTarget)) * 100))
          );

          return (
            <div
              key={badge.id}
              style={
                badge.unlocked
                  ? { boxShadow: `0 0 ${isDiamond ? 26 : 20}px ${style.accentColor}${isDiamond ? '30' : '22'}` }
                  : undefined
              }
              className={`group relative overflow-hidden rounded-2xl border transition-all duration-200 ${
                badge.unlocked
                  ? `${style.cardBg} ${style.border} hover:scale-[1.02] hover:-translate-y-0.5`
                  : 'bg-[var(--color-surface-strong)]/65 dark:bg-slate-950/60 border-slate-300 dark:border-slate-800/90 border-dashed hover:border-slate-400 dark:hover:border-slate-700'
              }`}
            >
              {badge.unlocked && (
                <div className={`h-[2.5px] w-full bg-gradient-to-r ${style.accentLine}`} />
              )}

              <div className="p-3.5 flex items-center gap-3.5">
                {/* Medaglione vettoriale animato (levitazione sfalsata + anello rotante Diamante/Oro) */}
                <div className="relative shrink-0 w-[62px] h-[62px] flex items-center justify-center">
                  {badge.unlocked && (
                    <div
                      style={{
                        backgroundColor: style.accentColor,
                        animationDelay: animDelay,
                      }}
                      className="ac-halo-pulse pointer-events-none absolute inset-1 rounded-full blur-md"
                    />
                  )}

                  {badge.unlocked && isHighTier && (
                    <div
                      style={{
                        borderColor: style.accentColor,
                        opacity: isDiamond ? 0.65 : 0.45,
                      }}
                      className="ac-medallion-ring-spin pointer-events-none absolute inset-0 rounded-full border border-dashed"
                    />
                  )}

                  <div
                    style={badge.unlocked ? { animationDelay: animDelay } : undefined}
                    className={`relative transition-transform duration-300 ${
                      badge.unlocked
                        ? 'ac-medallion-float group-hover:scale-110 group-hover:-rotate-3'
                        : 'group-hover:scale-105'
                    }`}
                  >
                    <BadgeMedallionIcon
                      badgeId={badge.id}
                      tier={badge.tier}
                      unlocked={badge.unlocked}
                      size={54}
                    />
                  </div>

                  {!badge.unlocked && (
                    <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 flex items-center justify-center shadow-sm">
                      <Lock className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400" />
                    </div>
                  )}
                </div>

                {/* Testi + Rarità + Bonus punti + Progresso */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`block text-[9px] font-black uppercase tracking-[0.14em] ${
                          badge.unlocked ? style.pillText : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        {style.label} · +{badge.bonusPoints} pt
                      </span>
                      <h3
                        className={`text-sm font-black tracking-tight truncate ${
                          badge.unlocked ? 'text-slate-900 dark:text-white' : 'text-[var(--color-text)]'
                        }`}
                      >
                        {badge.title}
                      </h3>
                    </div>

                    {badge.unlocked ? (
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider shrink-0 ${style.pillBg} ${style.pillText}`}
                      >
                        Preso
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 text-[10px] font-black font-mono shrink-0">
                        {badge.progressLabel}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] leading-snug text-[var(--color-text-muted)]">
                    {badge.description}
                  </p>

                  {!badge.unlocked && badge.progressTarget > 1 && (
                    <div className="pt-1 space-y-1">
                      <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-900 border border-[var(--color-border)] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${style.barGradient} transition-all duration-500`}
                          style={{ width: `${Math.max(5, pct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[9px] font-bold text-[var(--color-text-muted)]">
                        <span>Obiettivo in corso</span>
                        <span className="font-mono">{pct}%</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
