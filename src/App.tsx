import React, { Suspense } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CoachPreviewProvider, useCoachPreview } from './context/CoachPreviewContext';
import { ToastProvider } from './context/ToastContext';
import { AthletesProvider } from './context/AthletesContext';
import { SubscriptionsProvider } from './context/SubscriptionsContext';
import { PackagesProvider } from './context/PackagesContext';
import { PaymentsProvider } from './context/PaymentsContext';
import { RenewalsProvider } from './context/RenewalsContext';
import { BusinessProvider } from './context/BusinessContext';
import { TasksProvider } from './context/TasksContext';
import { CalendarProvider } from './context/CalendarContext';
import { DocumentsProvider } from './context/DocumentsContext';
import { CommunicationsProvider } from './context/CommunicationsContext';
import { SettingsProvider } from './context/SettingsContext';
import { WorkoutsProvider } from './context/WorkoutsContext';
import { MessagesProvider } from './context/MessagesContext';
import { ExercisesProvider } from './context/ExercisesContext';
import { MetricsProvider } from './context/MetricsContext';
import { NotificationsProvider } from './context/NotificationsContext';
import { ProgressionsProvider } from './context/ProgressionsContext';
import { NutritionProvider } from './context/NutritionContext';
import { PwaUpdateProvider } from './context/PwaUpdateContext';
import { PwaUpdateBanner } from './components/pwa/PwaUpdateBanner';

import { AuthPage } from './pages/auth/AuthPage';
import { InvitePage } from './pages/auth/InvitePage';
import { WelcomeDisclaimerModal } from './components/common/WelcomeDisclaimerModal';
import { RequireAAL2 } from './components/auth/RequireAAL2';
import { Loader2 } from 'lucide-react';

const MainLayout = React.lazy(() =>
  import('./MainLayout').then((m) => ({ default: m.MainLayout }))
);
const AthleteLayout = React.lazy(() =>
  import('./pages/athlete/AthleteLayout').then((m) => ({ default: m.AthleteLayout }))
);

const AppContent: React.FC = () => {
  const { isLoading: isAppLoading } = useApp();
  const { isAuthenticated, user, loading: isAuthLoading, markDisclaimerAsSeen, isPasswordRecovery } = useAuth();
  const { isCoachPreview, canUseCoachPreview } = useCoachPreview();

  // 1. Schermata di caricamento iniziale senza lampi
  if (isAppLoading || (isAuthLoading && !user)) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-[var(--color-primary)]">
          <Loader2 className="w-8 h-8 animate-spin" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Caricamento...
          </span>
        </div>
      </div>
    );
  }

  // 2. Controllo se è un link di invito (L'atleta non deve mai vedere il Setup)
  const urlParams = new URLSearchParams(window.location.search);
  const inviteEmail = urlParams.get('invite');
  if (inviteEmail && !isAuthenticated) {
    return <InvitePage email={inviteEmail} />;
  }

  // 3. Se l'utente non ha effettuato il login oppure sta reimpostando la password dal link email
  if (!isAuthenticated || isPasswordRecovery) {
    return <AuthPage />;
  }

  const showDisclaimer = Boolean(isAuthenticated && user && !user.hasSeenDisclaimer);

  // 4. Se la sessione è attiva, mostra il layout principale ed eventualmente la modale di benvenuto
  // SICUREZZA: se user.role === 'athlete', mostra SEMPRE e SOLO AthleteLayout (mai MainLayout).
  const isStrictAthlete = user?.role === 'athlete';
  const showCoachAthletePreview = !isStrictAthlete && canUseCoachPreview && isCoachPreview;

  return (
    <RequireAAL2>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-6">
            <div className="flex flex-col items-center gap-3 text-[var(--color-primary)]">
              <Loader2 className="w-8 h-8 animate-spin" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Caricamento...
              </span>
            </div>
          </div>
        }
      >
        {isStrictAthlete || showCoachAthletePreview ? (
          <AthleteLayout />
        ) : (
          <MainLayout />
        )}
      </Suspense>
      <WelcomeDisclaimerModal
        isOpen={showDisclaimer}
        onConfirm={markDisclaimerAsSeen}
      />
      <PwaUpdateBanner />
    </RequireAAL2>
  );
};

import { ThemeProvider } from './context/ThemeContext';

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <PwaUpdateProvider>
          <AppProvider>
            <AuthProvider>
              <CoachPreviewProvider>
                <ToastProvider>
                <SettingsProvider>
                  <PackagesProvider>
                    <AthletesProvider>
                      <SubscriptionsProvider>
                        <PaymentsProvider>
                          <BusinessProvider>
                          <RenewalsProvider>
                            <TasksProvider>
                              <CalendarProvider>
                                <DocumentsProvider>
                                  <CommunicationsProvider>
                                    <WorkoutsProvider>
                                      <ExercisesProvider>
                                        <MessagesProvider>
                                          <MetricsProvider>
                                            <NotificationsProvider>
                                              <ProgressionsProvider>
                                                <NutritionProvider>
                                                  <AppContent />
                                                  <PwaUpdateBanner />
                                                </NutritionProvider>
                                              </ProgressionsProvider>
                                            </NotificationsProvider>
                                          </MetricsProvider>
                                        </MessagesProvider>
                                      </ExercisesProvider>
                                    </WorkoutsProvider>
                                  </CommunicationsProvider>
                                </DocumentsProvider>
                              </CalendarProvider>
                            </TasksProvider>
                          </RenewalsProvider>
                          </BusinessProvider>
                        </PaymentsProvider>
                      </SubscriptionsProvider>
                    </AthletesProvider>
                  </PackagesProvider>
                </SettingsProvider>
                </ToastProvider>
              </CoachPreviewProvider>
            </AuthProvider>
          </AppProvider>
        </PwaUpdateProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};
