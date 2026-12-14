import type { AiDebriefResponse } from '../types/flight';

export const SAMPLE_AI_RESPONSES: Record<string, AiDebriefResponse> = {
  'f16-2c-energy-bleed': {
    aircraft: 'F-16C',
    overall_verdict:
      '교전 진입(머지) 초반에 같은 방향으로 돌며 선회 속도 싸움을 거는 2서클(2C, 두 기체가 서로 반대쪽을 향해 큰 원을 그리며 선회율로 승부하는 교전) 선택은 아주 좋았습니다. 하지만 36초 이후 F-16C가 가장 잘 도는 코너 속도(380~420노트)를 지키지 않고 무리하게 8.8G(중력가속도)로 적기 앞쪽을 겨냥해 추격하다가 속도가 크게 떨어졌습니다. 속도가 죽으면 선회 능력도 같이 무너져 적기 앞을 스쳐 지나가는 오버슈트(Overshoot) 위험에 빠지므로, 미리 기수를 살짝 뒤로 빼는 랙 추격(Lag Pursuit)으로 속도를 지키고, 이미 저속에 빠졌다면 선회를 멈추고 언로드(Unload, 조종간 힘을 풀어 저항을 줄임) 후 최대 추력으로 속도부터 회복해야 합니다.',
    findings: [
      {
        id: 'F1',
        start_sec: 36,
        end_sec: 52,
        category: 'pursuit_overshoot',
        severity: 'high',
        title: '무리한 8.8G 선회로 인한 속도 급감 및 적기 추월(오버슈트) 위험',
        pilot_debrief:
          'F-16C는 380~420노트(kts, 약 시속 700~780km) 부근의 코너 속도를 유지할 때 가장 빠르고 오래 돌 수 있습니다. 그런데 36초 구간에서 급하게 사격 각도를 만들려고 조종간을 과하게 당겨 중력가속도가 8.8G를 넘었고, 받음각(AOA, 기수가 진행 방향보다 위쪽으로 들린 각도)이 17.5°까지 치솟으며 공기 저항이 커졌습니다. 그 결과 속도가 395노트에서 235노트로 160노트나 뚝 떨어져 선회력이 무너졌고, 적기의 3/9 라인(적기 좌우 날개 연장선) 앞쪽으로 밀려날 뻔했습니다.',
        alternative_maneuver: {
          type: 'lag_pursuit_energy_save',
          start_sec: 36,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: 750,
          target_speed_kts: 385,
          rationale_short:
            '기수를 적기 꼬리 뒤쪽(랙 추격)으로 살짝 풀어 저항을 줄이고, 고도를 조금 높이며 385노트 코너 속도 유지',
        },
      },
      {
        id: 'F2',
        start_sec: 52,
        end_sec: 68,
        category: 'energy_management',
        severity: 'medium',
        title: '속도가 떨어진 상태에서 무리한 선회 지속으로 고도 손실 확대',
        pilot_debrief:
          '속도가 235노트까지 떨어진 저속 상태에서 계속 4G 선회를 고집하느라, 기체가 고도를 버티지 못하고 15,200피트(ft)에서 12,800피트까지 2,400피트나 가라앉았습니다. 이렇게 속도와 에너지가 바닥난 상태에서는 위로 솟구치는 하이 요요(High Yo-Yo)를 쓸 힘이 없으므로, 즉시 조종간 힘을 풀어 G 부하를 낮추고(언로드, Unload) 최대 추력(애프터버너)으로 수평 또는 완만한 강하 자세에서 코너 속도(365노트 이상)까지 먼저 가속해야 다음 기동이 가능해집니다.',
        alternative_maneuver: {
          type: 'maintain_rate_2c',
          start_sec: 50,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: -300,
          target_speed_kts: 365,
          rationale_short:
            '조종간 G 부하를 풀고(언로드) 최대 추력으로 완만하게 가속해 365노트 코너 속도 회복 후 2서클 선회 재개',
        },
      },
    ],
  },
  'fa18-deck-margin-low': {
    aircraft: 'F/A-18C',
    overall_verdict:
      'F/A-18C 호넷의 장점인 큰 받음각(AOA, 기수를 세워 급격히 도는 능력)을 잘 활용했지만, 아래로 내려가며 싸우는 동안 정해진 최저 안전 고도인 하드 덱(Hard Deck, 5,000피트) 여유를 챙기지 못했습니다. 4,750피트까지 내려가 안전 고도를 침범한 뒤에야 회복 기동을 시작했으므로, 최소 6,000피트 이상에서 미리 기수를 수평이나 위쪽으로 돌려 고도 여유를 확보해야 합니다.',
    findings: [
      {
        id: 'F1',
        start_sec: 22,
        end_sec: 40,
        category: 'energy_management',
        severity: 'high',
        title: '기수를 크게 든 하강 선회로 속도와 고도 여유 동시 소모',
        pilot_debrief:
          '22초부터 받음각(AOA)이 21.5°에 달할 만큼 기수를 세운 채 아래로 파고드는 선회를 계속해, 속도는 365노트에서 220노트로 떨어지고 고도는 10,200피트에서 5,450피트까지 급격히 낮아졌습니다. 호넷은 느린 속도에서도 잘 도는 기체지만, 지면이나 안전 고도 근처에서 속도마저 느려지면 적 공격을 피하거나 다시 올라갈 힘이 남지 않아 매우 위험해집니다.',
        alternative_maneuver: {
          type: 'deck_transition_safe',
          start_sec: 24,
          duration_sec: 14,
          turn_direction: 'right',
          altitude_delta_ft: 900,
          target_speed_kts: 335,
          rationale_short:
            '6,500피트 이상에서 하강을 멈추고 날개 위쪽 방향(리프트 벡터)을 수평 위로 올려 안전 고도 확보',
        },
      },
      {
        id: 'F2',
        start_sec: 43,
        end_sec: 58,
        category: 'defensive_deck_weapons',
        severity: 'high',
        title: '최저 안전 고도(5,000피트) 침범 및 방어 전환 지연',
        pilot_debrief:
          '고도 경고 이후에도 조종간을 풀어 가속하거나 기수를 위로 돌리는 반응이 늦어 결국 4,750피트까지 내려가 하드 덱(최저 안전 고도)을 침범했습니다. 5,500피트 선에 닿기 전에 즉시 2서클 방어 선회나 급격한 방어 선회(브레이크 턴, Break Turn) 후 기수를 세워 고도를 회복하며 전열을 재정비(Redefine)했어야 합니다.',
        alternative_maneuver: {
          type: 'break_and_redefine',
          start_sec: 41,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: 1800,
          target_speed_kts: 350,
          rationale_short:
            '안전 고도에 닿기 전 좌측 급선회 후 즉시 힘을 빼고(언로드) 상승해 고도와 속도 재정비',
        },
      },
    ],
  },
  'ah64-mask-unmask-egress': {
    aircraft: 'AH-64D',
    overall_verdict:
      '초반에 지형 뒤로 몸을 숨기며 낮게 날아가는 초저고도 은폐 비행(NOE)과 잠깐 솟아올라 헬파이어(AGM-114) 미사일을 쏘는 팝업 사격까지는 아주 좋았습니다. 하지만 미사일을 쏜 뒤 20초 넘게 공중에 노출된 채 제자리 비행(호버링)을 유지해 적 레이더 경보 수신기(RWR)에 포착되는 위험을 자초했습니다. 사격 직후에는 바로 옆 낮은 지형 뒤로 내려가 다시 몸을 숨기는(재은폐) 습관이 필요합니다.',
    findings: [
      {
        id: 'A1',
        start_sec: 38,
        end_sec: 58,
        category: 'masking_unmasking',
        severity: 'high',
        title: '사격 후 20초 이상 노출된 제자리 비행(표적에 시선 고정)',
        pilot_debrief:
          '36초에 헬파이어 미사일을 쏜 뒤에도 지면 기준 고도(AGL) 280피트, 속도 20노트의 느리고 훤히 드러난 상태로 58초까지 같은 자리에 머물러 적 대공 무기에 쉽게 노출되었습니다. 공격헬기는 미사일 유도나 명중 여부를 확인하더라도 쏜 직후 바로 고도를 낮춰 능선이나 건물 뒤로 숨거나(Masking) 옆으로 자리를 옮겨야 생존할 수 있습니다.',
        alternative_maneuver: {
          type: 'mask_and_reposition',
          start_sec: 38,
          duration_sec: 14,
          turn_direction: 'left',
          altitude_delta_ft: -190,
          target_speed_kts: 75,
          rationale_short:
            '발사 직후 왼쪽 지형 뒤로 즉시 낮게 내려가 다시 몸을 숨기며(재은폐) 75노트로 위치 이동',
        },
      },
      {
        id: 'A2',
        start_sec: 60,
        end_sec: 75,
        category: 'engagement_egress',
        severity: 'medium',
        title: '방향 전환 없는 직선 이탈로 적 대공포 조준에 노출',
        pilot_debrief:
          '60초 이후 전장을 빠져나갈 때 지면 기준 고도(AGL) 210~220피트를 유지한 채 방향을 거의 틀지 않고 일직선으로 비행해, 적 대공포나 휴대용 지대공 미사일(맨패즈, MANPADS)이 거리를 재고 조준하기 쉬운 움직임을 보였습니다. 이탈할 때는 즉시 고도를 더 낮추면서 옆 방향으로 크게 틀어(측방 저고도 이탈) 적의 조준선에서 벗어나야 합니다.',
        alternative_maneuver: {
          type: 'egress_lateral_low',
          start_sec: 59,
          duration_sec: 14,
          turn_direction: 'right',
          altitude_delta_ft: -140,
          target_speed_kts: 100,
          rationale_short:
            '오른쪽 옆 방향으로 빠르게 틀면서 지면 기준 고도 80피트까지 낮춰 가속 이탈',
        },
      },
    ],
  },
};
