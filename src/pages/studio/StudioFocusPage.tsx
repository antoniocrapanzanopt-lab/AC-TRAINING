import React, { useState, useMemo } from 'react';
import {
  Clock,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Plus,
  Trash2,
  Check,
  Target,
  Moon,
  Flame,
  Sprout,
  Users,
  AlertTriangle,
  GripVertical,
  X,
} from 'lucide-react';
import {
  useStudioProductivity,
  POMODORO_WORK_SECONDS,
  POMODORO_BREAK_SECONDS,
} from '../../context/StudioProductivityContext';
import {
  TimeQuadrant,
  QUADRANT_META,
  ProductivityTask,
  getLocalDateKey,
  getTomorrowDateKey,
  formatItalianMonth,
  getCurrentMonthKey,
} from '../../types/productivity';
import { EveningCheckModal } from '../../components/studio/EveningCheckModal';

interface StudioFocusPageProps {
  onOpenReelAudit: () => void;
}

function formatTimerMMSS(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StudioFocusPage: React.FC<StudioFocusPageProps> = ({
  onOpenReelAudit,
}) => {
  const {
    tasks,
    monthlyFocus,
    schemaMissing,
    addTask,
    moveTaskQuadrant,
    toggleTaskComplete,
    deleteTask,
    assignToTop3,
    removeFromTop3,
    pomodoroPhase,
    pomodoroRemainingSec,
    isPomodoroRunning,
    activePomodoroTarget,
    pomodorosTodayCount,
    startPomodoro,
    togglePausePomodoro,
    resetPomodoro,
    skipPomodoroPhase,
    clearPomodoroTarget,
  } = useStudioProductivity();

  const [selectedTop3Day, setSelectedTop3Day] = useState<'today' | 'tomorrow'>('today');
  const [newTop3Input, setNewTop3Input] = useState('');
  const [quadrantInputs, setQuadrantInputs] = useState<Record<TimeQuadrant, string>>({
    1: '',
    2: '',
    3: '',
    4: '',
  });
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverQuadrant, setDragOverQuadrant] = useState<TimeQuadrant | null>(null);
  const [isEveningModalOpen, setIsEveningModalOpen] = useState(false);

  const todayKey = getLocalDateKey();
  const tomorrowKey = getTomorrowDateKey();
  const activeDayKey = selectedTop3Day === 'today' ? todayKey : tomorrowKey;

  const isEveningHour = new Date().getHours() >= 18;

  const top3Tasks = useMemo(
    () =>
      tasks
        .filter((t) => t.top3_date === activeDayKey && t.top3_slot)
        .sort((a, b) => (a.top3_slot || 99) - (b.top3_slot || 99)),
    [tasks, activeDayKey]
  );

  const todayTop3Completed = useMemo(
    () =>
      tasks.filter((t) => t.top3_date === todayKey && t.top3_slot && t.is_completed)
        .length,
    [tasks, todayKey]
  );
  const todayTop3Total = useMemo(
    () => tasks.filter((t) => t.top3_date === todayKey && t.top3_slot).length,
    [tasks, todayKey]
  );

  const tasksByQuadrant = useMemo(() => {
    const map: Record<TimeQuadrant, ProductivityTask[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
    };
    tasks.forEach((t) => {
      map[t.quadrant].push(t);
    });
    return map;
  }, [tasks]);

  const handleCreateTop3Inline = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTop3Input.trim();
    if (!clean || top3Tasks.length >= 3) return;
    const usedSlots = new Set(top3Tasks.map((t) => Number(t.top3_slot)));
    const nextSlot = ([1, 2, 3] as const).find((s) => !usedSlots.has(s));
    if (!nextSlot) return;

    const created = await addTask({
      title: clean,
      quadrant: selectedTop3Day === 'today' ? 1 : 2,
      top3_date: activeDayKey,
      top3_slot: nextSlot,
    });
    if (created) {
      setNewTop3Input('');
    }
  };

  const handleCreateInQuadrant = async (e: React.FormEvent, quadrant: TimeQuadrant) => {
    e.preventDefault();
    const clean = quadrantInputs[quadrant].trim();
    if (!clean) return;
    const created = await addTask({
      title: clean,
      quadrant,
    });
    if (created) {
      setQuadrantInputs((prev) => ({ ...prev, [quadrant]: '' }));
    }
  };

  const handleQuadrantDrop = (e: React.DragEvent<HTMLDivElement>, targetQ: TimeQuadrant) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
    setDraggingTaskId(null);
    setDragOverQuadrant(null);
    if (!taskId) return;
    void moveTaskQuadrant(taskId, targetQ);
  };

  const totalPhaseSeconds =
    pomodoroPhase === 'work' ? POMODORO_WORK_SECONDS : POMODORO_BREAK_SECONDS;
  const progressRatio = Math.max(0, Math.min(1, pomodoroRemainingSec / totalPhaseSeconds));
  const ringCircumference = 2 * Math.PI * 46;

  const renderQuadrantIcon = (q: TimeQuadrant) => {
    switch (q) {
      case 1:
        return <Flame className="w-4 h-4 text-rose-400" />;
      case 2:
        return <Sprout className="w-4 h-4 text-amber-400" />;
      case 3:
        return <Users className="w-4 h-4 text-sky-400" />;
      case 4:
        return <Trash2 className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-12">
      {/* AVVISO SE LA MIGRATION SQL NON È ANCORA STATA ESEGUITA */}
      {schemaMissing && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100 space-y-1">
            <p className="font-bold text-amber-300">
              Migration database non ancora applicata su Supabase
            </p>
            <p className="text-amber-100/85">
              Per salvare i 4 Serbatoi, le Top 3, i Check Serali e gli Audit Reel sul cloud, esegui il file{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-950 font-mono text-amber-300">
                supabase/migrations/20261125_studio_productivity_system.sql
              </code>{' '}
              nel SQL Editor di Supabase.
            </p>
          </div>
        </div>
      )}

      {/* HEADER FOCUS & TEMPO */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2 font-sans">
              <Clock className="w-6 h-6 text-amber-400" />
              Focus & Time Management
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
              Top 3: {todayTop3Completed}/{todayTop3Total || 3}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-200 border border-slate-700">
              {pomodorosTodayCount} pomodori oggi
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Ordina le priorità nei 4 Serbatoi, blocca le 3 attività del giorno e lavora in cicli da 25 minuti.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenReelAudit}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/35 transition cursor-pointer"
          >
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>Audit Reel (3 Livelli)</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEveningModalOpen(true)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
              isEveningHour
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Check Serale</span>
          </button>
        </div>
      </div>

      {/* SEZIONE SUPERIORE: TOP 3 DEL GIORNO (7/12) + POMODORO 25/5 (5/12) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* TOP 3 DEL GIORNO */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between space-y-4 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-white uppercase tracking-wider font-mono">
                Le 3 Attività Prioritarie
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Massimo 3 attività decisive: completa queste prima di tutto il resto.
              </p>
            </div>

            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedTop3Day('today')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  selectedTop3Day === 'today'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Oggi
              </button>
              <button
                type="button"
                onClick={() => setSelectedTop3Day('tomorrow')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  selectedTop3Day === 'tomorrow'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Domani
              </button>
            </div>
          </div>

          {/* 3 SLOT NUMERATI */}
          <div className="space-y-2.5 flex-1">
            {([1, 2, 3] as const).map((slotNum) => {
              const slotTask = top3Tasks.find((t) => t.top3_slot === slotNum);
              if (!slotTask) {
                return (
                  <div
                    key={slotNum}
                    className="px-3.5 py-3 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 flex items-center gap-3 text-xs text-slate-500"
                  >
                    <span className="w-6 h-6 rounded-lg bg-slate-900 border border-slate-800 text-slate-500 font-mono font-black flex items-center justify-center shrink-0">
                      {slotNum}
                    </span>
                    <span>
                      Slot #{slotNum} libero — aggiungi qui sotto o promuovi da un Serbatoio
                    </span>
                  </div>
                );
              }

              const qMeta = QUADRANT_META[slotTask.quadrant];
              const isTimerTarget = activePomodoroTarget?.id === slotTask.id;

              return (
                <div
                  key={slotTask.id}
                  className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition ${
                    isTimerTarget
                      ? 'bg-amber-500/10 border-amber-400/60'
                      : 'bg-slate-950/85 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => void toggleTaskComplete(slotTask.id)}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        slotTask.is_completed
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-slate-900 border-slate-700 hover:border-amber-400 text-transparent'
                      }`}
                      title={
                        slotTask.is_completed ? 'Segna come aperta' : 'Segna come completata'
                      }
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </button>

                    <span className="text-[11px] font-mono font-black text-amber-400 shrink-0">
                      #{slotNum}
                    </span>

                    <span
                      className={`text-xs sm:text-sm font-semibold truncate ${
                        slotTask.is_completed ? 'line-through text-slate-500' : 'text-white'
                      }`}
                    >
                      {slotTask.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`hidden sm:inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${qMeta.badgeClass}`}
                    >
                      S{slotTask.quadrant}
                    </span>

                    {slotTask.pomodoros_completed > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono text-amber-300">
                        {slotTask.pomodoros_completed}×25m
                      </span>
                    )}

                    {!slotTask.is_completed && (
                      <button
                        type="button"
                        onClick={() =>
                          startPomodoro({
                            type: 'task',
                            id: slotTask.id,
                            title: slotTask.title,
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Avvia blocco Pomodoro 25m su questa attività"
                      >
                        <Play className="w-2.5 h-2.5 fill-amber-300" />
                        <span>25m</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void removeFromTop3(slotTask.id)}
                      className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Togli dalla Top 3 (resta nel Serbatoio)"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {top3Tasks.length < 3 && (
            <form onSubmit={(e) => void handleCreateTop3Inline(e)} className="flex gap-2">
              <input
                type="text"
                value={newTop3Input}
                onChange={(e) => setNewTop3Input(e.target.value)}
                placeholder={`+ Aggiungi attività prioritaria per ${
                  selectedTop3Day === 'today' ? 'oggi' : 'domani'
                }...`}
                className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500"
              />
              <button
                type="submit"
                disabled={!newTop3Input.trim()}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Fissa</span>
              </button>
            </form>
          )}
        </div>

        {/* TECNICA DEL POMODORO 25 / 5 */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between space-y-4 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-white uppercase tracking-wider font-mono">
                Tecnica del Pomodoro
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {pomodoroPhase === 'work'
                  ? 'Blocco di lavoro profondo: 25 minuti'
                  : 'Pausa rigenerante: 5 minuti'}
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                pomodoroPhase === 'work'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
              }`}
            >
              {pomodoroPhase === 'work' ? '25m FOCUS' : '5m RIPOSO'}
            </span>
          </div>

          {/* ANELLO TIMER + TARGET ATTIVO */}
          <div className="flex items-center gap-5">
            <div className="relative w-28 h-28 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="46"
                  fill="none"
                  stroke="rgb(30 41 59)"
                  strokeWidth="7"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="46"
                  fill="none"
                  stroke={pomodoroPhase === 'work' ? 'rgb(251 191 36)' : 'rgb(52 211 153)'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - progressRatio)}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-black font-mono text-white">
                  {formatTimerMMSS(pomodoroRemainingSec)}
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              {activePomodoroTarget ? (
                <div className="p-2.5 rounded-xl bg-slate-950 border border-amber-500/30 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase text-amber-400 block">
                      Focus attivo su:
                    </span>
                    <p className="text-xs font-bold text-white truncate">
                      {activePomodoroTarget.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearPomodoroTarget}
                    className="p-1 rounded text-slate-500 hover:text-white cursor-pointer"
                    title="Scollega attività"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Premi <strong className="text-amber-300">25m</strong> su qualsiasi attività o avvia un blocco libero.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={
                    isPomodoroRunning || pomodoroRemainingSec < totalPhaseSeconds
                      ? togglePausePomodoro
                      : () => startPomodoro(activePomodoroTarget)
                  }
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
                >
                  {isPomodoroRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pausa</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-slate-950" />
                      <span>
                        {pomodoroRemainingSec < totalPhaseSeconds ? 'Riprendi' : 'Avvia'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={skipPomodoroPhase}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  title="Passa tra 25m lavoro e 5m riposo"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>{pomodoroPhase === 'work' ? 'Pausa 5m' : 'Lavoro 25m'}</span>
                </button>

                <button
                  type="button"
                  onClick={resetPomodoro}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  title="Resetta timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SEZIONE CENTRALE: I 4 SERBATOI (MATRICE TIME MANAGEMENT 2x2) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
            1. Time Management — I 4 Serbatoi (trascina le attività tra i quadranti)
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {([1, 2, 3, 4] as TimeQuadrant[]).map((qId) => {
            const meta = QUADRANT_META[qId];
            const qTasks = tasksByQuadrant[qId];
            const isDropTarget = dragOverQuadrant === qId;

            return (
              <div
                key={qId}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverQuadrant !== qId) setDragOverQuadrant(qId);
                }}
                onDragLeave={(e) => {
                  const related = e.relatedTarget as Node | null;
                  if (related && e.currentTarget.contains(related)) return;
                  if (dragOverQuadrant === qId) setDragOverQuadrant(null);
                }}
                onDrop={(e) => handleQuadrantDrop(e, qId)}
                className={`rounded-2xl border bg-slate-900/75 flex flex-col min-h-[270px] transition-all shadow-md ${
                  isDropTarget
                    ? 'border-amber-400 ring-2 ring-amber-400/25'
                    : meta.borderClass
                }`}
              >
                {/* HEADER SERBATOIO */}
                <div
                  className={`px-4 py-3 border-b border-slate-800 bg-gradient-to-b ${meta.headerBgClass} rounded-t-2xl flex items-center justify-between gap-2`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderQuadrantIcon(qId)}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-black text-white uppercase font-mono">
                          {meta.title}
                        </h3>
                        <span className="text-xs font-bold text-slate-300 truncate">
                          {meta.subtitle}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${meta.badgeClass}`}
                    >
                      {meta.actionTag}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-950 text-slate-300 border border-slate-800">
                      {qTasks.filter((t) => !t.is_completed).length}
                    </span>
                  </div>
                </div>

                {/* INPUT RAPIDO SERBATOIO */}
                <form
                  onSubmit={(e) => void handleCreateInQuadrant(e, qId)}
                  className="px-3.5 pt-3"
                >
                  <div className="flex items-center gap-2 bg-slate-950/90 border border-slate-800 focus-within:border-amber-500/60 rounded-xl px-3 py-1.5">
                    <input
                      type="text"
                      value={quadrantInputs[qId]}
                      onChange={(e) =>
                        setQuadrantInputs((prev) => ({ ...prev, [qId]: e.target.value }))
                      }
                      placeholder={`+ Aggiungi in ${meta.title}...`}
                      className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none min-w-0"
                    />
                    {quadrantInputs[qId].trim() && (
                      <button
                        type="submit"
                        className="p-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
                        title="Aggiungi"
                      >
                        <Plus className="w-3 h-3 stroke-[3]" />
                      </button>
                    )}
                  </div>
                </form>

                {/* LISTA ATTIVITÀ */}
                <div className="flex-1 p-3.5 space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
                  {qTasks.length === 0 ? (
                    <div className="p-3 rounded-xl border border-dashed border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                      <p className="font-semibold text-slate-400">Esempi del report:</p>
                      {meta.examples.map((ex, idx) => (
                        <p key={idx}>• {ex}</p>
                      ))}
                    </div>
                  ) : (
                    qTasks.map((task) => {
                      const isToday = task.top3_date === todayKey;
                      const isTomorrow = task.top3_date === tomorrowKey;
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingTaskId(task.id);
                            e.dataTransfer.setData('text/plain', task.id);
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setDragOverQuadrant(null);
                          }}
                          className="group px-3 py-2 rounded-xl bg-slate-950/85 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2 transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 shrink-0 cursor-grab" />
                            <button
                              type="button"
                              onClick={() => void toggleTaskComplete(task.id)}
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                                task.is_completed
                                  ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                  : 'bg-slate-900 border-slate-700 hover:border-amber-400 text-transparent'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </button>
                            <span
                              className={`text-xs truncate ${
                                task.is_completed
                                  ? 'line-through text-slate-500'
                                  : 'text-slate-100 font-medium'
                              }`}
                            >
                              {task.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {(qId === 1 || qId === 2) && !task.is_completed && (
                              <>
                                {!isToday && (
                                  <button
                                    type="button"
                                    onClick={() => void assignToTop3(task.id, todayKey)}
                                    className="px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-bold cursor-pointer"
                                    title="Metti nelle 3 attività di Oggi"
                                  >
                                    Oggi
                                  </button>
                                )}
                                {!isTomorrow && (
                                  <button
                                    type="button"
                                    onClick={() => void assignToTop3(task.id, tomorrowKey)}
                                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                                    title="Metti nelle 3 attività di Domani"
                                  >
                                    Domani
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    startPomodoro({
                                      type: 'task',
                                      id: task.id,
                                      title: task.title,
                                    })
                                  }
                                  className="p-1 rounded bg-slate-800/80 hover:bg-amber-500/20 text-amber-300 transition cursor-pointer"
                                  title="Avvia Pomodoro 25m"
                                >
                                  <Play className="w-3 h-3" />
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => void deleteTask(task.id)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                                qId === 4
                                  ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                                  : 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/15'
                              }`}
                              title={qId === 4 ? 'Lascia andare / Elimina' : 'Elimina attività'}
                            >
                              {qId === 4 ? 'Elimina' : <Trash2 className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* FOCUS COMUNICATIVO UNICO DEL MESE */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-slate-900/90 to-slate-950 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 block">
              Unico Elemento del Mese • {formatItalianMonth(getCurrentMonthKey())}
            </span>
            {monthlyFocus ? (
              <>
                <p className="text-sm font-black text-white">
                  {monthlyFocus.element_label}{' '}
                  <span className="text-xs font-mono font-semibold text-amber-300">
                    (
                    {monthlyFocus.category === 'video'
                      ? 'Solo Video'
                      : monthlyFocus.category === 'audio'
                        ? 'Solo Audio'
                        : 'Solo Testo'}
                    )
                  </span>
                </p>
                {monthlyFocus.action_rule && (
                  <p className="text-xs text-slate-300 mt-0.5">{monthlyFocus.action_rule}</p>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-300 mt-0.5">
                Nessun focus impostato per questo mese. Analizza un Reel su Solo Video, Solo Audio e Solo Testo per sceglierlo.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenReelAudit}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shrink-0 cursor-pointer"
        >
          {monthlyFocus ? 'Cambia / Nuovo Audit' : 'Avvia Audit Reel'}
        </button>
      </div>

      {/* MODALE CHECK SERALE */}
      <EveningCheckModal
        isOpen={isEveningModalOpen}
        onClose={() => setIsEveningModalOpen(false)}
      />
    </div>
  );
};
