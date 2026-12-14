export type AircraftCategory = 'fixed_wing' | 'rotary_apache';

export type FixedWingAircraft = 'F/A-18C' | 'F-16C' | 'F-15C' | 'A-10C';
export type RotaryAircraft = 'AH-64D';
export type AircraftType = FixedWingAircraft | RotaryAircraft;

export interface TelemetryPoint {
  t: number; // seconds from start
  x_ft: number; // East (+X) in feet relative to origin
  y_ft: number; // Altitude MSL (+Y) in feet
  z_ft: number; // South (+Z) in feet (so North is -Z)
  lat?: number;
  lon?: number;
  alt_ft: number;
  agl_ft?: number;
  ias_kts: number;
  tas_kts?: number;
  gs_kts?: number;
  pitch_deg: number;
  bank_deg: number;
  heading_deg: number;
  g_load: number;
  aoa_deg?: number;
  vvi_fpm?: number;
  phase?: string;
  event?: string;
  masked?: boolean;
  target_range_ft?: number;
}

export interface FlightLog {
  id: string;
  filename: string;
  title: string;
  aircraft: AircraftType;
  category: AircraftCategory;
  description: string;
  defaultHardDeckFt: number;
  points: TelemetryPoint[];
  adversaryPoints?: TelemetryPoint[];
}

export type FixedWingCategory =
  | 'energy_management'
  | 'flow_merge'
  | 'pursuit_overshoot'
  | 'defensive_deck_weapons';

export type ApacheCategory =
  | 'masking_unmasking'
  | 'low_alt_safety'
  | 'engagement_egress'
  | 'sa_adaptation';

export type FindingCategory = FixedWingCategory | ApacheCategory;

export type FindingSeverity = 'high' | 'medium' | 'low';

export type FixedWingManeuverType =
  | 'maintain_rate_2c'
  | 'lag_pursuit_energy_save'
  | 'high_yo_yo'
  | 'low_yo_yo'
  | 'radius_defense_2c'
  | 'deck_transition_safe'
  | 'break_and_redefine';

export type ApacheManeuverType =
  | 'mask_and_reposition'
  | 'egress_lateral_low'
  | 'altitude_speed_stabilize'
  | 'pop_up_break_off'
  | 'terrain_contour_shift';

export type AlternativeManeuverType = FixedWingManeuverType | ApacheManeuverType;

export interface AlternativeManeuver {
  type: AlternativeManeuverType;
  start_sec: number;
  duration_sec: number;
  turn_direction: 'left' | 'right' | 'none';
  altitude_delta_ft: number;
  target_speed_kts: number;
  rationale_short: string;
}

export interface DebriefFinding {
  id: string;
  start_sec: number;
  end_sec: number;
  category: FindingCategory;
  severity: FindingSeverity;
  title: string;
  pilot_debrief: string;
  alternative_maneuver: AlternativeManeuver;
}

export interface AiDebriefResponse {
  aircraft: string;
  overall_verdict: string;
  findings: DebriefFinding[];
}

export type ColorMode = 'airspeed' | 'altitude' | 'g_load';
