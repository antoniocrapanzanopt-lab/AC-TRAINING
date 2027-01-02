-- =============================================================================
-- Migration: 20261231_hybrid_strava_integration.sql
-- Obiettivo: Integrazione Hybrid / Strava (connessione tracker & attività endurance)
-- Idempotente e conforme alle regole di sicurezza RLS + AAL2 del progetto.
-- =============================================================================

-- 1. Tabella Stato Connessione (visibile ad Atleta/Coach — ZERO token sensibili!)
CREATE TABLE IF NOT EXISTS public.athlete_hybrid_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'strava' CHECK (provider IN ('strava')),
  provider_athlete_id TEXT,
  display_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_synced_at TIMESTAMPTZ,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (athlete_id, provider)
);

-- 2. Tabella Token OAuth (SOLO service_role via Edge Functions — mai esposta al client)
CREATE TABLE IF NOT EXISTS public.strava_oauth_tokens (
  athlete_id UUID PRIMARY KEY REFERENCES public.athletes(id) ON DELETE CASCADE,
  strava_athlete_id TEXT NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  scope TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Tabella Attività Hybrid / Endurance (Strava + inserimento manuale)
CREATE TABLE IF NOT EXISTS public.hybrid_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'strava' CHECK (provider IN ('strava', 'manual')),
  external_id TEXT,
  name TEXT NOT NULL,
  sport_type TEXT NOT NULL DEFAULT 'Run',
  start_date TIMESTAMPTZ NOT NULL,
  distance_m NUMERIC(10, 2) NOT NULL DEFAULT 0,
  moving_time_s INTEGER NOT NULL DEFAULT 0,
  elapsed_time_s INTEGER NOT NULL DEFAULT 0,
  elevation_gain_m NUMERIC(8, 2) NOT NULL DEFAULT 0,
  average_speed_ms NUMERIC(8, 4),
  max_speed_ms NUMERIC(8, 4),
  average_hr NUMERIC(5, 2),
  max_hr NUMERIC(5, 2),
  calories NUMERIC(8, 2),
  suffer_score NUMERIC(8, 2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (athlete_id, provider, external_id)
);

-- Indici prestazionali
CREATE INDEX IF NOT EXISTS idx_hybrid_connections_athlete
  ON public.athlete_hybrid_connections (athlete_id);

CREATE INDEX IF NOT EXISTS idx_hybrid_activities_athlete_date
  ON public.hybrid_activities (athlete_id, start_date DESC);

-- Abilita RLS su tutte le tabelle
ALTER TABLE public.athlete_hybrid_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strava_oauth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hybrid_activities ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- POLICIES: strava_oauth_tokens
-- Nessuna policy per anon/authenticated: accessibile SOLO da Edge Functions (service_role).
-- =============================================================================

-- =============================================================================
-- POLICIES: athlete_hybrid_connections
-- =============================================================================
DROP POLICY IF EXISTS "hybrid_conn_coach_all_aal2" ON public.athlete_hybrid_connections;
CREATE POLICY "hybrid_conn_coach_all_aal2"
  ON public.athlete_hybrid_connections
  FOR ALL
  TO authenticated
  USING (public.is_coach_aal2())
  WITH CHECK (public.is_coach_aal2());

DROP POLICY IF EXISTS "hybrid_conn_athlete_select_own" ON public.athlete_hybrid_connections;
CREATE POLICY "hybrid_conn_athlete_select_own"
  ON public.athlete_hybrid_connections
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = athlete_hybrid_connections.athlete_id
        AND a.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "hybrid_conn_athlete_delete_own" ON public.athlete_hybrid_connections;
CREATE POLICY "hybrid_conn_athlete_delete_own"
  ON public.athlete_hybrid_connections
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = athlete_hybrid_connections.athlete_id
        AND a.auth_user_id = auth.uid()
    )
  );

-- =============================================================================
-- POLICIES: hybrid_activities
-- =============================================================================
DROP POLICY IF EXISTS "hybrid_act_coach_all_aal2" ON public.hybrid_activities;
CREATE POLICY "hybrid_act_coach_all_aal2"
  ON public.hybrid_activities
  FOR ALL
  TO authenticated
  USING (public.is_coach_aal2())
  WITH CHECK (public.is_coach_aal2());

DROP POLICY IF EXISTS "hybrid_act_athlete_select_own" ON public.hybrid_activities;
CREATE POLICY "hybrid_act_athlete_select_own"
  ON public.hybrid_activities
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = hybrid_activities.athlete_id
        AND a.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "hybrid_act_athlete_insert_manual_own" ON public.hybrid_activities;
CREATE POLICY "hybrid_act_athlete_insert_manual_own"
  ON public.hybrid_activities
  FOR INSERT
  TO authenticated
  WITH CHECK (
    provider = 'manual'
    AND EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = hybrid_activities.athlete_id
        AND a.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "hybrid_act_athlete_delete_manual_own" ON public.hybrid_activities;
CREATE POLICY "hybrid_act_athlete_delete_manual_own"
  ON public.hybrid_activities
  FOR DELETE
  TO authenticated
  USING (
    provider = 'manual'
    AND EXISTS (
      SELECT 1 FROM public.athletes a
      WHERE a.id = hybrid_activities.athlete_id
        AND a.auth_user_id = auth.uid()
    )
  );
