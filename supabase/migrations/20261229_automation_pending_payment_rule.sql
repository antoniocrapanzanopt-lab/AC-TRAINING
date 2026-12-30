-- =====================================================================================
-- MIGRATION: 20261229_automation_pending_payment_rule.sql
-- Scopo: Estende `public.automation_action_states.rule_type` per includere
--        la Regola #2 Business (`pending_payment`: solleciti incassi "In attesa").
-- Idempotente: DROP CONSTRAINT IF EXISTS + ADD CONSTRAINT.
-- =====================================================================================

ALTER TABLE public.automation_action_states
    DROP CONSTRAINT IF EXISTS automation_action_states_rule_type_check;

ALTER TABLE public.automation_action_states
    ADD CONSTRAINT automation_action_states_rule_type_check
    CHECK (rule_type IN ('inactivity', 'program_ending', 'pending_payment'));

NOTIFY pgrst, 'reload schema';
