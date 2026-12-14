import type { AiDebriefResponse } from '../types/flight';

export const SAMPLE_AI_RESPONSES: Record<string, AiDebriefResponse> = {
  'f16-2c-energy-bleed': {
    aircraft: 'F-16C',
    overall_verdict:
      '머지 초기 2C 레이트 선회 진입은 양호했으나, 36초 이후 코너 속도(380~420 kts)를 유지하지 못하고 과도한 8.8G 리드 추격을 강행해 에너지가 급격히 고갈되었습니다. 이로 인해 선회율 우위를 상실하고 오버슈트 위험에 노출되었으므로, 랙 추격(Lag Pursuit) 전환 또는 하이 요요로 에너지를 보존해야 합니다.',
    findings: [
      {
        id: 'F1',
        start_sec: 36,
        end_sec: 52,
        category: 'pursuit_overshoot',
        severity: 'high',
        title: '과도한 8.8G 리드 추격으로 인한 속도 급감 및 오버슈트 위험',
        pilot_debrief:
          'F-16C의 강점인 지속 선회율(Sustained Turn Rate)을 살리려면 380~420 kts 대역을 유지해야 합니다. 36초 구간에서 스냅샷을 노리며 8.8G 이상을 당겨 받음각(AOA)이 17.5°까지 치솟았고, 속도가 395 kts에서 235 kts로 160 kts 급감했습니다. 결과적으로 선회 반경은 줄지 않고 선회율만 무너져 상대 3/9 라인을 넘길 뻔했습니다.',
        alternative_maneuver: {
          type: 'lag_pursuit_energy_save',
          start_sec: 36,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: 750,
          target_speed_kts: 385,
          rationale_short: '기수를 살짝 랙(Lag)으로 풀고 고도를 소폭 확보하며 385 kts 코너 속도 유지',
        },
      },
      {
        id: 'F2',
        start_sec: 52,
        end_sec: 68,
        category: 'energy_management',
        severity: 'medium',
        title: '저에너지 상태에서 지속 선회 고집으로 고도 손실 확대',
        pilot_debrief:
          '235 kts의 저에너지 상태에서 4G 선회를 계속 유지하느라 고도가 15,200 ft에서 12,800 ft까지 2,400 ft 추가 하락했습니다. 에너지가 고갈된 시점에서는 즉시 G를 풀고(Unload) 수직면(High Yo-Yo)이나 일시적 이탈을 통해 에너지를 먼저 회복해야 교전 주도권을 되찾을 수 있습니다.',
        alternative_maneuver: {
          type: 'high_yo_yo',
          start_sec: 50,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: 1400,
          target_speed_kts: 350,
          rationale_short: 'G를 풀고 하이 요요로 상승해 접근율을 제어하며 에너지 재축적',
        },
      },
    ],
  },
  'fa18-deck-margin-low': {
    aircraft: 'F/A-18C',
    overall_verdict:
      'F/A-18C의 고받음각 선회 능력을 활용했으나, 하강 교전 중 하드 덱(5,000 ft) 마진 관리가 미흡했습니다. 4,750 ft까지 덱을 침범한 뒤에야 방어 기동을 시작했으므로, 최소 6,000 ft 이상에서 선제적으로 수평/상승 선회로 전환해 안전 마진을 확보해야 합니다.',
    findings: [
      {
        id: 'F1',
        start_sec: 22,
        end_sec: 40,
        category: 'energy_management',
        severity: 'high',
        title: '고받음각 하강 선회로 속도 및 고도 마진 동시 잠식',
        pilot_debrief:
          '22초부터 AOA 21.5°에 달하는 고받음각 기동을 하강 상태에서 지속해 속도가 365 kts에서 220 kts로 떨어지고 고도가 10,200 ft에서 5,450 ft까지 급강하했습니다. 호넷은 저속 코너링이 가능하지만 덱 근처에서의 저속·고항력 상태는 회피 기동 여력을 완전히 없앱니다.',
        alternative_maneuver: {
          type: 'deck_transition_safe',
          start_sec: 24,
          duration_sec: 14,
          turn_direction: 'right',
          altitude_delta_ft: 900,
          target_speed_kts: 335,
          rationale_short: '6,500 ft 이상에서 하강을 멈추고 리프트 벡터를 수평 위로 올려 덱 마진 확보',
        },
      },
      {
        id: 'F2',
        start_sec: 43,
        end_sec: 58,
        category: 'defensive_deck_weapons',
        severity: 'high',
        title: '하드 덱(5,000 ft) 침범 및 지연된 방어 재정의(Redefinition)',
        pilot_debrief:
          '고도 경보 이후에도 즉각적인 언로드와 리프트 벡터 전환이 늦어 4,750 ft까지 내려가 하드 덱을 침범했습니다. 5,500 ft 선에서 즉시 2C 반경 방어 또는 브레이크 턴 후 상승 재정의(Break & Redefine)를 수행했어야 합니다.',
        alternative_maneuver: {
          type: 'break_and_redefine',
          start_sec: 41,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: 1800,
          target_speed_kts: 350,
          rationale_short: '덱 도달 전 좌측 브레이크 턴 후 즉시 언로드·상승하여 방어 재정의',
        },
      },
    ],
  },
  'ah64-mask-unmask-egress': {
    aircraft: 'AH-64D',
    overall_verdict:
      '초기 NOE 은폐 접근과 팝업 사격(AGM-114)까지는 적절했으나, 발사 직후 20초 이상 노출된 호버링 상태를 유지해 RWR 락온 경고를 자초했습니다. 사격 후 즉각적인 측방 저고도 이탈 및 재은폐(Mask & Reposition) 절차가 필요합니다.',
    findings: [
      {
        id: 'A1',
        start_sec: 38,
        end_sec: 58,
        category: 'masking_unmasking',
        severity: 'high',
        title: '사격 후 20초 이상 과다 노출 호버링(표적 고착)',
        pilot_debrief:
          '36초에 헬파이어 발사 후에도 고도 280 ft AGL, 속도 20 kts의 노출 상태로 58초까지 제자리에 머물러 적 대공망에 취약해졌습니다. 아파치는 유도/명중 확인이 필요하더라도 즉시 고도를 낮추며 지형 은폐선 아래로 복귀하거나 옆으로 이동해야 합니다.',
        alternative_maneuver: {
          type: 'mask_and_reposition',
          start_sec: 38,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: -190,
          target_speed_kts: 75,
          rationale_short: '발사 직후 좌측 지형 뒤로 즉시 강하·재은폐하며 75 kts로 위치 이동',
        },
      },
      {
        id: 'A2',
        start_sec: 60,
        end_sec: 75,
        category: 'engagement_egress',
        severity: 'medium',
        title: '측방 변위 없는 직선 이탈로 예측 가능한 궤적 노출',
        pilot_debrief:
          '60초 이후 이탈 구간에서 고도 210~220 ft AGL을 유지한 채 침로 변화 없이 직선으로 비행해 대공포 및 맨패즈(MANPADS) 조준이 쉬워졌습니다. 이탈 시에는 즉시 저고도 측방 이탈(Egress Lateral Low)로 사선을 벗어나야 합니다.',
        alternative_maneuver: {
          type: 'egress_lateral_low',
          start_sec: 59,
          duration_sec: 14,
          turn_direction: 'right',
          altitude_delta_ft: -140,
          target_speed_kts: 100,
          rationale_short: '우측 측방으로 급격히 변위하며 80 ft AGL 저고도로 가속 이탈',
        },
      },
    ],
  },
};
