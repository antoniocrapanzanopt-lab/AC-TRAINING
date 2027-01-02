import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Dumbbell,
  CheckCircle2,
  MessageSquare,
  ClipboardCheck,
  Trophy,
  X,
  Shield,
  Check,
  Swords,
} from 'lucide-react';
import { AdherenceScoreResult } from '../../services/adherenceService';
import { AthleteBadgesSection } from './AthleteBadgesSection';
import { RankCrestIcon } from '../common/RankCrestIcon';
import {
  fetchAthleteAchievements,
  getCachedAchievements,
  MAX_BADGE_BONUS_POINTS,
  AthleteAchievementsResult,
} from '../../services/achievementsService';
import {
  ADHERENCE_RANKS,
  MAX_TOTAL_RANK_SCORE,
  getAdherenceRank,
} from '../../utils/adherenceRanks';
import { useTheme } from '../../context/ThemeContext';

interface AthleteAdherenceCardProps {
  adherence: AdherenceScoreResult;
  loading?: boolean;
  isUpdating?: boolean;
}

export const AthleteAdherenceCard: React.FC<AthleteAdherenceCardProps> = ({
  adherence,
  loading = false,
  isUpdating = false,
}) => {
  const { effectiveTheme } = useTheme();
  const isDark = effectiveTheme === 'dark';

  const [isExpanded, setIsExpanded] = useState(false);
  const [isBadgesModalOpen, setIsBadgesModalOpen] = useState(false);
  const [isLevelsModalOpen, setIsLevelsModalOpen] = useState(false);
  const [achievements, setAchievements] = useState<AthleteAchievementsResult | null>(() =>
    adherence.athleteId && adherence.athleteId !== 'unknown'
      ? getCachedAchievements(adherence.athleteId, adherence.targetSessionsPerWeek)
      : null
  );

  const { score, message, pillars, isCalibrating, targetSessionsPerWeek, splitDaysCount, athleteId } = adherence;

  // Carica i punti bonus dei badge in background leggero (non blocca il paint iniziale della schermata Oggi)
  useEffect(() => {
    let active = true;
    if (!athleteId || athleteId === 'unknown') return;
    const cached = getCachedAchievements(athleteId, targetSessionsPerWeek);
    if (cached) {
      setAchievements(cached);
      return;
    }
    const timer = window.setTimeout(() => {
      fetchAthleteAchievements(athleteId, targetSessionsPerWeek)
        .then((res) => {
          if (active) setAchievements(res);
        })
        .catch(() => {});
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [athleteId, targetSessionsPerWeek]);

  const handleBadgesLoaded = useCallback((res: AthleteAchievementsResult) => {
    setAchievements(res);
  }, []);

  useEffect(() => {
    if (!isBadgesModalOpen && !isLevelsModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsBadgesModalOpen(false);
        setIsLevelsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBadgesModalOpen, isLevelsModalOpen]);

  if (loading && !adherence) {
    return (
      <div className="p-6 rounded-3xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] animate-pulse flex flex-col items-center gap-4">
        <div className="w-24 h-24 rounded-full bg-[var(--color-surface-strong)]" />
        <div className="h-6 w-48 bg-[var(--color-surface-strong)] rounded-lg" />
        <div className="h-8 w-28 bg-[var(--color-surface-strong)] rounded-full" />
      </div>
    );
  }

  const adherenceScore = Math.max(0, Math.min(100, Math.round(score)));
  const bonusPoints = achievements?.bonusPoints ?? 0;
  const totalScore = Math.min(MAX_TOTAL_RANK_SCORE, adherenceScore + bonusPoints);

  const currentRankInfo = getAdherenceRank(totalScore);
  const currentRank = currentRankInfo.rank || ADHERENCE_RANKS[0];
  const nextRank = currentRankInfo.nextRank;
  const rankColor = isCalibrating ? '#22d3ee' : currentRank.color;
  const nextMin = nextRank?.minScore ?? MAX_TOTAL_RANK_SCORE;
  const rankSpan = Math.max(1, nextMin - currentRank.minScore);
  const progressWithinRank = nextRank
    ? Math.min(100, Math.max(6, Math.round(((totalScore - currentRank.minScore) / rankSpan) * 100)))
    : 100;

  const pillarItems = [
    {
      key: 'workouts',
      fullLabel: 'Costanza (40%)',
      score: pillars.workouts.score,
      detail: `${pillars.workouts.label} · ${pillars.workouts.detail}`,
      icon: Dumbbell,
      barColor: '#f59e0b',
      textColor: '#fbbf24',
    },
    {
      key: 'sets',
      fullLabel: 'Compilazione Serie (30%)',
      score: pillars.sets.score,
      detail: `${pillars.sets.label} · ${pillars.sets.detail}`,
      icon: CheckCircle2,
      barColor: '#10b981',
      textColor: '#34d399',
    },
    {
      key: 'feedback',
      fullLabel: 'Feedback & RPE (20%)',
      score: pillars.feedback.score,
      detail: pillars.feedback.detail,
      icon: MessageSquare,
      barColor: '#06b6d4',
      textColor: '#22d3ee',
    },
    {
      key: 'checkins',
      fullLabel: 'Check-in 28 gg (10%)',
      score: pillars.checkins.score,
      detail: `${pillars.checkins.label} · ${pillars.checkins.detail}`,
      icon: ClipboardCheck,
      barColor: '#0ea5e9',
      textColor: '#38bdf8',
    },
  ];

  // Stile ossidiana via inline style (senza .force-dark così non sovrascrive i colori del rango!)
  const heroCardStyle: React.CSSProperties = {
    background: 'linear-gradient(155deg, #0f172a 0%, #020617 65%, #090d16 100%)',
    borderColor: `${rankColor}70`,
    boxShadow: isDark
      ? `0 0 36px ${rankColor}26, 0 18px 40px rgba(0, 0, 0, 0.45)`
      : `0 18px 38px rgba(15, 23, 42, 0.24), 0 0 26px ${rankColor}22`,
  };

  return (
    <>
      <section
        aria-label="Rango e Punteggio"
        style={heroCardStyle}
        className="relative rounded-3xl border overflow-hidden transition-all duration-500"
      >
        {/* Sfondo radiale coordinato al colore del rango */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 65% 90% at 50% 16%, ${rankColor}30 0%, transparent 62%), radial-gradient(ellipse 50% 75% at 92% 90%, ${rankColor}16 0%, transparent 65%)`,
          }}
        />

        {/* Linea luminosa superiore */}
        <div
          className="h-[3px] w-full relative"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${rankColor} 35%, ${nextRank?.color || rankColor} 70%, transparent 100%)`,
            boxShadow: `0 0 14px ${rankColor}aa`,
          }}
        />

        <div className="relative px-4 sm:px-6 pt-5 pb-4 space-y-4">
          {/* ── SHOWCASE CENTRALE: STEMMA + RANGO + PUNTEGGIO 0–150 ── */}
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="relative flex items-center justify-center">
              <div
                className="pointer-events-none absolute w-32 h-32 rounded-full blur-3xl opacity-55"
                style={{ backgroundColor: rankColor }}
              />
              <div
                className="pointer-events-none absolute w-[108px] h-[108px] rounded-full border opacity-35"
                style={{
                  borderColor: rankColor,
                  boxShadow: `inset 0 0 24px ${rankColor}33, 0 0 28px ${rankColor}30`,
                }}
              />
              <div className="relative ac-badge-animated rounded-full p-1.5">
                <RankCrestIcon
                  rankId={isCalibrating ? 'portastendardo' : currentRank.id}
                  color={rankColor}
                  size={98}
                />
              </div>

              {isUpdating && (
                <span
                  style={{ backgroundColor: rankColor }}
                  className="absolute top-1 right-1 w-3 h-3 rounded-full ring-2 ring-[#020617] animate-pulse"
                  title="Sincronizzazione in corso..."
                />
              )}
            </div>

            <div className="space-y-1.5">
              {currentRank.isPrestige && !isCalibrating && (
                <span
                  style={{
                    backgroundColor: `${rankColor}22`,
                    borderColor: `${rankColor}66`,
                    color: rankColor,
                  }}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-[0.16em]"
                >
                  Prestige
                </span>
              )}
              <h2
                style={{
                  color: rankColor,
                  textShadow: `0 0 24px ${rankColor}77, 0 2px 10px rgba(0,0,0,0.6)`,
                }}
                className="text-xl sm:text-2xl font-black uppercase tracking-[0.1em] leading-none"
              >
                {isCalibrating ? 'In avvio' : currentRank.name}
              </h2>

              <div className="flex items-center justify-center pt-0.5">
                <span
                  style={{
                    background: `linear-gradient(135deg, ${rankColor}28 0%, rgba(2,6,23,0.9) 100%)`,
                    borderColor: `${rankColor}85`,
                    color: rankColor,
                    boxShadow: `0 0 20px ${rankColor}35`,
                  }}
                  className="inline-flex items-baseline gap-1 px-4 py-1 rounded-full border font-mono font-black"
                >
                  <span className="text-lg sm:text-xl leading-none">{totalScore}</span>
                  <span className="text-[11px] opacity-80">/ {MAX_TOTAL_RANK_SCORE}</span>
                </span>
              </div>
            </div>
          </div>

          {/* ── BARRA AZIONI COMPATTE ── */}
          <div
            style={{ borderColor: 'rgba(148, 163, 184, 0.2)' }}
            className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t"
          >
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              style={{ color: '#cbd5e1' }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold hover:bg-white/10 transition-colors cursor-pointer"
            >
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isExpanded ? 'Nascondi statistiche' : 'Statistiche'}</span>
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsLevelsModalOpen(true)}
                style={{
                  backgroundColor: `${rankColor}1f`,
                  borderColor: `${rankColor}66`,
                  color: rankColor,
                }}
                className="ac-badge-animated inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-black transition-all cursor-pointer active:scale-95"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>Ranghi 0–150</span>
              </button>

              {athleteId && athleteId !== 'unknown' && (
                <button
                  type="button"
                  onClick={() => setIsBadgesModalOpen(true)}
                  style={{
                    backgroundColor: 'rgba(251, 191, 36, 0.16)',
                    borderColor: 'rgba(251, 191, 36, 0.5)',
                    color: '#fcd34d',
                  }}
                  className="ac-badge-animated inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-black transition-all cursor-pointer active:scale-95"
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0" />
                  <span>Badge</span>
                  {bonusPoints > 0 && (
                    <span
                      style={{
                        backgroundColor: 'rgba(251, 191, 36, 0.28)',
                        color: '#fef3c7',
                      }}
                      className="font-mono text-[10px] px-1.5 rounded-full"
                    >
                      +{bonusPoints}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* ── STATISTICHE DETTAGLIATE + SCOMPOSIZIONE 0–150 (SOLO SE ESPANSO) ── */}
          {isExpanded && (
            <div
              style={{ borderColor: 'rgba(148, 163, 184, 0.2)' }}
              className="space-y-3 pt-3 border-t animate-in fade-in duration-200"
            >
              <div
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.9)',
                  borderColor: 'rgba(148, 163, 184, 0.22)',
                }}
                className="p-3.5 rounded-2xl border space-y-2.5"
              >
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div
                    style={{ backgroundColor: 'rgba(2, 6, 23, 0.85)', borderColor: 'rgba(148, 163, 184, 0.2)' }}
                    className="rounded-xl border py-2 px-1"
                  >
                    <span style={{ color: '#94a3b8' }} className="text-[9px] font-black uppercase tracking-wider block">
                      Aderenza
                    </span>
                    <span style={{ color: '#f8fafc' }} className="text-sm font-black font-mono">
                      {adherenceScore}<span style={{ color: '#64748b' }} className="text-[10px]">/100</span>
                    </span>
                  </div>
                  <div
                    style={{ backgroundColor: 'rgba(2, 6, 23, 0.85)', borderColor: 'rgba(148, 163, 184, 0.2)' }}
                    className="rounded-xl border py-2 px-1"
                  >
                    <span style={{ color: '#94a3b8' }} className="text-[9px] font-black uppercase tracking-wider block">
                      Bonus Badge
                    </span>
                    <span style={{ color: '#fcd34d' }} className="text-sm font-black font-mono">
                      +{bonusPoints}<span style={{ color: '#64748b' }} className="text-[10px]">/{MAX_BADGE_BONUS_POINTS}</span>
                    </span>
                  </div>
                  <div
                    style={{ backgroundColor: 'rgba(2, 6, 23, 0.85)', borderColor: 'rgba(148, 163, 184, 0.2)' }}
                    className="rounded-xl border py-2 px-1"
                  >
                    <span style={{ color: '#94a3b8' }} className="text-[9px] font-black uppercase tracking-wider block">
                      Totale
                    </span>
                    <span style={{ color: rankColor }} className="text-sm font-black font-mono">
                      {totalScore}<span style={{ color: '#64748b' }} className="text-[10px]">/{MAX_TOTAL_RANK_SCORE}</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs leading-snug">
                  <span style={{ color: '#cbd5e1' }}>{message}</span>
                  {splitDaysCount > targetSessionsPerWeek && (
                    <span
                      style={{
                        backgroundColor: 'rgba(2, 6, 23, 0.85)',
                        borderColor: 'rgba(148, 163, 184, 0.35)',
                        color: '#cbd5e1',
                      }}
                      className="px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0"
                    >
                      Target {targetSessionsPerWeek}×/sett
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div
                    style={{ backgroundColor: '#020617', borderColor: 'rgba(148, 163, 184, 0.22)' }}
                    className="h-2 w-full rounded-full border overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{
                        width: `${progressWithinRank}%`,
                        background: nextRank
                          ? `linear-gradient(90deg, ${rankColor}, ${nextRank.color})`
                          : rankColor,
                        boxShadow: `0 0 12px ${rankColor}99`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                    <span style={{ color: '#94a3b8' }} className="truncate">
                      {isCalibrating
                        ? 'Completa le prime sedute'
                        : nextRank
                        ? `${currentRankInfo.pointsRemainingMessage}`
                        : 'Massimo rango raggiunto!'}
                    </span>
                    {nextRank && !isCalibrating && (
                      <span className="font-mono shrink-0" style={{ color: nextRank.color }}>
                        → {nextRank.minScore}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {pillarItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={`${item.key}-detail`}
                      style={{
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        borderColor: 'rgba(148, 163, 184, 0.22)',
                      }}
                      className="p-3 rounded-2xl border space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span style={{ color: '#f8fafc' }} className="font-black flex items-center gap-1.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: item.textColor }} />
                          <span className="truncate">{item.fullLabel}</span>
                        </span>
                        <span style={{ color: item.textColor }} className="font-mono font-black shrink-0">
                          {item.score}%
                        </span>
                      </div>
                      <div style={{ backgroundColor: '#020617' }} className="h-1.5 w-full rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(4, Math.min(100, item.score))}%`,
                            backgroundColor: item.barColor,
                          }}
                        />
                      </div>
                      <p style={{ color: '#94a3b8' }} className="text-[11px] leading-snug">
                        {item.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── FINESTRA MODALE DEDICATA: BADGE DI SBLOCCO (FUORI DA <section>, 100% LEGGIBILE IN CHIARO/SCURO) ── */}
      {isBadgesModalOpen && athleteId && athleteId !== 'unknown' && (
        <div
          className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
          onClick={() => setIsBadgesModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Badge di Sblocco"
        >
          <div
            style={{
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#e2e8f0',
              color: isDark ? '#f8fafc' : '#0f172a',
            }}
            className="w-full max-w-xl max-h-[85dvh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{ borderColor: isDark ? '#1e293b' : '#e2e8f0' }}
              className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-400/15 border border-amber-300 dark:border-amber-400/35 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2
                    style={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                    className="text-sm sm:text-base font-black tracking-tight truncate"
                  >
                    Badge di Sblocco (+50 pt)
                  </h2>
                  <p
                    style={{ color: isDark ? '#94a3b8' : '#475569' }}
                    className="text-[11px] truncate"
                  >
                    Sblocca trofei per raggiungere i ranghi Prestige (101–150)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBadgesModalOpen(false)}
                aria-label="Chiudi finestra badge"
                style={{
                  backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                  borderColor: isDark ? '#334155' : '#cbd5e1',
                  color: isDark ? '#e2e8f0' : '#334155',
                }}
                className="p-2 rounded-xl border transition-colors cursor-pointer shrink-0 hover:opacity-80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto">
              <AthleteBadgesSection
                athleteId={athleteId}
                targetSessionsPerWeek={targetSessionsPerWeek}
                hideHeader
                initialData={achievements}
                onLoaded={handleBadgesLoaded}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── FINESTRA MODALE DEDICATA: SCALA DEI RANGHI 0–150 (FUORI DA <section>, 100% LEGGIBILE IN CHIARO/SCURO) ── */}
      {isLevelsModalOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
          onClick={() => setIsLevelsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Scala dei Ranghi da 0 a 150"
        >
          <div
            style={{
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: isDark ? `${rankColor}55` : '#e2e8f0',
              color: isDark ? '#f8fafc' : '#0f172a',
              boxShadow: isDark ? `0 0 50px ${rankColor}26` : '0 24px 60px rgba(15, 23, 42, 0.2)',
            }}
            className="w-full max-w-lg max-h-[86dvh] flex flex-col rounded-3xl border overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{ borderColor: isDark ? '#1e293b' : '#e2e8f0' }}
              className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  style={{
                    backgroundColor: isDark ? `${rankColor}22` : '#f1f5f9',
                    borderColor: isDark ? `${rankColor}66` : '#cbd5e1',
                    color: isDark ? rankColor : '#0f172a',
                  }}
                  className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                >
                  <Swords className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2
                    style={{ color: isDark ? '#f8fafc' : '#0f172a' }}
                    className="text-sm sm:text-base font-black tracking-tight truncate"
                  >
                    Scala dei Ranghi (0–150)
                  </h2>
                  <p
                    style={{ color: isDark ? '#94a3b8' : '#475569' }}
                    className="text-[11px] truncate"
                  >
                    0–100 Aderenza · +50 Bonus Trofei Prestige
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLevelsModalOpen(false)}
                aria-label="Chiudi finestra ranghi"
                style={{
                  backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                  borderColor: isDark ? '#334155' : '#cbd5e1',
                  color: isDark ? '#e2e8f0' : '#334155',
                }}
                className="p-2 rounded-xl border transition-colors cursor-pointer shrink-0 hover:opacity-80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* ── HERO RANGO ATTUALE (SEMPRE SU OSSIDIANA, CONTRASTO PERFETTO) ── */}
              <div
                style={{
                  background: `linear-gradient(135deg, #0f172a 0%, #020617 70%)`,
                  borderColor: `${currentRank.color}88`,
                  boxShadow: `0 8px 24px rgba(15,23,42,0.22), 0 0 24px ${currentRank.color}22`,
                }}
                className="ac-badge-animated rounded-2xl border p-4 space-y-3"
              >
                <div className="flex items-center gap-3.5">
                  <div className="shrink-0 relative flex items-center justify-center">
                    <RankCrestIcon
                      rankId={currentRank.id}
                      color={currentRank.color}
                      size={74}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span style={{ color: '#94a3b8' }} className="text-[10px] font-black uppercase tracking-[0.14em] block">
                      Rango Attuale ({adherenceScore} + {bonusPoints} bonus)
                    </span>
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        style={{
                          color: currentRank.color,
                          textShadow: `0 0 14px ${currentRank.color}55`,
                        }}
                        className="text-lg font-black uppercase tracking-wider truncate"
                      >
                        {currentRank.name}
                      </span>
                      <span style={{ color: currentRank.color }} className="text-xl font-black font-mono shrink-0">
                        {totalScore}
                      </span>
                    </div>
                    <p style={{ color: '#cbd5e1' }} className="text-[11px] mt-0.5">
                      {nextRank
                        ? `${currentRankInfo.pointsRemainingMessage} (${nextRank.minScore})`
                        : 'Hai raggiunto la vetta assoluta!'}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div
                    style={{ backgroundColor: '#020617', borderColor: 'rgba(148,163,184,0.25)' }}
                    className="h-2 w-full rounded-full border overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${progressWithinRank}%`,
                        background: nextRank
                          ? `linear-gradient(90deg, ${currentRank.color}, ${nextRank.color})`
                          : currentRank.color,
                        boxShadow: `0 0 10px ${currentRank.color}88`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                    <span style={{ color: '#94a3b8' }}>{currentRank.minScore}</span>
                    <span style={{ color: '#cbd5e1' }}>
                      {nextRank ? `Prossimo: ${nextRank.name} (${nextRank.minScore})` : `${MAX_TOTAL_RANK_SCORE} MAX`}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── LISTA COMPLETA DEI RANGHI 0–150 ── */}
              <div className="space-y-2">
                {ADHERENCE_RANKS.map((rank) => {
                  const isCurrent = rank.id === currentRank.id;
                  const isReached = totalScore >= rank.minScore;
                  const rangeLabel =
                    rank.minScore === rank.maxScore
                      ? `${rank.minScore}`
                      : `${rank.minScore}–${rank.maxScore}`;
                  const ptsMissing = Math.max(0, rank.minScore - totalScore);

                  return (
                    <div
                      key={rank.id}
                      style={
                        isCurrent
                          ? {
                              background: 'linear-gradient(135deg, #0f172a 0%, #020617 80%)',
                              borderColor: `${rank.color}aa`,
                              boxShadow: `0 6px 18px rgba(15,23,42,0.18), 0 0 18px ${rank.color}28`,
                            }
                          : {
                              backgroundColor: isDark
                                ? isReached ? '#1e293b' : 'rgba(15, 23, 42, 0.55)'
                                : isReached ? '#f8fafc' : '#f1f5f9',
                              borderColor: isDark
                                ? isReached ? '#334155' : '#1e293b'
                                : isReached ? '#cbd5e1' : '#e2e8f0',
                            }
                      }
                      className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all ${
                        isCurrent ? 'ac-badge-animated' : isReached ? '' : 'border-dashed opacity-85'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankCrestIcon
                          rankId={rank.id}
                          color={rank.color}
                          size={44}
                          locked={!isReached && !isCurrent}
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              style={{
                                color: isCurrent
                                  ? rank.color
                                  : isDark
                                  ? isReached ? rank.color : '#94a3b8'
                                  : isReached ? '#0f172a' : '#475569',
                              }}
                              className="text-xs font-black uppercase tracking-wider truncate"
                            >
                              {rank.name}
                            </span>
                            {rank.isPrestige && (
                              <span
                                style={{
                                  backgroundColor: isCurrent || isDark ? 'rgba(217, 70, 239, 0.18)' : '#fae8ff',
                                  borderColor: isCurrent || isDark ? 'rgba(232, 121, 249, 0.5)' : '#d946ef',
                                  color: isCurrent || isDark ? '#f0abfc' : '#86198f',
                                }}
                                className="px-1.5 py-0.5 rounded-full border text-[8px] font-black uppercase tracking-wider"
                              >
                                Prestige
                              </span>
                            )}
                            {isCurrent && (
                              <span
                                style={{
                                  backgroundColor: `${rank.color}28`,
                                  color: rank.color,
                                  borderColor: `${rank.color}80`,
                                }}
                                className="px-1.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider"
                              >
                                Sei qui
                              </span>
                            )}
                          </div>
                          <span
                            style={{ color: isCurrent ? '#cbd5e1' : isDark ? '#94a3b8' : '#475569' }}
                            className="text-[11px] font-mono"
                          >
                            Fascia {rangeLabel} pt
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {isCurrent ? (
                          <span style={{ color: rank.color }} className="text-sm font-black font-mono">
                            {totalScore}
                          </span>
                        ) : isReached ? (
                          <span
                            style={{
                              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#dcfce7',
                              borderColor: isDark ? 'rgba(52, 211, 153, 0.4)' : '#86efac',
                              color: isDark ? '#6ee7b7' : '#166534',
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black"
                          >
                            <Check className="w-3 h-3" />
                            <span>Vinto</span>
                          </span>
                        ) : (
                          <span
                            style={{
                              backgroundColor: isDark ? '#0f172a' : '#e2e8f0',
                              borderColor: isDark ? '#334155' : '#cbd5e1',
                              color: isDark ? '#cbd5e1' : '#334155',
                            }}
                            className="px-2 py-0.5 rounded-full border text-[10px] font-black font-mono"
                          >
                            -{ptsMissing} pt
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
