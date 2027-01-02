-- =====================================================================================
-- MIGRATION: 20261230_automation_copilot_alert_rule.sql
-- Scopo: Estende `public.automation_action_states.rule_type` per includere
--        `copilot_alert`, unificando la persistenza degli alert gestiti di
--        AITrainingCopilotWidget su Supabase (rimozione localStorage).
-- Idempotente: DROP CONSTRAINT IF EXISTS + ADD CONSTRAINT.
-- Sicurezza: RLS e policy MFA AAL2 restano invariate su automation_action_states.
-- =====================================================================================

ALTER TABLE public.automation_action_states
    DROP CONSTRAINT IF EXISTS automation_action_states_rule_type_check;

ALTER TABLE public.automation_action_states
    ADD CONSTRAINT automation_action_states_rule_type_check
    CHECK (rule_type IN ('inactivity', 'program_ending', 'pending_payment', 'copilot_alert'));

NOTIFY pgrst, 'reload schema';
