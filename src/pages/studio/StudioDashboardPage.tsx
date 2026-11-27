import React, { useMemo } from 'react';
import {
  Video,
  Layers,
  Smartphone,
  Sparkles,
  Flame,
  Clock,
  CheckCircle2,
  Plus,
  ArrowRight,
  FileText,
  Kanban,
  Inbox,
  Target,
  Check,
  Play,
} from 'lucide-react';
import { useContents } from '../../context/ContentsContext';
import { useInbox } from '../../context/InboxContext';
import { useStudioProductivity } from '../../context/StudioProductivityContext';
import {
  InstagramContent,
  ContentType,
  ContentPillar,
} from '../../types/inboxAndContent';
import { StudioTab, StudioPipelineStatus } from '../../types/studio';
import {
  getLocalDateKey,
  getCurrentMonthKey,
  formatItalianMonth,
} from '../../types/productivity';

interface StudioDashboardPageProps {
  onNavigate: (tab: StudioTab) => void;
  onOpenContent: (content: InstagramContent) => void;
  onOpenReelAudit: () => void;
  onQuickNewIdea: () => void;
  onQuickNewReel: () => void;
  onQuickNewCarousel: () => void;
  onQuickNewStory: () => void;
}

const PILLAR_LABELS: Record<ContentPillar, string> = {
  technique_execution: 'Tecnica & Biomeccanica',
  common_mistakes: 'Errori Comuni',
  mindset_discipline: 'Mindset & Disciplina',
  nutrition_science: 'Nutrizione & Scienza',
  client_transformation: 'Casi Studio',
  coaching_faq: 'FAQ Coach',
  authority_lifestyle: 'Autorità & Brand',
  promotion_launch: 'Promo & Lanci',
};

function normalizePipelineStatus(status: InstagramContent['status']): StudioPipelineStatus {
  if (status === 'script_draft') return 'script_draft';
  if (status === 'ready_to_record') return 'ready_to_record';
  if (status === 'editing' || status === 'recorded') return 'editing';
  if (status === 'ready_to_publish') return 'ready_to_publish';
  if (status === 'published' || status === 'repurpose') return 'published';
  return 'idea';
}

export const StudioDashboardPage: React.FC<StudioDashboardPageProps> = ({
  onNavigate,
  onOpenContent,
  onOpenReelAudit,
  onQuickNewIdea,
  onQuickNewReel,
  onQuickNewCarousel,
  onQuickNewStory,
}) => {
  const { contents } = useContents();
  const { entries } = useInbox();
  const {
    tasks,
    monthlyFocus,
    toggleTaskComplete,
    startPomodoro,
  } = useStudioProductivity();

  const todayKey = getLocalDateKey();
  const currentMonthLabel = formatItalianMonth(getCurrentMonthKey());

  const todayTop3 = useMemo(
    () =>
      tasks
        .filter((t) => t.top3_date === todayKey && Boolean(t.top3_slot))
        .sort((a, b) => (a.top3_slot || 99) - (b.top3_slot || 99)),
    [tasks, todayKey]
  );

  const activeInboxCount = useMemo(
    () => entries.filter((e) => e.status === 'raw' || e.status === 'processed').length,
    [entries]
  );

  // 1. Contenuti pronti da registrare
  const toRecordToday = useMemo(() => {
    return contents.filter((c) => normalizePipelineStatus(c.status) === 'ready_to_record');
  }, [contents]);

  // 2. Contenuti in lavorazione attiva (Script, Montaggio, Pronti)
  const inProgressContents = useMemo(() => {
    return contents
      .filter((c) => {
        const s = normalizePipelineStatus(c.status);
        return s === 'script_draft' || s === 'editing' || s === 'ready_to_publish';
      })
      .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at))
      .slice(0, 6);
  }, [contents]);

  // 3. Conteggi allineati esattamente alle 6 colonne della Pipeline
  const pipelineCounts = useMemo(() => {
    const counts: Record<StudioPipelineStatus, number> = {
      idea: 0,
      script_draft: 0,
      ready_to_record: 0,
      editing: 0,
      ready_to_publish: 0,
      published: 0,
    };
    contents.forEach((c) => {
      counts[normalizePipelineStatus(c.status)]++;
    });
    return counts;
  }, [contents]);

  // 4. Ripartizione reale per formato
  const formatCounts = useMemo(() => {
    return {
      reel: contents.filter((c) => c.type === 'reel').length,
      carousel: contents.filter((c) => c.type === 'carousel').length,
      story: contents.filter((c) => c.type === 'story').length,
      post: contents.filter((c) => c.type === 'post').length,
    };
  }, [contents]);

  const activeTotalCount =
    pipelineCounts.idea +
    activeInboxCount +
    pipelineCounts.script_draft +
    pipelineCounts.ready_to_record +
    pipelineCounts.editing +
    pipelineCounts.ready_to_publish;

  const formatTypeBadge = (type: ContentType) => {
    switch (type) {
      case 'reel':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-sky-500/15 text-sky-300 border border-sky-500/30">
            <Video className="w-3 h-3" /> Reel
          </span>
        );
      case 'carousel':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-purple-500/15 text-purple-300 border border-purple-500/30">
            <Layers className="w-3 h-3" /> Carousel
          </span>
        );
      case 'story':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30">
            <Smartphone className="w-3 h-3" /> Story
          </span>
        );
      case 'post':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <FileText className="w-3 h-3" /> Post
          </span>
        );
    }
  };

  const renderPhaseBadge = (status: InstagramContent['status']) => {
    const norm = normalizePipelineStatus(status);
    switch (norm) {
      case 'script_draft':
        return (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Script
          </span>
        );
      case 'editing':
        return (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">
            Montaggio
          </span>
        );
      case 'ready_to_publish':
        return (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Pronto
          </span>
        );
      default:
        return null;
    }
  };

  const pipelineRows: {
    id: StudioPipelineStatus;
    label: string;
    count: number;
    rowClass: string;
    badgeClass: string;
  }[] = [
    {
      id: 'idea',
      label: 'Idee',
      count: pipelineCounts.idea + activeInboxCount,
      rowClass: 'bg-amber-500/10 border-amber-500/25',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    },
    {
      id: 'script_draft',
      label: 'Script in stesura',
      count: pipelineCounts.script_draft,
      rowClass: 'bg-sky-500/10 border-sky-500/25',
      badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    },
    {
      id: 'ready_to_record',
      label: 'Da registrare',
      count: pipelineCounts.ready_to_record,
      rowClass: 'bg-rose-500/10 border-rose-500/25',
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    },
    {
      id: 'editing',
      label: 'Montaggio',
      count: pipelineCounts.editing,
      rowClass: 'bg-purple-500/10 border-purple-500/25',
      badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    },
    {
      id: 'ready_to_publish',
      label: 'Pronti',
      count: pipelineCounts.ready_to_publish,
      rowClass: 'bg-emerald-500/10 border-emerald-500/25',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    },
    {
      id: 'published',
      label: 'Pubblicati',
      count: pipelineCounts.published,
      rowClass: 'bg-slate-800/60 border-slate-700/70',
      badgeClass: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
    },
  ];

  return (
    <div className="space-y-6 max-w-[1550px] mx-auto pb-12">
      {/* HEADER DELLA DASHBOARD */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5 font-sans">
              <Sparkles className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400" />
              Dashboard Contenuti
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
              Overview Live
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Controllo rapido delle priorità del giorno, riprese da fare, focus mensile e stato pipeline.
          </p>
        </div>

        {/* METRICHE RAPIDE */}
        <div className="flex items-center gap-2.5">
          <div className="px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-right">
            <span className="block text-[10px] font-mono uppercase text-slate-500">In Lavorazione</span>
            <span className="text-lg font-black text-white font-mono">{activeTotalCount}</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-right">
            <span className="block text-[10px] font-mono uppercase text-slate-500">Pubblicati</span>
            <span className="text-lg font-black text-emerald-400 font-mono">{pipelineCounts.published}</span>
          </div>
          {activeInboxCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-right transition cursor-pointer"
              title="Visualizza gli spunti Inbox AI nella colonna Idee della Pipeline"
            >
              <span className="block text-[10px] font-mono uppercase text-amber-400 flex items-center gap-1 justify-end">
                <Inbox className="w-3 h-3" /> Spunti AI
              </span>
              <span className="text-lg font-black text-amber-300 font-mono">{activeInboxCount}</span>
            </button>
          )}
        </div>
      </div>

      {/* BANNER ORO: UNICO ELEMENTO COMUNICATIVO DEL MESE */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-slate-900/90 to-slate-950 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 block">
              Focus Unico del Mese • {currentMonthLabel}
            </span>
            {monthlyFocus ? (
              <>
                <p className="text-sm sm:text-base font-black text-white">
                  {monthlyFocus.element_label}{' '}
                  <span className="text-xs font-mono font-bold text-amber-300">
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
                Prendi un Reel, analizzalo su Solo Video / Solo Audio / Solo Testo e scegli l'unico elemento da migliorare questo mese.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenReelAudit}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shrink-0 shadow-sm cursor-pointer"
        >
          {monthlyFocus ? 'Nuovo Audit Reel' : 'Fai Audit Reel'}
        </button>
      </div>

      {/* AZIONI RAPIDE (4 CARD: IDEA, REEL, CAROUSEL, STORY) */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 font-mono">
          Creazione Rapida
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={onQuickNewIdea}
            className="group p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-slate-900/90 to-slate-950 border border-amber-500/30 hover:border-amber-400 transition-all text-left shadow-md hover:shadow-amber-500/10 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 mb-2.5 group-hover:scale-105 transition-transform">
              <Plus className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors">
              Nuova Idea
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
              Appunto o spunto rapido
            </p>
          </button>

          <button
            type="button"
            onClick={onQuickNewReel}
            className="group p-4 rounded-2xl bg-gradient-to-br from-sky-500/15 via-slate-900/90 to-slate-950 border border-sky-500/30 hover:border-sky-400 transition-all text-left shadow-md hover:shadow-sky-500/10 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-300 mb-2.5 group-hover:scale-105 transition-transform">
              <Video className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-white group-hover:text-sky-300 transition-colors">
              Nuovo Reel
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
              Script, teleprompter & cover
            </p>
          </button>

          <button
            type="button"
            onClick={onQuickNewCarousel}
            className="group p-4 rounded-2xl bg-gradient-to-br from-purple-500/15 via-slate-900/90 to-slate-950 border border-purple-500/30 hover:border-purple-400 transition-all text-left shadow-md hover:shadow-purple-500/10 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 mb-2.5 group-hover:scale-105 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-white group-hover:text-purple-300 transition-colors">
              Nuovo Carousel
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
              Slide 4:5 & Carousel Studio
            </p>
          </button>

          <button
            type="button"
            onClick={onQuickNewStory}
            className="group p-4 rounded-2xl bg-gradient-to-br from-rose-500/15 via-slate-900/90 to-slate-950 border border-rose-500/30 hover:border-rose-400 transition-all text-left shadow-md hover:shadow-rose-500/10 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 mb-2.5 group-hover:scale-105 transition-transform">
              <Smartphone className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-white group-hover:text-rose-300 transition-colors">
              Nuova Story
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
              Sequenza 9:16 & sticker
            </p>
          </button>
        </div>
      </div>

      {/* SEZIONE PRINCIPALE A 2 COLONNE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* COLONNA SINISTRA (2/3): TOP 3 DI OGGI + DA REGISTRARE + IN LAVORAZIONE */}
        <div className="lg:col-span-2 space-y-6">
          {/* CARD COMPATTA TOP 3 DI OGGI */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-amber-500/30 space-y-3 shadow-md">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm sm:text-base font-black text-white">
                  Top 3 Attività di Oggi
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                  {todayTop3.filter((t) => t.is_completed).length}/{todayTop3.length || 3}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('focus')}
                className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
              >
                <span>Focus & Tempo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {todayTop3.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-dashed border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
                <span>Non hai ancora fissato le 3 attività prioritarie di oggi.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('focus')}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
                >
                  Imposta Top 3
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {todayTop3.map((task, idx) => (
                  <div
                    key={task.id}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-950/85 border border-slate-800 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => void toggleTaskComplete(task.id)}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                          task.is_completed
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'bg-slate-900 border-slate-700 hover:border-amber-400 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>
                      <span className="text-[11px] font-mono font-black text-amber-400 shrink-0">
                        #{task.top3_slot || idx + 1}
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-semibold truncate ${
                          task.is_completed ? 'line-through text-slate-500' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>

                    {!task.is_completed && (
                      <button
                        type="button"
                        onClick={() => {
                          startPomodoro({
                            type: 'task',
                            id: task.id,
                            title: task.title,
                          });
                          onNavigate('focus');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        title="Avvia Pomodoro 25m su questa attività"
                      >
                        <Play className="w-2.5 h-2.5 fill-amber-300" />
                        <span>25m</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* DA REGISTRARE */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                  <Flame className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                  Da Registrare
                </h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  {toRecordToday.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Vedi Pipeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {toRecordToday.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-center">
                <div className="w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center mx-auto mb-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
                <p className="text-sm font-semibold text-white">
                  Nessun contenuto in attesa di registrazione
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Sposta un contenuto in "Da registrare" nella Pipeline per ritrovarlo qui.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {toRecordToday.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onOpenContent(item)}
                    className="group cursor-pointer p-4 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-rose-500/50 hover:bg-slate-900 transition-all shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      {formatTypeBadge(item.type)}
                      <span className="text-[11px] font-mono text-rose-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Da girare
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-2">
                      {item.title}
                    </h3>
                    {item.hook && (
                      <p className="text-xs text-slate-400 italic line-clamp-1 mt-1">
                        "{item.hook}"
                      </p>
                    )}
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 truncate">
                        {PILLAR_LABELS[item.pillar] || item.pillar}
                      </span>
                      <span className="text-rose-400 font-semibold flex items-center gap-0.5 shrink-0">
                        Apri <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* IN LAVORAZIONE (SCRIPT, MONTAGGIO, PRONTI) */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
                  <Kanban className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                  In Lavorazione
                </h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                  {inProgressContents.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-semibold text-slate-400 hover:text-amber-300 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Apri board</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {inProgressContents.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-900/50 border border-slate-800/80 text-center">
                <p className="text-xs text-slate-400">
                  Nessun contenuto attualmente in fase Script, Montaggio o Pronto.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {inProgressContents.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onOpenContent(item)}
                    className="group cursor-pointer p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-amber-500/45 transition-all shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      {formatTypeBadge(item.type)}
                      {renderPhaseBadge(item.status)}
                    </div>
                    <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-1">
                      {item.title}
                    </h3>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate">{PILLAR_LABELS[item.pillar] || item.pillar}</span>
                      <span className="text-amber-400/90 font-semibold shrink-0 ml-2">
                        Continua →
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* COLONNA DESTRA (1/3): STATO PIPELINE & FORMATI REALI */}
        <div className="space-y-5">
          {/* STATO PIPELINE */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3.5 shadow-md">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                Stato Pipeline
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
              >
                <span>board</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2">
              {pipelineRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => onNavigate('pipeline')}
                  className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between transition hover:brightness-110 cursor-pointer ${row.rowClass}`}
                >
                  <span className="text-xs font-bold text-slate-100">{row.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-mono font-black border ${row.badgeClass}`}
                  >
                    {row.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* RIEPILOGO FORMATI */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3 shadow-md">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
              Contenuti per Formato
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center gap-1.5 text-sky-400 text-[11px] font-bold">
                  <Video className="w-3.5 h-3.5" />
                  <span>Reel</span>
                </div>
                <div className="text-xl font-black text-white font-mono mt-1">
                  {formatCounts.reel}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center gap-1.5 text-purple-400 text-[11px] font-bold">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Caroselli</span>
                </div>
                <div className="text-xl font-black text-white font-mono mt-1">
                  {formatCounts.carousel}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center gap-1.5 text-rose-400 text-[11px] font-bold">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Stories</span>
                </div>
                <div className="text-xl font-black text-white font-mono mt-1">
                  {formatCounts.story}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-bold">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Post</span>
                </div>
                <div className="text-xl font-black text-white font-mono mt-1">
                  {formatCounts.post}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
