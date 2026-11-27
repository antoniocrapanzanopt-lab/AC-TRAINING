import { supabase } from '../lib/supabase';
import {
  ProductivityTask,
  DailyReview,
  ReelAudit,
  MonthlyCommunicationFocus,
  TimeQuadrant,
  AuditSectionScores,
  AuditCategory,
  CommunicationCriterionKey,
} from '../types/productivity';
import { InboxPriority } from '../types/inboxAndContent';

interface SupabaseErrorLike {
  code?: string;
  message?: string;
}

export function isSchemaMigrationMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as SupabaseErrorLike;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

async function requireCoachId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const coachId = data?.user?.id;
  if (!coachId) {
    throw new Error('Sessione non valida: effettua nuovamente il login.');
  }
  return coachId;
}

// ─── 1. TASK & 4 SERBATOI + TOP 3 ───────────────────────────────────────────

export async function getProductivityTasks(): Promise<ProductivityTask[]> {
  const { data, error } = await supabase
    .from('coach_tasks')
    .select('*')
    .order('is_completed', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return ((data || []) as ProductivityTask[]).map((row) => ({
    ...row,
    quadrant: ([1, 2, 3, 4].includes(Number(row.quadrant)) ? row.quadrant : 2) as TimeQuadrant,
    pomodoros_completed: Number(row.pomodoros_completed) || 0,
  }));
}

export interface CreateProductivityTaskInput {
  title: string;
  description?: string | null;
  priority?: InboxPriority;
  quadrant?: TimeQuadrant;
  top3_date?: string | null;
  top3_slot?: 1 | 2 | 3 | null;
  linked_content_id?: string | null;
  due_date?: string | null;
}

export async function createProductivityTask(
  input: CreateProductivityTaskInput
): Promise<ProductivityTask> {
  const coachId = await requireCoachId();
  const quadrant: TimeQuadrant = input.quadrant ?? 2;
  const defaultPriority: InboxPriority =
    quadrant === 1 ? 'urgent' : quadrant === 2 ? 'high' : quadrant === 3 ? 'medium' : 'low';

  const { data, error } = await supabase
    .from('coach_tasks')
    .insert({
      coach_id: coachId,
      title: input.title.trim(),
      description: input.description ?? null,
      priority: input.priority ?? defaultPriority,
      quadrant,
      top3_date: input.top3_date ?? null,
      top3_slot: input.top3_slot ?? null,
      linked_content_id: input.linked_content_id ?? null,
      due_date: input.due_date ?? input.top3_date ?? null,
      is_completed: false,
      pomodoros_completed: 0,
    })
    .select()
    .single();

  if (error || !data) {
    throw error || new Error('Impossibile creare la task.');
  }

  return data as ProductivityTask;
}

export type UpdateProductivityTaskPatch = Partial<
  Pick<
    ProductivityTask,
    | 'title'
    | 'description'
    | 'priority'
    | 'due_date'
    | 'is_completed'
    | 'completed_at'
    | 'quadrant'
    | 'top3_date'
    | 'top3_slot'
    | 'pomodoros_completed'
    | 'linked_content_id'
  >
>;

export async function updateProductivityTask(
  id: string,
  updates: UpdateProductivityTaskPatch
): Promise<ProductivityTask> {
  const { data, error } = await supabase
    .from('coach_tasks')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error || !data) {
    throw error || new Error('Impossibile aggiornare la task.');
  }

  return data as ProductivityTask;
}

export async function deleteProductivityTask(id: string): Promise<void> {
  const { error } = await supabase.from('coach_tasks').delete().eq('id', id);
  if (error) {
    throw error;
  }
}

// ─── 2. CHECK SERALE ────────────────────────────────────────────────────────

export async function getDailyReviews(limit = 14): Promise<DailyReview[]> {
  const { data, error } = await supabase
    .from('coach_daily_reviews')
    .select('*')
    .order('review_date', { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data || []) as DailyReview[];
}

export interface UpsertDailyReviewInput {
  review_date: string;
  completed_top3_count: number;
  planned_top3_count: number;
  pomodoros_total: number;
  day_rating: number | null;
  what_worked: string | null;
  what_to_improve: string | null;
  tomorrow_planned: boolean;
}

export async function upsertDailyReview(input: UpsertDailyReviewInput): Promise<DailyReview> {
  const coachId = await requireCoachId();

  const { data, error } = await supabase
    .from('coach_daily_reviews')
    .upsert(
      {
        coach_id: coachId,
        review_date: input.review_date,
        completed_top3_count: input.completed_top3_count,
        planned_top3_count: input.planned_top3_count,
        pomodoros_total: input.pomodoros_total,
        day_rating: input.day_rating,
        what_worked: input.what_worked?.trim() || null,
        what_to_improve: input.what_to_improve?.trim() || null,
        tomorrow_planned: input.tomorrow_planned,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'coach_id,review_date' }
    )
    .select()
    .single();

  if (error || !data) {
    throw error || new Error('Impossibile salvare il check serale.');
  }

  return data as DailyReview;
}

// ─── 3. AUDIT REEL 3-LIVELLI & FOCUS UNICO DEL MESE ─────────────────────────

export async function getReelAudits(limit = 20): Promise<ReelAudit[]> {
  const { data, error } = await supabase
    .from('coach_reel_audits')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data || []) as ReelAudit[];
}

export interface CreateReelAuditInput {
  content_id?: string | null;
  reel_title: string;
  video_scores: AuditSectionScores;
  audio_scores: AuditSectionScores;
  text_scores: AuditSectionScores;
  selected_focus_key?: CommunicationCriterionKey | null;
  selected_focus_note?: string | null;
}

export async function createReelAudit(input: CreateReelAuditInput): Promise<ReelAudit> {
  const coachId = await requireCoachId();

  const { data, error } = await supabase
    .from('coach_reel_audits')
    .insert({
      coach_id: coachId,
      content_id: input.content_id ?? null,
      reel_title: input.reel_title.trim(),
      video_scores: input.video_scores,
      audio_scores: input.audio_scores,
      text_scores: input.text_scores,
      selected_focus_key: input.selected_focus_key ?? null,
      selected_focus_note: input.selected_focus_note?.trim() || null,
    })
    .select()
    .single();

  if (error || !data) {
    throw error || new Error('Impossibile salvare l’audit del Reel.');
  }

  return data as ReelAudit;
}

export async function deleteReelAudit(id: string): Promise<void> {
  const { error } = await supabase.from('coach_reel_audits').delete().eq('id', id);
  if (error) {
    throw error;
  }
}

export async function getMonthlyFocus(monthKey: string): Promise<MonthlyCommunicationFocus | null> {
  const { data, error } = await supabase
    .from('coach_monthly_focus')
    .select('*')
    .eq('month_key', monthKey)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as MonthlyCommunicationFocus | null) ?? null;
}

export interface UpsertMonthlyFocusInput {
  month_key: string;
  category: AuditCategory;
  element_key: CommunicationCriterionKey;
  element_label: string;
  action_rule?: string | null;
  source_audit_id?: string | null;
}

export async function upsertMonthlyFocus(
  input: UpsertMonthlyFocusInput
): Promise<MonthlyCommunicationFocus> {
  const coachId = await requireCoachId();

  const { data, error } = await supabase
    .from('coach_monthly_focus')
    .upsert(
      {
        coach_id: coachId,
        month_key: input.month_key,
        category: input.category,
        element_key: input.element_key,
        element_label: input.element_label,
        action_rule: input.action_rule?.trim() || null,
        source_audit_id: input.source_audit_id ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'coach_id,month_key' }
    )
    .select()
    .single();

  if (error || !data) {
    throw error || new Error('Impossibile impostare il Focus del mese.');
  }

  return data as MonthlyCommunicationFocus;
}

export async function deleteMonthlyFocus(id: string): Promise<void> {
  const { error } = await supabase.from('coach_monthly_focus').delete().eq('id', id);
  if (error) {
    throw error;
  }
}
