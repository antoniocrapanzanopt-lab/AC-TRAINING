import React from 'react';

interface RankCrestIconProps {
  rankId: string;
  color: string;
  size?: number;
  locked?: boolean;
  className?: string;
}

const getTierLevel = (rankId: string): 0 | 1 | 2 | 3 | 4 | 5 => {
  switch (rankId) {
    case 'immortale':
    case 'titano':
    case 'campione_eterno':
    case 'leggenda':
      return 5;
    case 'gran_maestro':
    case 'maestro_armi':
      return 4;
    case 'cavaliere_elite':
    case 'cavaliere_onore':
    case 'cavaliere_giurato':
      return 3;
    case 'cavaliere':
    case 'guardia':
      return 2;
    case 'portastendardo':
    case 'scudiero':
      return 1;
    default:
      return 0;
  }
};

/**
 * Stemma / Crest araldico vettoriale multilivello che evolve visivamente
 * salendo di rango da 0% (scudo forgiato base) fino al 100% (stemma alato con corona).
 */
export const RankCrestIcon: React.FC<RankCrestIconProps> = ({
  rankId,
  color,
  size = 44,
  locked = false,
  className = '',
}) => {
  const tier = getTierLevel(rankId);
  const isMythic = rankId === 'gran_maestro';
  const baseColor = locked ? '#475569' : color;
  const darkShade = locked ? '#0f172a' : '#020617';
  const highlight = locked ? '#64748b' : '#ffffff';
  const gradId = `crest-grad-${rankId}-${size}-${locked ? 'l' : 'u'}`;
  const coreGradId = `crest-core-${rankId}-${size}-${locked ? 'l' : 'u'}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={
        locked
          ? { opacity: 0.55 }
          : { filter: `drop-shadow(0 0 ${tier >= 3 ? 10 : 6}px ${baseColor}88)` }
      }
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="12" y1="8" x2="68" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={highlight} stopOpacity={locked ? 0.25 : 0.9} />
          <stop offset="28%" stopColor={baseColor} />
          <stop offset="75%" stopColor={baseColor} stopOpacity={0.78} />
          <stop offset="100%" stopColor={darkShade} />
        </linearGradient>
        <radialGradient id={coreGradId} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor={highlight} stopOpacity={locked ? 0.2 : 0.95} />
          <stop offset="45%" stopColor={baseColor} stopOpacity={0.85} />
          <stop offset="100%" stopColor={darkShade} stopOpacity={0.95} />
        </radialGradient>
      </defs>

      {/* ─── AURA RADIALE (Tier 4 / Tier 5 Prestige) ─── */}
      {tier >= 4 && !locked && (
        <g opacity={tier === 5 || isMythic ? 0.8 : 0.45}>
          <path d="M40 1 L43.5 15 L40 20 L36.5 15 Z" fill={baseColor} />
          <path d="M15 11 L25 22 L22 26 L12 17 Z" fill={baseColor} />
          <path d="M65 11 L55 22 L58 26 L68 17 Z" fill={baseColor} />
          <path d="M4 33 L19 36 L19 40 L4 41 Z" fill={baseColor} />
          <path d="M76 33 L61 36 L61 40 L76 41 Z" fill={baseColor} />
          {tier === 5 && (
            <>
              <circle cx="40" cy="40" r="35" stroke={baseColor} strokeOpacity="0.35" strokeWidth="1" strokeDasharray="4 4" />
              <circle cx="40" cy="40" r="30" stroke={highlight} strokeOpacity="0.22" strokeWidth="0.9" />
            </>
          )}
        </g>
      )}

      {/* ─── ALI ARALDICHE (Tier 3+) ─── */}
      {tier >= 3 && (
        <g opacity={locked ? 0.4 : 0.95}>
          {/* Ala Sinistra */}
          <path
            d="M22 28 L6 18 L12 31 L4 34 L14 42 L9 48 L22 48 Z"
            fill={`url(#${gradId})`}
            stroke={baseColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Ala Destra */}
          <path
            d="M58 28 L74 18 L68 31 L76 34 L66 42 L71 48 L58 48 Z"
            fill={`url(#${gradId})`}
            stroke={baseColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* ─── LAME / PUNTE LATERALI (Tier 2) ─── */}
      {tier === 2 && (
        <g opacity={locked ? 0.45 : 0.9}>
          <path
            d="M21 28 L10 22 L17 38 L22 44 Z"
            fill={`url(#${gradId})`}
            stroke={baseColor}
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <path
            d="M59 28 L70 22 L63 38 L58 44 Z"
            fill={`url(#${gradId})`}
            stroke={baseColor}
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* ─── CORONA REALE IN CIMA (Tier 4 & Tier 5 Prestige) ─── */}
      {tier >= 4 && (
        <path
          d={tier === 5
            ? 'M23 21 L19 7 L31 14 L40 2 L49 14 L61 7 L57 21 Z'
            : 'M26 20 L23 8 L33 14 L40 5 L47 14 L57 8 L54 20 Z'}
          fill={`url(#${gradId})`}
          stroke={tier === 5 || (isMythic && !locked) ? '#ffffff' : baseColor}
          strokeOpacity={tier === 5 ? 0.8 : 1}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {/* ─── PUNTA SUPERIORE (Tier 1–3) ─── */}
      {tier >= 1 && tier < 4 && (
        <path
          d="M32 19 L40 9 L48 19 Z"
          fill={`url(#${gradId})`}
          stroke={baseColor}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      )}

      {/* ─── CORPO SCUDO ESTERNO METALLICO ─── */}
      <path
        d="M40 16 L62 24 L59 50 C57 60 49 67 40 72 C31 67 23 60 21 50 L18 24 Z"
        fill={`url(#${gradId})`}
        stroke={locked ? '#334155' : highlight}
        strokeOpacity={locked ? 0.7 : 0.55}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* ─── INTERNO SCUDO SCURO CON BORDO LUMINOSO ─── */}
      <path
        d="M40 22 L56 28 L53.8 48.5 C52.2 56.5 46.2 61.8 40 66 C33.8 61.8 27.8 56.5 26.2 48.5 L24 28 Z"
        fill={darkShade}
        stroke={baseColor}
        strokeOpacity={locked ? 0.35 : 0.7}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* ─── RIFLESSO DIAGONALE BEVEL ─── */}
      <path
        d="M40 22 L56 28 L54.6 40 L40 31 L25.4 40 L24 28 Z"
        fill={highlight}
        fillOpacity={locked ? 0.04 : 0.14}
      />

      {/* ─── CHEVRON INTERNI (Tier 1+) ─── */}
      {tier >= 1 && (
        <path
          d="M30 43 L40 50 L50 43 L48.5 49 L40 55.5 L31.5 49 Z"
          fill={baseColor}
          fillOpacity={locked ? 0.25 : 0.85}
        />
      )}
      {tier >= 3 && (
        <path
          d="M32 52 L40 58 L48 52 L46.5 57 L40 62 L33.5 57 Z"
          fill={highlight}
          fillOpacity={locked ? 0.12 : 0.45}
        />
      )}

      {/* ─── NUCLEO DIAMANTE CENTRALE ─── */}
      <path
        d="M40 27 L47 36 L40 45 L33 36 Z"
        fill={`url(#${coreGradId})`}
        stroke={locked ? '#475569' : highlight}
        strokeOpacity={locked ? 0.4 : 0.75}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M40 29 L43.5 36 L40 36 Z"
        fill={highlight}
        fillOpacity={locked ? 0.1 : 0.65}
      />
    </svg>
  );
};
