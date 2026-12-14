# DCS World 초경량 실시간 로거 (`TacLightExport.lua`) 설치 가이드

VR 플레이 시 Tacview의 실시간 기록으로 인한 프레임타임 스터터링(Stuttering)을 피하기 위해, **5 Hz(0.2초 간격)**로 자항공기(Own-ship) 텔레메트리만 메모리에 버퍼링한 뒤 **2초마다 한 번씩** `.jsonl` 파일로 기록하는 초경량 로거입니다.

---

## 1. 설치 방법

1. 이 저장소의 `dcs-export/TacLightExport.lua` 파일을 아래 경로로 복사합니다.
   - 일반 DCS: `%USERPROFILE%\Saved Games\DCS\Scripts\TacLightExport.lua`
   - OpenBeta: `%USERPROFILE%\Saved Games\DCS.openbeta\Scripts\TacLightExport.lua`
2. 같은 `Scripts\` 폴더에 있는 `Export.lua` 파일을 메모장(또는 VS Code)으로 엽니다. (파일이 없다면 새로 만듭니다.)
3. `Export.lua`의 **맨 마지막 줄**에 아래 한 줄을 추가합니다.
   ```lua
   dofile(lfs.writedir() .. [[Scripts\TacLightExport.lua]])
   ```
4. 저장 후 DCS World를 실행합니다.
   - 기존에 SRS, Helios, Winwing, SimShaker 등을 사용 중이어도 `LuaExportStart`, `LuaExportAfterNextFrame`, `LuaExportStop` 훅을 안전하게 체이닝하므로 충돌하지 않습니다.

---

## 2. 로그 파일 위치 및 불러오기

- 비행을 마치면 아래 경로에 타임스탬프가 붙은 `.jsonl` 파일이 생성됩니다.
  - `%USERPROFILE%\Saved Games\DCS\Logs\TacLight_YYYYMMDD_HHMMSS.jsonl`
- 웹 앱(`DCS Light-3D Debrief`) 상단의 **`로그 불러오기 (JSON/CSV/JSONL)`** 버튼을 눌러 해당 `.jsonl` 파일을 선택하면 즉시 3D 궤적과 AI 교관 디브리프를 확인할 수 있습니다.

---

## 3. 멀티플레이어 서버 주의사항

- 일부 PvP 멀티플레이어 서버는 `Export.lua`의 `LoGetSelfData()` 또는 센서/타기체 데이터 내보내기(`Allow player export` 등)를 서버 설정으로 제한할 수 있습니다.
- 서버가 자체 데이터 내보내기를 차단한 경우, 싱글플레이 / 자체 호스팅 미션 / 데이터 내보내기가 허용된 훈련 서버에서 사용하시기 바랍니다.
