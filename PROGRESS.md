# DCS Light-3D Debrief & AI Flight Coach — 프로젝트 진행 내역 (`PROGRESS.md`)

이 문서는 **여러 PC에서 작업을 이어갈 때 AI 에이전트와 작업자가 현재 상태와 맥락을 즉시 공유**하기 위한 프로젝트 진행 내역서입니다.

> **새 PC에서 작업 시작 시 에이전트에게 이렇게 요청하세요:**
> `"README.md와 PROGRESS.md를 읽고 현재 상태를 파악한 뒤 다음 작업을 이어가자."`

---

## 1. 현재 상태 요약 (기준 커밋: `bd41ea4`)

- **저장소:** `https://github.com/finalsky77/dcs-light-3d-debrief` (`main` 브랜치)
- **기획서:** [docs/dcs_light_3d_debrief.md](docs/dcs_light_3d_debrief.md)
- **구현 단계:** **Phase 1 ~ Phase 3 핵심 기능 구현 완료**, 프로덕션 빌드(`npm run build`) 통과 확인
- **개발 서버 실행:**
  - 일반 환경: `npm install` → `npm run dev`
  - PowerShell 스크립트 실행 제한 PC: `npm.cmd install` → `npm.cmd run dev`

---

## 2. PC 간 작업 동기화 루틴

1. **작업 시작 전**
   ```bash
   git pull
   npm.cmd install   # package.json 변경 시에만 필요
   ```
2. **작업 중 주의사항**
   - 로컬 전용 API 키나 환경 변수는 `.env.local`에 보관 (`.gitignore`로 자동 제외됨).
   - `node_modules/`, `dist/`는 Git에 올리지 않음.
3. **작업 마무리 시**
   - 아래 **Section 5. 작업 로그**에 오늘 작업 내용과 다음 할 일을 3~5줄로 기록.
   - 커밋 및 푸시:
     ```bash
     git add .
     git commit -m "docs/feat: ..."
     git push
     ```

---

## 3. 구현 완료 내역 및 주요 파일 맵

### Phase 1: 초경량 3D 궤적 뷰어 & 샘플 데이터
- `src/components/FlightViewer3D.tsx`: Three.js 기반 초경량 3D 궤적 뷰어 (기준 그리드, Hard Deck 기준면, 색상 궤적, Nose/Lift 벡터, 타임라인 스크러버)
- `src/data/sampleFlights.ts`: 내장 샘플 3종 (`F-16C_2C_Energy_Bleed.json`, `FA-18C_Deck_Margin_Low.json`, `AH-64D_Mask_Unmask_Egress.json`)
- `src/types/flight.ts`: 비행 텔레메트리 및 AI 응답 타입 정의

### Phase 2: 로컬 요약기 + AI 교관 워크플로 + 3D 대안 궤적
- `src/analyzer/fixedWingSummarizer.ts`: 고정익(`fixed_wing`) 토큰 절약형 로컬 요약기
- `src/analyzer/apacheSummarizer.ts`: 아파치(`rotary_apache`) 토큰 절약형 로컬 요약기
- `src/prompts/fixedWingRubric.ts` / `src/prompts/apacheRubric.ts`: 영문 루브릭 + 한국어 브리핑 출력 프롬프트
- `src/components/AiCoachPanel.tsx`: 프롬프트+요약 복사, AI JSON 붙여넣기 적용, 선택적 OpenAI 호환 API 연동
- `src/data/sampleAiResponses.ts`: 내장 샘플 3종용 기본 AI 교관 응답
- `src/viewer/alternativeTrajectory.ts`: 파라미터 기반 절차적 3D 대안 궤적 생성기

### Phase 3: DCS World 초경량 `Export.lua` 로거
- `dcs-export/TacLightExport.lua`: 5 Hz 샘플링, 2초 주기 메모리 버퍼 `.jsonl` 플러시, 기존 `Export.lua` 훅 체이닝
- `dcs-export/README_KO.md`: DCS World 설치 및 사용 가이드
- `src/utils/flightParser.ts`: `.json`, `.csv`, `.jsonl` 파서 및 위경도(`lat`/`lon`/`alt_ft`) → 로컬 3D 직교좌표 변환

---

## 4. 다음 할 일 / 개선 백로그 (Backlog)

- [ ] DCS World 실비행 테스트: `TacLightExport.lua`로 생성된 `.jsonl` 로그 실제 로딩 및 VR 프레임 영향 확인
- [ ] 실비행 로그 기반 좌표 변환, 기수/리프트 벡터 방향, 대안 궤적 시각적 정확도 점검
- [ ] AI 교관 응답 프롬프트 및 로컬 요약기 파라미터 튜닝
- [ ] (선택) 대용량 로그 성능 최적화 및 번들 코드 스플리팅(`vite.config.ts` 청크 크기 경고 개선)

---

## 5. 작업 로그 (Session Log)

### 2026-12-14
- **완료:**
  - Phase 1~3 초기 구현 및 GitHub 업로드 (`bd41ea4`), 서브 PC 클론 및 빌드 검증 완료, `PROGRESS.md` 작성 (`da0fc34`).
  - `oxlint` 경고 2건 정리(`FlightViewer3D.tsx`, `App.tsx`) 및 `<html lang="ko">` 적용(브라우저 자동 번역 방지).
  - 초급 조종사용 한글 용어·약어 설명 보강, 글씨 크기 확대, `F-16C` 저에너지 상태 BFM 설명(언로드 후 속도 회복 우선) 및 프롬프트 규칙 수정.
  - 3D 뷰어 개선: 아군/적기 마커 크기 2/3 축소, 적기 비행기 형태·자세 반영, 설명 지점 원숫자(`①`, `②`) 마커 및 카드 연동, 우측 상단 적기 상태창 추가, 아군·적기 중앙 지점(`교전 중심 추적`) 카메라 추적 구현.
- **다음 할 일:** DCS 실비행 `.jsonl` 로그 테스트 및 UI/3D 뷰어 추가 개선 사항 도출.
