import React, { useState, useMemo } from 'react';
import { Flame, Info } from 'lucide-react';
import {
  MuscleGroup,
  MuscleVolumeDetail,
  VolumeStatusType,
  MUSCLE_BENCHMARKS,
} from '../../../utils/muscleVolumeCalculator';

interface AnatomicalVolumeHeatmapProps {
  muscleDetails: MuscleVolumeDetail[];
  selectedMuscle: MuscleGroup | null;
  onSelectMuscle: (muscle: MuscleGroup | null) => void;
}

interface HeatmapZone {
  id: string;
  muscleGroup: MuscleGroup;
  label: string;
  view: 'front' | 'back';
  path: string;
}

const HEATMAP_ZONES: HeatmapZone[] = [
  // ── ANTERIORE ──
  {
    id: 'petto_dx',
    muscleGroup: 'Petto',
    label: 'Petto',
    view: 'front',
    path: 'M118 78 C112 76 96 78 90 85 C86 92 88 108 94 114 C104 118 116 114 118 108 Z',
  },
  {
    id: 'petto_sx',
    muscleGroup: 'Petto',
    label: 'Petto',
    view: 'front',
    path: 'M122 78 C128 76 144 78 150 85 C154 92 152 108 146 114 C136 118 124 114 122 108 Z',
  },
  {
    id: 'spalle_ant_dx',
    muscleGroup: 'Spalle',
    label: 'Spalle (Deltoide Ant/Lat)',
    view: 'front',
    path: 'M86 76 C79 80 73 91 75 103 C81 105 88 98 88 88 Z',
  },
  {
    id: 'spalle_ant_sx',
    muscleGroup: 'Spalle',
    label: 'Spalle (Deltoide Ant/Lat)',
    view: 'front',
    path: 'M154 76 C161 80 167 91 165 103 C159 105 152 98 152 88 Z',
  },
  {
    id: 'bicipite_dx',
    muscleGroup: 'Bicipiti',
    label: 'Bicipiti',
    view: 'front',
    path: 'M74 104 C68 112 66 128 70 138 C75 140 80 134 80 120 Z',
  },
  {
    id: 'bicipite_sx',
    muscleGroup: 'Bicipiti',
    label: 'Bicipiti',
    view: 'front',
    path: 'M166 104 C172 112 174 128 170 138 C165 140 160 134 160 120 Z',
  },
  {
    id: 'avambraccio_dx_f',
    muscleGroup: 'Avambracci',
    label: 'Avambracci',
    view: 'front',
    path: 'M68 142 C60 152 56 168 54 182 L60 186 C64 172 70 158 74 146 Z',
  },
  {
    id: 'avambraccio_sx_f',
    muscleGroup: 'Avambracci',
    label: 'Avambracci',
    view: 'front',
    path: 'M172 142 C180 152 184 168 186 182 L180 186 C176 172 170 158 166 146 Z',
  },
  {
    id: 'addome_retto',
    muscleGroup: 'Addome',
    label: 'Addome & Core',
    view: 'front',
    path: 'M109 118 H131 V174 H109 Z',
  },
  {
    id: 'obliqui_dx',
    muscleGroup: 'Addome',
    label: 'Addome & Obliqui',
    view: 'front',
    path: 'M98 122 C92 134 94 158 98 170 H106 V122 Z',
  },
  {
    id: 'obliqui_sx',
    muscleGroup: 'Addome',
    label: 'Addome & Obliqui',
    view: 'front',
    path: 'M142 122 C148 134 146 158 142 170 H134 V122 Z',
  },
  {
    id: 'quad_dx',
    muscleGroup: 'Quadricipiti',
    label: 'Quadricipiti',
    view: 'front',
    path: 'M92 196 C86 210 88 250 94 280 C104 282 114 260 114 220 C114 200 106 194 92 196 Z',
  },
  {
    id: 'quad_sx',
    muscleGroup: 'Quadricipiti',
    label: 'Quadricipiti',
    view: 'front',
    path: 'M148 196 C154 210 152 250 146 280 C136 282 126 260 126 220 C126 200 134 194 148 196 Z',
  },
  {
    id: 'polp_dx_f',
    muscleGroup: 'Polpacci',
    label: 'Polpacci',
    view: 'front',
    path: 'M92 296 C88 310 88 335 94 350 C98 348 102 330 102 305 Z',
  },
  {
    id: 'polp_sx_f',
    muscleGroup: 'Polpacci',
    label: 'Polpacci',
    view: 'front',
    path: 'M148 296 C152 310 152 335 146 350 C142 348 138 330 138 305 Z',
  },

  // ── POSTERIORE ──
  {
    id: 'trapezio_sup',
    muscleGroup: 'Trapezio',
    label: 'Trapezio',
    view: 'back',
    path: 'M120 54 L104 68 L86 76 C94 88 116 88 120 92 C124 88 146 88 154 76 L136 68 Z',
  },
  {
    id: 'spalle_post_dx',
    muscleGroup: 'Spalle',
    label: 'Spalle (Deltoide Post.)',
    view: 'back',
    path: 'M84 76 C76 82 74 94 76 104 C82 102 86 92 88 84 Z',
  },
  {
    id: 'spalle_post_sx',
    muscleGroup: 'Spalle',
    label: 'Spalle (Deltoide Post.)',
    view: 'back',
    path: 'M156 76 C164 82 166 94 164 104 C158 102 154 92 152 84 Z',
  },
  {
    id: 'dorso_dx',
    muscleGroup: 'Dorso',
    label: 'Dorso (Gran Dorsale)',
    view: 'back',
    path: 'M92 98 C86 116 88 144 98 160 C106 156 114 140 116 118 C108 104 98 98 92 98 Z',
  },
  {
    id: 'dorso_sx',
    muscleGroup: 'Dorso',
    label: 'Dorso (Gran Dorsale)',
    view: 'back',
    path: 'M148 98 C154 116 152 144 142 160 C134 156 126 140 124 118 C132 104 142 98 148 98 Z',
  },
  {
    id: 'tricipite_dx',
    muscleGroup: 'Tricipiti',
    label: 'Tricipiti',
    view: 'back',
    path: 'M74 106 C68 116 66 130 70 142 C76 140 80 130 80 116 Z',
  },
  {
    id: 'tricipite_sx',
    muscleGroup: 'Tricipiti',
    label: 'Tricipiti',
    view: 'back',
    path: 'M166 106 C172 116 174 130 170 142 C164 140 160 130 160 116 Z',
  },
  {
    id: 'lombari',
    muscleGroup: 'Lombari',
    label: 'Lombari / Erettori',
    view: 'back',
    path: 'M111 144 H129 V178 H111 Z',
  },
  {
    id: 'gluteo_dx',
    muscleGroup: 'Glutei',
    label: 'Glutei',
    view: 'back',
    path: 'M118 182 C104 180 92 188 90 206 C90 220 102 226 118 222 Z',
  },
  {
    id: 'gluteo_sx',
    muscleGroup: 'Glutei',
    label: 'Glutei',
    view: 'back',
    path: 'M122 182 C136 180 148 188 150 206 C150 220 138 226 122 222 Z',
  },
  {
    id: 'femorale_dx',
    muscleGroup: 'Femorali',
    label: 'Femorali',
    view: 'back',
    path: 'M92 226 C88 240 88 266 96 284 C104 282 112 264 114 230 Z',
  },
  {
    id: 'femorale_sx',
    muscleGroup: 'Femorali',
    label: 'Femorali',
    view: 'back',
    path: 'M148 226 C152 240 152 266 144 284 C136 282 128 264 126 230 Z',
  },
  {
    id: 'polpaccio_dx',
    muscleGroup: 'Polpacci',
    label: 'Polpacci',
    view: 'back',
    path: 'M90 294 C84 310 86 332 94 346 C100 344 104 326 104 300 Z',
  },
  {
    id: 'polpaccio_sx',
    muscleGroup: 'Polpacci',
    label: 'Polpacci',
    view: 'back',
    path: 'M150 294 C156 310 154 332 146 346 C140 344 136 326 136 300 Z',
  },
];

const BODY_SILHOUETTE_PATH =
  'M120 18 C112 18 108 26 108 36 C108 46 112 52 120 52 C128 52 132 46 132 36 C132 26 128 18 120 18 Z ' +
  'M114 52 L100 62 L80 75 L62 105 L52 145 L48 185 L56 195 L64 165 L72 135 L80 120 L84 155 L86 210 L88 240 ' +
  'L82 300 L84 355 L96 360 L104 305 L112 250 L120 230 L128 250 L136 305 L144 360 L156 355 L158 300 L152 240 ' +
  'L154 210 L156 155 L160 120 L168 135 L176 165 L184 195 L192 185 L188 145 L178 105 L160 75 L140 62 L126 52 Z';

function getHeatmapStyle(
  detail: MuscleVolumeDetail | undefined,
  isSelected: boolean,
  isHovered: boolean
): { fill: string; stroke: string; opacity: number; filter: string } {
  if (!detail || detail.effectiveVolume <= 0) {
    return {
      fill: isHovered ? '#1e293b' : '#111827',
      stroke: isSelected ? '#fbbf24' : '#263244',
      opacity: 0.75,
      filter: 'none',
    };
  }

  const statusColors: Record<
    VolumeStatusType,
    { fill: string; stroke: string; glow: string }
  > = {
    under_mv: { fill: '#64748b', stroke: '#94a3b8', glow: 'none' },
    under_mev: { fill: '#f59e0b', stroke: '#fbbf24', glow: 'drop-shadow(0 0 5px rgba(245,158,11,0.45))' },
    in_mev: { fill: '#0ea5e9', stroke: '#38bdf8', glow: 'drop-shadow(0 0 6px rgba(14,165,233,0.5))' },
    in_mav: { fill: '#10b981', stroke: '#34d399', glow: 'drop-shadow(0 0 8px rgba(16,185,129,0.65))' },
    near_mrv: { fill: '#f97316', stroke: '#fb923c', glow: 'drop-shadow(0 0 8px rgba(249,115,22,0.65))' },
    above_mrv: { fill: '#ef4444', stroke: '#f87171', glow: 'drop-shadow(0 0 10px rgba(239,68,68,0.8))' },
  };

  const c = statusColors[detail.statusType];
  return {
    fill: c.fill,
    stroke: isSelected ? '#ffffff' : c.stroke,
    opacity: isSelected || isHovered ? 0.98 : 0.82,
    filter: isSelected ? 'drop-shadow(0 0 10px rgba(251,191,36,0.9))' : c.glow,
  };
}

export const AnatomicalVolumeHeatmap: React.FC<AnatomicalVolumeHeatmapProps> = ({
  muscleDetails,
  selectedMuscle,
  onSelectMuscle,
}) => {
  const [hoveredMuscle, setHoveredMuscle] = useState<MuscleGroup | null>(null);

  const detailByMuscle = useMemo(() => {
    const map = new Map<MuscleGroup, MuscleVolumeDetail>();
    muscleDetails.forEach((d) => map.set(d.muscleGroup, d));
    return map;
  }, [muscleDetails]);

  const activeInspectionMuscle = hoveredMuscle || selectedMuscle;
  const activeDetail = activeInspectionMuscle ? detailByMuscle.get(activeInspectionMuscle) : undefined;
  const activeBenchmark = activeInspectionMuscle ? MUSCLE_BENCHMARKS[activeInspectionMuscle] : undefined;

  const renderFigure = (side: 'front' | 'back', title: string) => {
    const zones = HEATMAP_ZONES.filter((z) => z.view === side);

    return (
      <div className="flex flex-col items-center flex-1 min-w-[140px]">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
          {title}
        </span>
        <svg viewBox="0 0 240 375" className="w-full max-w-[195px] h-auto select-none drop-shadow-2xl">
          <defs>
            <linearGradient id={`heatmap-body-${side}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0d131f" />
              <stop offset="100%" stopColor="#070a10" />
            </linearGradient>
          </defs>
          <path
            d={BODY_SILHOUETTE_PATH}
            fill={`url(#heatmap-body-${side})`}
            stroke="#1e293b"
            strokeWidth="1.5"
          />
          {zones.map((z) => {
            const detail = detailByMuscle.get(z.muscleGroup);
            const isSelected = selectedMuscle === z.muscleGroup;
            const isHovered = hoveredMuscle === z.muscleGroup;
            const st = getHeatmapStyle(detail, isSelected, isHovered);

            return (
              <path
                key={z.id}
                d={z.path}
                fill={st.fill}
                stroke={st.stroke}
                strokeWidth={isSelected ? '2.2' : '1.2'}
                fillOpacity={st.opacity}
                style={{ filter: st.filter, cursor: 'pointer', transition: 'all 180ms ease' }}
                onMouseEnter={() => setHoveredMuscle(z.muscleGroup)}
                onMouseLeave={() => setHoveredMuscle(null)}
                onClick={() =>
                  onSelectMuscle(selectedMuscle === z.muscleGroup ? null : z.muscleGroup)
                }
              />
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="rounded-3xl bg-[#090d14] border border-slate-800/90 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xl relative overflow-hidden h-full">
      <div className="absolute -top-16 -left-16 w-48 h-48 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3 z-10">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Flame className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider">
              Mappa dei Distretti (Heatmap)
            </h4>
            <p className="text-[10px] text-slate-400">
              Clicca un muscolo per filtrare il trend settimanale
            </p>
          </div>
        </div>
        {selectedMuscle && (
          <button
            type="button"
            onClick={() => onSelectMuscle(null)}
            className="text-[10px] font-black text-amber-400 hover:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg cursor-pointer"
          >
            Reset ({selectedMuscle})
          </button>
        )}
      </div>

      {/* Sagome Fronte + Retro affiancate */}
      <div className="flex items-center justify-center gap-2 sm:gap-4 py-1 z-10">
        {renderFigure('front', 'Anteriore')}
        <div className="w-px h-52 bg-slate-800/70 hidden sm:block" />
        {renderFigure('back', 'Posteriore')}
      </div>

      {/* Pannello Ispezione Distretto */}
      <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3 z-10 min-h-[78px] flex flex-col justify-center">
        {activeInspectionMuscle && activeBenchmark ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-white flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                {activeInspectionMuscle}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200">
                {activeDetail ? activeDetail.statusLabel : '0 serie nel periodo'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[10px] font-mono pt-0.5">
              <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
                <span className="text-slate-500 block">Effettive/sett</span>
                <span className="text-amber-400 font-black text-xs">
                  {activeDetail ? activeDetail.effectiveVolume.toFixed(1) : '0.0'} set
                </span>
              </div>
              <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
                <span className="text-slate-500 block">Dir + Ind</span>
                <span className="text-white font-bold text-xs">
                  {activeDetail ? `${activeDetail.directSets} + ${activeDetail.indirectSets}` : '0 + 0'}
                </span>
              </div>
              <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
                <span className="text-slate-500 block">MAV / MRV</span>
                <span className="text-emerald-400 font-bold text-xs">
                  {activeBenchmark.mav} / {activeBenchmark.mrv}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Info className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Passa il mouse o clicca su un distretto per visualizzare serie dirette, indirette e soglie MV/MEV/MAV/MRV.
            </span>
          </div>
        )}
      </div>

      {/* Legenda Cromatica Landmark */}
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[10px] font-bold text-slate-400 pt-1 border-t border-slate-800/70 z-10">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-700 border border-slate-600" />
          0 / &lt;MV
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
          &lt;MEV
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
          MEV
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          MAV Ottimale
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-orange-500" />
          Near MRV
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
          &gt;MRV
        </span>
      </div>
    </div>
  );
};
