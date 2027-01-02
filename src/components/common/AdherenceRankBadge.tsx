import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { getAdherenceRank } from '../../utils/adherenceRanks';
import { RankCrestIcon } from './RankCrestIcon';

export interface AdherenceRankBadgeProps {
  /** Percentuale di aderenza (0–100), o null/undefined se non disponibile */
  adherence: number | null | undefined;
  /** Variante di visualizzazione: 'full' (scudo + grado + %) o 'compact' (scudo + grado) */
  variant?: 'full' | 'compact';
  /** Se true, mostra sotto il badge il testo secondario con i punti mancanti al prossimo grado */
  showNextRank?: boolean;
  /** Dimensione visuale del badge */
  size?: 'sm' | 'md' | 'lg';
  /** Classi CSS aggiuntive per il contenitore */
  className?: string;
  /** Attiva animazione shimmer/glow continua sul badge */
  animated?: boolean;
}

export const AdherenceRankBadge: React.FC<AdherenceRankBadgeProps> = ({
  adherence,
  variant = 'full',
  showNextRank = false,
  size = 'md',
  className = '',
  animated = false,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const result = getAdherenceRank(adherence);

  // Dimensioni specifiche in base a size
  const sizeStyles = {
    sm: {
      badge: 'pl-1.5 pr-2.5 py-0.5 text-[10px] gap-1.5',
      icon: 'w-3 h-3',
      crestSize: 22,
      subtext: 'text-[9px]',
    },
    md: {
      badge: 'pl-2 pr-3 py-1 text-xs gap-2',
      icon: 'w-3.5 h-3.5',
      crestSize: 26,
      subtext: 'text-[10px]',
    },
    lg: {
      badge: 'pl-2.5 pr-4 py-1.5 text-sm gap-2.5',
      icon: 'w-4 h-4',
      crestSize: 32,
      subtext: 'text-xs',
    },
  }[size];

  // Stato neutro per dati mancanti / non validi
  if (!result.isValid || !result.rank || result.score === null) {
    return (
      <div className={`inline-flex flex-col items-start ${className}`}>
        <span
          role="status"
          aria-label={result.ariaLabel}
          title={result.tooltipText}
          className={`inline-flex items-center rounded-full border border-slate-700/60 bg-slate-800/40 text-slate-400 font-semibold select-none ${sizeStyles.badge}`}
        >
          <HelpCircle className={sizeStyles.icon} />
          <span className="uppercase tracking-wider">Dati insufficienti</span>
        </span>
      </div>
    );
  }

  const { rank, nextRank, nextThreshold, pointsRemainingMessage, ariaLabel, tooltipText } = result;
  const score = result.score;
  const isHighTier = score >= 80;

  // Stili metallici più intensi e impattanti in base al rango
  const badgeStyle: React.CSSProperties = {
    background: `linear-gradient(135deg, ${rank.color}2e 0%, ${rank.color}12 55%, rgba(15,23,42,0.85) 100%)`,
    borderColor: `${rank.color}${isHighTier ? 'aa' : '77'}`,
    boxShadow: animated
      ? `0 0 18px ${rank.color}44, inset 0 1px 0 ${rank.color}40`
      : `0 0 12px ${rank.color}28, inset 0 1px 0 ${rank.color}26`,
  };

  return (
    <div
      className={`inline-flex flex-col items-start relative group ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* ─── BADGE PILL PRINCIPALE ─── */}
      <div
        role="status"
        aria-label={ariaLabel}
        title={tooltipText}
        style={badgeStyle}
        className={`inline-flex items-center rounded-full border font-black transition-all duration-300 select-none cursor-default ${
          animated ? 'ac-badge-animated' : ''
        } ${sizeStyles.badge}`}
      >
        {/* Stemma araldico evolutivo */}
        <RankCrestIcon
          rankId={rank.id}
          color={rank.color}
          size={sizeStyles.crestSize}
          className="shrink-0"
        />

        {/* Nome Grado in Uppercase */}
        <span
          style={{
            color: rank.color,
            textShadow: `0 0 12px ${rank.color}44`,
          }}
          className="uppercase tracking-[0.08em] font-black whitespace-nowrap"
        >
          {rank.name}
        </span>

        {/* Variante Full: Separatore + Percentuale */}
        {variant === 'full' && (
          <>
            <span style={{ color: rank.color }} className="opacity-40 font-bold select-none">
              ·
            </span>
            <span
              style={{ color: rank.color }}
              className="font-mono font-black tracking-tight whitespace-nowrap"
            >
              {score}%
            </span>
          </>
        )}
      </div>

      {/* ─── TESTO SECONDARIO SOTTO AL BADGE (SE RICHIESTO) ─── */}
      {showNextRank && (
        <span
          className={`mt-0.5 pl-1 font-medium text-slate-400 tracking-tight transition-opacity ${sizeStyles.subtext}`}
        >
          {pointsRemainingMessage}
        </span>
      )}

      {/* ─── TOOLTIP FLOTTANTE ACCESSIBILE & RICCO ─── */}
      {isHovered && (
        <div
          role="tooltip"
          className="absolute z-50 left-0 top-full mt-2 w-64 p-3 rounded-2xl bg-slate-950/95 border border-slate-800 shadow-2xl backdrop-blur-xl text-left space-y-1.5 pointer-events-none animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Grado di Aderenza
            </span>
            <span
              style={{ color: rank.color }}
              className="font-mono text-xs font-black"
            >
              {score}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <RankCrestIcon rankId={rank.id} color={rank.color} size={24} className="shrink-0" />
            <span className="text-xs font-bold text-white uppercase tracking-wide">
              {rank.name}
            </span>
          </div>

          <p className="text-[11px] text-slate-300 leading-snug">
            {nextRank && nextThreshold !== null
              ? `Prossimo grado: ${nextRank.name} al ${nextThreshold}% (${pointsRemainingMessage.toLowerCase()}).`
              : 'Hai raggiunto il massimo grado di aderenza al percorso.'}
          </p>

          {nextThreshold !== null && (
            <div className="pt-1">
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden p-0.5 border border-slate-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(5, (score / nextThreshold) * 100))}%`,
                    backgroundColor: rank.color,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
