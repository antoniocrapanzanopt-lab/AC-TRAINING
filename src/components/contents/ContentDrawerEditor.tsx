import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  Save,
  Video,
  Calendar,
  Flame,
  FileText,
  MessageSquare,
  Share2,
  Copy,
  Check,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Type,
  Play,
  Pause,
  Clock,
  Plus,
  RotateCcw,
  SplitSquareVertical,
  Hash,
  Smile,
  Trash2,
  ArrowRight,
  ArrowLeftRight,
  Target,
} from 'lucide-react';
import {
  InstagramContent,
  ContentType,
  ContentPillar,
  ContentStatus,
} from '../../types/inboxAndContent';
import { MonthlyCommunicationFocus } from '../../types/productivity';
import { InstagramCarousel } from '../../types/carousel';
import { InstagramCoverData } from '../../types/cover';
import { InstagramStorySequence } from '../../types/story';
import { useContents } from '../../context/ContentsContext';
import { useToast } from '../../context/ToastContext';
import { createEmptyCarousel } from '../../services/carouselGeneratorService';
import { generateDefaultCoverFromContent } from '../../services/coverGeneratorService';
import { getContentGraphics } from '../../services/contentsService';
import { CoverCardPreview } from './cover/CoverCardPreview';
import { openContentStudio, normalizeContentFormat } from '../../utils/contentStudioRouter';
import { SectionErrorBoundary } from '../common/SectionErrorBoundary';

const CarouselStudioModal = React.lazy(() =>
  import('./carousel/CarouselStudioModal').then((m) => ({ default: m.CarouselStudioModal }))
);
const CarouselStructuredEditor = React.lazy(() =>
  import('./carousel/CarouselStructuredEditor').then((m) => ({ default: m.CarouselStructuredEditor }))
);
const CoverStudioModal = React.lazy(() =>
  import('./cover/CoverStudioModal').then((m) => ({ default: m.CoverStudioModal }))
);
const StoryStudioModal = React.lazy(() =>
  import('./story/StoryStudioModal').then((m) => ({ default: m.StoryStudioModal }))
);
const StoryStructuredEditor = React.lazy(() =>
  import('./story/StoryStructuredEditor').then((m) => ({ default: m.StoryStructuredEditor }))
);

/**
 * Precarica i moduli pesanti degli editor in background (idle)
 * per eliminare qualsiasi latenza o schermata di caricamento al click
 */
export const preloadDrawerEditors = (): void => {
  try {
    void import('./carousel/CarouselStructuredEditor');
    void import('./carousel/CarouselStudioModal');
    void import('./cover/CoverStudioModal');
    void import('./story/StoryStructuredEditor');
    void import('./story/StoryStudioModal');
  } catch {
    // ignore
  }
};

interface ContentDrawerEditorProps {
  isOpen: boolean;
  onClose: () => void;
  contentToEdit?: InstagramContent | null;
  initialData?: Partial<InstagramContent>;
  mode?: 'create' | 'edit';
  autoOpenStudio?: boolean;
  monthlyFocus?: MonthlyCommunicationFocus | null;
  onOpenReelAudit?: (content: InstagramContent) => void;
}

const CONTENT_TYPES: { value: ContentType; label: string; icon: string; desc: string }[] = [
  { value: 'reel', label: 'Reel', icon: '🎬', desc: 'Video breve 9:16' },
  { value: 'story', label: 'Storia', icon: '📱', desc: 'Interazione 24h' },
  { value: 'carousel', label: 'Carosello', icon: '📑', desc: 'Post a schede 4:5' },
  { value: 'post', label: 'Post', icon: '🖼️', desc: 'Foto + Caption' },
];

const CONTENT_PILLARS: { value: ContentPillar; label: string }[] = [
  { value: 'technique_execution', label: '🏋️ Tecnica & Esecuzione' },
  { value: 'common_mistakes', label: '❌ Errori Comuni' },
  { value: 'mindset_discipline', label: '🧠 Mindset & Disciplina' },
  { value: 'nutrition_science', label: '🥗 Scienza della Nutrizione' },
  { value: 'client_transformation', label: '⭐ Trasformazioni Clienti' },
  { value: 'coaching_faq', label: '💬 Domande Frequenti (FAQ)' },
  { value: 'authority_lifestyle', label: '👑 Authority & Lifestyle' },
  { value: 'promotion_launch', label: '🚀 Promozione & Lanci' },
];

const PIPELINE_STATUS_STEPS: { value: ContentStatus; label: string; shortLabel: string; activeClass: string }[] = [
  { value: 'idea', label: 'Idee', shortLabel: 'Idee', activeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/50' },
  { value: 'script_draft', label: 'Script', shortLabel: 'Script', activeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/50' },
  { value: 'ready_to_record', label: 'Da registrare', shortLabel: 'Registra', activeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/50' },
  { value: 'editing', label: 'Montaggio', shortLabel: 'Montaggio', activeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/50' },
  { value: 'ready_to_publish', label: 'Pronti', shortLabel: 'Pronti', activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' },
  { value: 'published', label: 'Pubblicati', shortLabel: 'Pubblicati', activeClass: 'bg-slate-600/30 text-slate-200 border-slate-500/60' },
];

function normalizeEditorStatus(status?: ContentStatus | null): ContentStatus {
  if (!status || status === 'idea') return 'idea';
  if (status === 'script_draft') return 'script_draft';
  if (status === 'ready_to_record') return 'ready_to_record';
  if (status === 'recorded' || status === 'editing') return 'editing';
  if (status === 'ready_to_publish') return 'ready_to_publish';
  if (status === 'published' || status === 'repurpose') return 'published';
  return 'idea';
}

function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const QUICK_HOOK_TEMPLATES = [
  'Se senti [Esercizio] su [Muscolo errato], fermati subito: stai facendo questo errore...',
  'Il 90% delle persone sbaglia [Esercizio] perché non conosce questa regola...',
  'Smetti di fare [Esercizio/Abitudine] se vuoi [Risultato desiderato]. Fai invece così...',
  '3 errori invisibili che ti impediscono di progredire su [Obiettivo]...',
];

const POPULAR_FITNESS_HASHTAGS = [
  '#allenamento',
  '#bodybuildingitalia',
  '#coachingonline',
  '#ipertrofia',
  '#biomeccanica',
  '#palestra',
  '#fitnessitalia',
  '#nutrizionesportiva',
];

const COMMON_EMOJIS = ['🔥', '💪', '🏋️', '❌', '✅', '🧠', '🥗', '📈', '🚀', '👇'];

const SCRIPT_TEMPLATES: Record<ContentType, string> = {
  reel: `1. Gancio visivo (0-3s): Mostra subito l'errore o il punto critico
2. Spiegazione rapida (4-15s): Perché questo compromette i risultati / provoca fastidio
3. Dimostrazione corretta (16-35s): Esecuzione guidata passo-passo con cue verbali
4. Ricapitolazione & CTA (36-45s): "Salva il video e applicalo nel prossimo allenamento"`,
  carousel: `Slide 1 (Copertina): Titolo forte + Immagine chiara del problema
Slide 2: Perché il metodo tradizionale fallisce
Slide 3: Il principio biomeccanico / nutrizionale corretto
Slide 4: Guida pratica applicabile in palestra
Slide 5: Esempio pratico / Tabella riassuntiva
Slide 6: CTA finale (Salva / Commenta per approfondire)`,
  story: `Storia 1: Sondaggio / Domanda per agganciare ("Ti capita mai di...?")
Storia 2: Spiegazione breve del perché succede
Storia 3: Consiglio pratico / Dimostrazione rapida
Storia 4: Box domande o invito ad andare in DM`,
  post: `Gancio iniziale (prima riga ad alto impatto)

Corpo del post: Spiegazione dettagliata con punti elenco per facilitare la lettura.

Call to Action finale.`,
};

const createDefaultStorySequence = (title?: string): InstagramStorySequence => ({
  id: `seq_${Date.now()}`,
  title: title || 'Stories Instagram',
  status: 'draft',
  stories: [],
  settings: {
    templateId: 'minimal_dark',
    fontFamily: 'Inter',
    brandName: 'AC COACHING',
    brandHandle: '@antoniocrapanzano_coach',
    showWatermark: true,
    watermarkText: '• AC COACHING •',
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

type RightTabMode = 'script' | 'caption' | 'split' | 'story_visual';
type ScriptFontSize = 'sm' | 'base' | 'lg' | 'xl';
type ScriptFontFamily = 'sans' | 'mono';

const FONT_SIZE_CLASSES: Record<ScriptFontSize, { editor: string; label: string; px: string }> = {
  sm: { editor: 'text-[13px] leading-relaxed', label: 'Compatto', px: '13px' },
  base: { editor: 'text-[15px] leading-7', label: 'Standard', px: '15px' },
  lg: { editor: 'text-base leading-7', label: 'Grande', px: '16px' },
  xl: { editor: 'text-lg leading-loose', label: 'Leggibile', px: '18px' },
};

const FOCUS_FONT_SIZE_CLASSES: Record<ScriptFontSize, string> = {
  sm: 'text-base leading-relaxed',
  base: 'text-lg leading-relaxed',
  lg: 'text-xl leading-loose',
  xl: 'text-2xl leading-loose',
};

export const ContentDrawerEditor: React.FC<ContentDrawerEditorProps> = ({
  isOpen,
  onClose,
  contentToEdit,
  initialData,
  mode: propMode,
  autoOpenStudio = false,
  monthlyFocus = null,
  onOpenReelAudit,
}) => {
  const mode: 'create' | 'edit' = propMode || (contentToEdit && contentToEdit.id ? 'edit' : 'create');
  const { createContent, updateContent, deleteContentById } = useContents();
  const { showSuccess, showError } = useToast();

  // ID effettivo del contenuto (aggiornato se creato via Salva senza chiudere)
  const [savedContentId, setSavedContentId] = useState<string | null>(contentToEdit?.id ?? null);
  const effectiveContentId = savedContentId || contentToEdit?.id || null;
  const isEditSession = Boolean(effectiveContentId);

  // Conferme inline (al posto di window.confirm)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showUnsavedCloseConfirm, setShowUnsavedCloseConfirm] = useState(false);
  const [showHookTemplates, setShowHookTemplates] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [graphicsDirty, setGraphicsDirty] = useState(false);

  const handleConfirmDelete = async () => {
    if (!effectiveContentId) return;
    try {
      setIsDeleting(true);
      await deleteContentById(effectiveContentId);
      setShowDeleteConfirm(false);
      onClose();
    } catch {
      // Errore già mostrato da context
    } finally {
      setIsDeleting(false);
    }
  };

  const [title, setTitle] = useState('');
  const [type, setType] = useState<ContentType>('reel');
  const [pillar, setPillar] = useState<ContentPillar>('technique_execution');
  const [status, setStatus] = useState<ContentStatus>('idea');
  const [hook, setHook] = useState('');
  const [scriptBody, setScriptBody] = useState('');
  const [caption, setCaption] = useState('');
  const [callToAction, setCallToAction] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [carouselData, setCarouselData] = useState<InstagramCarousel | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [copiedFullPost, setCopiedFullPost] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Modale Carousel Studio
  const [isCarouselStudioOpen, setIsCarouselStudioOpen] = useState(false);
  const [carouselStudioInitialSlideIndex, setCarouselStudioInitialSlideIndex] = useState<number>(0);

  // Modale Cover Studio (per Reel e Post)
  const [coverData, setCoverData] = useState<InstagramCoverData | null>(null);
  const [isCoverStudioOpen, setIsCoverStudioOpen] = useState(false);

  // Modale Story Studio (per Stories 1080x1920)
  const [storyData, setStoryData] = useState<InstagramStorySequence | null>(null);
  const [isStoryStudioOpen, setIsStoryStudioOpen] = useState(false);
  const [storyStudioInitialIndex, setStoryStudioInitialIndex] = useState<number>(0);


  // Tab di visualizzazione colonna destra: 'script' | 'caption' | 'split'
  const [activeTab, setActiveTab] = useState<RightTabMode>('script');

  // Impostazioni di lettura e visualizzazione script
  const [fontSize, setFontSize] = useState<ScriptFontSize>('base');
  const [fontFamily, setFontFamily] = useState<ScriptFontFamily>('sans');
  const [isFocusMode, setIsFocusMode] = useState(false);

  // Progressive disclosure per formato Carosello (mostra dettagli collassabili)
  const [showCarouselDetails, setShowCarouselDetails] = useState(false);

  // Teleprompter per la modalità Focus
  const [isTeleprompterActive, setIsTeleprompterActive] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState<number>(2); // 1 = lento, 2 = medio, 3 = rapido
  const focusScrollContainerRef = useRef<HTMLDivElement>(null);
  const teleprompterAnimationRef = useRef<number | null>(null);

  // Tracciamento stato inizializzazione per evitare reset distruttivi durante re-render
  const hasInitializedRef = useRef(false);
  const lastContentIdRef = useRef<string | undefined>(undefined);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [carouselStudioTargetField, setCarouselStudioTargetField] = useState<string | undefined>(undefined);

  // Tracciamento bozza locale in localStorage per prevenire perdita accidentale dati
  const draftStorageKey = useMemo(() => {
    if (contentToEdit?.id) return `ac_content_draft_${contentToEdit.id}`;
    if (title.trim()) return `ac_content_draft_new_${title.trim().toLowerCase().replace(/[^a-z0-9]/gi, '_')}`;
    return null;
  }, [contentToEdit?.id, title]);

  const [localDraftDetected, setLocalDraftDetected] = useState<{
    scriptBody: string;
    caption: string;
    timestamp: number;
    wordCount: number;
  } | null>(null);

  // Rileva se esiste una bozza locale non sincronizzata
  useEffect(() => {
    if (!isOpen || !draftStorageKey) return;
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        const draftWords = (parsed.scriptBody || '').trim().split(/\s+/).filter(Boolean).length;
        const currentWords = (scriptBody || '').trim().split(/\s+/).filter(Boolean).length;
        if (draftWords > 0 && (draftWords !== currentWords || parsed.scriptBody !== scriptBody)) {
          setLocalDraftDetected({
            scriptBody: parsed.scriptBody || '',
            caption: parsed.caption || '',
            timestamp: parsed.timestamp || Date.now(),
            wordCount: draftWords,
          });
        }
      }
    } catch {
      // Ignora errori di parsing
    }
  }, [isOpen, draftStorageKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Salvataggio automatico continuo in locale (debounced 500ms)
  useEffect(() => {
    if (!isOpen || !draftStorageKey) return;
    if (!scriptBody.trim() && !caption.trim()) return;

    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            scriptBody,
            caption,
            timestamp: Date.now(),
          })
        );
      } catch (e) {
        console.warn('Auto-save bozza locale fallito:', e);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [isOpen, draftStorageKey, scriptBody, caption]);

  const handleRestoreLocalDraft = useCallback(() => {
    if (!localDraftDetected) return;
    if (localDraftDetected.scriptBody) setScriptBody(localDraftDetected.scriptBody);
    if (localDraftDetected.caption) setCaption(localDraftDetected.caption);
    setLocalDraftDetected(null);
    showSuccess('Bozza locale recuperata e ripristinata con successo!');
  }, [localDraftDetected, showSuccess]);

  const handleDismissLocalDraft = useCallback(() => {
    setLocalDraftDetected(null);
    if (draftStorageKey) {
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {}
    }
  }, [draftStorageKey]);

  const handleFocusTitle = useCallback(() => {
    if (titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  // Router esplicito verso gli Studio (evita fallback a Reel)
  const handleOpenContentStudio = useCallback((targetFormat?: string, initialIndex: number = 0, targetField?: string) => {
    const activeFormat = targetFormat || type;
    setCarouselStudioTargetField(targetField);
    openContentStudio(
      activeFormat,
      {
        openStoryStudio: (idx = 0) => {
          if (!storyData) {
            setStoryData(createDefaultStorySequence(title));
          }
          setStoryStudioInitialIndex(idx);
          setIsStoryStudioOpen(true);
          setIsCarouselStudioOpen(false);
          setIsFocusMode(false);
        },
        openCarouselStudio: (idx = 0) => {
          if (!carouselData) {
            const freshCarousel = createEmptyCarousel(contentToEdit?.id);
            setCarouselData(freshCarousel);
          }
          setCarouselStudioInitialSlideIndex(idx);
          setIsCarouselStudioOpen(true);
          setIsStoryStudioOpen(false);
          setIsFocusMode(false);
        },
        openReelStudio: () => {
          setIsFocusMode(true);
          setIsStoryStudioOpen(false);
          setIsCarouselStudioOpen(false);
        },
        openPostEditor: () => {
          setActiveTab('caption');
          setIsStoryStudioOpen(false);
          setIsCarouselStudioOpen(false);
          setIsFocusMode(false);
        },
      },
      initialIndex
    );
  }, [type, title, storyData, carouselData, contentToEdit?.id]);

  useEffect(() => {
    if (!isOpen) {
      hasInitializedRef.current = false;
      lastContentIdRef.current = undefined;
      // RESET COMPLETO DELLO STATO QUANDO IL DRAWER SI CHIUDE
      setTitle('');
      setType('reel');
      setPillar('technique_execution');
      setStatus('idea');
      setHook('');
      setScriptBody('');
      setCaption('');
      setCallToAction('');
      setScheduledFor('');
      setInternalNotes('');
      setCarouselData(null);
      setCoverData(null);
      setStoryData(null);
      setSavedContentId(null);
      setSavedSnapshot('');
      setGraphicsDirty(false);
      setLastSavedAt(null);
      setShowDeleteConfirm(false);
      setShowUnsavedCloseConfirm(false);
      setShowHookTemplates(false);
      setIsCarouselStudioOpen(false);
      setIsCoverStudioOpen(false);
      setIsStoryStudioOpen(false);
      setIsFocusMode(false);
      return;
    }

    const currentContentId = contentToEdit?.id;
    // Se il drawer è già aperto ed è già stato inizializzato per questo contenuto/sessione,
    // NON resettare né sovrascrivere lo stato dell'utente a causa di re-render esterni
    if (hasInitializedRef.current && lastContentIdRef.current === currentContentId) {
      return;
    }

    hasInitializedRef.current = true;
    lastContentIdRef.current = currentContentId;

    if (mode === 'edit' && contentToEdit && contentToEdit.id) {
      // MODALITÀ EDIT: CARICA ESCLUSIVAMENTE IL CONTENUTO CON L'ID RICHIESTO
      const normalizedType = normalizeContentFormat(contentToEdit.type);
      const initTitle = contentToEdit.title || '';
      const initPillar = contentToEdit.pillar || 'technique_execution';
      const initStatus = normalizeEditorStatus(contentToEdit.status);
      const initHook = contentToEdit.hook || '';
      const initScript = contentToEdit.script_body || '';
      const initCaption = contentToEdit.caption || '';
      const initCta = contentToEdit.call_to_action || '';
      const initScheduled = contentToEdit.scheduled_for ? contentToEdit.scheduled_for.slice(0, 16) : '';
      const initNotes = contentToEdit.internal_notes || '';

      setSavedContentId(contentToEdit.id);
      setTitle(initTitle);
      setType(normalizedType);
      setPillar(initPillar);
      setStatus(initStatus);
      setHook(initHook);
      setScriptBody(initScript);
      setCaption(initCaption);
      setCallToAction(initCta);
      setScheduledFor(initScheduled);
      setInternalNotes(initNotes);
      setCarouselData(contentToEdit.carousel_data || null);
      setCoverData(contentToEdit.cover_data || null);
      setStoryData(contentToEdit.story_data || null);
      setGraphicsDirty(false);
      setLastSavedAt(null);
      setShowDeleteConfirm(false);
      setShowUnsavedCloseConfirm(false);
      setSavedSnapshot(
        JSON.stringify({
          title: initTitle.trim(),
          type: normalizedType,
          pillar: initPillar,
          status: initStatus,
          hook: initHook.trim(),
          scriptBody: initScript,
          caption: initCaption,
          callToAction: initCta.trim(),
          scheduledFor: initScheduled,
          internalNotes: initNotes.trim(),
        })
      );

      const openRequestedStudioIfNeeded = (
        resolvedCarousel: InstagramCarousel | null,
        resolvedStory: InstagramStorySequence | null
      ) => {
        if (!autoOpenStudio) return;
        if (normalizedType === 'carousel') {
          if (!resolvedCarousel) {
            setCarouselData(createEmptyCarousel(contentToEdit.id));
          }
          setCarouselStudioInitialSlideIndex(0);
          setIsCarouselStudioOpen(true);
        } else if (normalizedType === 'story') {
          if (!resolvedStory) {
            setStoryData(createDefaultStorySequence(initTitle));
          }
          setStoryStudioInitialIndex(0);
          setIsStoryStudioOpen(true);
        }
      };

      // Se i dati grafici non erano già presenti nell'oggetto listing, caricali via getContentGraphics
      if (contentToEdit.id && (!contentToEdit.carousel_data && !contentToEdit.cover_data && !contentToEdit.story_data)) {
        getContentGraphics(contentToEdit.id).then((graphics) => {
          if (lastContentIdRef.current === contentToEdit.id) {
            if (graphics.carousel_data) setCarouselData(graphics.carousel_data);
            if (graphics.cover_data) setCoverData(graphics.cover_data);
            if (graphics.story_data) setStoryData(graphics.story_data);
            openRequestedStudioIfNeeded(
              graphics.carousel_data || null,
              graphics.story_data || null
            );
          }
        }).catch((err) => {
          console.warn('Errore caricamento graphics on-demand in drawer:', err);
          if (lastContentIdRef.current === contentToEdit.id) {
            openRequestedStudioIfNeeded(null, null);
          }
        });
      } else {
        openRequestedStudioIfNeeded(
          contentToEdit.carousel_data || null,
          contentToEdit.story_data || null
        );
      }

      if (normalizedType === 'story') {
        setActiveTab('story_visual');
      } else if (normalizedType === 'post') {
        setActiveTab('caption');
      } else {
        setActiveTab('script');
      }
    } else {
      // MODALITÀ CREATE: NESSUN DATO PRECEDENTE O DEMO, TUTTI I CAMPI VUOTI
      const initialType = normalizeContentFormat(initialData?.type);
      const initTitle = initialData?.title || '';
      const initPillar = initialData?.pillar || 'technique_execution';
      const initStatus = normalizeEditorStatus(initialData?.status);
      const initHook = initialData?.hook || '';
      const initScript = initialData?.script_body || '';
      const initCaption = initialData?.caption || '';
      const initCta = initialData?.call_to_action || '';
      const initScheduled = initialData?.scheduled_for ? initialData.scheduled_for.slice(0, 16) : '';
      const initNotes = initialData?.internal_notes || '';

      setSavedContentId(null);
      setTitle(initTitle);
      setType(initialType);
      setPillar(initPillar);
      setStatus(initStatus);
      setHook(initHook);
      setScriptBody(initScript);
      setCaption(initCaption);
      setCallToAction(initCta);
      setScheduledFor(initScheduled);
      setInternalNotes(initNotes);
      setCarouselData(null);
      setCoverData(null);
      setStoryData(null);
      setGraphicsDirty(false);
      setLastSavedAt(null);
      setShowDeleteConfirm(false);
      setShowUnsavedCloseConfirm(false);
      setSavedSnapshot(
        JSON.stringify({
          title: initTitle.trim(),
          type: initialType,
          pillar: initPillar,
          status: initStatus,
          hook: initHook.trim(),
          scriptBody: initScript,
          caption: initCaption,
          callToAction: initCta.trim(),
          scheduledFor: initScheduled,
          internalNotes: initNotes.trim(),
        })
      );
      if (initialType === 'story') {
        setActiveTab('story_visual');
      } else if (initialType === 'post') {
        setActiveTab('caption');
      } else {
        setActiveTab('script');
      }
    }
  }, [isOpen, mode, contentToEdit, initialData, autoOpenStudio]);

  // Gestione Teleprompter Auto-Scroll in Focus Mode
  useEffect(() => {
    if (!isTeleprompterActive) {
      if (teleprompterAnimationRef.current) {
        cancelAnimationFrame(teleprompterAnimationRef.current);
        teleprompterAnimationRef.current = null;
      }
      return;
    }

    const scrollContainer = focusScrollContainerRef.current;
    if (!scrollContainer) return;

    let lastTimestamp = performance.now();
    const speedFactor = scrollSpeed === 1 ? 0.4 : scrollSpeed === 2 ? 0.8 : 1.4;

    const autoScroll = (currentTimestamp: number) => {
      const delta = currentTimestamp - lastTimestamp;
      lastTimestamp = currentTimestamp;

      if (scrollContainer) {
        scrollContainer.scrollTop += (delta * 0.05 * speedFactor);
        
        // Verifica fine scorrimento
        if (scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 2) {
          setIsTeleprompterActive(false);
          return;
        }
      }

      teleprompterAnimationRef.current = requestAnimationFrame(autoScroll);
    };

    teleprompterAnimationRef.current = requestAnimationFrame(autoScroll);

    return () => {
      if (teleprompterAnimationRef.current) {
        cancelAnimationFrame(teleprompterAnimationRef.current);
      }
    };
  }, [isTeleprompterActive, scrollSpeed]);

  const currentTextSnapshot = useMemo(
    () =>
      JSON.stringify({
        title: title.trim(),
        type,
        pillar,
        status,
        hook: hook.trim(),
        scriptBody,
        caption,
        callToAction: callToAction.trim(),
        scheduledFor,
        internalNotes: internalNotes.trim(),
      }),
    [title, type, pillar, status, hook, scriptBody, caption, callToAction, scheduledFor, internalNotes]
  );

  const hasUnsavedChanges = useMemo(
    () => savedSnapshot !== '' && (currentTextSnapshot !== savedSnapshot || graphicsDirty),
    [savedSnapshot, currentTextSnapshot, graphicsDirty]
  );

  const handleSave = useCallback(
    async (options?: { closeAfterSave?: boolean }) => {
      const closeAfterSave = options?.closeAfterSave ?? true;
      if (!title.trim() || isSaving) return;

      setIsSaving(true);
      try {
        const payload: Partial<InstagramContent> = {
          title: title.trim(),
          type,
          pillar,
          status,
          hook:
            type === 'story' && storyData?.stories?.[0]
              ? storyData.stories[0].headline
              : type === 'carousel' && carouselData?.slides?.[0]
                ? carouselData.slides[0].headline || carouselData.slides[0].headlineHighlight || null
                : hook.trim() || null,
          script_body: scriptBody.trim() || null,
          caption: caption.trim() || null,
          call_to_action:
            type === 'story' && storyData?.stories && storyData.stories.length > 0
              ? storyData.stories[storyData.stories.length - 1].bodyText || callToAction.trim() || null
              : type === 'carousel' && carouselData?.slides && carouselData.slides.length > 0
                ? carouselData.slides[carouselData.slides.length - 1].bodyText ||
                  carouselData.slides[carouselData.slides.length - 1].headline ||
                  null
                : callToAction.trim() || null,
          scheduled_for: scheduledFor ? new Date(scheduledFor).toISOString() : null,
          internal_notes: internalNotes.trim() || null,
          carousel_data: carouselData,
          cover_data: coverData,
          story_data: storyData,
          origin_inbox_id: contentToEdit?.origin_inbox_id || initialData?.origin_inbox_id || null,
        };

        if (effectiveContentId) {
          await updateContent(effectiveContentId, payload);
        } else {
          const created = await createContent(payload);
          setSavedContentId(created.id);
          lastContentIdRef.current = created.id;
        }

        // Aggiorna snapshot pulito e orario ultimo salvataggio
        setSavedSnapshot(currentTextSnapshot);
        setGraphicsDirty(false);
        setShowUnsavedCloseConfirm(false);
        setLastSavedAt(
          new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
        );

        // Rimuovi bozza locale dopo salvataggio completato
        if (draftStorageKey) {
          try {
            localStorage.removeItem(draftStorageKey);
          } catch {
            // ignore
          }
        }

        if (closeAfterSave) {
          onClose();
        }
      } catch (err: unknown) {
        console.error('Errore salvataggio:', err);
        const msg = err instanceof Error ? err.message : 'Errore nel salvataggio del contenuto.';
        showError(
          `Salvataggio non completato: ${msg}. La bozza è comunque al sicuro nella cache locale.`
        );
      } finally {
        setIsSaving(false);
      }
    },
    [
      title,
      isSaving,
      type,
      pillar,
      status,
      hook,
      scriptBody,
      caption,
      callToAction,
      scheduledFor,
      internalNotes,
      carouselData,
      coverData,
      storyData,
      contentToEdit,
      initialData,
      effectiveContentId,
      currentTextSnapshot,
      updateContent,
      createContent,
      onClose,
      draftStorageKey,
      showError,
    ]
  );

  const handleRequestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowUnsavedCloseConfirm(true);
      setShowDeleteConfirm(false);
      return;
    }
    onClose();
  }, [hasUnsavedChanges, onClose]);

  // Scorciatoie da tastiera: Cmd+S/Ctrl+S salva senza chiudere, Esc chiude focus o drawer, Spazio play/pausa teleprompter
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave({ closeAfterSave: false });
        return;
      }

      if (e.key === 'Escape') {
        if (isFocusMode) {
          setIsTeleprompterActive(false);
          setIsFocusMode(false);
          return;
        }
        if (showUnsavedCloseConfirm) {
          setShowUnsavedCloseConfirm(false);
          return;
        }
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
          return;
        }
        if (!isCarouselStudioOpen && !isCoverStudioOpen && !isStoryStudioOpen) {
          handleRequestClose();
        }
        return;
      }

      if (e.code === 'Space' && isFocusMode) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'TEXTAREA' && activeTag !== 'INPUT') {
          e.preventDefault();
          setIsTeleprompterActive((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    isFocusMode,
    showUnsavedCloseConfirm,
    showDeleteConfirm,
    isCarouselStudioOpen,
    isCoverStudioOpen,
    isStoryStudioOpen,
    handleSave,
    handleRequestClose,
  ]);

  if (!isOpen) return null;

  // Calcoli metriche dello Script
  const trimmedScript = scriptBody.trim();
  const wordCount = trimmedScript ? trimmedScript.split(/\s+/).length : 0;
  // Velocità di parlato standard: ~130 parole al minuto (~2.1 parole al secondo)
  const readingSeconds = Math.round((wordCount / 130) * 60);
  const readingTimeFormatted = readingSeconds < 60 
    ? `~${readingSeconds}s` 
    : `~${Math.floor(readingSeconds / 60)}m ${readingSeconds % 60}s`;

  // Rilevamento automatico scene/slide
  const sceneMatches = scriptBody.match(/(?:(?:Slide|Scena|Storia|Punto)\s*\d+|\b\d+\.\s+)/gi);
  const sceneCount = sceneMatches ? sceneMatches.length : (trimmedScript ? 1 : 0);

  // Metriche Caption
  const trimmedCaption = caption.trim();
  const captionWords = trimmedCaption ? trimmedCaption.split(/\s+/).length : 0;

  const handleCopyCaption = () => {
    if (!caption) return;
    navigator.clipboard.writeText(caption);
    setCopiedCaption(true);
    showSuccess('Didascalia copiata negli appunti!');
    setTimeout(() => setCopiedCaption(false), 2000);
  };

  // Ponte Hook + Caption + CTA per Instagram (evita duplicazioni)
  const buildFullInstagramPost = (): string => {
    const parts: string[] = [];
    const cleanHook = hook.trim();
    const cleanCaption = caption.trim();
    const cleanCta = callToAction.trim();

    if (cleanHook && !cleanCaption.toLowerCase().includes(cleanHook.toLowerCase())) {
      parts.push(cleanHook);
    }
    if (cleanCaption) {
      parts.push(cleanCaption);
    }
    if (cleanCta && !cleanCaption.toLowerCase().includes(cleanCta.toLowerCase())) {
      parts.push(cleanCta);
    }
    return parts.join('\n\n');
  };

  const handleComposeCaptionFromHookCta = () => {
    const composed = buildFullInstagramPost();
    if (!composed) return;
    setCaption(composed);
    showSuccess('Hook e CTA integrati nella Didascalia!');
  };

  const handleCopyFullInstagramPost = () => {
    const fullText = buildFullInstagramPost();
    if (!fullText) return;
    navigator.clipboard.writeText(fullText);
    setCopiedFullPost(true);
    showSuccess('Post completo (Hook + Caption + CTA) copiato per Instagram!');
    setTimeout(() => setCopiedFullPost(false), 2000);
  };

  const handleSetQuickSchedule = (daysOffset: 0 | 1) => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    target.setHours(18, 0, 0, 0);
    setScheduledFor(formatLocalDateTimeInput(target));
  };

  const handleCopyScript = () => {
    if (!scriptBody) return;
    navigator.clipboard.writeText(scriptBody);
    setCopiedScript(true);
    showSuccess('Script copiato negli appunti!');
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const handleApplyScriptTemplate = () => {
    const template = SCRIPT_TEMPLATES[type];
    if (template) {
      setScriptBody((prev) => (prev ? `${prev}\n\n${template}` : template));
    }
  };

  const handleInsertSnippet = (snippetType: 'scene' | 'slide' | 'cue' | 'cta') => {
    if (snippetType === 'slide') {
      const nextSlideNum = sceneCount + 1;
      const snippet = `\n\nSlide ${nextSlideNum}: [Titolo Concetto]\n- Spiegazione chiara ed essenziale`;
      setScriptBody((prev) => `${prev.trimEnd()}${snippet}`);
    } else if (snippetType === 'scene') {
      const nextSceneNum = sceneCount + 1;
      const snippet = `\n\nScena ${nextSceneNum} ([0-0s]):\n- Azione visiva:\n- Audio parlato: `;
      setScriptBody((prev) => `${prev.trimEnd()}${snippet}`);
    } else if (snippetType === 'cue') {
      const snippet = `\n[🎬 CUE VISIVO: Inquadratura ravvicinata del movimento / Text overlay a schermo]`;
      setScriptBody((prev) => `${prev.trimEnd()}${snippet}`);
    } else if (snippetType === 'cta') {
      const snippet = `\n\nCTA: "Salva questo post e commenta '${type.toUpperCase()}' per ricevere la guida completa in DM!"`;
      setScriptBody((prev) => `${prev.trimEnd()}${snippet}`);
    }
  };

  const handleInsertHashtag = (tag: string) => {
    setCaption((prev) => (prev ? `${prev} ${tag}` : tag));
  };

  const handleInsertEmoji = (emoji: string) => {
    setCaption((prev) => `${prev}${emoji}`);
  };

  const cycleFontSize = () => {
    const sizes: ScriptFontSize[] = ['sm', 'base', 'lg', 'xl'];
    const currentIndex = sizes.indexOf(fontSize);
    const nextSize = sizes[(currentIndex + 1) % sizes.length];
    setFontSize(nextSize);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950 flex flex-col h-screen w-screen overflow-hidden animate-in fade-in duration-150"
      onClick={(e) => e.stopPropagation()}
    >
      {/* ─── 1. TOP HEADER STUDIO (UNICA BARRA AZIONI PULITA) ─── */}
      <header className="h-15 px-5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/30 flex items-center justify-center shadow-sm text-base shrink-0">
            {type === 'story' ? '📱' : type === 'carousel' ? '📑' : type === 'post' ? '🖼️' : <Video className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2 flex-wrap">
              <span className="truncate">
                {isEditSession ? 'Modifica Contenuto' : 'Nuovo Contenuto'}
              </span>
              {(contentToEdit?.origin_inbox_id || initialData?.origin_inbox_id) && (
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                  Da Inbox AI
                </span>
              )}
              {hasUnsavedChanges ? (
                <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  Non salvato
                </span>
              ) : lastSavedAt ? (
                <span className="text-[10px] font-mono font-semibold text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/25 flex items-center gap-1">
                  <Check className="w-2.5 h-2.5" />
                  Salvato alle {lastSavedAt}
                </span>
              ) : null}
            </h2>
          </div>
        </div>

        {/* HEADER ACTIONS */}
        <div className="flex items-center gap-2 shrink-0">
          {type === 'carousel' ? (
            <button
              type="button"
              onClick={() => handleOpenContentStudio('carousel')}
              title="Apri Carousel Studio a Schermo Intero"
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Studio Carosello</span>
            </button>
          ) : type === 'story' ? (
            <button
              type="button"
              onClick={() => handleOpenContentStudio('story')}
              title="Apri Story Studio a Schermo Intero"
              className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-purple-400" />
              <span>Story Studio</span>
            </button>
          ) : type === 'reel' ? (
            <div className="flex items-center gap-1.5">
              {contentToEdit && onOpenReelAudit && (
                <button
                  type="button"
                  onClick={() => onOpenReelAudit(contentToEdit)}
                  title="Analizza questo Reel su Solo Video / Solo Audio / Solo Testo"
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden md:inline">Audit 3-Livelli</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenContentStudio('reel')}
                title="Apri Modalità Focus / Teleprompter a Schermo Intero"
                className="px-3 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-purple-400" />
                <span>Teleprompter</span>
              </button>
            </div>
          ) : null}

          {/* ELIMINA CON CONFERMA INLINE */}
          {isEditSession && (
            showDeleteConfirm ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-950/80 border border-rose-500/50">
                <span className="text-[11px] font-semibold text-rose-200">Eliminare?</span>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="px-2 py-0.5 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isDeleting ? '...' : 'Conferma'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(true);
                  setShowUnsavedCloseConfirm(false);
                }}
                title="Elimina contenuto"
                className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 border border-transparent hover:border-rose-500/30 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}

          {/* SALVA SENZA CHIUDERE */}
          <button
            type="button"
            onClick={() => void handleSave({ closeAfterSave: false })}
            disabled={!title.trim() || isSaving || (!hasUnsavedChanges && isEditSession)}
            title="Salva e continua a modificare (⌘S)"
            className="hidden sm:flex px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-bold items-center gap-1.5 transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-amber-400" />
            <span>{isSaving ? 'Salvo...' : 'Salva'}</span>
          </button>

          {/* SALVA E CHIUDI */}
          <button
            type="button"
            onClick={() => void handleSave({ closeAfterSave: true })}
            disabled={!title.trim() || isSaving}
            className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 disabled:opacity-50 transition cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{isSaving ? 'Salvataggio...' : isEditSession ? 'Salva e Chiudi' : 'Crea Contenuto'}</span>
          </button>

          <button
            type="button"
            onClick={handleRequestClose}
            title="Chiudi editor (Esc)"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 border border-transparent hover:border-slate-700 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* BANNER PROTEZIONE CHIUSURA CON MODIFICHE NON SALVATE */}
      {showUnsavedCloseConfirm && (
        <div className="px-5 py-2.5 bg-amber-950/80 border-b border-amber-500/40 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20">
          <span className="text-xs font-semibold text-amber-200">
            Hai modifiche non salvate. Vuoi salvarle prima di uscire?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUnsavedCloseConfirm(false)}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              Resta qui
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold cursor-pointer"
            >
              Esci senza salvare
            </button>
            <button
              type="button"
              disabled={!title.trim() || isSaving}
              onClick={() => void handleSave({ closeAfterSave: true })}
              className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer"
            >
              Salva e chiudi
            </button>
          </div>
        </div>
      )}

      {/* ─── 2. MAIN WORKSPACE (FLEX-1, ZERO OVERFLOW OUTSIDE) ─── */}
      <main className="flex-1 min-h-0 p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
        
        {/* ─── COLONNA SINISTRA: SETUP, COPY GENERALE & ORGANIZZAZIONE ─── */}
        <div className={`flex flex-col h-full min-h-0 space-y-4 overflow-y-auto custom-scrollbar pr-2 ${
          type === 'carousel' || type === 'story' ? 'lg:col-span-4' : 'lg:col-span-5'
        }`}>
          
          {/* SEZIONE 1: CONTENUTO */}
          <div className="space-y-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 shadow-sm">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
              Contenuto
            </span>

            {/* TITOLO CONTENUTO */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
                <span>Titolo / Idea *</span>
                <span className="text-[10px] text-slate-500 font-mono">{title.length} car.</span>
              </label>
              <input
                ref={titleInputRef}
                id="content-title-input"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="es. Errore Stacco Rumeno: Cerniera vs Accosciata"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-bold tracking-tight shadow-inner"
              />
            </div>

            {/* SELETTORE FORMATO */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">Formato Contenuto</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CONTENT_TYPES.map((t) => {
                  const isActive = type === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => {
                        const newType = t.value;
                        setType(newType);
                        if (newType === 'story') {
                          setActiveTab('story_visual');
                        } else if (newType === 'post') {
                          setActiveTab('caption');
                        } else {
                          setActiveTab('script');
                        }
                      }}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'bg-purple-500/20 border-purple-500 text-white shadow-md shadow-purple-500/10'
                          : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm">{t.icon}</span>
                        {isActive && <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />}
                      </div>
                      <div className="mt-1">
                        <span className="text-[11px] font-bold block">{t.label}</span>
                        <span className="text-[9px] text-slate-500 block truncate">{t.desc}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SEZIONE 2: COPY GENERALE (HOOK & CTA) - SOLO PER REEL E POST */}
          {type !== 'carousel' && type !== 'story' && (
            <div className="space-y-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 shadow-sm animate-fadeIn">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                Hook & Call to Action
              </span>

              {/* HOOK */}
              <div className="space-y-1.5 p-3 rounded-xl bg-amber-500/5 border border-amber-500/25">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                    <span>{type === 'reel' ? 'Hook Apertura (primi 3s)' : 'Hook Didascalia'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowHookTemplates((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-[10px] font-semibold text-amber-300 transition cursor-pointer"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>Template</span>
                    {showHookTemplates ? (
                      <ChevronUp className="w-2.5 h-2.5" />
                    ) : (
                      <ChevronDown className="w-2.5 h-2.5" />
                    )}
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={hook}
                  onChange={(e) => setHook(e.target.value)}
                  placeholder="es. Se senti lo stacco rumeno sui quadricipiti invece che sui glutei, fermati subito..."
                  className="w-full px-3 py-2 bg-slate-950 border border-amber-500/30 rounded-xl text-xs text-amber-100 placeholder-amber-500/30 focus:outline-none focus:border-amber-400 resize-none font-medium leading-relaxed shadow-inner"
                />

                {/* QUICK HOOK TEMPLATES COLLASSABILI */}
                {showHookTemplates && (
                  <div className="pt-1 space-y-1">
                    {QUICK_HOOK_TEMPLATES.map((tmpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setHook(tmpl);
                          setShowHookTemplates(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/35 text-[11px] text-slate-300 hover:text-amber-300 truncate transition cursor-pointer"
                      >
                        • {tmpl}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* CTA */}
              <div className="space-y-1.5 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/25">
                <label className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Call to Action</span>
                </label>

                <input
                  type="text"
                  value={callToAction}
                  onChange={(e) => setCallToAction(e.target.value)}
                  placeholder="es. Salva il Reel e commenta 'STACCO' per ricevere la scheda in DM"
                  className="w-full px-3 py-2 bg-slate-950 border border-emerald-500/30 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>
            </div>
          )}


          {/* SEZIONE 3: ORGANIZZAZIONE */}
          <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 space-y-3 shadow-sm">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
              Organizzazione
            </span>

            {/* FASE PIPELINE (6 STEP ALLINEATI ALLA BOARD) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-400 block">
                Fase Pipeline
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PIPELINE_STATUS_STEPS.map((step) => {
                  const isActive = status === step.value;
                  return (
                    <button
                      key={step.value}
                      type="button"
                      onClick={() => setStatus(step.value)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer truncate ${
                        isActive
                          ? step.activeClass
                          : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {step.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {/* PILASTRO */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">Pilastro Editoriale</label>
                <div className="relative">
                  <select
                    value={pillar}
                    onChange={(e) => setPillar(e.target.value as ContentPillar)}
                    className="w-full pl-2.5 pr-7 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500 font-medium appearance-none cursor-pointer"
                  >
                    {CONTENT_PILLARS.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* DATA PROGRAMMATA + SCORCIATOIE RAPIDE */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-amber-400" />
                    <span>Data / Ora Pubblicazione</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSetQuickSchedule(0)}
                      className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[10px] font-semibold text-slate-300 hover:text-amber-300 transition cursor-pointer"
                    >
                      Oggi 18:00
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetQuickSchedule(1)}
                      className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[10px] font-semibold text-slate-300 hover:text-amber-300 transition cursor-pointer"
                    >
                      Domani 18:00
                    </button>
                    {scheduledFor && (
                      <button
                        type="button"
                        onClick={() => setScheduledFor('')}
                        className="p-0.5 rounded-md text-slate-500 hover:text-rose-400 transition cursor-pointer"
                        title="Rimuovi data programmata"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              {/* NOTE INTERNE */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                  <Layers className="w-3 h-3 text-slate-400" />
                  <span>Note Interne</span>
                </label>
                <input
                  type="text"
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="es. Focus biomeccanica, menzionare braccio di leva"
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ─── COLONNA DESTRA: STUDIO SCRITTURA CON TAB INTELLIGENTI A PIENA ALTEZZA ─── */}
        <div className={`flex flex-col h-full min-h-0 space-y-3 ${
          type === 'carousel' || type === 'story' ? 'lg:col-span-8' : 'lg:col-span-7'
        }`}>
          {type === 'story' ? (
            /* ─── VISTA DEDICATA STORIES: SEQUENZA STORIES + CARD STORY STUDIO ─── */
            <div className="flex-1 min-h-0 flex flex-col space-y-3">
              <React.Suspense
                fallback={
                  <div className="p-8 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-center text-purple-400 text-xs">
                    <div className="w-4 h-4 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mr-2" />
                    <span>Caricamento Stories Instagram...</span>
                  </div>
                }
              >
                <StoryStructuredEditor
                  storySequence={storyData}
                  onChange={(updated) => {
                    setStoryData(updated);
                    setGraphicsDirty(true);
                  }}
                  onOpenFullscreenStudio={(storyIdx = 0) => {
                    handleOpenContentStudio('story', storyIdx);
                  }}
                  contentTitle={title}
                  scriptBody={scriptBody}
                  hook={hook}
                  cta={callToAction}
                  carouselData={carouselData}
                />
              </React.Suspense>
            </div>
          ) : type === 'carousel' ? (
            /* ─── WORKSPACE CAROSELLO INSTAGRAM 4:5 (CONTROL PANEL SEMPLIFICATO + STUDIO) ─── */
            <div className="flex-1 min-h-0 flex flex-col overflow-y-auto custom-scrollbar pr-1">
              <React.Suspense
                fallback={
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-center text-amber-400 text-xs">
                    <div className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mr-2" />
                    <span>Caricamento carosello...</span>
                  </div>
                }
              >
                <CarouselStructuredEditor
                  carousel={
                    carouselData || createEmptyCarousel(effectiveContentId || undefined)
                  }
                  onChange={(updated) => {
                    setCarouselData(updated);
                    setGraphicsDirty(true);
                  }}
                  onOpenFullscreenStudio={(slideIdx = 0, targetField?: string) => {
                    handleOpenContentStudio('carousel', slideIdx, targetField);
                  }}
                  contentTitle={title}
                  onFocusTitle={handleFocusTitle}
                  showDetails={showCarouselDetails}
                  onToggleDetails={() => setShowCarouselDetails((prev) => !prev)}
                  scriptBody={scriptBody}
                  onChangeScriptBody={setScriptBody}
                  caption={caption}
                  onChangeCaption={setCaption}
                />
              </React.Suspense>
            </div>
          ) : (
            /* ─── VISTA REEL / POST CON TAB BAR DINAMICA ─── */
            <>
              {/* PROMEMORIA FOCUS COMUNICATIVO UNICO DEL MESE */}
              {monthlyFocus && (
                <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-center justify-between gap-2 text-xs shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Target className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="font-mono text-[10px] font-bold uppercase text-amber-400 shrink-0">
                      Focus Mese:
                    </span>
                    <span className="font-bold text-white truncate">
                      {monthlyFocus.element_label}
                    </span>
                    {monthlyFocus.action_rule && (
                      <span className="hidden md:inline text-slate-300 truncate">
                        — {monthlyFocus.action_rule}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* TAB BAR SUPERIORE */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 p-1.5 rounded-2xl shrink-0">
                {/* TABS SELECTOR IN BASE AL FORMATO */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* PER REEL: TAB SCRIPT & SCALETTA SCENE */}
                  {type === 'reel' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('script')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                        activeTab === 'script'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-md shadow-purple-500/10'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      <FileText className="w-4 h-4 text-purple-400" />
                      <span>Script & Scaletta Scene</span>
                      {wordCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-950 text-[10px] font-mono text-purple-300 border border-purple-500/20">
                          {wordCount} p.
                        </span>
                      )}
                    </button>
                  )}

                  {/* PER REEL E POST: CAPTION & DIDASCALIA */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('caption')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                      activeTab === 'caption'
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 shadow-md shadow-blue-500/10'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 text-blue-400" />
                    <span>Caption & Didascalia</span>
                    {captionWords > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-950 text-[10px] font-mono text-blue-300 border border-blue-500/20">
                        {captionWords} p.
                      </span>
                    )}
                  </button>

                  {/* PER REEL: VISTA SPLIT */}
                  {type === 'reel' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('split')}
                      title="Visualizza Script e Caption contemporaneamente"
                      className={`p-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        activeTab === 'split'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      <SplitSquareVertical className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* CONTROLLI DI FORMATTAZIONE CONDIVISI PER REEL/POST */}
                <div className="flex items-center gap-1.5">
                  {/* Selettore Dimensione Testo */}
                  <button
                    type="button"
                    onClick={cycleFontSize}
                    title={`Dimensione testo: ${FONT_SIZE_CLASSES[fontSize].label} (${FONT_SIZE_CLASSES[fontSize].px}). Clicca per cambiare.`}
                    className="px-2 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-300 flex items-center gap-1 transition cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5 text-purple-400" />
                    <span>{FONT_SIZE_CLASSES[fontSize].px}</span>
                  </button>

                  {/* Toggle Sans / Mono */}
                  <button
                    type="button"
                    onClick={() => setFontFamily((prev) => (prev === 'sans' ? 'mono' : 'sans'))}
                    title={fontFamily === 'sans' ? 'Passa a font monospaziato' : 'Passa a font proporzionale (ad alta leggibilità)'}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      fontFamily === 'mono'
                        ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                        : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-400'
                    }`}
                  >
                    {fontFamily === 'mono' ? 'Mono' : 'Sans'}
                  </button>

                  {/* Trasferimento Rapido Script <-> Caption se uno dei due è vuoto */}
                  {activeTab === 'script' && !scriptBody && caption && (
                    <button
                      type="button"
                      onClick={() => {
                        setScriptBody(caption);
                        showSuccess('Testo didascalia copiato nello Script!');
                      }}
                      title="Usa il testo della didascalia come script per questo Reel"
                      className="px-2.5 py-1.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-xs font-bold text-blue-300 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-blue-400" />
                      <span>Usa Caption ({captionWords} p.)</span>
                    </button>
                  )}
                  {activeTab === 'caption' && !caption && scriptBody && (
                    <button
                      type="button"
                      onClick={() => {
                        setCaption(scriptBody);
                        showSuccess('Script copiato nella Didascalia!');
                      }}
                      title="Usa il testo dello script come didascalia feed"
                      className="px-2.5 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-xs font-bold text-purple-300 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-purple-400" />
                      <span>Usa Script ({wordCount} p.)</span>
                    </button>
                  )}

                  {/* Copia Rapida in base al tab attivo */}
                  {activeTab === 'caption' ? (
                    caption && (
                      <button
                        type="button"
                        onClick={handleCopyCaption}
                        className="px-3 py-1.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-xs font-bold text-blue-300 flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {copiedCaption ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCaption ? 'Copiata!' : 'Copia'}</span>
                      </button>
                    )
                  ) : (
                    scriptBody && (
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-xs font-bold text-purple-300 flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedScript ? 'Copiato!' : 'Copia'}</span>
                      </button>
                    )
                  )}
                </div>
              </div>

          {/* ─── TAB 1: SCRIPT STUDIO (REEL/POST) ─── */}
          {activeTab === 'script' && (
            <div className="flex-1 min-h-0 flex flex-col space-y-3">
              {/* EDITOR DI TESTO SCALETTA & SCENE PER REEL / POST */}
                <div className="flex-1 min-h-0 flex flex-col bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-inner space-y-3 relative">
                  
                  {/* SUB-HEADER SCRIPT CON METRICHE & SNIPPET */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-300">
                        Scaletta & Cues:
                      </span>
                      {wordCount > 0 && (
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          <span className="bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20 text-amber-300 flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5 text-amber-400" />
                            {readingTimeFormatted} di parlato
                          </span>
                          <span className="bg-purple-500/10 px-2 py-0.5 rounded-md border border-purple-500/20 text-purple-300">
                            🎬 {sceneCount} scene
                          </span>
                        </div>
                      )}
                    </div>

                    {/* HELPER RAPIDI INSERIMENTO SCENE & SCHEMI */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('scene')}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[11px] font-medium flex items-center gap-1 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-purple-400" />
                        Nuova Scena
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('cue')}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[11px] font-medium flex items-center gap-1 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-amber-400" />
                        Cue Visivo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('cta')}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[11px] font-medium flex items-center gap-1 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-emerald-400" />
                        CTA Vocale
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyScriptTemplate}
                        className="text-[11px] font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer transition hover:underline ml-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        Schema {type.toUpperCase()}
                      </button>
                    </div>
                  </div>

                  {/* BANNER RIPRISTINO INTELLIGENTE SE LO SCRIPT È VUOTO MA LA CAPTION HA TESTO (CASO REEL CON TESTO IN CAPTION) */}
                  {!trimmedScript && trimmedCaption && (
                    <div className="p-3 bg-blue-950/60 border border-blue-500/50 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-fadeIn shrink-0 shadow-lg shadow-blue-500/10">
                      <div className="flex items-start sm:items-center gap-2.5 text-blue-200">
                        <MessageSquare className="w-4 h-4 text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
                        <div>
                          <p className="font-bold text-white flex items-center gap-1.5">
                            <span>Testo rilevato nella Didascalia</span>
                            <span className="px-1.5 py-0.2 rounded bg-blue-500/30 text-blue-300 font-mono text-[10px]">
                              {captionWords} parole
                            </span>
                          </p>
                          <p className="text-[11px] text-blue-200/90 mt-0.5">
                            Lo script per questo {type.toUpperCase()} è vuoto. Vuoi ripristinarlo o spostarlo qui nello Script per scaletta e teleprompter?
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setScriptBody(caption);
                            showSuccess('Testo didascalia copiato nello Script!');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copia nello Script</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScriptBody(caption);
                            setCaption('');
                            showSuccess('Testo trasferito nello Script con successo!');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs flex items-center gap-1.5 transition cursor-pointer border border-slate-700"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>Sposta nello Script</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* BANNER BOZZA LOCALE SALVATA AUTOMATICAMENTE SE PRESENTE */}
                  {localDraftDetected && (
                    <div className="p-3 bg-amber-950/60 border border-amber-500/50 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-fadeIn shrink-0 shadow-lg shadow-amber-500/10">
                      <div className="flex items-start sm:items-center gap-2.5 text-amber-200">
                        <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                        <div>
                          <p className="font-bold text-white flex items-center gap-1.5">
                            <span>Bozza locale recente non salvata</span>
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/30 text-amber-300 font-mono text-[10px]">
                              {localDraftDetected.wordCount} parole
                            </span>
                          </p>
                          <p className="text-[11px] text-amber-200/90 mt-0.5">
                            È presente una versione locale salvata in automatico prima della chiusura. Vuoi recuperarla?
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={handleRestoreLocalDraft}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition cursor-pointer shadow-md"
                        >
                          Ripristina Bozza
                        </button>
                        <button
                          type="button"
                          onClick={handleDismissLocalDraft}
                          className="text-slate-400 hover:text-slate-200 text-xs transition cursor-pointer px-1"
                        >
                          Ignora
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TEXTAREA DELLO SCRIPT A TUTTA ALTEZZA */}
                  <div className="relative flex-1 min-h-0 h-full">
                    <textarea
                      value={scriptBody}
                      onChange={(e) => setScriptBody(e.target.value)}
                      placeholder="1. Gancio iniziale: Attira l'attenzione nei primi 3 secondi...&#10;2. Spiegazione tecnica del problema...&#10;3. Correzione biomeccanica pratica...&#10;4. Invito all'azione finale..."
                      className={`w-full h-full min-h-0 px-5 py-4 bg-slate-950/95 border border-slate-700/90 focus:border-purple-500 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none resize-none editor-scrollbar shadow-inner ${
                        fontFamily === 'mono' ? 'font-mono' : 'font-sans'
                      } ${FONT_SIZE_CLASSES[fontSize].editor}`}
                    />
                  </div>
                </div>
            </div>
          )}

          {/* ─── TAB 2: CAPTION STUDIO A TUTTA ALTEZZA ─── */}
          {activeTab === 'caption' && (
            <div className="flex-1 min-h-0 flex flex-col bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-inner space-y-3 relative">
              
              {/* SUB-HEADER CAPTION CON PONTE HOOK/CTA, HASHTAG & EMOJI RAPIDI */}
              <div className="space-y-2 pb-2 border-b border-slate-800/80 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-300">Didascalia Feed Instagram:</span>
                    {captionWords > 0 && (
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
                        {captionWords} parole • {caption.length} car.
                      </span>
                    )}
                  </div>

                  {/* PONTE RAPIDO HOOK + CTA -> CAPTION & COPIA IG */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(hook.trim() || callToAction.trim()) && (
                      <button
                        type="button"
                        onClick={handleComposeCaptionFromHookCta}
                        title="Inserisce automaticamente Hook in apertura e CTA in chiusura nella didascalia"
                        className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[11px] font-bold text-amber-300 flex items-center gap-1 transition cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-amber-400" />
                        <span>Inserisci Hook & CTA</span>
                      </button>
                    )}
                    {(hook.trim() || caption.trim() || callToAction.trim()) && (
                      <button
                        type="button"
                        onClick={handleCopyFullInstagramPost}
                        title="Copia Hook + Didascalia + CTA già formattati per Instagram"
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 flex items-center gap-1 transition cursor-pointer"
                      >
                        {copiedFullPost ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 text-emerald-400" />
                        )}
                        <span>{copiedFullPost ? 'Copiato IG!' : 'Copia completo IG'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* HASHTAG & EMOJI RAPIDI */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                      <Hash className="w-3 h-3 text-blue-400" /> Hashtag:
                    </span>
                    {POPULAR_FITNESS_HASHTAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleInsertHashtag(tag)}
                        className="px-2 py-0.5 rounded-md bg-slate-950 hover:bg-blue-500/20 text-slate-400 hover:text-blue-300 border border-slate-800 text-[10px] font-mono transition cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-0.5">
                    <Smile className="w-3 h-3 text-amber-400 mr-0.5" />
                    {COMMON_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleInsertEmoji(emoji)}
                        className="p-1 hover:bg-slate-800 rounded text-xs transition cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

                  {/* BANNER INTELLIGENTE SE LA CAPTION È VUOTA MA LO SCRIPT HA TESTO */}
                  {!trimmedCaption && trimmedScript && (
                    <div className="p-3 bg-purple-950/60 border border-purple-500/50 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-fadeIn shrink-0 shadow-lg shadow-purple-500/10">
                      <div className="flex items-start sm:items-center gap-2.5 text-purple-200">
                        <FileText className="w-4 h-4 text-purple-400 shrink-0 mt-0.5 sm:mt-0" />
                        <div>
                          <p className="font-bold text-white flex items-center gap-1.5">
                            <span>Hai uno Script pronto</span>
                            <span className="px-1.5 py-0.2 rounded bg-purple-500/30 text-purple-300 font-mono text-[10px]">
                              {wordCount} parole
                            </span>
                          </p>
                          <p className="text-[11px] text-purple-200/90 mt-0.5">
                            Vuoi copiare il testo dello Script qui nella Didascalia per preparare il copy del feed?
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCaption(scriptBody);
                          showSuccess('Script copiato nella Didascalia!');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md shrink-0 self-end sm:self-auto"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copia da Script</span>
                      </button>
                    </div>
                  )}

                  {/* TEXTAREA DELLA CAPTION A TUTTA ALTEZZA */}
                  <div className="relative flex-1 min-h-0 h-full">
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Scrivi qui il testo completo della didascalia da pubblicare su Instagram:&#10;&#10;• Gancio iniziale accattivante&#10;• Spiegazione approfondita del concetto&#10;• Punti chiave pratici&#10;• Invito all'azione (CTA) finale&#10;• Hashtag pertinenti..."
                      className={`w-full h-full min-h-0 px-5 py-4 bg-slate-950/95 border border-slate-700/90 focus:border-blue-500 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none resize-none editor-scrollbar shadow-inner ${
                        fontFamily === 'mono' ? 'font-mono' : 'font-sans'
                      } ${FONT_SIZE_CLASSES[fontSize].editor}`}
                    />
                  </div>
                </div>
              )}

              {/* ─── TAB 3: VISTA DIVISA / SPLIT (SCRIPT IN ALTO + CAPTION IN BASSO) ─── */}
              {activeTab === 'split' && (
                <div className="flex-1 min-h-0 grid grid-rows-2 gap-3">
                  
                  {/* SCRIPT CARD (50%) */}
                  <div className="flex flex-col bg-slate-900/60 border border-slate-800 rounded-2xl p-3 shadow-inner space-y-2 min-h-0">
                    <div className="flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-purple-400" />
                          Script & Scaletta Scene
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">{wordCount} parole</span>
                      </div>
                      {caption && !scriptBody && (
                        <button
                          type="button"
                          onClick={() => {
                            setScriptBody(caption);
                            showSuccess('Testo copiato da Didascalia a Script!');
                          }}
                          className="px-2 py-0.5 rounded-md bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Usa da Didascalia</span>
                        </button>
                      )}
                    </div>
                    <textarea
                      value={scriptBody}
                      onChange={(e) => setScriptBody(e.target.value)}
                      placeholder="Script e scaletta scene..."
                      className={`w-full flex-1 min-h-0 px-3 py-2 bg-slate-950/95 border border-slate-700/90 focus:border-purple-500 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none resize-none editor-scrollbar ${
                        fontFamily === 'mono' ? 'font-mono' : 'font-sans'
                      } ${FONT_SIZE_CLASSES[fontSize].editor}`}
                    />
                  </div>

                  {/* CAPTION CARD (50%) */}
                  <div className="flex flex-col bg-slate-900/60 border border-slate-800 rounded-2xl p-3 shadow-inner space-y-2 min-h-0">
                    <div className="flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                          Caption / Didascalia Instagram
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">{captionWords} parole</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(hook.trim() || callToAction.trim()) && (
                          <button
                            type="button"
                            onClick={handleComposeCaptionFromHookCta}
                            className="px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>+ Hook & CTA</span>
                          </button>
                        )}
                        {scriptBody && !caption && (
                          <button
                            type="button"
                            onClick={() => {
                              setCaption(scriptBody);
                              showSuccess('Testo copiato da Script a Didascalia!');
                            }}
                            className="px-2 py-0.5 rounded-md bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Usa da Script</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Caption e testo post..."
                      className={`w-full flex-1 min-h-0 px-3 py-2 bg-slate-950/95 border border-slate-700/90 focus:border-blue-500 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none resize-none editor-scrollbar ${
                        fontFamily === 'mono' ? 'font-mono' : 'font-sans'
                      } ${FONT_SIZE_CLASSES[fontSize].editor}`}
                    />
                  </div>
                </div>
              )}

          {/* ─── COPERTINA INSTAGRAM SOTTO LA SCALETTA (REEL & POST) ─── */}
          {(type === 'reel' || type === 'post') && (
            <div className="shrink-0 pt-0.5">
              <CoverCardPreview
                type={type}
                coverData={
                  coverData ||
                  generateDefaultCoverFromContent({
                    title,
                    hook,
                    type,
                    pillar,
                  })
                }
                carouselData={carouselData}
                onOpenCoverStudio={() => setIsCoverStudioOpen(true)}
                onOpenCarouselStudioAtSlide={(slideIdx) => {
                  setCarouselStudioInitialSlideIndex(slideIdx);
                  setIsCarouselStudioOpen(true);
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  </main>

      {/* ─── 3. STATUS BAR COMPATTA (NESSUN PULSANTE DUPLICATO) ─── */}
      <footer className="h-8 px-5 bg-slate-900/90 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-500 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <span>⌘S Salva</span>
          <span className="text-slate-700">•</span>
          <span>Esc Chiudi</span>
        </div>
        <div className="flex items-center gap-2">
          {hasUnsavedChanges ? (
            <span className="text-amber-400/90">Modifiche non salvate (bozza locale protetta)</span>
          ) : lastSavedAt ? (
            <span className="text-emerald-400/90">Tutte le modifiche salvate alle {lastSavedAt}</span>
          ) : (
            <span>Pronto</span>
          )}
        </div>
      </footer>

      {/* ─── 4. MODALITÀ FOCUS / TELEPROMPTER A SCHERMO INTERO ─── */}
      {isFocusMode && (
        <div className="absolute inset-0 z-50 bg-slate-950/98 backdrop-blur-xl flex flex-col p-4 sm:p-8 animate-in fade-in zoom-in-95 duration-200">
          
          {/* FOCUS HEADER & CONTROLS */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-500/20 text-purple-400 border border-purple-500/40 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  {title || 'Senza Titolo'}
                  <span className="text-[11px] font-bold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20 uppercase">
                    {type}
                  </span>
                </h3>
                <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                  <span>{wordCount} parole</span>
                  <span>•</span>
                  <span className="text-amber-400 font-bold flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {readingTimeFormatted} di parlato
                  </span>
                  <span>•</span>
                  <span>{type === 'carousel' ? `${sceneCount} slide` : `${sceneCount} scene`}</span>
                </div>
              </div>
            </div>

            {/* TELEPROMPTER & VIEW CONTROLS */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Teleprompter Auto-Scroll Play/Pause */}
              <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setIsTeleprompterActive((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    isTeleprompterActive
                      ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {isTeleprompterActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{isTeleprompterActive ? 'Pausa' : 'Auto-Scroll'}</span>
                </button>

                {/* Velocità Scroll sempre regolabile */}
                <div className="flex items-center gap-1 px-1">
                  {([1, 2, 3] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setScrollSpeed(spd)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                        scrollSpeed === spd
                          ? 'bg-purple-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                {/* Reset scroll */}
                <button
                  type="button"
                  onClick={() => {
                    if (focusScrollContainerRef.current) {
                      focusScrollContainerRef.current.scrollTop = 0;
                    }
                  }}
                  title="Torna all'inizio dello script"
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Selettore Dimensione Testo Focus */}
              <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 gap-1 text-xs">
                <button
                  type="button"
                  onClick={cycleFontSize}
                  className="px-2.5 py-1 rounded-lg text-slate-300 hover:text-white flex items-center gap-1 font-bold cursor-pointer"
                >
                  <Type className="w-3 h-3 text-purple-400" />
                  <span>{FONT_SIZE_CLASSES[fontSize].px}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFontFamily((prev) => (prev === 'sans' ? 'mono' : 'sans'))}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    fontFamily === 'mono' ? 'bg-purple-500/20 text-purple-300' : 'text-slate-400'
                  }`}
                >
                  {fontFamily === 'mono' ? 'Mono' : 'Sans'}
                </button>
              </div>

              {/* Copia Script */}
              {scriptBody && (
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                  <span>{copiedScript ? 'Copiato!' : 'Copia'}</span>
                </button>
              )}

              {/* Chiudi Focus Mode */}
              <button
                type="button"
                onClick={() => {
                  setIsTeleprompterActive(false);
                  setIsFocusMode(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Esci dal Focus</span>
              </button>
            </div>
          </div>

          {/* FOCUS SCRIPT AREA */}
          <div
            ref={focusScrollContainerRef}
            className="flex-1 overflow-y-auto max-w-4xl mx-auto w-full py-8 px-4 sm:px-8 editor-scrollbar min-h-0"
          >
            {/* Focus Unico del Mese nel Teleprompter */}
            {monthlyFocus && (
              <div className="mb-4 px-4 py-2.5 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center gap-2.5 text-xs text-amber-200">
                <Target className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <span className="font-black uppercase tracking-wider text-amber-300 mr-1.5">
                    Focus Unico del Mese:
                  </span>
                  <span className="font-bold text-white">{monthlyFocus.element_label}</span>
                  {monthlyFocus.action_rule && (
                    <span className="text-amber-100/90"> — {monthlyFocus.action_rule}</span>
                  )}
                </div>
              </div>
            )}

            {/* Hook promemoria in alto */}
            {hook && (
              <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200">
                <span className="text-xs font-black text-amber-400 uppercase tracking-wider block mb-1 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" /> Hook dei primi 3 secondi
                </span>
                <p className="text-sm font-semibold italic">"{hook}"</p>
              </div>
            )}

            {/* Banner recupero rapido da didascalia in Focus Mode */}
            {!scriptBody.trim() && caption.trim() && (
              <div className="mb-6 p-4 rounded-2xl bg-blue-500/15 border border-blue-500/40 text-blue-200 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-blue-400 shrink-0" />
                  <span className="text-sm font-medium">
                    Lo script è vuoto, ma sono presenti <strong>{captionWords} parole</strong> nella Didascalia.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setScriptBody(caption);
                    showSuccess('Testo della didascalia importato nel Teleprompter!');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition cursor-pointer shadow-md shrink-0"
                >
                  Usa testo Didascalia
                </button>
              </div>
            )}

            {/* Textarea ad alto contrasto per teleprompter e scrittura focus */}
            <textarea
              value={scriptBody}
              onChange={(e) => setScriptBody(e.target.value)}
              placeholder="Inizia a scrivere o incollare qui lo script..."
              className={`w-full min-h-[60vh] bg-transparent border-none focus:outline-none text-slate-100 placeholder-slate-600 resize-none font-normal ${
                fontFamily === 'mono' ? 'font-mono' : 'font-sans'
              } ${FOCUS_FONT_SIZE_CLASSES[fontSize]}`}
            />
          </div>

          {/* FOCUS FOOTER RAPIDO */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500 max-w-4xl mx-auto w-full shrink-0">
            <span className="font-mono">Tip: Premi Spazio (fuori dal testo) per Play/Pausa • Esc per uscire</span>
            <button
              type="button"
              onClick={() => {
                setIsTeleprompterActive(false);
                setIsFocusMode(false);
              }}
              className="text-amber-400 font-bold hover:underline cursor-pointer"
            >
              Torna all'Editor Standard →
            </button>
          </div>
        </div>
      )}

      {/* ─── 5. STUDIO CAROSELLI INSTAGRAM MODALE FULLSCREEN (LAZY LOADED) ─── */}
      {isCarouselStudioOpen && (
        <SectionErrorBoundary sectionName="Carousel Studio">
          <React.Suspense
            fallback={
              <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
                <div className="flex flex-col items-center gap-3 text-amber-400">
                  <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-bold font-mono">Caricamento Studio Caroselli...</span>
                </div>
              </div>
            }
          >
            <CarouselStudioModal
              isOpen={isCarouselStudioOpen}
              onClose={() => setIsCarouselStudioOpen(false)}
              content={{
                id: contentToEdit?.id,
                title,
                type,
                pillar,
                status,
                hook,
                script_body: scriptBody,
                caption,
                call_to_action: callToAction,
                internal_notes: internalNotes,
                carousel_data: carouselData,
              }}
              initialSlideIndex={carouselStudioInitialSlideIndex}
              initialTargetField={carouselStudioTargetField}
              onSaveCarousel={(updatedCarousel) => {
                setCarouselData(updatedCarousel);
                setGraphicsDirty(true);
              }}
            />
          </React.Suspense>
        </SectionErrorBoundary>
      )}

      {/* ─── 6. STUDIO COPERTINE INSTAGRAM MODALE FULLSCREEN (LAZY LOADED) ─── */}
      {isCoverStudioOpen && (
        <SectionErrorBoundary sectionName="Cover Studio">
          <React.Suspense
            fallback={
              <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
                <div className="flex flex-col items-center gap-3 text-amber-400">
                  <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-bold font-mono">Caricamento Cover Studio...</span>
                </div>
              </div>
            }
          >
            <CoverStudioModal
              isOpen={isCoverStudioOpen}
              onClose={() => setIsCoverStudioOpen(false)}
              content={{
                id: contentToEdit?.id,
                title,
                type,
                pillar,
                status,
                hook,
                cover_data: coverData,
              }}
              onSaveCover={(updatedCover) => {
                setCoverData(updatedCover);
                if (effectiveContentId) {
                  void updateContent(effectiveContentId, { cover_data: updatedCover });
                } else {
                  setGraphicsDirty(true);
                }
              }}
            />
          </React.Suspense>
        </SectionErrorBoundary>
      )}

      {/* ─── 7. STUDIO STORIES INSTAGRAM MODALE FULLSCREEN (LAZY LOADED) ─── */}
      {isStoryStudioOpen && (
        <SectionErrorBoundary sectionName="Story Studio">
          <React.Suspense
            fallback={
              <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
                <div className="flex flex-col items-center gap-3 text-purple-400">
                  <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-bold font-mono">Caricamento Story Studio...</span>
                </div>
              </div>
            }
          >
            <StoryStudioModal
              isOpen={isStoryStudioOpen}
              onClose={() => setIsStoryStudioOpen(false)}
              storySequence={storyData || createDefaultStorySequence(title)}
              onSaveSequence={(updatedSeq) => {
                setStoryData(updatedSeq);
                setGraphicsDirty(true);
              }}
              initialStoryIndex={storyStudioInitialIndex}
              contentTitle={title}
              scriptBody={scriptBody}
              hook={hook}
              cta={callToAction}
            />
          </React.Suspense>
        </SectionErrorBoundary>
      )}
    </div>
  );
};
