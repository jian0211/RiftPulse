import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type MemberCoreMetricCard,
  type MemberMeaningfulImpact,
  type PlayerAggregate,
  ROLE_LABELS,
  type Role,
} from '../../../shared/model/index.ts';

const EXPECTED_CSPM_BY_ROLE: Record<Role, number> = {
  ADC: 7.2,
  MID: 6.8,
  TOP: 6.6,
  JUG: 5.6,
  SUP: 1.2,
};

const EXPECTED_OBJ_DMG_BY_ROLE: Record<Role, number> = {
  JUG: 16000,
  ADC: 9500,
  TOP: 7000,
  MID: 6500,
  SUP: 2500,
};

const EXPECTED_TURRET_DMG_BY_ROLE: Record<Role, number> = {
  ADC: 3500,
  TOP: 3600,
  MID: 2400,
  JUG: 1400,
  SUP: 700,
};

const EXPECTED_CC_SEC_BY_ROLE: Record<Role, number> = {
  SUP: 36,
  JUG: 22,
  TOP: 20,
  MID: 18,
  ADC: 10,
};

function toVerdict(
  score: number,
  roleLabel: string
): { verdict: 'strong' | 'average' | 'weak'; label: string } {
  if (score >= 1) return { verdict: 'strong', label: `${roleLabel} 기준 상위` };
  if (score <= -1) return { verdict: 'weak', label: '보완 필요' };
  return { verdict: 'average', label: '적정 수준' };
}

function scoreThreshold(val: number, high: number, low: number): number {
  if (val >= high) return 1;
  if (val < low) return -1;
  return 0;
}

function buildObjectivesCard(
  player: PlayerAggregate,
  role: Role,
  roleLabel: string
): MemberCoreMetricCard {
  const expectedObjDmg = EXPECTED_OBJ_DMG_BY_ROLE[role];
  const expectedTurretDmg = EXPECTED_TURRET_DMG_BY_ROLE[role];
  const score =
    scoreThreshold(player.avgObjectiveDamage, expectedObjDmg, expectedObjDmg * 0.65) +
    scoreThreshold(player.avgTurretDamage, expectedTurretDmg, expectedTurretDmg * 0.6);
  const v = toVerdict(score, roleLabel);

  let commentary = `경기당 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()} · 포탑 딜 ${player.avgTurretDamage.toLocaleString()}로 ${roleLabel} 역할을 실속 있게 수행 중입니다.`;
  if (v.verdict === 'weak') {
    if (role === 'ADC') {
      commentary = `원딜 포지션 대비 포탑 딜(${player.avgTurretDamage.toLocaleString()})·오브젝트 딜(${player.avgObjectiveDamage.toLocaleString()})이 낮습니다. 한타 승리 후 킬 추격보다 포탑·용 타격을 먼저 챙겨야 합니다.`;
    } else if (role === 'JUG') {
      commentary = `정글 기준 오브젝트 딜(${player.avgObjectiveDamage.toLocaleString()})이 기대치(${expectedObjDmg.toLocaleString()}) 아래입니다. 유충·드래곤 선합류 타이밍을 앞당겨야 합니다.`;
    } else {
      commentary = `교전 승리 이후 포탑(${player.avgTurretDamage.toLocaleString()})·방패(${player.avgTurretPlates}개) 환전 효율을 높여야 승리로 굳어집니다.`;
    }
  }

  return {
    key: 'objectives',
    title: '오브젝트 · 포탑 기여도',
    primaryLabel: role === 'JUG' ? '경기당 오브젝트 딜' : '경기당 포탑 · 오브젝트 딜',
    primaryValue:
      role === 'JUG'
        ? `${player.avgObjectiveDamage.toLocaleString()}`
        : `${(player.avgTurretDamage + player.avgObjectiveDamage).toLocaleString()}`,
    subMetrics: [
      { label: '오브젝트 딜', value: player.avgObjectiveDamage.toLocaleString() },
      { label: '포탑 딜', value: player.avgTurretDamage.toLocaleString() },
      { label: '방패 채굴', value: `${player.avgTurretPlates}개` },
    ],
    verdict: v.verdict,
    verdictLabel: v.label,
    commentary,
  };
}

function buildCombatCard(
  player: PlayerAggregate,
  role: Role,
  roleLabel: string
): MemberCoreMetricCard {
  const expectedCcSec = EXPECTED_CC_SEC_BY_ROLE[role];
  const score =
    scoreThreshold(player.avgTeamfightSurvivalRate, 64, 48) +
    scoreThreshold(player.avgCcSeconds, expectedCcSec, expectedCcSec * 0.6);
  const v = toVerdict(score, roleLabel);

  const commentary =
    v.verdict === 'weak'
      ? role === 'ADC' || role === 'MID'
        ? `핵심 딜러인데 한타 생존율이 ${player.avgTeamfightSurvivalRate}%로 낮습니다. 상대 진입기 빠지기 전 앞포지션에서 먼저 끊기는 빈도를 줄여야 딜 지속력이 살아납니다.`
        : `CC 시간 ${player.avgCcSeconds}초 · 한타 생존율 ${player.avgTeamfightSurvivalRate}%로 아군 진영 보호 및 선진입 효율 보강이 필요합니다.`
      : `한타 생존율 ${player.avgTeamfightSurvivalRate}% · CC ${player.avgCcSeconds}초 · 유효 딜 ${player.avgEffectiveDamageRatio}%로 교전 안정감이 확보되어 있습니다.`;

  return {
    key: 'combat_control',
    title: '교전 제어력 · 한타 생존',
    primaryLabel: role === 'SUP' ? '평균 CC 제어 시간' : '한타 생존율',
    primaryValue:
      role === 'SUP' ? `${player.avgCcSeconds}초` : `${player.avgTeamfightSurvivalRate}%`,
    subMetrics: [
      { label: 'CC 시간', value: `${player.avgCcSeconds}초` },
      { label: '유효 딜', value: `${player.avgEffectiveDamageRatio}%` },
      { label: '한타 생존율', value: `${player.avgTeamfightSurvivalRate}%` },
    ],
    verdict: v.verdict,
    verdictLabel: v.label,
    commentary,
  };
}

function buildTempoCard(
  player: PlayerAggregate,
  role: Role,
  roleLabel: string
): MemberCoreMetricCard {
  const expectedCspm = EXPECTED_CSPM_BY_ROLE[role];
  const score =
    role === 'SUP'
      ? scoreThreshold(player.avgVspm, 1.8, 1.35)
      : scoreThreshold(player.avgCspm, expectedCspm, expectedCspm - 1.1);
  const v = toVerdict(score, roleLabel);

  const isSup = role === 'SUP';
  const commentary =
    v.verdict === 'weak'
      ? isSup
        ? `서폿 분당 시야 점수(VSPM ${player.avgVspm})가 기본 의무 기준(1.80+) 아래입니다. 서폿 퀘스트 직후 렌즈 전환과 오브젝트 주변 와드 제거를 우선하세요.`
        : `${roleLabel} 평균 CSPM ${player.avgCspm}(권장 ${expectedCspm}+)로 중반 성장 템포가 밀립니다. 교전 사이사이 사이드·미드 웨이브 수급을 놓치지 마세요.`
      : isSup
        ? `분당 시야 ${player.avgVspm} · 와드 제거 ${player.avgWardsCleared}개 · KP ${player.avgKp}%로 서폿 기본 의무를 안정적으로 수행 중입니다.`
        : `분당 ${player.avgGpm}G · CSPM ${player.avgCspm} · 15분 경험치 ${formatSigned(player.avgXpDiff15)}로 안정적인 성장 곡선을 유지 중입니다.`;

  return {
    key: 'tempo',
    title: isSup ? '시야 장악 · 와드 제거' : '성장 템포 · 자원 관리',
    primaryLabel: isSup ? '분당 시야 점수 (VSPM)' : '분당 CS (CSPM)',
    primaryValue: isSup ? `${player.avgVspm}/분` : `${player.avgCspm}`,
    subMetrics: isSup
      ? [
          { label: '와드 제거', value: `${player.avgWardsCleared}개` },
          { label: '킬 관여율', value: `${player.avgKp}%` },
          { label: '손해 데스', value: `${player.avgCostlyDeaths}회` },
        ]
      : [
          { label: '분당 골드', value: `${player.avgGpm}G` },
          { label: '15분 경험치', value: `${formatSigned(player.avgXpDiff15)}` },
          { label: '손해 데스', value: `${player.avgCostlyDeaths}회` },
        ],
    verdict: v.verdict,
    verdictLabel: v.label,
    commentary,
  };
}

function buildLaningCard(player: PlayerAggregate, roleLabel: string): MemberCoreMetricCard {
  const goldPart = player.avgGoldDiff15 >= 250 ? 1 : player.avgGoldDiff15 <= -350 ? -1 : 0;
  const bonusPart = player.avgSoloKills >= 0.7 || player.avgCsDiff15 >= 5 ? 1 : 0;
  const v = toVerdict(goldPart + bonusPart, roleLabel);

  return {
    key: 'laning_impact',
    title: '라인전 1:1 · 초반 기반',
    primaryLabel: '15분 맞라인 골드차',
    primaryValue: `${formatSigned(player.avgGoldDiff15)}G`,
    subMetrics: [
      { label: '15분 CS', value: `${formatSigned(player.avgCsDiff15, 1)}` },
      { label: '10분 골드', value: `${formatSigned(player.avgGoldDiff10)}G` },
      { label: '솔로킬', value: `${player.avgSoloKills}회` },
    ],
    verdict: v.verdict,
    verdictLabel: v.label,
    commentary:
      v.verdict === 'weak'
        ? `15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}로 초반 주도권을 내주는 빈도가 높습니다. 1~5레벨 무리한 딜교환보다 데스 억제와 웨이브 수급이 우선입니다.`
        : `15분 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)} · 솔로킬 ${player.avgSoloKills}회로 초반 기반이 탄탄합니다.`,
  };
}

export function buildMemberCoreMetrics(
  player: PlayerAggregate,
  role: Role
): MemberCoreMetricCard[] {
  const roleLabel = ROLE_LABELS[role];
  return [
    buildObjectivesCard(player, role, roleLabel),
    buildCombatCard(player, role, roleLabel),
    buildTempoCard(player, role, roleLabel),
    buildLaningCard(player, roleLabel),
  ];
}

export function buildMeaningfulImpact(player: PlayerAggregate, role: Role): MemberMeaningfulImpact {
  const valRate = player.valueDeathRate;
  const effRatio = player.avgEffectiveDamageRatio;

  let valueDeathTitle = '균형 잡힌 교전 데스 비율';
  let valueDeathSummary = `전체 데스(경기당 ${player.avgDeaths}회) 중 ${valRate}%가 아군 킬 교환·오브젝트·포탑 이득으로 이어졌습니다. 교환 없는 아쉬운 데스(${player.avgCostlyDeaths}회)를 줄이는 것이 핵심입니다.`;
  if (valRate >= 48) {
    valueDeathTitle = '단순 데스가 아닌, 팀 이득으로 연결된 가치 있는 희생 비중이 높음';
    valueDeathSummary = `전체 데스의 ${valRate}%(경기당 ${player.avgValueDeaths}회)가 직후 아군 한타 승리·오브젝트 확보·포탑 철거로 이어졌습니다. 표기 데스보다 실제 팀 기여도가 높은 기록입니다.`;
  } else if (player.avgDeaths <= 2.8) {
    valueDeathTitle = '데스 자체를 낮게 통제하는 높은 생존 안정성';
    valueDeathSummary = `경기당 평균 ${player.avgDeaths}데스로 생존력이 안정적이며, 발생한 데스 중 ${valRate}%도 팀 교전 이득과 맞바꾼 데스입니다.`;
  } else if (player.avgCostlyDeaths >= 2.2) {
    valueDeathTitle = `교환 이득 없는 아쉬운 데스(경기당 ${player.avgCostlyDeaths}회) 비중이 높아 즉시 교정 필요`;
    valueDeathSummary = `가치 있는 데스는 ${valRate}%에 그치고, 직후 아군 이득이 없던 단독/선사망 데스가 경기당 ${player.avgCostlyDeaths}회 발생했습니다. 무리한 시야 확인과 단독 사이드 진입을 줄여야 합니다.`;
  }

  let effectiveDamageTitle = '적정 수준의 킬 직결 유효 딜 전환';
  let effectiveDamageSummary = `총 챔피언 피해량 중 약 ${effRatio}%가 실제 킬 처치에 직접 기여했습니다(딜/골드 효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%).`;
  if (effRatio >= 62) {
    effectiveDamageTitle = '허수 딜 없이 실제 킬로 직결시키는 고순도 유효 딜 결정력';
    effectiveDamageSummary = `전체 딜량의 약 ${effRatio}%가 실제 처치로 이어졌습니다. 단순 견제 딜이 아니라 한타를 끝내는 타겟 집중력이 매우 높습니다.`;
  } else if (role === 'SUP' || player.avgTankShare >= 28) {
    effectiveDamageTitle = '딜량보다 CC 제어·피해 흡수로 팀 화력을 여는 역할 기여';
    effectiveDamageSummary = `유효 딜 ${effRatio}%와 함께 피해 흡수 ${player.avgTankShare}% · CC ${player.avgCcSeconds}초 · KP ${player.avgKp}%로 진영 설계를 담당하고 있습니다.`;
  } else if (effRatio < 50) {
    effectiveDamageTitle = `킬 직결 유효 딜이 ${effRatio}%로 낮아 허수 딜 비중 축소 필요`;
    effectiveDamageSummary = `총 딜량 대비 실제 처치로 이어진 유효 딜이 ${effRatio}%에 머물렀습니다. 의미 없는 원거리 견제보다 아군 CC·이니시에 맞춘 점사 화력 집중이 필요합니다.`;
  }

  return {
    valueDeathRate: valRate,
    avgValueDeaths: player.avgValueDeaths,
    avgCostlyDeaths: player.avgCostlyDeaths,
    avgTotalDeaths: player.avgDeaths,
    effectiveDamageRatio: effRatio,
    valueDeathTitle,
    valueDeathSummary,
    effectiveDamageTitle,
    effectiveDamageSummary,
  };
}
