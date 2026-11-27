import React from 'react';
import {
  Sparkles,
  LayoutDashboard,
  Clock,
  Kanban,
  Palette,
  Video,
  Layers,
  Smartphone,
  ArrowLeft,
  Play,
  Pause,
} from 'lucide-react';
import { StudioTab } from '../../types/studio';
import { PomodoroPhase } from '../../types/productivity';

interface ContentStudioHeaderProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  pipelineActiveCount?: number;
  todayToRecordCount?: number;
  todayTop3RemainingCount?: number;
  pomodoroPhase: PomodoroPhase;
  pomodoroRemainingSec: number;
  isPomodoroRunning: boolean;
  showPomodoroPill: boolean;
  onTogglePomodoro: () => void;
  onQuickNewReel: () => void;
  onQuickNewCarousel: () => void;
  onQuickNewStory: () => void;
  onSwitchToCoaching: () => void;
}

function formatMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ContentStudioHeader: React.FC<ContentStudioHeaderProps> = ({
  activeTab,
  onTabChange,
  pipelineActiveCount = 0,
  todayToRecordCount = 0,
  todayTop3RemainingCount = 0,
  pomodoroPhase,
  pomodoroRemainingSec,
  isPomodoroRunning,
  showPomodoroPill,
  onTogglePomodoro,
  onQuickNewReel,
  onQuickNewCarousel,
  onQuickNewStory,
  onSwitchToCoaching,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#070A10]/95 backdrop-blur-md border-b border-amber-500/20 px-4 sm:px-6 py-2.5 transition-colors shadow-lg shadow-black/40">
      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        {/* LOGO + NAVIGAZIONE (4 TAB: DASHBOARD, FOCUS & TEMPO, PIPELINE, BRAND KIT) */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black shadow-md shadow-amber-500/30">
              <Sparkles className="w-4 h-4 fill-slate-950" />
            </div>
            <span className="text-sm sm:text-base font-black tracking-tight text-white font-sans hidden sm:inline">
              AC <span className="text-amber-400">CONTENT STUDIO</span>
            </span>
          </div>

          <nav
            aria-label="Navigazione Content Studio"
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Dashboard</span>
              {todayToRecordCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                    activeTab === 'dashboard'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                  title="Contenuti da registrare"
                >
                  {todayToRecordCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onTabChange('focus')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'focus'
                  ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Focus & Tempo</span>
              {todayTop3RemainingCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                    activeTab === 'focus'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                  title="Attività Top 3 di oggi ancora aperte"
                >
                  {todayTop3RemainingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onTabChange('pipeline')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'pipeline'
                  ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Pipeline</span>
              {pipelineActiveCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                    activeTab === 'pipeline'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {pipelineActiveCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onTabChange('brand_kit')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'brand_kit'
                  ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Brand Kit</span>
            </button>
          </nav>
        </div>

        {/* PILLOLA POMODORO + AZIONI RAPIDE + RITORNO AD AC COACHING */}
        <div className="flex items-center gap-2">
          {showPomodoroPill && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-mono font-bold transition ${
                pomodoroPhase === 'work'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              }`}
            >
              <button
                type="button"
                onClick={() => onTabChange('focus')}
                className="flex items-center gap-1 cursor-pointer hover:underline"
                title="Apri Focus & Tempo"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPomodoroRunning
                      ? pomodoroPhase === 'work'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-emerald-400 animate-pulse'
                      : 'bg-slate-500'
                  }`}
                />
                <span>{formatMMSS(pomodoroRemainingSec)}</span>
              </button>
              <button
                type="button"
                onClick={onTogglePomodoro}
                className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                title={isPomodoroRunning ? 'Metti in pausa' : 'Riprendi Pomodoro'}
              >
                {isPomodoroRunning ? (
                  <Pause className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
              </button>
            </div>
          )}

          <div className="hidden xl:flex items-center gap-1.5 mr-1">
            <button
              type="button"
              onClick={onQuickNewReel}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 hover:border-sky-500/60 transition-all cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              <span>+ Reel</span>
            </button>

            <button
              type="button"
              onClick={onQuickNewCarousel}
              onMouseEnter={() => {
                void import('../contents/carousel/CarouselStudioModal');
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 hover:border-purple-500/60 transition-all cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>+ Carousel</span>
            </button>

            <button
              type="button"
              onClick={onQuickNewStory}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:border-rose-500/60 transition-all cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>+ Story</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onSwitchToCoaching}
            className="group flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 hover:border-amber-500/50 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
            title="Torna al gestionale principale AC Coaching"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-400 group-hover:-translate-x-0.5 transition-transform" />
            <span className="hidden sm:inline">Torna ad</span>
            <span className="font-bold text-amber-300">AC Coaching</span>
          </button>
        </div>
      </div>
    </header>
  );
};
