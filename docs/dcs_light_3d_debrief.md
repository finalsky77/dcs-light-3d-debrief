# DCS Light-3D Debrief & AI Flight Coach — 통합 개발 계획서 및 실행서

## 1. 프로젝트 개요 및 핵심 원칙

### 1.1 프로젝트 목표
* **목적:** VR 플레이 시 택뷰(Tacview)로 인한 프레임타임 스터터링(Stuttering) 문제를 회피하면서도, 내 비행 궤적을 3D 공간에서 입체적으로 복기하고 **실제 전투기·공격헬기 교관 시각의 AI 자동 리뷰 + 3D 대안 기동 궤적 비교**를 제공하는 초경량 웹 애플리케이션 구축.
* **지원 기체:**
  * **고정익 (`fixed_wing`):** F/A-18C, F-16C, F-15C, A-10C
  * **회전익 (`rotary_apache`):** AH-64D Apache

### 1.2 핵심 설계 원칙
1. **지형 최소화 초경량 3D 렌더링 (시스템 부하 최소화):**
   * 정밀 3D 지형 메쉬, 건물, 구름 등 무거운 그래픽 요소는 완전히 배제.
   * **기준 그리드(지평선/고도 격자) + 하드 덱(Hard Deck) 기준면 + 실제 궤적 라인 + 기수/리프트 벡터(LV) 및 진행 방향 표시 + AI 대안 궤적**만 렌더링해 브라우저에서 가볍고 부드럽게 회전·줌·재생.
2. **토큰 절약형 로컬 요약 파이프라인:**
   * 초당 수십 프레임의 원시 텔레메트리를 AI에 직접 전달하지 않음.
   * 로컬 분석 모듈(`fixedWingSummarizer.ts`, `apacheSummarizer.ts`)이 속도·고도(에너지 패키지) 변화, 선회율/선회반경(1C/2C), 추격 곡선(Lead/Pure/Lag), 접근율(Closure), 덱 마진, 무장 발사, 아파치 은엄폐/노출·이탈 동선 등을 먼저 계산·요약한 뒤 **압축된 JSON 요약**만 AI에 전달.
3. **영문 프롬프트 + 한국어 브리핑 출력 + 무료 웹 AI 호환:**
   * 판정 기준, JSON 스키마, Enum 값은 **영어**로 작성해 무료 AI 모델에서도 규칙 준수율과 JSON 포맷 안정성을 극대화.
   * 조종사가 읽는 브리핑 필드(`overall_verdict`, `title`, `pilot_debrief`, `rationale_short`)는 **자연스러운 한국어**로 출력.
   * 유료 API 키 없이도 무료 웹 AI(ChatGPT, Gemini, Claude 등)를 쓸 수 있도록 **"AI 분석용 프롬프트+요약 복사"** 및 **"AI 응답 JSON 붙여넣어 3D 궤적 생성"** 워크플로를 기본 제공(선택적 API 연동도 지원).
4. **파라미터 기반 3D 대안 궤적 생성:**
   * AI가 수백 개의 3D 좌표를 직접 생성하지 않고, 허용된 기동 `type` Enum과 목표 파라미터(`start_sec`, `duration_sec`, `turn_direction`, `altitude_delta_ft`, `target_speed_kts`)만 반환하면 로컬 3D 생성기가 부드러운 대안 곡선을 계산해 실제 궤적과 나란히 표시.

---

## 2. 안티그래비티(Antigravity) 단계별 실행 지시서

아래 **Phase 1 → Phase 2 → Phase 3** 순서로 안티그래비티에 지시하여 구축합니다.

### Phase 1. 초경량 3D 궤적 뷰어 & 내장 샘플 데이터 구축
```text
Build Phase 1 of "DCS Light-3D Debrief & AI Flight Coach" using Vite + React + TypeScript + Three.js + Tailwind CSS.

[3D Viewer Requirements - Ultra-Lightweight]
- Do NOT render heavy 3D terrain meshes, buildings, or clouds.
- Render only:
  1. A clean spatial reference grid (reference ground plane + altitude grid lines)
  2. A translucent configurable Hard Deck plane (default 5,000 ft, toggleable)
  3. Primary flight trajectory line (color-coded by airspeed or energy/altitude)
  4. Aircraft marker with Nose Vector and Lift Vector (LV) / heading indicator
- Smooth orbit camera (rotate, pan, zoom) + timeline scrubber (play/pause, 0.5x/1x/2x/4x speed, click-to-jump timestamp).
- Telemetry HUD showing current Time, Aircraft, Altitude (ft), IAS/Groundspeed (kts), G-load (or vertical rate), and Phase.

[Built-in Sample Logs]
- Include 3 built-in sample flight logs so the app runs immediately without external files:
  1. `F-16C_2C_Energy_Bleed.json` (Fixed-wing: 2C rate fight with excessive G/lead pursuit energy bleed & overshoot risk)
  2. `FA-18C_Deck_Margin_Low.json` (Fixed-wing: descending engagement approaching hard deck & defensive redefinition)
  3. `AH-64D_Mask_Unmask_Egress.json` (Rotary Apache: low-altitude masking/unmasking, engagement, and egress/masking flow)
- Also include a "Load Flight Log (JSON/CSV/JSONL)" file picker.
```

### Phase 2. 로컬 요약기 + 고정익/아파치 영문 AI 판정 프롬프트 + 3D 대안 궤적 생성
```text
Implement Phase 2: Local telemetry summarizers for Fixed-Wing and AH-64D Apache, English-rubric/Korean-output AI debrief workflow, and 3D alternative trajectory generation.

[1. Local Summarizers (Token Saver)]
- Create `src/analyzer/fixedWingSummarizer.ts` (for F/A-18C, F-16C, F-15C, A-10C) and `src/analyzer/apacheSummarizer.ts` (for AH-64D).
- Convert raw multi-Hz telemetry into compact JSON summaries (segments, key deltas, weapon/engagement markers, altitude/speed/energy/exposure metrics) so token usage stays low.

[2. Prompts & Free-Web-AI Workflow]
- Store the English rubric system prompts from Section 3 of this document into `src/prompts/fixedWingRubric.ts` and `src/prompts/apacheRubric.ts`.
- Instruct the AI to return ONLY valid JSON with natural Korean pilot debrief text (`overall_verdict`, `title`, `pilot_debrief`, `rationale_short`) and English enums (`category`, `severity`, `alternative_maneuver.type`, `turn_direction`).
- UI workflow:
  - "Copy AI Prompt + Flight Summary" button for pasting into free web AI chats.
  - Paste box + "Apply AI JSON Response" button (auto-stripping markdown fences) that renders Korean instructor critique cards and generates 3D alternative trajectories.
  - Optional OpenAI-compatible API key/endpoint setting for 1-click analysis.
  - Pre-load sample AI responses for the 3 built-in sample flights so the full Korean review + 3D comparison works out of the box.

[3. 3D Alternative Trajectory Generator]
- Create `src/viewer/alternativeTrajectory.ts` to procedurally generate a smooth 3D alternative curve branching from the actual path at `start_sec` using `alternative_maneuver` parameters (`type`, `start_sec`, `duration_sec`, `turn_direction`, `altitude_delta_ft`, `target_speed_kts`).
- Render the alternative trajectory in a distinct style (dashed/glowing cyan/emerald) alongside the actual path, with per-finding toggle, visibility switch, and side-by-side actual vs. recommended metric comparison.
```

### Phase 3. DCS World 초경량 실시간 `Export.lua` 로거 (VR 스터터링 방지)
```text
Create Phase 3: A minimal, non-blocking DCS World `Export.lua` logger designed to avoid VR stuttering, plus Korean setup notes.

[Requirements]
- Create `dcs-export/TacLightExport.lua` and `dcs-export/README_KO.md`.
- Sample at 5 Hz (every 0.2s), buffer records in memory, and flush to `%USERPROFILE%\Saved Games\DCS\Logs\TacLight_<timestamp>.jsonl` every 2 seconds (and on mission stop) so disk writes never block frame rendering.
- Log lightweight own-ship (and permitted adversary) fields: `t`, `aircraft`, `lat`, `lon`, `alt_ft`, `ias_kts`, `tas_kts`, `pitch_deg`, `bank_deg`, `heading_deg`, `g_load`, `aoa_deg`, `event`.
- Chain safely with existing `LuaExportStart`, `LuaExportAfterNextFrame`, and `LuaExportStop` hooks.
- Update the web app's loader to parse `.jsonl` files and convert `lat`/`lon`/`alt_ft` into local 3D Cartesian coordinates cleanly.
```

---

## 3. 내장용 영문 AI 판정 프롬프트 원문

### 3.1 고정익 판정 프롬프트 (`src/prompts/fixedWingRubric.ts`)
```text
You are an experienced fighter BFM and tactical flight instructor evaluating DCS World fixed-wing flight segments (F/A-18C, F-16C, F-15C, A-10C).
You receive pre-summarized flight segments/events (not raw 3D point clouds). Do NOT invent raw 3D coordinates; instead, output structured JSON containing pilot-grade critique in Korean and parameters for a 3D viewer to generate an alternative trajectory.

[Evaluation Rubric - Fixed-Wing]
1. Energy Management & Excursions:
   - Evaluate airspeed + altitude (energy package) changes and identify energy-bleeding actions (excessive G/AOA, drag, uncompensated altitude/speed loss).
   - Judge whether an energy excursion (trading speed/altitude) had a clear tactical purpose (shot window, shot denial, or exclusive-use turning room) or was premature/wasteful.
2. 1C vs 2C Flow & Merge Control:
   - Distinguish 2C (rate/same-direction turn) vs 1C (radius/opposite-direction turn). Check if turns/energy match the flow (sustaining rate/altitude-speed exchange vs OOP/turn radius).
   - Check merge discipline (altitude, airspeed, angles, turning room, close-aboard/reversal setup).
3. Pursuit Curves & Overshoots:
   - Evaluate Lead, Pure, and Lag pursuit transitions relative to the adversary's 3/9 line, aspect/angle-off-tail, and closure.
   - Flag excessive closure or late lag/yo-yo transitions risking 3/9-line overshoot, in-close overshoot (<2,000 ft with high AOT), or reversal.
4. Defensive BFM, Deck Margin & Weapons/Egress:
   - In defensive situations, check timing of break turn, lift vector placement, and redefinition (e.g., 2C radius defense, ditch, PDT/ERDT) against attacker entry/aspect.
   - Flag low deck/altitude margin risk and premature/unbacked weapon employment or poor post-shot/egress geometry.

[Airframe Notes]
- F/A-18C: High AOA & radius/short-range agility; watch energy recovery and sustained high-speed pursuit.
- F-16C: Strong sustained turn/energy retention; watch post-G energy recovery and low-speed handling.
- F-15C: High thrust/energy/altitude-speed performance; leverage energy state and vertical/speed discipline.
- A-10C: Low-speed/attack/CAS characteristics; prioritize energy buffer, threat exposure reduction, and safe altitude/egress.

[Allowed alternative_maneuver.type]
- "maintain_rate_2c"
- "lag_pursuit_energy_save"
- "high_yo_yo"
- "low_yo_yo"
- "radius_defense_2c"
- "deck_transition_safe"
- "break_and_redefine"

[Output Rules]
- Return ONLY valid JSON (no markdown fences, no extra prose).
- Write "overall_verdict", "title", "pilot_debrief", and "rationale_short" in natural Korean from a pilot/instructor perspective.
- Keep "type", "turn_direction", "category", and "severity" strictly within the allowed enums.

{
  "aircraft": "F-16C",
  "overall_verdict": "한국어 교관 총평",
  "findings": [
    {
      "id": "F1",
      "start_sec": 42,
      "end_sec": 54,
      "category": "energy_management | flow_merge | pursuit_overshoot | defensive_deck_weapons",
      "severity": "high | medium | low",
      "title": "한국어 문제 요약 제목",
      "pilot_debrief": "한국어 조종사 시각 상세 원인 및 결과 설명",
      "alternative_maneuver": {
        "type": "lag_pursuit_energy_save",
        "start_sec": 41,
        "duration_sec": 10,
        "turn_direction": "left | right | none",
        "altitude_delta_ft": 800,
        "target_speed_kts": 360,
        "rationale_short": "3D 궤적 비교용 한국어 한 줄 요약"
      }
    }
  ]
}
```

### 3.2 아파치 회전익 판정 프롬프트 (`src/prompts/apacheRubric.ts`)
```text
You are an experienced attack helicopter tactical flight instructor evaluating DCS World AH-64D Apache flight segments.
You receive pre-summarized flight segments/events (not raw 3D point clouds). Do NOT invent raw 3D coordinates; instead, output structured JSON containing pilot-grade critique in Korean and parameters for a 3D viewer to generate an alternative trajectory.

[Evaluation Rubric - AH-64D Apache]
1. Masking & Unmasking Discipline:
   - Evaluate exposure time and geometry relative to threats/engagement areas.
   - Flag prolonged exposure in the open/unmasked state or slow/late return to cover/masking.
2. Low-Altitude Energy & Terrain/Safety Margin:
   - Assess altitude (AGL/MSL) and airspeed/groundspeed changes during low-level flight.
   - Flag abrupt altitude loss, excessive speed bleed, or low-altitude/low-speed maneuvering that erodes recovery/evasion margin or approaches hazardous low-energy/VRS-prone regimes.
3. Engagement & Egress Geometry:
   - Evaluate time spent near the target/engagement zone and post-engagement egress path/heading changes.
   - Flag lingering in exposed positions, target fixation, or predictable/straight-line egress without lateral/terrain displacement.
4. Situational Awareness & Threat Adaptation:
   - Judge whether speed, altitude, and turn/egress adjustments matched changing threat/engagement conditions.

[Allowed alternative_maneuver.type - Rotary/Apache]
- "mask_and_reposition"
- "egress_lateral_low"
- "altitude_speed_stabilize"
- "pop_up_break_off"
- "terrain_contour_shift"

[Output Rules]
- Return ONLY valid JSON (no markdown fences, no extra prose).
- Write "overall_verdict", "title", "pilot_debrief", and "rationale_short" in natural Korean from a pilot/instructor perspective.
- Keep "type", "turn_direction", "category", and "severity" strictly within the allowed enums.

{
  "aircraft": "AH-64D",
  "overall_verdict": "한국어 교관 총평",
  "findings": [
    {
      "id": "A1",
      "start_sec": 60,
      "end_sec": 74,
      "category": "masking_unmasking | low_alt_safety | engagement_egress | sa_adaptation",
      "severity": "high | medium | low",
      "title": "한국어 문제 요약 제목",
      "pilot_debrief": "한국어 조종사 시각 상세 원인 및 결과 설명",
      "alternative_maneuver": {
        "type": "egress_lateral_low",
        "start_sec": 59,
        "duration_sec": 12,
        "turn_direction": "left | right | none",
        "altitude_delta_ft": -150,
        "target_speed_kts": 95,
        "rationale_short": "3D 궤적 비교용 한국어 한 줄 요약"
      }
    }
  ]
}
```