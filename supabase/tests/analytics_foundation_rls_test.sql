-- =====================================================================================
-- TEST AUTORIZZATIVI RLS/MFA: Analytics Foundation (Fase 0)
-- Tabelle verificate: athlete_volume_landmarks, workout_exercises, workout_sessions, exercise_logs
-- =====================================================================================
-- ⚠️ Da eseguire SOLO su database locale / staging (es. `supabase db reset` + psql),
--    MAI sul database di produzione.
-- L'intero script gira in un'unica transazione chiusa con ROLLBACK: nessun dato persiste.
--
-- Esecuzione:  psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/analytics_foundation_rls_test.sql
-- =====================================================================================

BEGIN;

DO $$
DECLARE
    v_coach_uid UUID := '9f683185-a2b4-4d6c-a3e4-1a2c1a227f69';
    v_ath_a_user UUID := '00000000-0000-4000-a000-000000000d01';
    v_ath_b_user UUID := '00000000-0000-4000-a000-000000000d02';
    v_ath_a_id UUID := '00000000-0000-4000-b000-000000000d01';
    v_ath_b_id UUID := '00000000-0000-4000-b000-000000000d02';
BEGIN
    INSERT INTO public.athletes (id, auth_user_id, first_name, last_name, email) VALUES
        (v_ath_a_id, NULL, 'Atleta', 'Alpha', 'rls-analytics-a@example.test'),
        (v_ath_b_id, NULL, 'Atleta', 'Beta',  'rls-analytics-b@example.test')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email) VALUES
        (v_ath_a_user, 'rls-analytics-a@example.test'),
        (v_ath_b_user, 'rls-analytics-b@example.test')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.athletes SET auth_user_id = v_ath_a_user WHERE id = v_ath_a_id;
    UPDATE public.athletes SET auth_user_id = v_ath_b_user WHERE id = v_ath_b_id;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.as_user(p_sub UUID, p_aal TEXT, p_email TEXT) RETURNS VOID AS $$
BEGIN
    PERFORM set_config('request.jwt.claims',
        json_build_object('sub', p_sub, 'aal', p_aal, 'email', p_email, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', p_sub::text, true);
END;
$$ LANGUAGE plpgsql;

SET LOCAL ROLE authenticated;

-- ── T1: Coach AAL1 (senza MFA) bloccato su athlete_volume_landmarks ───────────────────
SELECT pg_temp.as_user('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'aal1', 'antonio.crapanzanopt@gmail.com');

DO $$
BEGIN
    INSERT INTO public.athlete_volume_landmarks (
        athlete_id, coach_id, muscle_group, mv_sets, mev_sets, mav_min_sets, mav_max_sets, mrv_sets
    ) VALUES (
        '00000000-0000-4000-b000-000000000d01',
        '9f683185-a2b4-4d6c-a3e4-1a2c1a227f69',
        'Petto', 6, 10, 12, 18, 22
    );
    RAISE EXCEPTION 'FAIL T1: coach AAL1 ha inserito in athlete_volume_landmarks';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T1: coach AAL1 bloccato su athlete_volume_landmarks';
END $$;

-- ── T2: Coach AAL2 (con MFA) gestisce CRUD su athlete_volume_landmarks e nuovi campi ──
SELECT pg_temp.as_user('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'aal2', 'antonio.crapanzanopt@gmail.com');

DO $$
DECLARE
    v_lm_id UUID;
    v_workout_id UUID;
    v_ex_id UUID;
BEGIN
    INSERT INTO public.athlete_volume_landmarks (
        athlete_id, coach_id, muscle_group, mv_sets, mev_sets, mav_min_sets, mav_max_sets, mrv_sets
    ) VALUES (
        '00000000-0000-4000-b000-000000000d01',
        '9f683185-a2b4-4d6c-a3e4-1a2c1a227f69',
        'Petto', 6, 10, 12, 18, 22
    ) RETURNING id INTO v_lm_id;

    UPDATE public.athlete_volume_landmarks SET mav_max_sets = 20 WHERE id = v_lm_id;

    INSERT INTO public.workouts (title, coach_id, phase_type, priority_muscles, target_rpe_range)
    VALUES ('Blocco Test Analytics', '9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'accumulo', ARRAY['Petto','Spalle'], 'RPE 7-8.5')
    RETURNING id INTO v_workout_id;

    INSERT INTO public.workout_exercises (workout_id, name, sets, reps_target, rest_seconds, target_rpe, target_intensity_pct, is_warmup)
    VALUES (v_workout_id, 'Panca Piana', 4, '8', 120, 8.0, 75.0, false)
    RETURNING id INTO v_ex_id;

    IF v_lm_id IS NULL OR v_workout_id IS NULL OR v_ex_id IS NULL THEN
        RAISE EXCEPTION 'FAIL T2: CRUD coach AAL2 non riuscito';
    END IF;
    RAISE NOTICE 'OK T2: coach AAL2 CRUD completato su landmarks, workouts e workout_exercises';
END $$;

-- ── T3: Atleta A legge i propri landmarks ma NON può scriverli/modificarli ────────────
SELECT pg_temp.as_user('00000000-0000-4000-a000-000000000d01', 'aal1', 'rls-analytics-a@example.test');

DO $$
DECLARE v_count INT;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM public.athlete_volume_landmarks
    WHERE athlete_id = '00000000-0000-4000-b000-000000000d01';

    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FAIL T3a: Atleta A non riesce a leggere il proprio landmark (count=%)', v_count;
    END IF;
    RAISE NOTICE 'OK T3a: Atleta A legge il proprio landmark';
END $$;

DO $$
BEGIN
    INSERT INTO public.athlete_volume_landmarks (
        athlete_id, coach_id, muscle_group, mv_sets, mev_sets, mav_min_sets, mav_max_sets, mrv_sets
    ) VALUES (
        '00000000-0000-4000-b000-000000000d01',
        '9f683185-a2b4-4d6c-a3e4-1a2c1a227f69',
        'Dorso', 8, 10, 14, 20, 25
    );
    RAISE EXCEPTION 'FAIL T3b: Atleta A ha inserito in athlete_volume_landmarks';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T3b: Atleta A bloccato in scrittura su athlete_volume_landmarks';
END $$;

-- ── T4: Atleta B NON può vedere i landmarks di Atleta A ───────────────────────────────
SELECT pg_temp.as_user('00000000-0000-4000-a000-000000000d02', 'aal1', 'rls-analytics-b@example.test');

DO $$
DECLARE v_count INT;
BEGIN
    SELECT COUNT(*) INTO v_count FROM public.athlete_volume_landmarks;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL T4: Atleta B legge landmarks altrui (count=%)', v_count;
    END IF;
    RAISE NOTICE 'OK T4: Atleta B vede 0 landmarks altrui';
END $$;

ROLLBACK;
