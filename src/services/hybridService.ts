import { supabase } from '../lib/supabase';
import {
  AthleteHybridConnection,
  HybridActivity,
  HybridRecommendation,
  HybridWeeklySummary,
  ManualHybridActivityInput,
} from '../types/hybrid';
import { ParsedEnduranceActivity } from '../utils/enduranceFileParser';

export const formatPaceMinKm = (secPerKm: number | null): string => {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '—';
  const totalSec = Math.round(secPerKm);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')} /km`;
};

export const formatDurationHuman = (seconds: number): string => {
  if (!seconds || seconds <= 0) return '0 min';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins} min`;
};

export const getSportLabelIt = (sportType: string): string => {
  const s = sportType.toLowerCase();
  if (s.includes('trail')) return 'Trail Run';
  if (s.includes('run')) return 'Corsa';
  if (s.includes('ride') || s.includes('cycl') || s.includes('bike')) return 'Bici';
  if (s.includes('row')) return 'Vogatore';
  if (s.includes('swim')) return 'Nuoto';
  if (s.includes('walk')) return 'Camminata';
  if (s.includes('hike')) return 'Trekking';
  if (s.includes('hiit') || s.includes('crossfit') || s.includes('workout')) return 'Condizionamento';
  return sportType || 'Endurance';
};

export const isRunActivity = (sportType: string): boolean => {
  return sportType.toLowerCase().includes('run');
};

export async function fetchAthleteHybridConnection(
  athleteId: string
): Promise<AthleteHybridConnection | null> {
  if (!athleteId) return null;
  const { data, error } = await supabase
    .from('athlete_hybrid_connections')
    .select('id, athlete_id, provider, provider_athlete_id, display_name, is_active, last_synced_at, connected_at, updated_at')
    .eq('athlete_id', athleteId)
    .eq('provider', 'strava')
    .maybeSingle();

  if (error || !data) return null;
  return data as AthleteHybridConnection;
}

export async function fetchAthleteHybridActivities(
  athleteId: string,
  limit = 40
): Promise<HybridActivity[]> {
  if (!athleteId) return [];
  const { data, error } = await supabase
    .from('hybrid_activities')
    .select('id, athlete_id, provider, external_id, name, sport_type, start_date, distance_m, moving_time_s, elapsed_time_s, elevation_gain_m, average_speed_ms, max_speed_ms, average_hr, max_hr, calories, suffer_score, notes, created_at')
    .eq('athlete_id', athleteId)
    .order('start_date', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return (data as HybridActivity[]).map((row) => ({
    ...row,
    distance_m: Number(row.distance_m ?? 0),
    elevation_gain_m: Number(row.elevation_gain_m ?? 0),
    average_speed_ms: row.average_speed_ms !== null ? Number(row.average_speed_ms) : null,
    max_speed_ms: row.max_speed_ms !== null ? Number(row.max_speed_ms) : null,
    average_hr: row.average_hr !== null ? Number(row.average_hr) : null,
    max_hr: row.max_hr !== null ? Number(row.max_hr) : null,
    calories: row.calories !== null ? Number(row.calories) : null,
    suffer_score: row.suffer_score !== null ? Number(row.suffer_score) : null,
  }));
}

export async function getStravaAuthUrl(athleteId: string): Promise<{ url?: string; error?: string }> {
  const redirectUri = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const { data, error } = await supabase.functions.invoke<{ url?: string; error?: string }>(
    'strava-oauth',
    {
      body: {
        action: 'get_auth_url',
        athlete_id: athleteId,
        redirect_uri: redirectUri,
      },
    }
  );
  if (error) return { error: error.message };
  if (data?.error) return { error: data.error };
  return { url: data?.url };
}

export async function exchangeStravaCode(
  athleteId: string,
  code: string
): Promise<{ success: boolean; displayName?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke<{
    success?: boolean;
    display_name?: string;
    error?: string;
  }>('strava-oauth', {
    body: {
      action: 'exchange_code',
      athlete_id: athleteId,
      code,
    },
  });
  if (error) return { success: false, error: error.message };
  if (data?.error || !data?.success) {
    return { success: false, error: data?.error || 'Errore collegamento Strava.' };
  }
  return { success: true, displayName: data.display_name };
}

export async function disconnectStrava(
  athleteId: string
): Promise<{ success: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke<{ success?: boolean; error?: string }>(
    'strava-oauth',
    {
      body: {
        action: 'disconnect',
        athlete_id: athleteId,
      },
    }
  );
  if (error) return { success: false, error: error.message };
  if (data?.error) return { success: false, error: data.error };
  return { success: true };
}

export async function syncStravaActivities(
  athleteId: string,
  days = 30
): Promise<{ success: boolean; syncedCount?: number; error?: string }> {
  const { data, error } = await supabase.functions.invoke<{
    success?: boolean;
    syncedCount?: number;
    error?: string;
  }>('strava-sync', {
    body: { athlete_id: athleteId, days },
  });
  if (error) return { success: false, error: error.message };
  if (data?.error || !data?.success) {
    return { success: false, error: data?.error || 'Errore sincronizzazione Strava.' };
  }
  return { success: true, syncedCount: data.syncedCount ?? 0 };
}

export async function addManualHybridActivity(
  input: ManualHybridActivityInput
): Promise<{ success: boolean; error?: string }> {
  const distanceM = Math.max(0, Number(input.distance_km) * 1000);
  const movingTimeS = Math.max(60, Math.round(Number(input.duration_min) * 60));
  const avgSpeed = distanceM > 0 && movingTimeS > 0 ? distanceM / movingTimeS : null;

  const { error } = await supabase.from('hybrid_activities').insert({
    athlete_id: input.athlete_id,
    provider: 'manual',
    external_id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim() || getSportLabelIt(input.sport_type),
    sport_type: input.sport_type,
    start_date: new Date(input.start_date).toISOString(),
    distance_m: distanceM,
    moving_time_s: movingTimeS,
    elapsed_time_s: movingTimeS,
    elevation_gain_m: 0,
    average_speed_ms: avgSpeed,
    average_hr: input.average_hr ? Number(input.average_hr) : null,
    notes: input.notes?.trim() || null,
  });

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteManualHybridActivity(
  activityId: string
): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase.from('hybrid_activities').delete().eq('id', activityId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function importParsedHybridActivity(
  athleteId: string,
  parsed: ParsedEnduranceActivity
): Promise<{ success: boolean; error?: string }> {
  const avgSpeed =
    parsed.distance_m > 0 && parsed.moving_time_s > 0
      ? parsed.distance_m / parsed.moving_time_s
      : null;

  const { error } = await supabase.from('hybrid_activities').insert({
    athlete_id: athleteId,
    provider: 'manual',
    external_id: `${parsed.sourceFormat}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: parsed.name,
    sport_type: parsed.sport_type,
    start_date: parsed.start_date,
    distance_m: parsed.distance_m,
    moving_time_s: parsed.moving_time_s,
    elapsed_time_s: parsed.moving_time_s,
    elevation_gain_m: parsed.elevation_gain_m,
    average_speed_ms: avgSpeed,
    average_hr: parsed.average_hr,
    max_hr: parsed.max_hr,
    calories: parsed.calories,
    notes: `Importato da file .${parsed.sourceFormat.toUpperCase()}`,
  });

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export function computeHybridSummary(activities: HybridActivity[]): HybridWeeklySummary {
  const now = Date.now();
  const ms7d = 7 * 86400 * 1000;
  const last7 = activities.filter((a) => now - new Date(a.start_date).getTime() <= ms7d);
  const prev7 = activities.filter((a) => {
    const diff = now - new Date(a.start_date).getTime();
    return diff > ms7d && diff <= ms7d * 2;
  });

  const totalKm7d = last7.reduce((sum, a) => sum + a.distance_m / 1000, 0);
  const totalKmPrev7d = prev7.reduce((sum, a) => sum + a.distance_m / 1000, 0);
  const totalMinutes7d = Math.round(last7.reduce((sum, a) => sum + a.moving_time_s, 0) / 60);
  const elevation7d = Math.round(last7.reduce((sum, a) => sum + a.elevation_gain_m, 0));

  const runActs7 = last7.filter((a) => isRunActivity(a.sport_type) && a.distance_m > 0);
  const runKm7d = runActs7.reduce((sum, a) => sum + a.distance_m / 1000, 0);
  const runSec7d = runActs7.reduce((sum, a) => sum + a.moving_time_s, 0);
  const avgPaceSecPerKm = runKm7d > 0 ? runSec7d / runKm7d : null;

  const hrActs7 = last7.filter((a) => a.average_hr && a.average_hr > 0);
  const avgHr7d =
    hrActs7.length > 0
      ? Math.round(hrActs7.reduce((sum, a) => sum + (a.average_hr ?? 0), 0) / hrActs7.length)
      : null;

  return {
    totalKm7d: Math.round(totalKm7d * 10) / 10,
    totalKmPrev7d: Math.round(totalKmPrev7d * 10) / 10,
    totalMinutes7d,
    sessions7d: last7.length,
    avgPaceSecPerKm,
    avgHr7d,
    runKm7d: Math.round(runKm7d * 10) / 10,
    elevation7d,
  };
}

/**
 * Motore regole Hybrid: genera consigli pratici basati su volume, passo, frequenza cardiaca e interferenza con i pesi.
 */
export function generateHybridRecommendations(
  activities: HybridActivity[],
  summary: HybridWeeklySummary
): HybridRecommendation[] {
  const recs: HybridRecommendation[] = [];

  if (activities.length === 0) {
    return [
      {
        id: 'empty',
        level: 'info',
        title: 'Nessuna attività endurance ancora registrata',
        message: 'Collega Strava (compatibile con Apple Watch, Garmin, Polar, Suunto) oppure registra una sessione manuale per ricevere consigli personalizzati.',
      },
    ];
  }

  // 1. Picco improvviso volume (rischio infortuni & interferenza forza)
  if (summary.totalKmPrev7d >= 5 && summary.totalKm7d > summary.totalKmPrev7d * 1.25) {
    const pct = Math.round(((summary.totalKm7d - summary.totalKmPrev7d) / summary.totalKmPrev7d) * 100);
    recs.push({
      id: 'volume-spike',
      level: 'alert',
      title: `Carico endurance in forte aumento (+${pct}%)`,
      message: `Negli ultimi 7 giorni hai coperto ${summary.totalKm7d} km contro ${summary.totalKmPrev7d} km della settimana precedente.`,
      actionHint: 'Evita aumenti oltre il 10-15% e valuta di ridurre di 1 serie gli esercizi pesanti per le gambe.',
    });
  } else if (summary.runKm7d >= 25) {
    recs.push({
      id: 'high-run-volume',
      level: 'warning',
      title: `Alto volume di corsa (${summary.runKm7d} km / 7 gg)`,
      message: 'Un carico di corsa elevato aumenta la fatica periferica su polpacci, femorali e quadricipiti.',
      actionHint: 'Distanziare almeno 24h le corse intense dagli allenamenti di Squat/Stacco.',
    });
  }

  // 2. Controllo intensità media FC
  if (summary.avgHr7d !== null) {
    if (summary.avgHr7d >= 168) {
      recs.push({
        id: 'high-hr',
        level: 'warning',
        title: `Frequenza cardiaca media elevata (${summary.avgHr7d} bpm)`,
        message: 'La maggior parte delle uscite settimanali risulta ad alta intensità: ottimo stimolo, ma alto stress sistemico.',
        actionHint: 'Inserisci almeno 1-2 uscite facili in Zona 2 per costruire base aerobica e favorire il recupero.',
      });
    } else if (summary.avgHr7d <= 148 && summary.totalMinutes7d >= 90) {
      recs.push({
        id: 'good-z2',
        level: 'positive',
        title: `Ottimo lavoro aerobico (${summary.avgHr7d} bpm medi)`,
        message: `Hai accumulato ${summary.totalMinutes7d} min settimanali mantenendo uno stress cardiaco controllato.`,
        actionHint: 'Base ideale per sostenere i carichi in sala pesi senza sovraccaricare il sistema nervoso.',
      });
    }
  }

  // 3. Trend passo corsa (ultime 3 corse vs 3 precedenti)
  const runs = activities.filter((a) => isRunActivity(a.sport_type) && a.distance_m >= 1000 && a.moving_time_s > 0);
  if (runs.length >= 6) {
    const recentPace =
      runs.slice(0, 3).reduce((s, a) => s + a.moving_time_s / (a.distance_m / 1000), 0) / 3;
    const olderPace =
      runs.slice(3, 6).reduce((s, a) => s + a.moving_time_s / (a.distance_m / 1000), 0) / 3;
    const deltaSec = Math.round(olderPace - recentPace);
    if (deltaSec >= 8) {
      recs.push({
        id: 'pace-improving',
        level: 'positive',
        title: `Passo corsa migliorato di ${deltaSec} sec/km`,
        message: `Media ultime 3 corse: ${formatPaceMinKm(recentPace)} (precedenti: ${formatPaceMinKm(olderPace)}).`,
        actionHint: 'Puoi valutare di aggiornare i ritmi target delle ripetute o della soglia.',
      });
    } else if (deltaSec <= -15) {
      recs.push({
        id: 'pace-drop',
        level: 'info',
        title: `Passo leggermente rallentato (${Math.abs(deltaSec)} sec/km)`,
        message: 'Potrebbe essere semplice fatica accumulata dalla sala pesi o uscite più collinari/aerobiche.',
        actionHint: 'Monitora qualità del sonno e sensazioni gambe prima della prossima sessione intensa.',
      });
    }
  }

  if (recs.length === 0) {
    recs.push({
      id: 'balanced',
      level: 'positive',
      title: 'Equilibrio Hybrid sotto controllo',
      message: `${summary.sessions7d} sessioni endurance negli ultimi 7 giorni (${summary.totalKm7d} km • ${summary.totalMinutes7d} min).`,
      actionHint: 'Continua a mantenere progressione graduale tra palestra e corsa.',
    });
  }

  return recs;
}
