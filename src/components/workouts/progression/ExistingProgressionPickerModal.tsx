import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  Check,
  Layers,
  ChevronDown,
  ChevronUp,
  Calendar,
} from 'lucide-react';
import { useProgressions } from '../../../context/ProgressionsContext';
import { ProgressionRuleTemplate, ProgressionMethod } from '../../../types/progression';
import { WeeklyProgressionTimeline } from '../../progressions/WeeklyProgressionTimeline';

interface ExistingProgressionPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  exerciseName?: string;
  currentTarget?: {
    sets?: number;
    reps?: string;
    load_kg?: number;
    rir?: string;
    rest_seconds?: number;
  };
  onApplyTemplate: (
    template: ProgressionRuleTemplate,
    mode: 'linked_template' | 'custom_rule'
  ) => void;
}

type ProgressionPillar = 'all' | 'volume' | 'intensita' | 'densita' | 'difficolta';

const PILLAR_TABS: Array<{ id: ProgressionPillar; label: string }> = [
  { id: 'all', label: 'Tutte' },
  { id: 'volume', label: 'Volume' },
  { id: 'intensita', label: 'Intensità' },
  { id: 'densita', label: 'Densità' },
  { id: 'difficolta', label: 'Difficoltà Esecuzione' },
];

const PILLAR_LABELS: Record<Exclude<ProgressionPillar, 'all'>, string> = {
  volume: 'Volume',
  intensita: 'Intensità',
  densita: 'Densità',
  difficolta: 'Difficoltà Esecuzione',
};

function classifyTemplatePillar(tpl: ProgressionRuleTemplate): Exclude<ProgressionPillar, 'all'> {
  const text = `${tpl.name} ${tpl.description} ${tpl.method}`.toLowerCase();

  if (
    tpl.method === 'tut_progression' ||
    text.includes('tut') ||
    text.includes('tempo sotto tensione') ||
    text.includes('fermo') ||
    text.includes('isometr') ||
    text.includes('eccentric') ||
    text.includes('difficolt') ||
    text.includes('controllo')
  ) {
    return 'difficolta';
  }

  if (
    tpl.method === 'density_progression' ||
    tpl.increments.rest_reduction_seconds ||
    text.includes('densit') ||
    text.includes('recuper')
  ) {
    return 'densita';
  }

  if (
    tpl.method === 'linear_reps' ||
    tpl.method === 'double_progression' ||
    text.includes('serie') ||
    text.includes('ripetizioni') ||
    text.includes('volume')
  ) {
    return 'volume';
  }

  return 'intensita';
}

function getSimpleIncrementLabel(tpl: ProgressionRuleTemplate): string {
  if (tpl.increments.load_increment_kg) return `+${tpl.increments.load_increment_kg} kg/sett.`;
  if (tpl.increments.reps_increment) return `+${tpl.increments.reps_increment} rep/sett.`;
  if (tpl.increments.rest_reduction_seconds) return `-${tpl.increments.rest_reduction_seconds}s rec.`;
  if (tpl.method === 'double_progression') return 'Rep → Peso';
  if (tpl.method === 'deload') return 'Scarico';
  return `${tpl.max_steps} sett.`;
}

function getSimpleSubtitle(tpl: ProgressionRuleTemplate): string {
  switch (tpl.method) {
    case 'linear_load':
      return tpl.increments.load_increment_kg
        ? `Aumenta il carico di +${tpl.increments.load_increment_kg} kg ogni settimana`
        : 'Aumenta il carico di settimana in settimana';
    case 'linear_reps':
      return tpl.increments.reps_increment
        ? `Aggiunge +${tpl.increments.reps_increment} ripetizione a parità di peso`
        : 'Aumenta le ripetizioni a carico fisso';
    case 'double_progression':
      return 'Prima aumenta le ripetizioni, poi aumenta il peso';
    case 'density_progression':
      return 'Riduce leggermente il recupero tra le serie';
    case 'tut_progression':
      return 'Aumenta tempo sotto tensione, pause o controllo esecutivo';
    case 'rir_progression':
    case 'rpe_progression':
      return 'Aumenta gradualmente lo sforzo (RIR / RPE)';
    case 'deload':
      return 'Settimana leggera per recuperare fatica';
    default:
      return tpl.description;
  }
}

function getPillarColor(pillar: Exclude<ProgressionPillar, 'all'>): string {
  switch (pillar) {
    case 'volume':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'intensita':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'densita':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/30';
    case 'difficolta':
      return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
  }
}

const PRIORITY_METHODS: ProgressionMethod[] = [
  'linear_load',
  'linear_reps',
  'double_progression',
  'density_progression',
  'tut_progression',
];

export const ExistingProgressionPickerModal: React.FC<ExistingProgressionPickerModalProps> = ({
  isOpen,
  onClose,
  exerciseName = '',
  currentTarget,
  onApplyTemplate,
}) => {
  const { templates } = useProgressions();
  const [activePillar, setActivePillar] = useState<ProgressionPillar>('all');
  const [showAll, setShowAll] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [previewingTemplate, setPreviewingTemplate] = useState<ProgressionRuleTemplate | null>(null);

  const pillarCounts = useMemo(() => {
    const counts: Record<ProgressionPillar, number> = {
      all: templates.length,
      volume: 0,
      intensita: 0,
      densita: 0,
      difficolta: 0,
    };
    for (const tpl of templates) {
      counts[classifyTemplatePillar(tpl)] += 1;
    }
    return counts;
  }, [templates]);

  const quickTemplates = useMemo(() => {
    const picked: ProgressionRuleTemplate[] = [];
    const seenIds = new Set<string>();

    for (const method of PRIORITY_METHODS) {
      const match = templates.find((t) => t.method === method && !seenIds.has(t.id));
      if (match) {
        picked.push(match);
        seenIds.add(match.id);
      }
    }

    for (const tpl of templates) {
      if (picked.length >= 5) break;
      if (!seenIds.has(tpl.id)) {
        picked.push(tpl);
        seenIds.add(tpl.id);
      }
    }

    return picked;
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const shouldShowFullList = showAll || activePillar !== 'all' || searchTerm.trim().length > 0;
    const baseList = shouldShowFullList ? templates : quickTemplates;
    const q = searchTerm.toLowerCase().trim();

    return baseList.filter((tpl) => {
      if (activePillar !== 'all' && classifyTemplatePillar(tpl) !== activePillar) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.method.toLowerCase().includes(q)
      );
    });
  }, [templates, quickTemplates, showAll, activePillar, searchTerm]);

  if (!isOpen) return null;

  const hiddenCount = Math.max(0, templates.length - quickTemplates.length);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-zinc-950 border border-zinc-800 rounded-3xl w-full max-w-2xl max-h-[85vh] shadow-2xl z-10 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-white truncate">Scegli come far crescere l'esercizio</h2>
              <p className="text-xs text-zinc-400 truncate">
                <span className="font-bold text-amber-300">{exerciseName || 'Esercizio'}</span>
                {currentTarget?.reps && (
                  <span className="ml-1.5 text-zinc-500">
                    ({currentTarget.sets || 3}×{currentTarget.reps}
                    {currentTarget.load_kg ? ` @ ${currentTarget.load_kg} kg` : ''})
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Categorie: Volume / Intensità / Densità / Difficoltà Esecuzione */}
        {!previewingTemplate && (
          <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-zinc-800/80 flex items-center gap-1.5 overflow-x-auto">
            {PILLAR_TABS.map((tab) => {
              const active = activePillar === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePillar(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-amber-400 text-zinc-950 font-black'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-black/15 text-zinc-950' : 'bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {pillarCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Lista Semplice o Anteprima */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {previewingTemplate ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-zinc-900 rounded-2xl border border-zinc-800">
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white truncate">{previewingTemplate.name}</h3>
                  <p className="text-xs text-zinc-400">{getSimpleSubtitle(previewingTemplate)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewingTemplate(null)}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Indietro
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyTemplate(previewingTemplate, 'linked_template');
                      onClose();
                    }}
                    className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs rounded-xl cursor-pointer"
                  >
                    Applica
                  </button>
                </div>
              </div>

              <WeeklyProgressionTimeline
                ruleOrTemplate={previewingTemplate}
                baseTarget={{
                  sets: currentTarget?.sets || 3,
                  reps: currentTarget?.reps || '8-10',
                  load_kg: currentTarget?.load_kg || 60,
                  rir: currentTarget?.rir || 'RIR 2',
                  rest_seconds: currentTarget?.rest_seconds || 90,
                  tut: '3-0-1-0',
                }}
                totalWeeks={previewingTemplate.max_steps || 6}
              />
            </div>
          ) : (
            <>
              {(showAll || searchTerm.trim().length > 0) && (
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cerca protocollo..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              {filteredTemplates.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-bold text-zinc-300">Nessun protocollo in questa categoria</p>
                  <p className="text-xs text-zinc-500">Prova a selezionare "Tutte" o una categoria diversa.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredTemplates.map((tpl) => {
                    const pillar = classifyTemplatePillar(tpl);
                    return (
                      <div
                        key={tpl.id}
                        className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800 hover:border-amber-500/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getPillarColor(pillar)}`}>
                              {PILLAR_LABELS[pillar]}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-300 border border-zinc-700 font-mono">
                              {getSimpleIncrementLabel(tpl)}
                            </span>
                            <h3 className="text-sm font-bold text-white truncate">{tpl.name}</h3>
                          </div>
                          <p className="text-xs text-zinc-400">{getSimpleSubtitle(tpl)}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewingTemplate(tpl)}
                            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                            title="Vedi anteprima settimane"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onApplyTemplate(tpl, 'linked_template');
                              onClose();
                            }}
                            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            <span>Applica</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {activePillar === 'all' && hiddenCount > 0 && !searchTerm.trim() && (
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="w-full py-2.5 rounded-xl border border-dashed border-zinc-800 hover:border-zinc-700 text-xs font-bold text-zinc-400 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {showAll ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Mostra solo i principali</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Mostra tutti i protocolli avanzati ({templates.length})</span>
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
