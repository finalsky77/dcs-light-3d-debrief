import type { FlightLog, TelemetryPoint } from '../types/flight';

export interface ApacheSegmentSummary {
  start_sec: number;
  end_sec: number;
  phase: string;
  masked_ratio: number;
  avg_agl_ft: number;
  min_agl_ft: number;
  start_ias_kts: number;
  end_ias_kts: number;
  delta_ias_kts: number;
  heading_change_deg: number;
  lateral_displacement_ft: number;
  events: string[];
}

export interface ApacheFlightSummary {
  aircraft: string;
  duration_sec: number;
  overall_metrics: {
    min_agl_ft: number;
    max_agl_ft: number;
    min_ias_kts: number;
    max_ias_kts: number;
    total_unmasked_sec: number;
    max_continuous_exposure_sec: number;
    low_speed_exposure_sec: number;
  };
  segments: ApacheSegmentSummary[];
  events: Array<{ t: number; event: string; agl_ft: number; ias_kts: number }>;
}

function shortestHeadingDelta(h1: number, h2: number): number {
  let d = ((h2 - h1 + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

export function summarizeApacheFlight(flight: FlightLog, windowSec = 10): ApacheFlightSummary {
  const pts = flight.points;
  if (pts.length === 0) {
    throw new Error('Empty telemetry points');
  }

  const duration = Math.round(pts[pts.length - 1].t);
  let minAgl = Infinity;
  let maxAgl = -Infinity;
  let minIas = Infinity;
  let maxIas = -Infinity;
  let totalUnmaskedSec = 0;
  let currentExposure = 0;
  let maxContinuousExposure = 0;
  let lowSpeedExposureSec = 0;

  const allEvents: Array<{ t: number; event: string; agl_ft: number; ias_kts: number }> = [];

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const dt = i > 0 ? p.t - pts[i - 1].t : 0.2;
    const agl = p.agl_ft ?? p.alt_ft;
    const isMasked = p.masked ?? agl < 120;

    if (agl < minAgl) minAgl = agl;
    if (agl > maxAgl) maxAgl = agl;
    if (p.ias_kts < minIas) minIas = p.ias_kts;
    if (p.ias_kts > maxIas) maxIas = p.ias_kts;

    if (!isMasked) {
      totalUnmaskedSec += dt;
      currentExposure += dt;
      if (currentExposure > maxContinuousExposure) {
        maxContinuousExposure = currentExposure;
      }
      if (p.ias_kts < 35) {
        lowSpeedExposureSec += dt;
      }
    } else {
      currentExposure = 0;
    }

    if (p.event) {
      allEvents.push({
        t: Math.round(p.t * 10) / 10,
        event: p.event,
        agl_ft: Math.round(agl),
        ias_kts: Math.round(p.ias_kts),
      });
    }
  }

  const segments: ApacheSegmentSummary[] = [];
  let bucket: TelemetryPoint[] = [];
  let bucketStart = pts[0].t;

  const flushBucket = (arr: TelemetryPoint[]) => {
    if (arr.length < 2) return;
    const first = arr[0];
    const last = arr[arr.length - 1];

    let maskedCount = 0;
    let sumAgl = 0;
    let segMinAgl = Infinity;
    let totalHeadingDelta = 0;
    const segEvents: string[] = [];

    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const agl = p.agl_ft ?? p.alt_ft;
      const isMasked = p.masked ?? agl < 120;
      if (isMasked) maskedCount++;
      sumAgl += agl;
      if (agl < segMinAgl) segMinAgl = agl;
      if (i > 0) {
        totalHeadingDelta += shortestHeadingDelta(arr[i - 1].heading_deg, p.heading_deg);
      }
      if (p.event) segEvents.push(p.event);
    }

    const dx = last.x_ft - first.x_ft;
    const dz = last.z_ft - first.z_ft;
    const disp = Math.sqrt(dx * dx + dz * dz);
    const midPhase = arr[Math.floor(arr.length / 2)].phase || 'TACTICAL FLIGHT';

    segments.push({
      start_sec: Math.round(first.t),
      end_sec: Math.round(last.t),
      phase: midPhase,
      masked_ratio: Math.round((maskedCount / arr.length) * 100) / 100,
      avg_agl_ft: Math.round(sumAgl / arr.length),
      min_agl_ft: Math.round(segMinAgl),
      start_ias_kts: Math.round(first.ias_kts),
      end_ias_kts: Math.round(last.ias_kts),
      delta_ias_kts: Math.round(last.ias_kts - first.ias_kts),
      heading_change_deg: Math.round(totalHeadingDelta),
      lateral_displacement_ft: Math.round(disp),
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
    overall_metrics: {
      min_agl_ft: Math.round(minAgl),
      max_agl_ft: Math.round(maxAgl),
      min_ias_kts: Math.round(minIas),
      max_ias_kts: Math.round(maxIas),
      total_unmasked_sec: Math.round(totalUnmaskedSec * 10) / 10,
      max_continuous_exposure_sec: Math.round(maxContinuousExposure * 10) / 10,
      low_speed_exposure_sec: Math.round(lowSpeedExposureSec * 10) / 10,
    },
    segments,
    events: allEvents,
  };
}
