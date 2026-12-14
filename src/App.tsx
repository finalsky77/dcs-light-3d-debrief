import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  FolderOpen,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { AiCoachPanel } from './components/AiCoachPanel';
import { FlightViewer3D } from './components/FlightViewer3D';
import { SAMPLE_AI_RESPONSES } from './data/sampleAiResponses';
import { SAMPLE_FLIGHTS } from './data/sampleFlights';
import type { AiDebriefResponse, ColorMode, FlightLog, TelemetryPoint } from './types/flight';
import { parseFlightLogText } from './utils/flightParser';

function getNearestPoint(points: TelemetryPoint[], t: number): TelemetryPoint | null {
  if (points.length === 0) return null;
  let lo = 0;
  let hi = points.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo].t - t) <= Math.abs(points[hi].t - t) ? points[lo] : points[hi];
}

export function App() {
  const [flights, setFlights] = useState<FlightLog[]>(SAMPLE_FLIGHTS);
  const [selectedFlightId, setSelectedFlightId] = useState<string>(SAMPLE_FLIGHTS[0].id);

  const flight = useMemo(
    () => flights.find((f) => f.id === selectedFlightId) || flights[0],
    [flights, selectedFlightId]
  );

  const [debriefMap, setDebriefMap] = useState<Record<string, AiDebriefResponse>>(SAMPLE_AI_RESPONSES);
  const currentDebrief = debriefMap[flight.id] || null;

  const maxTime = useMemo(
    () => (flight.points.length > 0 ? flight.points[flight.points.length - 1].t : 0),
    [flight]
  );

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  const [hardDeckFt, setHardDeckFt] = useState<number>(flight.defaultHardDeckFt);
  const [showHardDeck, setShowHardDeck] = useState<boolean>(true);
  const [colorMode, setColorMode] = useState<ColorMode>('airspeed');
  const [followAircraft, setFollowAircraft] = useState<boolean>(false);
  const [resetCameraKey, setResetCameraKey] = useState<number>(0);

  const [showAllAlternatives, setShowAllAlternatives] = useState<boolean>(true);
  const [visibleAlternativeIds, setVisibleAlternativeIds] = useState<Record<string, boolean>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectFlight = (nextFlight: FlightLog) => {
    setSelectedFlightId(nextFlight.id);
    setCurrentTime(0);
    setIsPlaying(false);
    setHardDeckFt(nextFlight.defaultHardDeckFt);
    setVisibleAlternativeIds({});
  };

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dtSec = (now - lastTs) / 1000;
      lastTs = now;

      setCurrentTime((prev) => {
        const next = prev + dtSec * playbackSpeed;
        if (next >= maxTime) {
          setIsPlaying(false);
          return maxTime;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed, maxTime]);

  const currentPoint = useMemo(
    () => getNearestPoint(flight.points, currentTime),
    [flight.points, currentTime]
  );

  const currentAdversaryPoint = useMemo(
    () => (flight.adversaryPoints ? getNearestPoint(flight.adversaryPoints, currentTime) : null),
    [flight.adversaryPoints, currentTime]
  );

  const adversaryDistanceFt = useMemo(() => {
    if (!currentPoint || !currentAdversaryPoint) return null;
    const dx = currentAdversaryPoint.x_ft - currentPoint.x_ft;
    const dy = currentAdversaryPoint.y_ft - currentPoint.y_ft;
    const dz = currentAdversaryPoint.z_ft - currentPoint.z_ft;
    return Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz));
  }, [currentPoint, currentAdversaryPoint]);

  const isBelowHardDeck =
    showHardDeck &&
    flight.category === 'fixed_wing' &&
    currentPoint !== null &&
    currentPoint.alt_ft < hardDeckFt;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseFlightLogText(text, file.name);
      setFlights((prev) => [parsed, ...prev]);
      selectFlight(parsed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '파일을 읽을 수 없습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const handleToggleAlternative = (findingId: string) => {
    setVisibleAlternativeIds((prev) => ({
      ...prev,
      [findingId]: prev[findingId] === false ? true : false,
    }));
  };

  const handleJumpToTime = (tSec: number) => {
    setCurrentTime(Math.max(0, Math.min(maxTime, tSec)));
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Top Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan-500/20 text-cyan-400">
              <Crosshair className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-100">
                DCS Light-3D Debrief
              </h1>
              <p className="text-[10px] text-slate-400">
                Ultra-Lightweight 3D Viewer & AI Flight Coach
              </p>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          {/* Sample & Loaded Flight Selector */}
          <select
            value={flight.id}
            onChange={(e) => {
              const next = flights.find((f) => f.id === e.target.value);
              if (next) selectFlight(next);
            }}
            className="max-w-[290px] rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            {flights.map((f) => (
              <option key={f.id} value={f.id}>
                [{f.aircraft}] {f.filename}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv,.jsonl,.ndjson"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-slate-700"
          >
            <FolderOpen className="h-3.5 w-3.5 text-cyan-400" />
            로그 불러오기 (JSON/CSV/JSONL)
          </button>
        </div>

        {/* Viewer Controls */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {/* Color Mode */}
          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 p-0.5">
            <Layers className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
            {(['airspeed', 'altitude', 'g_load'] as ColorMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setColorMode(mode)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                  colorMode === mode
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode === 'airspeed' ? '속도' : mode === 'altitude' ? '고도' : 'G-Load'}
              </button>
            ))}
          </div>

          {/* Hard Deck */}
          <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950 px-2 py-1">
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={showHardDeck}
                onChange={(e) => setShowHardDeck(e.target.checked)}
                className="accent-rose-500"
              />
              Hard Deck
            </label>
            <input
              type="number"
              step={500}
              min={0}
              max={30000}
              value={hardDeckFt}
              onChange={(e) => setHardDeckFt(Number(e.target.value) || 0)}
              className="w-16 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right font-mono text-[11px] text-slate-200"
            />
            <span className="text-[10px] text-slate-500">ft</span>
          </div>

          {/* Camera Follow & Reset */}
          <button
            onClick={() => setFollowAircraft((v) => !v)}
            title={
              flight.adversaryPoints && flight.adversaryPoints.length > 0
                ? '아군과 적기의 중앙 지점을 카메라가 따라갑니다'
                : '내 기체를 카메라가 따라갑니다'
            }
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              followAircraft
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            {flight.adversaryPoints && flight.adversaryPoints.length > 0 ? '교전 중심 추적' : '기체 추적'}
          </button>

          <button
            onClick={() => setResetCameraKey((k) => k + 1)}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
            title="카메라 시점 초기화"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {uploadError && (
        <div className="border-b border-rose-500/40 bg-rose-950/60 px-4 py-1.5 text-xs text-rose-300">
          파일 로드 오류: {uploadError}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left/Center: 3D Viewport + HUD + Timeline */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <FlightViewer3D
              flight={flight}
              currentTime={currentTime}
              hardDeckFt={hardDeckFt}
              showHardDeck={showHardDeck}
              colorMode={colorMode}
              followAircraft={followAircraft}
              findings={currentDebrief?.findings || []}
              visibleAlternativeIds={visibleAlternativeIds}
              showAllAlternatives={showAllAlternatives}
              resetCameraKey={resetCameraKey}
            />

            {/* Floating Telemetry HUD */}
            {currentPoint && (
              <div className="pointer-events-none absolute left-4 top-4 w-72 rounded-lg border border-slate-800/90 bg-slate-950/85 p-3.5 backdrop-blur-sm">
                <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1.5">
                  <span className="font-mono text-sm font-bold text-cyan-400">
                    {flight.aircraft}
                  </span>
                  <span className="font-mono text-sm text-slate-300">
                    T+{currentPoint.t.toFixed(1)}s
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <div>
                    <div className="text-[11px] text-slate-400">고도 (해발 MSL)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {Math.round(currentPoint.alt_ft).toLocaleString()} ft
                      {currentPoint.agl_ft !== undefined && (
                        <span className="ml-1 text-xs text-emerald-400">
                          (지면 {Math.round(currentPoint.agl_ft)})
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">속도 (IAS / GS)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {Math.round(currentPoint.ias_kts)} kts
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">
                      {flight.category === 'rotary_apache' ? '승강률 (VVI)' : '중력(G) / 받음각(AOA)'}
                    </div>
                    <div className="font-mono font-semibold text-slate-100">
                      {flight.category === 'rotary_apache'
                        ? `${currentPoint.vvi_fpm ?? 0} fpm`
                        : `${currentPoint.g_load.toFixed(1)}G${
                            currentPoint.aoa_deg !== undefined
                              ? ` / ${currentPoint.aoa_deg.toFixed(1)}°`
                              : ''
                          }`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">기수 방향 (HDG)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {Math.round(currentPoint.heading_deg).toString().padStart(3, '0')}°
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 border-t border-slate-800 pt-2">
                  <div className="text-[11px] text-slate-400">비행 단계</div>
                  <div className="truncate font-mono text-xs font-medium text-amber-300">
                    {currentPoint.phase || 'FLIGHT'}
                  </div>
                </div>

                {isBelowHardDeck && (
                  <div className="mt-2 flex items-center gap-1.5 rounded border border-rose-500/50 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    최저 안전 고도(Hard Deck) 침범 ({hardDeckFt} ft)
                  </div>
                )}
              </div>
            )}

            {/* Floating Adversary Telemetry HUD (Top Right) */}
            {currentAdversaryPoint && (
              <div className="pointer-events-none absolute right-4 top-4 w-72 rounded-lg border border-rose-500/40 bg-slate-950/85 p-3.5 backdrop-blur-sm">
                <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1.5">
                  <span className="font-mono text-sm font-bold text-rose-400">
                    적기 (Adversary)
                  </span>
                  <span className="font-mono text-sm text-slate-300">
                    T+{currentAdversaryPoint.t.toFixed(1)}s
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <div>
                    <div className="text-[11px] text-slate-400">고도 (해발 MSL)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {Math.round(currentAdversaryPoint.alt_ft).toLocaleString()} ft
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">속도 (IAS / GS)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {Math.round(currentAdversaryPoint.ias_kts)} kts
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">중력(G) / 받음각(AOA)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {currentAdversaryPoint.g_load.toFixed(1)}G
                      {currentAdversaryPoint.aoa_deg !== undefined
                        ? ` / ${currentAdversaryPoint.aoa_deg.toFixed(1)}°`
                        : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">기수 방향 (HDG)</div>
                    <div className="font-mono font-semibold text-slate-100">
                      {Math.round(currentAdversaryPoint.heading_deg).toString().padStart(3, '0')}°
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2">
                  <div>
                    <div className="text-[11px] text-slate-400">비행 단계</div>
                    <div className="truncate font-mono text-xs font-medium text-rose-300">
                      {currentAdversaryPoint.phase || 'ADVERSARY'}
                    </div>
                  </div>
                  {adversaryDistanceFt !== null && (
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">아군과 거리</div>
                      <div className="font-mono text-xs font-semibold text-slate-200">
                        {adversaryDistanceFt.toLocaleString()} ft
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Vector Legend */}
            <div className="pointer-events-none absolute bottom-3 left-4 flex flex-wrap items-center gap-3 rounded-md border border-slate-800/80 bg-slate-950/80 px-3 py-1.5 text-xs text-slate-300 backdrop-blur-sm">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
                기수 방향 (Nose)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-yellow-400" />
                양력 방향 (Lift Vector)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-cyan-400" />
                AI 추천 기동 궤적
              </span>
              {flight.adversaryPoints && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
                  적기 (Adversary)
                </span>
              )}
            </div>
          </div>

          {/* Bottom Timeline Scrubber */}
          <div className="border-t border-slate-800 bg-slate-900/95 px-4 py-2.5">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  if (currentTime >= maxTime) setCurrentTime(0);
                  setIsPlaying((p) => !p);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-cyan-600 text-white transition hover:bg-cyan-500"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>

              {/* Speed Selector */}
              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
                {[0.5, 1, 2, 4].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`rounded px-1.5 py-0.5 font-mono transition ${
                      playbackSpeed === spd
                        ? 'bg-cyan-500/25 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>

              {/* Scrubber Slider with Finding Markers */}
              <div className="relative flex flex-1 flex-col justify-center">
                <input
                  type="range"
                  min={0}
                  max={maxTime || 1}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentTime(Number(e.target.value));
                  }}
                  className="h-1.5 w-full cursor-pointer accent-cyan-400"
                />
                {maxTime > 0 && currentDebrief && (
                  <div className="pointer-events-none relative mt-1 h-1.5 w-full">
                    {currentDebrief.findings.map((f, idx) => {
                      const leftPct = (f.start_sec / maxTime) * 100;
                      const widthPct = Math.max(
                        1.5,
                        ((f.end_sec - f.start_sec) / maxTime) * 100
                      );
                      return (
                        <button
                          key={f.id}
                          onClick={() => handleJumpToTime(f.start_sec)}
                          title={`(${idx + 1}) ${f.title} (${f.start_sec}초~${f.end_sec}초)`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`pointer-events-auto absolute top-0 h-1.5 rounded-full transition hover:h-2 ${
                            f.severity === 'high' ? 'bg-rose-500/80' : 'bg-amber-400/80'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="w-24 shrink-0 text-right font-mono text-xs text-slate-300">
                {currentTime.toFixed(1)}s / {maxTime.toFixed(0)}s
              </div>
            </div>
          </div>
        </div>

        {/* Right: AI Flight Coach Panel */}
        <div className="h-80 w-full shrink-0 lg:h-full lg:w-[460px] xl:w-[490px]">
          <AiCoachPanel
            flight={flight}
            hardDeckFt={hardDeckFt}
            debrief={currentDebrief}
            onApplyDebrief={(res) =>
              setDebriefMap((prev) => ({
                ...prev,
                [flight.id]: res,
              }))
            }
            onJumpToTime={handleJumpToTime}
            visibleAlternativeIds={visibleAlternativeIds}
            onToggleAlternative={handleToggleAlternative}
            showAllAlternatives={showAllAlternatives}
            onToggleShowAllAlternatives={() => setShowAllAlternatives((v) => !v)}
          />
        </div>
      </div>
    </div>
  );
}

export default App;
