import React, { useEffect } from 'react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  TrendingUp,
  Megaphone,
  User,
  Trophy,
  Play,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export type AthletePortalTab = 'home' | 'progress' | 'messages' | 'profile';

export type TourPhase =
  | 'welcome'
  | 'rank'
  | 'schedule'
  | 'progress'
  | 'messages'
  | 'profile';

interface AthleteInteractiveTourProps {
  isOpen: boolean;
  phase: TourPhase;
  onPhaseChange: (phase: TourPhase) => void;
  onStartWorkoutSimulation: () => void;
  onClose: () => void;
  onSelectTab: (tab: AthletePortalTab) => void;
}

const PHASE_ORDER: TourPhase[] = [
  'welcome',
  'rank',
  'schedule',
  'progress',
  'messages',
  'profile',
];

export const AthleteInteractiveTour: React.FC<AthleteInteractiveTourProps> = ({
  isOpen,
  phase,
  onPhaseChange,
  onStartWorkoutSimulation,
  onClose,
  onSelectTab,
}) => {
  const { effectiveTheme } = useTheme();
  const isDark = effectiveTheme === 'dark';

  // Sincronizza la tab reale sottostante durante il tour
  useEffect(() => {
    if (!isOpen) return;
    if (phase === 'welcome' || phase === 'rank' || phase === 'schedule') {
      onSelectTab('home');
    } else if (phase === 'progress') {
      onSelectTab('progress');
    } else if (phase === 'messages') {
      onSelectTab('messages');
    } else if (phase === 'profile') {
      onSelectTab('profile');
    }
  }, [isOpen, phase, onSelectTab]);

  // Chiusura con Esc
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSelectTab('home');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, onSelectTab]);

  if (!isOpen) return null;

  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const mutedColor = isDark ? '#94a3b8' : '#475569';
  const currentIdx = PHASE_ORDER.indexOf(phase);
  const progressPct = Math.round(((currentIdx + 1) / PHASE_ORDER.length) * 100);

  const handleClose = () => {
    onSelectTab('home');
    onClose();
  };

  const stepMeta: Record<
    TourPhase,
    {
      badge: string;
      title: string;
      description: string;
      bullets: string[];
      accent: string;
      icon: React.FC<{ className?: string }>;
      ctaLabel: string;
      onNext: () => void;
      prevPhase: TourPhase | null;
    }
  > = {
    welcome: {
      badge: '1 · Benvenuto',
      title: 'Tour guidato del Portale',
      description:
        'Ti accompagno tra le sezioni reali dell’app e poi apriamo il vero schermone allenamento in modalità prova (zero dati salvati).',
      bullets: [
        'In basso trovi: Oggi, Progressi, Avvisi e Profilo.',
        'In alto trovi sempre Guida e il cambio tema Chiaro / Scuro.',
      ],
      accent: '#22d3ee',
      icon: Play,
      ctaLabel: 'Avanti',
      onNext: () => onPhaseChange('rank'),
      prevPhase: null,
    },
    rank: {
      badge: '2 · Oggi · Rango 0–150',
      title: 'Stemma, Punteggio & Badge',
      description:
        'La card qui sopra mostra il tuo rango attuale e il punteggio totale su 150.',
      bullets: [
        '0–100: Aderenza ultimi 28 gg (Sedute 40%, Serie reali 30%, RPE/Note 20%, Check-in 10%).',
        '+0–50: Bonus permanenti dai 29 Badge di Sblocco (Ranghi Prestige 101–150).',
      ],
      accent: '#facc15',
      icon: Trophy,
      ctaLabel: 'Avanti',
      onNext: () => onPhaseChange('schedule'),
      prevPhase: 'welcome',
    },
    schedule: {
      badge: '3 · Oggi · Prova Reale',
      title: 'Apri la vera compilazione scheda',
      description:
        'Premi il pulsante qui sotto per aprire esattamente la schermata che userai in palestra (in modalità simulazione sicura).',
      bullets: [
        'Prova a compilare kg, ripetizioni, note, timer di recupero e questionario RPE finale.',
        'Quando chiudi o termini la prova, continuiamo subito su Progressi, Avvisi e Profilo.',
      ],
      accent: '#10b981',
      icon: Calendar,
      ctaLabel: 'Apri Scheda di Prova',
      onNext: onStartWorkoutSimulation,
      prevPhase: 'rank',
    },
    progress: {
      badge: '4 · Sezione Progressi',
      title: 'Peso, Circonferenze & 1RM',
      description:
        'Sei nella vera schermata Progressi: da qui registri l’evoluzione fisica e di forza.',
      bullets: [
        'Peso ≥ 3×/sett. sblocca i badge Peso Costante (1–3–6–12 mesi).',
        'Circonferenze (vita o fianchi) ogni mese sbloccano i badge Circonferenze.',
        'Foto progresso e record 1RM tracciano i tuoi miglioramenti nel tempo.',
      ],
      accent: '#34d399',
      icon: TrendingUp,
      ctaLabel: 'Avanti',
      onNext: () => onPhaseChange('messages'),
      prevPhase: 'schedule',
    },
    messages: {
      badge: '5 · Sezione Avvisi',
      title: 'Comunicazioni ufficiali del Coach',
      description:
        'Quando arriva un avviso importante, questa sezione si illumina in ciano e compare un popup all’apertura dell’app.',
      bullets: [
        'Controllala quando vedi il numero ciano sulla barra in basso.',
      ],
      accent: '#22d3ee',
      icon: Megaphone,
      ctaLabel: 'Avanti',
      onNext: () => onPhaseChange('profile'),
      prevPhase: 'progress',
    },
    profile: {
      badge: '6 · Sezione Profilo · Fine',
      title: 'Dati, Certificato & Tutto pronto!',
      description:
        'Qui trovi i tuoi dati anagrafici, lo stato del certificato medico e i documenti firmati.',
      bullets: [
        'Hai completato il tour. Buon allenamento!',
      ],
      accent: '#f59e0b',
      icon: User,
      ctaLabel: 'Inizia ad allenarti',
      onNext: handleClose,
      prevPhase: 'messages',
    },
  };

  const active = stepMeta[phase];
  const Icon = active.icon;

  return (
    <div
      className="fixed inset-x-0 bottom-[max(5.8rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] z-[92] px-3 sm:px-4 flex justify-center pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-200"
      role="dialog"
      aria-modal="false"
      aria-label="Tour interattivo del Portale Atleta"
    >
      <div
        style={{
          backgroundColor: isDark ? 'rgba(2, 6, 23, 0.96)' : 'rgba(255, 255, 255, 0.98)',
          borderColor: active.accent,
          boxShadow: isDark
            ? `0 18px 48px rgba(0,0,0,0.72), 0 0 28px ${active.accent}33`
            : `0 18px 42px rgba(15,23,42,0.2), 0 0 20px ${active.accent}24`,
          color: titleColor,
        }}
        className="w-full max-w-lg rounded-3xl border-2 backdrop-blur-xl overflow-hidden pointer-events-auto"
      >
        <div
          style={{ backgroundColor: isDark ? '#0f172a' : '#e2e8f0' }}
          className="h-1.5 w-full overflow-hidden"
        >
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: active.accent }}
          />
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                style={{
                  backgroundColor: `${active.accent}22`,
                  borderColor: `${active.accent}66`,
                  color: isDark ? active.accent : '#0f172a',
                }}
                className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5"
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span
                  style={{
                    backgroundColor: `${active.accent}20`,
                    color: isDark ? active.accent : '#0f172a',
                  }}
                  className="inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider"
                >
                  {active.badge}
                </span>
                <h3 style={{ color: titleColor }} className="text-sm sm:text-base font-black tracking-tight mt-0.5">
                  {active.title}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi tour"
              style={{
                backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                borderColor: isDark ? '#334155' : '#cbd5e1',
                color: isDark ? '#e2e8f0' : '#334155',
              }}
              className="p-1.5 rounded-xl border cursor-pointer shrink-0 hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p style={{ color: mutedColor }} className="text-xs leading-relaxed">
            {active.description}
          </p>

          <ul className="space-y-1.5">
            {active.bullets.map((b, i) => (
              <li
                key={i}
                style={{ color: isDark ? '#cbd5e1' : '#334155' }}
                className="text-[11px] leading-snug flex items-start gap-2"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: active.accent }} />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          <div
            style={{ borderColor: isDark ? '#1e293b' : '#e2e8f0' }}
            className="flex items-center justify-between gap-2 pt-2 border-t"
          >
            <button
              type="button"
              onClick={handleClose}
              style={{ color: mutedColor }}
              className="text-[11px] font-bold px-2 py-1.5 rounded-xl hover:opacity-80 cursor-pointer"
            >
              Salta
            </button>

            <div className="flex items-center gap-2">
              {active.prevPhase && (
                <button
                  type="button"
                  onClick={() => onPhaseChange(active.prevPhase!)}
                  style={{
                    backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                    color: titleColor,
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Indietro
                </button>
              )}

              <button
                type="button"
                onClick={active.onNext}
                style={{ backgroundColor: active.accent, color: '#020617' }}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-black cursor-pointer active:scale-95 transition-transform shadow-sm"
              >
                <span>{active.ctaLabel}</span>
                {phase !== 'profile' && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
