import { supabase } from '../lib/supabase';

export type SecurityAuditAction =
  | 'athlete_suspended'
  | 'athlete_deleted'
  | 'medical_cert_viewed'
  | 'contract_pdf_viewed'
  | 'payment_updated'
  | 'payment_deleted'
  | 'data_exported'
  | 'workout_target_updated';

export interface SecurityAuditInput {
  action: SecurityAuditAction;
  entityType: 'athlete' | 'document' | 'payment' | 'workout' | 'export';
  entityId?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Registra un evento di sicurezza append-only su Supabase (security_audit_logs).
 * NON passare mai token, secret, password o payload sanitari completi in metadata.
 * Non blocca il flusso UI in caso di errore o se la migration non è ancora stata applicata.
 */
export async function logSecurityAuditEvent(input: SecurityAuditInput): Promise<void> {
  try {
    const { data: userData, error: authErr } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (authErr || !userId) return;

    const { error } = await supabase.from('security_audit_logs').insert({
      actor_user_id: userId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      metadata: input.metadata ?? {},
    });

    if (error && error.code !== '42P01') {
      // Silenzioso se la tabella non esiste ancora; nessun dato sensibile nei log console.
      console.warn('[auditLogService] Audit event non registrato:', error.code || 'unknown');
    }
  } catch {
    // Non deve mai interrompere l'operazione principale.
  }
}
