import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:4173",
  "https://builderathletemanager.com",
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("Origin");
  const allowedOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : "*";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

interface StravaActivity {
  id: number;
  name: string;
  sport_type?: string;
  type?: string;
  start_date: string;
  distance?: number;
  moving_time?: number;
  elapsed_time?: number;
  total_elevation_gain?: number;
  average_speed?: number;
  max_speed?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  calories?: number;
  suffer_score?: number;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const stravaClientId = Deno.env.get("STRAVA_CLIENT_ID") ?? "";
    const stravaClientSecret = Deno.env.get("STRAVA_CLIENT_SECRET") ?? "";

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json()) as { athlete_id?: string; days?: number };
    const athleteId = body.athlete_id;
    if (!athleteId) {
      return new Response(JSON.stringify({ error: "athlete_id richiesto" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // Verifica autorizzazione: atleta proprietario oppure coach (AAL2)
    const { data: athleteRow } = await adminClient
      .from("athletes")
      .select("id, auth_user_id")
      .eq("id", athleteId)
      .maybeSingle();

    if (!athleteRow) {
      return new Response(JSON.stringify({ error: "Atleta non trovato" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: isCoachAal2 } = await userClient.rpc("is_coach_aal2");
    if (athleteRow.auth_user_id !== user.id && !isCoachAal2) {
      return new Response(JSON.stringify({ error: "Accesso negato" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Recupera token server-side
    const { data: tokenRow } = await adminClient
      .from("strava_oauth_tokens")
      .select("access_token, refresh_token, expires_at")
      .eq("athlete_id", athleteId)
      .maybeSingle();

    if (!tokenRow) {
      return new Response(JSON.stringify({ error: "Account Strava non collegato." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let accessToken = tokenRow.access_token as string;
    const nowUnix = Math.floor(Date.now() / 1000);

    // Refresh automatico se il token è scaduto (o scade entro 5 minuti)
    if (Number(tokenRow.expires_at) <= nowUnix + 300) {
      if (!stravaClientId || !stravaClientSecret) {
        return new Response(
          JSON.stringify({ error: "Credenziali Strava mancanti nei secrets Supabase." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const refreshRes = await fetch("https://www.strava.com/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: stravaClientId,
          client_secret: stravaClientSecret,
          grant_type: "refresh_token",
          refresh_token: tokenRow.refresh_token,
        }),
      });

      if (!refreshRes.ok) {
        return new Response(
          JSON.stringify({ error: "Token Strava scaduto. Ricollega l'account." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const refreshed = (await refreshRes.json()) as {
        access_token: string;
        refresh_token: string;
        expires_at: number;
      };
      accessToken = refreshed.access_token;

      await adminClient
        .from("strava_oauth_tokens")
        .update({
          access_token: refreshed.access_token,
          refresh_token: refreshed.refresh_token,
          expires_at: refreshed.expires_at,
          updated_at: new Date().toISOString(),
        })
        .eq("athlete_id", athleteId);
    }

    const lookbackDays = Math.min(90, Math.max(7, body.days ?? 30));
    const afterUnix = Math.floor((Date.now() - lookbackDays * 86400 * 1000) / 1000);

    const actsRes = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?after=${afterUnix}&per_page=50`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!actsRes.ok) {
      return new Response(
        JSON.stringify({ error: "Errore nel recupero delle attività da Strava." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const activities = (await actsRes.json()) as StravaActivity[];

    if (activities.length > 0) {
      const rows = activities.map((a) => ({
        athlete_id: athleteId,
        provider: "strava",
        external_id: String(a.id),
        name: a.name || a.sport_type || "Attività",
        sport_type: a.sport_type || a.type || "Run",
        start_date: a.start_date,
        distance_m: Number(a.distance ?? 0),
        moving_time_s: Math.round(Number(a.moving_time ?? 0)),
        elapsed_time_s: Math.round(Number(a.elapsed_time ?? 0)),
        elevation_gain_m: Number(a.total_elevation_gain ?? 0),
        average_speed_ms: a.average_speed ?? null,
        max_speed_ms: a.max_speed ?? null,
        average_hr: a.average_heartrate ?? null,
        max_hr: a.max_heartrate ?? null,
        calories: a.calories ?? null,
        suffer_score: a.suffer_score ?? null,
        updated_at: new Date().toISOString(),
      }));

      const { error: upsertErr } = await adminClient
        .from("hybrid_activities")
        .upsert(rows, { onConflict: "athlete_id,provider,external_id" });

      if (upsertErr) throw upsertErr;
    }

    const syncedAt = new Date().toISOString();
    await adminClient
      .from("athlete_hybrid_connections")
      .update({ last_synced_at: syncedAt, updated_at: syncedAt })
      .eq("athlete_id", athleteId)
      .eq("provider", "strava");

    return new Response(
      JSON.stringify({ success: true, syncedCount: activities.length, lastSyncedAt: syncedAt }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore interno";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
