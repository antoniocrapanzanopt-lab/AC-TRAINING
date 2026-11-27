import React, { useState, useMemo, useEffect } from 'react';
import { StudioTab } from '../../types/studio';
import { ContentStudioHeader } from './ContentStudioHeader';
import { StudioDashboardPage } from '../../pages/studio/StudioDashboardPage';
import { StudioFocusPage } from '../../pages/studio/StudioFocusPage';
import { StudioPipelinePage } from '../../pages/studio/StudioPipelinePage';
import { StudioBrandKitPage } from '../../pages/studio/StudioBrandKitPage';
import { ReelCommunicationAuditModal } from './ReelCommunicationAuditModal';
import { ContentDrawerEditor, preloadDrawerEditors } from '../contents/ContentDrawerEditor';
import { useContents } from '../../context/ContentsContext';
import { useInbox } from '../../context/InboxContext';
import {
  StudioProductivityProvider,
  useStudioProductivity,
  POMODORO_WORK_SECONDS,
} from '../../context/StudioProductivityContext';
import { getLocalDateKey } from '../../types/productivity';
import { InstagramContent, ContentType, ContentStatus } from '../../types/inboxAndContent';
import { ToastContainer } from '../common/ToastContainer';

interface ContentStudioLayoutProps {
  onSwitchToCoaching: () => void;
  initialTab?: StudioTab;
}

const ContentStudioShell: React.FC<ContentStudioLayoutProps> = ({
  onSwitchToCoaching,
  initialTab = 'dashboard',
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);

  // Stato per editor drawer unificato
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [contentToEdit, setContentToEdit] = useState<InstagramContent | null>(null);
  const [autoOpenStudio, setAutoOpenStudio] = useState(false);
  const [defaultNewType, setDefaultNewType] = useState<ContentType>('reel');
  const [defaultNewStatus, setDefaultNewStatus] = useState<ContentStatus>('idea');
  const [scheduledDateForNew, setScheduledDateForNew] = useState<string | undefined>(undefined);

  // Stato modale Audit Comunicazione Reel 3-Livelli
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditInitialContent, setAuditInitialContent] = useState<InstagramContent | null>(null);

  const { contents } = useContents();
  const { entries } = useInbox();
  const {
    tasks,
    monthlyFocus,
    pomodoroPhase,
    pomodoroRemainingSec,
    isPomodoroRunning,
    togglePausePomodoro,
  } = useStudioProductivity();

  // Precarica in idle i moduli editor in modo che al click siano già caldi in memoria
  useEffect(() => {
    const timer = setTimeout(() => {
      preloadDrawerEditors();
    }, 250);
    return () => clearTimeout(timer);
  }, []);

  // Conteggio contenuti attivi nella Pipeline (inclusi spunti Inbox non ancora convertiti)
  const pipelineActiveCount = useMemo(() => {
    const activeContents = contents.filter(
      (c) => c.status !== 'published' && c.status !== 'repurpose'
    ).length;
    const activeInbox = entries.filter(
      (e) => e.status === 'raw' || e.status === 'processed'
    ).length;
    return activeContents + activeInbox;
  }, [contents, entries]);

  const todayToRecordCount = useMemo(
    () => contents.filter((c) => c.status === 'ready_to_record').length,
    [contents]
  );

  const todayKey = getLocalDateKey();
  const todayTop3RemainingCount = useMemo(
    () =>
      tasks.filter(
        (t) => t.top3_date === todayKey && Boolean(t.top3_slot) && !t.is_completed
      ).length,
    [tasks, todayKey]
  );

  const showPomodoroPill =
    isPomodoroRunning ||
    pomodoroPhase === 'break' ||
    pomodoroRemainingSec < POMODORO_WORK_SECONDS;

  // Apertura drawer con contenuto esistente
  const handleOpenContentEditor = (content: InstagramContent) => {
    setContentToEdit(content);
    setAutoOpenStudio(false);
    setIsDrawerOpen(true);
  };

  // Apertura diretta dello Studio grafico (Carousel/Story) dentro l'editor unificato
  const handleOpenContentStudio = (content: InstagramContent) => {
    setContentToEdit(content);
    setAutoOpenStudio(content.type === 'carousel' || content.type === 'story');
    setIsDrawerOpen(true);
  };

  // Creazione nuovo contenuto con drawer
  const handleQuickNewContent = (
    defaultType: ContentType = 'reel',
    defaultStatus: ContentStatus = 'idea',
    scheduledDate?: string
  ) => {
    setContentToEdit(null);
    setAutoOpenStudio(false);
    setDefaultNewType(defaultType);
    setDefaultNewStatus(defaultStatus);
    setScheduledDateForNew(scheduledDate);
    setIsDrawerOpen(true);
  };

  const handleOpenReelAudit = (content?: InstagramContent | null) => {
    setAuditInitialContent(content ?? null);
    setIsAuditModalOpen(true);
  };

  const renderActivePage = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <StudioDashboardPage
            onNavigate={setActiveTab}
            onOpenContent={handleOpenContentEditor}
            onOpenReelAudit={() => handleOpenReelAudit(null)}
            onQuickNewIdea={() => handleQuickNewContent('reel', 'idea')}
            onQuickNewReel={() => handleQuickNewContent('reel', 'idea')}
            onQuickNewCarousel={() => handleQuickNewContent('carousel', 'idea')}
            onQuickNewStory={() => handleQuickNewContent('story', 'idea')}
          />
        );
      case 'focus':
        return <StudioFocusPage onOpenReelAudit={() => handleOpenReelAudit(null)} />;
      case 'brand_kit':
        return <StudioBrandKitPage />;
      case 'pipeline':
      default:
        return (
          <StudioPipelinePage
            onOpenContentEditor={handleOpenContentEditor}
            onOpenContentStudio={handleOpenContentStudio}
            onQuickNewContent={handleQuickNewContent}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#070A10] text-slate-100 flex flex-col font-sans selection:bg-amber-400 selection:text-slate-950">
      {/* TOP BAR UNICA A 4 TAB + PILLOLA POMODORO */}
      <ContentStudioHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        pipelineActiveCount={pipelineActiveCount}
        todayToRecordCount={todayToRecordCount}
        todayTop3RemainingCount={todayTop3RemainingCount}
        pomodoroPhase={pomodoroPhase}
        pomodoroRemainingSec={pomodoroRemainingSec}
        isPomodoroRunning={isPomodoroRunning}
        showPomodoroPill={showPomodoroPill}
        onTogglePomodoro={togglePausePomodoro}
        onQuickNewReel={() => handleQuickNewContent('reel', 'idea')}
        onQuickNewCarousel={() => handleQuickNewContent('carousel', 'idea')}
        onQuickNewStory={() => handleQuickNewContent('story', 'idea')}
        onSwitchToCoaching={onSwitchToCoaching}
      />

      {/* CONTENUTO A LARGHEZZA PIENA */}
      <main
        className={`flex-1 w-full min-w-0 overflow-x-hidden ${
          activeTab === 'pipeline'
            ? 'px-4 sm:px-6 py-4 sm:py-5'
            : 'p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto'
        }`}
      >
        {renderActivePage()}
      </main>

      {/* DRAWER EDITOR UNIFICATO */}
      {isDrawerOpen && (
        <ContentDrawerEditor
          isOpen={isDrawerOpen}
          onClose={() => {
            setIsDrawerOpen(false);
            setContentToEdit(null);
            setAutoOpenStudio(false);
          }}
          contentToEdit={contentToEdit}
          initialData={
            contentToEdit
              ? undefined
              : {
                  type: defaultNewType,
                  status: defaultNewStatus,
                  scheduled_for: scheduledDateForNew,
                }
          }
          mode={contentToEdit ? 'edit' : 'create'}
          autoOpenStudio={autoOpenStudio}
          monthlyFocus={monthlyFocus}
          onOpenReelAudit={(content) => handleOpenReelAudit(content)}
        />
      )}

      {/* MODALE AUDIT COMUNICAZIONE REEL 3-LIVELLI */}
      <ReelCommunicationAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => {
          setIsAuditModalOpen(false);
          setAuditInitialContent(null);
        }}
        initialContent={auditInitialContent}
      />

      <ToastContainer />
    </div>
  );
};

export const ContentStudioLayout: React.FC<ContentStudioLayoutProps> = (props) => {
  return (
    <StudioProductivityProvider>
      <ContentStudioShell {...props} />
    </StudioProductivityProvider>
  );
};
