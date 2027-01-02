import React from 'react';
import type { BadgeTier } from '../../services/achievementsService';

interface BadgeMedallionIconProps {
  badgeId: string;
  tier: BadgeTier;
  unlocked: boolean;
  size?: number;
  className?: string;
}

const TIER_PALETTE: Record<
  BadgeTier,
  { primary: string; secondary: string; light: string; deep: string }
> = {
  bronze: {
    primary: '#f59e0b',
    secondary: '#b45309',
    light: '#fde68a',
    deep: '#2b1605',
  },
  silver: {
    primary: '#22d3ee',
    secondary: '#0284c7',
    light: '#cffafe',
    deep: '#052230',
  },
  gold: {
    primary: '#facc15',
    secondary: '#ca8a04',
    light: '#fef9c3',
    deep: '#2b2004',
  },
  diamond: {
    primary: '#34d399',
    secondary: '#0d9488',
    light: '#d1fae5',
    deep: '#04241c',
  },
};

const getEngravedText = (badgeId: string): string | null => {
  switch (badgeId) {
    case 'club_10': return '10';
    case 'club_25': return '25';
    case 'club_50': return '50';
    case 'club_100': return '100';
    case 'club_500': return '500';
    case 'club_1000': return '1K';
    case 'perfect_week': return '1S';
    case 'double_consistency': return '2S';
    case 'unstoppable_8w': return '8S';
    case 'iron_month': return '1M';
    case 'iron_3m': return '3M';
    case 'iron_6m': return '6M';
    case 'iron_12m': return '12M';
    case 'weight_1m': return '1M';
    case 'weight_3m': return '3M';
    case 'weight_6m': return '6M';
    case 'weight_12m': return '12M';
    case 'circ_1m': return '1M';
    case 'circ_3m': return '3M';
    case 'circ_6m': return '6M';
    case 'circ_12m': return '12M';
    default: return null;
  }
};

type MedallionFamily = 'club' | 'iron' | 'weight' | 'circ' | 'flame' | 'sun' | 'weekend' | 'voice' | 'camera' | 'strength' | 'precision' | 'checkin';

const getFamily = (badgeId: string): MedallionFamily => {
  if (badgeId.startsWith('club_')) return 'club';
  if (badgeId.startsWith('iron_') || badgeId === 'perfect_week' || badgeId === 'double_consistency') return 'iron';
  if (badgeId.startsWith('weight_')) return 'weight';
  if (badgeId.startsWith('circ_')) return 'circ';
  if (badgeId === 'first_flame' || badgeId === 'unstoppable_8w') return 'flame';
  if (badgeId === 'early_bird') return 'sun';
  if (badgeId === 'weekend_warrior') return 'weekend';
  if (badgeId === 'athlete_voice') return 'voice';
  if (badgeId === 'progress_shot') return 'camera';
  if (badgeId === 'strength_rising') return 'strength';
  if (badgeId === 'total_precision') return 'precision';
  return 'checkin';
};

/**
 * Medaglione vettoriale personalizzato per ogni famiglia di Badge di Sblocco,
 * con silhouette esagonali/scudi/diamanti/monete, incisioni numeriche e gradienti metallici.
 */
export const BadgeMedallionIcon: React.FC<BadgeMedallionIconProps> = ({
  badgeId,
  tier,
  unlocked,
  size = 54,
  className = '',
}) => {
  const palette = TIER_PALETTE[tier];
  const family = getFamily(badgeId);
  const engraved = getEngravedText(badgeId);

  const primary = unlocked ? palette.primary : '#64748b';
  const secondary = unlocked ? palette.secondary : '#334155';
  const light = unlocked ? palette.light : '#94a3b8';
  const deep = unlocked ? palette.deep : '#0f172a';
  const gradId = `bm-g-${badgeId}-${unlocked ? 'u' : 'l'}`;
  const coreId = `bm-c-${badgeId}-${unlocked ? 'u' : 'l'}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={
        unlocked
          ? { filter: `drop-shadow(0 0 ${tier === 'diamond' || tier === 'gold' ? 9 : 6}px ${primary}66)` }
          : { opacity: 0.72 }
      }
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={light} stopOpacity={unlocked ? 0.95 : 0.35} />
          <stop offset="38%" stopColor={primary} />
          <stop offset="100%" stopColor={secondary} />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="35%" r="60%">
          <stop offset="0%" stopColor={unlocked ? '#1e293b' : '#1e293b'} />
          <stop offset="100%" stopColor={deep} />
        </radialGradient>
      </defs>

      {/* ─── CORPO ESTERNO DISTINTO PER FAMIGLIA ─── */}
      {family === 'club' && (
        <>
          {/* Esagono corazzato (disco bilanciere) */}
          <path
            d="M32 4 L55 17 L55 47 L32 60 L9 47 L9 17 Z"
            fill={`url(#${gradId})`}
            stroke={light}
            strokeOpacity={unlocked ? 0.65 : 0.25}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M32 10 L49 20 L49 44 L32 54 L15 44 L15 20 Z"
            fill={`url(#${coreId})`}
            stroke={primary}
            strokeOpacity={unlocked ? 0.75 : 0.3}
            strokeWidth="1.1"
          />
          {tier === 'diamond' && unlocked && (
            <path d="M24 10 L27 3 L32 8 L37 3 L40 10 Z" fill={`url(#${gradId})`} />
          )}
        </>
      )}

      {family === 'iron' && (
        <>
          {/* Scudo armato */}
          <path
            d="M32 5 L52 13 L49 38 C47 48 40 54 32 59 C24 54 17 48 15 38 L12 13 Z"
            fill={`url(#${gradId})`}
            stroke={light}
            strokeOpacity={unlocked ? 0.65 : 0.25}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M32 11 L46 17 L43.5 36.5 C42 44 37 49 32 53 C27 49 22 44 20.5 36.5 L18 17 Z"
            fill={`url(#${coreId})`}
            stroke={primary}
            strokeOpacity={unlocked ? 0.7 : 0.3}
            strokeWidth="1.1"
          />
          <path d="M18 22 L46 22" stroke={primary} strokeOpacity={unlocked ? 0.5 : 0.2} strokeWidth="1" />
        </>
      )}

      {family === 'weight' && (
        <>
          {/* Moneta di precisione zigrinata */}
          <circle cx="32" cy="32" r="26" fill={`url(#${gradId})`} stroke={light} strokeOpacity={unlocked ? 0.65 : 0.25} strokeWidth="1.4" />
          <circle cx="32" cy="32" r="20.5" fill={`url(#${coreId})`} stroke={primary} strokeOpacity={unlocked ? 0.75 : 0.3} strokeWidth="1.2" strokeDasharray="3 2.5" />
          <circle cx="32" cy="32" r="16" fill="none" stroke={primary} strokeOpacity={unlocked ? 0.45 : 0.2} strokeWidth="0.9" />
          {/* Tacca bilancia superiore */}
          <path d="M27 14 L37 14 L35 19 L29 19 Z" fill={primary} fillOpacity={unlocked ? 0.9 : 0.4} />
        </>
      )}

      {family === 'circ' && (
        <>
          {/* Rombo / Sigillo diamante */}
          <path
            d="M32 4 L58 32 L32 60 L6 32 Z"
            fill={`url(#${gradId})`}
            stroke={light}
            strokeOpacity={unlocked ? 0.7 : 0.25}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M32 11 L51 32 L32 53 L13 32 Z"
            fill={`url(#${coreId})`}
            stroke={primary}
            strokeOpacity={unlocked ? 0.75 : 0.3}
            strokeWidth="1.1"
          />
        </>
      )}

      {(family === 'flame' ||
        family === 'sun' ||
        family === 'weekend' ||
        family === 'voice' ||
        family === 'camera' ||
        family === 'strength' ||
        family === 'precision' ||
        family === 'checkin') && (
        <>
          {/* Medaglione ottagonale sfaccettato */}
          <path
            d="M21 6 L43 6 L58 21 L58 43 L43 58 L21 58 L6 43 L6 21 Z"
            fill={`url(#${gradId})`}
            stroke={light}
            strokeOpacity={unlocked ? 0.65 : 0.25}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M23.5 11.5 L40.5 11.5 L52.5 23.5 L52.5 40.5 L40.5 52.5 L23.5 52.5 L11.5 40.5 L11.5 23.5 Z"
            fill={`url(#${coreId})`}
            stroke={primary}
            strokeOpacity={unlocked ? 0.75 : 0.3}
            strokeWidth="1.1"
          />
        </>
      )}

      {/* Riflesso bevel discreto */}
      <ellipse cx="26" cy="20" rx="10" ry="4" fill="#ffffff" fillOpacity={unlocked ? 0.1 : 0.03} transform="rotate(-18 26 20)" />

      {/* ─── CONTENUTO CENTRALE: INCISIONE NUMERICA O GLIFO UNICO ─── */}
      {engraved ? (
        <text
          x="32"
          y={family === 'iron' ? 36 : 36.5}
          textAnchor="middle"
          fontSize={engraved.length >= 4 ? '12.5' : engraved.length === 3 ? '14.5' : '16.5'}
          fontWeight="900"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill={unlocked ? light : '#94a3b8'}
          letterSpacing="-0.5"
        >
          {engraved}
        </text>
      ) : family === 'flame' ? (
        <path
          d="M32 16 C35 23 44 26 42 37 C41 44 37 47 32 47 C27 47 22 43 22 36 C22 30 27 26 28 22 C29 25 30 26 30 26 C31 22 32 19 32 16 Z"
          fill={primary}
          stroke={light}
          strokeOpacity={unlocked ? 0.6 : 0.25}
          strokeWidth="1"
        />
      ) : family === 'sun' ? (
        <g stroke={primary} strokeWidth="2.2" strokeLinecap="round" fill="none">
          <path d="M18 39 H46" />
          <path d="M22 39 A10 10 0 0 1 42 39" fill={primary} fillOpacity={unlocked ? 0.35 : 0.15} />
          <path d="M32 18 V23" />
          <path d="M21 24 L24.5 27.5" />
          <path d="M43 24 L39.5 27.5" />
        </g>
      ) : family === 'weekend' ? (
        <g fill="none" stroke={primary} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M17 42 L26 24 L34 36 L39 28 L47 42 Z" fill={primary} fillOpacity={unlocked ? 0.3 : 0.1} />
          <circle cx="43" cy="21" r="3" fill={light} stroke="none" />
        </g>
      ) : family === 'voice' ? (
        <g stroke={primary} strokeWidth="2.8" strokeLinecap="round">
          <path d="M21 30 V35" />
          <path d="M26.5 24 V41" />
          <path d="M32 19 V46" />
          <path d="M37.5 25 V40" />
          <path d="M43 29 V36" />
        </g>
      ) : family === 'camera' ? (
        <g fill="none" stroke={primary} strokeWidth="2.1" strokeLinejoin="round">
          <rect x="18" y="24" width="28" height="19" rx="4" fill={primary} fillOpacity={unlocked ? 0.18 : 0.08} />
          <path d="M26 24 L28.5 20 H35.5 L38 24" />
          <circle cx="32" cy="33.5" r="5" fill={deep} />
        </g>
      ) : family === 'strength' ? (
        <path
          d="M35 16 L21 34 H31 L29 48 L43 30 H33 Z"
          fill={primary}
          stroke={light}
          strokeOpacity={unlocked ? 0.65 : 0.25}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ) : family === 'precision' ? (
        <g fill="none" stroke={primary} strokeWidth="2" strokeLinecap="round">
          <circle cx="32" cy="32" r="11" />
          <circle cx="32" cy="32" r="5" />
          <circle cx="32" cy="32" r="2" fill={light} stroke="none" />
          <path d="M32 17 V21 M32 43 V47 M17 32 H21 M43 32 H47" />
        </g>
      ) : (
        <path
          d="M21 33 L29 41 L43 24"
          fill="none"
          stroke={unlocked ? light : '#94a3b8'}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};
