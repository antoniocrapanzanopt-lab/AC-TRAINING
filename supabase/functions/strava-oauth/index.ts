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

interface StravaTokenResponse {
  token_type: string;
  expires_at: number;
  expires_in: number;
  refresh_token: string;
  access_token: string;
  athlete?: {
    id: number;
    firstname?: string;
    lastname?: string;
  };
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

    const body = (await req.json()) as {
      action: "get_auth_url" | "exchange_code" | "disconnect";
      athlete_id?: string;
      code?: string;
      redirect_uri?: string;
    };

    const athleteId = body.athlete_id;
    if (!athleteId) {
      return new Response(JSON.stringify({ error: "athlete_id richiesto" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // Verifica autorizzazione: atleta proprietario oppure coach
    const { data: athleteRow, error: athErr } = await adminClient
      .from("athletes")
      .select("id, auth_user_id")
      .eq("id", athleteId)
      .maybeSingle();

    if (athErr || !athleteRow) {
      return new Response(JSON.stringify({ error: "Atleta non trovato" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const isOwnerAthlete = athleteRow.auth_user_id === user.id;
    if (!isOwnerAthlete) {
      return new Response(
        JSON.stringify({ error: "Solo l'atleta proprietario può collegare o scollegare Strava." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (body.action === "get_auth_url") {
      if (!stravaClientId) {
        return new Response(
          JSON.stringify({ error: "STRAVA_CLIENT_ID non configurato nei secrets Supabase." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const redirectUri = body.redirect_uri || "https://builderathletemanager.com";
      const scope = "read,activity:read_all";
      const url =
        `https://www.strava.com/oauth/authorize` +
        `?client_id=${encodeURIComponent(stravaClientId)}` +
        `&response_type=code` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&approval_prompt=auto` +
        `&scope=${encodeURIComponent(scope)}` +
        `&state=${encodeURIComponent(athleteId)}`;

      return new Response(JSON.stringify({ url }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (body.action === "exchange_code") {
      if (!stravaClientId || !stravaClientSecret) {
        return new Response(
          JSON.stringify({ error: "Credenziali Strava non configurate nei secrets Supabase." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (!body.code) {
        return new Response(JSON.stringify({ error: "Codice OAuth mancante" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const tokenRes = await fetch("https://www.strava.com/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: stravaClientId,
          client_secret: stravaClientSecret,
          code: body.code,
          grant_type: "authorization_code",
        }),
      });

      if (!tokenRes.ok) {
        return new Response(
          JSON.stringify({ error: "Impossibile completare l'autorizzazione con Strava." }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const tokenData = (await tokenRes.json()) as StravaTokenResponse;
      const stravaAthleteId = String(tokenData.athlete?.id ?? "");
      const displayName = [tokenData.athlete?.firstname, tokenData.athlete?.lastname]
        .filter(Boolean)
        .join(" ")
        .trim() || "Atleta Strava";

      // Salva token SOLO nella tabella protetta (mai esposta al client)
      const { error: tokErr } = await adminClient.from("strava_oauth_tokens").upsert(
        {
          athlete_id: athleteId,
          strava_athlete_id: stravaAthleteId,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token,
          expires_at: tokenData.expires_at,
          scope: "read,activity:read_all",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "athlete_id" }
      );
      if (tokErr) throw tokErr;

      // Salva stato pubblico connessione (zero token)
      const { error: connErr } = await adminClient.from("athlete_hybrid_connections").upsert(
        {
          athlete_id: athleteId,
          provider: "strava",
          provider_athlete_id: stravaAthleteId,
          display_name: displayName,
          is_active: true,
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "athlete_id,provider" }
      );
      if (connErr) throw connErr;

      return new Response(
        JSON.stringify({ success: true, display_name: displayName }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (body.action === "disconnect") {
      await adminClient.from("strava_oauth_tokens").delete().eq("athlete_id", athleteId);
      await adminClient
        .from("athlete_hybrid_connections")
        .delete()
        .eq("athlete_id", athleteId)
        .eq("provider", "strava");

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Azione non supportata" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore interno";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
