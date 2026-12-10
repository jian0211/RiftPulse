import { ROLE_LABELS } from '../types/analytics.ts';
import type {
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  Role,
  RoleDutyCheck,
  RoleDutyStatus,
  RoleDutyTier,
  RoleDutyVsEnemyStatus,
} from '../types/analytics.ts';
import { resolveChampionArchetype } from './championArchetypes.ts';

const ROLE_TITLES: Record<Role, string> = {
  TOP: '사이드 주도권 · 고립 억제',
  JUG: '초반 템포 · 오브젝트 설계',
  MID: '라인 선푸시 · 합류 · 화력',
  ADC: '안전 성장 · 최대 화력 · 생존',
  SUP: '시야 경제 · 선세팅 · 교전 제어',
};

function scoreToGrade(score: number): string {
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
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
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

interface DutyEvalInput {
  key: string;
  tier: RoleDutyTier;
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
  const score = hasEnemy
    ? (input.standardLevel === 'pass' ? 12 : input.standardLevel === 'warn' ? 7 : 3) +
      (input.vsEnemy === 'win' ? 8 : input.vsEnemy === 'even' ? 5 : 2)
    : input.standardLevel === 'pass'
      ? 20
      : input.standardLevel === 'warn'
        ? 12
        : 5;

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

export function evaluateTwoLayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy?: EnemyPlayerSlot | null,
  gameDurationSec = 1800
): PlayerRoleScorecard {
  const e = enemy || null;
  const hasEnemyExt = Boolean(
    e &&
      (typeof e.cspm === 'number' ||
        typeof e.vspm === 'number' ||
        typeof e.dpm === 'number')
  );
  const durationMin = Math.max(10, gameDurationSec / 60);
  const archetype = resolveChampionArchetype(player.championName, player.role);

  const cspm = player.cspm ?? 0;
  const dpm = Math.round((player.totalChampionDamage || 0) / durationMin);
  const objDmg = player.damageDealtToObjectives ?? 0;
  const turretDmg = player.damageDealtToTurrets ?? 0;
  const ccSec = player.timeCCingOthers ?? 0;
  const tankPct = player.damageTakenOnTeamPercentage ?? player.tankShare ?? 0;
  const tfSurv = player.teamfightSurvivalRate ?? 55;
  const effDmg = player.effectiveDamageRatio ?? 48;
  const costlyDeaths = player.costlyDeaths ?? Math.max(0, player.totalDeaths - 2);
  const immoKills = player.immobilizeAndKillWithAlly;
  const pickKills = player.pickKillWithAlly;
  const effHealShield = player.effectiveHealAndShielding;
  const saveAlly = player.saveAllyFromDeath ?? 0;
  const jgCs10 = player.jungleCsBefore10Minutes;
  const scuttles = player.scuttleCrabKills ?? 0;
  const soloKills = player.soloKills ?? 0;

  let coreDuties: RoleDutyCheck[] = [];
  let archetypeDuties: RoleDutyCheck[] = [];

  const buildTankSoakDuty = (key: string, passPct: number, warnPct: number) =>
    finalizeDuty({
      key,
      tier: 'archetype',
      label: '팀 피해 흡수 비중',
      shortDesc: '앞라인에서 상대 스킬과 화력을 대신 받아낸 비중',
      myDisplay: `${tankPct.toFixed(1)}%`,
      standardDisplay: `≥ ${passPct}%`,
      enemyDisplay: null,
      enemyDiffDisplay: null,
      standardLevel: tankPct >= passPct ? 'pass' : tankPct >= warnPct ? 'warn' : 'fail',
      vsEnemy: 'na',
      passHint: '앞라인에서 충분한 피해를 흡수해 아군 딜러에게 안정적인 딜 각을 만들어 주었습니다.',
      enemyLoseHint: '피해 흡수는 했으나 상대 앞라인보다 버티는 힘이 부족했습니다.',
      warnHint: '한타 시작 전 시야 장악과 선진입 포지션으로 아군보다 먼저 스킬을 받아내 보세요.',
      failHint: '탱커/앞라인 역할 대비 피해 흡수 비중이 낮았습니다. 딜러 뒤가 아닌 최전선에서 각을 열어야 합니다.',
    });

  const buildCcEngageDuty = (key: string, passImmo: number, passCcSec: number) => {
    const hasImmo = typeof immoKills === 'number' && immoKills > 0;
    return finalizeDuty({
      key,
      tier: 'archetype',
      label: hasImmo ? 'CC 킬 연계' : 'CC 교전 제어',
      shortDesc: hasImmo
        ? '적중시킨 CC가 실제 아군 킬로 연결된 횟수'
        : '교전에서 상대를 묶어 아군 호응을 유도한 CC 누적 시간',
      myDisplay: hasImmo ? `${immoKills}회 (CC ${ccSec}초)` : `${ccSec}초`,
      standardDisplay: hasImmo ? `≥ ${passImmo}회` : `≥ ${passCcSec}초`,
      enemyDisplay: typeof e?.timeCCingOthers === 'number' ? `CC ${e.timeCCingOthers}초` : null,
      enemyDiffDisplay:
        typeof e?.timeCCingOthers === 'number'
          ? fmtSignedNum(ccSec - e.timeCCingOthers, '초')
          : null,
      standardLevel: hasImmo
        ? immoKills >= passImmo
          ? 'pass'
          : immoKills >= Math.max(1, passImmo - 2)
            ? 'warn'
            : 'fail'
        : ccSec >= passCcSec
          ? 'pass'
          : ccSec >= Math.round(passCcSec * 0.65)
            ? 'warn'
            : 'fail',
      vsEnemy: compareHigherBetter(ccSec, e?.timeCCingOthers, 5),
      passHint: '확실한 CC 연계로 아군 킬과 한타 승리를 열어 주었습니다.',
      enemyLoseHint: 'CC 기여는 있었으나 상대 이니시/제어력에 밀렸습니다.',
      warnHint: '아군 딜러 사거리와 호응 타이밍을 확인한 뒤 CC를 연계하면 킬 전환율이 크게 오릅니다.',
      failHint: '이니시/CC 역할 대비 교전 제어 기여가 부족했습니다. 오브젝트 선합류 후 먼저 각을 잡아보세요.',
    });
  };

  const buildEffDmgDuty = (key: string, passEff: number, warnEff: number) =>
    finalizeDuty({
      key,
      tier: 'archetype',
      label: '유효 딜 비율',
      shortDesc: '전체 딜량 중 실제 킬로 이어진 교전에 기여한 실질 화력 비중',
      myDisplay: `${effDmg}% (DPM ${dpm})`,
      standardDisplay: `≥ ${passEff}%`,
      enemyDisplay: typeof e?.dpm === 'number' ? `DPM ${e.dpm}` : null,
      enemyDiffDisplay: typeof e?.dpm === 'number' ? fmtSignedNum(dpm - e.dpm) : null,
      standardLevel: effDmg >= passEff ? 'pass' : effDmg >= warnEff ? 'warn' : 'fail',
      vsEnemy: compareHigherBetter(dpm, e?.dpm, 60),
      passHint: '허수 딜이 아니라 실제 킬을 만들어내는 유효 화력 비중이 높았습니다.',
      enemyLoseHint: '유효 딜 비율은 준수했으나 상대 맞라이너보다 총 화력(DPM)이 밀렸습니다.',
      warnHint: '견제 후 킬각까지 이어지지 않는 소모전보다 오브젝트 교전 집중 화력을 높여보세요.',
      failHint: '실제 킬로 연결된 유효 딜 비중이 낮았습니다. 핵심 교전 합류와 타겟 집중이 필요합니다.',
    });

  const buildTfSurvivalDuty = (key: string, passRate: number, warnRate: number) =>
    finalizeDuty({
      key,
      tier: 'archetype',
      label: '한타 생존율',
      shortDesc: '12분 이후 다수 교전에서 살아남아 지속 기여한 비율',
      myDisplay: `${tfSurv}%`,
      standardDisplay: `≥ ${passRate}%`,
      enemyDisplay: e ? `총 ${e.deaths}데스` : null,
      enemyDiffDisplay: e ? fmtSignedNum(player.totalDeaths - e.deaths, '데스') : null,
      standardLevel: tfSurv >= passRate ? 'pass' : tfSurv >= warnRate ? 'warn' : 'fail',
      vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
      passHint: '교전에서 끝까지 살아남아 지속적인 영향력을 발휘했습니다.',
      enemyLoseHint: '한타 생존율은 양호했으나 전체 데스가 상대보다 많았습니다.',
      warnHint: '상대 핵심 진입 스킬이 빠진 뒤 포지션을 잡으면 생존율이 크게 올라갑니다.',
      failHint: '한타 초반에 너무 빨리 끊겼습니다. 안전 거리 유지와 생존 스킬 아끼기가 최우선입니다.',
    });

  const buildTurretPushDuty = (key: string, passDmg: number, warnDmg: number) =>
    finalizeDuty({
      key,
      tier: 'archetype',
      label: '포탑 철거 압박',
      shortDesc: '사이드 압박 및 한타 승리 후 실제 포탑 철거로 전환한 딜량',
      myDisplay: fmtK(turretDmg),
      standardDisplay: `≥ ${fmtK(passDmg)}`,
      enemyDisplay: typeof e?.damageDealtToTurrets === 'number' ? fmtK(e.damageDealtToTurrets) : null,
      enemyDiffDisplay:
        typeof e?.damageDealtToTurrets === 'number'
          ? fmtSignedK(turretDmg - e.damageDealtToTurrets)
          : null,
      standardLevel: turretDmg >= passDmg ? 'pass' : turretDmg >= warnDmg ? 'warn' : 'fail',
      vsEnemy: compareHigherBetter(turretDmg, e?.damageDealtToTurrets, 800),
      passHint: '사이드와 포탑 철거로 상대 운영을 강하게 압박했습니다.',
      enemyLoseHint: '포탑 딜은 넣었으나 상대의 철거 속도가 더 빨랐습니다.',
      warnHint: '라인 주도권이나 교전 승리 직후 포탑 체력을 깎는 습관을 더 살려보세요.',
      failHint: '포탑 철거 기여가 부족했습니다. 킬 이후 집 대신 포탑 압박으로 이득을 굳히세요.',
    });

  if (player.role === 'TOP') {
    coreDuties = [
      finalizeDuty({
        key: 'top_core_lane15',
        tier: 'core',
        label: '15분 라인전 기반',
        shortDesc: '초반 맞라인 CS·골드 격차를 버티거나 앞서 나가는 기본기',
        myDisplay: `CS ${fmtSignedNum(player.csDiff15)} · ${fmtSignedK(player.goldDiff15)}G`,
        standardDisplay: 'CS ≥ -8 · 골드 ≥ -400G',
        enemyDisplay: '맞라이너 기준 0',
        enemyDiffDisplay: `${fmtSignedNum(player.csDiff15)} CS`,
        standardLevel:
          player.csDiff15 >= -8 && player.goldDiff15 >= -400
            ? 'pass'
            : player.csDiff15 >= -18 && player.goldDiff15 >= -1000
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.goldDiff15, 0, 250),
        passHint: '초반 15분 라인전을 안정적으로 버텨 팀의 초반 기반을 지켜냈습니다.',
        enemyLoseHint: '기준선은 지켰으나 상대 탑이 더 큰 격차를 벌렸습니다.',
        warnHint: '불리한 상성일수록 무리한 딜교환 대신 경험치와 웨이브 손실 최소화에 집중하세요.',
        failHint: '15분 라인전 격차가 크게 벌어졌습니다. 초반 솔로킬·갱킹 회피가 최우선 과제입니다.',
      }),
      finalizeDuty({
        key: 'top_core_isolated',
        tier: 'core',
        label: '고립 데스 억제',
        shortDesc: '사이드 라인에서 아군 합류 없이 혼자 끊기는 실수 방지',
        myDisplay: `${player.isolatedDeaths}회`,
        standardDisplay: '≤ 2회',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e ? fmtSignedNum(player.totalDeaths - e.deaths, '데스') : null,
        standardLevel:
          player.isolatedDeaths <= 2 ? 'pass' : player.isolatedDeaths <= 3 ? 'warn' : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '사이드 압박 중에도 적 위치를 의식해 고립사를 잘 억제했습니다.',
        enemyLoseHint: '고립사는 적었으나 전체 데스가 상대 탑보다 많았습니다.',
        warnHint: '상대 정글·서폿 위치가 안 보일 때는 강가 너머 푸시를 한 템포 멈추세요.',
        failHint: '사이드 고립 데스가 잦아 상대에게 공짜 현상금과 오브젝트 각을 내주었습니다.',
      }),
      finalizeDuty({
        key: 'top_core_costly',
        tier: 'core',
        label: '손해 데스 억제',
        shortDesc: '교환 이득 없이 일방적으로 잘린 순손실 데스 관리',
        myDisplay: `${costlyDeaths}회`,
        standardDisplay: '≤ 2회',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: null,
        standardLevel: costlyDeaths <= 2 ? 'pass' : costlyDeaths <= 4 ? 'warn' : 'fail',
        vsEnemy: 'na',
        passHint: '불필요한 일방적 데스 없이 팀에 이득을 남기는 플레이를 했습니다.',
        enemyLoseHint: '손해 데스는 적었으나 상대 탑보다 데스가 많았습니다.',
        warnHint: '오브젝트 1분 전 무리한 사이드 깊숙이 진입을 줄이면 손해 데스가 크게 줍니다.',
        failHint: '교환 이득 없는 손해 데스가 많았습니다. 아군 본대와 라인 타이밍을 맞춰주세요.',
      }),
    ];

    if (archetype.id === 'top_tank') {
      archetypeDuties = [
        buildTankSoakDuty('top_arch_tank_soak', 25, 19),
        buildCcEngageDuty('top_arch_tank_cc', 4, 24),
      ];
    } else if (archetype.id === 'top_ranged') {
      archetypeDuties = [
        buildEffDmgDuty('top_arch_ranged_eff', 52, 42),
        finalizeDuty({
          key: 'top_arch_ranged_dpg',
          tier: 'archetype',
          label: '골드당 딜 효율',
          shortDesc: '먹은 골드 비중 대비 챔피언 딜량 기여 효율',
          myDisplay: `${player.damagePerGoldRatio.toFixed(2)}x`,
          standardDisplay: '≥ 1.05x',
          enemyDisplay:
            typeof e?.damagePerGoldRatio === 'number'
              ? `${e.damagePerGoldRatio.toFixed(2)}x`
              : null,
          enemyDiffDisplay:
            typeof e?.damagePerGoldRatio === 'number'
              ? fmtSignedNum(player.damagePerGoldRatio - e.damagePerGoldRatio, 'x', 2)
              : null,
          standardLevel:
            player.damagePerGoldRatio >= 1.05
              ? 'pass'
              : player.damagePerGoldRatio >= 0.88
                ? 'warn'
                : 'fail',
          vsEnemy: compareHigherBetter(player.damagePerGoldRatio, e?.damagePerGoldRatio, 0.1),
          passHint: '원거리/딜러 탑으로서 먹은 골드를 높은 화력으로 완벽히 전환했습니다.',
          enemyLoseHint: '효율은 좋았으나 상대 탑의 골드 전환 효율이 더 높았습니다.',
          warnHint: '한타 진입 전 견제 포지션을 미리 잡아 딜 기여도를 끌어올려 보세요.',
          failHint: '딜러 탑을 픽했으나 골드 대비 화력 전환이 부족했습니다.',
        }),
      ];
    } else {
      archetypeDuties = [
        buildTurretPushDuty('top_arch_split_turret', 4500, 2200),
        finalizeDuty({
          key: 'top_arch_split_duel',
          tier: 'archetype',
          label: '사이드 1:1 압박',
          shortDesc: '솔로킬 또는 15분 맞라인 골드 우위로 사이드 주도권 확보',
          myDisplay: `솔로킬 ${soloKills} · GD@15 ${fmtSignedK(player.goldDiff15)}G`,
          standardDisplay: '솔로킬 ≥ 1 또는 GD@15 ≥ +400G',
          enemyDisplay: null,
          enemyDiffDisplay: null,
          standardLevel:
            soloKills >= 1 || player.goldDiff15 >= 400
              ? 'pass'
              : player.goldDiff15 >= -200
                ? 'warn'
                : 'fail',
          vsEnemy: compareHigherBetter(player.goldDiff15, 0, 300),
          passHint: '사이드 1:1 주도권을 잡아 상대의 인원 분산을 이끌어냈습니다.',
          enemyLoseHint: '주도권은 있었으나 상대가 더 크게 성장했습니다.',
          warnHint: '1코어 타이밍을 기준으로 확실한 1:1 압박 각을 만들어 보세요.',
          failHint: '스플릿 브루저의 강점인 사이드 주도권을 살리지 못했습니다.',
        }),
      ];
    }
  } else if (player.role === 'JUG') {
    coreDuties = [
      finalizeDuty({
        key: 'jug_core_obj',
        tier: 'core',
        label: '오브젝트 주도권',
        shortDesc: '용·유충·전령·바론 등 핵심 오브젝트 딜·확보 기여',
        myDisplay: fmtK(objDmg),
        standardDisplay: '≥ 22.0k',
        enemyDisplay:
          typeof e?.damageDealtToObjectives === 'number'
            ? fmtK(e.damageDealtToObjectives)
            : null,
        enemyDiffDisplay:
          typeof e?.damageDealtToObjectives === 'number'
            ? fmtSignedK(objDmg - e.damageDealtToObjectives)
            : null,
        standardLevel: objDmg >= 22000 ? 'pass' : objDmg >= 13000 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(objDmg, e?.damageDealtToObjectives, 3000),
        passHint: '오브젝트 주도권을 적극적으로 설계하고 확보에 크게 기여했습니다.',
        enemyLoseHint: '오브젝트 딜은 넣었으나 상대 정글의 오브젝트 장악력이 더 높았습니다.',
        warnHint: '유충·드래곤 생성 40초 전에 동선을 미리 해당 진영으로 맞춰 보세요.',
        failHint: '오브젝트 기여도가 크게 부족했습니다. 5인 팀 정글의 1순위 책임은 오브젝트 설계입니다.',
      }),
      finalizeDuty({
        key: 'jug_core_kp',
        tier: 'core',
        label: '교전 관여율 (KP)',
        shortDesc: '팀 전체 킬 중 정글이 갱킹·합류로 관여한 비율',
        myDisplay: `${player.killParticipation}%`,
        standardDisplay: '≥ 55%',
        enemyDisplay: typeof e?.killParticipation === 'number' ? `${e.killParticipation}%` : null,
        enemyDiffDisplay:
          typeof e?.killParticipation === 'number'
            ? fmtSignedNum(player.killParticipation - e.killParticipation, '%p')
            : null,
        standardLevel:
          player.killParticipation >= 55
            ? 'pass'
            : player.killParticipation >= 43
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '팀 교전과 갱킹에 꾸준히 합류해 정글 영향력을 확실히 발휘했습니다.',
        enemyLoseHint: '관여율은 준수했으나 상대 정글이 더 많은 교전에 개입했습니다.',
        warnHint: '캠프 정리에만 묶이지 말고 라인 주도권 있는 쪽으로 먼저 동선을 연결하세요.',
        failHint: '교전 관여율이 너무 낮아 아군 라인들이 수적 열세에 놓였습니다.',
      }),
      finalizeDuty({
        key: 'jug_core_preobj',
        tier: 'core',
        label: '오브젝트 직전 생존',
        shortDesc: '강타를 쥔 정글러가 오브젝트 직전 잘리지 않는 리스크 관리',
        myDisplay: `직전 ${player.preObjectiveDeaths}회 · 고립 ${player.isolatedDeaths}회`,
        standardDisplay: '직전 0회 · 고립 ≤ 1회',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e ? fmtSignedNum(player.totalDeaths - e.deaths, '데스') : null,
        standardLevel:
          player.preObjectiveDeaths === 0 && player.isolatedDeaths <= 1
            ? 'pass'
            : player.preObjectiveDeaths <= 1 && player.isolatedDeaths <= 2
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '강타를 지닌 정글러가 중요 타이밍에 절대 잘리지 않고 팀을 지켰습니다.',
        enemyLoseHint: '오브젝트 직전은 버텼으나 전체 데스가 상대 정글보다 많았습니다.',
        warnHint: '오브젝트 1분 전 카정이나 시야 없는 강가 단독 진입을 피하세요.',
        failHint: '오브젝트 직전 정글 데스가 발생해 팀 전체 오브젝트 설계가 무너졌습니다.',
      }),
    ];

    if (archetype.id === 'jug_tank') {
      archetypeDuties = [
        buildCcEngageDuty('jug_arch_tank_cc', 5, 26),
        buildTankSoakDuty('jug_arch_tank_soak', 24, 18),
      ];
    } else if (archetype.id === 'jug_carry') {
      archetypeDuties = [
        finalizeDuty({
          key: 'jug_arch_carry_farm',
          tier: 'archetype',
          label: '정글 성장 속도',
          shortDesc: '캐리 정글의 코어 타이밍을 앞당기는 분당 CS 및 초반 성장',
          myDisplay:
            typeof jgCs10 === 'number' && jgCs10 > 0
              ? `${cspm.toFixed(1)}/분 (10분 정글 ${jgCs10})`
              : `${cspm.toFixed(1)}/분`,
          standardDisplay: '≥ 6.0 CS/분',
          enemyDisplay: typeof e?.cspm === 'number' ? `${e.cspm.toFixed(1)}/분` : null,
          enemyDiffDisplay:
            typeof e?.cspm === 'number' ? fmtSignedNum(cspm - e.cspm, '/분', 1) : null,
          standardLevel: cspm >= 6.0 ? 'pass' : cspm >= 5.0 ? 'warn' : 'fail',
          vsEnemy: compareHigherBetter(cspm, e?.cspm, 0.4),
          passHint: '캐리 정글답게 빠른 캠프 순환으로 성장 우위를 확보했습니다.',
          enemyLoseHint: '성장은 준수했으나 상대 정글이 더 빠르게 성장했습니다.',
          warnHint: '불확실한 갱킹 대기 시간을 줄이고 캠프 리젠 타이밍에 맞춰 순환하세요.',
          failHint: '캐리 정글을 픽했으나 성장 속도가 느려 중반 파워 스파이크가 밀렸습니다.',
        }),
        buildEffDmgDuty('jug_arch_carry_eff', 52, 42),
      ];
    } else {
      archetypeDuties = [
        finalizeDuty({
          key: 'jug_arch_bruiser_tempo',
          tier: 'archetype',
          label: '초반 템포 주도',
          shortDesc: '15분 정글 골드 격차 및 바위게·초반 소규모 교전 주도',
          myDisplay:
            scuttles > 0
              ? `GD@15 ${fmtSignedK(player.goldDiff15)}G · 바위게 ${scuttles}`
              : `GD@15 ${fmtSignedK(player.goldDiff15)}G`,
          standardDisplay: 'GD@15 ≥ 0G',
          enemyDisplay: '상대 정글 기준 0G',
          enemyDiffDisplay: `${fmtSignedK(player.goldDiff15)}G`,
          standardLevel:
            player.goldDiff15 >= 0 ? 'pass' : player.goldDiff15 >= -500 ? 'warn' : 'fail',
          vsEnemy: compareHigherBetter(player.goldDiff15, 0, 250),
          passHint: '초반 정글 템포를 쥐고 상대 정글보다 먼저 움직였습니다.',
          enemyLoseHint: '초반 템포가 상대 정글에게 밀렸습니다.',
          warnHint: '첫 바위게·유충 타이밍에 미드/탑 주도권 있는 쪽으로 동선을 설계하세요.',
          failHint: '초반 15분 정글 격차가 벌어져 중반 교전 주도권을 내주었습니다.',
        }),
        buildTfSurvivalDuty('jug_arch_bruiser_surv', 58, 45),
      ];
    }
  } else if (player.role === 'MID') {
    coreDuties = [
      finalizeDuty({
        key: 'mid_core_lane15',
        tier: 'core',
        label: '15분 라인전 기반',
        shortDesc: '미드 라인 주도권의 기반이 되는 15분 CS·골드 격차',
        myDisplay: `CS ${fmtSignedNum(player.csDiff15)} · ${fmtSignedK(player.goldDiff15)}G`,
        standardDisplay: 'CS ≥ -6 · 골드 ≥ -350G',
        enemyDisplay: '맞라이너 기준 0',
        enemyDiffDisplay: `${fmtSignedNum(player.csDiff15)} CS`,
        standardLevel:
          player.csDiff15 >= -6 && player.goldDiff15 >= -350
            ? 'pass'
            : player.csDiff15 >= -15 && player.goldDiff15 >= -900
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.goldDiff15, 0, 250),
        passHint: '미드 라인전을 탄탄하게 가져가 정글·오브젝트 주도권의 발판을 만들었습니다.',
        enemyLoseHint: '기준선은 지켰으나 상대 미드가 더 앞서 나갔습니다.',
        warnHint: '미니언 웨이브를 먼저 정리하고 시야를 잡으면 주도권 유지가 쉬워집니다.',
        failHint: '미드 라인전이 크게 밀려 아군 정글과 오브젝트 합류가 연쇄적으로 늦어졌습니다.',
      }),
      finalizeDuty({
        key: 'mid_core_kp',
        tier: 'core',
        label: '교전 합류율 (KP)',
        shortDesc: '중앙 라인으로서 강가·오브젝트 교전에 합류한 비율',
        myDisplay: `${player.killParticipation}%`,
        standardDisplay: '≥ 52%',
        enemyDisplay: typeof e?.killParticipation === 'number' ? `${e.killParticipation}%` : null,
        enemyDiffDisplay:
          typeof e?.killParticipation === 'number'
            ? fmtSignedNum(player.killParticipation - e.killParticipation, '%p')
            : null,
        standardLevel:
          player.killParticipation >= 52
            ? 'pass'
            : player.killParticipation >= 40
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '미드 합류가 빨라 강가 교전과 한타에서 수적 우위를 만들어 주었습니다.',
        enemyLoseHint: '합류는 했으나 상대 미드가 더 많은 교전에 관여했습니다.',
        warnHint: '정글이 오브젝트나 강가에 들어갈 때 미드 웨이브를 선푸시해 먼저 합류하세요.',
        failHint: '미드 교전 합류율이 낮아 팀이 계속 소수전 열세에 빠졌습니다.',
      }),
      finalizeDuty({
        key: 'mid_core_preobj',
        tier: 'core',
        label: '오브젝트 직전 생존',
        shortDesc: '미드 선푸시·시야 싸움 중 오브젝트 직전 잘림 방지',
        myDisplay: `직전 ${player.preObjectiveDeaths}회 · 손해 ${costlyDeaths}회`,
        standardDisplay: '직전 ≤ 1회 · 손해 ≤ 2회',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e ? fmtSignedNum(player.totalDeaths - e.deaths, '데스') : null,
        standardLevel:
          player.preObjectiveDeaths <= 1 && costlyDeaths <= 2
            ? 'pass'
            : player.preObjectiveDeaths <= 2 && costlyDeaths <= 4
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '핵심 딜러인 미드가 오브젝트 직전에 잘리지 않고 안정적으로 합류했습니다.',
        enemyLoseHint: '오브젝트 직전은 버텼으나 전체 데스가 상대 미드보다 많았습니다.',
        warnHint: '오브젝트 1분 전 사이드 파밍 시 상대 서폿/정글 위치를 꼭 확인하세요.',
        failHint: '오브젝트 직전 데스로 팀의 핵심 화력 없이 한타를 치르게 되었습니다.',
      }),
    ];

    if (archetype.id === 'mid_assassin') {
      const pickMetric = (pickKills ?? 0) + soloKills;
      archetypeDuties = [
        finalizeDuty({
          key: 'mid_arch_ass_pick',
          tier: 'archetype',
          label: '픽오프 · 솔로킬',
          shortDesc: '암살자로서 상대 핵심 타겟을 단독 또는 연계로 잘라낸 횟수',
          myDisplay:
            typeof pickKills === 'number' && pickKills > 0
              ? `픽오프 ${pickKills} · 솔로킬 ${soloKills}`
              : `솔로킬 ${soloKills} · 킬 ${player.kills}`,
          standardDisplay:
            typeof pickKills === 'number' && pickKills > 0 ? '합계 ≥ 4회' : '킬 ≥ 6 또는 솔로킬 ≥ 1',
          enemyDisplay: e ? `상대 ${e.kills}킬` : null,
          enemyDiffDisplay: e ? fmtSignedNum(player.kills - e.kills, '킬') : null,
          standardLevel:
            (typeof pickKills === 'number' && pickKills > 0
              ? pickMetric >= 4
              : player.kills >= 6 || soloKills >= 1)
              ? 'pass'
              : player.kills >= 4
                ? 'warn'
                : 'fail',
          vsEnemy: compareHigherBetter(player.kills, e?.kills, 2),
          passHint: '암살자답게 확실한 픽오프와 킬 창출로 상대 진형을 흔들었습니다.',
          enemyLoseHint: '킬은 만들었으나 상대 미드의 킬 영향력이 더 컸습니다.',
          warnHint: '시야 없는 측면 진입으로 상대 원딜·서폿의 이동 동선을 끊어보세요.',
          failHint: '암살자 픽의 핵심인 변수 창출(픽오프·킬 압박)이 부족했습니다.',
        }),
        buildEffDmgDuty('mid_arch_ass_eff', 52, 42),
      ];
    } else if (archetype.id === 'mid_roam') {
      archetypeDuties = [
        buildCcEngageDuty('mid_arch_roam_cc', 4, 20),
        buildTurretPushDuty('mid_arch_roam_push', 3000, 1500),
      ];
    } else {
      archetypeDuties = [
        buildEffDmgDuty('mid_arch_mage_eff', 52, 42),
        buildTfSurvivalDuty('mid_arch_mage_surv', 60, 48),
      ];
    }
  } else if (player.role === 'ADC') {
    coreDuties = [
      finalizeDuty({
        key: 'adc_core_farm',
        tier: 'core',
        label: '안전 성장 (CS/분)',
        shortDesc: '원딜의 기본 화력 기반이 되는 꾸준한 파밍 속도',
        myDisplay: `${cspm.toFixed(1)} CS/분`,
        standardDisplay: '≥ 7.2 CS/분',
        enemyDisplay: typeof e?.cspm === 'number' ? `${e.cspm.toFixed(1)}/분` : null,
        enemyDiffDisplay:
          typeof e?.cspm === 'number' ? fmtSignedNum(cspm - e.cspm, '/분', 1) : null,
        standardLevel: cspm >= 7.2 ? 'pass' : cspm >= 6.0 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(cspm, e?.cspm, 0.5),
        passHint: '안정적인 CS 수급으로 중후반 코어 타이밍을 제때 맞췄습니다.',
        enemyLoseHint: '파밍은 준수했으나 상대 원딜이 더 빠르게 성장했습니다.',
        warnHint: '중반 이후 미드 웨이브를 놓치지 않고 챙기면 CS/분이 크게 오릅니다.',
        failHint: '원딜 성장 속도가 기준에 미달했습니다. 교전 사이사이 웨이브 수급을 우선하세요.',
      }),
      finalizeDuty({
        key: 'adc_core_surv',
        tier: 'core',
        label: '한타 생존율',
        shortDesc: '후반 핵심 딜러가 한타에서 끝까지 살아남는 포지셔닝',
        myDisplay: `${tfSurv}%`,
        standardDisplay: '≥ 60%',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e ? fmtSignedNum(player.totalDeaths - e.deaths, '데스') : null,
        standardLevel: tfSurv >= 60 ? 'pass' : tfSurv >= 48 ? 'warn' : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '한타에서 끝까지 살아남아 팀의 지속 딜과 마무리를 책임졌습니다.',
        enemyLoseHint: '생존율은 양호했으나 상대 원딜보다 전체 데스가 많았습니다.',
        warnHint: '상대 핵심 이니시 스킬이 빠질 때까지 반 발짝 뒤에서 대기해 보세요.',
        failHint: '원딜이 한타 초반에 먼저 끊겨 팀 딜량이 급감했습니다. 생존 포지셔닝이 최우선입니다.',
      }),
      finalizeDuty({
        key: 'adc_core_risk',
        tier: 'core',
        label: '고립·손해 데스 억제',
        shortDesc: '원딜이 혼자 라인을 밀거나 시야 없이 잘리는 치명적 실수 방지',
        myDisplay: `고립 ${player.isolatedDeaths} · 손해 ${costlyDeaths}회`,
        standardDisplay: '고립 ≤ 1 · 손해 ≤ 2회',
        enemyDisplay: null,
        enemyDiffDisplay: null,
        standardLevel:
          player.isolatedDeaths <= 1 && costlyDeaths <= 2
            ? 'pass'
            : player.isolatedDeaths <= 2 && costlyDeaths <= 4
              ? 'warn'
              : 'fail',
        vsEnemy: 'na',
        passHint: '불필요한 고립사 없이 안전하게 성장과 교전을 이어갔습니다.',
        enemyLoseHint: '고립사는 적었으나 데스 관리가 아쉬웠습니다.',
        warnHint: '중반 이후 사이드 웨이브를 혼자 깊게 밀지 말고 서폿·본대와 동행하세요.',
        failHint: '원딜의 단독 잘림과 손해 데스가 잦아 팀의 후반 보험이 무너졌습니다.',
      }),
    ];

    if (archetype.id === 'adc_utility') {
      archetypeDuties = [
        finalizeDuty({
          key: 'adc_arch_util_kp',
          tier: 'archetype',
          label: '교전 관여 · 이니시 연계',
          shortDesc: '유틸 원딜의 핵심인 높은 교전 관여율과 CC 연계',
          myDisplay:
            typeof immoKills === 'number' && immoKills > 0
              ? `KP ${player.killParticipation}% · CC연계 ${immoKills}`
              : `KP ${player.killParticipation}% (CC ${ccSec}초)`,
          standardDisplay: 'KP ≥ 60%',
          enemyDisplay: typeof e?.killParticipation === 'number' ? `${e.killParticipation}%` : null,
          enemyDiffDisplay:
            typeof e?.killParticipation === 'number'
              ? fmtSignedNum(player.killParticipation - e.killParticipation, '%p')
              : null,
          standardLevel:
            player.killParticipation >= 60
              ? 'pass'
              : player.killParticipation >= 48
                ? 'warn'
                : 'fail',
          vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
          passHint: '유틸 원딜답게 높은 교전 관여와 원거리 CC로 팀 싸움을 열어 주었습니다.',
          enemyLoseHint: '관여율은 좋았으나 상대 원딜의 교전 기여가 더 컸습니다.',
          warnHint: '글로벌 궁극기나 장거리 CC로 미드·정글 소규모 교전부터 적극 지원하세요.',
          failHint: '유틸 원딜을 픽했으나 교전 관여율이 낮아 픽의 장점을 살리지 못했습니다.',
        }),
        buildTurretPushDuty('adc_arch_util_obj', 4000, 2000),
      ];
    } else if (archetype.id === 'adc_lane') {
      archetypeDuties = [
        finalizeDuty({
          key: 'adc_arch_lane_gd15',
          tier: 'archetype',
          label: '15분 바텀 라인 압박',
          shortDesc: '라인전 강캐 원딜로서 15분 맞라인 골드·CS 우위 확보',
          myDisplay: `GD@15 ${fmtSignedK(player.goldDiff15)}G · CS ${fmtSignedNum(player.csDiff15)}`,
          standardDisplay: 'GD@15 ≥ +300G',
          enemyDisplay: '상대 원딜 기준 0G',
          enemyDiffDisplay: `${fmtSignedK(player.goldDiff15)}G`,
          standardLevel:
            player.goldDiff15 >= 300 ? 'pass' : player.goldDiff15 >= -200 ? 'warn' : 'fail',
          vsEnemy: compareHigherBetter(player.goldDiff15, 0, 250),
          passHint: '초반 라인전 강점을 확실히 살려 바텀 주도권과 골드 격차를 벌렸습니다.',
          enemyLoseHint: '초반 격차를 만들지 못해 상대 원딜에게 편한 성장을 내주었습니다.',
          warnHint: '초반 라인 푸시 후 포탑 방패 채굴과 첫 드래곤 주도권으로 연결해 보세요.',
          failHint: '라인전 압박형 원딜로 초반에 밀리면 중후반 캐리력이 급감합니다.',
        }),
        buildTurretPushDuty('adc_arch_lane_turret', 4500, 2200),
      ];
    } else {
      archetypeDuties = [
        finalizeDuty({
          key: 'adc_arch_hyper_share',
          tier: 'archetype',
          label: '팀 내 화력 비중',
          shortDesc: '하이퍼캐리로서 팀 전체 챔피언 딜량에서 차지한 비중',
          myDisplay: `${player.damageShare.toFixed(1)}% (DPM ${dpm})`,
          standardDisplay: '≥ 25%',
          enemyDisplay: typeof e?.damageShare === 'number' ? `${e.damageShare.toFixed(1)}%` : null,
          enemyDiffDisplay:
            typeof e?.damageShare === 'number'
              ? fmtSignedNum(player.damageShare - e.damageShare, '%p', 1)
              : null,
          standardLevel:
            player.damageShare >= 25 ? 'pass' : player.damageShare >= 20 ? 'warn' : 'fail',
          vsEnemy: compareHigherBetter(player.damageShare, e?.damageShare, 3),
          passHint: '팀의 핵심 하이퍼캐리로서 충분한 화력 비중을 책임졌습니다.',
          enemyLoseHint: '기준은 넘겼으나 상대 원딜의 화력 비중이 더 높았습니다.',
          warnHint: '안전한 포지션을 유지하면서도 앞라인부터 끊임없이 평타 딜을 누적하세요.',
          failHint: '하이퍼캐리 원딜 대비 팀 내 딜 비중이 낮았습니다.',
        }),
        finalizeDuty({
          key: 'adc_arch_hyper_dpg',
          tier: 'archetype',
          label: '골드당 딜 효율',
          shortDesc: '팀이 몰아준 골드를 실제 챔피언 딜로 전환한 효율',
          myDisplay: `${player.damagePerGoldRatio.toFixed(2)}x`,
          standardDisplay: '≥ 1.05x',
          enemyDisplay:
            typeof e?.damagePerGoldRatio === 'number'
              ? `${e.damagePerGoldRatio.toFixed(2)}x`
              : null,
          enemyDiffDisplay:
            typeof e?.damagePerGoldRatio === 'number'
              ? fmtSignedNum(player.damagePerGoldRatio - e.damagePerGoldRatio, 'x', 2)
              : null,
          standardLevel:
            player.damagePerGoldRatio >= 1.05
              ? 'pass'
              : player.damagePerGoldRatio >= 0.88
                ? 'warn'
                : 'fail',
          vsEnemy: compareHigherBetter(player.damagePerGoldRatio, e?.damagePerGoldRatio, 0.1),
          passHint: '먹은 골드 이상으로 화력을 뿜어내며 캐리 역할을 완수했습니다.',
          enemyLoseHint: '효율은 괜찮았으나 상대 원딜의 골드 전환 효율이 더 좋았습니다.',
          warnHint: '2~3코어 완성 시점의 오브젝트 한타에서 적극적으로 딜을 쏟아부으세요.',
          failHint: '성장 대비 실제 교전 딜 전환이 아쉬웠습니다.',
        }),
      ];
    }
  } else {
    // SUP
    coreDuties = [
      finalizeDuty({
        key: 'sup_core_vision',
        tier: 'core',
        label: '시야 장악 (VSPM)',
        shortDesc: '모든 서폿의 제1의무 — 분당 시야점수 및 적 와드 제거',
        myDisplay: `${player.vspm.toFixed(2)}/분 (제거 ${player.wardsKilled})`,
        standardDisplay: '≥ 1.80/분',
        enemyDisplay: typeof e?.vspm === 'number' ? `${e.vspm.toFixed(2)}/분` : null,
        enemyDiffDisplay:
          typeof e?.vspm === 'number' ? fmtSignedNum(player.vspm - e.vspm, '/분', 2) : null,
        standardLevel: player.vspm >= 1.8 ? 'pass' : player.vspm >= 1.35 ? 'warn' : 'fail',
        vsEnemy: compareHigherBetter(player.vspm, e?.vspm, 0.2),
        passHint: '서폿의 핵심 의무인 시야 장악과 와드 제거를 탄탄하게 수행했습니다.',
        enemyLoseHint: '시야 점수는 준수했으나 상대 서폿의 시야 장악력이 더 높았습니다.',
        warnHint: '서폿 퀘스트 완료 직후 렌즈로 교체하고 오브젝트 주변 시야를 먼저 지워보세요.',
        failHint: '시야 장악이 서폿 기준에 크게 미달했습니다. 딜/킬보다 시야 확보가 우선입니다.',
      }),
      finalizeDuty({
        key: 'sup_core_kp',
        tier: 'core',
        label: '교전 · 오브젝트 관여',
        shortDesc: '서폿은 딜량이 아닌 교전 합류(KP)와 오브젝트 참여로 기여',
        myDisplay: `${player.killParticipation}%`,
        standardDisplay: '≥ 60%',
        enemyDisplay: typeof e?.killParticipation === 'number' ? `${e.killParticipation}%` : null,
        enemyDiffDisplay:
          typeof e?.killParticipation === 'number'
            ? fmtSignedNum(player.killParticipation - e.killParticipation, '%p')
            : null,
        standardLevel:
          player.killParticipation >= 60
            ? 'pass'
            : player.killParticipation >= 48
              ? 'warn'
              : 'fail',
        vsEnemy: compareHigherBetter(player.killParticipation, e?.killParticipation, 6),
        passHint: '팀 교전과 오브젝트 싸움에 꾸준히 합류해 서폿 존재감을 보여주었습니다.',
        enemyLoseHint: '합류율은 괜찮았으나 상대 서폿의 로밍·교전 관여가 더 높았습니다.',
        warnHint: '바텀 라인을 밀어둔 타이밍에 정글·미드와 함께 움직여 관여율을 높여보세요.',
        failHint: '팀 교전 관여율이 낮아 서폿 없이 4:5 싸움이 반복되었습니다.',
      }),
      finalizeDuty({
        key: 'sup_core_risk',
        tier: 'core',
        label: '손해 · 직전 데스 억제',
        shortDesc: '시야 작업 중 단독 짤림 및 오브젝트 직전 데스 방지',
        myDisplay: `직전 ${player.preObjectiveDeaths} · 손해 ${costlyDeaths}회`,
        standardDisplay: '직전 ≤ 1 · 손해 ≤ 2회',
        enemyDisplay: e ? `총 ${e.deaths}데스` : null,
        enemyDiffDisplay: e ? fmtSignedNum(player.totalDeaths - e.deaths, '데스') : null,
        standardLevel:
          player.preObjectiveDeaths <= 1 && costlyDeaths <= 2
            ? 'pass'
            : player.preObjectiveDeaths <= 2 && costlyDeaths <= 4
              ? 'warn'
              : 'fail',
        vsEnemy: compareLowerBetter(player.totalDeaths, e?.deaths, 1),
        passHint: '시야 작업 중 무리하게 끊기지 않고 안정적으로 팀을 보좌했습니다.',
        enemyLoseHint: '위험 데스는 적었으나 전체 데스가 상대 서폿보다 많았습니다.',
        warnHint: '어두운 정글에 혼자 와드 박으러 가지 말고 정글·미드와 2인 1조로 움직이세요.',
        failHint: '시야 작업 중 단독 짤림과 오브젝트 직전 데스가 팀에 큰 손실을 주었습니다.',
      }),
    ];

    if (archetype.id === 'sup_enchanter') {
      const hasHealData = typeof effHealShield === 'number' && effHealShield > 0;
      const healPerMin = hasHealData ? Math.round(effHealShield / durationMin) : 0;
      archetypeDuties = [
        finalizeDuty({
          key: 'sup_arch_ench_heal',
          tier: 'archetype',
          label: hasHealData ? '유효 힐 · 실드량' : '아군 보호 · 어시스트',
          shortDesc: hasHealData
            ? '실제 아군 피해를 막거나 회복한 유효 힐·실드량 및 구출'
            : '엔찬터 서폿의 교전 아군 보좌(어시스트) 기여',
          myDisplay: hasHealData
            ? `${fmtK(effHealShield)} (${healPerMin}/분${saveAlly > 0 ? ` · 구출 ${saveAlly}` : ''})`
            : `${player.assists} 어시스트`,
          standardDisplay: hasHealData ? '≥ 220/분' : '≥ 12 어시스트',
          enemyDisplay: null,
          enemyDiffDisplay: null,
          standardLevel: hasHealData
            ? healPerMin >= 220
              ? 'pass'
              : healPerMin >= 140
                ? 'warn'
                : 'fail'
            : player.assists >= 12
              ? 'pass'
              : player.assists >= 8
                ? 'warn'
                : 'fail',
          vsEnemy: hasHealData ? 'na' : compareHigherBetter(player.assists, e?.assists, 3),
          passHint: '유틸 서폿답게 아군 캐리를 훌륭하게 보호하며 한타 지속력을 높였습니다.',
          enemyLoseHint: '보좌는 했으나 상대 서폿의 교전 지원이 더 컸습니다.',
          warnHint: '아군 캐리가 물리는 타이밍에 맞춰 핵심 보호 스킬을 아껴 써보세요.',
          failHint: '유틸 서폿의 핵심인 아군 보호·힐·실드 기여도가 부족했습니다.',
        }),
        buildTfSurvivalDuty('sup_arch_ench_surv', 62, 48),
      ];
    } else if (archetype.id === 'sup_catcher') {
      const picks = pickKills ?? 0;
      const hasPicks = typeof pickKills === 'number' && pickKills > 0;
      archetypeDuties = [
        finalizeDuty({
          key: 'sup_arch_catch_pick',
          tier: 'archetype',
          label: hasPicks ? '아군 연계 픽오프' : '교전 킬·어시 창출',
          shortDesc: '시야 밖 변수와 그랩·속박으로 상대를 먼저 잘라낸 기여',
          myDisplay: hasPicks ? `${picks}회` : `${player.kills + player.assists} 관여`,
          standardDisplay: hasPicks ? '≥ 5회' : '≥ 14 관여',
          enemyDisplay: e ? `상대 ${e.kills + e.assists} 관여` : null,
          enemyDiffDisplay: e
            ? fmtSignedNum(player.kills + player.assists - (e.kills + e.assists))
            : null,
          standardLevel: hasPicks
            ? picks >= 5
              ? 'pass'
              : picks >= 3
                ? 'warn'
                : 'fail'
            : player.kills + player.assists >= 14
              ? 'pass'
              : player.kills + player.assists >= 9
                ? 'warn'
                : 'fail',
          vsEnemy: compareHigherBetter(
            player.kills + player.assists,
            e ? e.kills + e.assists : undefined,
            3
          ),
          passHint: '캐처 서폿답게 날카로운 변수 창출과 픽오프로 교전을 열었습니다.',
          enemyLoseHint: '변수는 만들었으나 상대 서폿의 교전 관여가 더 높았습니다.',
          warnHint: '오브젝트 40초 전 어두운 길목에서 정글과 함께 잘라먹기 각을 노려보세요.',
          failHint: '캐처 서폿의 핵심인 픽오프·변수 창출 기여가 부족했습니다.',
        }),
        buildCcEngageDuty('sup_arch_catch_cc', 5, 26),
      ];
    } else if (archetype.id === 'sup_mage') {
      archetypeDuties = [
        buildEffDmgDuty('sup_arch_mage_eff', 50, 40),
        finalizeDuty({
          key: 'sup_arch_mage_pressure',
          tier: 'archetype',
          label: '서폿 보정 화력 비중',
          shortDesc: '딜포터 픽의 이유인 바텀 견제와 팀 화력 보조 (기본 의무 충족이 전제)',
          myDisplay: `${player.damageShare.toFixed(1)}% (DPM ${dpm})`,
          standardDisplay: '≥ 14%',
          enemyDisplay: typeof e?.damageShare === 'number' ? `${e.damageShare.toFixed(1)}%` : null,
          enemyDiffDisplay:
            typeof e?.damageShare === 'number'
              ? fmtSignedNum(player.damageShare - e.damageShare, '%p', 1)
              : null,
          standardLevel:
            player.damageShare >= 14 ? 'pass' : player.damageShare >= 10 ? 'warn' : 'fail',
          vsEnemy: compareHigherBetter(player.damageShare, e?.damageShare, 3),
          passHint: '딜포터로서 충분한 화력을 보탰습니다. 기본 시야·합류와 함께 유지하세요.',
          enemyLoseHint: '딜 비중은 채웠으나 상대 서폿보다 화력이 밀렸습니다.',
          warnHint: '초반 라인전 견제와 오브젝트 전 포킹으로 상대 체력을 먼저 깎아두세요.',
          failHint: '딜포터를 픽했으나 화력 기여가 낮았습니다. 딜과 시야 균형을 점검하세요.',
        }),
      ];
    } else {
      archetypeDuties = [
        buildCcEngageDuty('sup_arch_tank_cc', 5, 26),
        buildTankSoakDuty('sup_arch_tank_soak', 20, 14),
      ];
    }
  }

  const duties = [...coreDuties, ...archetypeDuties];
  const coreScore = coreDuties.reduce((sum, d) => sum + d.score, 0);
  const archetypeScore = archetypeDuties.reduce((sum, d) => sum + d.score, 0);
  const rawTotal = Math.max(0, Math.min(100, coreScore + archetypeScore));

  // Guardrail Cap: If 2+ core duties fail, cap score at 65 (max grade 'B')
  const coreFailCount = coreDuties.filter((d) => d.status === 'fail').length;
  const gradeCapped = coreFailCount >= 2 && rawTotal > 65;
  const totalScore = gradeCapped ? 65 : rawTotal;
  const gradeCapReason = gradeCapped
    ? `${ROLE_LABELS[player.role]} 공통 기본 의무 ${coreFailCount}개 미달로 최고 등급 B 제한 (세부 역할 점수만으로는 상위 등급 불가)`
    : null;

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
    archetype,
    memberKey: player.memberKey,
    displayName: player.displayName,
    championName: player.championName,
    enemyChampionName: e?.championName || null,
    hasEnemyComparison: hasEnemyExt,
    totalScore,
    coreScore,
    archetypeScore,
    grade: scoreToGrade(totalScore),
    gradeCapped,
    gradeCapReason,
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
