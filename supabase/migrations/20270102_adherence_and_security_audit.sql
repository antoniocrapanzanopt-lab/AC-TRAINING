-- Migration: 20270102_adherence_and_security_audit.sql
-- Scopo:
--   1) Aggiunge target_sessions_per_week su public.athlete_assigned_workouts
--      per supportare le split multi-giorno a rotazione (es. 6 gg svolti 3-4x/sett).
--   2) Crea il registro append-only public.security_audit_logs (lettura solo Coach MFA AAL2).
-- Sicura, versionata e completamente idempotente.

-- ============================================================================
-- 1) FREQUENZA TARGET SETTIMANALE
-- ============================================================================
ALTER TABLE public.athlete_assigned_workouts
ADD COLUMN IF NOT EXISTS target_sessions_per_week INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'athlete_assigned_workouts_target_sessions_per_week_check'
      AND conrelid = 'public.athlete_assigned_workouts'::regclass
  ) THEN
    ALTER TABLE public.athlete_assigned_workouts
    ADD CONSTRAINT athlete_assigned_workouts_target_sessions_per_week_check
    CHECK (
      target_sessions_per_week IS NULL
      OR (target_sessions_per_week >= 1 AND target_sessions_per_week <= 7)
    );
  END IF;
END $$;

COMMENT ON COLUMN public.athlete_assigned_workouts.target_sessions_per_week IS
  'Numero obiettivo di sedute a settimana per questo atleta (1-7). Utile per split da 5-6 giorni svolte a rotazione 3-4 volte/settimana.';

-- ============================================================================
-- 2) REGISTRO AUDIT DI SICUREZZA (append-only, lettura solo Coach MFA AAL2)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_created_at
    ON public.security_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_audit_logs_actor
    ON public.security_audit_logs(actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_audit_logs_entity
    ON public.security_audit_logs(entity_type, entity_id);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "security_audit_logs_select_coach_aal2" ON public.security_audit_logs;
CREATE POLICY "security_audit_logs_select_coach_aal2"
    ON public.security_audit_logs
    FOR SELECT
    TO authenticated
    USING (public.is_coach_aal2() AND (auth.jwt()->>'aal') = 'aal2');

DROP POLICY IF EXISTS "security_audit_logs_insert_own" ON public.security_audit_logs;
CREATE POLICY "security_audit_logs_insert_own"
    ON public.security_audit_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (actor_user_id = auth.uid());

COMMENT ON TABLE public.security_audit_logs IS
  'Registro append-only delle azioni critiche di sicurezza. Consultabile solo dal Coach con MFA AAL2.';
