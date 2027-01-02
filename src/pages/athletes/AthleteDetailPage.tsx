import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  User,
  Phone,
  Mail,
  Target,
  Calendar,
  StickyNote,
  Pin,
  PinOff,
  Trash2,
  Send,
  BookOpen,
  CreditCard,
  FileText,
  Activity,
  Pencil,
  Eye,
  MessageCircle,
  Link as LinkIcon,
  MoreVertical,
  Flame,
} from 'lucide-react';
import { AthleteModal, ModalSection } from '../../components/athletes/AthleteModal';
import { AIProgressionAssistantModal } from '../../components/progressions/AIProgressionAssistantModal';
import { AthleteFormData } from '../../types';
import { AthleteNote, NoteCategory, NoteVisibility } from '../../types';
import { useAthletes } from '../../context/AthletesContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSubscriptions } from '../../context/SubscriptionsContext';
import { useDocuments } from '../../context/DocumentsContext';
import { useMetrics } from '../../context/MetricsContext';
import { useWorkouts } from '../../context/WorkoutsContext';
import { useApp } from '../../context/AppContext';
import { useNutrition } from '../../context/NutritionContext';
import { useCoachPreview } from '../../context/CoachPreviewContext';
import { AthleteStatusBadge, PaymentStatusBadge } from '../../components/athletes/AthleteBadges';
import { SubscriptionsTab } from '../../components/athletes/SubscriptionsTab';
import { PaymentsTab } from '../../components/athletes/PaymentsTab';
import { DocumentsTab } from '../../components/athletes/DocumentsTab';
import { ActivityTab } from '../../components/athletes/ActivityTab';
import { CommunicationsTab } from '../../components/athletes/CommunicationsTab';
import { TimelineTab } from '../../components/athletes/TimelineTab';
import { MetricsTab } from '../../components/athletes/MetricsTab';
import { NutritionMonitoringView } from '../../components/nutrition/NutritionMonitoringView';
import { NutritionRevisionsView } from '../../components/nutrition/NutritionRevisionsView';
import { CoachAnamnesisDossier } from '../../components/questionnaires/CoachAnamnesisDossier';
import { AdherenceRankBadge } from '../../components/common/AdherenceRankBadge';
import {
  fetchAthleteAdherenceData,
  updateAssignedWorkoutTargetFrequency,
  AdherenceScoreResult,
} from '../../services/adherenceService';
import { Scale, TrendingUp } from 'lucide-react';

// ─── Tipi Tab ─────────────────────────────────────────────────────────────────

type DetailTab =
  | 'panoramica'
  | 'anamnesi'
  | 'metriche'
  | 'nutrizione'
  | 'note'
  | 'abbonamenti'
  | 'pagamenti'
  | 'documenti'
  | 'attivita'
  | 'comunicazioni'
  | 'timeline';


// ─── Etichette ────────────────────────────────────────────────────────────────

const noteCategoryLabel: Record<NoteCategory, string> = {
  general: 'Generale',
  training: 'Allenamento',
  medical: 'Fisico / Benessere',
  payment: 'Pagamento',
  goal: 'Obiettivo',
  behaviour: 'Comportamento',
  other: 'Altro',
};

const noteVisibilityLabel: Record<NoteVisibility, string> = {
  private: 'Solo io',
  coach: 'Coach del team',
  all: 'Tutti',
};

const noteCategoryColor: Record<NoteCategory, string> = {
  general: 'text-slate-300 bg-slate-700/40 border-slate-600/40',
  training: 'text-sky-300 bg-sky-900/30 border-sky-600/30',
  medical: 'text-emerald-300 bg-emerald-900/20 border-emerald-600/30',
  payment: 'text-amber-300 bg-amber-900/20 border-amber-600/30',
  goal: 'text-[var(--color-primary)] bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30',
  behaviour: 'text-purple-300 bg-purple-900/20 border-purple-600/30',
  other: 'text-slate-400 bg-slate-800/40 border-slate-700/30',
};

// ─── Utility Data Sicure ───────────────────────────────────────────────────────

const formatDate = (dateStr?: string): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('it-IT');
};

const formatDateTime = (dateStr?: string): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('it-IT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// ─── Scheda Note ──────────────────────────────────────────────────────────────

const NotesTab: React.FC<{
  athleteId: string;
  notes: AthleteNote[];
}> = ({ athleteId, notes }) => {
  const { addNote, deleteNote, togglePinNote } = useAthletes();
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<NoteCategory>('general');
  const [visibility, setVisibility] = useState<NoteVisibility>('coach');

  const sorted = useMemo(() =>
    [...notes]
      .filter((n) => {
        if (!n) return false;
        const text = n.content || '';
        // Nasconde i backup tecnici di sistema (questionario onboarding / contratto firmato)
        // mantenendoli intatti nel database Supabase per il corretto funzionamento dei moduli.
        return !text.startsWith('[AC_ONBOARDING_DATA]:') && !text.startsWith('[AC_SIGNED_CONTRACT]:');
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }),
    [notes]);

  const handleAdd = async () => {
    if (!content.trim()) { showError('Nota vuota', 'Scrivi il contenuto prima di salvare.'); return; }
    if (!user?.id) { showError('Errore', 'Sessione non valida.'); return; }
    const ok = await addNote(
      athleteId,
      content,
      user.id,
      user.name ?? 'Coach',
      category,
      visibility
    );
    if (ok) { setContent(''); showSuccess('Nota aggiunta', 'La nota è stata salvata.'); }
  };

  const handleDelete = (noteId: string) => {
    deleteNote(athleteId, noteId);
    showSuccess('Nota eliminata', '');
  };

  const selectCls = 'px-2 py-1.5 rounded-lg bg-slate-900 border border-[var(--color-panel-border)] text-white text-xs focus:outline-none focus:border-[var(--color-primary)] transition-colors';

  return (
    <div className="space-y-4">
      {/* Form Nuova Nota */}
      <div className="bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-2xl p-5 space-y-3 shadow-xl">
        <p className="text-xs font-black text-[var(--color-primary)] uppercase tracking-wider flex items-center gap-1.5">
          <StickyNote className="w-4 h-4" /> Nuova Nota Atleta
        </p>
        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          rows={3}
          placeholder="Scrivi una nota interna o di allenamento per l'atleta..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm resize-none focus:outline-none focus:border-[var(--color-primary)] transition-colors"
        />
        <div className="flex items-center gap-2 flex-wrap justify-between pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <select value={category} onChange={e => setCategory(e.target.value as NoteCategory)} className={selectCls}>
              {(Object.keys(noteCategoryLabel) as NoteCategory[]).map(c => (
                <option key={c} value={c}>{noteCategoryLabel[c]}</option>
              ))}
            </select>
            <select value={visibility} onChange={e => setVisibility(e.target.value as NoteVisibility)} className={selectCls}>
              {(Object.keys(noteVisibilityLabel) as NoteVisibility[]).map(v => (
                <option key={v} value={v}>Visibile: {noteVisibilityLabel[v]}</option>
              ))}
            </select>
          </div>
          <button onClick={handleAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--color-primary)] text-black text-xs font-black hover:bg-[var(--color-primary-hover)] transition-all shadow-md">
            <Send className="w-3.5 h-3.5" />Salva Nota
          </button>
        </div>
      </div>

      {/* Lista Note */}
      {sorted.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-8">Nessuna nota presente. Aggiungine una usando il form qui sopra.</p>
      ) : (
        <div className="space-y-2.5">
          {sorted.map(note => (
            <div key={note.id} className={`bg-[var(--color-panel)] border rounded-2xl p-4 space-y-2 transition-colors ${note.isPinned ? 'border-[var(--color-primary)]/50 bg-[var(--color-primary)]/5 shadow-md' : 'border-[var(--color-panel-border)]'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${noteCategoryColor[note.category]}`}>
                    {noteCategoryLabel[note.category]}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Visibile a: {noteVisibilityLabel[note.visibility]}
                  </span>
                  {note.isPinned && <span className="text-[11px] font-bold text-[var(--color-primary)]">📌 Fissata</span>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => togglePinNote(athleteId, note.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[var(--color-primary)] hover:bg-slate-800 transition-colors"
                    title={note.isPinned ? 'Rimuovi pin' : 'Fissa'}>
                    {note.isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                  </button>
                  <button onClick={() => handleDelete(note.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
                    title="Elimina nota">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap break-words">{note.content}</p>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <User className="w-3 h-3" />{note.authorName || 'Coach'}
                <span>·</span>
                <Calendar className="w-3 h-3" />{formatDateTime(note.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── Pagina Principale ────────────────────────────────────────────────────────

interface AthleteDetailPageProps {
  athleteId: string;
  onBack: () => void;
}

export const AthleteDetailPage: React.FC<AthleteDetailPageProps> = ({ athleteId, onBack }) => {
  const { getAthleteById, updateAthlete, deleteAthlete, notes = {}, timeline = {} } = useAthletes();
  const { subscriptions = [] } = useSubscriptions();
  const { documents = [] } = useDocuments();
  const { metrics = [], fetchMetricsForAthlete } = useMetrics();
  const { allAssignedWorkouts = [], coachTemplates = [] } = useWorkouts();
  const { setActiveTab: setAppActiveTab } = useApp();
  const { showSuccess, showError } = useToast();
  const { canUseCoachPreview, enterPreview } = useCoachPreview();

  const [activeTab, setActiveTab] = useState<DetailTab>('panoramica');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editModalSection, setEditModalSection] = useState<ModalSection>('anagrafica');
  const [isAiProgressionOpen, setIsAiProgressionOpen] = useState(false);
  const [isOverflowMenuOpen, setIsOverflowMenuOpen] = useState(false);
  const overflowMenuRef = useRef<HTMLDivElement>(null);

  // Chiudi overflow menu cliccando fuori
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (overflowMenuRef.current && !overflowMenuRef.current.contains(e.target as Node)) {
        setIsOverflowMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const { getAthleteActivePlan } = useNutrition();
  const athlete = getAthleteById(athleteId);
  const athleteNotes = notes?.[athleteId] ?? [];
  const athleteTimeline = timeline?.[athleteId] ?? [];
  const athleteDocs = documents.filter(d => d.athleteId === athleteId);
  const activeNutritionPlan = getAthleteActivePlan(athleteId);

  const athleteAssignedWorkouts = useMemo(() => {
    return allAssignedWorkouts.filter(a => 
      a.athlete_id === athleteId && 
      a.is_active && 
      (a.workout != null || coachTemplates.some(t => t.id === a.workout_id))
    );
  }, [allAssignedWorkouts, athleteId, coachTemplates]);

  const [adherenceData, setAdherenceData] = useState<AdherenceScoreResult | null>(null);
  const [savingTargetFreq, setSavingTargetFreq] = useState(false);
  const [localTargetOverride, setLocalTargetOverride] = useState<Record<string, number | null>>({});

  const handleUpdateTargetFrequency = async (assignmentId: string, rawVal: string) => {
    const parsed = rawVal === 'auto' ? null : Number(rawVal);
    setSavingTargetFreq(true);
    try {
      const res = await updateAssignedWorkoutTargetFrequency(assignmentId, parsed, athleteId);
      if (!res.ok) {
        showError('Target non salvato', res.error || 'Errore durante l\'aggiornamento.');
        return;
      }
      setLocalTargetOverride((prev) => ({ ...prev, [assignmentId]: parsed }));
      const updated = await fetchAthleteAdherenceData(athleteId, true);
      setAdherenceData(updated);
      showSuccess(
        'Target aggiornato',
        parsed
          ? `Aderenza ricalcolata su ${parsed} sedute/settimana.`
          : 'Aderenza riportata al calcolo automatico.'
      );
    } finally {
      setSavingTargetFreq(false);
    }
  };

  // Caricamento Indice Aderenza
  useEffect(() => {
    if (!athleteId) return;
    let isMounted = true;

    const loadAdherence = () => {
      fetchAthleteAdherenceData(athleteId)
        .then((data) => {
          if (isMounted) setAdherenceData(data);
        })
        .catch((e) => console.warn('[AthleteDetailPage] Errore caricamento aderenza:', e));
    };

    loadAdherence();
    window.addEventListener('focus', loadAdherence);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', loadAdherence);
    };
  }, [athleteId]);

  // Caricamento metriche fisiche
  React.useEffect(() => {
    if (athleteId) {
      fetchMetricsForAthlete(athleteId);
    }
  }, [athleteId, fetchMetricsForAthlete]);

  const athleteMetricsList = useMemo(() => {
    return (metrics || [])
      .filter(m => String(m.athlete_id) === String(athleteId))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [metrics, athleteId]);

  const latestMetric = athleteMetricsList[0];

  // Abbonamento Attivo dell'atleta
  const activeSub = useMemo(() => {
    const list = subscriptions.filter(s => s.athleteId === athleteId && s.status === 'active');
    return list.length > 0 ? list[0] : null;
  }, [subscriptions, athleteId]);

  // Certificato Medico Status
  const medicalStatus = useMemo(() => {
    if (!athlete?.medicalCertificateExpiryDate) return { status: 'missing', label: 'Certificato Mancante', color: 'text-slate-400' };
    const todayStr = new Date().toISOString().slice(0, 10);
    const thirtyDaysStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    if (athlete.medicalCertificateExpiryDate < todayStr) {
      return { status: 'expired', label: 'Certificato Scaduto', color: 'text-red-400' };
    } else if (athlete.medicalCertificateExpiryDate <= thirtyDaysStr) {
      return { status: 'expiring', label: 'Certificato in Scadenza', color: 'text-amber-400' };
    }
    return { status: 'valid', label: 'Certificato Valido', color: 'text-emerald-400' };
  }, [athlete]);

  if (!athlete) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <p className="text-red-400 font-bold text-lg">Atleta non trovato</p>
        <p className="text-slate-400 text-sm mt-1">L'atleta potrebbe essere stato eliminato.</p>
        <button onClick={onBack} className="mt-4 px-4 py-2 rounded-xl bg-slate-800 text-white text-sm font-bold hover:bg-slate-700 transition-colors">
          ← Torna alla lista
        </button>
      </div>
    );
  }

  const safeTags = Array.isArray(athlete.tags) ? athlete.tags : [];
  const safeFullName = athlete.fullName || [athlete.firstName, athlete.lastName].filter(Boolean).join(' ') || 'Atleta';
  const initials = safeFullName
    .split(' ')
    .map(n => n[0])
    .filter(Boolean)
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'AT';

  // Badge Conteggio Tabs
  const tabList: { id: DetailTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'panoramica', label: 'Panoramica', icon: <User className="w-4 h-4" /> },
    { id: 'anamnesi', label: 'Anamnesi & Obiettivi', icon: <FileText className="w-4 h-4 text-[var(--color-primary)]" /> },
    { id: 'metriche', label: 'Progressi & Fabbisogno', icon: <Scale className="w-4 h-4" /> },
    { id: 'nutrizione', label: 'Nutrizione & Macro', icon: <Flame className="w-4 h-4" /> },
    { id: 'note', label: 'Note', icon: <StickyNote className="w-4 h-4" />, count: athleteNotes.length },
    { id: 'abbonamenti', label: 'Abbonamenti', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'pagamenti', label: 'Pagamenti', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'documenti', label: 'Documenti', icon: <FileText className="w-4 h-4" />, count: athleteDocs.length },
    { id: 'attivita', label: 'Cronologia Allenamenti', icon: <Activity className="w-4 h-4" /> },
  ];

  const renderTab = (): React.ReactNode => {
    switch (activeTab) {
      case 'anamnesi':
        return (
          <div className="space-y-5">
            {/* ── OBIETTIVI ATLETA ── */}
            <div className="rounded-2xl border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/5 shadow-[0_0_30px_rgba(234,179,8,0.06)] overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 bg-[var(--color-primary)]/8 border-b border-[var(--color-primary)]/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 flex items-center justify-center">
                    <Target className="w-4 h-4 text-[var(--color-primary)]" />
                  </div>
                  <span className="text-sm font-black text-white tracking-tight">Obiettivi dell&apos;Atleta</span>
                </div>
                <button
                  onClick={() => { setEditModalSection('obiettivi'); setIsEditModalOpen(true); }}
                  className="flex items-center gap-1 text-[11px] font-bold text-[var(--color-primary)] hover:text-white px-2.5 py-1 rounded-lg hover:bg-[var(--color-primary)]/15 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Modifica</span>
                </button>
              </div>
              <div className="px-5 py-5 space-y-4">
                {/* Tag discipline */}
                {safeTags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {safeTags.map(tag => (
                      <span key={tag} className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 text-[var(--color-primary)]">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {/* Testo obiettivi */}
                {athlete.goals ? (
                  <p className="text-base text-slate-100 leading-relaxed whitespace-pre-wrap">{athlete.goals}</p>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-sm text-slate-500 mb-2">Nessun obiettivo definito per questo atleta.</p>
                    <button
                      onClick={() => { setEditModalSection('obiettivi'); setIsEditModalOpen(true); }}
                      className="px-3 py-1.5 bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 text-[var(--color-primary)] text-xs font-bold rounded-xl hover:bg-[var(--color-primary)]/25 transition-colors cursor-pointer"
                    >
                      + Definisci obiettivi
                    </button>
                  </div>
                )}
                {/* Note interne coach - strettamente riservate */}
                {athlete.notes && (
                  <div className="pt-3 border-t border-[var(--color-primary)]/15 bg-slate-950/40 p-3.5 rounded-xl border border-slate-800 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-black text-amber-400 uppercase tracking-wider">
                      <span>🔒 Note Interne Riservate (Solo Coach)</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        MAI VISIBILI ALL'ATLETA
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{athlete.notes}</p>
                  </div>
                )}
              </div>
            </div>

            <CoachAnamnesisDossier
              athleteId={athlete.id}
              athleteName={safeFullName}
              onNavigateToWorkouts={() => setAppActiveTab('schede')}
              onNavigateToNutrition={() => setAppActiveTab('fabbisogno')}
            />
          </div>
        );
      case 'metriche':
        return (
          <MetricsTab
            athleteId={athlete.id}
            athleteName={safeFullName}
            athleteBirthDate={athlete.dateOfBirth}
            athleteGender={athlete.gender}
            athleteHeightCm={latestMetric?.height_cm || undefined}
            onNavigateToFullNutrition={() => setActiveTab('nutrizione')}
          />
        );
      case 'panoramica': {
        const genderLabel = athlete.gender
          ? { male: 'Uomo', female: 'Donna', other: 'Altro', prefer_not_to_say: 'Preferisce non indicare' }[athlete.gender]
          : undefined;
        const birthAge = (() => {
          if (!athlete.dateOfBirth) return null;
          const d = new Date(athlete.dateOfBirth);
          if (isNaN(d.getTime())) return null;
          const today = new Date();
          let age = today.getFullYear() - d.getFullYear();
          const m = today.getMonth() - d.getMonth();
          if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
          return age >= 0 ? age : null;
        })();
        const cityProv = athlete.city
          ? `${athlete.city}${athlete.province ? ` (${athlete.province})` : ''}`
          : athlete.province || undefined;

        return (
          <div className="rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800/80">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[var(--color-primary)]" />
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-200">
                  Dati Anagrafici
                </h3>
              </div>
              <button
                type="button"
                onClick={() => { setEditModalSection('anagrafica'); setIsEditModalOpen(true); }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-400 hover:text-[var(--color-primary)] hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Modifica</span>
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Nome completo</span>
                <span className="text-sm font-semibold text-white block">{safeFullName}</span>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Data di nascita</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-200">{formatDate(athlete.dateOfBirth)}</span>
                  {birthAge !== null && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-[var(--color-primary)] border border-slate-700">
                      {birthAge} anni
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Genere</span>
                <span className="text-sm text-slate-200 block">
                  {genderLabel ?? <span className="text-slate-600 italic">Non specificato</span>}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Codice Fiscale</span>
                <span className="text-sm font-mono font-semibold tracking-wider text-slate-200 block">
                  {athlete.fiscalCode || <span className="font-sans font-normal text-slate-600 italic">Non fornito</span>}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Indirizzo</span>
                <span className="text-sm text-slate-200 block">
                  {athlete.address || <span className="text-slate-600 italic">Non specificato</span>}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Città / Prov.</span>
                <span className="text-sm text-slate-200 block">
                  {cityProv || <span className="text-slate-600 italic">Non specificata</span>}
                </span>
              </div>
            </div>
          </div>
        );
      }


      case 'note':
        return <NotesTab athleteId={athleteId} notes={athleteNotes} />;

      case 'timeline':
        return <TimelineTab athleteId={athlete.id} athleteName={athlete.fullName} events={athleteTimeline} />;

      case 'abbonamenti':
        return <SubscriptionsTab athleteId={athlete.id} athleteName={athlete.fullName} />;

      case 'pagamenti':
        return <PaymentsTab athleteId={athlete.id} athleteName={athlete.fullName} />;

      case 'documenti':
        return <DocumentsTab athleteId={athlete.id} athleteName={athlete.fullName} />;

      case 'attivita':
        return <ActivityTab athleteId={athlete.id} athleteName={athlete.fullName} />;

      case 'nutrizione':
        return (
          <div className="space-y-6">
            <NutritionMonitoringView
              athleteId={athlete.id}
              athleteName={athlete.fullName}
              athletePhone={athlete.phone}
              activePlan={activeNutritionPlan}
              onNavigateToMacros={() => setAppActiveTab('fabbisogno')}
            />
            {activeNutritionPlan && (
              <NutritionRevisionsView plan={activeNutritionPlan} />
            )}
          </div>
        );

      case 'comunicazioni':
        return (
          <CommunicationsTab
            athleteId={athlete.id}
            athleteName={athlete.fullName}
            athletePhone={athlete.phone}
            athleteEmail={athlete.email}
          />
        );
    }
  };

  const handleCopyInviteLink = () => {
    if (!athlete.email) {
      showError('Email mancante', 'Imposta l\'email dell\'atleta prima di generare l\'invito.');
      return;
    }
    const inviteUrl = `${window.location.origin}/?invite=${encodeURIComponent(athlete.email)}`;
    navigator.clipboard.writeText(inviteUrl);
    showSuccess('Link copiato!', 'Ora puoi inviare questo link all\'atleta (es. su WhatsApp) per fargli creare la password.');
  };

  const handleDeleteAthlete = async () => {
    if (confirm(`Sei sicuro di voler eliminare definitivamente il profilo di ${safeFullName}? L'operazione rimuoverà la scheda e tutti i dati associati dal database.`)) {
      const ok = await deleteAthlete(athleteId);
      if (ok) {
        showSuccess('Atleta eliminato', `Il profilo di ${safeFullName} è stato rimosso.`);
        onBack();
      } else {
        showError('Errore', 'Impossibile eliminare l\'atleta dal database.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* HERO HEADER CARD */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-slate-900 via-[var(--color-panel)] to-[var(--color-panel)] border border-[var(--color-panel-border)] p-6 shadow-2xl space-y-6">
        {/* Glow accento dorato di sfondo */}
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-[var(--color-primary)]/10 rounded-full blur-3xl pointer-events-none" />

        {/* Intestazione + Actions Bar — SEMPLIFICATA */}
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-300 bg-slate-900/80 border border-slate-800 hover:bg-slate-800 hover:text-white transition-all shrink-0 shadow-lg"
            >
              <ArrowLeft className="w-4 h-4 text-[var(--color-primary)]" />
              <span className="hidden sm:inline">Atleti</span>
            </button>

            {/* Avatar con anello di stato */}
            <div className="flex items-center gap-4">
              <div className={`relative w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border-2 flex items-center justify-center font-black text-lg text-white shadow-xl shrink-0 ${
                athlete.status === 'active' ? 'border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.25)]'
                : athlete.status === 'suspended' ? 'border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                : 'border-red-500'
              }`}>
                {initials}
                <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-slate-900 ${
                  athlete.status === 'active' ? 'bg-emerald-500' : athlete.status === 'suspended' ? 'bg-amber-500' : 'bg-red-500'
                }`} />
              </div>

              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-2xl font-black text-white tracking-tight">{safeFullName}</h2>
                  <AthleteStatusBadge status={athlete.status} />
                  {adherenceData && (
                    <AdherenceRankBadge
                      adherence={adherenceData.score}
                      variant="full"
                      size="sm"
                    />
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap font-medium">
                  {athlete.phone && (
                    <a href={`tel:${athlete.phone}`} className="hover:text-white transition-colors flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" /> {athlete.phone}
                    </a>
                  )}
                  {athlete.email && (
                    <a href={`mailto:${athlete.email}`} className="hover:text-white transition-colors flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-sky-400" /> {athlete.email}
                    </a>
                  )}
                  {athlete.createdAt && (
                    <span className="text-slate-500">Iscritto {formatDate(athlete.createdAt)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CTA — Vedi come Atleta + Modifica + overflow menu */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {canUseCoachPreview && (
              <button
                type="button"
                onClick={() => enterPreview(athlete.id)}
                className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-black transition-all shadow-lg cursor-pointer"
                title="Apri il Portale Atleta in modalità anteprima sola lettura per questo cliente"
              >
                <Eye className="w-4 h-4 text-amber-400" />
                <span>Vedi come Atleta</span>
              </button>
            )}

            {/* CTA Primaria: Modifica */}
            <button
              onClick={() => { setEditModalSection('anagrafica'); setIsEditModalOpen(true); }}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-bold transition-all shadow-lg"
            >
              <Pencil className="w-4 h-4 text-[var(--color-primary)]" />
              <span>Modifica</span>
            </button>

            {/* Overflow Menu */}
            <div className="relative" ref={overflowMenuRef}>
              <button
                onClick={() => setIsOverflowMenuOpen(v => !v)}
                className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold transition-all border shadow-lg ${
                  isOverflowMenuOpen
                    ? 'bg-slate-700 text-white border-slate-600'
                    : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border-slate-700'
                }`}
                aria-label="Altre azioni"
                title="Altre azioni"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isOverflowMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-52 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-20 py-1 overflow-hidden">
                  {/* WhatsApp */}
                  {athlete.phone && (
                    <button
                      onClick={() => {
                        setIsOverflowMenuOpen(false);
                        const msg = `Ciao ${athlete.firstName || safeFullName}, ti contatto dal centro.`;
                        window.open(`https://wa.me/${athlete.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-emerald-400 hover:bg-slate-800 transition-colors text-left"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Apri su WhatsApp
                    </button>
                  )}
                  {/* Genera Invito */}
                  <button
                    onClick={() => { setIsOverflowMenuOpen(false); handleCopyInviteLink(); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors text-left"
                  >
                    <LinkIcon className="w-4 h-4 text-[var(--color-primary)]" />
                    Copia link invito
                  </button>
                  {/* Separatore */}
                  <div className="border-t border-slate-800 my-1" />
                  {/* Elimina */}
                  <button
                    onClick={() => { setIsOverflowMenuOpen(false); handleDeleteAthlete(); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors text-left"
                  >
                    <Trash2 className="w-4 h-4" />
                    Elimina profilo
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* QUICK STATS STRIP (SINTESI ESSENZIALE 4 CARD) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-800/80">
          {/* Abbonamento Attivo */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-slate-900/70 border border-slate-800/70 space-y-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Abbonamento</span>
            {activeSub ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-amber-400 truncate">{activeSub.packageName || 'Attivo'}</span>
                <span className="text-[10px] text-slate-400 shrink-0">{formatDate(activeSub.endDate)}</span>
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-400 block">Nessuno attivo</span>
            )}
          </div>

          {/* Pagamenti */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-slate-900/70 border border-slate-800/70 space-y-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Pagamenti</span>
            <div className="flex items-center justify-between gap-2">
              <PaymentStatusBadge status={athlete.paymentStatus} />
            </div>
          </div>

          {/* Certificato Medico */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-slate-900/70 border border-slate-800/70 space-y-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Certificato Medico</span>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-bold ${medicalStatus.color}`}>{medicalStatus.label}</span>
              {athlete.medicalCertificateExpiryDate && (
                <span className="text-[10px] text-slate-400 shrink-0">{formatDate(athlete.medicalCertificateExpiryDate)}</span>
              )}
            </div>
          </div>

          {/* Scheda di Allenamento Attiva */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-slate-900/70 border border-slate-800/70 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Scheda Attiva</span>
              {athleteAssignedWorkouts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAppActiveTab('progressioni')}
                  className="text-[10px] font-bold text-cyan-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <TrendingUp className="w-3 h-3" /> Progressioni
                </button>
              )}
            </div>
            {athleteAssignedWorkouts.length > 0 ? (() => {
              const first = athleteAssignedWorkouts[0];
              const tmpl = first.workout || coachTemplates.find(t => t.id === first.workout_id);
              return (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setAppActiveTab('schede')}
                      className="text-xs font-bold text-white hover:text-cyan-400 transition-colors truncate text-left cursor-pointer"
                      title={tmpl?.title || 'Scheda di Allenamento'}
                    >
                      {tmpl?.title || 'Scheda di Allenamento'}
                    </button>
                    {athleteAssignedWorkouts.length > 1 && (
                      <span className="text-[10px] text-slate-500 font-bold shrink-0">+{athleteAssignedWorkouts.length - 1}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] font-semibold text-slate-400">
                      Target sett.
                      {adherenceData && adherenceData.splitDaysCount > adherenceData.targetSessionsPerWeek
                        ? ` (${adherenceData.splitDaysCount} gg rot.)`
                        : ''}
                    </span>
                    <select
                      aria-label="Target sedute settimanali"
                      disabled={savingTargetFreq}
                      value={(() => {
                        const effective =
                          first.id in localTargetOverride
                            ? localTargetOverride[first.id]
                            : first.target_sessions_per_week;
                        return effective ? String(effective) : 'auto';
                      })()}
                      onChange={(e) => handleUpdateTargetFrequency(first.id, e.target.value)}
                      className="bg-slate-950/90 border border-slate-700/80 rounded-lg px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 focus:outline-none focus:border-cyan-400 cursor-pointer disabled:opacity-50"
                    >
                      <option value="auto">
                        Auto ({adherenceData?.targetSessionsPerWeek ?? 4}×)
                      </option>
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <option key={n} value={String(n)}>
                          {n}×/sett
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })() : (
              <button
                type="button"
                onClick={() => setAppActiveTab('schede')}
                className="text-xs font-bold text-cyan-400 hover:underline cursor-pointer block"
              >
                + Assegna scheda
              </button>
            )}
          </div>
        </div>
      </div>

      {/* FLOATING PILL TAB BAR */}
      <div className="flex overflow-x-auto gap-1.5 bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-2xl p-2 no-scrollbar shadow-xl">
        {tabList.map(tab => {
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                isActive
                  ? 'bg-[var(--color-primary)] text-black font-black shadow-[0_0_15px_rgba(234,179,8,0.25)] scale-[1.02]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  isActive ? 'bg-black/20 text-black' : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Contenuto Tab */}
      <div>{renderTab()}</div>

      {/* Modal Modifica Atleta con Sezione Specifica */}
      {isEditModalOpen && (
        <AthleteModal
          isOpen={isEditModalOpen}
          editingAthlete={athlete}
          initialSection={editModalSection}
          onClose={() => setIsEditModalOpen(false)}
          onSave={async (formData: AthleteFormData) => {
            const ok = await updateAthlete(athlete.id, formData);
            if (ok) {
              showSuccess('Atleta aggiornato', 'I dati dell\'atleta sono stati modificati con successo.');
              setIsEditModalOpen(false);
            } else {
              showError('Errore', 'Si è verificato un errore durante l\'aggiornamento dell\'atleta.');
            }
          }}
        />
      )}

      {/* Modal Assistente IA Progressioni per Atleta */}
      {athlete && (
        <AIProgressionAssistantModal
          isOpen={isAiProgressionOpen}
          onClose={() => setIsAiProgressionOpen(false)}
          initialContext={{
            athlete_id: athlete.id,
            athlete_name: safeFullName,
            limitations: athlete.medicalNotes || '',
          }}
        />
      )}
    </div>
  );
};
