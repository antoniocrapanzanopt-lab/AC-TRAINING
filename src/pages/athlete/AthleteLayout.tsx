import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCoachPreview } from '../../context/CoachPreviewContext';
import { useAthletes } from '../../context/AthletesContext';
import {
  LogOut,
  Dumbbell,
  User,
  TrendingUp,
  Megaphone,
  Sun,
  Moon,
  Eye,
  ArrowLeft,
  Lock,
  PauseCircle,
  BookOpen,
} from 'lucide-react';
import { AthleteDashboard } from './AthleteDashboard';
import { WorkoutPlayer } from './WorkoutPlayer';
import { AthleteProgressView } from './AthleteProgressView';
import { AthleteProfileView } from './AthleteProfileView';
import { AthleteCommunicationsFeed } from '../../components/athlete/AthleteCommunicationsFeed';
import { AthleteTutorialModal } from '../../components/athlete/AthleteTutorialModal';
import { AthleteInteractiveTour, TourPhase } from '../../components/athlete/AthleteInteractiveTour';
import { ToastContainer } from '../../components/common/ToastContainer';
import { WorkoutTemplate, WorkoutExercise } from '../../types/workout';
import { getActiveWorkoutDraft } from '../../lib/offline/offlineWorkoutStorage';
import { useMetrics } from '../../context/MetricsContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useCommunications } from '../../context/CommunicationsContext';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { getStorageItem } from '../../lib/storage';
import { useScreenWakeLock } from '../../hooks/useScreenWakeLock';

export const AthleteLayout: React.FC = () => {
  // Mantiene sempre attivo lo schermo dello smartphone nel Portale Atleta
  useScreenWakeLock(true);

  const { user, logout } = useAuth();
  const {
    canUseCoachPreview,
    isCoachPreview,
    previewAthleteId,
    setPreviewAthleteId,
    exitPreview,
  } = useCoachPreview();
  const { athletes } = useAthletes();
  const { metrics, getAthleteScheduleState } = useMetrics();
  const { broadcasts } = useCommunications();
  const { effectiveTheme, accentColor, savePreferences } = useTheme();
  const { showSuccess } = useToast();
  const [dismissedPopupId, setDismissedPopupId] = useState<string | null>(null);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [tourPhase, setTourPhase] = useState<TourPhase>('welcome');
  const [isSimWorkoutActive, setIsSimWorkoutActive] = useState(false);

  const handleToggleTheme = () => {
    const nextMode: 'dark' | 'light' = effectiveTheme === 'dark' ? 'light' : 'dark';
    savePreferences({
      mode: nextMode,
      accentColor: accentColor || '#eab308',
    });
    showSuccess(
      nextMode === 'dark' ? 'Tema Scuro attivato' : 'Tema Chiaro attivato'
    );
  };

  // DOPPIA GUARDIA DI SICUREZZA: l'anteprima Coach è attiva SOLO se il ruolo NON è 'athlete'
  const isReadOnlyPreview = Boolean(
    canUseCoachPreview && isCoachPreview && previewAthleteId && user && user.role !== 'athlete'
  );

  const [activeTab, setActiveTab] = useState<'home' | 'progress' | 'messages' | 'profile'>('home');
  const [activeWorkout, setActiveWorkout] = useState<{
    workout: WorkoutTemplate;
    exercises: WorkoutExercise[];
    targetAthleteId?: string;
    targetWeekNumber?: number;
    targetDayName?: string;
  } | null>(null);

  // Se il Coach cambia atleta in anteprima, chiude eventuale WorkoutPlayer aperto
  useEffect(() => {
    if (isReadOnlyPreview) {
      setActiveWorkout(null);
    }
  }, [isReadOnlyPreview, previewAthleteId]);

  const sortedPreviewAthletes = useMemo(() => {
    if (!isReadOnlyPreview) return [];
    return [...athletes].sort((a, b) =>
      (a.fullName || a.email || '').localeCompare(b.fullName || b.email || '', 'it')
    );
  }, [isReadOnlyPreview, athletes]);

  // Risoluzione atleta e ID
  const currentAthlete = useMemo(() => {
    if (!user) return null;
    if (isReadOnlyPreview && previewAthleteId) {
      return athletes.find((a) => a.id === previewAthleteId) || null;
    }
    return athletes.find(
      (a) => a.id === user.athleteId || (a.email && user.email && a.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    );
  }, [athletes, user, isReadOnlyPreview, previewAthleteId]);

  const athleteId = isReadOnlyPreview
    ? currentAthlete?.id || previewAthleteId || 'ath-local'
    : currentAthlete?.id || user?.athleteId || user?.id || 'ath-local';

  // 2. Alert Bozza Allenamento Attiva in Sospeso
  const hasActiveDraft = useMemo(() => {
    if (!athleteId) return false;
    return Boolean(getActiveWorkoutDraft(athleteId));
  }, [athleteId]);

  // 3. Alert Profilo (es. Certificato Medico in Scadenza / Scaduto)
  const hasProfileAlert = useMemo(() => {
    if (!currentAthlete?.medicalCertificateExpiryDate) return false;
    const expiry = new Date(currentAthlete.medicalCertificateExpiryDate);
    const today = new Date();
    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays <= 15;
  }, [currentAthlete]);

  // 4. Alert Check Misure in Scadenza / Scaduto Oggi
  const hasCheckDueAlert = useMemo(() => {
    if (!athleteId) return false;
    const list = metrics.filter((m) => String(m.athlete_id) === String(athleteId));
    const sorted = [...list].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const latestDate = sorted[0]?.date || null;
    const scheduleState = getAthleteScheduleState(athleteId, latestDate);
    return scheduleState.isDueToday || scheduleState.isOverdue;
  }, [athleteId, metrics, getAthleteScheduleState]);

  // 5. Avvisi non letti dal Coach (illumina la tab Avvisi + popup all'apertura)
  const unreadBroadcasts = useMemo(() => {
    const deletedIds = new Set(getStorageItem<string[]>(STORAGE_KEYS.DELETED_BROADCAST_IDS, []));
    const deletedTitles = new Set(
      getStorageItem<string[]>(STORAGE_KEYS.DELETED_BROADCAST_TITLES, []).map((t) =>
        t.toLowerCase().trim()
      )
    );

    return broadcasts
      .filter((b) => {
        if (b.status !== 'sent') return false;
        if (deletedIds.has(b.id)) return false;
        const cleanTitle = (b.title || '')
          .replace(/^broadcast:\s*/i, '')
          .replace(/^comunicazione:\s*/i, '')
          .toLowerCase()
          .trim();
        if (deletedTitles.has(cleanTitle) || deletedTitles.has((b.title || '').toLowerCase().trim())) {
          return false;
        }
        const rec = b.recipients?.find((r) => r.athleteId === athleteId);
        return rec?.status !== 'read' && rec?.status !== 'confirmed';
      })
      .sort(
        (a, b) =>
          new Date(b.sentAt || b.createdAt).getTime() -
          new Date(a.sentAt || a.createdAt).getTime()
      );
  }, [broadcasts, athleteId]);

  const latestUnreadBroadcast = unreadBroadcasts[0] || null;
  const isPopupVisible = Boolean(
    latestUnreadBroadcast &&
      activeTab !== 'messages' &&
      !activeWorkout &&
      dismissedPopupId !== latestUnreadBroadcast.id &&
      (() => {
        try {
          return sessionStorage.getItem(`ac_dismissed_avviso_${latestUnreadBroadcast.id}`) !== 'true';
        } catch {
          return true;
        }
      })()
  );

  const handleDismissBroadcastPopup = () => {
    if (!latestUnreadBroadcast) return;
    try {
      sessionStorage.setItem(`ac_dismissed_avviso_${latestUnreadBroadcast.id}`, 'true');
    } catch {
      // ignore storage errors
    }
    setDismissedPopupId(latestUnreadBroadcast.id);
  };

  const handleOpenBroadcastFromPopup = () => {
    handleDismissBroadcastPopup();
    setActiveTab('messages');
  };

  const isAthleteBlocked = Boolean(
    currentAthlete &&
      (currentAthlete.status === 'inactive' ||
        currentAthlete.status === 'suspended' ||
        currentAthlete.status === 'archived')
  );
  const isSuspended = currentAthlete?.status === 'suspended';

  // BLOCCO TOTALE PORTALE ATLETA per profili non attivi / sospesi / archiviati
  // In Anteprima Cliente mostra esattamente la schermata di blocco che vede l'atleta, mantenendo la barra coach in alto.
  if (isAthleteBlocked) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-surface)] text-[var(--color-text)] flex flex-col font-sans relative overflow-hidden">
        {isReadOnlyPreview && (
          <div className="sticky top-0 z-50 bg-zinc-950 border-b border-amber-500/50 px-3 sm:px-5 py-2 shadow-xl shadow-black/50">
            <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black uppercase tracking-wider shrink-0">
                  <Eye className="w-3.5 h-3.5" />
                  Anteprima Cliente • Sola Lettura
                </span>
                <select
                  value={athleteId}
                  onChange={(e) => setPreviewAthleteId(e.target.value)}
                  aria-label="Seleziona atleta in anteprima"
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-100 focus:outline-none focus:border-amber-400 cursor-pointer max-w-[180px] sm:max-w-[240px]"
                >
                  {sortedPreviewAthletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName || a.email || 'Atleta'}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={exitPreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/40 text-xs font-black transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Torna al Gestionale Coach</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 flex items-center justify-center p-5 relative">
          <div
            className={`hidden dark:block pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 w-[420px] h-[240px] rounded-full blur-[120px] ${
              isSuspended ? 'bg-amber-500/15' : 'bg-rose-500/15'
            }`}
          />

          <div className="relative w-full max-w-md rounded-3xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] shadow-2xl p-6 sm:p-8 text-center space-y-5">
            {/* Logo AC */}
            <div className="force-dark w-16 h-16 rounded-full bg-zinc-950 border-2 border-amber-400 shadow-lg shadow-amber-500/15 mx-auto flex items-center justify-center overflow-hidden">
              <img src="/ac-logo-transparent.png" alt="AC" className="w-full h-full object-contain scale-105" />
            </div>

            {/* Icona stato */}
            <div
              className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border ${
                isSuspended
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-500 dark:text-amber-400'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-500 dark:text-rose-400'
              }`}
            >
              {isSuspended ? <PauseCircle className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>

            <div className="space-y-2">
              <span
                className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                  isSuspended
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/35'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/35'
                }`}
              >
                {isSuspended ? 'Accesso Sospeso' : currentAthlete?.status === 'archived' ? 'Profilo Archiviato' : 'Account Non Attivo'}
              </span>

              <h1 className="text-xl sm:text-2xl font-black text-[var(--color-text)] tracking-tight">
                {isSuspended ? 'Portale Temporaneamente Sospeso' : 'Portale Non Disponibile'}
              </h1>

              <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed">
                {isSuspended
                  ? 'Il tuo accesso al portale atleta è temporaneamente sospeso. Contatta il tuo coach per riattivare il percorso.'
                  : 'Il tuo profilo non è al momento attivo. Contatta il tuo coach se desideri riattivare l’accesso al portale.'}
              </p>
            </div>

            <button
              type="button"
              onClick={isReadOnlyPreview ? exitPreview : logout}
              className="w-full py-3 px-4 rounded-2xl bg-[var(--color-surface-strong)] hover:bg-rose-500/15 text-[var(--color-text)] hover:text-rose-500 border border-[var(--color-border)] hover:border-rose-500/40 text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isReadOnlyPreview ? (
                <>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Torna al Gestionale Coach</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span>Esci dal Portale</span>
                </>
              )}
            </button>
          </div>
        </div>

        <ToastContainer />
      </div>
    );
  }

  if (isSimWorkoutActive) {
    const demoWorkout: WorkoutTemplate = {
      id: 'demo-simulation-workout',
      title: 'Scheda di Prova (Simulazione)',
      description: 'Allenamento di esempio per provare la compilazione reale',
      coach_id: 'demo-coach',
      is_template: false,
      total_weeks: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const demoExercises: WorkoutExercise[] = [
      {
        id: 'demo-ex-1',
        workout_id: demoWorkout.id,
        name: 'Panca Piana con Bilanciere',
        sets: 3,
        reps_target: '8-10',
        rest_seconds: 90,
        order_index: 0,
        day_name: 'Giorno A',
        week_number: 1,
        target_weight: '60',
        rir_target: '2',
        tut: '3-0-1-0',
        notes: 'Esempio: tocca i campi per inserire kg e ripetizioni reali.',
      },
      {
        id: 'demo-ex-2',
        workout_id: demoWorkout.id,
        name: 'Lat Machine Presa Larga',
        sets: 3,
        reps_target: '10-12',
        rest_seconds: 75,
        order_index: 1,
        day_name: 'Giorno A',
        week_number: 1,
        target_weight: '50',
        rir_target: '2',
        tut: '3-1-1-0',
        notes: 'Esempio: quando salvi una serie parte il timer di recupero.',
      },
    ];

    return (
      <>
        <WorkoutPlayer
          workout={demoWorkout}
          exercises={demoExercises}
          targetAthleteId={athleteId}
          targetWeekNumber={1}
          targetDayName="Giorno A"
          isReadOnlyPreview={true}
          simulationBanner="SIMULAZIONE REALE • Compila kg, rip, note, timer e RPE: nessun dato verrà salvato sul tuo profilo"
          onSimulationComplete={() => {
            setIsSimWorkoutActive(false);
            setTourPhase('progress');
            setIsTourOpen(true);
          }}
          onClose={() => {
            setIsSimWorkoutActive(false);
            setTourPhase('progress');
            setIsTourOpen(true);
          }}
        />
        <ToastContainer />
      </>
    );
  }

  if (activeWorkout) {
    return (
      <>
        <WorkoutPlayer
          workout={activeWorkout.workout}
          exercises={activeWorkout.exercises}
          targetAthleteId={isReadOnlyPreview ? athleteId : activeWorkout.targetAthleteId}
          targetWeekNumber={activeWorkout.targetWeekNumber}
          targetDayName={activeWorkout.targetDayName}
          isReadOnlyPreview={isReadOnlyPreview}
          onClose={() => setActiveWorkout(null)}
        />
        <ToastContainer />
      </>
    );
  }

  const navItems: {
    id: 'home' | 'progress' | 'messages' | 'profile';
    label: string;
    icon: React.FC<{ className?: string }>;
    badgeCount?: number;
    hasAlertDot?: boolean;
  }[] = [
    {
      id: 'home',
      label: 'Oggi',
      icon: Dumbbell,
      hasAlertDot: hasActiveDraft,
    },
    {
      id: 'progress',
      label: 'Progressi',
      icon: TrendingUp,
      hasAlertDot: hasCheckDueAlert,
    },
    {
      id: 'messages',
      label: 'Avvisi',
      icon: Megaphone,
      badgeCount: unreadBroadcasts.length,
    },
    {
      id: 'profile',
      label: 'Profilo',
      icon: User,
      hasAlertDot: hasProfileAlert,
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-[var(--color-surface)] text-[var(--color-text)] flex flex-col font-sans relative overflow-x-hidden select-none touch-manipulation transition-colors duration-200">
      {/* ─── GLOW AMBIENTALE DI SFONDO COORDINATO (SOLO DARK MODE) ─── */}
      <div className="hidden dark:block absolute top-0 right-1/4 w-[500px] h-[250px] bg-cyan-500/[0.06] rounded-full blur-[110px] pointer-events-none" />

      {/* ─── BARRA ANTEPRIMA CLIENTE (VISIBILE ESCLUSIVAMENTE AL COACH, MAI AGLI ATLETI) ─── */}
      {isReadOnlyPreview && (
        <div className="sticky top-0 z-50 bg-zinc-950 border-b border-amber-500/50 px-3 sm:px-5 py-2 shadow-xl shadow-black/50">
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black uppercase tracking-wider shrink-0">
                <Eye className="w-3.5 h-3.5" />
                Anteprima Cliente • Sola Lettura
              </span>
              <select
                value={athleteId}
                onChange={(e) => setPreviewAthleteId(e.target.value)}
                aria-label="Seleziona atleta in anteprima"
                className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-100 focus:outline-none focus:border-amber-400 cursor-pointer max-w-[180px] sm:max-w-[240px]"
              >
                {sortedPreviewAthletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.fullName || a.email || 'Atleta'}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={exitPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/40 text-xs font-black transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna al Gestionale Coach</span>
            </button>
          </div>
        </div>
      )}

      {/* ─── TOP APP BAR ATLETA CON SUPPORTO SAFE AREA NOTCH / DYNAMIC ISLAND iOS ─── */}
      <header className={`${isReadOnlyPreview ? 'relative' : 'sticky top-0'} z-30 bg-[var(--color-surface)] px-3.5 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between gap-2.5 transition-colors duration-200`}>
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <div className="force-dark w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-zinc-950 border-2 border-amber-400 shadow-md shadow-amber-500/10 shrink-0 flex items-center justify-center relative overflow-hidden">
            <img src="/ac-logo-transparent.png" alt="AC" className="w-full h-full object-contain scale-105" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-black text-base sm:text-lg tracking-tight text-[var(--color-text)] leading-tight truncate">
              AC Coaching
            </h1>
            <p className="text-[11px] text-[var(--color-text-muted)] font-semibold flex items-center gap-1.5 mt-0.5 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">{currentAthlete?.fullName || user?.name || user?.email || 'Portale Atleta'}</span>
            </p>
          </div>
        </div>

        {/* Toggle rapido Guida + Tema Chiaro/Scuro + Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsTutorialOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 bg-[var(--color-surface-strong)] hover:border-cyan-400/60 text-[var(--color-text)] border border-[var(--color-border)] rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
            title="Guida e spiegazione parametri (RPE, RIR, TUT)"
            aria-label="Apri guida rapida"
          >
            <BookOpen className="w-4 h-4 text-cyan-500 dark:text-cyan-400 shrink-0" />
            <span className="hidden sm:inline">Guida</span>
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 bg-[var(--color-surface-strong)] hover:border-amber-400/60 text-[var(--color-text)] border border-[var(--color-border)] rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
            title={effectiveTheme === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
            aria-label={effectiveTheme === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
          >
            {effectiveTheme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Chiaro</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="hidden sm:inline">Scuro</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={isReadOnlyPreview ? exitPreview : logout}
            className="p-2 bg-[var(--color-surface-strong)] text-[var(--color-text-muted)] hover:text-rose-500 hover:border-rose-500/40 rounded-xl transition-all cursor-pointer border border-[var(--color-border)]"
            title={isReadOnlyPreview ? 'Esci dall’anteprima cliente' : 'Esci dal portale'}
            aria-label={isReadOnlyPreview ? 'Esci dall’anteprima cliente' : 'Esci dal portale'}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ─── CONTENUTO PRINCIPALE TAB ─── */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))]">
        {activeTab === 'home' && (
          <AthleteDashboard
            previewAthleteId={isReadOnlyPreview ? athleteId : undefined}
            isReadOnlyPreview={isReadOnlyPreview}
            onStartWorkout={(workout, exercises, targetAthleteId, targetWeekNumber, targetDayName) => {
              setActiveWorkout({
                workout,
                exercises,
                targetAthleteId: isReadOnlyPreview ? athleteId : targetAthleteId,
                targetWeekNumber,
                targetDayName,
              });
            }}
          />
        )}

        {activeTab === 'progress' && (
          <AthleteProgressView
            targetAthleteId={isReadOnlyPreview ? athleteId : currentAthlete?.id || user?.athleteId}
            isReadOnlyPreview={isReadOnlyPreview}
          />
        )}

        {activeTab === 'messages' && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center text-cyan-500 dark:text-cyan-400 shrink-0 shadow-[0_0_16px_rgba(34,211,238,0.12)]">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-black text-[var(--color-text)] tracking-tight leading-tight">
                    Comunicazioni & Avvisi
                  </h1>
                  <p className="text-xs text-[var(--color-text-muted)] truncate">
                    Aggiornamenti ufficiali dal tuo Coach
                  </p>
                </div>
              </div>
              {unreadBroadcasts.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-cyan-400/15 text-cyan-600 dark:text-cyan-300 border border-cyan-400/35 text-[10px] font-black uppercase tracking-wider shrink-0">
                  {unreadBroadcasts.length} {unreadBroadcasts.length === 1 ? 'nuovo' : 'nuovi'}
                </span>
              )}
            </div>
            <AthleteCommunicationsFeed athleteId={athleteId} />
          </div>
        )}

        {activeTab === 'profile' && (
          <AthleteProfileView
            previewAthleteId={isReadOnlyPreview ? athleteId : undefined}
            isReadOnlyPreview={isReadOnlyPreview}
          />
        )}
      </main>
      <ToastContainer />
      <AthleteTutorialModal
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        onStartTour={() => {
          setTourPhase('welcome');
          setIsTourOpen(true);
        }}
      />
      <AthleteInteractiveTour
        isOpen={isTourOpen}
        phase={tourPhase}
        onPhaseChange={setTourPhase}
        onStartWorkoutSimulation={() => {
          setIsTourOpen(false);
          setIsSimWorkoutActive(true);
        }}
        onClose={() => setIsTourOpen(false)}
        onSelectTab={setActiveTab}
      />

      {/* ─── FLOATING DYNAMIC ISLAND NAVBAR CON BADGE DI NOTIFICA IN-APP & SAFE AREA ─── */}
      <div className="fixed bottom-[max(0.75rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))] inset-x-0 z-40 px-3 sm:px-4 flex items-center justify-center pointer-events-none">
        <nav className="w-full max-w-md bg-slate-950/95 backdrop-blur-2xl border border-slate-800/90 p-1.5 rounded-[24px] grid grid-cols-4 gap-1 shadow-[0_16px_40px_rgba(0,0,0,0.65)] pointer-events-auto transition-colors duration-200">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isLitAlertTab = Boolean(
              item.id === 'messages' && !isActive && item.badgeCount && item.badgeCount > 0
            );

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-2xl transition-all duration-200 cursor-pointer select-none active:scale-95 min-h-[54px] relative ${
                  isActive
                    ? 'bg-amber-400 text-slate-950 font-black shadow-lg shadow-amber-400/25'
                    : isLitAlertTab
                    ? 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/70 font-black shadow-[0_0_20px_rgba(34,211,238,0.45)] animate-pulse'
                    : 'text-slate-200 hover:text-white hover:bg-slate-800/70 font-semibold'
                }`}
              >
                <div className="relative flex items-center justify-center mb-1">
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-transform ${
                      isActive
                        ? 'stroke-[2.5] text-slate-950 scale-105'
                        : isLitAlertTab
                        ? 'stroke-[2.5] text-cyan-300'
                        : 'text-slate-200'
                    }`}
                  />
                  
                  {/* Badge Numerico Messaggi Non Letti */}
                  {Boolean(item.badgeCount && item.badgeCount > 0) && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-black flex items-center justify-center shadow-md border ${
                        isActive
                          ? 'bg-slate-950 text-amber-400 border-amber-400'
                          : 'bg-cyan-400 text-zinc-950 border-slate-950'
                      }`}
                    >
                      {item.badgeCount! > 9 ? '9+' : item.badgeCount}
                    </span>
                  )}

                  {/* Dot di Alert per Bozza Attiva, Profilo o Check in scadenza */}
                  {Boolean(item.hasAlertDot && (!item.badgeCount || item.badgeCount === 0)) && (
                    <span
                      className={`absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full ring-2 ${
                        isActive
                          ? 'bg-slate-950 ring-amber-400'
                          : 'bg-amber-400 ring-slate-950'
                      }`}
                    />
                  )}
                </div>

                <span
                  className={`leading-tight text-[11px] truncate max-w-full text-center tracking-tight ${
                    isActive
                      ? 'font-black text-slate-950'
                      : isLitAlertTab
                      ? 'font-black text-cyan-300'
                      : 'font-bold text-slate-200'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ─── POPUP NOTIFICA NUOVO AVVISO ALL'APERTURA DELL'APP ─── */}
      {isPopupVisible && latestUnreadBroadcast && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--color-panel)] border border-cyan-400/50 shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-400/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400 shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-500 dark:text-cyan-400 block">
                  {unreadBroadcasts.length > 1
                    ? `${unreadBroadcasts.length} nuovi avvisi dal Coach`
                    : 'Nuovo avviso dal Coach'}
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)] font-medium">
                  {new Date(
                    latestUnreadBroadcast.sentAt || latestUnreadBroadcast.createdAt
                  ).toLocaleDateString('it-IT', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-black text-[var(--color-text)] leading-snug">
                {(latestUnreadBroadcast.title || '').replace(/^broadcast:\s*/i, '')}
              </h3>
              {latestUnreadBroadcast.message &&
                !latestUnreadBroadcast.message.trim().startsWith('Canali:') && (
                  <p className="text-xs text-[var(--color-text-muted)] line-clamp-3 leading-relaxed">
                    {latestUnreadBroadcast.message
                      .replace(/[#*_`]/g, '')
                      .replace(/\s+/g, ' ')
                      .trim()}
                  </p>
                )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDismissBroadcastPopup}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--color-surface-strong)] hover:bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
              >
                Più tardi
              </button>
              <button
                type="button"
                onClick={handleOpenBroadcastFromPopup}
                className="flex-1 py-2.5 px-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-black transition-all shadow-sm cursor-pointer"
              >
                Leggi subito
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
