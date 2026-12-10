import type { AnalyzedMatch } from '../types/analytics.ts';

export type WinPillarId = 'early' | 'objective' | 'risk' | 'combat';

export type PillarStatus = 'pass' | 'warn' | 'fail';

export interface SingleMatchPillarEval {
  id: WinPillarId;
  order: number;
  title: string;
  phaseLabel: string;
  status: PillarStatus;
  statusLabel: string;
  primaryMetricLabel: string;
  primaryValueDisplay: string;
  targetDisplay: string;
  secondaryDetail: string;
  whyShort: string;
}

export interface SingleMatchFourPillarSummary {
  pillars: SingleMatchPillarEval[];
  passCount: number;
  verdict: string;
  subVerdict: string;
}

export interface TeamPillarEvidenceStat {
  id: WinPillarId;
  order: number;
  title: string;
  phaseLabel: string;
  phaseType: 'timeline' | 'spanning';
  shortRule: string;
  question: string;
  whyItMatters: string;
  actionRule: string;
  metricName: string;
  targetDisplay: string;
  winAvgDisplay: string;
  lossAvgDisplay: string;
  metWinRate: number | null;
  metSample: string;
  missWinRate: number | null;
  missSample: string;
  winRateGap: number | null;
}

export interface ExcludedNoiseMetric {
  id: string;
  name: string;
  mythBelief: string;
  reason: string;
  replacedByPillarId: WinPillarId;
  replacedByLabel: string;
}

function avg(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

function getMatchPillarRaw(m: AnalyzedMatch) {
  const players = m.players || [];
  const objs = m.objectiveWindows || [];
  const deaths = m.deathEvents || [];

  const gd15 =
    typeof m.goldDiff15 === 'number'
      ? m.goldDiff15
      : m.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? 0;

  const earlyDeaths14m = deaths.filter((d) => d.timestampSec <= 840).length;

  const objTotal = objs.length;
  const objSecured = objs.filter((o) => o.securedByUs).length;
  const objWinRate = objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : null;
  const objNumAdv =
    objTotal > 0
      ? Number(
          avg(objs.map((o) => (o.allyNearCount || 0) - (o.enemyNearCount || 0))).toFixed(2)
        )
      : null;

  const preObjDeaths = players.reduce((s, p) => s + (p.preObjectiveDeaths || 0), 0);
  const costlyDeaths = players.reduce((s, p) => s + (p.costlyDeaths || 0), 0);
  const isolatedDeaths = players.reduce((s, p) => s + (p.isolatedDeaths || 0), 0);

  const survVals = players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  const tfSurvival = survVals.length > 0 ? Math.round(avg(survVals)) : 50;

  const effVals = players
    .filter((p) => p.role !== 'SUP')
    .map((p) => p.effectiveDamageRatio)
    .filter((v): v is number => typeof v === 'number');
  const effDmgRatio = effVals.length > 0 ? Math.round(avg(effVals)) : 45;

  const turretDmg = players.reduce((s, p) => s + (p.damageDealtToTurrets || 0), 0);

  return {
    gd15,
    earlyDeaths14m,
    objTotal,
    objSecured,
    objWinRate,
    objNumAdv,
    preObjDeaths,
    costlyDeaths,
    isolatedDeaths,
    tfSurvival,
    effDmgRatio,
    turretDmg,
  };
}

export function evaluateMatchFourPillars(
  match: AnalyzedMatch
): SingleMatchFourPillarSummary {
  const r = getMatchPillarRaw(match);

  // Pillar 1: Early Foundation (0~14m)
  const p1Status: PillarStatus =
    r.gd15 >= 0 && r.earlyDeaths14m <= 10
      ? 'pass'
      : r.gd15 >= -1000 && r.earlyDeaths14m <= 12
        ? 'warn'
        : 'fail';
  const p1: SingleMatchPillarEval = {
    id: 'early',
    order: 1,
    title: '초반 기반',
    phaseLabel: '0~14분',
    status: p1Status,
    statusLabel: p1Status === 'pass' ? '충족' : p1Status === 'warn' ? '보통' : '미달',
    primaryMetricLabel: '15분 팀 골드차',
    primaryValueDisplay: `${r.gd15 >= 0 ? '+' : ''}${Math.round(r.gd15).toLocaleString()}G`,
    targetDisplay: '≥ 0G · 14분 전 데스 ≤ 10',
    secondaryDetail: `14분 전 팀 데스 ${r.earlyDeaths14m}회`,
    whyShort: '초반에 0G 이상만 버텨도 팀 승률이 크게 상승합니다.',
  };

  // Pillar 2: Objective Control (14~25m)
  const p2Status: PillarStatus =
    (r.objWinRate !== null && r.objWinRate >= 50) &&
    (r.objNumAdv === null || r.objNumAdv >= 0)
      ? 'pass'
      : (r.objWinRate !== null && r.objWinRate >= 40) ||
          (r.objNumAdv !== null && r.objNumAdv >= 0)
        ? 'warn'
        : 'fail';
  const p2: SingleMatchPillarEval = {
    id: 'objective',
    order: 2,
    title: '오브젝트 설계',
    phaseLabel: '중반 운영',
    status: p2Status,
    statusLabel: p2Status === 'pass' ? '충족' : p2Status === 'warn' ? '보통' : '미달',
    primaryMetricLabel: '오브젝트 확보율',
    primaryValueDisplay:
      r.objWinRate !== null ? `${r.objWinRate}% (${r.objSecured}/${r.objTotal})` : '집계 없음',
    targetDisplay: '≥ 50% · 합류 인원 우세',
    secondaryDetail:
      r.objNumAdv !== null
        ? `평균 합류 인원차 ${r.objNumAdv >= 0 ? '+' : ''}${r.objNumAdv.toFixed(1)}명`
        : '오브젝트 교전 데이터 없음',
    whyShort: '와드 개수보다 싸움 전 먼저 인원을 모으는 것이 승패를 가릅니다.',
  };

  // Pillar 3: Risk Management
  const p3Status: PillarStatus =
    r.preObjDeaths <= 4 && r.costlyDeaths <= 12
      ? 'pass'
      : r.preObjDeaths <= 6 && r.costlyDeaths <= 15
        ? 'warn'
        : 'fail';
  const p3: SingleMatchPillarEval = {
    id: 'risk',
    order: 3,
    title: '리스크 관리',
    phaseLabel: '전 구간',
    status: p3Status,
    statusLabel: p3Status === 'pass' ? '충족' : p3Status === 'warn' ? '보통' : '미달',
    primaryMetricLabel: '오브젝트 직전 데스',
    primaryValueDisplay: `${r.preObjDeaths}회`,
    targetDisplay: '≤ 4회 · 손해 데스 ≤ 12회',
    secondaryDetail: `손해 데스 ${r.costlyDeaths}회 · 고립사 ${r.isolatedDeaths}회`,
    whyShort: '오브젝트 직전 잘림을 4회 이하로 억제하면 승률이 급상승합니다.',
  };

  // Pillar 4: Combat & Closing
  const p4Status: PillarStatus =
    r.tfSurvival >= 60 && r.effDmgRatio >= 48
      ? 'pass'
      : r.tfSurvival >= 50 || r.effDmgRatio >= 48
        ? 'warn'
        : 'fail';
  const p4: SingleMatchPillarEval = {
    id: 'combat',
    order: 4,
    title: '전투 · 마무리',
    phaseLabel: '12분+ 한타',
    status: p4Status,
    statusLabel: p4Status === 'pass' ? '충족' : p4Status === 'warn' ? '보통' : '미달',
    primaryMetricLabel: '팀 한타 생존율',
    primaryValueDisplay: `${r.tfSurvival}%`,
    targetDisplay: '≥ 60% · 유효 딜 ≥ 50%',
    secondaryDetail: `유효 딜 ${r.effDmgRatio}% · 포탑 딜 ${(r.turretDmg / 1000).toFixed(1)}k`,
    whyShort: '한타에서 살아서 나와야 포탑·바론으로 게임을 마무리할 수 있습니다.',
  };

  const pillars = [p1, p2, p3, p4];
  const passCount = pillars.filter((p) => p.status === 'pass').length;
  const failedPillars = pillars.filter((p) => p.status === 'fail');
  const passedPillars = pillars.filter((p) => p.status === 'pass');

  let verdict = '';
  let subVerdict = '';

  if (match.win) {
    if (passCount >= 3) {
      verdict = `승리 기준 4대 기둥 중 ${passCount}개 충족 — 탄탄한 운영으로 완성한 승리`;
    } else if (r.gd15 < -1000) {
      verdict = `초반 ${Math.round(r.gd15).toLocaleString()}G 열세를 중후반 교전·오브젝트로 뒤집은 역전승`;
    } else {
      verdict = `승리했지만 ${failedPillars.map((p) => p.title).join('·') || '세부 운영'} 보완 여지가 남은 경기`;
    }
    subVerdict =
      passedPillars.length > 0
        ? `핵심 승요인: ${passedPillars.map((p) => `${p.title}(${p.primaryValueDisplay})`).join(' · ')}`
        : '접전 끝에 승리를 챙겼습니다.';
  } else {
    if (r.gd15 >= 1500) {
      verdict = `15분 +${Math.round(r.gd15).toLocaleString()}G 리드를 지키지 못한 역전패`;
    } else if (failedPillars.length >= 3) {
      verdict = `초반부터 한타까지 ${failedPillars.map((p) => p.title).join('·')} 구간이 연쇄적으로 밀린 패배`;
    } else if (failedPillars.length > 0) {
      verdict = `${failedPillars.map((p) => p.title).join(' · ')} 기준 미달이 승패를 가른 경기`;
    } else {
      verdict = `전반적 지표는 비등했으나 후반 결정적 교전/마무리에서 밀린 석패`;
    }
    subVerdict =
      failedPillars.length > 0
        ? `우선 점검: ${failedPillars.map((p) => `${p.title}(${p.primaryValueDisplay})`).join(' · ')}`
        : '세부 타임라인과 데스 히트맵에서 결정적 변곡점을 확인해 보세요.';
  }

  return {
    pillars,
    passCount,
    verdict,
    subVerdict,
  };
}

export function computeTeamPillarEvidence(
  matches: AnalyzedMatch[]
): TeamPillarEvidenceStat[] {
  const wins = matches.filter((m) => m.win).map(getMatchPillarRaw);
  const losses = matches.filter((m) => !m.win).map(getMatchPillarRaw);
  const all = matches.map((m) => ({ win: m.win, r: getMatchPillarRaw(m) }));

  const calcSplit = (pred: (r: ReturnType<typeof getMatchPillarRaw>) => boolean | null) => {
    const met = all.filter((x) => pred(x.r) === true);
    const miss = all.filter((x) => pred(x.r) === false);
    const metWr = met.length > 0 ? Math.round((met.filter((x) => x.win).length / met.length) * 100) : null;
    const missWr = miss.length > 0 ? Math.round((miss.filter((x) => x.win).length / miss.length) * 100) : null;
    return {
      metWinRate: metWr,
      metSample: `${met.filter((x) => x.win).length}/${met.length}`,
      missWinRate: missWr,
      missSample: `${miss.filter((x) => x.win).length}/${miss.length}`,
      winRateGap: metWr !== null && missWr !== null ? metWr - missWr : null,
    };
  };

  const s1 = calcSplit((r) => r.gd15 >= 0);
  const s2 = calcSplit((r) => (r.objNumAdv === null ? null : r.objNumAdv >= 0));
  const s3 = calcSplit((r) => r.preObjDeaths <= 4);
  const s4 = calcSplit((r) => r.tfSurvival >= 60);

  return [
    {
      id: 'early',
      order: 1,
      title: '초반 기반',
      phaseLabel: '0~14분 라인전',
      phaseType: 'timeline',
      shortRule: '15분 골드차 ≥ 0G · 14분 전 데스 ≤ 10',
      question: '초반에 굴릴 힘(골드·주도권)을 잃지 않고 버텼는가?',
      whyItMatters:
        '우리 팀 전적에서 15분 골드가 0G 이상이면 승률이 급상승하지만, 초반에 터지면 역전 빈도가 극도로 낮습니다. 무리한 킬각보다 안 터지는 라인전이 1순위입니다.',
      actionRule: '14분 전 팀 데스 10회 이하 유지 · 불리한 라인은 CS/경험치 손실 최소화',
      metricName: '15분 팀 골드차 (GD@15)',
      targetDisplay: '≥ 0G',
      winAvgDisplay: `${avg(wins.map((x) => x.gd15)) >= 0 ? '+' : ''}${Math.round(avg(wins.map((x) => x.gd15))).toLocaleString()}G`,
      lossAvgDisplay: `${avg(losses.map((x) => x.gd15)) >= 0 ? '+' : ''}${Math.round(avg(losses.map((x) => x.gd15))).toLocaleString()}G`,
      ...s1,
    },
    {
      id: 'objective',
      order: 2,
      title: '오브젝트 설계',
      phaseLabel: '14~25분 중반 운영',
      phaseType: 'timeline',
      shortRule: '합류 인원 우세 (아군 ≥ 상대)',
      question: '용·유충·전령·바론 싸움을 수적 우세 조건에서 시작했는가?',
      whyItMatters:
        '단순 와드 개수보다 "오브젝트 생성 전 누가 먼저 모여 인원 우세를 만들었는가"가 우리 팀 승패를 압도적으로 가릅니다.',
      actionRule: '오브젝트 40~60초 전 라인 정리 후 먼저 합류 · 인원 열세 시 과감히 교환 선택',
      metricName: '오브젝트 합류 인원 우세',
      targetDisplay: '아군 ≥ 상대',
      winAvgDisplay: `+${avg(wins.map((x) => x.objNumAdv ?? 0)).toFixed(2)}명`,
      lossAvgDisplay: `${avg(losses.map((x) => x.objNumAdv ?? 0)).toFixed(2)}명`,
      ...s2,
    },
    {
      id: 'risk',
      order: 3,
      title: '리스크 관리',
      phaseLabel: '전 구간 실수 억제',
      phaseType: 'spanning',
      shortRule: '오브젝트 직전 데스 ≤ 4회',
      question: '안 죽어도 될 타이밍(오브젝트 직전·고립)에 흐름을 넘겨주지 않았는가?',
      whyItMatters:
        '교환 이득이 없는 손해 데스와 오브젝트 직전 잘림이 겹치면, 유리하던 게임도 한 번에 무너집니다.',
      actionRule: '오브젝트 1분 전 단독 시야 체크 금지 · 팀 오브젝트 직전 데스 4회 이하 억제',
      metricName: '오브젝트 직전 데스',
      targetDisplay: '≤ 4회',
      winAvgDisplay: `${avg(wins.map((x) => x.preObjDeaths)).toFixed(1)}회`,
      lossAvgDisplay: `${avg(losses.map((x) => x.preObjDeaths)).toFixed(1)}회`,
      ...s3,
    },
    {
      id: 'combat',
      order: 4,
      title: '전투 · 마무리',
      phaseLabel: '12분+ 한타 & 철거',
      phaseType: 'timeline',
      shortRule: '팀 한타 생존율 ≥ 60%',
      question: '한타에서 살아서 딜을 넣고 포탑·오브젝트 철거로 연결했는가?',
      whyItMatters:
        '한타 생존율이 60% 이상인 경기에서 승률이 압도적입니다. 킬 교환 후 살아남아야 포탑과 바론으로 게임을 닫을 수 있습니다.',
      actionRule: '팀 한타 생존율 60% 이상 · 한타 승리 직후 귀환 대신 포탑/오브젝트 전환',
      metricName: '팀 한타 생존율',
      targetDisplay: '≥ 60%',
      winAvgDisplay: `${Math.round(avg(wins.map((x) => x.tfSurvival)))}%`,
      lossAvgDisplay: `${Math.round(avg(losses.map((x) => x.tfSurvival)))}%`,
      ...s4,
    },
  ];
}

export const EXCLUDED_NOISE_METRICS: ExcludedNoiseMetric[] = [
  {
    id: 'obj_wards_60s',
    name: '오브젝트 60초 전 와드 단순 개수',
    mythBelief: '"오브젝트 직전에 와드를 많이 박으면 시야 싸움에서 이긴다"',
    reason:
      '3~5분 전에 미리 박아둔 제어와드를 놓치고, 실제 우리 팀 전적에서도 와드 개수보다 "오브젝트 직전 안 잘리고 먼저 인원이 모이는 것"이 승패를 압도적으로 갈랐습니다.',
    replacedByPillarId: 'objective',
    replacedByLabel: '② 오브젝트 합류 인원 우세로 대체',
  },
  {
    id: 'gold_hoard',
    name: '골드 미사용 시간 (Gold Hoard)',
    mythBelief: '"돈을 안 쓰고 들고 있으면 스노우볼 손해이므로 무조건 감점해야 한다"',
    reason:
      '이기는 판에서 킬을 많이 먹고 오래 살아남아 귀환이 늦어지면 오히려 수치가 높게 나오는 역전 현상이 있어 패널티 지표로 부적합합니다.',
    replacedByPillarId: 'combat',
    replacedByLabel: '④ 한타 생존율 · 유효 딜로 대체',
  },
  {
    id: 'control_wards_fb',
    name: '단순 제어와드 구매 수 · 퍼스트블러드',
    mythBelief: '"제어와드를 많이 사고 퍼블을 따면 유리한 게임이다"',
    reason:
      '실제 팀 전적에서 패배한 판의 제어와드 구매 수와 퍼블 관여율이 오히려 더 높아, 단독 승패 판단 기준으로 쓰면 오해를 유발합니다.',
    replacedByPillarId: 'early',
    replacedByLabel: '① 15분 골드차 · 손해 데스 억제로 대체',
  },
];
