export type HybridProvider = 'strava' | 'manual';

export interface AthleteHybridConnection {
  id: string;
  athlete_id: string;
  provider: 'strava';
  provider_athlete_id: string | null;
  display_name: string | null;
  is_active: boolean;
  last_synced_at: string | null;
  connected_at: string;
  updated_at: string;
}

export interface HybridActivity {
  id: string;
  athlete_id: string;
  provider: HybridProvider;
  external_id: string | null;
  name: string;
  sport_type: string;
  start_date: string;
  distance_m: number;
  moving_time_s: number;
  elapsed_time_s: number;
  elevation_gain_m: number;
  average_speed_ms: number | null;
  max_speed_ms: number | null;
  average_hr: number | null;
  max_hr: number | null;
  calories: number | null;
  suffer_score: number | null;
  notes: string | null;
  created_at: string;
}

export interface ManualHybridActivityInput {
  athlete_id: string;
  name: string;
  sport_type: string;
  start_date: string;
  distance_km: number;
  duration_min: number;
  average_hr?: number | null;
  notes?: string;
}

export interface HybridRecommendation {
  id: string;
  level: 'positive' | 'warning' | 'info' | 'alert';
  title: string;
  message: string;
  actionHint?: string;
}

export interface HybridWeeklySummary {
  totalKm7d: number;
  totalKmPrev7d: number;
  totalMinutes7d: number;
  sessions7d: number;
  avgPaceSecPerKm: number | null;
  avgHr7d: number | null;
  runKm7d: number;
  elevation7d: number;
}
