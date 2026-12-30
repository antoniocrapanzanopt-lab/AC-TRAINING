import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  FileText,
  CheckCircle2,
  Play,
  Download,
  ExternalLink,
  Clock,
  X,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import {
  BroadcastType,
  BroadcastCommunication,
} from '../../types';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { getStorageItem } from '../../lib/storage';
import { useCommunications } from '../../context/CommunicationsContext';
import { useAthletes } from '../../context/AthletesContext';
import { useToast } from '../../context/ToastContext';

interface AthleteCommunicationsFeedProps {
  athleteId: string;
  hideIfEmpty?: boolean;
  autoOpenUnread?: boolean;
}

/**
 * Normalizza il nome del coach evitando che compaiano UUID o "Coach Coach"
 */
function getCleanAuthorName(rawAuthor?: string): string {
  if (!rawAuthor || !rawAuthor.trim()) return 'Coach Antonio Crapanzano';
  const trimmed = rawAuthor.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower === 'local-owner' || 
    lower.includes('local-owner') || 
    lower === 'owner' || 
    lower === 'admin' || 
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)
  ) {
    return 'Coach Antonio Crapanzano';
  }
  if (lower.startsWith('coach coach')) {
    return trimmed.replace(/^coach\s+coach\s+/i, 'Coach ');
  }
  if (lower.startsWith('coach ')) {
    return trimmed;
  }
  if (trimmed === 'Coach' || trimmed === 'Sistema') {
    return 'Coach Antonio Crapanzano';
  }
  return `Coach ${trimmed}`;
}

/**
 * Normalizza i titoli delle comunicazioni rimuovendo prefissi come "Broadcast:" o "Comunicazione:"
 */
export function normalizeTitle(t: string): string {
  if (!t) return '';
  return t.replace(/^broadcast:\s*/i, '').replace(/^comunicazione:\s*/i, '').trim().toLowerCase();
}

/**
 * Renderizza il testo formattato (gestisce grassetti, elenchi puntati, titoli e paragrafi)
 */
const FormattedMessageBody: React.FC<{ text: string }> = ({ text }) => {
  if (!text || !text.trim() || text.trim() === 'Canali: in_app') {
    return (
      <p className="text-[var(--color-text-muted)] text-xs italic">
        Comunicazione dal coach inviata tramite i canali di aggiornamento dell'app.
      </p>
    );
  }

  const lines = text.split('\n');

  return (
    <div className="space-y-3 text-[var(--color-text)] text-xs sm:text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();

        // Linea vuota -> spaziatore
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        // Titolo livello 3 / 4 (es. #### 1. ... oppure ### ...)
        if (trimmed.startsWith('####') || trimmed.startsWith('###')) {
          const titleContent = trimmed.replace(/^#+\s*/, '');
          return (
            <h5 key={idx} className="text-xs sm:text-sm font-black text-[var(--color-primary)] uppercase tracking-wider pt-2 border-b border-[var(--color-border)] pb-1">
              {titleContent}
            </h5>
          );
        }

        // Titolo livello 1 / 2
        if (trimmed.startsWith('#')) {
          const titleContent = trimmed.replace(/^#+\s*/, '');
          return (
            <h4 key={idx} className="text-sm sm:text-base font-black text-[var(--color-text)] tracking-tight pt-2 border-b border-[var(--color-border)] pb-1">
              {titleContent}
            </h4>
          );
        }

        // Elenco puntato (es. - punto o * punto)
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const itemContent = trimmed.replace(/^[-*]\s*/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] shrink-0 mt-1.5" />
              <p className="text-[var(--color-text)] text-xs sm:text-sm">
                {renderFormattedInline(itemContent)}
              </p>
            </div>
          );
        }

        // Paragrafo normale
        return (
          <p key={idx} className="text-[var(--color-text)]">
            {renderFormattedInline(line)}
          </p>
        );
      })}
    </div>
  );
};

// Helper per grassetti **testo**
function renderFormattedInline(content: string): React.ReactNode {
  const parts = content.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, pIdx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={pIdx} className="font-bold text-[var(--color-text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export const AthleteCommunicationsFeed: React.FC<AthleteCommunicationsFeedProps> = ({
  athleteId,
  hideIfEmpty = false,
  autoOpenUnread = false,
}) => {
  const { broadcasts, communications, markRecipientRead, confirmRecipientRead, recordRecipientClick } = useCommunications();
  const { timeline } = useAthletes();
  const { showSuccess } = useToast();

  const [selectedBroadcastModal, setSelectedBroadcastModal] = useState<BroadcastCommunication | null>(null);

  // Filtra i broadcast inviati o registrati su database per questo atleta
  const athleteBroadcasts = React.useMemo(() => {
    // Helper per trovare il testo reale del messaggio evitando placeholder "Canali:"
    const findRealMessage = (title: string, broadcastId?: string, fallbackDesc?: string): string => {
      const normTargetTitle = normalizeTitle(title);

      // 1. Cerca nei broadcasts confrontando sia ID che titolo normalizzato
      const bc = broadcasts.find(b => {
        if (broadcastId && b.id === broadcastId) return true;
        const normB = normalizeTitle(b.title);
        return normB === normTargetTitle || normB.includes(normTargetTitle) || normTargetTitle.includes(normB);
      });
      if (bc?.message && !bc.message.trim().startsWith('Canali:')) {
        return bc.message;
      }

      // 2. Cerca nei communications logs individuali
      const commLog = communications.find(c => {
        const normC = normalizeTitle(c.subject || '');
        return normC === normTargetTitle || normC.includes(normTargetTitle) || normTargetTitle.includes(normC);
      });
      if (commLog?.messageText && !commLog.messageText.trim().startsWith('Canali:')) {
        return commLog.messageText;
      }

      // 3. Fallback se fallbackDesc non è un placeholder tecnico
      if (fallbackDesc && !fallbackDesc.trim().startsWith('Canali:')) {
        return fallbackDesc;
      }

      // 4. Se ancora vuoto, recupera il messaggio valido dal broadcast disponibile
      const anyValid = broadcasts.find(b => b.message && !b.message.trim().startsWith('Canali:'));
      if (anyValid?.message) {
        return anyValid.message;
      }

      return '';
    };

    // Blacklist dei broadcast eliminati
    const deletedIds = getStorageItem<string[]>(STORAGE_KEYS.DELETED_BROADCAST_IDS, []);
    const deletedTitles = getStorageItem<string[]>(STORAGE_KEYS.DELETED_BROADCAST_TITLES, []).map(t => t.toLowerCase().trim());
    const deletedIdSet = new Set(deletedIds);
    const deletedTitleSet = new Set(deletedTitles);

    const isBroadcastDeleted = (id?: string, title?: string): boolean => {
      if (id && deletedIdSet.has(id)) return true;
      if (title) {
        const clean = title.replace(/^broadcast:\s*/i, '').replace(/^comunicazione:\s*/i, '').toLowerCase().trim();
        if (deletedTitleSet.has(clean) || deletedTitleSet.has(title.toLowerCase().trim())) return true;
      }
      return false;
    };

    // 1. Broadcast ufficiali inviati dal Coach
    const fromBroadcasts = broadcasts
      .filter(b => b.status === 'sent' && !isBroadcastDeleted(b.id, b.title))
      .map(b => ({
        ...b,
        title: b.title.replace(/^broadcast:\s*/i, ''),
        message: findRealMessage(b.title, b.id, b.message),
        author: getCleanAuthorName(b.author),
      }));

    // Mappa per unione evitando duplicati per titolo normalizzato
    const map = new Map<string, BroadcastCommunication>();
    
    // Inserisci i broadcast validi e attivi
    fromBroadcasts.forEach(b => {
      const key = normalizeTitle(b.title);
      map.set(key, b);
    });

    // Se broadcasts è vuoto (es. prima idratazione / offline), fallback su timeline
    if (fromBroadcasts.length === 0) {
      const myTimeline = (athleteId && timeline[athleteId]) ? timeline[athleteId] : [];
      const fromTimeline = myTimeline
        .filter(t => t.type === 'communication' && !isBroadcastDeleted(t.id, t.title) && !isBroadcastDeleted(t.metadata?.broadcastId as string, t.title))
        .map(t => {
          const cleanTitle = (t.title || '').replace(/^broadcast:\s*/i, '');
          const realMessage = findRealMessage(cleanTitle, t.metadata?.broadcastId as string, t.description);

          return {
            id: (t.metadata?.broadcastId as string) || `bc-${t.id}`,
            title: cleanTitle,
            type: (t.metadata?.broadcastType as BroadcastType) || 'update',
            status: 'sent' as const,
            sentAt: (t.metadata?.sentAt as string) || t.createdAt,
            audienceFilter: { type: 'all_active' as const },
            totalRecipientsCount: 30,
            channels: (t.metadata?.channels as any) || ['in_app'],
            message: realMessage,
            attachments: (t.metadata?.attachments as any) || [],
            cta: (t.metadata?.cta as any),
            metrics: { sent: 30, delivered: 30, read: 0, clicked: 0, confirmed: 0, replied: 0 },
            recipients: [],
            author: getCleanAuthorName(t.authorName),
            createdAt: t.createdAt,
            updatedAt: t.createdAt,
          };
        });

      fromTimeline.forEach(t => {
        const key = normalizeTitle(t.title);
        if (!map.has(key)) {
          map.set(key, t);
        }
      });
    } else {
      // Se ci sono già i broadcast ufficiali, arricchisci solo i messaggi se mancanti
      const myTimeline = (athleteId && timeline[athleteId]) ? timeline[athleteId] : [];
      myTimeline.forEach(t => {
        const key = normalizeTitle(t.title || '');
        if (map.has(key)) {
          const existing = map.get(key)!;
          if ((!existing.message || existing.message.trim().startsWith('Canali:')) && t.description && !t.description.startsWith('Canali:')) {
            map.set(key, { ...existing, message: t.description });
          }
        }
      });
    }

    return Array.from(map.values())
      .filter(b => !isBroadcastDeleted(b.id, b.title))
      .sort((a, b) => new Date(b.sentAt || b.createdAt).getTime() - new Date(a.sentAt || a.createdAt).getTime());
  }, [broadcasts, communications, athleteId, timeline]);

  // Segna automaticamente le comunicazioni come lette quando l'atleta accede al feed
  React.useEffect(() => {
    if (!athleteId || athleteBroadcasts.length === 0) return;
    athleteBroadcasts.forEach(b => {
      markRecipientRead(b.id, athleteId);
    });
  }, [athleteId, athleteBroadcasts, markRecipientRead]);

  // Apertura automatica finestra per il primo annuncio non ancora visionato
  React.useEffect(() => {
    if (!autoOpenUnread || athleteBroadcasts.length === 0) return;
    const unconfirmed = athleteBroadcasts.find(b => {
      try {
        const hasSeenModal = localStorage.getItem(`athlete_seen_popup_${b.id}`);
        if (hasSeenModal === 'true') return false;
      } catch (_) {}
      const recipientStatus = b.recipients?.find(r => r.athleteId === athleteId);
      return recipientStatus?.status !== 'confirmed';
    });

    if (unconfirmed) {
      setSelectedBroadcastModal(unconfirmed);
    }
  }, [autoOpenUnread, athleteBroadcasts, athleteId]);

  if (athleteBroadcasts.length === 0) {
    if (hideIfEmpty) return null;
    return (
      <div className="p-5 rounded-2xl bg-[var(--color-panel)] border border-[var(--color-panel-border)] shadow-xl text-center space-y-2">
        <Sparkles className="w-6 h-6 text-[var(--color-primary)]/50 mx-auto" />
        <h4 className="text-xs font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Comunicazioni & Avvisi</h4>
        <p className="text-xs text-[var(--color-text-muted)]">Nessuna nuova comunicazione o avviso pubblicato dal coach al momento.</p>
      </div>
    );
  }

  const handleCloseModal = () => {
    if (selectedBroadcastModal) {
      try {
        localStorage.setItem(`athlete_seen_popup_${selectedBroadcastModal.id}`, 'true');
      } catch (_) {}
    }
    setSelectedBroadcastModal(null);
  };

  const handleConfirm = (broadcastId: string, title: string) => {
    confirmRecipientRead(broadcastId, athleteId);
    try {
      localStorage.setItem(`athlete_seen_popup_${broadcastId}`, 'true');
    } catch (_) {}
    showSuccess('Presa Visione Registrata', `Hai confermato la lettura di "${title}".`);
  };

  const handleCtaClick = (broadcast: BroadcastCommunication) => {
    recordRecipientClick(broadcast.id, athleteId);
    if (broadcast.cta?.requireConfirmation || broadcast.cta?.type === 'confirm_read') {
      handleConfirm(broadcast.id, broadcast.title);
    }
  };

  return (
    <div className="space-y-3.5 animate-in fade-in duration-200">
      <div className="space-y-3">
        {athleteBroadcasts.map((b) => {
          const recipientStatus = b.recipients?.find(r => r.athleteId === athleteId);
          const isConfirmed = recipientStatus?.status === 'confirmed';
          const isRead = recipientStatus?.status === 'read' || isConfirmed;
          const isUnread = !isRead;

          // Estrai anteprima messaggio pulita (aggiunge ellissi solo se troncato)
          const rawClean = b.message
            ? b.message.replace(/^#+\s+/gm, '').replace(/[#*_`]/g, '').replace(/\s+/g, ' ').trim()
            : '';
          const cleanSnippet = rawClean.length > 140 ? `${rawClean.slice(0, 140).trim()}…` : rawClean;

          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBroadcastModal(b)}
              className={`w-full text-left p-4 sm:p-5 rounded-3xl bg-[var(--color-panel)] border transition-all duration-200 cursor-pointer group relative overflow-hidden shadow-md active:scale-[0.995] ${
                isUnread
                  ? 'border-cyan-400/40 hover:border-cyan-400/70'
                  : 'border-[var(--color-panel-border)] hover:border-cyan-400/40'
              }`}
            >
              {/* Barra accent laterale per i non letti */}
              {isUnread && (
                <>
                  <div className="absolute left-0 top-4 bottom-4 w-[3px] rounded-r-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.65)]" />
                  <div className="hidden dark:block pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-cyan-400/[0.07] blur-2xl" />
                </>
              )}

              <div className={`space-y-3 relative ${isUnread ? 'pl-1.5' : ''}`}>
                {/* Riga meta compatta: avatar + autore + data */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="force-dark w-7 h-7 rounded-full bg-zinc-950 border border-amber-400/60 flex items-center justify-center text-[10px] font-black text-amber-400 shrink-0">
                      AC
                    </div>
                    <span className="text-xs font-bold text-[var(--color-text)] truncate">
                      {getCleanAuthorName(b.author)}
                    </span>
                    {isUnread && (
                      <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)] shrink-0" title="Non letto" />
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)] font-medium shrink-0 font-mono">
                    <Clock className="w-3 h-3 opacity-70" />
                    {new Date(b.sentAt || b.createdAt).toLocaleDateString('it-IT', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                {/* Titolo e Anteprima ariosi (senza righe interne) */}
                <div className="space-y-1.5">
                  <h4 className="text-base sm:text-lg font-black text-[var(--color-text)] group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors tracking-tight leading-snug line-clamp-2">
                    {b.title}
                  </h4>
                  {cleanSnippet && (
                    <p className="text-xs sm:text-[13px] text-[var(--color-text-muted)] line-clamp-2 leading-relaxed">
                      {cleanSnippet}
                    </p>
                  )}
                </div>

                {/* Footer elegante con pill CTA */}
                <div className="pt-1 flex items-center justify-between gap-2">
                  <div>
                    {isConfirmed ? (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/25">
                        <CheckCircle2 className="w-3 h-3" /> Visionato
                      </span>
                    ) : isUnread ? (
                      <span className="text-[10px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-300 inline-flex items-center gap-1 bg-cyan-400/10 px-2.5 py-1 rounded-full border border-cyan-400/30">
                        Nuovo
                      </span>
                    ) : null}
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--color-surface-strong)] group-hover:bg-cyan-400/15 border border-[var(--color-border)] group-hover:border-cyan-400/40 text-xs font-bold text-[var(--color-text)] group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-all shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Leggi</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* MODAL / FINESTRA DI LETTURA COMUNICAZIONE DEDICATA                 */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {selectedBroadcastModal && (() => {
        const activeModalBroadcast = 
          athleteBroadcasts.find(b => b.id === selectedBroadcastModal.id || normalizeTitle(b.title) === normalizeTitle(selectedBroadcastModal.title)) || 
          selectedBroadcastModal;

        return createPortal(
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
            <div className="bg-[var(--color-surface)] border-2 border-[var(--color-primary)]/40 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
              
              {/* Header Finestra */}
              <div className="p-4 sm:p-5 border-b border-[var(--color-border)] bg-[var(--color-surface-strong)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/30 flex items-center justify-center text-[var(--color-primary)] shrink-0 shadow-md">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-primary)] block">
                      Comunicazione dal Coach
                    </span>
                    <span className="text-xs font-bold text-[var(--color-text)] truncate block">
                      {getCleanAuthorName(activeModalBroadcast.author)} • {new Date(activeModalBroadcast.sentAt || activeModalBroadcast.createdAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="p-2 rounded-xl bg-[var(--color-panel)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer shrink-0 border border-[var(--color-border)]"
                  title="Chiudi"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Contenuto Scrollabile dell'Annuncio */}
              <div className="p-5 sm:p-7 overflow-y-auto space-y-5 flex-1">
                {/* Titolo Grande */}
                <h3 className="text-lg sm:text-xl font-black text-[var(--color-text)] leading-snug tracking-tight">
                  {activeModalBroadcast.title}
                </h3>

                {/* Corpo del Testo Formattato */}
                <div className="p-5 sm:p-6 rounded-2xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] shadow-inner">
                  <FormattedMessageBody text={activeModalBroadcast.message} />
                </div>

                {/* Allegati Video / PDF / Link */}
                {activeModalBroadcast.attachments && activeModalBroadcast.attachments.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
                    <span className="text-xs font-black uppercase tracking-wider text-[var(--color-text-muted)] block">
                      Allegati e Risorse del Coach:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeModalBroadcast.attachments.map(att => {
                        if (att.type === 'video') {
                          return (
                            <a
                              key={att.id}
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleCtaClick(activeModalBroadcast)}
                              className="p-3.5 rounded-2xl bg-purple-950/40 border border-purple-800/50 text-purple-200 text-xs font-bold hover:bg-purple-900/50 transition-all flex items-center justify-between shadow-md"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <Play className="w-4 h-4 text-purple-400 fill-current shrink-0" />
                                <span className="truncate">{att.title || 'Guarda Video'}</span>
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                            </a>
                          );
                        }
                        if (att.type === 'document') {
                          return (
                            <a
                              key={att.id}
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleCtaClick(activeModalBroadcast)}
                              className="p-3.5 rounded-2xl bg-blue-950/40 border border-blue-800/50 text-blue-200 text-xs font-bold hover:bg-blue-900/50 transition-all flex items-center justify-between shadow-md"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                                <span className="truncate">{att.title || 'Scarica Documento'}</span>
                              </span>
                              <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            </a>
                          );
                        }
                        return (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleCtaClick(activeModalBroadcast)}
                            className="p-3.5 rounded-2xl bg-[var(--color-surface-strong)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-bold hover:border-[var(--color-primary)]/50 transition-all flex items-center justify-between shadow-md"
                          >
                            <span className="truncate">{att.title || 'Apri Risorsa'}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Finestra con Azioni */}
              <div className="p-4 sm:p-5 border-t border-[var(--color-border)] bg-[var(--color-surface-strong)] flex items-center justify-end shrink-0">
                {/* Pulsante CTA / Conferma */}
                {activeModalBroadcast.cta && activeModalBroadcast.cta.type !== 'none' ? (
                  activeModalBroadcast.cta.type === 'confirm_read' || activeModalBroadcast.cta.requireConfirmation ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleConfirm(activeModalBroadcast.id, activeModalBroadcast.title);
                        setSelectedBroadcastModal(null);
                      }}
                      className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{activeModalBroadcast.cta.label || 'Ho Letto e Preso Visione'}</span>
                    </button>
                  ) : (
                    <a
                      href={activeModalBroadcast.cta.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        handleCtaClick(activeModalBroadcast);
                        setSelectedBroadcastModal(null);
                      }}
                      className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-amber-500/20 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>{activeModalBroadcast.cta.label || 'Apri Risorsa'}</span>
                    </a>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      handleConfirm(activeModalBroadcast.id, activeModalBroadcast.title);
                      setSelectedBroadcastModal(null);
                    }}
                    className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-amber-500/20 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Ho Letto e Preso Visione</span>
                  </button>
                )}
              </div>

            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
};
