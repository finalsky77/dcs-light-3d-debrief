import type { FlightLog, TelemetryPoint } from '../types/flight';

export interface FixedWingSegmentSummary {
  start_sec: number;
  end_sec: number;
  phase: string;
  start_ias_kts: number;
  end_ias_kts: number;
  delta_ias_kts: number;
  start_alt_ft: number;
  end_alt_ft: number;
  delta_alt_ft: number;
  specific_energy_delta_ft: number;
  avg_g: number;
  peak_g: number;
  peak_aoa_deg: number | null;
  turn_direction: 'left' | 'right' | 'straight';
  heading_change_deg: number;
  avg_turn_rate_dps: number;
  min_deck_margin_ft: number;
  events: string[];
}

export interface FixedWingFlightSummary {
  aircraft: string;
  duration_sec: number;
  hard_deck_ft: number;
  overall_metrics: {
    min_alt_ft: number;
    max_alt_ft: number;
    min_ias_kts: number;
    max_ias_kts: number;
    peak_g: number;
    peak_aoa_deg: number | null;
    hard_deck_breaches: number;
  };
  segments: FixedWingSegmentSummary[];
  events: Array<{ t: number; event: string; alt_ft: number; ias_kts: number }>;
}

function specificEnergyFt(altFt: number, iasKts: number): number {
  const vFps = iasKts * 1.68781;
  return altFt + (vFps * vFps) / (2 * 32.174);
}

function shortestHeadingDelta(h1: number, h2: number): number {
  let d = ((h2 - h1 + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

export function summarizeFixedWingFlight(
  flight: FlightLog,
  hardDeckFt = flight.defaultHardDeckFt,
  windowSec = 10
): FixedWingFlightSummary {
  const pts = flight.points;
  if (pts.length === 0) {
    throw new Error('Empty telemetry points');
  }

  const duration = Math.round(pts[pts.length - 1].t);
  let minAlt = Infinity;
  let maxAlt = -Infinity;
  let minIas = Infinity;
  let maxIas = -Infinity;
  let peakG = -Infinity;
  let peakAoa: number | null = null;
  let deckBreaches = 0;
  let inBreach = false;

  const allEvents: Array<{ t: number; event: string; alt_ft: number; ias_kts: number }> = [];

  for (const p of pts) {
    if (p.alt_ft < minAlt) minAlt = p.alt_ft;
    if (p.alt_ft > maxAlt) maxAlt = p.alt_ft;
    if (p.ias_kts < minIas) minIas = p.ias_kts;
    if (p.ias_kts > maxIas) maxIas = p.ias_kts;
    if (p.g_load > peakG) peakG = p.g_load;
    if (p.aoa_deg !== undefined) {
      peakAoa = peakAoa === null ? p.aoa_deg : Math.max(peakAoa, p.aoa_deg);
    }
    if (p.alt_ft < hardDeckFt) {
      if (!inBreach) {
        deckBreaches++;
        inBreach = true;
      }
    } else {
      inBreach = false;
    }
    if (p.event) {
      allEvents.push({
        t: Math.round(p.t * 10) / 10,
        event: p.event,
        alt_ft: Math.round(p.alt_ft),
        ias_kts: Math.round(p.ias_kts),
      });
    }
  }

  // Group into fixed time windows
  const segments: FixedWingSegmentSummary[] = [];
  let bucket: TelemetryPoint[] = [];
  let bucketStart = pts[0].t;

  const flushBucket = (arr: TelemetryPoint[]) => {
    if (arr.length < 2) return;
    const first = arr[0];
    const last = arr[arr.length - 1];
    const dt = Math.max(0.1, last.t - first.t);

    let sumG = 0;
    let segPeakG = -Infinity;
    let segPeakAoa: number | null = null;
    let totalHeadingDelta = 0;
    let segMinAlt = Infinity;
    const segEvents: string[] = [];

    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      sumG += p.g_load;
      if (p.g_load > segPeakG) segPeakG = p.g_load;
      if (p.aoa_deg !== undefined) {
        segPeakAoa = segPeakAoa === null ? p.aoa_deg : Math.max(segPeakAoa, p.aoa_deg);
      }
      if (p.alt_ft < segMinAlt) segMinAlt = p.alt_ft;
      if (i > 0) {
        totalHeadingDelta += shortestHeadingDelta(arr[i - 1].heading_deg, p.heading_deg);
      }
      if (p.event) segEvents.push(p.event);
    }

    const avgTurnRate = totalHeadingDelta / dt;
    const turnDir: 'left' | 'right' | 'straight' =
      avgTurnRate < -1.5 ? 'left' : avgTurnRate > 1.5 ? 'right' : 'straight';

    const esStart = specificEnergyFt(first.alt_ft, first.ias_kts);
    const esEnd = specificEnergyFt(last.alt_ft, last.ias_kts);

    const midPhase = arr[Math.floor(arr.length / 2)].phase || 'MANEUVER';

    segments.push({
      start_sec: Math.round(first.t),
      end_sec: Math.round(last.t),
      phase: midPhase,
      start_ias_kts: Math.round(first.ias_kts),
      end_ias_kts: Math.round(last.ias_kts),
      delta_ias_kts: Math.round(last.ias_kts - first.ias_kts),
      start_alt_ft: Math.round(first.alt_ft),
      end_alt_ft: Math.round(last.alt_ft),
      delta_alt_ft: Math.round(last.alt_ft - first.alt_ft),
      specific_energy_delta_ft: Math.round(esEnd - esStart),
      avg_g: Math.round((sumG / arr.length) * 10) / 10,
      peak_g: Math.round(segPeakG * 10) / 10,
      peak_aoa_deg: segPeakAoa !== null ? Math.round(segPeakAoa * 10) / 10 : null,
      turn_direction: turnDir,
      heading_change_deg: Math.round(totalHeadingDelta),
      avg_turn_rate_dps: Math.round(avgTurnRate * 10) / 10,
      min_deck_margin_ft: Math.round(segMinAlt - hardDeckFt),
      events: segEvents,
    });
  };

  for (const p of pts) {
    bucket.push(p);
    if (p.t - bucketStart >= windowSec) {
      flushBucket(bucket);
      bucket = [p];
      bucketStart = p.t;
    }
  }
  if (bucket.length > 1) {
    flushBucket(bucket);
  }

  return {
    aircraft: flight.aircraft,
    duration_sec: duration,
    hard_deck_ft: hardDeckFt,
    overall_metrics: {
      min_alt_ft: Math.round(minAlt),
      max_alt_ft: Math.round(maxAlt),
      min_ias_kts: Math.round(minIas),
      max_ias_kts: Math.round(maxIas),
      peak_g: Math.round(peakG * 10) / 10,
      peak_aoa_deg: peakAoa !== null ? Math.round(peakAoa * 10) / 10 : null,
      hard_deck_breaches: deckBreaches,
    },
    segments,
    events: allEvents,
  };
}
