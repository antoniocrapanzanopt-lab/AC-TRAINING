import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Kanban,
  List,
  Plus,
  Video,
  Layers,
  Smartphone,
  FileText,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  Trash2,
  Inbox,
  Sparkles,
  GripVertical,
  Image as ImageIcon,
  Eye,
  EyeOff,
  X,
  Check,
  Copy,
  Archive,
  Flame,
} from 'lucide-react';
import { useContents } from '../../context/ContentsContext';
import { useInbox } from '../../context/InboxContext';
import { useToast } from '../../context/ToastContext';
import {
  InstagramContent,
  ContentType,
  ContentStatus,
  ContentPillar,
  InboxEntry,
} from '../../types/inboxAndContent';
import {
  StudioFormatFilter,
  StudioPipelineStatus,
  STUDIO_PIPELINE_COLUMNS,
} from '../../types/studio';
import { preloadDrawerEditors } from '../../components/contents/ContentDrawerEditor';

interface StudioPipelinePageProps {
  onOpenContentEditor: (content: InstagramContent) => void;
  onOpenContentStudio: (content: InstagramContent) => void;
  onQuickNewContent: (defaultType?: ContentType, defaultStatus?: ContentStatus) => void;
}

type PipelineViewMode = 'kanban' | 'list';
type ListStatusFilter = 'all' | 'active' | 'ready_to_record' | 'published';

const COLLAPSED_COLS_STORAGE_KEY = 'ac_studio_pipeline_collapsed_cols_v1';
const VIEW_MODE_STORAGE_KEY = 'ac_studio_pipeline_view_mode_v1';
const PUBLISHED_DEFAULT_LIMIT = 5;

const COLUMN_ORDER: StudioPipelineStatus[] = [
  'idea',
  'script_draft',
  'ready_to_record',
  'editing',
  'ready_to_publish',
  'published',
];

const PILLAR_CONFIG: Record<ContentPillar, { label: string; badgeClass: string }> = {
  technique_execution: {
    label: 'Tecnica & Biomeccanica',
    badgeClass: 'bg-sky-500/10 text-sky-300/90 border-sky-500/25',
  },
  common_mistakes: {
    label: 'Errori Comuni',
    badgeClass: 'bg-rose-500/10 text-rose-300/90 border-rose-500/25',
  },
  mindset_discipline: {
    label: 'Mindset & Disciplina',
    badgeClass: 'bg-amber-500/10 text-amber-300/90 border-amber-500/25',
  },
  nutrition_science: {
    label: 'Nutrizione & Scienza',
    badgeClass: 'bg-emerald-500/10 text-emerald-300/90 border-emerald-500/25',
  },
  client_transformation: {
    label: 'Casi Studio',
    badgeClass: 'bg-purple-500/10 text-purple-300/90 border-purple-500/25',
  },
  coaching_faq: {
    label: 'FAQ Coach',
    badgeClass: 'bg-cyan-500/10 text-cyan-300/90 border-cyan-500/25',
  },
  authority_lifestyle: {
    label: 'Autorità & Brand',
    badgeClass: 'bg-indigo-500/10 text-indigo-300/90 border-indigo-500/25',
  },
  promotion_launch: {
    label: 'Promo & Lanci',
    badgeClass: 'bg-orange-500/10 text-orange-300/90 border-orange-500/25',
  },
};

function normalizeToPipelineStatus(status: ContentStatus): StudioPipelineStatus {
  if (status === 'script_draft') return 'script_draft';
  if (status === 'ready_to_record') return 'ready_to_record';
  if (status === 'editing' || status === 'recorded') return 'editing';
  if (status === 'ready_to_publish') return 'ready_to_publish';
  if (status === 'published' || status === 'repurpose') return 'published';
  return 'idea';
}

function loadCollapsedColumns(): StudioPipelineStatus[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = localStorage.getItem(COLLAPSED_COLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (val): val is StudioPipelineStatus =>
        typeof val === 'string' && COLUMN_ORDER.includes(val as StudioPipelineStatus)
    );
  } catch {
    return [];
  }
}

function loadViewMode(): PipelineViewMode {
  try {
    if (typeof window === 'undefined') return 'kanban';
    const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return raw === 'list' ? 'list' : 'kanban';
  } catch {
    return 'kanban';
  }
}

interface CompletenessInfo {
  hasHook: boolean;
  hasScript: boolean;
  hasAsset: boolean;
  hasSchedule: boolean;
  completedCount: number;
}

function getCompleteness(item: InstagramContent): CompletenessInfo {
  const hasHook = Boolean(item.hook?.trim());
  const hasScript = Boolean(item.script_body?.trim() || item.caption?.trim());
  const hasAsset = Boolean(
    item.cover_data ||
      (item.carousel_data?.slides && item.carousel_data.slides.length > 0) ||
      (item.story_data?.stories && item.story_data.stories.length > 0)
  );
  const hasSchedule = Boolean(item.scheduled_for);
  const completedCount =
    Number(hasHook) + Number(hasScript) + Number(hasAsset) + Number(hasSchedule);

  return { hasHook, hasScript, hasAsset, hasSchedule, completedCount };
}

export const StudioPipelinePage: React.FC<StudioPipelinePageProps> = ({
  onOpenContentEditor,
  onOpenContentStudio,
  onQuickNewContent,
}) => {
  const { contents, createContent, moveStatus, deleteContentById, refreshContents } = useContents();
  const { entries: inboxEntries, convertToContentAction, archiveEntry } = useInbox();
  const { showSuccess, showError } = useToast();

  const [viewMode, setViewMode] = useState<PipelineViewMode>(() => loadViewMode());
  const [listStatusFilter, setListStatusFilter] = useState<ListStatusFilter>('all');
  const [formatFilter, setFormatFilter] = useState<StudioFormatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // Quick-Add Idea inline nella colonna Idee
  const [quickIdeaTitle, setQuickIdeaTitle] = useState('');
  const [isCreatingQuickIdea, setIsCreatingQuickIdea] = useState(false);

  // Stato Drag & Drop nativo
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<StudioPipelineStatus | null>(null);

  // Conferma eliminazione inline (sostituisce window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Colonne collassate (preferenza visiva in localStorage) e limite Pubblicati
  const [collapsedCols, setCollapsedCols] = useState<StudioPipelineStatus[]>(() =>
    loadCollapsedColumns()
  );
  const [showAllPublished, setShowAllPublished] = useState(false);

  // Persiste preferenze visive in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_COLS_STORAGE_KEY, JSON.stringify(collapsedCols));
    } catch {
      // Ignora errori storage non critici
    }
  }, [collapsedCols]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    } catch {
      // Ignora errori storage non critici
    }
  }, [viewMode]);

  // Spunti e idee ancora non convertiti in contenuti
  const activeInboxIdeas = useMemo(() => {
    return inboxEntries.filter((e) => e.status === 'raw' || e.status === 'processed');
  }, [inboxEntries]);

  // Precarica i moduli editor pesanti in background dopo il primo render
  useEffect(() => {
    const timer = setTimeout(() => {
      preloadDrawerEditors();
    }, 200);
    return () => clearTimeout(timer);
  }, []);

  const toggleColumnCollapsed = useCallback((colId: StudioPipelineStatus) => {
    setCollapsedCols((prev) =>
      prev.includes(colId) ? prev.filter((id) => id !== colId) : [...prev, colId]
    );
  }, []);

  const isPublishedCollapsed = collapsedCols.includes('published');

  // Creazione rapida idea inline (Invio nella colonna Idee)
  const handleQuickAddIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = quickIdeaTitle.trim();
    if (!cleanTitle || isCreatingQuickIdea) return;

    try {
      setIsCreatingQuickIdea(true);
      await createContent({
        title: cleanTitle,
        type: formatFilter === 'all' ? 'reel' : formatFilter,
        pillar: 'technique_execution',
        status: 'idea',
      });
      setQuickIdeaTitle('');
    } catch {
      // Toast errore già gestito dal context
    } finally {
      setIsCreatingQuickIdea(false);
    }
  };

  // Conversione 1-Click direttamente dalla colonna Idee
  const handleConvertInboxIdea = async (idea: InboxEntry) => {
    try {
      setConvertingId(idea.id);
      const suggestedType = idea.ai_content_opportunity?.suggestedType || 'reel';
      const created = await convertToContentAction(idea, {
        type: suggestedType,
        pillar: idea.ai_content_opportunity?.pillar || 'technique_execution',
        hook: idea.ai_content_opportunity?.hook || '',
        script_body: idea.ai_content_opportunity?.scriptOutline || idea.raw_content,
      });
      await refreshContents();
      showSuccess(`Idea convertita in ${suggestedType.toUpperCase()} e inserita nella Pipeline!`);
      onOpenContentEditor(created);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore durante la conversione';
      showError(msg);
    } finally {
      setConvertingId(null);
    }
  };

  // Archiviazione spunto Inbox AI direttamente dalla colonna Idee
  const handleArchiveInboxIdea = async (idea: InboxEntry) => {
    try {
      await archiveEntry(idea.id);
    } catch {
      // Gestito dal context
    }
  };

  // Duplicazione contenuto come nuova idea (sostituisce la funzione di Libreria)
  const handleDuplicateContent = async (original: InstagramContent) => {
    if (duplicatingId) return;
    try {
      setDuplicatingId(original.id);
      await createContent({
        title: `${original.title} (Copia)`,
        type: original.type,
        pillar: original.pillar,
        status: 'idea',
        hook: original.hook,
        script_body: original.script_body,
        caption: original.caption,
        call_to_action: original.call_to_action,
        internal_notes: original.internal_notes,
      });
    } catch {
      // Gestito dal context
    } finally {
      setDuplicatingId(null);
    }
  };

  // Eliminazione contenuto confermata inline
  const handleConfirmDelete = async (item: InstagramContent) => {
    try {
      setDeletingId(item.id);
      await deleteContentById(item.id);
    } catch {
      // Notifica già gestita nel context
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  // Spostamento verso una specifica colonna target (usato da Drag & Drop, frecce e vista Elenco)
  const handleMoveToColumn = useCallback(
    async (content: InstagramContent, targetStatus: StudioPipelineStatus) => {
      const currentStatus = normalizeToPipelineStatus(content.status);
      if (currentStatus === targetStatus) return;

      const targetColumn = STUDIO_PIPELINE_COLUMNS.find((col) => col.id === targetStatus);
      try {
        await moveStatus(content.id, targetStatus as ContentStatus);
        if (targetColumn) {
          showSuccess(`"${content.title}" spostato in "${targetColumn.label}"`);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Errore nello spostamento';
        showError(message);
      }
    },
    [moveStatus, showSuccess, showError]
  );

  // Spostamento con frecce < / >
  const handleMoveStep = (content: InstagramContent, direction: 'prev' | 'next') => {
    const currentIndex = COLUMN_ORDER.indexOf(normalizeToPipelineStatus(content.status));
    const targetIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    if (targetIndex >= 0 && targetIndex < COLUMN_ORDER.length) {
      void handleMoveToColumn(content, COLUMN_ORDER[targetIndex]);
    }
  };

  // Handler Drag & Drop
  const handleCardDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    item: InstagramContent
  ) => {
    setDraggingId(item.id);
    setConfirmDeleteId(null);
    e.dataTransfer.setData('text/plain', item.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleCardDragEnd = () => {
    setDraggingId(null);
    setDragOverCol(null);
  };

  const handleColumnDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    colId: StudioPipelineStatus
  ) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== colId) {
      setDragOverCol(colId);
    }
  };

  const handleColumnDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    colId: StudioPipelineStatus
  ) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) {
      return;
    }
    if (dragOverCol === colId) {
      setDragOverCol(null);
    }
  };

  const handleColumnDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetColId: StudioPipelineStatus
  ) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverCol(null);

    if (!droppedId) return;
    const item = contents.find((c) => c.id === droppedId);
    if (!item) return;

    void handleMoveToColumn(item, targetColId);
  };

  // Apertura studio grafico dedicato (Carousel/Story) o editor unificato (Reel/Post)
  const handleOpenDedicatedStudio = (content: InstagramContent) => {
    if (content.type === 'carousel' || content.type === 'story') {
      onOpenContentStudio(content);
    } else {
      onOpenContentEditor(content);
    }
  };

  // Filtraggio per formato e ricerca (include anche etichetta Pillar)
  const filteredContents = useMemo(() => {
    return contents.filter((c) => {
      if (formatFilter !== 'all' && c.type !== formatFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pillarLabel = PILLAR_CONFIG[c.pillar]?.label.toLowerCase() ?? '';
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchHook = c.hook?.toLowerCase().includes(q);
        const matchNotes = c.internal_notes?.toLowerCase().includes(q);
        const matchPillar = pillarLabel.includes(q);
        if (!matchTitle && !matchHook && !matchNotes && !matchPillar) return false;
      }
      return true;
    });
  }, [contents, formatFilter, searchQuery]);

  // Raggruppamento per le 6 colonne univoche
  const columnsData = useMemo(() => {
    const map: Record<StudioPipelineStatus, InstagramContent[]> = {
      idea: [],
      script_draft: [],
      ready_to_record: [],
      editing: [],
      ready_to_publish: [],
      published: [],
    };

    filteredContents.forEach((c) => {
      const normalized = normalizeToPipelineStatus(c.status);
      map[normalized].push(c);
    });

    // Ordina i pubblicati dal più recente
    map.published.sort((a, b) => {
      const dateA = new Date(a.published_at || a.updated_at || a.created_at).getTime();
      const dateB = new Date(b.published_at || b.updated_at || b.created_at).getTime();
      return dateB - dateA;
    });

    return map;
  }, [filteredContents]);

  // Lista ordinata per Vista Elenco / Archivio
  const listContents = useMemo(() => {
    const base = filteredContents.filter((c) => {
      const norm = normalizeToPipelineStatus(c.status);
      if (listStatusFilter === 'active') return norm !== 'published';
      if (listStatusFilter === 'ready_to_record') return norm === 'ready_to_record';
      if (listStatusFilter === 'published') return norm === 'published';
      return true;
    });

    return [...base].sort((a, b) => {
      const dateA = new Date(a.updated_at || a.created_at).getTime();
      const dateB = new Date(b.updated_at || b.created_at).getTime();
      return dateB - dateA;
    });
  }, [filteredContents, listStatusFilter]);

  const activeWorkCount = useMemo(() => {
    return (
      columnsData.idea.length +
      activeInboxIdeas.length +
      columnsData.script_draft.length +
      columnsData.ready_to_record.length +
      columnsData.editing.length +
      columnsData.ready_to_publish.length
    );
  }, [columnsData, activeInboxIdeas.length]);

  const toRecordCount = columnsData.ready_to_record.length;

  const renderFormatBadge = (type: ContentType) => {
    switch (type) {
      case 'reel':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-500/20 text-sky-300 border border-sky-500/30">
            <Video className="w-2.5 h-2.5" /> Reel
          </span>
        );
      case 'carousel':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <Layers className="w-2.5 h-2.5" /> Carousel
          </span>
        );
      case 'story':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30">
            <Smartphone className="w-2.5 h-2.5" /> Story
          </span>
        );
      case 'post':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <FileText className="w-2.5 h-2.5" /> Post
          </span>
        );
    }
  };

  return (
    <div className="space-y-4 w-full pb-8">
      {/* HEADER COMPATTO DELLA PIPELINE */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2 font-sans">
            <Kanban className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 shrink-0" />
            Pipeline Contenuti
          </h1>
          <div className="flex items-center gap-1.5 text-xs font-mono flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
              {activeWorkCount} attivi
            </span>
            {toRecordCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  setListStatusFilter('ready_to_record');
                }}
                className="px-2 py-0.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 font-bold flex items-center gap-1 transition cursor-pointer"
                title="Mostra solo i contenuti pronti da registrare"
              >
                <Flame className="w-3 h-3 text-rose-400" />
                <span>{toRecordCount} da registrare</span>
              </button>
            )}
            <span className="px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-300 border border-slate-700/70">
              {columnsData.published.length} pubblicati
            </span>
          </div>
        </div>

        {/* CONTROLLI VISTA & CTA */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {/* TOGGLE KANBAN / ELENCO */}
          <div className="flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Kanban className="w-3.5 h-3.5 text-amber-400" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="w-3.5 h-3.5 text-amber-400" />
              <span>Elenco</span>
            </button>
          </div>

          {viewMode === 'kanban' && (
            <button
              type="button"
              onClick={() => toggleColumnCollapsed('published')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                isPublishedCollapsed
                  ? 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                  : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:border-slate-600'
              }`}
              title={
                isPublishedCollapsed
                  ? 'Espandi colonna Pubblicati'
                  : 'Collassa colonna Pubblicati per dare più spazio al lavoro attivo'
              }
            >
              {isPublishedCollapsed ? (
                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>Pubblicati ({columnsData.published.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onQuickNewContent(formatFilter === 'all' ? 'reel' : formatFilter, 'idea')
            }
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md shadow-amber-500/20 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuovo Contenuto</span>
          </button>
        </div>
      </div>

      {/* FILTRI FORMATO E BARRA DI RICERCA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-900/60 border border-slate-800">
        {/* FORMAT FILTER TABS */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <span className="text-[11px] text-slate-500 font-mono uppercase font-bold mr-1 hidden sm:inline">
            Formato:
          </span>

          <button
            type="button"
            onClick={() => setFormatFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              formatFilter === 'all'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
            }`}
          >
            Tutti ({contents.length + activeInboxIdeas.length})
          </button>

          <button
            type="button"
            onClick={() => setFormatFilter('reel')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              formatFilter === 'reel'
                ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Reel ({contents.filter((c) => c.type === 'reel').length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFormatFilter('story')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              formatFilter === 'story'
                ? 'bg-rose-500 text-slate-950 font-bold shadow-sm'
                : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Stories ({contents.filter((c) => c.type === 'story').length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFormatFilter('carousel')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              formatFilter === 'carousel'
                ? 'bg-purple-500 text-slate-950 font-bold shadow-sm'
                : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Caroselli ({contents.filter((c) => c.type === 'carousel').length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFormatFilter('post')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              formatFilter === 'post'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Post ({contents.filter((c) => c.type === 'post').length})</span>
          </button>
        </div>

        {/* SEARCH INPUT */}
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca titolo, hook o pillar..."
            className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800 focus:border-amber-500 focus:outline-none text-white placeholder-slate-500 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
              title="Pulisci ricerca"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ─── VISTA 1: KANBAN BOARD A LARGHEZZA PIENA ─── */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-3.5 overflow-x-auto pb-4 items-stretch custom-scrollbar">
          {STUDIO_PIPELINE_COLUMNS.map((column, colIdx) => {
            const allColItems = columnsData[column.id];
            const isIdeaCol = column.id === 'idea';
            const isPublishedCol = column.id === 'published';
            const isCollapsed = collapsedCols.includes(column.id);
            const isDropTarget = dragOverCol === column.id;
            const totalColCount = isIdeaCol
              ? allColItems.length + activeInboxIdeas.length
              : allColItems.length;

            // Limita la colonna Pubblicati agli ultimi N salvo espansione o ricerca attiva
            const shouldTruncatePublished =
              isPublishedCol &&
              !showAllPublished &&
              !searchQuery.trim() &&
              allColItems.length > PUBLISHED_DEFAULT_LIMIT;

            const visibleColItems = shouldTruncatePublished
              ? allColItems.slice(0, PUBLISHED_DEFAULT_LIMIT)
              : allColItems;
            const hiddenPublishedCount = allColItems.length - visibleColItems.length;

            // COLONNA COLLASSATA (supporta comunque il Drop diretto!)
            if (isCollapsed) {
              return (
                <div
                  key={column.id}
                  onDragOver={(e) => handleColumnDragOver(e, column.id)}
                  onDragLeave={(e) => handleColumnDragLeave(e, column.id)}
                  onDrop={(e) => handleColumnDrop(e, column.id)}
                  onClick={() => toggleColumnCollapsed(column.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleColumnCollapsed(column.id);
                    }
                  }}
                  title={`Espandi colonna "${column.label}" (${totalColCount})`}
                  className={`w-12 shrink-0 flex flex-col items-center justify-between py-3.5 px-1.5 rounded-2xl border min-h-[540px] transition-all cursor-pointer select-none ${
                    isDropTarget
                      ? 'bg-amber-500/15 border-amber-400 ring-2 ring-amber-400/35 shadow-lg shadow-amber-500/10'
                      : 'bg-slate-900/50 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex flex-col items-center gap-2.5">
                    <ChevronsRight className="w-3.5 h-3.5 text-slate-400" />
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${column.badgeColor}`}
                    >
                      {totalColCount}
                    </span>
                  </div>

                  <span
                    className="text-[11px] font-bold text-slate-300 tracking-wider uppercase font-mono whitespace-nowrap"
                    style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                  >
                    {isDropTarget ? `Rilascia in ${column.label}` : column.label}
                  </span>

                  <div className="h-4" />
                </div>
              );
            }

            return (
              <div
                key={column.id}
                onDragOver={(e) => handleColumnDragOver(e, column.id)}
                onDragLeave={(e) => handleColumnDragLeave(e, column.id)}
                onDrop={(e) => handleColumnDrop(e, column.id)}
                className={`flex-1 min-w-[260px] flex flex-col rounded-2xl border min-h-[540px] transition-all shadow-md ${
                  isDropTarget
                    ? 'bg-amber-500/[0.04] border-amber-400/80 ring-2 ring-amber-400/25'
                    : 'bg-slate-900/60 border-slate-800/80'
                }`}
              >
                {/* COL HEADER */}
                <div
                  className={`px-3.5 py-3 border-b border-slate-800 bg-gradient-to-b ${column.bgGradient} rounded-t-2xl`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="text-xs font-bold text-white tracking-wide uppercase font-mono truncate">
                        {column.label}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0 ${column.badgeColor}`}
                      >
                        {totalColCount}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onQuickNewContent(
                            formatFilter === 'all' ? 'reel' : formatFilter,
                            column.id as ContentStatus
                          )
                        }
                        className="p-1 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-800/80 transition-colors cursor-pointer"
                        title={`Nuovo contenuto in "${column.label}"`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleColumnCollapsed(column.id)}
                        className="p-1 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/80 transition-colors cursor-pointer"
                        title={`Collassa colonna "${column.label}"`}
                      >
                        <ChevronsLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 line-clamp-1 mt-1">
                    {column.description}
                  </p>
                </div>

                {/* QUICK-ADD IDEA INLINE NELLA COLONNA IDEE */}
                {isIdeaCol && (
                  <form
                    onSubmit={(e) => void handleQuickAddIdea(e)}
                    className="px-2.5 pt-2.5"
                  >
                    <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 focus-within:border-amber-500/70 rounded-xl px-2.5 py-1.5 transition-colors">
                      <input
                        type="text"
                        value={quickIdeaTitle}
                        onChange={(e) => setQuickIdeaTitle(e.target.value)}
                        placeholder="+ Annota idea veloce e premi Invio..."
                        disabled={isCreatingQuickIdea}
                        className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none min-w-0"
                      />
                      {quickIdeaTitle.trim() && (
                        <button
                          type="submit"
                          disabled={isCreatingQuickIdea}
                          className="p-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer shrink-0"
                          title="Salva idea"
                        >
                          <Plus className="w-3 h-3 stroke-[3]" />
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {/* BANNER DROP ATTIVO */}
                {isDropTarget && draggingId && (
                  <div className="mx-2.5 mt-2.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-dashed border-amber-400/70 text-center text-[11px] font-semibold text-amber-300">
                    Rilascia qui per spostare in {column.label}
                  </div>
                )}

                {/* CARDS CONTAINER */}
                <div className="flex-1 p-2.5 space-y-2.5 overflow-y-auto max-h-[calc(100vh-270px)] custom-scrollbar">
                  {/* SEZIONE INBOX AI ATTIVA DA LAVORARE */}
                  {isIdeaCol && activeInboxIdeas.length > 0 && (
                    <div className="space-y-2 mb-2.5 pb-2.5 border-b border-amber-500/25">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-black text-amber-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          Spunti Inbox AI ({activeInboxIdeas.length})
                        </span>
                      </div>

                      {activeInboxIdeas.map((idea) => {
                        const suggestedType = idea.ai_content_opportunity?.suggestedType || 'reel';
                        const isConverting = convertingId === idea.id;
                        return (
                          <div
                            key={idea.id}
                            className="p-3 rounded-xl bg-gradient-to-br from-amber-500/10 to-amber-950/20 border border-amber-500/35 hover:border-amber-400/60 transition-all shadow-sm space-y-2"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                <Inbox className="w-2.5 h-2.5" />
                                Inbox AI
                              </span>
                              <span className="text-[9px] text-amber-300/80 uppercase font-mono font-bold">
                                {suggestedType}
                              </span>
                            </div>

                            <h4 className="text-xs font-bold text-white line-clamp-2">
                              {idea.ai_title || idea.raw_content}
                            </h4>

                            {idea.ai_summary && (
                              <p className="text-[10px] text-slate-400 line-clamp-2 italic bg-slate-950/50 p-1.5 rounded border border-amber-500/10">
                                "{idea.ai_summary}"
                              </p>
                            )}

                            <div className="pt-1.5 border-t border-amber-500/20 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => void handleArchiveInboxIdea(idea)}
                                className="text-[10px] font-semibold text-slate-400 hover:text-rose-300 flex items-center gap-1 transition-colors cursor-pointer"
                                title="Archivia questo spunto"
                              >
                                <Archive className="w-3 h-3" />
                                <span>Archivia</span>
                              </button>
                              <button
                                type="button"
                                disabled={isConverting}
                                onClick={() => void handleConvertInboxIdea(idea)}
                                className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-[10px] font-black flex items-center gap-1 transition cursor-pointer shadow-sm active:scale-95"
                                title="Converti e apri in Pipeline"
                              >
                                <Plus className="w-3 h-3 stroke-[3]" />
                                <span>{isConverting ? 'Conversione...' : 'Avvia in Pipeline'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {visibleColItems.length === 0 && (!isIdeaCol || activeInboxIdeas.length === 0) ? (
                    <div className="p-5 rounded-xl border border-dashed border-slate-800/80 text-center">
                      <p className="text-[11px] text-slate-500">
                        {draggingId ? 'Trascina qui un contenuto' : 'Nessun contenuto in questa fase'}
                      </p>
                      {!draggingId && (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickNewContent(
                              formatFilter === 'all' ? 'reel' : formatFilter,
                              column.id as ContentStatus
                            )
                          }
                          className="mt-2 text-[11px] font-semibold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer"
                        >
                          + Aggiungi qui
                        </button>
                      )}
                    </div>
                  ) : (
                    visibleColItems.map((item) => {
                      const pillarMeta =
                        PILLAR_CONFIG[item.pillar] ?? PILLAR_CONFIG.technique_execution;
                      const completeness = getCompleteness(item);
                      const isDragging = draggingId === item.id;
                      const isConfirmingDelete = confirmDeleteId === item.id;
                      const isDeleting = deletingId === item.id;

                      return (
                        <div
                          key={item.id}
                          draggable={!isConfirmingDelete}
                          onDragStart={(e) => handleCardDragStart(e, item)}
                          onDragEnd={handleCardDragEnd}
                          onClick={() => {
                            if (!isConfirmingDelete) {
                              onOpenContentEditor(item);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (
                              e.target === e.currentTarget &&
                              (e.key === 'Enter' || e.key === ' ')
                            ) {
                              e.preventDefault();
                              onOpenContentEditor(item);
                            }
                          }}
                          className={`group p-3 rounded-xl bg-slate-950/85 border transition-all shadow-sm space-y-2.5 cursor-pointer select-none ${
                            isDragging
                              ? 'opacity-40 scale-[0.98] border-amber-400/60 ring-1 ring-amber-400/40'
                              : isConfirmingDelete
                                ? 'border-rose-500/60 bg-rose-950/20'
                                : 'border-slate-800/90 hover:border-amber-500/45 hover:bg-slate-900/95'
                          }`}
                        >
                          {/* HEADER CARD */}
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <GripVertical
                                className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 shrink-0 cursor-grab active:cursor-grabbing transition-colors"
                                aria-hidden="true"
                              />
                              {renderFormatBadge(item.type)}
                              {item.scheduled_for && (
                                <span className="text-[10px] font-mono text-amber-300 flex items-center gap-1 truncate">
                                  <Calendar className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                                  {new Date(item.scheduled_for).toLocaleDateString('it-IT', {
                                    day: '2-digit',
                                    month: 'short',
                                  })}
                                </span>
                              )}
                            </div>

                            {!isConfirmingDelete && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(item.id);
                                }}
                                className="p-1 rounded-md text-slate-500 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-400 hover:bg-rose-500/15 transition-all cursor-pointer shrink-0"
                                title="Elimina contenuto"
                                aria-label={`Elimina ${item.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* CONFERMA ELIMINAZIONE INLINE */}
                          {isConfirmingDelete && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-rose-950/60 border border-rose-500/40"
                            >
                              <span className="text-[11px] font-semibold text-rose-200">
                                Eliminare?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                                >
                                  Annulla
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleConfirmDelete(item)}
                                  className="px-2 py-0.5 rounded bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-2.5 h-2.5" />
                                  <span>{isDeleting ? '...' : 'Elimina'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* TITOLO CONTENUTO */}
                          <h4 className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
                            {item.title}
                          </h4>

                          {/* HOOK */}
                          {item.hook && (
                            <p className="text-[11px] text-slate-400 italic line-clamp-2 bg-slate-900/70 px-2 py-1.5 rounded-lg border border-slate-800/70">
                              "{item.hook}"
                            </p>
                          )}

                          {/* PILLAR LEGGIBILE + COMPLETEZZA */}
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border truncate max-w-[62%] ${pillarMeta.badgeClass}`}
                              title={`Pillar: ${pillarMeta.label}`}
                            >
                              {pillarMeta.label}
                            </span>

                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              title={`Completezza: ${completeness.completedCount}/4 (Hook, Testo/Script, Asset Studio, Data)`}
                            >
                              <span
                                className={
                                  completeness.hasHook ? 'text-emerald-400' : 'text-slate-700'
                                }
                                title={completeness.hasHook ? 'Hook presente' : 'Hook mancante'}
                              >
                                <Sparkles className="w-3 h-3" />
                              </span>
                              <span
                                className={
                                  completeness.hasScript ? 'text-emerald-400' : 'text-slate-700'
                                }
                                title={
                                  completeness.hasScript
                                    ? 'Script o caption presenti'
                                    : 'Script/caption mancanti'
                                }
                              >
                                <FileText className="w-3 h-3" />
                              </span>
                              <span
                                className={
                                  completeness.hasAsset ? 'text-emerald-400' : 'text-slate-700'
                                }
                                title={
                                  completeness.hasAsset
                                    ? 'Asset grafico pronto'
                                    : 'Asset grafico mancante'
                                }
                              >
                                <ImageIcon className="w-3 h-3" />
                              </span>
                              <span
                                className={
                                  completeness.hasSchedule ? 'text-amber-400' : 'text-slate-700'
                                }
                                title={
                                  completeness.hasSchedule
                                    ? 'Data programmata'
                                    : 'Non ancora programmato'
                                }
                              >
                                <Calendar className="w-3 h-3" />
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 ml-0.5">
                                {completeness.completedCount}/4
                              </span>
                            </div>
                          </div>

                          {/* FOOTER AZIONI PULITO */}
                          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              disabled={colIdx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveStep(item, 'prev');
                              }}
                              className="p-1 rounded bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 disabled:hover:bg-slate-800/60 disabled:hover:text-slate-400 transition-colors cursor-pointer disabled:cursor-default"
                              title="Sposta a colonna precedente"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenDedicatedStudio(item);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                            >
                              <span>
                                {item.type === 'carousel' || item.type === 'story' ? 'Studio' : 'Editor'}
                              </span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>

                            <button
                              type="button"
                              disabled={colIdx === STUDIO_PIPELINE_COLUMNS.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveStep(item, 'next');
                              }}
                              className="p-1 rounded bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 disabled:hover:bg-slate-800/60 disabled:hover:text-slate-400 transition-colors cursor-pointer disabled:cursor-default"
                              title="Sposta a colonna successiva"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* CONTROLLI LIMITAZIONE COLONNA PUBBLICATI */}
                  {isPublishedCol && allColItems.length > PUBLISHED_DEFAULT_LIMIT && !searchQuery.trim() && (
                    <div className="pt-1 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setShowAllPublished((prev) => !prev)}
                        className="w-full py-1.5 px-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                      >
                        {showAllPublished
                          ? `Mostra solo gli ultimi ${PUBLISHED_DEFAULT_LIMIT}`
                          : `Mostra altri ${hiddenPublishedCount} pubblicati`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setViewMode('list');
                          setListStatusFilter('published');
                        }}
                        className="w-full py-1 text-[10px] font-semibold text-amber-400/90 hover:text-amber-300 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>Apri tutti in vista Elenco</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ─── VISTA 2: ELENCO / ARCHIVIO COMPATTO (SOSTITUISCE LIBRERIA) ─── */
        <div className="space-y-3">
          {/* FILTRI STATO RAPIDI PER LA VISTA ELENCO */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Tutti (${filteredContents.length})` },
                  {
                    id: 'active',
                    label: `In lavorazione (${filteredContents.filter((c) => normalizeToPipelineStatus(c.status) !== 'published').length})`,
                  },
                  {
                    id: 'ready_to_record',
                    label: `Da registrare (${columnsData.ready_to_record.length})`,
                  },
                  {
                    id: 'published',
                    label: `Pubblicati (${columnsData.published.length})`,
                  },
                ] as { id: ListStatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setListStatusFilter(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    listStatusFilter === tab.id
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {listContents.length} risultati
            </span>
          </div>

          <div className="rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden shadow-md">
            {listContents.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-300">
                  Nessun contenuto corrisponde ai filtri attuali
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setListStatusFilter('all');
                    setFormatFilter('all');
                    setSearchQuery('');
                  }}
                  className="text-xs font-semibold text-amber-400 hover:underline cursor-pointer"
                >
                  Reimposta filtri
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950/80 border-b border-slate-800 text-[10px] uppercase font-mono text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Formato</th>
                      <th className="px-4 py-3">Titolo & Hook</th>
                      <th className="px-4 py-3">Pillar</th>
                      <th className="px-4 py-3">Fase</th>
                      <th className="px-4 py-3">Completezza</th>
                      <th className="px-4 py-3 text-right">Azioni</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {listContents.map((item) => {
                      const normStatus = normalizeToPipelineStatus(item.status);
                      const pillarMeta =
                        PILLAR_CONFIG[item.pillar] ?? PILLAR_CONFIG.technique_execution;
                      const completeness = getCompleteness(item);
                      const isConfirmingDelete = confirmDeleteId === item.id;
                      const isDeleting = deletingId === item.id;

                      return (
                        <tr
                          key={item.id}
                          onClick={() => onOpenContentEditor(item)}
                          className="hover:bg-slate-900/90 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            {renderFormatBadge(item.type)}
                          </td>
                          <td className="px-4 py-3 max-w-md">
                            <div className="font-bold text-white truncate">{item.title}</div>
                            {item.hook && (
                              <div className="text-[11px] text-slate-400 italic truncate mt-0.5">
                                "{item.hook}"
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border ${pillarMeta.badgeClass}`}
                            >
                              {pillarMeta.label}
                            </span>
                          </td>
                          <td
                            className="px-4 py-3 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              value={normStatus}
                              onChange={(e) =>
                                void handleMoveToColumn(
                                  item,
                                  e.target.value as StudioPipelineStatus
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700/80 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                            >
                              {STUDIO_PIPELINE_COLUMNS.map((col) => (
                                <option key={col.id} value={col.id}>
                                  {col.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-[11px] text-slate-400">
                              {completeness.completedCount}/4
                            </span>
                          </td>
                          <td
                            className="px-4 py-3 whitespace-nowrap text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                                >
                                  Annulla
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleConfirmDelete(item)}
                                  className="px-2 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  {isDeleting ? '...' : 'Elimina'}
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={duplicatingId === item.id}
                                  onClick={() => void handleDuplicateContent(item)}
                                  className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
                                  title="Duplica come nuova idea"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDedicatedStudio(item)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[11px] font-semibold cursor-pointer"
                                >
                                  {item.type === 'carousel' || item.type === 'story'
                                    ? 'Studio'
                                    : 'Editor'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                                  title="Elimina contenuto"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
