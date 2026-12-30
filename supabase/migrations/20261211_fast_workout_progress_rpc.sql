-- =====================================================================================
-- MIGRATION: 20261211_fast_workout_progress_rpc.sql
-- Scopo: Eliminare il collo di bottiglia in "Schede di Allenamento" (36+ atleti)
--        tramite indici composti e una RPC singola protetta da MFA AAL2 (`is_coach_aal2`).
-- Idempotente: CREATE INDEX IF NOT EXISTS, CREATE OR REPLACE FUNCTION.
-- =====================================================================================

-- 1. Indici composti mirati per scansioni sub-millisecondo su giorni W1 e sessioni completate
CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout_week_order
    ON public.workout_exercises(workout_id, week_number, order_index);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_athlete_workout_end
    ON public.workout_sessions(athlete_id, workout_id, end_time DESC)
    WHERE end_time IS NOT NULL;

-- 2. RPC singola e ultra-leggera per l'avanzamento allenamenti degli atleti lato Coach
--    Restituisce in un solo round-trip JSONB:
--      - days_by_workout: lista ordinata dei day_name distinti per ogni workout_id richiesto
--      - sessions: sole sessioni completate (end_time IS NOT NULL) relative agli atleti e workout attivi
CREATE OR REPLACE FUNCTION public.get_coach_athletes_workout_progress(
    p_workout_ids UUID[],
    p_athlete_ids UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_days_by_workout JSONB;
    v_sessions JSONB;
BEGIN
    -- Controllo autorizzativo rigoroso: solo Coach autenticato con MFA AAL2
    IF NOT public.is_coach_aal2() THEN
        RAISE EXCEPTION 'Accesso negato: richiesto ruolo coach con MFA AAL2'
            USING ERRCODE = '42501';
    END IF;

    IF p_workout_ids IS NULL OR array_length(p_workout_ids, 1) IS NULL
       OR p_athlete_ids IS NULL OR array_length(p_athlete_ids, 1) IS NULL THEN
        RETURN jsonb_build_object(
            'days_by_workout', '{}'::jsonb,
            'sessions', '[]'::jsonb
        );
    END IF;

    -- Giorni distinti in ordine di apparizione per ogni workout_id richiesto
    WITH ordered_days AS (
        SELECT
            we.workout_id,
            BTRIM(we.day_name) AS clean_day,
            MIN(COALESCE(we.week_number, 1)) AS first_week,
            MIN(COALESCE(we.order_index, 0)) AS first_order
        FROM public.workout_exercises we
        WHERE we.workout_id = ANY(p_workout_ids)
          AND we.day_name IS NOT NULL
          AND BTRIM(we.day_name) <> ''
        GROUP BY we.workout_id, BTRIM(we.day_name)
    ),
    grouped_days AS (
        SELECT
            od.workout_id::text AS wid,
            jsonb_agg(od.clean_day ORDER BY od.first_week ASC, od.first_order ASC, od.clean_day ASC) AS days_arr
        FROM ordered_days od
        GROUP BY od.workout_id
    )
    SELECT COALESCE(jsonb_object_agg(gd.wid, gd.days_arr), '{}'::jsonb)
    INTO v_days_by_workout
    FROM grouped_days gd;

    -- Sole sessioni completate per gli atleti e workout attivi richiesti
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', ws.id,
                'athlete_id', ws.athlete_id,
                'workout_id', ws.workout_id,
                'week_number', ws.week_number,
                'day_name', ws.day_name,
                'status', ws.status,
                'start_time', ws.start_time,
                'end_time', ws.end_time
            )
            ORDER BY ws.end_time DESC
        ),
        '[]'::jsonb
    )
    INTO v_sessions
    FROM public.workout_sessions ws
    WHERE ws.athlete_id = ANY(p_athlete_ids)
      AND ws.workout_id = ANY(p_workout_ids)
      AND ws.end_time IS NOT NULL;

    RETURN jsonb_build_object(
        'days_by_workout', v_days_by_workout,
        'sessions', v_sessions
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_coach_athletes_workout_progress(UUID[], UUID[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_coach_athletes_workout_progress(UUID[], UUID[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_coach_athletes_workout_progress(UUID[], UUID[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
