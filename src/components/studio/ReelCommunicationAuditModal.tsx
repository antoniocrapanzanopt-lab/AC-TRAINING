import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Video,
  Volume2,
  Type,
  Target,
  Check,
  Sparkles,
  History,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { InstagramContent } from '../../types/inboxAndContent';
import {
  AuditCategory,
  CriterionRating,
  CommunicationCriterionKey,
  COMMUNICATION_CRITERIA,
  AuditSectionScores,
  formatItalianMonth,
  getCurrentMonthKey,
} from '../../types/productivity';
import { useContents } from '../../context/ContentsContext';
import { useStudioProductivity } from '../../context/StudioProductivityContext';

interface ReelCommunicationAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialContent?: InstagramContent | null;
}

type AuditModalView = 'new_audit' | 'history';
type AuditStep = AuditCategory | 'focus';

const RATING_OPTIONS: {
  value: CriterionRating;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'ok',
    label: 'OK',
    activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  },
  {
    value: 'improve',
    label: 'Da migliorare',
    activeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  },
  {
    value: 'priority',
    label: 'Priorità',
    activeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
  },
];

const CATEGORY_TABS: {
  id: AuditStep;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'video',
    label: '1. Solo Video',
    subtitle: 'Guarda il Reel senza audio',
    icon: Video,
  },
  {
    id: 'audio',
    label: '2. Solo Audio',
    subtitle: 'Ascolta senza guardare lo schermo',
    icon: Volume2,
  },
  {
    id: 'text',
    label: '3. Solo Testo',
    subtitle: 'Leggi script, sottotitoli e CTA',
    icon: Type,
  },
  {
    id: 'focus',
    label: '4. Focus del Mese',
    subtitle: 'Scegli 1 solo elemento',
    icon: Target,
  },
];

export const ReelCommunicationAuditModal: React.FC<ReelCommunicationAuditModalProps> = ({
  isOpen,
  onClose,
  initialContent,
}) => {
  const { contents } = useContents();
  const { reelAudits, monthlyFocus, saveReelAudit, removeReelAudit } =
    useStudioProductivity();

  const reelList = useMemo(
    () => contents.filter((c) => c.type === 'reel'),
    [contents]
  );

  const [view, setView] = useState<AuditModalView>('new_audit');
  const [step, setStep] = useState<AuditStep>('video');
  const [selectedContentId, setSelectedContentId] = useState<string>(
    initialContent?.id || ''
  );
  const [manualTitle, setManualTitle] = useState<string>(
    initialContent?.title || ''
  );

  const [videoScores, setVideoScores] = useState<AuditSectionScores>({});
  const [audioScores, setAudioScores] = useState<AuditSectionScores>({});
  const [textScores, setTextScores] = useState<AuditSectionScores>({});
  const [selectedFocusKey, setSelectedFocusKey] = useState<
    CommunicationCriterionKey | ''
  >('');
  const [actionRule, setActionRule] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setView('new_audit');
    setStep('video');
    setSelectedContentId(initialContent?.id || '');
    setManualTitle(initialContent?.title || '');
    setVideoScores({});
    setAudioScores({});
    setTextScores({});
    setSelectedFocusKey(monthlyFocus?.element_key || '');
    setActionRule(monthlyFocus?.action_rule || '');
  }, [isOpen, initialContent, monthlyFocus]);

  if (!isOpen) return null;

  const resolvedTitle =
    manualTitle.trim() ||
    reelList.find((r) => r.id === selectedContentId)?.title ||
    'Reel senza titolo';

  const getScoreMap = (cat: AuditCategory): AuditSectionScores => {
    if (cat === 'video') return videoScores;
    if (cat === 'audio') return audioScores;
    return textScores;
  };

  const setCriterionRating = (
    cat: AuditCategory,
    key: CommunicationCriterionKey,
    rating: CriterionRating
  ) => {
    const updater = (prev: AuditSectionScores): AuditSectionScores => ({
      ...prev,
      [key]: rating,
    });
    if (cat === 'video') setVideoScores(updater);
    else if (cat === 'audio') setAudioScores(updater);
    else setTextScores(updater);
  };

  const setSectionNotes = (cat: AuditCategory, notes: string) => {
    const updater = (prev: AuditSectionScores): AuditSectionScores => ({
      ...prev,
      notes,
    });
    if (cat === 'video') setVideoScores(updater);
    else if (cat === 'audio') setAudioScores(updater);
    else setTextScores(updater);
  };

  const getCriterionRating = (
    key: CommunicationCriterionKey,
    cat: AuditCategory
  ): CriterionRating | undefined => {
    return getScoreMap(cat)[key];
  };

  const handleSave = async (applyAsMonthlyFocus: boolean) => {
    if (!resolvedTitle.trim() || isSaving) return;
    if (applyAsMonthlyFocus && !selectedFocusKey) return;

    setIsSaving(true);
    try {
      const saved = await saveReelAudit(
        {
          content_id: selectedContentId || null,
          reel_title: resolvedTitle,
          video_scores: videoScores,
          audio_scores: audioScores,
          text_scores: textScores,
          selected_focus_key: selectedFocusKey || null,
          selected_focus_note: actionRule.trim() || null,
        },
        applyAsMonthlyFocus,
        actionRule.trim() || null
      );
      if (saved) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const currentMonthLabel = formatItalianMonth(getCurrentMonthKey());

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-[#0B0F17] border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                Gestione Comunicazione — Audit Reel 3 Livelli
              </h2>
              <p className="text-xs text-slate-400">
                Analizza Solo Video, Solo Audio, Solo Testo e scegli 1 solo elemento per {currentMonthLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setView('new_audit')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  view === 'new_audit'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Nuovo Audit
              </button>
              <button
                type="button"
                onClick={() => setView('history')}
                className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                  view === 'history'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Storico ({reelAudits.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              aria-label="Chiudi"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 custom-scrollbar">
          {view === 'history' ? (
            reelAudits.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-slate-900/50 border border-slate-800 space-y-2">
                <p className="text-sm font-bold text-slate-300">
                  Nessun audit salvato finora
                </p>
                <p className="text-xs text-slate-500">
                  Prendi un Reel pubblicato o registrato ed esegui la tua prima analisi a 3 livelli.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reelAudits.map((audit) => {
                  const focusMeta = COMMUNICATION_CRITERIA.find(
                    (c) => c.key === audit.selected_focus_key
                  );
                  return (
                    <div
                      key={audit.id}
                      className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">
                            {audit.reel_title}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(audit.created_at).toLocaleDateString('it-IT', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        {focusMeta && (
                          <p className="text-xs text-amber-300 font-semibold">
                            Focus scelto: {focusMeta.label}
                            {audit.selected_focus_note ? ` — "${audit.selected_focus_note}"` : ''}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void removeReelAudit(audit.id)}
                        className="self-start sm:self-auto p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
                        title="Elimina audit"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <>
              {/* SELEZIONE REEL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">
                    Reel da analizzare (dalla Pipeline)
                  </label>
                  <select
                    value={selectedContentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedContentId(nextId);
                      const found = reelList.find((r) => r.id === nextId);
                      if (found) setManualTitle(found.title);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    <option value="">— Seleziona un Reel o scrivi titolo manuale —</option>
                    {reelList.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400">
                    Titolo Reel *
                  </label>
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="es. Stacco rumeno: perché senti i lombari"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* STEPPER 4 FASI */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CATEGORY_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = step === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStep(tab.id)}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                        isActive
                          ? 'bg-amber-500/15 border-amber-400/70 text-white'
                          : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-black">
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            isActive ? 'text-amber-400' : 'text-slate-500'
                          }`}
                        />
                        <span>{tab.label}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 line-clamp-1">
                        {tab.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* CONTENUTO STEP ATTIVO */}
              {step !== 'focus' ? (
                <div className="space-y-3">
                  {COMMUNICATION_CRITERIA.filter((c) => c.category === step).map(
                    (criterion) => {
                      const currentRating = getCriterionRating(criterion.key, step);
                      return (
                        <div
                          key={criterion.key}
                          className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <h4 className="text-sm font-bold text-white">
                              {criterion.label}
                            </h4>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {criterion.hint}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {RATING_OPTIONS.map((opt) => {
                              const selected = currentRating === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setCriterionRating(step, criterion.key, opt.value)
                                  }
                                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                    selected
                                      ? opt.activeClass
                                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }
                  )}

                  <div className="space-y-1.5 pt-1">
                    <label className="text-xs font-bold text-slate-300">
                      Osservazioni rapide ({step === 'video' ? 'Solo Video' : step === 'audio' ? 'Solo Audio' : 'Solo Testo'})
                    </label>
                    <textarea
                      rows={2}
                      value={getScoreMap(step).notes || ''}
                      onChange={(e) => setSectionNotes(step, e.target.value)}
                      placeholder="Annota ciò che hai notato guardando/ascoltando solo questo livello..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-black text-amber-200">
                        Stabilisci UN UNICO elemento da migliorare ({currentMonthLabel})
                      </p>
                      <p className="text-xs text-amber-100/80">
                        Per tutti i contenuti di questo mese focalizzati solo su questo punto. Tutto il resto lo cancelli per evitare il perfezionismo.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(['video', 'audio', 'text'] as AuditCategory[]).map((cat) => (
                      <div
                        key={cat}
                        className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2"
                      >
                        <span className="text-[11px] font-mono font-bold uppercase text-slate-400 block">
                          {cat === 'video'
                            ? 'Solo Video'
                            : cat === 'audio'
                              ? 'Solo Audio'
                              : 'Solo Testo'}
                        </span>
                        <div className="space-y-1.5">
                          {COMMUNICATION_CRITERIA.filter((c) => c.category === cat).map(
                            (criterion) => {
                              const rating = getCriterionRating(criterion.key, cat);
                              const isChosen = selectedFocusKey === criterion.key;
                              return (
                                <button
                                  key={criterion.key}
                                  type="button"
                                  onClick={() => setSelectedFocusKey(criterion.key)}
                                  className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                                    isChosen
                                      ? 'bg-amber-400 text-slate-950 border-amber-300 font-black'
                                      : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-amber-500/40'
                                  }`}
                                >
                                  <span className="text-xs truncate">{criterion.label}</span>
                                  {rating === 'priority' && !isChosen && (
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 shrink-0">
                                      Priorità
                                    </span>
                                  )}
                                  {rating === 'improve' && !isChosen && (
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                                      Migliora
                                    </span>
                                  )}
                                  {isChosen && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                              );
                            }
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300">
                      Regola pratica per i prossimi Reel (1 riga chiara)
                    </label>
                    <input
                      type="text"
                      value={actionRule}
                      onChange={(e) => setActionRule(e.target.value)}
                      placeholder="es. Nei primi 2 secondi faccio sempre un gesto di movimento o cambio inquadratura"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}
        {view === 'new_audit' && (
          <div className="px-5 sm:px-6 py-3.5 bg-slate-900/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              {step !== 'video' && (
                <button
                  type="button"
                  onClick={() =>
                    setStep(
                      step === 'focus' ? 'text' : step === 'text' ? 'audio' : 'video'
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                >
                  ← Indietro
                </button>
              )}
              {step !== 'focus' && (
                <button
                  type="button"
                  onClick={() =>
                    setStep(
                      step === 'video' ? 'audio' : step === 'audio' ? 'text' : 'focus'
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-bold cursor-pointer"
                >
                  Prossimo livello →
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving || !resolvedTitle.trim()}
                onClick={() => void handleSave(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Salva solo Audit
              </button>
              <button
                type="button"
                disabled={isSaving || !resolvedTitle.trim() || !selectedFocusKey}
                onClick={() => void handleSave(true)}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isSaving ? 'Salvataggio...' : 'Salva Audit & Imposta Focus del Mese'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
