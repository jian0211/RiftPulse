import type { PersonalContribKpiId } from '@riftpulse/domain';
import type {
  PersonalTeamContributionRow,
  PersonalTeamContributionScore,
} from './crossDiagnosisTypes.ts';
import type { DualAxisDiagnosis, TopActionItem } from './kpiTypes.ts';

type ContribActionBuilder = (
  row: PersonalTeamContributionRow,
  targetLabel: string,
  rank: 1 | 2 | 3
) => TopActionItem;

const CONTRIB_ACTION_BUILDERS: Readonly<Record<PersonalContribKpiId, ContribActionBuilder>> = {
  contrib_pre_obj_survival: (row, targetLabel, rank) => ({
    rank,
    kpiId: 'ind_solo_deaths',
    competencyId: 'death_control',
    competencyLabel: '팀 기여 · 오브젝트 생존',
    pillarId: 'risk',
    metricKey: 'fatal_deaths',
    difficulty: 'easy',
    title: '오브젝트 60초 전 잘림 억제 (팀 턴 보전)',
    situation: `드래곤·유충·바론 생성 60초 전 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem:
      '오브젝트 직전 데스가 기준(≤ 0.7회)을 넘어, 본인의 잘림 때문에 팀이 4:5로 오브젝트를 내주는 구도가 반복됩니다.',
    action:
      '오브젝트 타이머 1:10에 즉시 귀환해 템을 정비하고, 0:45부터는 시야가 확보된 아군 본대 라인 안쪽에서만 포지션을 잡으세요.',
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  }),

  contrib_kp_join: (row, targetLabel, rank) => ({
    rank,
    kpiId: 'team_obj_setup',
    competencyId: 'objective_side',
    competencyLabel: '팀 기여 · 교전 합류',
    pillarId: 'objective',
    metricKey: 'early_skirmish_join',
    difficulty: 'medium',
    title: '개인플레이 비중 축소 · 오브젝트 45초 전 선합류로 KP 끌어올리기',
    situation: `12~25분 중반 소규모 교전 및 오브젝트 대치 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem: `킬 관여율이 포지션 기준(${row.baselineDisplay})에 미달해, 키워 둔 개인 체급이 팀 교전 화력으로 연결되지 못하고 있습니다.`,
    action:
      '웨이브를 상대 1차~2차 사이까지만 밀어 넣은 뒤 추가 욕심을 멈추고, 오브젝트 45초 전 본대와 합류하는 턴을 고정하세요.',
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  }),

  contrib_vision_share: (row, targetLabel, rank) => ({
    rank,
    kpiId: 'ind_vspm',
    competencyId: 'map_vision',
    competencyLabel: '팀 기여 · 시야 분담',
    pillarId: 'objective',
    metricKey: 'vision_habits',
    difficulty: 'easy',
    title: '오브젝트 귀환마다 제어와드 1개 분담 · 적 시야 제거 참여',
    situation: `오브젝트 생성 60초 전 귀환 타이밍 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem: `제어와드 구매와 와드 제거 분담이 기준(${row.baselineDisplay})에 못 미쳐 서폿·정글에 시야 부담이 편중되고 있습니다.`,
    action:
      '코어 직전 귀환을 제외하고 75G 여유가 있으면 제어와드 1개를 챙겨 강가 삼거리·칼날부리 입구에 직접 설치하세요.',
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  }),

  contrib_obj_turret_conv: (row, targetLabel, rank) => ({
    rank,
    kpiId: 'team_kill_obj_conv',
    competencyId: 'objective_side',
    competencyLabel: '팀 기여 · 이득 전환',
    pillarId: 'combat',
    metricKey: 'gold_efficiency_kp',
    difficulty: 'medium',
    title: '교전 승리 직후 추격 중단 → 포탑·오브젝트 타격 우선',
    situation: `교전 승리 및 라인 우위 직후 30초 턴 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem: `개인 성장 대비 오브젝트·포탑 누적 딜이 기준(${row.baselineDisplay})보다 낮아, 이긴 싸움이 건물·오브젝트 철거로 덜 이어집니다.`,
    action:
      '킬을 낸 직후 딸피 1명 추격 대신 가장 가까운 포탑·드래곤·바론에 즉시 화력을 집중해 팀 이득을 확정하세요.',
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  }),

  contrib_tf_survival: (row, targetLabel, rank) => ({
    rank,
    kpiId: 'ind_dmg_per_gold',
    competencyId: 'combat_positioning',
    competencyLabel: '팀 기여 · 한타 지속력',
    pillarId: 'combat',
    metricKey: 'fatal_deaths',
    difficulty: 'medium',
    title: '한타 1차 진입 스킬 확인 후 포지셔닝으로 생존율 ≥ 58% 확보',
    situation: `12분 이후 4:4 · 5:5 한타 교전 (${targetLabel} 현재 ${row.actualDisplay})`,
    problem:
      '한타 생존율이 기준(≥ 58%)에 미달해 교전 초중반 이탈이 잦고, 승리 후에도 후속 오브젝트·포탑 턴에 함께하지 못합니다.',
    action:
      '상대 핵심 이니시·CC 1개가 빠진 걸 확인한 뒤 진입 각을 열고, 체력 30% 이하에서는 무리한 1:1 교환 대신 한 발 빼서 스킬 쿨을 돌리세요.',
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  }),
};

function makeContributionActionItem(
  row: PersonalTeamContributionRow,
  targetLabel: string,
  rank: 1 | 2 | 3
): TopActionItem {
  return CONTRIB_ACTION_BUILDERS[row.id](row, targetLabel, rank);
}

function seedSoloPlayActions(
  indPool: TopActionItem[],
  weakContribs: PersonalTeamContributionRow[],
  targetLabel: string
): TopActionItem[] {
  const merged = weakContribs
    .slice(0, 2)
    .map((row, idx) => makeContributionActionItem(row, targetLabel, (idx + 1) as 1 | 2 | 3));
  if (indPool[0] && merged.length < 3) {
    merged.push({ ...indPool[0], rank: (merged.length + 1) as 1 | 2 | 3 });
  }
  return merged;
}

function seedOverSacrificeActions(
  indPool: TopActionItem[],
  weakContribs: PersonalTeamContributionRow[],
  targetLabel: string
): TopActionItem[] {
  const merged = indPool.slice(0, 2).map((act, idx) => ({ ...act, rank: (idx + 1) as 1 | 2 | 3 }));
  if (weakContribs[0] && merged.length < 3) {
    merged.push(
      makeContributionActionItem(weakContribs[0], targetLabel, (merged.length + 1) as 1 | 2 | 3)
    );
  }
  return merged;
}

function seedMergedActions(
  indPool: TopActionItem[],
  weakContribs: PersonalTeamContributionRow[],
  patternId: DualAxisDiagnosis['patternId'],
  targetLabel: string
): TopActionItem[] {
  if (patternId === 'solo_play' && weakContribs.length > 0) {
    return seedSoloPlayActions(indPool, weakContribs, targetLabel);
  }
  if (patternId === 'over_sacrifice') {
    return seedOverSacrificeActions(indPool, weakContribs, targetLabel);
  }
  const merged: TopActionItem[] = [];
  if (indPool[0]) merged.push({ ...indPool[0], rank: 1 });
  if (weakContribs[0]) {
    merged.push(makeContributionActionItem(weakContribs[0], targetLabel, 2));
  } else if (indPool[1]) {
    merged.push({ ...indPool[1], rank: 2 });
  }
  return merged;
}

export function buildPersonalDualTopActions(
  individualTopActions: TopActionItem[],
  contribution: PersonalTeamContributionScore | null,
  dualAxis: DualAxisDiagnosis | null,
  targetLabel: string
): TopActionItem[] {
  if (!contribution || !dualAxis) return individualTopActions;

  const weakContribs = [...contribution.rows]
    .filter((r) => r.status !== 'pass')
    .sort((a, b) => b.severityScore - a.severityScore);

  const indPool = [...individualTopActions];
  const merged = seedMergedActions(indPool, weakContribs, dualAxis.patternId, targetLabel);

  for (const act of indPool) {
    if (merged.length >= 3) break;
    if (!merged.some((m) => m.title === act.title)) {
      merged.push({ ...act, rank: (merged.length + 1) as 1 | 2 | 3 });
    }
  }

  return merged.slice(0, 3).map((item, idx) => ({
    ...item,
    rank: (idx + 1) as 1 | 2 | 3,
  }));
}
