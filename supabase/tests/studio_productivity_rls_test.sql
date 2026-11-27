-- =====================================================================================
-- TEST AUTORIZZATIVI RLS/MFA: Sistema Produttività & Comunicazione Content Studio
-- Tabelle: coach_tasks, coach_daily_reviews, coach_reel_audits, coach_monthly_focus
-- =====================================================================================
-- ⚠️ Da eseguire SOLO su database locale / staging (es. `supabase db reset` + psql),
--    MAI sul database di produzione.
-- L'intero script gira in un'unica transazione chiusa con ROLLBACK: nessun dato persiste.
--
-- Esecuzione:  psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/studio_productivity_rls_test.sql
-- Esito atteso: messaggi NOTICE "OK ..." e nessun errore.
-- =====================================================================================

BEGIN;

-- ── Fixture (create come superuser, annullate dal ROLLBACK finale) ──────────────────
DO $$
DECLARE
    v_athlete_user UUID := '00000000-0000-4000-a000-000000000c01';
BEGIN
    INSERT INTO public.athletes (id, auth_user_id, first_name, last_name, email) VALUES
        ('00000000-0000-4000-b000-000000000c01', NULL, 'Test', 'Atleta', 'rls-prod-athlete@example.test')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email) VALUES
        (v_athlete_user, 'rls-prod-athlete@example.test')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.athletes
        SET auth_user_id = v_athlete_user
        WHERE id = '00000000-0000-4000-b000-000000000c01';
END $$;

CREATE OR REPLACE FUNCTION pg_temp.as_user(p_sub UUID, p_aal TEXT, p_email TEXT) RETURNS VOID AS $$
BEGIN
    PERFORM set_config('request.jwt.claims',
        json_build_object('sub', p_sub, 'aal', p_aal, 'email', p_email, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', p_sub::text, true);
END;
$$ LANGUAGE plpgsql;

SET LOCAL ROLE authenticated;

-- ── T1: Coach AAL1 (senza MFA) bloccato in scrittura su tutte le tabelle ─────────────
SELECT pg_temp.as_user('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'aal1', 'antonio.crapanzanopt@gmail.com');

DO $$
BEGIN
    INSERT INTO public.coach_tasks (coach_id, title, quadrant)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'Task AAL1', 1);
    RAISE EXCEPTION 'FAIL T1a: coach AAL1 ha inserito in coach_tasks';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T1a: coach AAL1 bloccato su coach_tasks';
END $$;

DO $$
BEGIN
    INSERT INTO public.coach_daily_reviews (coach_id, review_date, completed_top3_count, planned_top3_count)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', CURRENT_DATE, 2, 3);
    RAISE EXCEPTION 'FAIL T1b: coach AAL1 ha inserito in coach_daily_reviews';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T1b: coach AAL1 bloccato su coach_daily_reviews';
END $$;

DO $$
BEGIN
    INSERT INTO public.coach_reel_audits (coach_id, reel_title)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'Reel Test AAL1');
    RAISE EXCEPTION 'FAIL T1c: coach AAL1 ha inserito in coach_reel_audits';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T1c: coach AAL1 bloccato su coach_reel_audits';
END $$;

DO $$
BEGIN
    INSERT INTO public.coach_monthly_focus (coach_id, month_key, category, element_key, element_label)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', '2026-11', 'video', 'visual_hook', 'Hook visivo');
    RAISE EXCEPTION 'FAIL T1d: coach AAL1 ha inserito in coach_monthly_focus';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T1d: coach AAL1 bloccato su coach_monthly_focus';
END $$;

-- ── T2: Coach AAL2 (con MFA) gestisce regolarmente CRUD sui propri record ────────────
SELECT pg_temp.as_user('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'aal2', 'antonio.crapanzanopt@gmail.com');

DO $$
DECLARE
    v_task_id UUID;
    v_review_id UUID;
    v_audit_id UUID;
    v_focus_id UUID;
BEGIN
    INSERT INTO public.coach_tasks (coach_id, title, quadrant, top3_date, top3_slot, pomodoros_completed)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'Task AAL2', 2, CURRENT_DATE, 1, 1)
    RETURNING id INTO v_task_id;

    UPDATE public.coach_tasks SET pomodoros_completed = 2, is_completed = true WHERE id = v_task_id;

    INSERT INTO public.coach_daily_reviews (coach_id, review_date, completed_top3_count, planned_top3_count, pomodoros_total, day_rating, what_worked)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', CURRENT_DATE, 3, 3, 4, 5, 'Blocco pomodoro rispettato')
    RETURNING id INTO v_review_id;

    INSERT INTO public.coach_reel_audits (coach_id, reel_title, selected_focus_key)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', 'Reel Test AAL2', 'visual_hook')
    RETURNING id INTO v_audit_id;

    INSERT INTO public.coach_monthly_focus (coach_id, month_key, category, element_key, element_label, source_audit_id)
    VALUES ('9f683185-a2b4-4d6c-a3e4-1a2c1a227f69', '2026-11', 'video', 'visual_hook', 'Hook visivo', v_audit_id)
    RETURNING id INTO v_focus_id;

    IF v_task_id IS NULL OR v_review_id IS NULL OR v_audit_id IS NULL OR v_focus_id IS NULL THEN
        RAISE EXCEPTION 'FAIL T2: inserimento coach AAL2 non riuscito';
    END IF;
    RAISE NOTICE 'OK T2: coach AAL2 CRUD completato su tutte e 4 le tabelle';
END $$;

-- ── T3: Coach AAL2 NON può inserire record intestati a un altro coach_id ────────────
DO $$
BEGIN
    INSERT INTO public.coach_monthly_focus (coach_id, month_key, category, element_key, element_label)
    VALUES ('00000000-0000-4000-a000-000000000c01', '2026-12', 'audio', 'speaking_pace', 'Ritmo parlato');
    RAISE EXCEPTION 'FAIL T3: coach AAL2 ha inserito con coach_id altrui';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T3: inserimento con coach_id altrui bloccato';
END $$;

-- ── T4/T5: Atleta NON può leggere né scrivere nessuna delle 4 tabelle ───────────────
SELECT pg_temp.as_user('00000000-0000-4000-a000-000000000c01', 'aal2', 'rls-prod-athlete@example.test');

DO $$
DECLARE v_count INT;
BEGIN
    SELECT COUNT(*) INTO v_count FROM public.coach_tasks;
    IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL T4a: atleta legge coach_tasks'; END IF;

    SELECT COUNT(*) INTO v_count FROM public.coach_daily_reviews;
    IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL T4b: atleta legge coach_daily_reviews'; END IF;

    SELECT COUNT(*) INTO v_count FROM public.coach_reel_audits;
    IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL T4c: atleta legge coach_reel_audits'; END IF;

    SELECT COUNT(*) INTO v_count FROM public.coach_monthly_focus;
    IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL T4d: atleta legge coach_monthly_focus'; END IF;

    RAISE NOTICE 'OK T4: atleta vede 0 righe su tutte le tabelle produttività';
END $$;

DO $$
BEGIN
    INSERT INTO public.coach_tasks (coach_id, title, quadrant)
    VALUES ('00000000-0000-4000-a000-000000000c01', 'Tentativo Atleta', 1);
    RAISE EXCEPTION 'FAIL T5: atleta ha inserito in coach_tasks';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK T5: atleta bloccato in scrittura su coach_tasks';
END $$;

ROLLBACK;
