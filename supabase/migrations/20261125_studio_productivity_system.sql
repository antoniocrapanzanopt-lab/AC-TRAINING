-- =====================================================================================
-- MIGRATION: 20261125_studio_productivity_system.sql
-- DESCRIZIONE:
-- Implementa il sistema Self Leadership & Produttività in AC Content Studio:
-- 1. Estende public.coach_tasks con i 4 Serbatoi (quadrant 1-4), Top 3 giornaliera
--    (top3_date, top3_slot), contatore pomodori (pomodoros_completed) e collegamento
--    opzionale a un contenuto Instagram (linked_content_id).
-- 2. Crea public.coach_daily_reviews per il Check Serale quotidiano.
-- 3. Crea public.coach_reel_audits per l'analisi Reel a 3 livelli (Solo Video / Solo
--    Audio / Solo Testo).
-- 4. Crea public.coach_monthly_focus per l'Unico Elemento Comunicativo del Mese.
-- 5. Applica policy RLS esplicite per operazione con verifica MFA/AAL2 (is_coach_aal2()).
-- =====================================================================================

-- 1. Estensione idempotente di public.coach_tasks (4 Serbatoi + Top 3 + Pomodoro)
ALTER TABLE public.coach_tasks
    ADD COLUMN IF NOT EXISTS quadrant SMALLINT NOT NULL DEFAULT 2,
    ADD COLUMN IF NOT EXISTS top3_date DATE DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS top3_slot SMALLINT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS pomodoros_completed INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS linked_content_id UUID REFERENCES public.instagram_contents(id) ON DELETE SET NULL;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coach_tasks_quadrant_check') THEN
        ALTER TABLE public.coach_tasks
            ADD CONSTRAINT coach_tasks_quadrant_check CHECK (quadrant IN (1, 2, 3, 4));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coach_tasks_top3_slot_check') THEN
        ALTER TABLE public.coach_tasks
            ADD CONSTRAINT coach_tasks_top3_slot_check CHECK (top3_slot IS NULL OR top3_slot IN (1, 2, 3));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coach_tasks_pomodoros_check') THEN
        ALTER TABLE public.coach_tasks
            ADD CONSTRAINT coach_tasks_pomodoros_check CHECK (pomodoros_completed >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_coach_tasks_quadrant_top3
    ON public.coach_tasks(coach_id, quadrant, top3_date, is_completed);

-- 2. Tabella Check Serale: public.coach_daily_reviews
CREATE TABLE IF NOT EXISTS public.coach_daily_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coach_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    review_date DATE NOT NULL,
    completed_top3_count SMALLINT NOT NULL DEFAULT 0 CHECK (completed_top3_count BETWEEN 0 AND 3),
    planned_top3_count SMALLINT NOT NULL DEFAULT 3 CHECK (planned_top3_count BETWEEN 0 AND 3),
    pomodoros_total INTEGER NOT NULL DEFAULT 0 CHECK (pomodoros_total >= 0),
    day_rating SMALLINT CHECK (day_rating IS NULL OR day_rating BETWEEN 1 AND 5),
    what_worked TEXT,
    what_to_improve TEXT,
    tomorrow_planned BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT coach_daily_reviews_coach_date_unique UNIQUE (coach_id, review_date)
);

CREATE INDEX IF NOT EXISTS idx_coach_daily_reviews_date
    ON public.coach_daily_reviews(coach_id, review_date DESC);

-- 3. Tabella Audit Comunicazione Reel (3 livelli): public.coach_reel_audits
CREATE TABLE IF NOT EXISTS public.coach_reel_audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coach_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    content_id UUID REFERENCES public.instagram_contents(id) ON DELETE SET NULL,
    reel_title TEXT NOT NULL,
    video_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    audio_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    text_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    selected_focus_key TEXT,
    selected_focus_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coach_reel_audits_created
    ON public.coach_reel_audits(coach_id, created_at DESC);

-- 4. Tabella Focus Comunicativo Unico del Mese: public.coach_monthly_focus
CREATE TABLE IF NOT EXISTS public.coach_monthly_focus (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coach_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-\d{2}$'),
    category TEXT NOT NULL CHECK (category IN ('video', 'audio', 'text')),
    element_key TEXT NOT NULL,
    element_label TEXT NOT NULL,
    action_rule TEXT,
    source_audit_id UUID REFERENCES public.coach_reel_audits(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT coach_monthly_focus_coach_month_unique UNIQUE (coach_id, month_key)
);

CREATE INDEX IF NOT EXISTS idx_coach_monthly_focus_month
    ON public.coach_monthly_focus(coach_id, month_key DESC);

-- 5. Abilitazione RLS e Policy esplicite per ruolo, operazione e MFA AAL2
ALTER TABLE public.coach_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_daily_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_reel_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_monthly_focus ENABLE ROW LEVEL SECURITY;

-- Policy public.coach_tasks (Coach AAL2 own-only)
DROP POLICY IF EXISTS "Coach manages own tasks" ON public.coach_tasks;
DROP POLICY IF EXISTS "coach_tasks_select_coach_aal2" ON public.coach_tasks;
DROP POLICY IF EXISTS "coach_tasks_insert_coach_aal2" ON public.coach_tasks;
DROP POLICY IF EXISTS "coach_tasks_update_coach_aal2" ON public.coach_tasks;
DROP POLICY IF EXISTS "coach_tasks_delete_coach_aal2" ON public.coach_tasks;

CREATE POLICY "coach_tasks_select_coach_aal2"
    ON public.coach_tasks FOR SELECT TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_tasks_insert_coach_aal2"
    ON public.coach_tasks FOR INSERT TO authenticated
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_tasks_update_coach_aal2"
    ON public.coach_tasks FOR UPDATE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2())
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_tasks_delete_coach_aal2"
    ON public.coach_tasks FOR DELETE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

-- Policy public.coach_daily_reviews (Coach AAL2 own-only)
DROP POLICY IF EXISTS "coach_daily_reviews_select_coach_aal2" ON public.coach_daily_reviews;
DROP POLICY IF EXISTS "coach_daily_reviews_insert_coach_aal2" ON public.coach_daily_reviews;
DROP POLICY IF EXISTS "coach_daily_reviews_update_coach_aal2" ON public.coach_daily_reviews;
DROP POLICY IF EXISTS "coach_daily_reviews_delete_coach_aal2" ON public.coach_daily_reviews;

CREATE POLICY "coach_daily_reviews_select_coach_aal2"
    ON public.coach_daily_reviews FOR SELECT TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_daily_reviews_insert_coach_aal2"
    ON public.coach_daily_reviews FOR INSERT TO authenticated
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_daily_reviews_update_coach_aal2"
    ON public.coach_daily_reviews FOR UPDATE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2())
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_daily_reviews_delete_coach_aal2"
    ON public.coach_daily_reviews FOR DELETE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

-- Policy public.coach_reel_audits (Coach AAL2 own-only)
DROP POLICY IF EXISTS "coach_reel_audits_select_coach_aal2" ON public.coach_reel_audits;
DROP POLICY IF EXISTS "coach_reel_audits_insert_coach_aal2" ON public.coach_reel_audits;
DROP POLICY IF EXISTS "coach_reel_audits_update_coach_aal2" ON public.coach_reel_audits;
DROP POLICY IF EXISTS "coach_reel_audits_delete_coach_aal2" ON public.coach_reel_audits;

CREATE POLICY "coach_reel_audits_select_coach_aal2"
    ON public.coach_reel_audits FOR SELECT TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_reel_audits_insert_coach_aal2"
    ON public.coach_reel_audits FOR INSERT TO authenticated
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_reel_audits_update_coach_aal2"
    ON public.coach_reel_audits FOR UPDATE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2())
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_reel_audits_delete_coach_aal2"
    ON public.coach_reel_audits FOR DELETE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

-- Policy public.coach_monthly_focus (Coach AAL2 own-only)
DROP POLICY IF EXISTS "coach_monthly_focus_select_coach_aal2" ON public.coach_monthly_focus;
DROP POLICY IF EXISTS "coach_monthly_focus_insert_coach_aal2" ON public.coach_monthly_focus;
DROP POLICY IF EXISTS "coach_monthly_focus_update_coach_aal2" ON public.coach_monthly_focus;
DROP POLICY IF EXISTS "coach_monthly_focus_delete_coach_aal2" ON public.coach_monthly_focus;

CREATE POLICY "coach_monthly_focus_select_coach_aal2"
    ON public.coach_monthly_focus FOR SELECT TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_monthly_focus_insert_coach_aal2"
    ON public.coach_monthly_focus FOR INSERT TO authenticated
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_monthly_focus_update_coach_aal2"
    ON public.coach_monthly_focus FOR UPDATE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2())
    WITH CHECK (coach_id = auth.uid() AND public.is_coach_aal2());

CREATE POLICY "coach_monthly_focus_delete_coach_aal2"
    ON public.coach_monthly_focus FOR DELETE TO authenticated
    USING (coach_id = auth.uid() AND public.is_coach_aal2());

NOTIFY pgrst, 'reload schema';
