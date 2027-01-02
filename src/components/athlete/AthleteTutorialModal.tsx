import React, { useEffect, useState } from 'react';
import {
  X,
  BookOpen,
  Gauge,
  Timer,
  Trophy,
  Play,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface AthleteTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartTour?: () => void;
}

type GuideTab = 'parametri' | 'ranghi';

const RPE_OPTIONS = [
  { value: 6, rir: '4+ rep in riserva', desc: 'Leggero / tecnico', color: '#38bdf8' },
  { value: 7, rir: '3 rep in riserva', desc: 'Impegnativo ma fluido', color: '#34d399' },
  { value: 8, rir: '2 rep in riserva', desc: 'Target ideale', color: '#facc15' },
  { value: 9, rir: '1 rep in riserva', desc: 'Quasi al limite', color: '#fb923c' },
  { value: 10, rir: '0 rep in riserva', desc: 'Cedimento totale', color: '#f43f5e' },
];

export const AthleteTutorialModal: React.FC<AthleteTutorialModalProps> = ({
  isOpen,
  onClose,
  onStartTour,
}) => {
  const { effectiveTheme } = useTheme();
  const isDark = effectiveTheme === 'dark';
  const [activeTab, setActiveTab] = useState<GuideTab>('parametri');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#475569';

  const surfaceCard: React.CSSProperties = {
    backgroundColor: isDark ? '#0f172a' : '#f8fafc',
    borderColor: isDark ? '#1e293b' : '#e2e8f0',
  };

  const innerBox: React.CSSProperties = {
    backgroundColor: isDark ? '#020617' : '#ffffff',
    borderColor: isDark ? '#1e293b' : '#cbd5e1',
  };

  const tabs: { id: GuideTab; label: string }[] = [
    { id: 'parametri', label: 'RPE · RIR · TUT' },
    { id: 'ranghi', label: 'Ranghi & Badge' },
  ];

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Guida al Portale Atleta"
    >
      <div
        style={{
          backgroundColor: isDark ? '#020617' : '#ffffff',
          borderColor: isDark ? '#1e293b' : '#cbd5e1',
          color: titleColor,
        }}
        className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden"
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
                backgroundColor: isDark ? 'rgba(34, 211, 238, 0.16)' : '#ecfeff',
                borderColor: isDark ? 'rgba(34, 211, 238, 0.4)' : '#67e8f9',
                color: isDark ? '#22d3ee' : '#0e7490',
              }}
              className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
            >
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 style={{ color: titleColor }} className="text-sm sm:text-base font-black tracking-tight truncate">
                Guida Rapida
              </h2>
              <p style={{ color: mutedColor }} className="text-[11px] truncate">
                Tour interattivo e spiegazione dei parametri
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi guida"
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

        {/* CTA Tour Interattivo Completo */}
        {onStartTour && (
          <div
            style={{
              backgroundColor: isDark ? 'rgba(34, 211, 238, 0.1)' : '#ecfeff',
              borderColor: isDark ? 'rgba(34, 211, 238, 0.35)' : '#67e8f9',
            }}
            className="mx-4 sm:mx-5 mt-3 p-3 rounded-2xl border flex items-center justify-between gap-3 shrink-0"
          >
            <div className="min-w-0">
              <span
                style={{ color: isDark ? '#67e8f9' : '#0e7490' }}
                className="text-xs font-black block truncate"
              >
                Tour Interattivo dell’App
              </span>
              <span style={{ color: mutedColor }} className="text-[11px] block truncate">
                Ti guido dal vivo tra Oggi, Progressi, Avvisi e Profilo
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartTour();
              }}
              style={{
                backgroundColor: isDark ? '#22d3ee' : '#0891b2',
                color: isDark ? '#020617' : '#ffffff',
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black shrink-0 cursor-pointer active:scale-95 transition-transform shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Avvia Tour
            </button>
          </div>
        )}

        {/* Tab Switcher */}
        <div
          style={{ borderColor: isDark ? '#1e293b' : '#e2e8f0' }}
          className="px-4 sm:px-5 pt-3 pb-2.5 border-b shrink-0"
        >
          <div
            style={{
              backgroundColor: isDark ? '#0f172a' : '#f1f5f9',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
            }}
            className="grid grid-cols-2 gap-1 p-1 rounded-2xl border"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  style={
                    active
                      ? {
                          backgroundColor: isDark ? '#22d3ee' : '#0891b2',
                          color: isDark ? '#020617' : '#ffffff',
                        }
                      : { color: mutedColor }
                  }
                  className="py-1.5 px-2 rounded-xl text-[11px] font-black transition-all cursor-pointer truncate"
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
          {activeTab === 'parametri' && (
            <div className="space-y-4">
              <div style={surfaceCard} className="rounded-2xl border p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-cyan-500 shrink-0" />
                  <h3 style={{ color: titleColor }} className="text-sm font-black">
                    Cos’è l’RPE (scala 1–10) & il RIR
                  </h3>
                </div>
                <p style={{ color: mutedColor }} className="text-xs leading-relaxed">
                  L’<strong style={{ color: titleColor }}>RPE</strong> indica quanto è stata dura la serie. Il <strong style={{ color: titleColor }}>RIR</strong> indica quante ripetizioni pulite avevi ancora in riserva (<strong style={{ color: titleColor }}>RPE + RIR = 10</strong>).
                </p>

                <div className="space-y-1.5 pt-1">
                  {RPE_OPTIONS.map((row) => (
                    <div
                      key={row.value}
                      style={innerBox}
                      className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{
                            backgroundColor: `${row.color}22`,
                            borderColor: `${row.color}66`,
                            color: isDark ? row.color : '#0f172a',
                          }}
                          className="px-2 py-0.5 rounded-lg border text-[11px] font-black font-mono shrink-0"
                        >
                          RPE {row.value}
                        </span>
                        <span style={{ color: mutedColor }} className="text-[11px] truncate">
                          {row.desc}
                        </span>
                      </div>
                      <span
                        style={{ color: isDark ? row.color : '#334155' }}
                        className="text-[10px] font-black shrink-0"
                      >
                        {row.rir}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={surfaceCard} className="rounded-2xl border p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Timer className="w-4 h-4 text-amber-500 shrink-0" />
                  <h3 style={{ color: titleColor }} className="text-sm font-black">
                    Cos’è il TUT (es. 3-0-1-0)
                  </h3>
                </div>
                <p style={{ color: mutedColor }} className="text-xs leading-relaxed">
                  Indica i secondi per ogni fase della ripetizione:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { num: '3"', label: 'Discesa', sub: 'Fase eccentrica' },
                    { num: '0"', label: 'Pausa giù', sub: 'Punto basso' },
                    { num: '1"', label: 'Salita', sub: 'Fase concentrica' },
                    { num: '0"', label: 'Pausa su', sub: 'Punto alto' },
                  ].map((p) => (
                    <div
                      key={p.label}
                      style={innerBox}
                      className="rounded-xl border p-2 text-center"
                    >
                      <span className="text-sm font-black font-mono text-amber-500 block">
                        {p.num}
                      </span>
                      <span style={{ color: titleColor }} className="text-[11px] font-black block">
                        {p.label}
                      </span>
                      <span style={{ color: mutedColor }} className="text-[9px] block">
                        {p.sub}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ranghi' && (
            <div className="space-y-3">
              <div style={surfaceCard} className="rounded-2xl border p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                  <h3 style={{ color: titleColor }} className="text-sm font-black">
                    Come funziona il punteggio 0–150
                  </h3>
                </div>
                <p style={{ color: mutedColor }} className="text-xs leading-relaxed">
                  Il tuo rango somma due componenti:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div style={innerBox} className="rounded-xl border p-3 space-y-1">
                    <span className="text-xs font-black font-mono text-cyan-500 block">
                      0–100 · Aderenza
                    </span>
                    <p style={{ color: mutedColor }} className="text-[11px] leading-snug">
                      Calcolata negli ultimi 28 giorni: Sedute (40%), Serie reali (30%), Feedback/RPE (20%) e Check-in (10%).
                    </p>
                  </div>
                  <div style={innerBox} className="rounded-xl border p-3 space-y-1">
                    <span className="text-xs font-black font-mono text-amber-500 block">
                      +0–50 · Bonus Badge
                    </span>
                    <p style={{ color: mutedColor }} className="text-[11px] leading-snug">
                      Punti permanenti dai 29 Badge di Sblocco (costanza, club allenamenti, peso, circonferenze e PR) per raggiungere i ranghi Prestige (101–150).
                    </p>
                  </div>
                </div>
              </div>

              <div style={surfaceCard} className="rounded-2xl border p-3.5 space-y-1.5">
                <h4 style={{ color: titleColor }} className="text-xs font-black uppercase tracking-wider">
                  Consiglio per salire veloce
                </h4>
                <p style={{ color: mutedColor }} className="text-xs leading-relaxed">
                  Registra tutte le serie, lascia sempre l’RPE a fine allenamento e aggiorna peso (almeno 3×/sett.) e misure ogni mese nella sezione <strong style={{ color: titleColor }}>Progressi</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
