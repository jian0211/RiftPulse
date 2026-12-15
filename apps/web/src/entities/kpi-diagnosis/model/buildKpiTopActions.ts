import type { CompetencyId, CrossDiagnosisPatternId, KpiId } from '@riftpulse/domain';
import { COMPETENCY_BLUEPRINTS } from './crossDiagnosisSpecs.ts';
import type { DataGapSuggestion } from './crossDiagnosisTypes.ts';
import type { KpiScorecardRow, TopActionItem } from './kpiTypes.ts';

type ActionBuilderCtx = {
  row: KpiScorecardRow;
  rank: 1 | 2 | 3;
  competencyLabel: string;
  patternId: CrossDiagnosisPatternId | null;
  targetLabel: string;
};

type KpiActionBuilder = (ctx: ActionBuilderCtx) => TopActionItem;

const KPI_ACTION_BUILDERS: Readonly<Record<KpiId, KpiActionBuilder>> = {
  ind_gd_csd_15: ({ row, rank, competencyLabel, targetLabel }) => {
    const isPassing = row.status === 'pass';
    return {
      rank,
      kpiId: row.id,
      competencyId: row.competencyId,
      competencyLabel,
      pillarId: row.pillarId,
      metricKey: 'lane_diff_15',
      difficulty: 'medium',
      title: isPassing
        ? '15분 라인 우위 → 중반 첫 턴 전환 고정'
        : '15분 격차 -300G / -10CS 방어선 복구',
      situation: `0~14분 라인전 구간 (${targetLabel} 현재 ${row.actualDisplay}, 충족률 ${
        row.passRatePct ?? 0
      }%)`,
      problem: isPassing
        ? '라인전 격차는 기준치를 충족했으나, 우위를 14분 이후 오브젝트 턴으로 넘기는 전환 속도를 일정하게 유지해야 합니다.'
        : '15분 기준치(0G / 0CS, 불리 상성 -300G / -10CS) 대비 초반 손실이 누적되어 첫 전령·2용 교전 체급이 밀리고 있습니다.',
      action: isPassing
        ? '13~14분 대포 웨이브를 먼저 밀어 넣은 뒤, 귀환 40초 전 미드·정글과 2용 시야 선점 턴을 고정으로 선언하세요.'
        : '불리한 상성에서는 1~2차 웨이브 3웨이브 크래시 후 당겨지는 구도에서 무리한 1:1 딜교를 멈추고, 6레벨 전 CS 손실 -10개 이내 방어를 1순위로 두세요.',
      currentValue: row.actualDisplay,
      goalValue: 'GD@15 ≥ 0G (불리 상성 -300G 이내)',
    };
  },

  ind_cspm: ({ row, rank, competencyLabel, patternId, targetLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'lane_diff_15',
    difficulty: 'easy',
    title:
      patternId === 'team_high_ind_low'
        ? '조기 합류·로밍 전 빅웨이브 정리 후 이동'
        : '중반(14~22분) 사이드 웨이브 누수 차단 (CS/min ≥ 6.5)',
    situation: `14분 이후 라인 스왑 및 합류 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem:
      patternId === 'team_high_ind_low'
        ? '팀 운영 참여는 높지만 본인 라인 미니언을 정리하지 않은 조기 합류가 반복돼 분당 CS가 기준치(6.5~7.0) 아래로 떨어졌습니다.'
        : '분당 CS가 라이너 마지노선(6.5~7.0)에 미달하여 2코어 타이밍(18~20분) 화력 공백이 발생합니다.',
    action:
      '교전·오브젝트 합류 전 반드시 근접 미니언 1웨이브 이상을 포탑에 박아 넣은 뒤 움직이고, 15분 이후 미드 대치 30초 이상 교착 시 즉시 사이드 웨이브를 수거하세요.',
    currentValue: row.actualDisplay,
    goalValue: '라이너 CS/min ≥ 6.5 ~ 7.0',
  }),

  ind_solo_deaths: ({ row, rank, competencyLabel, targetLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'fatal_deaths',
    difficulty: 'easy',
    title: '시야 없는 사이드·오브젝트 60초 전 고립 데스 ≤ 1.0회 억제',
    situation: `14분 이후 사이드 푸시 및 오브젝트 1분 전 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem:
      '게임당 고립 데스가 기준치(≤ 1.0회)를 초과하여, 교환 이득 없는 공짜 데스가 상대 오브젝트·포탑 턴으로 직결되고 있습니다.',
    action:
      '상대 정글·서폿 위치가 미니맵에서 5초 이상 사라졌거나 강가 와드가 0개인 상태에서는 2차 포탑 선 너머 사이드 푸시를 즉시 중단하고 아군 쪽 부시에서 경험치만 챙기세요.',
    currentValue: row.actualDisplay,
    goalValue: '게임당 고립·솔로 데스 ≤ 1.0회',
  }),

  ind_dmg_per_gold: ({ row, rank, competencyLabel, targetLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'gold_efficiency_kp',
    difficulty: 'medium',
    title: '획득 골드 대비 실질 교전 화력(DMG/Gold ≥ 1.0) 끌어올리기',
    situation: `15분 이후 중후반 한타 및 소규모 교전 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem:
      '획득 골드 대비 챔피언 딜량 효율이 기준(1.0)에 못 미쳐, 자원을 투자한 코어 아이템 타이밍에 교전 영향력이 부족합니다.',
    action:
      '상대 핵심 CC·돌진기 1개가 빠진 타이밍을 보이스로 확인한 뒤 2차 진입으로 딜 각을 열고, 오브젝트 교전 전 포킹·앞라인 타격으로 선제 체력 우위를 만드세요.',
    currentValue: row.actualDisplay,
    goalValue: 'DMG/Gold ≥ 1.00',
  }),

  ind_vspm: ({ row, rank, competencyLabel, targetLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'vision_habits',
    difficulty: 'easy',
    title: '교전 1분 전 핵심 길목 선시야 확보 (개인 VSPM 기준 충족)',
    situation: `오브젝트 생성 60초 전 및 라인전 5~14분 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem:
      '개인 분당 시야 점수가 포지션 기준(라이너 1.0 / 정글·서폿 2.0)에 미달해 상대 정글 동선 추론과 선공권 확보가 늦어집니다.',
    action:
      '9레벨 직후 렌즈/망원경 전환을 고정하고, 오브젝트 60초 전 귀환 타이밍마다 인벤토리에 제어와드 1칸을 남겨 강가 입구·삼거리 1곳을 먼저 장악하세요.',
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  }),

  team_early_plates: ({ row, rank, competencyLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'lane_diff_15',
    difficulty: 'medium',
    title: '15분 골드 우위(+1,000G) 및 포탑 철거 화력(≥ 22k) 확보',
    situation: `6~15분 초반 라인전·유충·전령 턴 구간 (현재 팀 평균 ${row.actualDisplay})`,
    problem:
      '초반 골드 격차(+1,000G) 또는 팀 포탑 철거 화력(22k)이 기준에 미달해, 라인 주도권을 스노우볼 건물 이득으로 환산하지 못하고 있습니다.',
    action:
      '6분 첫 유충 확보 또는 갱킹 성공 직후 즉시 귀환하지 말고, 2인 이상 함께 빅웨이브를 포탑에 박아 1차 포탑 체력을 확실히 깎은 뒤 턴을 종료하세요.',
    currentValue: row.actualDisplay,
    goalValue: '15분 ≥ +1,000G · 포탑 ≥ 22k',
  }),

  team_obj_setup: ({ row, rank, competencyLabel, patternId }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'vision_habits',
    difficulty: 'medium',
    title: '오브젝트 45초 전 3인+ 선집결 콜로 확보율 60% 돌파',
    situation: `드래곤·유충·전령·바론 생성 45~60초 전 (현재 ${row.actualDisplay})`,
    problem:
      patternId === 'ind_high_team_low'
        ? '개인 체급은 우세하지만 사이드 웨이브 후 합류 턴이 어긋나 오브젝트 3인+ 선점과 확보율(60%)에서 손해를 보고 있습니다.'
        : '오브젝트 생성 전 선집결 인원과 확보율이 기준치(60%)에 미달해 불리한 구도에서 뒤늦게 진입하는 패턴이 반복됩니다.',
    action:
      '오브젝트 60초 전 "미드 선푸시 → 45초 전 정글·서폿·미드 3인 강가 선점" 콜을 고정하고, 텔레포트가 없는 사이드 라이너는 50초 전 미리 웨이브를 밀고 도보 합류하세요.',
    currentValue: row.actualDisplay,
    goalValue: '3인+ 선집결 · 오브젝트 확보율 ≥ 60%',
  }),

  team_kill_obj_conv: ({ row, rank, competencyLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'early_skirmish_join',
    difficulty: 'easy',
    title: '교전 승리 직후 30초 내 포탑·오브젝트 즉시 전환 콜',
    situation: `소규모 교전·한타 승리 직후 30초 골든타임 (현재 ${row.actualDisplay})`,
    problem:
      '교전에서 이기고도 잔여 킬 추격이나 동시 귀환으로 시간을 소모해 포탑·드래곤·바론 전환 기회를 놓치고 있습니다.',
    action:
      '2킬 이상 우위를 만든 순간 보이스로 "추격 중단 → 가장 가까운 포탑/오브젝트 1개 확정"을 3초 안에 선언하고, 이득 1개를 챙긴 직후 동시 귀환(리셋)하세요.',
    currentValue: row.actualDisplay,
    goalValue: '전환율 ≥ 65% · 미전환 ≤ 0.8회/판',
  }),

  team_vspm: ({ row, rank, competencyLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'vision_habits',
    difficulty: 'easy',
    title: '팀 합산 분당 시야 6.5점 달성 및 4인 이상 제어와드 분담',
    situation: `15분 이후 중반 시야 대치 구간 (현재 ${row.actualDisplay})`,
    problem:
      '5인 고정 큐 기준 팀 합산 VSPM(6.5점) 또는 제어와드 4인 분담이 기준치에 못 미쳐 교전 전 강가·정글 진입로 시야가 비어 있습니다.',
    action:
      '오브젝트 1분 전 귀환 시 정글·서폿 외 라이너 중 최소 2명이 제어와드를 추가 구매해 강가 진입로와 정글 입구를 동시에 밝히세요.',
    currentValue: row.actualDisplay,
    goalValue: '팀 VSPM ≥ 6.5 · ≥ 4인 분담',
  }),

  team_lead_closing: ({ row, rank, competencyLabel }) => ({
    rank,
    kpiId: row.id,
    competencyId: row.competencyId,
    competencyLabel,
    pillarId: row.pillarId,
    metricKey: 'lead_conversion_throw',
    difficulty: 'hard',
    title: '우세 구간(20분+) 무리한 바론·5:5 강제 이니시 억제 (Throw 차단)',
    situation: `15분 이후 골드 우세 구간 (현재 ${row.actualDisplay})`,
    problem:
      '초중반 리드를 잡고도 시야 미확보 상태의 바론 트라이나 1인 잘림 후 연쇄 합류로 우세를 반납하는 Throw가 발생하고 있습니다.',
    action:
      '골드 우세 시 바론 트라이 전 반드시 "상대 정글 위치 확인 + 상대 1인 이상 처치 또는 사이드 웨이브 동시 압박" 조건 2개 중 1개가 충족될 때만 오더를 내리세요.',
    currentValue: row.actualDisplay,
    goalValue: '15분 리드 승률 ≥ 75% · Throw ≤ 15%',
  }),
};

export function buildTopActionItems(
  individualKpis: KpiScorecardRow[],
  teamKpis: KpiScorecardRow[],
  patternId: CrossDiagnosisPatternId | null,
  targetLabel: string
): TopActionItem[] {
  const allRows = [...individualKpis, ...teamKpis].filter((r) => r.status !== 'missing');
  const top3 = [...allRows].sort((a, b) => b.severityScore - a.severityScore).slice(0, 3);
  const compTitleMap = new Map<CompetencyId, string>(
    COMPETENCY_BLUEPRINTS.map((b) => [b.id, b.title])
  );

  return top3.map((row, idx) => {
    const rank = (idx + 1) as 1 | 2 | 3;
    const competencyLabel = compTitleMap.get(row.competencyId) || '운영 역량';
    return KPI_ACTION_BUILDERS[row.id]({
      row,
      rank,
      competencyLabel,
      patternId,
      targetLabel,
    });
  });
}

export function buildDataGapSuggestions(
  individualKpis: KpiScorecardRow[],
  teamKpis: KpiScorecardRow[]
): DataGapSuggestion[] {
  const suggestions: DataGapSuggestion[] = [];
  const allRows = [...individualKpis, ...teamKpis];

  const hasProxyPlates = allRows.some(
    (r) => r.id === 'team_early_plates' && r.dataQuality !== 'direct'
  );
  const hasProxyConv = allRows.some(
    (r) => r.id === 'team_kill_obj_conv' && r.dataQuality !== 'direct'
  );
  const hasProxySolo = allRows.some(
    (r) => r.id === 'ind_solo_deaths' && r.dataQuality !== 'direct'
  );

  if (hasProxyConv || hasProxyPlates) {
    suggestions.push({
      id: 'gap_kill_conversion_first_tower',
      title: '30초 킬-오브젝트 전환 타임스탬프 · 첫 포탑(First Tower) 플래그',
      missingMetrics: '교전 승리 후 30초 내 포탑/오브젝트 획득 로그 · firstTowerKill 여부',
      whyNeeded:
        '현재 초반 압박은 15분 골드차·포탑 피해량 실측으로, 킬-오브젝트 전환은 오브젝트 후속 창과 미전환 이벤트로 간접 측정하고 있습니다. 첫 포탑 플래그와 전체 킬 직후 30초 건물/오브젝트 이벤트 매칭을 추가하면 이득 전환율을 오차 없이 수치화할 수 있습니다.',
      collectionHint:
        'Riot Match-V5 participant.firstTowerKill 및 Timeline CHAMPION_KILL → BUILDING_KILL/ELITE_MONSTER_KILL(Δt ≤ 30s) 매핑 추가',
    });
  }

  if (hasProxySolo) {
    suggestions.push({
      id: 'gap_unassisted_tp_wave',
      title: '순수 1:1 솔로 피격(어시스트 0) · 텔레포트(TP) 사용 타임라인',
      missingMetrics: 'Unassisted Deaths(assistIds.length === 0) · 스펠 쿨다운/웨이브 프리징 로그',
      whyNeeded:
        '현재 솔로 데스는 아군 미근접 고립사(isolatedDeaths)로 대체 중이며, 사이드 운영 핵심인 텔레포트 유무와 웨이브 프리징 설계는 간접 추론에 의존합니다. 두 지표를 추가하면 "사이드 합류 지연 vs 무리한 1:1 교전"을 명확히 분리할 수 있습니다.',
      collectionHint:
        'Timeline CHAMPION_KILL 이벤트의 assistingParticipantIds 길이 집계 및 스펠 사용/사이드 웨이브 포지션 로깅 확장',
    });
  }

  return suggestions.slice(0, 2);
}
