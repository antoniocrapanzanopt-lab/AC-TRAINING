-- =====================================================================================
-- MIGRATION UNIFICATA: 20261229_business_and_automations.sql
-- Scopo: Unica migration idempotente per:
--   1. Business Hub (`business_payments`, `business_expenses`, `business_settings`)
--   2. Colonne Forfettario PT & Commissione POS (`inps_rate`, `pos_fee_rate`)
--   3. Pannello Automazioni "Da Approvare Oggi" (`automation_action_states`)
-- Sicurezza: RLS abilitata su tutte le tabelle, accesso ESCLUSIVO al Coach con MFA AAL2
--            (`public.is_coach_aal2()`). Zero accesso ad atleti o anon.
-- Idempotente: sicura anche se `business_payments` / `business_expenses` / `business_settings`
--              sono già state create.
-- =====================================================================================

-- 1. Registro Incassi (business_payments)
CREATE TABLE IF NOT EXISTS public.business_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coach_id UUID NOT NULL DEFAULT auth.uid(),
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE SET NULL,
    client_name TEXT NOT NULL,
    amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    method TEXT NOT NULL DEFAULT 'bonifico'
        CHECK (method IN ('bonifico', 'contanti', 'stripe', 'paypal', 'satispay', 'pos', 'altro')),
    payment_type TEXT NOT NULL DEFAULT 'rinnovo'
        CHECK (payment_type IN ('nuovo', 'rinnovo', 'rata', 'singolo', 'altro')),
    package_name TEXT,
    status TEXT NOT NULL DEFAULT 'incassato'
        CHECK (status IN ('incassato', 'in_attesa', 'rimborsato')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_payments_coach_date
    ON public.business_payments(coach_id, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_business_payments_athlete
    ON public.business_payments(athlete_id)
    WHERE athlete_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_business_payments_status
    ON public.business_payments(status, payment_date DESC);

-- 2. Spese & Uscite Mensili (business_expenses)
CREATE TABLE IF NOT EXISTS public.business_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coach_id UUID NOT NULL DEFAULT auth.uid(),
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'software'
        CHECK (category IN ('software', 'ads', 'affitto', 'commercialista', 'formazione', 'attrezzatura', 'altro')),
    amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    is_recurring BOOLEAN NOT NULL DEFAULT false,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_expenses_coach_date
    ON public.business_expenses(coach_id, expense_date DESC);

-- 3. Impostazioni Fiscali Forfettario PT, Commissione POS & Obiettivo (business_settings)
CREATE TABLE IF NOT EXISTS public.business_settings (
    coach_id UUID PRIMARY KEY DEFAULT auth.uid(),
    estimated_tax_rate NUMERIC(5,2) NOT NULL DEFAULT 15.00
        CHECK (estimated_tax_rate >= 0 AND estimated_tax_rate <= 100),
    profitability_coeff NUMERIC(5,2) NOT NULL DEFAULT 78.00
        CHECK (profitability_coeff > 0 AND profitability_coeff <= 100),
    inps_rate NUMERIC(5,2) NOT NULL DEFAULT 26.07
        CHECK (inps_rate >= 0 AND inps_rate <= 100),
    pos_fee_rate NUMERIC(5,2) NOT NULL DEFAULT 1.89
        CHECK (pos_fee_rate >= 0 AND pos_fee_rate <= 20),
    monthly_goal NUMERIC(10,2) NOT NULL DEFAULT 5000.00
        CHECK (monthly_goal >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Upgrade idempotente se `business_settings` esisteva già senza le nuove colonne
ALTER TABLE public.business_settings
    ADD COLUMN IF NOT EXISTS inps_rate NUMERIC(5,2) NOT NULL DEFAULT 26.07
        CHECK (inps_rate >= 0 AND inps_rate <= 100);

ALTER TABLE public.business_settings
    ADD COLUMN IF NOT EXISTS pos_fee_rate NUMERIC(5,2) NOT NULL DEFAULT 1.89
        CHECK (pos_fee_rate >= 0 AND pos_fee_rate <= 20);

-- 4. Stati Decisioni Automatiche "Da Approvare Oggi" (automation_action_states)
CREATE TABLE IF NOT EXISTS public.automation_action_states (
    action_key TEXT PRIMARY KEY,
    coach_id UUID NOT NULL DEFAULT auth.uid(),
    rule_type TEXT NOT NULL CHECK (rule_type IN ('inactivity', 'program_ending', 'pending_payment')),
    athlete_id UUID REFERENCES public.athletes(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('handled', 'snoozed')),
    snooze_until TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_automation_action_states_coach
    ON public.automation_action_states(coach_id, updated_at DESC);

-- 5. Row Level Security (Strict Coach MFA AAL2 Only)
ALTER TABLE public.business_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_action_states ENABLE ROW LEVEL SECURITY;

-- business_payments
DROP POLICY IF EXISTS "business_payments_coach_select_aal2" ON public.business_payments;
DROP POLICY IF EXISTS "business_payments_coach_insert_aal2" ON public.business_payments;
DROP POLICY IF EXISTS "business_payments_coach_update_aal2" ON public.business_payments;
DROP POLICY IF EXISTS "business_payments_coach_delete_aal2" ON public.business_payments;

CREATE POLICY "business_payments_coach_select_aal2"
    ON public.business_payments FOR SELECT TO authenticated
    USING (public.is_coach_aal2());

CREATE POLICY "business_payments_coach_insert_aal2"
    ON public.business_payments FOR INSERT TO authenticated
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "business_payments_coach_update_aal2"
    ON public.business_payments FOR UPDATE TO authenticated
    USING (public.is_coach_aal2())
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "business_payments_coach_delete_aal2"
    ON public.business_payments FOR DELETE TO authenticated
    USING (public.is_coach_aal2());

-- business_expenses
DROP POLICY IF EXISTS "business_expenses_coach_select_aal2" ON public.business_expenses;
DROP POLICY IF EXISTS "business_expenses_coach_insert_aal2" ON public.business_expenses;
DROP POLICY IF EXISTS "business_expenses_coach_update_aal2" ON public.business_expenses;
DROP POLICY IF EXISTS "business_expenses_coach_delete_aal2" ON public.business_expenses;

CREATE POLICY "business_expenses_coach_select_aal2"
    ON public.business_expenses FOR SELECT TO authenticated
    USING (public.is_coach_aal2());

CREATE POLICY "business_expenses_coach_insert_aal2"
    ON public.business_expenses FOR INSERT TO authenticated
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "business_expenses_coach_update_aal2"
    ON public.business_expenses FOR UPDATE TO authenticated
    USING (public.is_coach_aal2())
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "business_expenses_coach_delete_aal2"
    ON public.business_expenses FOR DELETE TO authenticated
    USING (public.is_coach_aal2());

-- business_settings
DROP POLICY IF EXISTS "business_settings_coach_select_aal2" ON public.business_settings;
DROP POLICY IF EXISTS "business_settings_coach_insert_aal2" ON public.business_settings;
DROP POLICY IF EXISTS "business_settings_coach_update_aal2" ON public.business_settings;
DROP POLICY IF EXISTS "business_settings_coach_delete_aal2" ON public.business_settings;

CREATE POLICY "business_settings_coach_select_aal2"
    ON public.business_settings FOR SELECT TO authenticated
    USING (public.is_coach_aal2());

CREATE POLICY "business_settings_coach_insert_aal2"
    ON public.business_settings FOR INSERT TO authenticated
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "business_settings_coach_update_aal2"
    ON public.business_settings FOR UPDATE TO authenticated
    USING (public.is_coach_aal2())
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "business_settings_coach_delete_aal2"
    ON public.business_settings FOR DELETE TO authenticated
    USING (public.is_coach_aal2());

-- automation_action_states
DROP POLICY IF EXISTS "automation_states_coach_select_aal2" ON public.automation_action_states;
DROP POLICY IF EXISTS "automation_states_coach_insert_aal2" ON public.automation_action_states;
DROP POLICY IF EXISTS "automation_states_coach_update_aal2" ON public.automation_action_states;
DROP POLICY IF EXISTS "automation_states_coach_delete_aal2" ON public.automation_action_states;

CREATE POLICY "automation_states_coach_select_aal2"
    ON public.automation_action_states FOR SELECT TO authenticated
    USING (public.is_coach_aal2());

CREATE POLICY "automation_states_coach_insert_aal2"
    ON public.automation_action_states FOR INSERT TO authenticated
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "automation_states_coach_update_aal2"
    ON public.automation_action_states FOR UPDATE TO authenticated
    USING (public.is_coach_aal2())
    WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "automation_states_coach_delete_aal2"
    ON public.automation_action_states FOR DELETE TO authenticated
    USING (public.is_coach_aal2());

-- 6. Revoca esplicita privilegi ad anon
REVOKE ALL ON public.business_payments FROM anon;
REVOKE ALL ON public.business_expenses FROM anon;
REVOKE ALL ON public.business_settings FROM anon;
REVOKE ALL ON public.automation_action_states FROM anon;

NOTIFY pgrst, 'reload schema';
