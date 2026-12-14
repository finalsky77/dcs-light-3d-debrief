import type { AlternativeManeuver, TelemetryPoint } from '../types/flight';

const KT_TO_FPS = 1.68781;
const DEG_TO_RAD = Math.PI / 180;

export interface AlternativeTrajectoryPoint {
  t: number;
  x_ft: number;
  y_ft: number;
  z_ft: number;
  alt_ft: number;
  ias_kts: number;
  heading_deg: number;
}

export interface TrajectoryComparisonMetrics {
  actualEndAltFt: number;
  recommendedEndAltFt: number;
  actualEndIasKts: number;
  recommendedEndIasKts: number;
  actualMinAltFt: number;
  recommendedMinAltFt: number;
  actualMaxG: number;
}

export interface GeneratedAlternativeTrajectory {
  points: AlternativeTrajectoryPoint[];
  metrics: TrajectoryComparisonMetrics;
}

function findPointAtTime(points: TelemetryPoint[], tSec: number): TelemetryPoint {
  if (points.length === 0) {
    throw new Error('No telemetry points');
  }
  let closest = points[0];
  let bestDiff = Math.abs(points[0].t - tSec);
  for (let i = 1; i < points.length; i++) {
    const diff = Math.abs(points[i].t - tSec);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = points[i];
    }
  }
  return closest;
}

function getManeuverTurnRate(type: AlternativeManeuver['type'], dir: AlternativeManeuver['turn_direction']): number {
  if (dir === 'none') return 0;
  const sign = dir === 'left' ? -1 : 1;

  switch (type) {
    case 'break_and_redefine':
    case 'pop_up_break_off':
      return sign * 14.0;
    case 'maintain_rate_2c':
    case 'radius_defense_2c':
      return sign * 11.5;
    case 'lag_pursuit_energy_save':
    case 'deck_transition_safe':
      return sign * 7.5;
    case 'high_yo_yo':
    case 'low_yo_yo':
      return sign * 9.0;
    case 'egress_lateral_low':
    case 'mask_and_reposition':
    case 'terrain_contour_shift':
      return sign * 8.5;
    case 'altitude_speed_stabilize':
      return sign * 3.5;
    default:
      return sign * 8.0;
  }
}

export function generateAlternativeTrajectory(
  actualPoints: TelemetryPoint[],
  maneuver: AlternativeManeuver
): GeneratedAlternativeTrajectory {
  const startPt = findPointAtTime(actualPoints, maneuver.start_sec);
  const endSec = maneuver.start_sec + Math.max(4, maneuver.duration_sec);

  const dt = 0.2;
  const steps = Math.max(10, Math.round(maneuver.duration_sec / dt));
  const altPoints: AlternativeTrajectoryPoint[] = [];

  let x = startPt.x_ft;
  let z = startPt.z_ft;
  let alt = startPt.alt_ft;
  let heading = startPt.heading_deg;
  let ias = startPt.ias_kts;

  const baseTurnRate = getManeuverTurnRate(maneuver.type, maneuver.turn_direction);
  const startAlt = startPt.alt_ft;
  const startIas = startPt.ias_kts;

  let recMinAlt = startAlt;

  altPoints.push({
    t: startPt.t,
    x_ft: x,
    y_ft: alt,
    z_ft: z,
    alt_ft: alt,
    ias_kts: ias,
    heading_deg: heading,
  });

  for (let i = 1; i <= steps; i++) {
    const frac = i / steps;
    const ease = frac * frac * (3 - 2 * frac);

    // Speed smoothly transitions toward target_speed_kts
    ias = startIas + (maneuver.target_speed_kts - startIas) * ease;

    // Altitude profile depends on maneuver type
    if (maneuver.type === 'high_yo_yo') {
      // Climb early, then level/descend slightly onto target
      const arch = Math.sin(frac * Math.PI * 0.75);
      alt = startAlt + maneuver.altitude_delta_ft * arch;
    } else if (maneuver.type === 'low_yo_yo') {
      // Dip first to accelerate, then pull up
      const dip = -Math.sin(frac * Math.PI) * Math.abs(maneuver.altitude_delta_ft || 500) * 0.5;
      alt = startAlt + maneuver.altitude_delta_ft * ease + dip;
    } else {
      alt = startAlt + maneuver.altitude_delta_ft * ease;
    }

    if (alt < recMinAlt) recMinAlt = alt;

    // Turn rate eases in smoothly
    const turnScale = Math.min(1, frac * 3);
    heading = (heading + baseTurnRate * turnScale * dt + 360) % 360;

    const speedFps = Math.max(20, ias) * KT_TO_FPS;
    const rad = heading * DEG_TO_RAD;
    x += Math.sin(rad) * speedFps * dt;
    z += -Math.cos(rad) * speedFps * dt;

    altPoints.push({
      t: Math.round((startPt.t + i * dt) * 10) / 10,
      x_ft: x,
      y_ft: alt,
      z_ft: z,
      alt_ft: Math.round(alt),
      ias_kts: Math.round(ias * 10) / 10,
      heading_deg: Math.round(heading * 10) / 10,
    });
  }

  // Compute actual metrics over the same [start_sec, endSec] window
  const actualWindow = actualPoints.filter((p) => p.t >= maneuver.start_sec && p.t <= endSec);
  const actualEndPt =
    actualWindow.length > 0 ? actualWindow[actualWindow.length - 1] : findPointAtTime(actualPoints, endSec);

  let actualMinAlt = actualEndPt.alt_ft;
  let actualMaxG = 1;
  for (const p of actualWindow) {
    if (p.alt_ft < actualMinAlt) actualMinAlt = p.alt_ft;
    if (p.g_load > actualMaxG) actualMaxG = p.g_load;
  }

  const recEndPt = altPoints[altPoints.length - 1];

  return {
    points: altPoints,
    metrics: {
      actualEndAltFt: Math.round(actualEndPt.alt_ft),
      recommendedEndAltFt: Math.round(recEndPt.alt_ft),
      actualEndIasKts: Math.round(actualEndPt.ias_kts),
      recommendedEndIasKts: Math.round(recEndPt.ias_kts),
      actualMinAltFt: Math.round(actualMinAlt),
      recommendedMinAltFt: Math.round(recMinAlt),
      actualMaxG: Math.round(actualMaxG * 10) / 10,
    },
  };
}
