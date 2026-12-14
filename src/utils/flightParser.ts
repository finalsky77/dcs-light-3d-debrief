import type { AircraftCategory, AircraftType, FlightLog, TelemetryPoint } from '../types/flight';

const FT_PER_DEG_LAT = 364567.2; // approx feet per degree latitude

function detectAircraftType(rawName?: string): { aircraft: AircraftType; category: AircraftCategory } {
  const name = (rawName || '').toUpperCase();
  if (name.includes('AH-64') || name.includes('APACHE') || name.includes('AH64')) {
    return { aircraft: 'AH-64D', category: 'rotary_apache' };
  }
  if (name.includes('18') || name.includes('HORNET')) {
    return { aircraft: 'F/A-18C', category: 'fixed_wing' };
  }
  if (name.includes('15') || name.includes('EAGLE')) {
    return { aircraft: 'F-15C', category: 'fixed_wing' };
  }
  if (name.includes('10') || name.includes('WARTHOG') || name.includes('A-10')) {
    return { aircraft: 'A-10C', category: 'fixed_wing' };
  }
  return { aircraft: 'F-16C', category: 'fixed_wing' };
}

function latLonToLocalFeet(
  lat: number,
  lon: number,
  originLat: number,
  originLon: number
): { x_ft: number; z_ft: number } {
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const x_ft = (lon - originLon) * cosLat * FT_PER_DEG_LAT;
  const z_ft = -(lat - originLat) * FT_PER_DEG_LAT; // North = -Z, South = +Z
  return { x_ft, z_ft };
}

function normalizeRecords(rawRecords: Record<string, unknown>[], filename: string): FlightLog {
  if (rawRecords.length === 0) {
    throw new Error('비행 로그에 유효한 데이터가 없습니다.');
  }

  const first = rawRecords[0];
  const hasLatLon =
    typeof first.lat === 'number' &&
    typeof first.lon === 'number' &&
    !Number.isNaN(first.lat) &&
    !Number.isNaN(first.lon);

  const originLat = hasLatLon ? Number(first.lat) : 0;
  const originLon = hasLatLon ? Number(first.lon) : 0;
  const baseT = typeof first.t === 'number' ? first.t : 0;

  const firstAircraft = String(first.aircraft || '');
  const { aircraft, category } = detectAircraftType(firstAircraft || filename);

  const points: TelemetryPoint[] = [];

  for (let i = 0; i < rawRecords.length; i++) {
    const r = rawRecords[i];
    const tRaw = typeof r.t === 'number' ? r.t - baseT : i * 0.2;
    const altFt = Number(r.alt_ft ?? r.alt ?? r.y_ft ?? 5000);

    let xFt = Number(r.x_ft ?? r.x ?? 0);
    let zFt = Number(r.z_ft ?? r.z ?? 0);

    if (hasLatLon && typeof r.lat === 'number' && typeof r.lon === 'number') {
      const local = latLonToLocalFeet(r.lat, r.lon, originLat, originLon);
      xFt = local.x_ft;
      zFt = local.z_ft;
    }

    const iasKts = Number(r.ias_kts ?? r.ias ?? r.gs_kts ?? r.speed ?? 0);
    const tasKts = r.tas_kts !== undefined ? Number(r.tas_kts) : undefined;
    const pitchDeg = Number(r.pitch_deg ?? r.pitch ?? 0);
    const bankDeg = Number(r.bank_deg ?? r.bank ?? r.roll ?? 0);
    const headingDeg = Number(r.heading_deg ?? r.heading ?? r.hdg ?? 0);
    const gLoad = Number(r.g_load ?? r.g ?? 1);
    const aoaDeg = r.aoa_deg !== undefined ? Number(r.aoa_deg) : undefined;
    const aglFt = r.agl_ft !== undefined ? Number(r.agl_ft) : undefined;
    const event = r.event ? String(r.event) : undefined;
    const phase = r.phase ? String(r.phase) : undefined;

    points.push({
      t: Math.round(tRaw * 100) / 100,
      x_ft: xFt,
      y_ft: altFt,
      z_ft: zFt,
      lat: typeof r.lat === 'number' ? r.lat : undefined,
      lon: typeof r.lon === 'number' ? r.lon : undefined,
      alt_ft: altFt,
      agl_ft: aglFt,
      ias_kts: iasKts,
      tas_kts: tasKts,
      pitch_deg: pitchDeg,
      bank_deg: bankDeg,
      heading_deg: headingDeg,
      g_load: gLoad,
      aoa_deg: aoaDeg,
      phase,
      event,
      masked: typeof r.masked === 'boolean' ? r.masked : aglFt !== undefined ? aglFt < 120 : undefined,
    });
  }

  return {
    id: `custom-${Date.now()}`,
    filename,
    title: `${aircraft} — ${filename}`,
    aircraft,
    category,
    description: `업로드된 비행 로그 (${points.length}개 샘플, ${Math.round(points[points.length - 1].t)}초)`,
    defaultHardDeckFt: category === 'rotary_apache' ? 500 : 5000,
    points,
  };
}

function parseCsv(text: string): Record<string, unknown>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  const records: Record<string, unknown>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const rec: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      const val = cols[idx];
      if (val === undefined || val === '') return;
      const num = Number(val);
      rec[h] = Number.isNaN(num) ? val : num;
    });
    records.push(rec);
  }
  return records;
}

export function parseFlightLogText(text: string, filename: string): FlightLog {
  const lower = filename.toLowerCase();

  if (lower.endsWith('.jsonl') || lower.endsWith('.ndjson')) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const records = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    return normalizeRecords(records, filename);
  }

  if (lower.endsWith('.csv')) {
    const records = parseCsv(text);
    return normalizeRecords(records, filename);
  }

  // Try JSON
  const parsed = JSON.parse(text);
  if (Array.isArray(parsed)) {
    return normalizeRecords(parsed as Record<string, unknown>[], filename);
  }
  if (parsed && Array.isArray(parsed.points)) {
    if (parsed.aircraft && parsed.id && parsed.points[0]?.x_ft !== undefined) {
      return parsed as FlightLog;
    }
    return normalizeRecords(parsed.points as Record<string, unknown>[], filename);
  }
  if (parsed && Array.isArray(parsed.records)) {
    return normalizeRecords(parsed.records as Record<string, unknown>[], filename);
  }

  throw new Error('지원하지 않는 JSON 구조입니다. (배열 또는 points 배열, JSONL, CSV 지원)');
}
