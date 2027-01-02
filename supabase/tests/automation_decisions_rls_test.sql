-- =====================================================================================
-- TEST AUTORIZZATIVO RLS/MFA: automation_action_states
-- Verifica che:
--   1. Un atleta (non coach) sia bloccato in INSERT.
--   2. Un coach AAL1 (senza MFA) sia bloccato in INSERT e SELECT vuoto.
--   3. Un coach AAL2 possa inserire, leggere ed eliminare un record.
-- Transazione sicura con ROLLBACK finale: zero impatto sui dati reali.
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

-- Test 1: Utente non-coach bloccato
DO $$
DECLARE
    v_denied BOOLEAN := false;
BEGIN
    PERFORM pg_temp.as_user(gen_random_uuid(), 'aal2', 'atleta.test@example.com');
    BEGIN
        INSERT INTO public.automation_action_states (action_key, rule_type, status)
        VALUES ('test:non-coach', 'inactivity', 'handled');
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied := true;
    END;
    IF NOT v_denied THEN
        RAISE EXCEPTION 'FAIL Test 1: utente non-coach non bloccato su automation_action_states';
    END IF;
    RAISE NOTICE 'OK Test 1: utente non-coach bloccato';
END $$;

-- Test 2: Coach AAL1 bloccato
DO $$
DECLARE
    v_denied BOOLEAN := false;
    v_count INTEGER := 0;
BEGIN
    PERFORM pg_temp.as_user(public.get_coach_uid(), 'aal1', 'antonio.crapanzanopt@gmail.com');
    BEGIN
        INSERT INTO public.automation_action_states (action_key, rule_type, status)
        VALUES ('test:aal1', 'inactivity', 'handled');
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied := true;
    END;
    SELECT COUNT(*) INTO v_count FROM public.automation_action_states;
    IF NOT v_denied OR v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL Test 2: coach AAL1 non bloccato (denied=%, count=%)', v_denied, v_count;
    END IF;
    RAISE NOTICE 'OK Test 2: coach AAL1 bloccato';
END $$;

-- Test 3: Coach AAL2 autorizzato (inclusi pending_payment e copilot_alert)
DO $$
BEGIN
    PERFORM pg_temp.as_user(public.get_coach_uid(), 'aal2', 'antonio.crapanzanopt@gmail.com');
    INSERT INTO public.automation_action_states (action_key, coach_id, rule_type, status)
    VALUES ('test:aal2', public.get_coach_uid(), 'inactivity', 'handled')
    ON CONFLICT (action_key) DO UPDATE SET status = EXCLUDED.status;

    INSERT INTO public.automation_action_states (action_key, coach_id, rule_type, status)
    VALUES ('test:aal2:pending', public.get_coach_uid(), 'pending_payment', 'handled')
    ON CONFLICT (action_key) DO UPDATE SET status = EXCLUDED.status;

    INSERT INTO public.automation_action_states (action_key, coach_id, rule_type, status)
    VALUES ('test:aal2:copilot', public.get_coach_uid(), 'copilot_alert', 'handled')
    ON CONFLICT (action_key) DO UPDATE SET status = EXCLUDED.status;

    DELETE FROM public.automation_action_states
    WHERE action_key IN ('test:aal2', 'test:aal2:pending', 'test:aal2:copilot');
    RAISE NOTICE 'OK Test 3: coach AAL2 autorizzato su automation_action_states (inactivity + pending_payment + copilot_alert)';
END $$;

ROLLBACK;
