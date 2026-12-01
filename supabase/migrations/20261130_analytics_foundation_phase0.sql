-- =====================================================================================
-- MIGRATION: 20261130_analytics_foundation_phase0.sql
-- BUILDER ATHLETE MANAGER — FASE 0: FONDAMENTA DATI ANALYTICS & TELEMETRIA STRUTTURATA
-- =====================================================================================
-- Idempotente al 100% (ADD COLUMN IF NOT EXISTS, CREATE TABLE IF NOT EXISTS,
-- CREATE INDEX IF NOT EXISTS, backfill condizionali non distruttivi).
-- Include RLS hardened (Coach AAL2 + Athlete own-only) per athlete_volume_landmarks.
-- =====================================================================================

-- -------------------------------------------------------------------------------------
-- 1. ESTENSIONE public.workouts (Allineamento parent_template_id + metadati fase)
-- -------------------------------------------------------------------------------------
ALTER TABLE public.workouts
    ADD COLUMN IF NOT EXISTS parent_template_id UUID REFERENCES public.workouts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS phase_type TEXT,
    ADD COLUMN IF NOT EXISTS priority_muscles TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS target_rpe_range TEXT;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workouts_phase_type_check') THEN
        ALTER TABLE public.workouts
            ADD CONSTRAINT workouts_phase_type_check CHECK (
                phase_type IS NULL OR phase_type IN (
                    'accumulo',
                    'intensificazione',
                    'forza_peaking',
                    'deload',
                    'cut_prep',
                    'mantenimento',
                    'tecnico_rehab'
                )
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_workouts_parent_template_id ON public.workouts(parent_template_id);

-- -------------------------------------------------------------------------------------
-- 2. ESTENSIONE public.workout_exercises (FK Catalogo Esercizi + Target Intensità/RPE)
-- -------------------------------------------------------------------------------------
ALTER TABLE public.workout_exercises
    ADD COLUMN IF NOT EXISTS exercise_catalog_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS target_rpe NUMERIC(3,1),
    ADD COLUMN IF NOT EXISTS target_intensity_pct NUMERIC(5,2),
    ADD COLUMN IF NOT EXISTS is_warmup BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_exercises_target_rpe_check') THEN
        ALTER TABLE public.workout_exercises
            ADD CONSTRAINT workout_exercises_target_rpe_check CHECK (
                target_rpe IS NULL OR (target_rpe >= 1 AND target_rpe <= 10)
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_exercises_target_intensity_check') THEN
        ALTER TABLE public.workout_exercises
            ADD CONSTRAINT workout_exercises_target_intensity_check CHECK (
                target_intensity_pct IS NULL OR (target_intensity_pct > 0 AND target_intensity_pct <= 120)
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_workout_exercises_catalog_id ON public.workout_exercises(exercise_catalog_id);

-- Backfill non distruttivo: collega workout_exercises esistenti al catalogo public.exercises per nome canonico
UPDATE public.workout_exercises we
SET exercise_catalog_id = matched.id
FROM (
    SELECT DISTINCT ON (LOWER(TRIM(name))) id, LOWER(TRIM(name)) AS norm_name
    FROM public.exercises
    ORDER BY LOWER(TRIM(name)), coach_id NULLS LAST, created_at ASC
) matched
WHERE we.exercise_catalog_id IS NULL
  AND LOWER(TRIM(we.name)) = matched.norm_name;

-- -------------------------------------------------------------------------------------
-- 3. ESTENSIONE public.exercise_logs (Telemetria strutturata RPE, RIR, Warmup, e1RM)
-- -------------------------------------------------------------------------------------
ALTER TABLE public.exercise_logs
    ADD COLUMN IF NOT EXISTS rpe NUMERIC(3,1),
    ADD COLUMN IF NOT EXISTS rir NUMERIC(3,1),
    ADD COLUMN IF NOT EXISTS is_warmup BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS estimated_1rm NUMERIC(6,2);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'exercise_logs_rpe_check') THEN
        ALTER TABLE public.exercise_logs
            ADD CONSTRAINT exercise_logs_rpe_check CHECK (
                rpe IS NULL OR (rpe >= 1 AND rpe <= 10)
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'exercise_logs_rir_check') THEN
        ALTER TABLE public.exercise_logs
            ADD CONSTRAINT exercise_logs_rir_check CHECK (
                rir IS NULL OR (rir >= 0 AND rir <= 10)
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'exercise_logs_estimated_1rm_check') THEN
        ALTER TABLE public.exercise_logs
            ADD CONSTRAINT exercise_logs_estimated_1rm_check CHECK (
                estimated_1rm IS NULL OR estimated_1rm >= 0
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_exercise_logs_rpe ON public.exercise_logs(rpe) WHERE rpe IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exercise_logs_estimated_1rm ON public.exercise_logs(estimated_1rm) WHERE estimated_1rm IS NOT NULL;

-- Backfill non distruttivo RPE dalle note legacy ("RPE: 8.5")
UPDATE public.exercise_logs
SET rpe = ROUND(
    (regexp_match(notes, 'RPE:\s*([0-9]+(?:\.[0-9]+)?)', 'i'))[1]::NUMERIC,
    1
)
WHERE rpe IS NULL
  AND notes IS NOT NULL
  AND notes ~* 'RPE:\s*([0-9]+(?:\.[0-9]+)?)'
  AND (regexp_match(notes, 'RPE:\s*([0-9]+(?:\.[0-9]+)?)', 'i'))[1]::NUMERIC BETWEEN 1 AND 10;

-- Backfill non distruttivo RIR derivato da RPE laddove RIR è assente
UPDATE public.exercise_logs
SET rir = ROUND(GREATEST(0, 10 - rpe), 1)
WHERE rir IS NULL
  AND rpe IS NOT NULL
  AND rpe BETWEEN 5 AND 10;

-- Backfill non distruttivo e1RM (Formula Brzycki valida per 1-15 reps con carico > 0)
UPDATE public.exercise_logs
SET estimated_1rm = CASE
    WHEN reps_completed = 1 THEN ROUND(weight_kg, 2)
    ELSE ROUND(weight_kg * (36.0 / (37.0 - reps_completed)), 2)
END
WHERE estimated_1rm IS NULL
  AND is_warmup = false
  AND weight_kg IS NOT NULL AND weight_kg > 0
  AND reps_completed IS NOT NULL AND reps_completed BETWEEN 1 AND 15;

-- -------------------------------------------------------------------------------------
-- 4. ESTENSIONE public.workout_sessions (Durata effettiva + Questionario strutturato)
-- -------------------------------------------------------------------------------------
ALTER TABLE public.workout_sessions
    ADD COLUMN IF NOT EXISTS duration_seconds INTEGER,
    ADD COLUMN IF NOT EXISTS fatigue_score SMALLINT,
    ADD COLUMN IF NOT EXISTS joint_pain_score SMALLINT,
    ADD COLUMN IF NOT EXISTS pump_score SMALLINT;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_sessions_duration_check') THEN
        ALTER TABLE public.workout_sessions
            ADD CONSTRAINT workout_sessions_duration_check CHECK (
                duration_seconds IS NULL OR duration_seconds >= 0
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_sessions_fatigue_check') THEN
        ALTER TABLE public.workout_sessions
            ADD CONSTRAINT workout_sessions_fatigue_check CHECK (
                fatigue_score IS NULL OR fatigue_score BETWEEN 1 AND 5
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_sessions_joint_pain_check') THEN
        ALTER TABLE public.workout_sessions
            ADD CONSTRAINT workout_sessions_joint_pain_check CHECK (
                joint_pain_score IS NULL OR joint_pain_score BETWEEN 1 AND 5
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_sessions_pump_check') THEN
        ALTER TABLE public.workout_sessions
            ADD CONSTRAINT workout_sessions_pump_check CHECK (
                pump_score IS NULL OR pump_score BETWEEN 1 AND 5
            );
    END IF;
END $$;

-- Backfill non distruttivo durata effettiva e punteggi questionario dalle note legacy
UPDATE public.workout_sessions
SET duration_seconds = GREATEST(0, EXTRACT(EPOCH FROM (end_time - start_time))::INTEGER)
WHERE duration_seconds IS NULL
  AND start_time IS NOT NULL
  AND end_time IS NOT NULL
  AND end_time >= start_time;

UPDATE public.workout_sessions
SET fatigue_score = (regexp_match(notes, 'Fatica\s*([1-5])/5', 'i'))[1]::SMALLINT
WHERE fatigue_score IS NULL
  AND notes IS NOT NULL
  AND notes ~* 'Fatica\s*([1-5])/5';

UPDATE public.workout_sessions
SET joint_pain_score = (regexp_match(notes, 'Dolore\s+Articolare\s*([1-5])/5', 'i'))[1]::SMALLINT
WHERE joint_pain_score IS NULL
  AND notes IS NOT NULL
  AND notes ~* 'Dolore\s+Articolare\s*([1-5])/5';

UPDATE public.workout_sessions
SET pump_score = (regexp_match(notes, 'Pump\s*([1-5])/5', 'i'))[1]::SMALLINT
WHERE pump_score IS NULL
  AND notes IS NOT NULL
  AND notes ~* 'Pump\s*([1-5])/5';

-- -------------------------------------------------------------------------------------
-- 5. NUOVA TABELLA: public.athlete_volume_landmarks (Soglie MV/MEV/MAV/MRV personalizzabili)
-- -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.athlete_volume_landmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    coach_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    muscle_group TEXT NOT NULL,
    mv_sets SMALLINT NOT NULL DEFAULT 4 CHECK (mv_sets >= 0 AND mv_sets <= 40),
    mev_sets SMALLINT NOT NULL DEFAULT 8 CHECK (mev_sets >= 0 AND mev_sets <= 40),
    mav_min_sets SMALLINT NOT NULL DEFAULT 12 CHECK (mav_min_sets >= 0 AND mav_min_sets <= 50),
    mav_max_sets SMALLINT NOT NULL DEFAULT 18 CHECK (mav_max_sets >= 0 AND mav_max_sets <= 50),
    mrv_sets SMALLINT NOT NULL DEFAULT 22 CHECK (mrv_sets >= 0 AND mrv_sets <= 60),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT athlete_volume_landmarks_unique UNIQUE (athlete_id, muscle_group),
    CONSTRAINT athlete_volume_landmarks_order_check CHECK (
        mv_sets <= mev_sets AND mev_sets <= mav_min_sets AND mav_min_sets <= mav_max_sets AND mav_max_sets <= mrv_sets
    )
);

CREATE INDEX IF NOT EXISTS idx_athlete_volume_landmarks_athlete ON public.athlete_volume_landmarks(athlete_id);

ALTER TABLE public.athlete_volume_landmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "athlete_volume_landmarks_select_coach_aal2" ON public.athlete_volume_landmarks;
DROP POLICY IF EXISTS "athlete_volume_landmarks_insert_coach_aal2" ON public.athlete_volume_landmarks;
DROP POLICY IF EXISTS "athlete_volume_landmarks_update_coach_aal2" ON public.athlete_volume_landmarks;
DROP POLICY IF EXISTS "athlete_volume_landmarks_delete_coach_aal2" ON public.athlete_volume_landmarks;
DROP POLICY IF EXISTS "athlete_volume_landmarks_select_own_athlete" ON public.athlete_volume_landmarks;

CREATE POLICY "athlete_volume_landmarks_select_coach_aal2" ON public.athlete_volume_landmarks
FOR SELECT TO authenticated
USING (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "athlete_volume_landmarks_insert_coach_aal2" ON public.athlete_volume_landmarks
FOR INSERT TO authenticated
WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "athlete_volume_landmarks_update_coach_aal2" ON public.athlete_volume_landmarks
FOR UPDATE TO authenticated
USING (public.is_coach_aal2() AND coach_id = auth.uid())
WITH CHECK (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "athlete_volume_landmarks_delete_coach_aal2" ON public.athlete_volume_landmarks
FOR DELETE TO authenticated
USING (public.is_coach_aal2() AND coach_id = auth.uid());

CREATE POLICY "athlete_volume_landmarks_select_own_athlete" ON public.athlete_volume_landmarks
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.athletes a
        WHERE a.id = athlete_volume_landmarks.athlete_id
          AND a.auth_user_id = auth.uid()
    )
);

-- Notifica ricaricamento schema cache PostgREST
NOTIFY pgrst, 'reload schema';
