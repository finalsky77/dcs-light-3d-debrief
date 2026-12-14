import type { FlightLog, TelemetryPoint } from '../types/flight';

const KT_TO_FPS = 1.68781;
const DEG_TO_RAD = Math.PI / 180;

interface SegmentSpec {
  duration: number;
  targetIas: number;
  targetAlt: number;
  turnRateDegPerSec: number; // negative = left, positive = right
  gLoad: number;
  aoaDeg: number;
  phase: string;
  masked?: boolean;
  aglOffset?: number;
  events?: Record<number, string>; // relative sec -> event
}

function synthesizeTrack(
  startX: number,
  startZ: number,
  startAlt: number,
  startHeading: number,
  startIas: number,
  segments: SegmentSpec[],
  dt = 0.2
): TelemetryPoint[] {
  const points: TelemetryPoint[] = [];
  let t = 0;
  let x = startX;
  let z = startZ;
  let alt = startAlt;
  let heading = startHeading;
  let ias = startIas;

  for (const seg of segments) {
    const steps = Math.round(seg.duration / dt);
    const startSegAlt = alt;
    const startSegIas = ias;

    for (let i = 0; i < steps; i++) {
      const frac = (i + 1) / steps;
      // Smoothstep easing for realistic transitions
      const ease = frac * frac * (3 - 2 * frac);

      const prevAlt = alt;
      ias = startSegIas + (seg.targetIas - startSegIas) * ease;
      alt = startSegAlt + (seg.targetAlt - startSegAlt) * ease;
      const dAlt = alt - prevAlt;
      const vviFpm = (dAlt / dt) * 60;

      heading = (heading + seg.turnRateDegPerSec * dt + 360) % 360;
      const speedFps = ias * KT_TO_FPS;
      const rad = heading * DEG_TO_RAD;

      // Heading 0 = North (-Z), 90 = East (+X)
      const vx = Math.sin(rad) * speedFps;
      const vz = -Math.cos(rad) * speedFps;
      x += vx * dt;
      z += vz * dt;

      const pitchDeg = Math.max(-45, Math.min(45, Math.atan2(dAlt / dt, speedFps) * (180 / Math.PI) + seg.aoaDeg * 0.25));
      // Bank angle proportional to turn rate & speed
      const bankDeg =
        Math.abs(seg.turnRateDegPerSec) < 0.2
          ? 0
          : Math.max(-85, Math.min(85, seg.turnRateDegPerSec * 4.8));

      const relSec = Math.round((i * dt) * 10) / 10;
      const event = seg.events?.[relSec];

      points.push({
        t: Math.round(t * 10) / 10,
        x_ft: Math.round(x * 10) / 10,
        y_ft: Math.round(alt * 10) / 10,
        z_ft: Math.round(z * 10) / 10,
        alt_ft: Math.round(alt),
        agl_ft: seg.aglOffset !== undefined ? Math.round(alt - seg.aglOffset) : undefined,
        ias_kts: Math.round(ias * 10) / 10,
        tas_kts: Math.round(ias * (1 + alt * 0.000015) * 10) / 10,
        pitch_deg: Math.round(pitchDeg * 10) / 10,
        bank_deg: Math.round(bankDeg * 10) / 10,
        heading_deg: Math.round(heading * 10) / 10,
        g_load: Math.round((seg.gLoad + Math.sin(t * 1.7) * 0.15) * 100) / 100,
        aoa_deg: Math.round(seg.aoaDeg * 10) / 10,
        vvi_fpm: Math.round(vviFpm),
        phase: seg.phase,
        masked: seg.masked,
        event,
      });

      t += dt;
    }
  }

  return points;
}

const f16Track = synthesizeTrack(-12000, 3000, 18000, 90, 440, [
  {
    duration: 18,
    targetIas: 430,
    targetAlt: 17800,
    turnRateDegPerSec: -1.5,
    gLoad: 1.4,
    aoaDeg: 3.5,
    phase: 'INGRESS / MERGE PREP',
    events: { 17: 'MERGE' },
  },
  {
    duration: 18,
    targetIas: 395,
    targetAlt: 16500,
    turnRateDegPerSec: -11.5,
    gLoad: 6.2,
    aoaDeg: 9.0,
    phase: '2C RATE FIGHT',
  },
  {
    duration: 16,
    targetIas: 235,
    targetAlt: 15200,
    turnRateDegPerSec: -15.5,
    gLoad: 8.8,
    aoaDeg: 17.5,
    phase: 'EXCESSIVE G / LEAD BLEED',
    events: { 12: 'OVERSHOOT_RISK' },
  },
  {
    duration: 20,
    targetIas: 275,
    targetAlt: 12800,
    turnRateDegPerSec: -8.0,
    gLoad: 4.1,
    aoaDeg: 13.0,
    phase: 'LOW ENERGY RECOVERY',
  },
  {
    duration: 18,
    targetIas: 385,
    targetAlt: 13400,
    turnRateDegPerSec: 3.5,
    gLoad: 2.0,
    aoaDeg: 4.5,
    phase: 'UNLOAD & EXTEND',
  },
]);

const f16Adversary = synthesizeTrack(12000, -1000, 17500, 270, 405, [
  {
    duration: 18,
    targetIas: 400,
    targetAlt: 17200,
    turnRateDegPerSec: 1.0,
    gLoad: 1.2,
    aoaDeg: 3.0,
    phase: 'ADV MERGE',
  },
  {
    duration: 54,
    targetIas: 385,
    targetAlt: 16200,
    turnRateDegPerSec: -12.0,
    gLoad: 6.0,
    aoaDeg: 8.5,
    phase: 'ADV SUSTAINED 2C',
  },
  {
    duration: 18,
    targetIas: 395,
    targetAlt: 16400,
    turnRateDegPerSec: -9.0,
    gLoad: 4.8,
    aoaDeg: 7.0,
    phase: 'ADV PRESS',
  },
]);

const fa18Track = synthesizeTrack(-9000, -5000, 12500, 130, 390, [
  {
    duration: 22,
    targetIas: 365,
    targetAlt: 10200,
    turnRateDegPerSec: 7.5,
    gLoad: 4.2,
    aoaDeg: 8.5,
    phase: 'DESCENDING MERGE',
    events: { 18: 'MERGE' },
  },
  {
    duration: 18,
    targetIas: 220,
    targetAlt: 5450,
    turnRateDegPerSec: 13.5,
    gLoad: 6.9,
    aoaDeg: 21.5,
    phase: 'HIGH AOA DESCENT',
    events: { 15: 'DECK_WARNING_5500FT' },
  },
  {
    duration: 18,
    targetIas: 245,
    targetAlt: 4750,
    turnRateDegPerSec: -14.0,
    gLoad: 5.8,
    aoaDeg: 18.0,
    phase: 'HARD DECK BREACH / BREAK',
    events: { 6: 'HARD_DECK_BREACH' },
  },
  {
    duration: 27,
    targetIas: 365,
    targetAlt: 7200,
    turnRateDegPerSec: -4.0,
    gLoad: 2.8,
    aoaDeg: 6.0,
    phase: 'CLIMB & REDEFINE',
  },
]);

const ah64Track = synthesizeTrack(-3500, 2200, 1075, 45, 95, [
  {
    duration: 24,
    targetIas: 92,
    targetAlt: 1080,
    turnRateDegPerSec: 1.5,
    gLoad: 1.05,
    aoaDeg: 2.0,
    phase: 'NOE MASKED INGRESS',
    masked: true,
    aglOffset: 1000,
  },
  {
    duration: 14,
    targetIas: 32,
    targetAlt: 1290,
    turnRateDegPerSec: -2.5,
    gLoad: 1.15,
    aoaDeg: 5.0,
    phase: 'UNMASK / POP-UP',
    masked: false,
    aglOffset: 1000,
    events: { 10: 'AGM-114_LAUNCH' },
  },
  {
    duration: 20,
    targetIas: 20,
    targetAlt: 1280,
    turnRateDegPerSec: 0.4,
    gLoad: 1.0,
    aoaDeg: 1.5,
    phase: 'EXPOSED HOVER / FIXATION',
    masked: false,
    aglOffset: 1000,
    events: { 12: 'RWR_LOCK_WARNING' },
  },
  {
    duration: 17,
    targetIas: 65,
    targetAlt: 1210,
    turnRateDegPerSec: 0.5,
    gLoad: 1.1,
    aoaDeg: 3.0,
    phase: 'STRAIGHT-LINE EGRESS',
    masked: false,
    aglOffset: 1000,
  },
  {
    duration: 20,
    targetIas: 108,
    targetAlt: 1080,
    turnRateDegPerSec: -5.5,
    gLoad: 1.3,
    aoaDeg: 4.0,
    phase: 'RE-MASK & DISENGAGE',
    masked: true,
    aglOffset: 1000,
  },
]);

export const SAMPLE_FLIGHTS: FlightLog[] = [
  {
    id: 'f16-2c-energy-bleed',
    filename: 'F-16C_2C_Energy_Bleed.json',
    title: 'F-16C 2C Rate Fight — 과도한 G/리드 추격 에너지 고갈',
    aircraft: 'F-16C',
    category: 'fixed_wing',
    description:
      '18,000 ft에서 430 kts로 머지 후 2C 선회전 도중 과도한 8.8G 리드 추격으로 속도가 235 kts까지 급감하고 오버슈트 위험에 노출된 비행 로그.',
    defaultHardDeckFt: 5000,
    points: f16Track,
    adversaryPoints: f16Adversary,
  },
  {
    id: 'fa18-deck-margin-low',
    filename: 'FA-18C_Deck_Margin_Low.json',
    title: 'F/A-18C Hard Deck 근접 — 하강 교전 및 고도 마진 잠식',
    aircraft: 'F/A-18C',
    category: 'fixed_wing',
    description:
      '12,500 ft에서 하강 교전 중 고받음각(21.5°) 선회를 지속하여 5,000 ft 하드 덱을 4,750 ft까지 침범한 뒤 방어 재정의로 이탈한 로그.',
    defaultHardDeckFt: 5000,
    points: fa18Track,
  },
  {
    id: 'ah64-mask-unmask-egress',
    filename: 'AH-64D_Mask_Unmask_Egress.json',
    title: 'AH-64D 은엄폐/노출 — 팝업 사격 후 과다 노출 및 직선 이탈',
    aircraft: 'AH-64D',
    category: 'rotary_apache',
    description:
      'NOE 저고도 은폐 접근 후 팝업하여 AGM-114를 발사했으나, 20초 이상 노출 정지비행 후 측방 기동 없이 직선 이탈한 아파치 로그.',
    defaultHardDeckFt: 1200,
    points: ah64Track,
  },
];
