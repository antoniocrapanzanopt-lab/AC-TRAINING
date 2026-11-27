import { InboxPriority } from './inboxAndContent';

export type TimeQuadrant = 1 | 2 | 3 | 4;

export interface QuadrantMeta {
  id: TimeQuadrant;
  title: string;
  subtitle: string;
  actionTag: string;
  examples: string[];
  accentText: string;
  badgeClass: string;
  borderClass: string;
  headerBgClass: string;
}

export const QUADRANT_META: Record<TimeQuadrant, QuadrantMeta> = {
  1: {
    id: 1,
    title: 'Serbatoio 1',
    subtitle: 'Importante & Urgente',
    actionTag: 'Azione Immediata',
    examples: [
      'Scadenze con deadline ravvicinata',
      'Problemi urgenti di atleti o lavoro',
      'Decisioni immediate ad alto impatto',
    ],
    accentText: 'text-rose-300',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    borderClass: 'border-rose-500/35',
    headerBgClass: 'from-rose-500/15 to-transparent',
  },
  2: {
    id: 2,
    title: 'Serbatoio 2',
    subtitle: 'Importante & Non Urgente',
    actionTag: 'Crescita',
    examples: [
      'Pianificazione strategica & obiettivi',
      'Creazione contenuti di valore',
      'Formazione, allenamento & relazioni chiave',
    ],
    accentText: 'text-amber-300',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    borderClass: 'border-amber-500/40',
    headerBgClass: 'from-amber-500/15 to-transparent',
  },
  3: {
    id: 3,
    title: 'Serbatoio 3',
    subtitle: 'Non Importante & Urgente',
    actionTag: 'Delegare / Limitare',
    examples: [
      'Interruzioni e distrazioni',
      'Richieste non strategiche',
      'Messaggi / email non prioritari',
    ],
    accentText: 'text-sky-300',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    borderClass: 'border-slate-700/90',
    headerBgClass: 'from-sky-500/10 to-transparent',
  },
  4: {
    id: 4,
    title: 'Serbatoio 4',
    subtitle: 'Non Importante & Non Urgente',
    actionTag: 'Eliminare',
    examples: [
      'Scroll infinito sui social',
      'Attività che non portano valore',
      'Perfezionismo senza risultato',
    ],
    accentText: 'text-slate-400',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    borderClass: 'border-slate-800',
    headerBgClass: 'from-slate-800/40 to-transparent',
  },
};

export interface ProductivityTask {
  id: string;
  coach_id: string;
  origin_inbox_id?: string | null;
  related_athlete_id?: string | null;
  title: string;
  description?: string | null;
  priority: InboxPriority;
  due_date?: string | null;
  is_completed: boolean;
  completed_at?: string | null;
  quadrant: TimeQuadrant;
  top3_date?: string | null;
  top3_slot?: 1 | 2 | 3 | null;
  pomodoros_completed: number;
  linked_content_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyReview {
  id: string;
  coach_id: string;
  review_date: string;
  completed_top3_count: number;
  planned_top3_count: number;
  pomodoros_total: number;
  day_rating?: number | null;
  what_worked?: string | null;
  what_to_improve?: string | null;
  tomorrow_planned: boolean;
  created_at: string;
  updated_at: string;
}

export type AuditCategory = 'video' | 'audio' | 'text';
export type CriterionRating = 'ok' | 'improve' | 'priority';

export type CommunicationCriterionKey =
  | 'image_quality'
  | 'framing'
  | 'visual_rhythm'
  | 'visual_hook'
  | 'voice_clarity'
  | 'volume_tone'
  | 'speaking_pace'
  | 'audio_engagement'
  | 'message_clarity'
  | 'text_structure'
  | 'call_to_action'
  | 'readability';

export interface CommunicationCriterionMeta {
  key: CommunicationCriterionKey;
  category: AuditCategory;
  label: string;
  hint: string;
}

export const COMMUNICATION_CRITERIA: CommunicationCriterionMeta[] = [
  // Solo Video
  {
    key: 'image_quality',
    category: 'video',
    label: 'Qualità immagini',
    hint: 'Luce pulita, nitidezza, lente pulita, esposizione costante',
  },
  {
    key: 'framing',
    category: 'video',
    label: 'Inquadrature',
    hint: 'Posizione camera, distanza corretta, regola dei terzi',
  },
  {
    key: 'visual_rhythm',
    category: 'video',
    label: 'Ritmo visivo',
    hint: 'Tagli dinamici, cambi piano / B-roll, zero tempi morti',
  },
  {
    key: 'visual_hook',
    category: 'video',
    label: 'Hook visivo',
    hint: 'Impatto immediato nei primi 2–3 secondi senza audio',
  },
  // Solo Audio
  {
    key: 'voice_clarity',
    category: 'audio',
    label: 'Chiarezza voce',
    hint: 'Dizione, assenza di riverbero o rumori di fondo',
  },
  {
    key: 'volume_tone',
    category: 'audio',
    label: 'Volume e tono',
    hint: 'Energia vocale, intonazione non piatta, sicurezza',
  },
  {
    key: 'speaking_pace',
    category: 'audio',
    label: 'Ritmo parlato',
    hint: 'Pause intenzionali, cadenza fluida e comprensibile',
  },
  {
    key: 'audio_engagement',
    category: 'audio',
    label: 'Coinvolgimento',
    hint: 'Capacità di tenere l’attenzione solo ascoltando a schermo spento',
  },
  // Solo Testo
  {
    key: 'message_clarity',
    category: 'text',
    label: 'Chiarezza messaggio',
    hint: 'Un solo concetto centrale espresso in modo diretto',
  },
  {
    key: 'text_structure',
    category: 'text',
    label: 'Struttura testo',
    hint: 'Hook → Problema → Soluzione → Chiusura logica',
  },
  {
    key: 'call_to_action',
    category: 'text',
    label: 'Call to action',
    hint: 'Invito finale chiaro e coerente col contenuto',
  },
  {
    key: 'readability',
    category: 'text',
    label: 'Leggibilità',
    hint: 'Sottotitoli/testi in schermo grandi, brevi e ben contrastati',
  },
];

export type AuditSectionScores = Partial<Record<CommunicationCriterionKey, CriterionRating>> & {
  notes?: string;
};

export interface ReelAudit {
  id: string;
  coach_id: string;
  content_id?: string | null;
  reel_title: string;
  video_scores: AuditSectionScores;
  audio_scores: AuditSectionScores;
  text_scores: AuditSectionScores;
  selected_focus_key?: CommunicationCriterionKey | null;
  selected_focus_note?: string | null;
  created_at: string;
}

export interface MonthlyCommunicationFocus {
  id: string;
  coach_id: string;
  month_key: string;
  category: AuditCategory;
  element_key: CommunicationCriterionKey;
  element_label: string;
  action_rule?: string | null;
  source_audit_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type PomodoroPhase = 'work' | 'break';

export interface PomodoroTarget {
  type: 'task' | 'content';
  id: string;
  title: string;
}

/**
 * Restituisce la data locale formattata YYYY-MM-DD (evita slittamenti di fuso orario UTC).
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTomorrowDateKey(): string {
  const next = new Date();
  next.setDate(next.getDate() + 1);
  return getLocalDateKey(next);
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

const ITALIAN_MONTHS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

export function formatItalianMonth(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const idx = Number(monthStr) - 1;
  const label = ITALIAN_MONTHS[idx] || monthKey;
  return `${label} ${yearStr || ''}`.trim();
}
