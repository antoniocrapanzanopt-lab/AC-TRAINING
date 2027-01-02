import React, { useState, useRef, useEffect } from 'react';
import { Menu, X, ChevronDown, LogOut, Settings as SettingsIcon, Camera, Eye } from 'lucide-react';
import { NavigationTab } from '../../types';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useAthletes } from '../../context/AthletesContext';
import { useCoachPreview } from '../../context/CoachPreviewContext';
import { useToast } from '../../context/ToastContext';
import { LogoUploadModal } from './LogoUploadModal';
import { NotificationBell } from '../notifications/NotificationBell';
import { NotificationsPanel } from '../notifications/NotificationsPanel';

interface HeaderProps {
  activeTab: NavigationTab;
  onTabChange: (tab: NavigationTab) => void;
  onMobileMenuToggle: () => void;
  isMobileMenuOpen: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onTabChange,
  onMobileMenuToggle,
  isMobileMenuOpen,
}) => {
  const { ownerProfile } = useApp();
  const { user, logout } = useAuth();
  const { athletes } = useAthletes();
  const { canUseCoachPreview, enterPreview } = useCoachPreview();
  const { showInfo } = useToast();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotificationsPanelOpen, setIsNotificationsPanelOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notificationsBellRef = useRef<HTMLDivElement>(null);

  const [customLogo, setCustomLogo] = useState<string | null>(() => localStorage.getItem('builder_custom_logo'));
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);

  useEffect(() => {
    const handleLogoUpdate = () => {
      setCustomLogo(localStorage.getItem('builder_custom_logo'));
    };
    window.addEventListener('app_logo_updated', handleLogoUpdate);
    return () => window.removeEventListener('app_logo_updated', handleLogoUpdate);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setIsUserMenuOpen(false);
    showInfo('Disconnessione effettuata', 'Tornato alla pagina di accesso demo.');
  };

  const displayName = ownerProfile?.fullName || user?.name || 'Coach';
  const displayInitials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'AC';

  return (
    <>
      <header className="bg-[var(--color-surface)]/90 backdrop-blur-xl border-b border-slate-800/40 px-4 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between sticky top-0 z-30">
        {/* Sinistra: Menu Mobile Toggle + Logo + Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onMobileMenuToggle}
            className="lg:hidden p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
            aria-label="Apri menu principale"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5 text-[var(--color-primary)]" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsLogoModalOpen(true)}
              className="relative group w-10 h-10 rounded-full bg-zinc-950 border-2 border-amber-400/70 hover:border-amber-400 flex items-center justify-center shrink-0 overflow-hidden transition-all shadow-md shadow-amber-500/10 cursor-pointer"
              title="Clicca per personalizzare il Logo"
            >
              <img 
                src={customLogo || '/ac-logo-transparent.png'} 
                alt="Logo AC COACHING" 
                className="w-full h-full object-contain scale-105" 
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Camera className="w-4 h-4 text-amber-400" />
              </div>
            </button>

            <div className="min-w-0">
              <div className="flex items-center">
                <span className="text-base sm:text-lg font-black tracking-tight text-white uppercase leading-none">
                  <span className="text-[var(--color-primary)]">AC</span> Coaching
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-[0.16em] mt-1 leading-none">
                High Performance
              </p>
            </div>
          </div>
        </div>

      {/* Destra: Campanella Notifiche + Menu Utente */}
      <div className="flex items-center gap-2.5 shrink-0">

        {/* Campanella Notifiche */}
        {(user?.role === 'owner' || user?.role === 'coach') && (
          <div className="relative" ref={notificationsBellRef}>
            <NotificationBell
              isOpen={isNotificationsPanelOpen}
              onClick={() => {
                setIsNotificationsPanelOpen((p) => !p);
                setIsUserMenuOpen(false);
              }}
            />
            <NotificationsPanel
              isOpen={isNotificationsPanelOpen}
              onClose={() => setIsNotificationsPanelOpen(false)}
              onNavigateToAll={() => onTabChange('notifiche')}
              onNavigateTab={onTabChange}
            />
          </div>
        )}

      <div className="relative" ref={userMenuRef}>
        <button
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-slate-900/70 border border-slate-800 hover:border-slate-700 hover:bg-slate-900 transition-all text-left cursor-pointer shadow-sm"
        >
          <div className="w-8 h-8 rounded-full bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/40 flex items-center justify-center shrink-0 text-[11px] font-black text-[var(--color-primary)]">
            {displayInitials}
          </div>
          <div className="hidden sm:block text-left pr-0.5">
            <p className="text-xs font-bold text-white leading-tight truncate max-w-[160px]">
              {displayName}
            </p>
            <p className="text-[10px] text-slate-400 capitalize leading-tight">{user?.role || 'owner'}</p>
          </div>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${isUserMenuOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Dropdown Menu Utente */}
        {isUserMenuOpen && (
          <div className="absolute right-0 mt-2 w-56 bg-[var(--color-panel)] border border-[var(--color-panel-border)] rounded-xl shadow-2xl p-1.5 z-40 animate-in fade-in slide-in-from-top-2">
            <div className="px-3 py-2 border-b border-[var(--color-panel-border)] mb-1">
              <p className="text-xs font-bold text-white">{user?.name || ownerProfile?.fullName}</p>
              <p className="text-[11px] text-slate-400 truncate">{user?.email || ownerProfile?.email}</p>
            </div>
            {canUseCoachPreview && (
              <button
                type="button"
                onClick={() => {
                  const defaultAthlete =
                    athletes.find((a) => a.status === 'active') || athletes[0];
                  setIsUserMenuOpen(false);
                  if (!defaultAthlete) {
                    showInfo('Nessun atleta presente', 'Aggiungi almeno un atleta per aprire l’anteprima.');
                    return;
                  }
                  enterPreview(defaultAthlete.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-amber-300 hover:bg-amber-500/15 transition-colors mb-1 cursor-pointer"
              >
                <Eye className="w-4 h-4 text-amber-400" />
                <span>Anteprima Portale Atleta</span>
              </button>
            )}
            <button
              onClick={() => {
                onTabChange('impostazioni');
                setIsUserMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <SettingsIcon className="w-4 h-4 text-[var(--color-primary)]" />
              <span>Impostazioni Profilo</span>
            </button>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-950/40 transition-colors mt-1"
            >
              <LogOut className="w-4 h-4 text-red-400" />
              <span>Esci dalla sessione</span>
            </button>
          </div>
        )}
      </div>

      </div> {/* fine flex destra */}
    </header>
    <LogoUploadModal
      isOpen={isLogoModalOpen}
      onClose={() => setIsLogoModalOpen(false)}
      currentLogo={customLogo}
      onLogoUpdated={(newLogo) => setCustomLogo(newLogo)}
    />
  </>
  );
};
