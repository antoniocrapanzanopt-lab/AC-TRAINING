import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Moon,
  CheckCircle2,
  Plus,
  Clock,
  Star,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { useStudioProductivity } from '../../context/StudioProductivityContext';
import {
  QUADRANT_META,
  getLocalDateKey,
  getTomorrowDateKey,
} from '../../types/productivity';

interface EveningCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EveningCheckModal: React.FC<EveningCheckModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    tasks,
    dailyReviews,
    pomodorosTodayCount,
    addTask,
    assignToTop3,
    removeFromTop3,
    saveDailyReview,
  } = useStudioProductivity();

  const todayKey = getLocalDateKey();
  const tomorrowKey = getTomorrowDateKey();

  const todayTop3 = useMemo(
    () =>
      tasks
        .filter((t) => t.top3_date === todayKey && t.top3_slot)
        .sort((a, b) => (a.top3_slot || 99) - (b.top3_slot || 99)),
    [tasks, todayKey]
  );

  const tomorrowTop3 = useMemo(
    () =>
      tasks
        .filter((t) => t.top3_date === tomorrowKey && t.top3_slot)
        .sort((a, b) => (a.top3_slot || 99) - (b.top3_slot || 99)),
    [tasks, tomorrowKey]
  );

  // Task aperti nei Serbatoi 1 e 2 pronti per essere promossi a domani
  const candidatesForTomorrow = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.is_completed &&
          (t.quadrant === 1 || t.quadrant === 2) &&
          t.top3_date !== tomorrowKey
      ),
    [tasks, tomorrowKey]
  );

  const existingTodayReview = useMemo(
    () => dailyReviews.find((r) => r.review_date === todayKey),
    [dailyReviews, todayKey]
  );

  const [rating, setRating] = useState<number>(4);
  const [whatWorked, setWhatWorked] = useState<string>('');
  const [whatToImprove, setWhatToImprove] = useState<string>('');
  const [newTomorrowTitle, setNewTomorrowTitle] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setRating(existingTodayReview?.day_rating ?? 4);
    setWhatWorked(existingTodayReview?.what_worked ?? '');
    setWhatToImprove(existingTodayReview?.what_to_improve ?? '');
    setNewTomorrowTitle('');
  }, [isOpen, existingTodayReview]);

  if (!isOpen) return null;

  const completedTodayCount = todayTop3.filter((t) => t.is_completed).length;
  const totalPomodorosLogged =
    pomodorosTodayCount +
    todayTop3.reduce((acc, t) => acc + (t.pomodoros_completed || 0), 0);

  const handleAddTomorrowQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTomorrowTitle.trim();
    if (!clean || tomorrowTop3.length >= 3) return;
    const usedSlots = new Set(tomorrowTop3.map((t) => Number(t.top3_slot)));
    const nextSlot = ([1, 2, 3] as const).find((s) => !usedSlots.has(s));
    if (!nextSlot) return;

    const created = await addTask({
      title: clean,
      quadrant: 1,
      top3_date: tomorrowKey,
      top3_slot: nextSlot,
    });
    if (created) {
      setNewTomorrowTitle('');
    }
  };

  const handleSaveCheck = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const saved = await saveDailyReview({
        review_date: todayKey,
        completed_top3_count: Math.min(3, completedTodayCount),
        planned_top3_count: Math.min(3, todayTop3.length),
        pomodoros_total: totalPomodorosLogged,
        day_rating: rating,
        what_worked: whatWorked,
        what_to_improve: whatToImprove,
        tomorrow_planned: tomorrowTop3.length === 3,
      });
      if (saved) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-[#0B0F17] border border-slate-800 rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                Check Serale — Valuta, Impara, Migliora
              </h2>
              <p className="text-xs text-slate-400">
                Verifica le 3 attività di oggi e prepara quelle urgenti e importanti per domani.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 custom-scrollbar">
          {/* RIEPILOGO AUTOMATICO DI OGGI */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Top 3 Oggi
              </span>
              <span className="text-xl font-black text-white font-mono">
                {completedTodayCount} / {todayTop3.length || 3}
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Pomodori (25m)
              </span>
              <span className="text-xl font-black text-amber-300 font-mono flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-400" />
                {totalPomodorosLogged}
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Valutazione (1–5)
              </span>
              <div className="flex items-center gap-1 mt-1">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setRating(num)}
                    className={`p-1 rounded transition cursor-pointer ${
                      num <= rating ? 'text-amber-400' : 'text-slate-700 hover:text-slate-500'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${num <= rating ? 'fill-amber-400' : ''}`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIFLESSIONE SERALE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-emerald-300">
                Cosa ha funzionato oggi?
              </label>
              <textarea
                rows={3}
                value={whatWorked}
                onChange={(e) => setWhatWorked(e.target.value)}
                placeholder="es. Ho protetto i primi 2 blocchi da 25m per scrivere i Reel..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-amber-300">
                Cosa miglioro domani?
              </label>
              <textarea
                rows={3}
                value={whatToImprove}
                onChange={(e) => setWhatToImprove(e.target.value)}
                placeholder="es. Silenziare WhatsApp fino alle 11:00 e delegare il Serbatoio 3..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
              />
            </div>
          </div>

          {/* FASE 1 DEL REPORT: STABILISCI LE 3 ATTIVITÀ PER DOMANI */}
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-amber-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white">
                  Le 3 Attività di Domani
                </h3>
                <p className="text-[11px] text-slate-400">
                  Prima di chiudere la giornata, blocca cosa è urgente e importante per domani.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                {tomorrowTop3.length}/3
              </span>
            </div>

            {/* 3 SLOT DOMANI */}
            <div className="space-y-2">
              {tomorrowTop3.map((task, idx) => (
                <div
                  key={task.id}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-white truncate">
                      {task.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeFromTop3(task.id)}
                    className="p-1 rounded text-slate-500 hover:text-rose-400 transition cursor-pointer"
                    title="Rimuovi da domani"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {tomorrowTop3.length < 3 && (
              <>
                <form onSubmit={(e) => void handleAddTomorrowQuick(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={newTomorrowTitle}
                    onChange={(e) => setNewTomorrowTitle(e.target.value)}
                    placeholder={`+ Aggiungi attività #${tomorrowTop3.length + 1} per domani...`}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500"
                  />
                  <button
                    type="submit"
                    disabled={!newTomorrowTitle.trim()}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Aggiungi</span>
                  </button>
                </form>

                {candidatesForTomorrow.length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <span className="text-[10px] font-mono uppercase text-slate-500 block">
                      Oppure pesca dai Serbatoi 1 & 2:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {candidatesForTomorrow.slice(0, 6).map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => void assignToTop3(cand.id, tomorrowKey)}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-[11px] text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <span className={QUADRANT_META[cand.quadrant].accentText}>
                            S{cand.quadrant}
                          </span>
                          <span className="truncate max-w-[180px]">{cand.title}</span>
                          <ArrowRight className="w-3 h-3 text-amber-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* STORICO ULTIMI CHECK */}
          {dailyReviews.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase text-slate-400 block">
                Ultimi Check Serali
              </span>
              <div className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar">
                {dailyReviews.slice(0, 7).map((rev) => (
                  <div
                    key={rev.id}
                    className="px-3 py-2 rounded-xl bg-slate-900/50 border border-slate-800/80 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-amber-300 font-bold shrink-0">
                        {rev.review_date}
                      </span>
                      <span className="text-slate-400 truncate">
                        {rev.what_worked || rev.what_to_improve || 'Nessuna nota'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-slate-300">
                      <span>
                        {rev.completed_top3_count}/{rev.planned_top3_count} Top3
                      </span>
                      <span>• {rev.pomodoros_total}🍅</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
          >
            Annulla
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveCheck()}
            className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isSaving ? 'Salvataggio...' : 'Salva Check Serale'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
