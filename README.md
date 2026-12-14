# DCS Light-3D Debrief & AI Flight Coach

VR 플레이 시 Tacview로 인한 프레임타임 스터터링(Stuttering)을 회피하면서도, 내 비행 궤적을 3D 공간에서 입체적으로 복기하고 **실제 전투기·공격헬기 교관 시각의 AI 자동 리뷰 + 3D 대안 기동 궤적 비교**를 제공하는 초경량 웹 애플리케이션입니다.

- **지원 기체:**
  - 고정익 (`fixed_wing`): F/A-18C, F-16C, F-15C, A-10C
  - 회전익 (`rotary_apache`): AH-64D Apache

---

## 주요 기능 (구현 완료)

### Phase 1: 초경량 3D 궤적 뷰어 & 내장 샘플 데이터
- **초경량 Three.js 렌더링:** 지형 메쉬/건물/구름 배제, 기준 그리드 + 고도 격자 + 반투명 Hard Deck 기준면(조절 가능) + 속도/고도/G-Load 색상 궤적 + 기수 벡터(Nose) & 리프트 벡터(LV) 표시.
- **내장 샘플 3종:**
  - `F-16C_2C_Energy_Bleed.json` (2C 레이트전 과도한 G/리드 추격 에너지 고갈 + 적기 궤적 포함)
  - `FA-18C_Deck_Margin_Low.json` (하강 교전 및 Hard Deck 침범/방어 재정의)
  - `AH-64D_Mask_Unmask_Egress.json` (저고도 은엄폐, 팝업 사격, 과다 노출 및 직선 이탈)
- **타임라인 스크러버:** 재생/일시정지, `0.5x / 1x / 2x / 4x` 배속, 지적 구간 마커 클릭 이동.

### Phase 2: 로컬 요약기 + 영문 AI 판정 프롬프트 + 3D 대안 궤적
- **토큰 절약형 로컬 요약기:**
  - `src/analyzer/fixedWingSummarizer.ts`
  - `src/analyzer/apacheSummarizer.ts`
- **영문 루브릭 + 한국어 교관 브리핑 프롬프트:**
  - `src/prompts/fixedWingRubric.ts`
  - `src/prompts/apacheRubric.ts`
- **무료 웹 AI 호환 워크플로:**
  - "AI 분석용 프롬프트 + 비행 요약 복사" → ChatGPT/Gemini/Claude 웹 채팅에 붙여넣기 → 반환 JSON 붙여넣어 즉시 한국어 교관 카드 & 3D 대안 궤적 생성.
  - 선택적 OpenAI 호환 API 1-클릭 연동 지원.
- **절차적 3D 대안 궤적 생성 (`src/viewer/alternativeTrajectory.ts`):**
  - 실제 궤적에서 분기되는 점선형 시안(Cyan) 대안 곡선 렌더링 및 실제 vs 추천 수치 비교.

### Phase 3: DCS World 초경량 실시간 `Export.lua` 로거
- `dcs-export/TacLightExport.lua`: 5 Hz 샘플링, 메모리 버퍼링 후 2초마다 `.jsonl` 플러시(VR 스터터링 방지), 기존 `Export.lua` 훅 안전 체이닝.
- `dcs-export/README_KO.md`: 설치 및 사용 가이드.
- 웹 앱 로더(`src/utils/flightParser.ts`): `.json`, `.csv`, `.jsonl` 지원 및 `lat`/`lon`/`alt_ft` → 로컬 3D 직교좌표 자동 변환.

---

## 다른 PC에서 이어서 작업하기 (로컬 실행 방법)

```bash
git clone https://github.com/finalsky77/dcs-light-3d-debrief.git
cd dcs-light-3d-debrief
npm install
npm run dev
```

프로덕션 빌드 확인:
```bash
npm run build
```
