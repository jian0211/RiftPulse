import { ROLE_LABELS } from '../types/analytics.ts';
import type {
  AnalyzedMatch,
  CumulativeRoleDutyStat,
  EnemyPlayerSlot,
  MemberRoleMasterySummary,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  Role,
  RoleDutyCheck,
  RoleDutyStatus,
  RoleDutyTier,
  RoleDutyVsEnemyStatus,
} from '../types/analytics.ts';
import { evaluateTwoLayerRoleScorecard } from './twoLayerBenchmarks.ts';

export const ROLE_TITLES: Record<Role, string> = {
  TOP: '사이드 주도권 · 고립 억제',
  JUG: '초반 템포 · 오브젝트 설계',
  MID: '라인 선푸시 · 합류 · 화력',
  ADC: '안전 성장 · 최대 화력 · 생존',
  SUP: '시야 경제 · 선세팅 · 교전 제어',
};

export function scoreToGrade(score: number): string {
  if (score >= 90) return 'S';
  if (score >= 82) return 'A+';
  if (score >= 74) return 'A';
  if (score >= 66) return 'B+';
  if (score >= 58) return 'B';
  if (score >= 50) return 'C+';
  if (score >= 42) return 'C';
  return 'D';
}

function fmtK(val: number): string {
  if (Math.abs(val) >= 1000) {
    return `${(val / 1000).toFixed(1)}k`;
  }
  return `${Math.round(val)}`;
}

function fmtSignedNum(val: number, suffix = '', decimals = 0): string {
  const fixed = decimals > 0 ? val.toFixed(decimals) : `${Math.round(val)}`;
  return `${val > 0 ? '+' : ''}${fixed}${suffix}`;
}

function fmtSignedK(val: number): string {
  if (Math.abs(val) >= 1000) {
    const k = val / 1000;
    return `${k > 0 ? '+' : ''}${k.toFixed(1)}k`;
  }
  return `${val > 0 ? '+' : ''}${Math.round(val)}`;
}

interface DutyEvalInput {
  key: string;
  tier?: RoleDutyTier;
  label: string;
  shortDesc: string;
  myDisplay: string;
  standardDisplay: string;
  enemyDisplay: string | null;
  enemyDiffDisplay: string | null;
  standardLevel: 'pass' | 'warn' | 'fail';
  vsEnemy: RoleDutyVsEnemyStatus;
  passHint: string;
  enemyLoseHint: string;
  warnHint: string;
  failHint: string;
}

function finalizeDuty(input: DutyEvalInput): RoleDutyCheck {
  const hasEnemy = input.vsEnemy !== 'na';
  let score = 0;

  if (hasEnemy) {
    const stdPts =
      input.standardLevel === 'pass' ? 12 : input.standardLevel === 'warn' ? 7 : 3;
    const vsPts =
      input.vsEnemy === 'win' ? 8 : input.vsEnemy === 'even' ? 5 : 2;
    score = stdPts + vsPts;
  } else {
    score =
      input.standardLevel === 'pass' ? 20 : input.standardLevel === 'warn' ? 12 : 5;
  }

  const standardMet = input.standardLevel === 'pass';
  const standardPassButEnemyLost = standardMet && input.vsEnemy === 'lose';

  let status: RoleDutyStatus;
  let statusLabel: string;
  let coachingHint: string;

  if (standardPassButEnemyLost) {
    status = 'warn';
    statusLabel = '표준충족·상대열세';
    coachingHint = input.enemyLoseHint;
  } else if (score >= 16 || (standardMet && input.vsEnemy !== 'lose')) {
    status = 'pass';
    statusLabel = input.vsEnemy === 'win' ? '충족·상대우위' : '기준 충족';
    coachingHint = input.passHint;
  } else if (score >= 11 || input.standardLevel === 'warn') {
    status = 'warn';
    statusLabel = input.vsEnemy === 'lose' ? '보완·상대열세' : '보완 필요';
    coachingHint = input.vsEnemy === 'lose' ? input.enemyLoseHint : input.warnHint;
  } else {
    status = 'fail';
    statusLabel = input.vsEnemy === 'lose' ? '미달·상대열세' : '기준 미달';
    coachingHint = input.failHint;
  }

  return {
    key: input.key,
    tier: input.tier,
    label: input.label,
    shortDesc: input.shortDesc,
    myDisplay: input.myDisplay,
    standardDisplay: input.standardDisplay,
    enemyDisplay: input.enemyDisplay,
    enemyDiffDisplay: input.enemyDiffDisplay,
    status,
    statusLabel,
    vsEnemy: input.vsEnemy,
    standardMet,
    standardPassButEnemyLost,
    score,
    coachingHint,
  };
}

function compareHigherBetter(
  myVal: number,
  enemyVal: number | undefined,
  margin: number
): RoleDutyVsEnemyStatus {
  if (typeof enemyVal !== 'number' || Number.isNaN(enemyVal)) return 'na';
  const diff = myVal - enemyVal;
  if (diff >= margin) return 'win';
  if (diff <= -margin) return 'lose';
  return 'even';
}

function compareLowerBetter(
  myVal: number,
  enemyVal: number | undefined,
  margin: number
): RoleDutyVsEnemyStatus {
  if (typeof enemyVal !== 'number' || Number.isNaN(enemyVal)) return 'na';
  const diff = enemyVal - myVal;
  if (diff >= margin) return 'win';
  if (diff <= -margin) return 'lose';
  return 'even';
}

export function hasExtendedEnemyStats(enemy?: EnemyPlayerSlot | null): boolean {
  return Boolean(enemy && typeof enemy.vspm === 'number' && typeof enemy.cspm === 'number');
}

export function evaluatePlayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy?: EnemyPlayerSlot | null,
  gameDurationSec = 1800
): PlayerRoleScorecard {
  return evaluateTwoLayerRoleScorecard(player, enemy, gameDurationSec);
}

// Legacy single-layer evaluator retained only as reference below (unused)
function _legacyEvaluatePlayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy?: EnemyPlayerSlot | null,
  gameDurationSec = 1800
): PlayerRoleScorecard {
  const durationMin = Math.max(1, gameDurationSec / 60);
  const myCspm = player.cspm ?? 0;
  const myTurretDmg = player.damageDealtToTurrets ?? 0;
  const myObjDmg = player.damageDealtToObjectives ?? 0;
  const myCc = player.timeCCingOthers ?? 0;
  const mySurv = player.teamfightSurvivalRate ?? 60;
  const myDpm =
    player.totalChampionDamage !== undefined
      ? Math.round(player.totalChampionDamage / durationMin)
      : undefined;

  const e = enemy || null;
  const hasEnemyExt = hasExtendedEnemyStats(e);

  let duties: RoleDutyCheck[] = [];

  if (player.role === 'TOP') {
    // 1. 15m Laning Diff (GD@15 & XPD@15 — inherently vs lane opponent)
    const gd = player.goldDiff15;
    const xd = player.xpDiff15;
    const laneStd: 'pass' | 'warn' | 'fail' =
      gd >= -200 ? 'pass' : gd >= -600 ? 'warn' : 'fail';
    const laneVs: RoleDutyVsEnemyStatus =
      gd >= 200 ? 'win' : gd <= -200 ? 'lose' : 'even';

    duties = [
      finalizeDuty({
        key: 'top_lane15',
        label: '15분 라인전 주도권',
        shortDesc: '15분 골드·경험치 격차(GD@15 · XPD@15)',
        myDisplay: `${fmtSignedNum(gd, 'G')} (XP ${fmtSignedNum(xd)})`,
        standardDisplay: '-200G 이상',
        enemyDisplay: e ? `기준선 0G (${e.championName})` : null,
        enemyDiffDisplay: fmtSignedNum(gd, 'G'),
        standardLevel: laneStd,
        vsEnemy: laneVs,
        passHint: '15분 라인전 격차를 안정적으로 관리해 사이드 주도권 기반을 만들었습니다.',
        enemyLoseHint: '표준 허용 범위는 지켰지만 상대 탑에게 초반 주도권을 내주며 사이드 압박이 밀렸습니다.',
        warnHint: '초반 웨이브 관리와 귀환 타이밍을 정교하게 다듬어 15분 격차를 -200G 이내로 방어하세요.',
        failHint: '15분 골드 격차가 크게 벌어졌습니다. 불리한 구간에서 무리한 딜교 대신 경험치와 빅웨이브 받아먹기에 집중하세요.',
      }),
      finalizeDuty({
        key: 'top_cspm',
        label: '분당 CS 성장 템포',
        shortDesc: '사이드 수급 안정성 (CSPM)',
        myDisplay: `${myCspm.toFixed(1)}/분`,
        standardDisplay: '7.0+/분',
        enemyDisplay: hasEnemyExt ? `${e!.cspm!.toFixed(1)}/분` : null,
        enemyDiffDisplay: hasEnemyExt ? fmtSignedNum(myCspm - e!.cspm!, '', 1) : null,
        standardLevel: myCspm >= 7.0 ? 'pass' : myCspm >= 6.0 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(myCspm, e?.cspm, 0.4),
        passHint: '사이드 웨이브를 놓치지 않고 꾸준한 성장 템포를 유지했습니다.',
        enemyLoseHint: '표준 CS는 채웠으나 상대 탑이 사이드 파밍 템포에서 앞서 코어 타이밍이 밀렸습니다.',
        warnHint: '중반 오브젝트 대기 전 사이드 웨이브를 끝까지 정리해 분당 CS 7.0 이상을 확보하세요.',
        failHint: '사이드 웨이브 손실이 큽니다. 합류 없는 교전 배회 시간을 줄이고 고정 웨이브 수급 루틴을 잡으세요.',
      }),
      finalizeDuty({
        key: 'top_turret',
        label: '사이드 포탑 압박',
        shortDesc: '포탑 피해량·스플릿 압박 전환',
        myDisplay: `${fmtK(myTurretDmg)}`,
        standardDisplay: '3.5k+',
        enemyDisplay: hasEnemyExt ? `${fmtK(e!.damageDealtToTurrets || 0)}` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedK(myTurretDmg - (e!.damageDealtToTurrets || 0))
          : null,
        standardLevel: myTurretDmg >= 3500 ? 'pass' : myTurretDmg >= 1800 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(myTurretDmg, e?.damageDealtToTurrets, 800),
        passHint: '사이드 라인 압박을 실제 포탑 피해로 전환해 상대 인원을 끌어당겼습니다.',
        enemyLoseHint: '포탑 피해 기준은 넘겼지만 상대 탑의 사이드 철거 압박이 더 강했습니다.',
        warnHint: '상대가 용 쪽에 모일 때 반대편 사이드 포탑에 확실한 압박 턴을 넣으세요.',
        failHint: '탑 본연의 사이드 포탑 압박이 거의 없었습니다. 웨이브를 박은 뒤 포탑 타격 또는 텔레포트 각을 명확히 나누세요.',
      }),
      finalizeDuty({
        key: 'top_deaths',
        label: '고립사·데스 억제',
        shortDesc: '사이드 고립사 억제 및 생존 관리',
        myDisplay: `고립 ${player.isolatedDeaths} · 총 ${player.totalDeaths}데스`,
        standardDisplay: '고립 ≤1 · 데스 ≤5',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e
          ? `${player.totalDeaths - e.deaths > 0 ? '+' : ''}${player.totalDeaths - e.deaths}데스`
          : null,
        standardLevel:
          player.isolatedDeaths <= 1 && player.totalDeaths <= 5
            ? 'pass'
            : player.isolatedDeaths <= 2 && player.totalDeaths <= 7
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '사이드에서 적 정글·미드 합류에 끊기지 않고 안정적으로 버텼습니다.',
        enemyLoseHint: '고립사는 억제했으나 상대 탑보다 데스가 많아 성장·압박 턴이 끊겼습니다.',
        warnHint: '상대 정글 위치가 미확인일 때는 2차 포탑 앞 무리한 전진을 멈추고 시야 확보 후 미세요.',
        failHint: '사이드 고립 데스가 과다합니다. 미드·서폿 시야가 사라진 타이밍에는 웨이브만 밀고 즉시 빠지는 습관이 필수입니다.',
      }),
      finalizeDuty({
        key: 'top_kp',
        label: '팀 교전·앞라인 기여',
        shortDesc: '킬 관여율(KP%) · 탱킹 비중',
        myDisplay: `KP ${player.killParticipation}% (탱킹 ${player.tankShare}%)`,
        standardDisplay: 'KP 40%+',
        enemyDisplay: hasEnemyExt ? `KP ${e!.killParticipation}%` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.killParticipation - (e!.killParticipation || 0), '%p')
          : null,
        standardLevel:
          player.killParticipation >= 40
            ? 'pass'
            : player.killParticipation >= 30
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '오브젝트·한타 합류 타이밍을 맞춰 팀 교전 기여도를 충분히 채웠습니다.',
        enemyLoseHint: '기본 교전 참여는 했으나 상대 탑의 한타·합류 영향력이 더 높았습니다.',
        warnHint: '전령·3용 이후부터는 텔레포트 유무를 콜하고 핵심 교전에 선합류하세요.',
        failHint: '팀 교전 관여율이 낮아 4:5 구도가 반복됐습니다. 오브젝트 45초 전 사이드를 미리 밀고 합류하세요.',
      }),
    ];
  } else if (player.role === 'JUG') {
    duties = [
      finalizeDuty({
        key: 'jug_obj',
        label: '오브젝트 설계·기여',
        shortDesc: '오브젝트 누적 피해 및 턴 주도',
        myDisplay: `${fmtK(myObjDmg)}`,
        standardDisplay: '18.0k+',
        enemyDisplay: hasEnemyExt ? `${fmtK(e!.damageDealtToObjectives || 0)}` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedK(myObjDmg - (e!.damageDealtToObjectives || 0))
          : null,
        standardLevel: myObjDmg >= 18000 ? 'pass' : myObjDmg >= 11000 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(myObjDmg, e?.damageDealtToObjectives, 3500),
        passHint: '오브젝트 주도권을 적극적으로 설계하며 정글 핵심 임무를 완수했습니다.',
        enemyLoseHint: '일정 오브젝트 기여는 있었으나 상대 정글이 유충·용·바론 턴을 더 많이 가져갔습니다.',
        warnHint: '라이너 주도권이 있는 쪽 오브젝트를 60초 전 미리 콜해 첫 타격 선점을 늘리세요.',
        failHint: '오브젝트 관여가 크게 부족합니다. 5분 유충·용 스폰 1분 전 동선을 강가 쪽으로 고정 설계하세요.',
      }),
      finalizeDuty({
        key: 'jug_kp',
        label: '초중반 교전 개입 (KP)',
        shortDesc: '갱킹·역갱·소규모 교전 킬 관여율',
        myDisplay: `${player.killParticipation}%`,
        standardDisplay: '60%+',
        enemyDisplay: hasEnemyExt ? `${e!.killParticipation}%` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.killParticipation - (e!.killParticipation || 0), '%p')
          : null,
        standardLevel:
          player.killParticipation >= 60
            ? 'pass'
            : player.killParticipation >= 48
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '맵 전역 교전에 제때 개입하며 팀 템포를 주도했습니다.',
        enemyLoseHint: '표준 관여율은 채웠지만 상대 정글의 갱킹·역갱 템포가 한 발 더 빨랐습니다.',
        warnHint: '캠프 한 개를 과감히 포기하더라도 강사이드 교전·역갱 합류 속도를 끌어올리세요.',
        failHint: '정글 킬 관여율이 낮아 초반 라인전이 고립됐습니다. 풀캠프 이후 강사이드 갱/카정 동선을 반드시 연결하세요.',
      }),
      finalizeDuty({
        key: 'jug_tempo',
        label: '정글링·성장 템포',
        shortDesc: '분당 CS 및 15분 정글 골드 격차',
        myDisplay: `${myCspm.toFixed(1)}/분 (${fmtSignedNum(player.goldDiff15, 'G')})`,
        standardDisplay: '5.5+/분',
        enemyDisplay: hasEnemyExt ? `${e!.cspm!.toFixed(1)}/분` : null,
        enemyDiffDisplay: hasEnemyExt ? fmtSignedNum(myCspm - e!.cspm!, '', 1) : null,
        standardLevel:
          myCspm >= 5.5 && player.goldDiff15 >= -350
            ? 'pass'
            : myCspm >= 4.8
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(myCspm, e?.cspm, 0.4),
        passHint: '캠프 회전과 교전 개입의 균형을 잡아 정글 성장 템포를 지켰습니다.',
        enemyLoseHint: '기본 정글링은 했으나 상대 정글이 캠프 회전·카정 효율에서 앞서 레벨/골드 격차가 났습니다.',
        warnHint: '실패한 갱킹 대기 시간을 줄이고 리젠 타이밍에 맞춰 캠프를 깔끔히 정리하세요.',
        failHint: '정글 성장 템포가 크게 처졌습니다. 동선 낭비를 줄이고 1코어 타이밍을 앞당겨야 오브젝트 교전이 성립합니다.',
      }),
      finalizeDuty({
        key: 'jug_vision',
        label: '강가·적 정글 선시야',
        shortDesc: '분당 시야 점수(VSPM) · 제어 와드',
        myDisplay: `VSPM ${player.vspm.toFixed(2)} (핑와 ${player.controlWardsBought})`,
        standardDisplay: 'VSPM 0.90+ · 핑와 2+',
        enemyDisplay: hasEnemyExt
          ? `VSPM ${e!.vspm!.toFixed(2)} (핑와 ${e!.controlWardsBought ?? 0})`
          : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.vspm - (e!.vspm || 0), '', 2)
          : null,
        standardLevel:
          player.vspm >= 0.9 && player.controlWardsBought >= 2
            ? 'pass'
            : player.vspm >= 0.65
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.vspm, e?.vspm, 0.15),
        passHint: '서폿과 함께 강가·적 정글 시야를 잡아 안전한 오브젝트 설계를 도왔습니다.',
        enemyLoseHint: '표준 시야는 채웠으나 상대 정글이 시야 제거·제어와드 투자에서 우위를 점했습니다.',
        warnHint: '귀환마다 제어 와드 1개를 챙겨 오브젝트 50초 전 둥지 뒤쪽 시야를 먼저 지우세요.',
        failHint: '정글 시야 기여가 부족해 서폿에게 시야 부담이 쏠렸습니다. 렌즈 전환과 핑와 투자를 의무화하세요.',
      }),
      finalizeDuty({
        key: 'jug_preobj',
        label: '오브젝트 직전 생존',
        shortDesc: '강타 보유자 오브젝트 전 데스·고립사 억제',
        myDisplay: `직전 ${player.preObjectiveDeaths}회 · 고립 ${player.isolatedDeaths}회`,
        standardDisplay: '직전 0회 · 고립 ≤1',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e
          ? `${player.totalDeaths - e.deaths > 0 ? '+' : ''}${player.totalDeaths - e.deaths}데스`
          : null,
        standardLevel:
          player.preObjectiveDeaths === 0 && player.isolatedDeaths <= 1
            ? 'pass'
            : player.preObjectiveDeaths <= 1 && player.isolatedDeaths <= 2
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '강타 보유자로서 오브젝트 직전에 끊기지 않고 안정적으로 턴을 열었습니다.',
        enemyLoseHint: '오브젝트 직전 실수는 막았으나 전체 데스가 상대 정글보다 많아 턴 공백이 생겼습니다.',
        warnHint: '오브젝트 60초 전에는 시야 없는 적 정글 카정을 멈추고 아군 서폿과 동행하세요.',
        failHint: '오브젝트 직전 정글 데스로 강타 없는 싸움을 강요했습니다. 60초 전 무조건 생존·귀환 정비를 우선하세요.',
      }),
    ];
  } else if (player.role === 'MID') {
    duties = [
      finalizeDuty({
        key: 'mid_lane',
        label: '라인 주도권·파밍',
        shortDesc: '분당 CS(CSPM) · 15분 골드 격차',
        myDisplay: `${myCspm.toFixed(1)}/분 (${fmtSignedNum(player.goldDiff15, 'G')})`,
        standardDisplay: '7.5+/분 · -200G+',
        enemyDisplay: hasEnemyExt ? `${e!.cspm!.toFixed(1)}/분` : null,
        enemyDiffDisplay: hasEnemyExt ? fmtSignedNum(myCspm - e!.cspm!, '', 1) : null,
        standardLevel:
          (myCspm >= 7.5 && player.goldDiff15 >= -250) ||
          (myCspm >= 7.0 && player.goldDiff15 >= 150)
            ? 'pass'
            : myCspm >= 6.3
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(myCspm, e?.cspm, 0.4),
        passHint: '미드 라인전 파밍과 주도권을 안정적으로 쥐어 정글·사이드에 턴을 공급했습니다.',
        enemyLoseHint: '표준 CS는 채웠지만 상대 미드보다 파밍 템포가 밀려 코어 타이밍이 늦었습니다.',
        warnHint: '로밍·합류 전 반드시 미드 웨이브를 선푸시해 CS 손실과 포탑 압박을 막으세요.',
        failHint: '미드 기본 파밍·주도권이 크게 밀렸습니다. 교전 합류 전에 웨이브 클리어와 귀환 타이밍부터 정돈하세요.',
      }),
      finalizeDuty({
        key: 'mid_kp',
        label: '선합류·교전 관여 (KP)',
        shortDesc: '강가·사이드 교전 합류 킬 관여율',
        myDisplay: `${player.killParticipation}%`,
        standardDisplay: '55%+',
        enemyDisplay: hasEnemyExt ? `${e!.killParticipation}%` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.killParticipation - (e!.killParticipation || 0), '%p')
          : null,
        standardLevel:
          player.killParticipation >= 55
            ? 'pass'
            : player.killParticipation >= 44
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '미드 중앙에서 양쪽 강가 교전에 빠르게 합류하며 팀 템포를 끌어올렸습니다.',
        enemyLoseHint: '기준 관여율은 넘겼으나 상대 미드의 합류·로밍 영향력이 더 컸습니다.',
        warnHint: '정글이 바위게·유충·용에 접근할 때 한 웨이브 먼저 밀고 선움직임을 가져가세요.',
        failHint: '미드 교전 관여가 부족해 정글과 사이드가 수적 열세에 빠졌습니다. 라인 푸시 후 강가 시야·합류를 연결하세요.',
      }),
      finalizeDuty({
        key: 'mid_dmg',
        label: '핵심 화력·딜 효율',
        shortDesc: '골드 비중 대비 딜 효율 · 분당 딜(DPM)',
        myDisplay: `${player.damagePerGoldRatio.toFixed(2)}x${myDpm ? ` (${myDpm} DPM)` : ''}`,
        standardDisplay: '1.10x+',
        enemyDisplay: hasEnemyExt
          ? `${(e!.damagePerGoldRatio || 0).toFixed(2)}x (${e!.dpm || 0} DPM)`
          : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.damagePerGoldRatio - (e!.damagePerGoldRatio || 0), 'x', 2)
          : null,
        standardLevel:
          player.damagePerGoldRatio >= 1.1
            ? 'pass'
            : player.damagePerGoldRatio >= 0.92
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.damagePerGoldRatio, e?.damagePerGoldRatio, 0.12),
        passHint: '투자받은 골드 비중 대비 높은 교전 화력으로 미드 딜러 역할을 완수했습니다.',
        enemyLoseHint: '표준 딜 효율은 채웠지만 상대 미드의 한타 화력 전환 효율이 더 높았습니다.',
        warnHint: '오브젝트 대치 구도에서 포킹·스킬 연계를 더 적극적으로 넣어 딜 효율을 1.10x 이상으로 높이세요.',
        failHint: '미드 화력 전환이 부족합니다. 교전 진입 각과 스킬 쿨다운 회전을 점검해 핵심 딜러 역할을 회복하세요.',
      }),
      finalizeDuty({
        key: 'mid_vision',
        label: '중앙·강가 시야 지원',
        shortDesc: '분당 시야 점수(VSPM) · 제어 와드',
        myDisplay: `VSPM ${player.vspm.toFixed(2)} (핑와 ${player.controlWardsBought})`,
        standardDisplay: 'VSPM 0.85+ · 핑와 2+',
        enemyDisplay: hasEnemyExt
          ? `VSPM ${e!.vspm!.toFixed(2)} (핑와 ${e!.controlWardsBought ?? 0})`
          : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.vspm - (e!.vspm || 0), '', 2)
          : null,
        standardLevel:
          player.vspm >= 0.85 && player.controlWardsBought >= 2
            ? 'pass'
            : player.vspm >= 0.65
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.vspm, e?.vspm, 0.15),
        passHint: '중앙 부쉬와 강가 시야를 꾸준히 밝혀 정글 동선 파악과 합류 안전을 확보했습니다.',
        enemyLoseHint: '기본 시야는 잡았으나 상대 미드가 강가 시야 지원에서 우위를 가져갔습니다.',
        warnHint: '라인 푸시 직후 칼날부리·강가 부쉬에 와드를 박아 적 정글 동선을 팀에 공유하세요.',
        failHint: '미드 시야 지원이 부족해 중앙 통로가 어두웠습니다. 핑와 2개 이상 투자로 강가 한쪽을 상시 장악하세요.',
      }),
      finalizeDuty({
        key: 'mid_surv',
        label: '교전 생존·고립 억제',
        shortDesc: '한타 생존율 · 고립사 억제',
        myDisplay: `생존 ${mySurv}% · 고립 ${player.isolatedDeaths}회`,
        standardDisplay: '생존 60%+ · 고립 ≤1',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e
          ? `${player.totalDeaths - e.deaths > 0 ? '+' : ''}${player.totalDeaths - e.deaths}데스`
          : null,
        standardLevel:
          mySurv >= 60 && player.isolatedDeaths <= 1
            ? 'pass'
            : mySurv >= 48 && player.isolatedDeaths <= 2
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '사이드 관리 중 끊기지 않고 한타에서도 안정적인 포지셔닝을 유지했습니다.',
        enemyLoseHint: '기본 생존 기준은 채웠으나 상대 미드보다 데스가 많아 주도권 공백이 생겼습니다.',
        warnHint: '중반 사이드 푸시 시 상대 서폿·정글이 안 보이면 무리한 2차 압박을 멈추세요.',
        failHint: '고립사와 조기 데스가 잦아 미드 화력이 비었습니다. 스킬 사용 후 거리 유지와 시야 없는 사이드 진입 금지를 지키세요.',
      }),
    ];
  } else if (player.role === 'ADC') {
    const mySiege = myTurretDmg + myObjDmg;
    const enemySiege = hasEnemyExt
      ? (e!.damageDealtToTurrets || 0) + (e!.damageDealtToObjectives || 0)
      : undefined;

    duties = [
      finalizeDuty({
        key: 'adc_farm',
        label: '안전 성장·파밍 템포',
        shortDesc: '분당 CS(CSPM) · 15분 골드 안정성',
        myDisplay: `${myCspm.toFixed(1)}/분 (${fmtSignedNum(player.goldDiff15, 'G')})`,
        standardDisplay: '7.5+/분 · -250G+',
        enemyDisplay: hasEnemyExt ? `${e!.cspm!.toFixed(1)}/분` : null,
        enemyDiffDisplay: hasEnemyExt ? fmtSignedNum(myCspm - e!.cspm!, '', 1) : null,
        standardLevel:
          myCspm >= 7.5 && player.goldDiff15 >= -250
            ? 'pass'
            : myCspm >= 6.5
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(myCspm, e?.cspm, 0.4),
        passHint: '원딜 핵심인 안정적 CS 수급을 지켜 코어 타이밍을 정확히 당겼습니다.',
        enemyLoseHint: '표준 CS는 달성했으나 상대 원딜의 파밍·골드 수급 속도가 더 빨라 후반 화력 경쟁이 불리했습니다.',
        warnHint: '15분 이후 미드 전환 구간에서 웨이브를 놓치지 말고 분당 CS 7.5 이상을 유지하세요.',
        failHint: '원딜 파밍 템포가 크게 떨어졌습니다. 불필요한 교전 대기를 줄이고 미드 웨이브·정글 캠프 수급에 집중하세요.',
      }),
      finalizeDuty({
        key: 'adc_dmg',
        label: '골드 대비 화력 전환',
        shortDesc: '골드 비중 대비 딜 효율 · 팀 딜 비중',
        myDisplay: `${player.damagePerGoldRatio.toFixed(2)}x (비중 ${player.damageShare}%)`,
        standardDisplay: '1.15x+ · 비중 24%+',
        enemyDisplay: hasEnemyExt
          ? `${(e!.damagePerGoldRatio || 0).toFixed(2)}x (비중 ${e!.damageShare || 0}%)`
          : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.damagePerGoldRatio - (e!.damagePerGoldRatio || 0), 'x', 2)
          : null,
        standardLevel:
          player.damagePerGoldRatio >= 1.15 && player.damageShare >= 24
            ? 'pass'
            : player.damagePerGoldRatio >= 0.95 || player.damageShare >= 21
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.damagePerGoldRatio, e?.damagePerGoldRatio, 0.12),
        passHint: '팀 골드 비중을 가장 효율적인 지속 화력으로 전환하며 캐리 역할을 완수했습니다.',
        enemyLoseHint: '표준 딜 효율은 채웠지만 상대 원딜이 한타에서 더 높은 화력 비중을 뿜어냈습니다.',
        warnHint: '앞라인부터 안전하게 때리는 딜링 각을 유지하며 평타 공백 시간을 줄이세요.',
        failHint: '원딜 화력 비중이 크게 부족합니다. 한타 시작 전 위협 스킬 체크 후 사거리 끝에서 지속 딜링을 이어가세요.',
      }),
      finalizeDuty({
        key: 'adc_surv',
        label: '한타 생존력·포지셔닝',
        shortDesc: '한타 생존율 · 총 데스 억제',
        myDisplay: `생존 ${mySurv}% · ${player.totalDeaths}데스`,
        standardDisplay: '생존 68%+ · 데스 ≤4',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e
          ? `${player.totalDeaths - e.deaths > 0 ? '+' : ''}${player.totalDeaths - e.deaths}데스`
          : null,
        standardLevel:
          mySurv >= 68 && player.totalDeaths <= 4
            ? 'pass'
            : mySurv >= 55 && player.totalDeaths <= 6
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '한타에서 끝까지 살아남아 지속 딜링과 오브젝트 마무리까지 연결했습니다.',
        enemyLoseHint: '기본 생존은 지켰으나 상대 원딜보다 먼저 쓰러져 한타 후반 화력 싸움에서 밀렸습니다.',
        warnHint: '상대 핵심 이니시 스킬이 빠지기 전까지는 반 박자 늦게 진입해 생존율을 68% 이상으로 올리세요.',
        failHint: '한타 조기 데스가 잦아 팀 주력 화력이 끊겼습니다. 스펠·앞라인 거리를 기준으로 포지션을 한 걸음 더 뒤로 잡으세요.',
      }),
      finalizeDuty({
        key: 'adc_fatal',
        label: '고립사·오브젝트전 무실수',
        shortDesc: '단독 고립사 0회 · 오브젝트 직전 데스 0회',
        myDisplay: `고립 ${player.isolatedDeaths} · 직전 ${player.preObjectiveDeaths}회`,
        standardDisplay: '고립 0 · 직전 0회',
        enemyDisplay: null,
        enemyDiffDisplay: null,
        standardLevel:
          player.isolatedDeaths === 0 && player.preObjectiveDeaths === 0
            ? 'pass'
            : player.isolatedDeaths + player.preObjectiveDeaths <= 1
              ? 'warn'
              : 'fail',
        vsEnemy: 'na',
        passHint: '시야 없는 단독 행동이나 오브젝트 직전 짤림 없이 원딜 절대 원칙을 지켰습니다.',
        enemyLoseHint: '오브젝트 직전 데스가 치명적이었습니다.',
        warnHint: '단 한 번의 고립·직전 데스도 용/바론으로 직결됩니다. 서폿 없이 사이드 2차 선을 넘지 마세요.',
        failHint: '원딜의 고립·오브젝트 직전 데스가 반복됐습니다. 미드 웨이브 정리 후 무조건 서폿·정글 시야 안에서만 이동하세요.',
      }),
      finalizeDuty({
        key: 'adc_siege',
        label: '포탑·오브젝트 마무리 화력',
        shortDesc: '포탑 + 오브젝트 누적 피해량',
        myDisplay: `${fmtK(mySiege)}`,
        standardDisplay: '12.0k+',
        enemyDisplay: typeof enemySiege === 'number' ? `${fmtK(enemySiege)}` : null,
        enemyDiffDisplay:
          typeof enemySiege === 'number' ? fmtSignedK(mySiege - enemySiege) : null,
        standardLevel: mySiege >= 12000 ? 'pass' : mySiege >= 7000 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(mySiege, enemySiege, 2500),
        passHint: '교전 승리 후 포탑 철거와 오브젝트 버스트로 확실히 턴을 마감했습니다.',
        enemyLoseHint: '표준 수치는 넘겼지만 상대 원딜이 포탑·오브젝트 철거 속도에서 더 앞섰습니다.',
        warnHint: '교전 승리 직후 추격보다 포탑·용·바론 타격에 먼저 붙어 턴 전환 속도를 높이세요.',
        failHint: '원딜의 포탑·오브젝트 타격 기여가 낮습니다. 킬을 낸 직후 바로 포탑이나 오브젝트로 시선을 돌리세요.',
      }),
    ];
  } else {
    // SUP
    const myWardEcon = player.wardsKilled + player.controlWardsBought;
    const enemyWardEcon = hasEnemyExt
      ? (e!.wardsKilled || 0) + (e!.controlWardsBought || 0)
      : undefined;

    duties = [
      finalizeDuty({
        key: 'sup_vspm',
        label: '분당 시야 장악력 (VSPM)',
        shortDesc: '서폿 최우선 지표 — 분당 시야 점수',
        myDisplay: `${player.vspm.toFixed(2)}/분 (총 ${player.visionScore})`,
        standardDisplay: '1.60+/분',
        enemyDisplay: hasEnemyExt
          ? `${e!.vspm!.toFixed(2)}/분 (총 ${e!.visionScore ?? 0})`
          : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.vspm - (e!.vspm || 0), '', 2)
          : null,
        standardLevel:
          player.vspm >= 1.6 ? 'pass' : player.vspm >= 1.25 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(player.vspm, e?.vspm, 0.15),
        passHint: '분당 시야 점수 표준을 넘기고 상대 서폿보다 맵 시야를 확실히 장악했습니다.',
        enemyLoseHint: '분당 시야 1.6 표준은 채웠으나 상대 서폿이 시야 싸움에서 더 우위를 점해 오브젝트 진입이 빡빡했습니다.',
        warnHint: '서폿 아이템 완성 직후 렌즈 전환과 오브젝트 60초 전 선시야 작업을 당겨 VSPM 1.6 이상을 맞추세요.',
        failHint: '서폿 핵심 의무인 시야 점수가 표준과 상대 서폿 모두에 밀렸습니다. 귀환 후 둥지·강가 시야 선점 루틴을 최우선 교정하세요.',
      }),
      finalizeDuty({
        key: 'sup_wards',
        label: '와드 제거·제어와드 경제',
        shortDesc: '제어 와드 투자 · 상대 와드 제거 수',
        myDisplay: `핑와 ${player.controlWardsBought} · 제거 ${player.wardsKilled}`,
        standardDisplay: '핑와 4+ · 제거 5+',
        enemyDisplay: hasEnemyExt
          ? `핑와 ${e!.controlWardsBought ?? 0} · 제거 ${e!.wardsKilled ?? 0}`
          : null,
        enemyDiffDisplay:
          typeof enemyWardEcon === 'number'
            ? fmtSignedNum(myWardEcon - enemyWardEcon, '개')
            : null,
        standardLevel:
          (player.controlWardsBought >= 4 && player.wardsKilled >= 5) ||
          myWardEcon >= 10
            ? 'pass'
            : player.controlWardsBought >= 2 && player.wardsKilled >= 3
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(myWardEcon, enemyWardEcon, 2),
        passHint: '제어 와드 투자와 상대 와드 제거로 상대 시야를 지우며 안전한 교전 각을 열었습니다.',
        enemyLoseHint: '표준 와드 경제는 맞췄으나 상대 서폿이 시야 제거·핑와 싸움에서 더 적극적이었습니다.',
        warnHint: '오브젝트 1분 전 귀환 시 제어 와드 2개를 상시 구비하고 둥지 부쉬 와드 제거에 집중하세요.',
        failHint: '제어 와드 구매와 와드 제거가 크게 부족합니다. 시야를 깔기만 하지 말고 렌즈로 상대 시야를 지워야 낚시·오브젝트가 가능합니다.',
      }),
      finalizeDuty({
        key: 'sup_kp',
        label: '교전·로밍 관여 (KP%)',
        shortDesc: '팀 교전 합류 및 유충·미드 로밍 기여',
        myDisplay: `${player.killParticipation}%`,
        standardDisplay: '65%+',
        enemyDisplay: hasEnemyExt ? `${e!.killParticipation}%` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(player.killParticipation - (e!.killParticipation || 0), '%p')
          : null,
        standardLevel:
          player.killParticipation >= 65
            ? 'pass'
            : player.killParticipation >= 52
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '바텀 라인전과 유충·미드 로밍 타이밍을 정확히 연결해 팀 교전을 주도했습니다.',
        enemyLoseHint: '표준 관여율은 넘겼으나 상대 서폿의 로밍·교전 합류 빈도가 더 높았습니다.',
        warnHint: '바텀 웨이브를 밀어 넣은 귀환 턴마다 미드·유충 쪽으로 먼저 발을 풀어 교전 관여율을 65% 이상으로 끌어올리세요.',
        failHint: '서폿 교전 관여율이 낮아 팀 싸움에서 지원이 비었습니다. 정글 동선과 보폭을 맞춰 2인 시야·교전 설계를 하세요.',
      }),
      finalizeDuty({
        key: 'sup_cc',
        label: '군중제어·교전 개시/보호',
        shortDesc: 'CC 누적 시간(초) · 교전 변수 창출',
        myDisplay: `${myCc}초`,
        standardDisplay: '28초+',
        enemyDisplay: hasEnemyExt ? `${e!.timeCCingOthers ?? 0}초` : null,
        enemyDiffDisplay: hasEnemyExt
          ? fmtSignedNum(myCc - (e!.timeCCingOthers || 0), '초')
          : null,
        standardLevel: myCc >= 28 ? 'pass' : myCc >= 18 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(myCc, e?.timeCCingOthers, 6),
        passHint: '이니시·아군 보호 CC를 정확히 꽂아 한타 구도를 유리하게 열었습니다.',
        enemyLoseHint: '기본 CC 기여는 있었으나 상대 서폿의 교전 제어력이 더 크게 작용했습니다.',
        warnHint: '한타에서 선진입 또는 원딜 물림 방어 중 역할을 명확히 정해 CC 적중률을 높이세요.',
        failHint: '군중제어 기여가 부족합니다. 시야 우위를 먼저 확보해 상대가 예측 못 하는 각에서 CC를 연계하세요.',
      }),
      finalizeDuty({
        key: 'sup_surv',
        label: '시야 작업·페이스체크 생존',
        shortDesc: '단독 시야 작업 고립사 · 오브젝트 직전 데스 억제',
        myDisplay: `고립 ${player.isolatedDeaths} · 직전 ${player.preObjectiveDeaths}회`,
        standardDisplay: '고립 ≤1 · 직전 0회',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e
          ? `${player.totalDeaths - e.deaths > 0 ? '+' : ''}${player.totalDeaths - e.deaths}데스`
          : null,
        standardLevel:
          player.isolatedDeaths <= 1 && player.preObjectiveDeaths === 0
            ? 'pass'
            : player.isolatedDeaths <= 2 && player.preObjectiveDeaths <= 1
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '시야 작업 중 단독으로 끊기지 않고 안정적으로 오브젝트 세팅을 마쳤습니다.',
        enemyLoseHint: '고립사는 억제했으나 상대 서폿보다 데스가 많아 시야 유지 공백이 생겼습니다.',
        warnHint: '어두운 부쉬에 혼자 페이스체크하지 말고 정글·미드와 2인 1조로 시야를 여세요.',
        failHint: '시야 작업 중 단독 짤림이나 오브젝트 직전 데스가 치명적이었습니다. 정글과 동시 진입 콜을 필수 규칙으로 두세요.',
      }),
    ];
  }

  const totalScore = Math.max(
    0,
    Math.min(100, duties.reduce((sum, d) => sum + d.score, 0))
  );
  const passCount = duties.filter((d) => d.status === 'pass').length;
  const warnCount = duties.filter((d) => d.status === 'warn').length;
  const failCount = duties.filter((d) => d.status === 'fail').length;
  const enemyWinCount = duties.filter((d) => d.vsEnemy === 'win').length;
  const enemyLoseCount = duties.filter((d) => d.vsEnemy === 'lose').length;

  const sortedByBest = [...duties].sort((a, b) => b.score - a.score);
  const sortedByWorst = [...duties].sort((a, b) => a.score - b.score);

  return {
    role: player.role,
    roleTitle: ROLE_TITLES[player.role],
    memberKey: player.memberKey,
    displayName: player.displayName,
    championName: player.championName,
    enemyChampionName: e?.championName || null,
    hasEnemyComparison: hasEnemyExt,
    totalScore,
    grade: scoreToGrade(totalScore),
    passCount,
    warnCount,
    failCount,
    enemyWinCount,
    enemyLoseCount,
    duties,
    topStrengthDuty: sortedByBest[0],
    topWeaknessDuty: sortedByWorst[0],
  };
}

export function evaluateMatchRoleScorecards(
  match: AnalyzedMatch
): PlayerRoleScorecard[] {
  const enemyByRole = new Map<Role, EnemyPlayerSlot>();
  (match.enemies || []).forEach((e) => enemyByRole.set(e.role, e));
  return match.players.map((p) =>
    evaluatePlayerRoleScorecard(p, enemyByRole.get(p.role), match.gameDurationSec)
  );
}

/**
 * Cumulative role mastery across all matches played by a member in their primary (or selected) role.
 */
export function computeMemberRoleMastery(
  matches: AnalyzedMatch[],
  memberKey: string,
  roleFilter?: Role
): MemberRoleMasterySummary | null {
  const appearances: Array<{
    match: AnalyzedMatch;
    player: PlayerMatchMetrics;
    enemy?: EnemyPlayerSlot;
  }> = [];

  matches.forEach((m) => {
    const p = m.players.find((pl) => pl.memberKey === memberKey);
    if (!p) return;
    const enemy = (m.enemies || []).find((e) => e.role === p.role);
    appearances.push({ match: m, player: p, enemy });
  });

  if (appearances.length === 0) return null;

  const roleCounts = new Map<Role, number>();
  appearances.forEach((a) => {
    roleCounts.set(a.player.role, (roleCounts.get(a.player.role) || 0) + 1);
  });

  const availableRoles = Array.from(roleCounts.entries())
    .map(([role, games]) => ({ role, games }))
    .sort((a, b) => b.games - a.games);

  const targetRole: Role =
    roleFilter && roleCounts.has(roleFilter)
      ? roleFilter
      : availableRoles[0].role;

  const roleApps = appearances.filter((a) => a.player.role === targetRole);
  const scorecards = roleApps.map((a) =>
    evaluatePlayerRoleScorecard(a.player, a.enemy, a.match.gameDurationSec)
  );

  const games = scorecards.length;
  const enemyComparedGames = scorecards.filter((s) => s.hasEnemyComparison).length;
  const avgScore = Math.round(
    scorecards.reduce((sum, s) => sum + s.totalScore, 0) / Math.max(1, games)
  );

  // Helper to compute clean averages for each role's 5 duties
  const avg = (vals: number[]) =>
    vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;

  const templateDuties = scorecards[0].duties;

  const duties: CumulativeRoleDutyStat[] = templateDuties.map((tmpl, idx) => {
    const rows = scorecards.map((s) => s.duties[idx]);
    const avgDutyScore = Number(
      (rows.reduce((s, r) => s + r.score, 0) / Math.max(1, games)).toFixed(1)
    );
    const stdPassRate = Math.round(
      (rows.filter((r) => r.standardMet).length / Math.max(1, games)) * 100
    );
    const enemyRows = rows.filter((r) => r.vsEnemy !== 'na');
    const enemyWinRate =
      enemyRows.length > 0
        ? Math.round(
            (enemyRows.filter((r) => r.vsEnemy === 'win').length / enemyRows.length) *
              100
          )
        : null;

    // Build accurate average display values by duty key
    let avgMyDisplay = '';
    let avgEnemyDisplay: string | null = null;
    let avgDiffDisplay: string | null = null;

    const myPlayers = roleApps.map((a) => a.player);
    const pairedWithExt = roleApps.filter((a) => hasExtendedEnemyStats(a.enemy));
    const pairedWithBasic = roleApps.filter((a) => Boolean(a.enemy));

    switch (tmpl.key) {
      case 'top_lane15': {
        const gd = avg(myPlayers.map((p) => p.goldDiff15));
        const xd = avg(myPlayers.map((p) => p.xpDiff15));
        avgMyDisplay = `${fmtSignedNum(gd, 'G')} (XP ${fmtSignedNum(xd)})`;
        avgEnemyDisplay = '기준선 0G';
        avgDiffDisplay = fmtSignedNum(gd, 'G');
        break;
      }
      case 'top_cspm':
      case 'jug_tempo':
      case 'mid_lane':
      case 'adc_farm': {
        const myV = avg(myPlayers.map((p) => p.cspm ?? 0));
        avgMyDisplay = `${myV.toFixed(1)}/분`;
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.cspm || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.cspm ?? 0));
          avgEnemyDisplay = `${enV.toFixed(1)}/분`;
          avgDiffDisplay = fmtSignedNum(myPaired - enV, '', 1);
        }
        break;
      }
      case 'top_turret': {
        const myV = avg(myPlayers.map((p) => p.damageDealtToTurrets ?? 0));
        avgMyDisplay = fmtK(myV);
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.damageDealtToTurrets || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.damageDealtToTurrets ?? 0));
          avgEnemyDisplay = fmtK(enV);
          avgDiffDisplay = fmtSignedK(myPaired - enV);
        }
        break;
      }
      case 'top_deaths': {
        const iso = avg(myPlayers.map((p) => p.isolatedDeaths));
        const dth = avg(myPlayers.map((p) => p.totalDeaths));
        avgMyDisplay = `고립 ${iso.toFixed(1)} · ${dth.toFixed(1)}데스`;
        if (pairedWithBasic.length > 0) {
          const enD = avg(pairedWithBasic.map((a) => a.enemy!.deaths));
          const myPaired = avg(pairedWithBasic.map((a) => a.player.totalDeaths));
          avgEnemyDisplay = `${enD.toFixed(1)}데스`;
          avgDiffDisplay = fmtSignedNum(myPaired - enD, '데스', 1);
        }
        break;
      }
      case 'top_kp':
      case 'jug_kp':
      case 'mid_kp':
      case 'sup_kp': {
        const myV = avg(myPlayers.map((p) => p.killParticipation));
        avgMyDisplay = `${Math.round(myV)}%`;
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.killParticipation || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.killParticipation));
          avgEnemyDisplay = `${Math.round(enV)}%`;
          avgDiffDisplay = fmtSignedNum(myPaired - enV, '%p');
        }
        break;
      }
      case 'jug_obj': {
        const myV = avg(myPlayers.map((p) => p.damageDealtToObjectives ?? 0));
        avgMyDisplay = fmtK(myV);
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.damageDealtToObjectives || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.damageDealtToObjectives ?? 0));
          avgEnemyDisplay = fmtK(enV);
          avgDiffDisplay = fmtSignedK(myPaired - enV);
        }
        break;
      }
      case 'jug_vision':
      case 'mid_vision':
      case 'sup_vspm': {
        const myV = avg(myPlayers.map((p) => p.vspm));
        const myCw = avg(myPlayers.map((p) => p.controlWardsBought));
        avgMyDisplay =
          tmpl.key === 'sup_vspm'
            ? `${myV.toFixed(2)}/분`
            : `${myV.toFixed(2)} (핑와 ${myCw.toFixed(1)})`;
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.vspm || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.vspm));
          avgEnemyDisplay = `${enV.toFixed(2)}/분`;
          avgDiffDisplay = fmtSignedNum(myPaired - enV, '', 2);
        }
        break;
      }
      case 'jug_preobj':
      case 'sup_surv': {
        const pre = avg(myPlayers.map((p) => p.preObjectiveDeaths));
        const iso = avg(myPlayers.map((p) => p.isolatedDeaths));
        avgMyDisplay = `직전 ${pre.toFixed(1)} · 고립 ${iso.toFixed(1)}`;
        if (pairedWithBasic.length > 0) {
          const enD = avg(pairedWithBasic.map((a) => a.enemy!.deaths));
          const myPaired = avg(pairedWithBasic.map((a) => a.player.totalDeaths));
          avgEnemyDisplay = `총 ${enD.toFixed(1)}데스`;
          avgDiffDisplay = fmtSignedNum(myPaired - enD, '데스', 1);
        }
        break;
      }
      case 'mid_dmg':
      case 'adc_dmg': {
        const myV = avg(myPlayers.map((p) => p.damagePerGoldRatio));
        avgMyDisplay = `${myV.toFixed(2)}x`;
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.damagePerGoldRatio || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.damagePerGoldRatio));
          avgEnemyDisplay = `${enV.toFixed(2)}x`;
          avgDiffDisplay = fmtSignedNum(myPaired - enV, 'x', 2);
        }
        break;
      }
      case 'mid_surv':
      case 'adc_surv': {
        const surv = avg(myPlayers.map((p) => p.teamfightSurvivalRate ?? 60));
        const dth = avg(myPlayers.map((p) => p.totalDeaths));
        avgMyDisplay = `생존 ${Math.round(surv)}% · ${dth.toFixed(1)}데스`;
        if (pairedWithBasic.length > 0) {
          const enD = avg(pairedWithBasic.map((a) => a.enemy!.deaths));
          const myPaired = avg(pairedWithBasic.map((a) => a.player.totalDeaths));
          avgEnemyDisplay = `${enD.toFixed(1)}데스`;
          avgDiffDisplay = fmtSignedNum(myPaired - enD, '데스', 1);
        }
        break;
      }
      case 'adc_fatal': {
        const iso = avg(myPlayers.map((p) => p.isolatedDeaths));
        const pre = avg(myPlayers.map((p) => p.preObjectiveDeaths));
        avgMyDisplay = `고립 ${iso.toFixed(1)} · 직전 ${pre.toFixed(1)}`;
        break;
      }
      case 'adc_siege': {
        const myV = avg(
          myPlayers.map(
            (p) => (p.damageDealtToTurrets ?? 0) + (p.damageDealtToObjectives ?? 0)
          )
        );
        avgMyDisplay = fmtK(myV);
        if (pairedWithExt.length > 0) {
          const enV = avg(
            pairedWithExt.map(
              (a) =>
                (a.enemy!.damageDealtToTurrets || 0) +
                (a.enemy!.damageDealtToObjectives || 0)
            )
          );
          const myPaired = avg(
            pairedWithExt.map(
              (a) =>
                (a.player.damageDealtToTurrets ?? 0) +
                (a.player.damageDealtToObjectives ?? 0)
            )
          );
          avgEnemyDisplay = fmtK(enV);
          avgDiffDisplay = fmtSignedK(myPaired - enV);
        }
        break;
      }
      case 'sup_wards': {
        const cw = avg(myPlayers.map((p) => p.controlWardsBought));
        const wk = avg(myPlayers.map((p) => p.wardsKilled));
        avgMyDisplay = `핑와 ${cw.toFixed(1)} · 제거 ${wk.toFixed(1)}`;
        if (pairedWithExt.length > 0) {
          const enCw = avg(pairedWithExt.map((a) => a.enemy!.controlWardsBought || 0));
          const enWk = avg(pairedWithExt.map((a) => a.enemy!.wardsKilled || 0));
          const mySum = avg(
            pairedWithExt.map((a) => a.player.controlWardsBought + a.player.wardsKilled)
          );
          avgEnemyDisplay = `핑와 ${enCw.toFixed(1)} · 제거 ${enWk.toFixed(1)}`;
          avgDiffDisplay = fmtSignedNum(mySum - (enCw + enWk), '개', 1);
        }
        break;
      }
      case 'sup_cc': {
        const myV = avg(myPlayers.map((p) => p.timeCCingOthers ?? 0));
        avgMyDisplay = `${Math.round(myV)}초`;
        if (pairedWithExt.length > 0) {
          const enV = avg(pairedWithExt.map((a) => a.enemy!.timeCCingOthers || 0));
          const myPaired = avg(pairedWithExt.map((a) => a.player.timeCCingOthers ?? 0));
          avgEnemyDisplay = `${Math.round(enV)}초`;
          avgDiffDisplay = fmtSignedNum(myPaired - enV, '초');
        }
        break;
      }
      default: {
        avgMyDisplay = tmpl.myDisplay;
      }
    }

    const status: RoleDutyStatus =
      avgDutyScore >= 15 ? 'pass' : avgDutyScore >= 11 ? 'warn' : 'fail';
    const statusLabel =
      status === 'pass'
        ? '역할 안정'
        : status === 'warn'
          ? '기복·보완'
          : '핵심 보완 필요';

    // Pick the most representative coaching hint (prefer worst failing/warning match if low score)
    const representative =
      status === 'pass'
        ? rows.find((r) => r.status === 'pass') || rows[0]
        : rows.find((r) => r.status === 'fail') ||
          rows.find((r) => r.status === 'warn') ||
          rows[0];

    return {
      key: tmpl.key,
      label: tmpl.label,
      standardDisplay: tmpl.standardDisplay,
      avgMyDisplay,
      avgEnemyDisplay,
      avgDiffDisplay,
      standardPassRate: stdPassRate,
      enemyWinRate,
      enemyComparedGames: enemyRows.length,
      avgScore: avgDutyScore,
      status,
      statusLabel,
      coachingHint: representative.coachingHint,
    };
  });

  const sortedBest = [...duties].sort((a, b) => b.avgScore - a.avgScore);
  const sortedWorst = [...duties].sort((a, b) => a.avgScore - b.avgScore);

  return {
    memberKey,
    displayName: roleApps[0].player.displayName,
    role: targetRole,
    roleTitle: ROLE_TITLES[targetRole],
    games,
    enemyComparedGames,
    avgScore,
    grade: scoreToGrade(avgScore),
    availableRoles,
    duties,
    strongestDuty: sortedBest[0],
    weakestDuty: sortedWorst[0],
  };
}

/**
 * Compact, high-signal Korean rubric block for single-match Gemini AI Coach prompts.
 */
export function formatRoleScorecardForPrompt(sc: PlayerRoleScorecard): string {
  const dutyLines = sc.duties
    .map((d) => {
      const vsPart = d.enemyDisplay
        ? ` | 상대 ${d.enemyDisplay}(${d.enemyDiffDisplay || '비교'})`
        : '';
      return `    - [${d.statusLabel}] ${d.label}: 내 수치 ${d.myDisplay} (표준 ${d.standardDisplay}${vsPart}) → ${d.score}/20점`;
    })
    .join('\n');

  return [
    `  • ${ROLE_LABELS[sc.role]} ${sc.displayName}(${sc.championName}${sc.enemyChampionName ? ` vs ${sc.enemyChampionName}` : ''}) — 역할수행 ${sc.totalScore}점(${sc.grade}) [${sc.roleTitle}] · 충족 ${sc.passCount}/보완 ${sc.warnCount}/미달 ${sc.failCount}`,
    dutyLines,
  ].join('\n');
}

/**
 * Compact Korean summary block for cumulative Head Coach Gemini prompts.
 */
export function formatMemberMasteryForPrompt(m: MemberRoleMasterySummary): string {
  const dutyText = m.duties
    .map((d) => {
      const vsPart = d.avgEnemyDisplay
        ? ` / 상대평균 ${d.avgEnemyDisplay}(${d.avgDiffDisplay || '-'}, 우위율 ${d.enemyWinRate ?? 0}%)`
        : '';
      return `${d.label}: 평균 ${d.avgMyDisplay} [표준 ${d.standardDisplay}, 충족률 ${d.standardPassRate}%${vsPart}] (${d.statusLabel})`;
    })
    .join(' | ');
  return `- ${m.displayName} (주포지션 ${ROLE_LABELS[m.role]} ${m.games}판 · 평균 역할수행 ${m.avgScore}점 ${m.grade}): ${dutyText} → 최우선 교정 항목: ${m.weakestDuty.label}`;
}
