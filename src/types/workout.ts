export interface WorkoutFolder {
  id: string;
  coach_id: string;
  parent_id?: string | null;
  name: string;
  color?: string;
  created_at?: string;
  updated_at?: string;
}

export type WorkoutPhaseType =
  | 'accumulo'
  | 'intensificazione'
  | 'forza_peaking'
  | 'deload'
  | 'cut_prep'
  | 'mantenimento'
  | 'tecnico_rehab';

export interface WorkoutTemplate {
  id: string;
  title: string;
  description?: string;
  coach_id: string;
  folder_id?: string | null;
  is_template: boolean;
  parent_template_id?: string | null;
  total_weeks?: number;
  estimated_duration_minutes?: string | number;
  phase_type?: WorkoutPhaseType | null;
  priority_muscles?: string[];
  target_rpe_range?: string | null;
  created_at: string;
  updated_at: string;
}

export type ExerciseProgressionMode = 
  | 'none' 
  | 'linked_template' 
  | 'custom_rule' 
  | 'ai_suggested_pending';

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_catalog_id?: string | null;
  name: string;
  sets: number;
  reps_target: string;
  rest_seconds: number;
  order_index: number;
  notes?: string;
  day_name?: string;
  week_number?: number;
  target_weight?: string;
  rir_target?: string;
  target_rpe?: number | null;
  target_intensity_pct?: number | null;
  is_warmup?: boolean;
  tut?: string;
  is_time_based?: boolean;
  duration_seconds?: number;
  alternative_exercise?: string;
  video_url?: string;
  
  // Progression Builder Embedded fields
  progression_rule_id?: string;
  progression_mode?: ExerciseProgressionMode;
  progression_summary?: string;
  last_progression_result?: string;
  next_progression_action?: string;

  // Superset & Circuit Linking
  group_tag?: string;
  order_label?: string;
}

export interface AthleteAssignedWorkout {
  id: string;
  athlete_id: string;
  workout_id: string;
  assigned_by: string;
  assigned_date: string;
  start_date?: string;
  target_sessions_per_week?: number | null;
  is_active: boolean;
  workout?: WorkoutTemplate; // joined data
  athlete?: {
    id: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    status?: string;
  };
}

export interface WorkoutSession {
  id: string;
  athlete_id: string;
  workout_id: string;
  start_time: string;
  end_time?: string;
  notes?: string;
  rpe?: number;
  duration_seconds?: number | null;
  fatigue_score?: number | null;
  joint_pain_score?: number | null;
  pump_score?: number | null;
  status?: 'completed' | 'skipped' | 'in_progress';
  skip_reason?: string;
  skip_notes?: string;
  coach_justified?: boolean | null;
  coach_feedback?: string;
  week_number?: number;
  day_name?: string;
}

export interface ExerciseLog {
  id: string;
  session_id: string;
  exercise_id: string;
  set_number: number;
  reps_completed: number;
  weight_kg: number;
  rpe?: number | null;
  rir?: number | null;
  is_warmup?: boolean;
  estimated_1rm?: number | null;
  notes?: string;
}
