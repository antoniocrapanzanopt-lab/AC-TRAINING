-- =====================================================================================
-- TEST AUTORIZZATIVO MFA/RLS: get_coach_athletes_workout_progress
-- Verifica che:
--   1. Un atleta (non coach) venga respinto con SQLSTATE 42501.
--   2. Un coach senza MFA AAL2 (aal = 'aal1') venga respinto con SQLSTATE 42501.
--   3. Un coach con MFA AAL2 (aal = 'aal2') ottenga un payload JSONB valido.
-- Eseguibile in transazione sicura (ROLLBACK finale: zero modifiche ai dati).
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

-- Test 1: Utente non-coach (es. atleta) DEVE essere bloccato (42501)
DO $$
DECLARE
    v_denied BOOLEAN := false;
BEGIN
    PERFORM pg_temp.as_user(gen_random_uuid(), 'aal2', 'atleta.test@example.com');

    BEGIN
        PERFORM public.get_coach_athletes_workout_progress(ARRAY[]::UUID[], ARRAY[]::UUID[]);
    EXCEPTION WHEN SQLSTATE '42501' THEN
        v_denied := true;
    END;

    IF NOT v_denied THEN
        RAISE EXCEPTION 'FAIL Test 1: un utente non-coach non dovrebbe poter chiamare get_coach_athletes_workout_progress';
    END IF;
    RAISE NOTICE 'OK Test 1: utente non-coach bloccato (42501)';
END $$;

-- Test 2: Coach con solo AAL1 DEVE essere bloccato (42501)
DO $$
DECLARE
    v_denied BOOLEAN := false;
BEGIN
    PERFORM pg_temp.as_user(public.get_coach_uid(), 'aal1', 'antonio.crapanzanopt@gmail.com');

    BEGIN
        PERFORM public.get_coach_athletes_workout_progress(ARRAY[]::UUID[], ARRAY[]::UUID[]);
    EXCEPTION WHEN SQLSTATE '42501' THEN
        v_denied := true;
    END;

    IF NOT v_denied THEN
        RAISE EXCEPTION 'FAIL Test 2: un coach con AAL1 non dovrebbe poter chiamare get_coach_athletes_workout_progress';
    END IF;
    RAISE NOTICE 'OK Test 2: coach AAL1 bloccato (42501)';
END $$;

-- Test 3: Coach con MFA AAL2 DEVE ricevere un oggetto JSONB valido
DO $$
DECLARE
    v_res JSONB;
BEGIN
    PERFORM pg_temp.as_user(public.get_coach_uid(), 'aal2', 'antonio.crapanzanopt@gmail.com');

    v_res := public.get_coach_athletes_workout_progress(ARRAY[]::UUID[], ARRAY[]::UUID[]);

    IF v_res IS NULL OR NOT (v_res ? 'days_by_workout') OR NOT (v_res ? 'sessions') THEN
        RAISE EXCEPTION 'FAIL Test 3: risposta JSONB inattesa per coach AAL2: %', v_res;
    END IF;
    RAISE NOTICE 'OK Test 3: coach AAL2 autorizzato con risposta JSONB valida';
END $$;

ROLLBACK;
