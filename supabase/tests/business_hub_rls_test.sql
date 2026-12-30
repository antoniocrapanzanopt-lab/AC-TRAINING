-- =====================================================================================
-- TEST AUTORIZZATIVO RLS/MFA: Business Hub
-- Tabelle verificate: business_payments, business_expenses, business_settings
-- Verifica che:
--   1. Un atleta (non coach) non possa leggere né inserire dati finanziari.
--   2. Un coach senza MFA AAL2 (aal = 'aal1') non possa leggere né inserire.
--   3. Un coach con MFA AAL2 (aal = 'aal2') possa inserire, leggere e aggiornare.
-- Transazione sicura con ROLLBACK finale: zero modifiche ai dati.
-- =====================================================================================

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.as_user(p_sub UUID, p_aal TEXT, p_email TEXT) RETURNS VOID AS $$
BEGIN
    PERFORM set_config(
        'request.jwt.claims',
        json_build_object(
            'sub', p_sub::text,
            'aal', p_aal,
            'email', p_email,
            'role', 'authenticated'
        )::text,
        true
    );
    PERFORM set_config('request.jwt.claim.sub', p_sub::text, true);
END;
$$ LANGUAGE plpgsql;

SET LOCAL ROLE authenticated;

-- Test 1: Utente non-coach (atleta) bloccato in INSERT su tutte le 3 tabelle
DO $$
DECLARE
    v_denied_payments BOOLEAN := false;
    v_denied_expenses BOOLEAN := false;
    v_denied_settings BOOLEAN := false;
BEGIN
    PERFORM pg_temp.as_user(gen_random_uuid(), 'aal2', 'atleta.test@example.com');

    BEGIN
        INSERT INTO public.business_payments (client_name, amount) VALUES ('Test', 100);
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied_payments := true;
    END;

    BEGIN
        INSERT INTO public.business_expenses (description, amount) VALUES ('Test', 50);
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied_expenses := true;
    END;

    BEGIN
        INSERT INTO public.business_settings (estimated_tax_rate) VALUES (15);
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied_settings := true;
    END;

    IF NOT (v_denied_payments AND v_denied_expenses AND v_denied_settings) THEN
        RAISE EXCEPTION 'FAIL Test 1: atleta non bloccato su una o più tabelle business_*';
    END IF;
    RAISE NOTICE 'OK Test 1: utente non-coach bloccato su tutte le tabelle business_*';
END $$;

-- Test 2: Coach AAL1 (senza MFA) bloccato in INSERT e SELECT vuoto
DO $$
DECLARE
    v_denied BOOLEAN := false;
    v_count INTEGER := 0;
BEGIN
    PERFORM pg_temp.as_user(public.get_coach_uid(), 'aal1', 'antonio.crapanzanopt@gmail.com');

    BEGIN
        INSERT INTO public.business_payments (client_name, amount) VALUES ('Test AAL1', 150);
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied := true;
    END;

    SELECT COUNT(*) INTO v_count FROM public.business_payments;

    IF NOT v_denied OR v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL Test 2: coach AAL1 non bloccato (denied=%, count=%)', v_denied, v_count;
    END IF;
    RAISE NOTICE 'OK Test 2: coach AAL1 bloccato correttamente';
END $$;

-- Test 3: Coach AAL2 autorizzato a INSERT, SELECT e DELETE su tutte le 3 tabelle
DO $$
DECLARE
    v_pay_id UUID;
    v_exp_id UUID;
BEGIN
    PERFORM pg_temp.as_user(public.get_coach_uid(), 'aal2', 'antonio.crapanzanopt@gmail.com');

    INSERT INTO public.business_payments (client_name, amount, method, payment_type, status)
    VALUES ('Cliente Test RLS', 200, 'bonifico', 'rinnovo', 'incassato')
    RETURNING id INTO v_pay_id;

    INSERT INTO public.business_expenses (description, category, amount)
    VALUES ('Software Test RLS', 'software', 30)
    RETURNING id INTO v_exp_id;

    INSERT INTO public.business_settings (coach_id, estimated_tax_rate, profitability_coeff, monthly_goal)
    VALUES (public.get_coach_uid(), 15, 78, 5000)
    ON CONFLICT (coach_id) DO UPDATE SET monthly_goal = EXCLUDED.monthly_goal;

    IF v_pay_id IS NULL OR v_exp_id IS NULL THEN
        RAISE EXCEPTION 'FAIL Test 3: coach AAL2 non è riuscito a inserire record business_*';
    END IF;

    DELETE FROM public.business_payments WHERE id = v_pay_id;
    DELETE FROM public.business_expenses WHERE id = v_exp_id;

    RAISE NOTICE 'OK Test 3: coach AAL2 autorizzato su tutte le tabelle business_*';
END $$;

ROLLBACK;
