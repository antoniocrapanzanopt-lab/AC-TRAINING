import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/common/ToastContainer';
import { PageContainer } from './pages/PageContainer';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { NotificationToast } from './components/notifications/NotificationToast';
import { useNotifications } from './context/NotificationsContext';
import { useAthletes } from './context/AthletesContext';
import { useApp } from './context/AppContext';
import { NavigationTab } from './types';
import { resolveNotificationNavigation } from './utils/notificationNavigator';

// Code Splitting: carica le pagine secondarie e pesanti solo quando servono
const AthletesPage = lazy(() =>
  import('./pages/athletes/AthletesPage').then((m) => ({ default: m.AthletesPage }))
);
const BusinessHubPage = lazy(() =>
  import('./pages/business/BusinessHubPage').then((m) => ({ default: m.BusinessHubPage }))
);
const TasksPage = lazy(() =>
  import('./pages/tasks/TasksPage').then((m) => ({ default: m.TasksPage }))
);
const CalendarPage = lazy(() =>
  import('./pages/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage }))
);
const DocumentsPage = lazy(() =>
  import('./pages/documents/DocumentsPage').then((m) => ({ default: m.DocumentsPage }))
);
const CommunicationsPage = lazy(() =>
  import('./pages/communications/CommunicationsPage').then((m) => ({ default: m.CommunicationsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const CollaboratorsPage = lazy(() =>
  import('./pages/collaborators/CollaboratorsPage').then((m) => ({ default: m.CollaboratorsPage }))
);
const AtletaPortalePage = lazy(() =>
  import('./pages/athlete-portal/AtletaPortalePage').then((m) => ({ default: m.AtletaPortalePage }))
);
const WorkoutsPage = lazy(() =>
  import('./pages/workouts/WorkoutsPage').then((m) => ({ default: m.WorkoutsPage }))
);
const ExercisesPage = lazy(() =>
  import('./pages/exercises/ExercisesPage').then((m) => ({ default: m.ExercisesPage }))
);
const ProgressionsPage = lazy(() =>
  import('./pages/progressions/ProgressionsPage').then((m) => ({ default: m.ProgressionsPage }))
);
const WorkoutHistoryPage = lazy(() =>
  import('./pages/workouts/WorkoutHistoryPage').then((m) => ({ default: m.WorkoutHistoryPage }))
);
const NutritionEstimatorPage = lazy(() =>
  import('./pages/nutrition/NutritionEstimatorPage').then((m) => ({ default: m.NutritionEstimatorPage }))
);
const AnalysisReportsPage = lazy(() =>
  import('./pages/analytics/AnalysisReportsPage').then((m) => ({ default: m.AnalysisReportsPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);

const PageLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center min-h-[260px] w-full">
    <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-400">
      <span className="w-3.5 h-3.5 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
      <span>Caricamento sezione…</span>
    </div>
  </div>
);

const tabTitles: Record<NavigationTab, string> = {
  dashboard: 'Dashboard Generale',
  atleti: 'Gestione Atleti',
  business: 'Business & Incassi',
  pacchetti: 'Business & Incassi',
  abbonamenti: 'Business & Incassi',
  pagamenti: 'Business & Incassi',
  scadenze: 'Business & Incassi',
  rinnovi: 'Business & Incassi',
  attivita: 'Registro Attività',
  calendario: 'Calendario Appuntamenti',
  documenti: 'Gestione Documenti',
  comunicazioni: 'Comunicazioni',
  report: 'Report e Statistiche',
  analisi_report: 'Analisi & Report',
  collaboratori: 'Gestione Collaboratori',
  impostazioni: 'Impostazioni Sistema',
  atleta_portale: 'Portale riservato Atleta',
  schede: 'Schede di Allenamento',
  copilot: 'AI Training Copilot',
  progressioni: 'Progressioni & Sovraccarico',
  cronologia_allenamenti: 'Cronologia Allenamenti',
  esercizi: 'Libreria Esercizi',
  fabbisogno: 'Stima Fabbisogno Energetico',
  messaggi: 'Chat / Messaggi',
  notifiche: 'Centro Notifiche',
};

const renderPage = (tab: NavigationTab, onNavigateToTab: (t: NavigationTab) => void): React.ReactNode => {
  switch (tab) {
    case 'dashboard':
      return <DashboardPage />;
    case 'atleti':
      return <AthletesPage />;
    case 'business':
    case 'pacchetti':
    case 'abbonamenti':
    case 'pagamenti':
    case 'scadenze':
    case 'rinnovi':
      return <BusinessHubPage />;
    case 'attivita':
      return <TasksPage />;
    case 'calendario':
      return <CalendarPage />;
    case 'documenti':
      return <DocumentsPage />;
    case 'comunicazioni':
      return <CommunicationsPage />;
    case 'report':
    case 'analisi_report':
      return <AnalysisReportsPage />;
    case 'collaboratori':
      return <CollaboratorsPage />;
    case 'impostazioni':
      return <SettingsPage />;
    case 'schede':
      return <WorkoutsPage />;
    case 'copilot':
      return <DashboardPage />;
    case 'progressioni':
      return <ProgressionsPage />;
    case 'cronologia_allenamenti':
      return <WorkoutHistoryPage />;
    case 'esercizi':
      return <ExercisesPage />;
    case 'fabbisogno':
      return <NutritionEstimatorPage />;
    case 'atleta_portale':
      return <AtletaPortalePage />;
    case 'messaggi':
      return <DashboardPage />;
    case 'notifiche':
      return <NotificationsPage onNavigateToTab={onNavigateToTab} />;
    default:
      return <PageContainer tab={tab} title={tabTitles[tab]} />;
  }
};

export const MainLayout: React.FC = () => {
  const { activeTab, setActiveTab } = useApp();
  const { setSelectedAthleteId } = useAthletes();
  const { activeToast, clearActiveToast } = useNotifications();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Memorizza la scheda precedente per ripristinare il contesto quando si esce da Performance & Copilot
  const previousTabRef = useRef<NavigationTab>('dashboard');

  useEffect(() => {
    if (activeTab !== 'analisi_report' && activeTab !== 'report') {
      previousTabRef.current = activeTab;
    }
  }, [activeTab]);

  const isAnalysisFullscreen = activeTab === 'analisi_report' || activeTab === 'report';

  const handleBackToPlatform = () => {
    setActiveTab(previousTabRef.current || 'dashboard');
  };

  // ─── SPAZIO FULLSCREEN DEDICATO PER PERFORMANCE & COPILOT ───
  if (isAnalysisFullscreen) {
    return (
      <div className="min-h-screen w-full bg-slate-950 text-[var(--color-text)] flex flex-col font-sans">
        <Suspense fallback={<PageLoadingFallback />}>
          <AnalysisReportsPage
            isFullscreen
            onBackToPlatform={handleBackToPlatform}
          />
        </Suspense>
        <ToastContainer />
        <NotificationToast
          notification={activeToast}
          onClose={clearActiveToast}
          onOpenAction={() => {
            if (!activeToast) return;
            const target = resolveNotificationNavigation(activeToast);
            if (target.athleteId) {
              setSelectedAthleteId(target.athleteId);
            }
            setActiveTab(target.tab);
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex flex-col font-sans">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onMobileMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        isMobileMenuOpen={isMobileMenuOpen}
      />
      <div className="flex flex-1 relative">
        <Sidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          isOpenMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full min-w-0 overflow-x-hidden">
          <Suspense fallback={<PageLoadingFallback />}>
            {renderPage(activeTab, setActiveTab)}
          </Suspense>
        </main>
      </div>
      <ToastContainer />
      <NotificationToast
        notification={activeToast}
        onClose={clearActiveToast}
        onOpenAction={() => {
          if (!activeToast) return;
          const target = resolveNotificationNavigation(activeToast);
          if (target.athleteId) {
            setSelectedAthleteId(target.athleteId);
          }
          setActiveTab(target.tab);
        }}
      />
    </div>
  );
};
