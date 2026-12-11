import type { AnalyzedMatch, PlayerRoleScorecard } from '../types/analytics.ts';
import { evaluateTwoLayerRoleScorecard } from './twoLayerBenchmarks.ts';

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
    name: '단순 개인 제어와드 구매 수 · 퍼스트블러드 단독 판정',
    mythBelief: '"제어와드를 많이 사고 퍼블을 따면 유리한 게임이다"',
    reason:
      '실제 팀 전적에서 패배한 판의 개인 제어와드 구매 수와 퍼블 관여율이 오히려 더 높아 단독 판정 기준으로 부적합합니다. (팀 4인 이상 시야 분담·와드 제거 합산 지표만 보조 반영)',
    replacedByPillarId: 'early',
    replacedByLabel: '① 15분 골드차 · 팀 VSPM(4인+ 분담)으로 대체',
  },
];

// ============================================================================
// 2x2 DIAGNOSTIC QUADRANT (Team 4 Pillars x Individual 2-Layer Evaluation)
// ============================================================================

export type DiagnosticQuadrantId = 'perfect' | 'ace_loss' | 'bus_ride' | 'collapse';

export interface DiagnosticQuadrantMeta {
  id: DiagnosticQuadrantId;
  title: string;
  shortLabel: string;
  badge: string;
  toneClass: string;
  pillClass: string;
  activeClass: string;
  summary: string;
  howToRead: string;
  nextAction: string;
}

export const DIAGNOSTIC_QUADRANTS_META: DiagnosticQuadrantMeta[] = [
  {
    id: 'ace_loss',
    title: '고군분투 · 억울한 패배',
    shortLabel: '고군분투',
    badge: '팀 기둥 미달 × 개인 충족',
    toneClass: 'text-[#0369A1]',
    pillClass: 'bg-[#F0F9FF] text-[#0369A1] border-[#7DD3FC]',
    activeClass: 'border-[#38BDF8] bg-[#F0F9FF] ring-1 ring-[#38BDF8]/30',
    summary:
      '내 3계층 개인 역할은 다했으나 팀의 운영 축(초반·오브젝트·리스크)이 무너진 경기',
    howToRead:
      '개인 등급은 B~S권(70점+)이지만 팀이 패배했다면, 개인 탓이 아니라 팀 운영 KPI 중 어느 단계가 끊겼는지(예: 오브젝트 직전 잘림, 15분 골드 열세)를 팀 단위로 복기해야 합니다.',
    nextAction:
      '경기 리플레이 상단의 팀 운영 KPI와 4대 기둥 카드에서 미달 지표를 먼저 열어 팀 합류 타이밍을 맞추세요.',
  },
  {
    id: 'perfect',
    title: '완벽한 승리 · 이상적 싱크',
    shortLabel: '이상적 싱크',
    badge: '팀 기둥 충족 × 개인 충족',
    toneClass: 'text-[#3F6212]',
    pillClass: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    activeClass: 'border-[#84CC16] bg-[#ECFCCB]/60 ring-1 ring-[#84CC16]/35',
    summary:
      '팀 운영 기준과 개인 토탈 KPI(3계층 40+30+30)가 모두 맞물린 모범 경기',
    howToRead:
      '팀이 수적 우세로 오브젝트를 설계하고 한타에서 생존했으며, 각자 픽한 챔피언의 아키타입 특화 지표까지 제 몫을 다한 상태입니다.',
    nextAction:
      '이 경기의 초반 라인전 템포와 오브젝트 45초 전 선합류 루틴을 팀의 표준 승리 패턴으로 고정하세요.',
  },
  {
    id: 'collapse',
    title: '연쇄 붕괴 · 최우선 교정',
    shortLabel: '연쇄 붕괴',
    badge: '팀 기둥 미달 × 개인 미달',
    toneClass: 'text-[#BE123C]',
    pillClass: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    activeClass: 'border-[#FB7185] bg-[#FFF1F2] ring-1 ring-[#FB7185]/30',
    summary:
      '팀 운영과 개인 기본기(공통·역할)가 동시에 무너져 스노우볼이 크게 굴러간 경기',
    howToRead:
      '딜량이나 KDA를 보기 전에, 공통 최소(40점) + 역할 핵심(30점) 중 몇 개가 Guardrail에 걸렸는지부터 확인해야 합니다.',
    nextAction:
      '아키타입 특화 지표(30점)보다 "안 잘리기·시야·CS" 같은 기본 마지노선 1~2개 회복을 다음 판 목표로 잡으세요.',
  },
  {
    id: 'bus_ride',
    title: '팀 운영 편승 · 보완 필요',
    shortLabel: '팀 운영 편승',
    badge: '팀 기둥 충족 × 개인 미달',
    toneClass: 'text-[#A16207]',
    pillClass: 'bg-[#FEFCE8] text-[#A16207] border-[#FDE047]',
    activeClass: 'border-[#FACC15] bg-[#FEFCE8] ring-1 ring-[#FACC15]/35',
    summary:
      '팀 운영 덕분에 이겼지만, 본인은 기본기 미달 또는 Guardrail(B 상한)에 걸린 경기',
    howToRead:
      '승리에 가려져 놓치기 쉬운 구간입니다. 팀이 이겼더라도 공통·역할 기본 지표 2개 이상 미달로 B 상한이 발동했다면 다음 강한 상대를 만났을 때 구멍이 될 수 있습니다.',
    nextAction:
      '스코어카드에서 미달 항목을 체크하고, 이긴 판에서도 기본 책임만은 놓치지 않도록 점검하세요.',
  },
];

const QUADRANT_MAP = new Map<DiagnosticQuadrantId, DiagnosticQuadrantMeta>(
  DIAGNOSTIC_QUADRANTS_META.map((q) => [q.id, q])
);

export interface DiagnosticQuadrantEvaluation extends DiagnosticQuadrantMeta {
  teamMet: boolean;
  individualMet: boolean;
  teamPassCount: number;
  playerScore: number;
  playerGrade: string;
  gradeCapped: boolean;
}

export function evaluateDiagnosticQuadrant(
  fourPillars: SingleMatchFourPillarSummary,
  scorecard: PlayerRoleScorecard
): DiagnosticQuadrantEvaluation {
  const teamMet = fourPillars.passCount >= 3;
  const gradeCapped = Boolean(scorecard.gradeCapped);
  // Individual fulfillment requires A grade (74+) and no Guardrail B cap
  const individualMet = !gradeCapped && scorecard.totalScore >= 74;

  const id: DiagnosticQuadrantId =
    teamMet && individualMet
      ? 'perfect'
      : !teamMet && individualMet
        ? 'ace_loss'
        : teamMet && !individualMet
          ? 'bus_ride'
          : 'collapse';

  const meta = QUADRANT_MAP.get(id)!;
  return {
    ...meta,
    teamMet,
    individualMet,
    teamPassCount: fourPillars.passCount,
    playerScore: scorecard.totalScore,
    playerGrade: scorecard.grade,
    gradeCapped,
  };
}

export interface TeamFourPillarAggregate {
  matchCount: number;
  avgPassCount: number;
  threePlusCount: number;
  threePlusRate: number;
  threePlusWinRate: number | null;
  underThreeWinRate: number | null;
  avgGd15: number;
  avgEarlyDeaths14m: number;
  avgObjNumAdv: number | null;
  objSecureRate: number;
  avgPreObjDeaths: number;
  avgCostlyDeaths: number;
  avgIsolatedDeaths: number;
  avgTfSurvival: number;
  avgEffDmgRatio: number;
  pillarPassRates: Record<WinPillarId, number>;
}

export function computeTeamFourPillarSummary(
  matches: AnalyzedMatch[]
): TeamFourPillarAggregate {
  const n = matches.length;
  if (n === 0) {
    return {
      matchCount: 0,
      avgPassCount: 0,
      threePlusCount: 0,
      threePlusRate: 0,
      threePlusWinRate: null,
      underThreeWinRate: null,
      avgGd15: 0,
      avgEarlyDeaths14m: 0,
      avgObjNumAdv: null,
      objSecureRate: 0,
      avgPreObjDeaths: 0,
      avgCostlyDeaths: 0,
      avgIsolatedDeaths: 0,
      avgTfSurvival: 0,
      avgEffDmgRatio: 0,
      pillarPassRates: { early: 0, objective: 0, risk: 0, combat: 0 },
    };
  }

  const raws = matches.map((m) => ({
    win: m.win,
    raw: getMatchPillarRaw(m),
    evalRes: evaluateMatchFourPillars(m),
  }));

  const threePlus = raws.filter((x) => x.evalRes.passCount >= 3);
  const underThree = raws.filter((x) => x.evalRes.passCount < 3);

  const numAdvVals = raws
    .map((x) => x.raw.objNumAdv)
    .filter((v): v is number => typeof v === 'number');
  const totalObj = raws.reduce((s, x) => s + x.raw.objTotal, 0);
  const totalSecured = raws.reduce((s, x) => s + x.raw.objSecured, 0);

  const passCountsByPillar: Record<WinPillarId, number> = {
    early: 0,
    objective: 0,
    risk: 0,
    combat: 0,
  };
  for (const item of raws) {
    for (const p of item.evalRes.pillars) {
      if (p.status === 'pass') {
        passCountsByPillar[p.id] += 1;
      }
    }
  }

  return {
    matchCount: n,
    avgPassCount: Number((raws.reduce((s, x) => s + x.evalRes.passCount, 0) / n).toFixed(1)),
    threePlusCount: threePlus.length,
    threePlusRate: Math.round((threePlus.length / n) * 100),
    threePlusWinRate:
      threePlus.length > 0
        ? Math.round((threePlus.filter((x) => x.win).length / threePlus.length) * 100)
        : null,
    underThreeWinRate:
      underThree.length > 0
        ? Math.round((underThree.filter((x) => x.win).length / underThree.length) * 100)
        : null,
    avgGd15: Math.round(avg(raws.map((x) => x.raw.gd15))),
    avgEarlyDeaths14m: Number(avg(raws.map((x) => x.raw.earlyDeaths14m)).toFixed(1)),
    avgObjNumAdv: numAdvVals.length > 0 ? Number(avg(numAdvVals).toFixed(2)) : null,
    objSecureRate: totalObj > 0 ? Math.round((totalSecured / totalObj) * 100) : 0,
    avgPreObjDeaths: Number(avg(raws.map((x) => x.raw.preObjDeaths)).toFixed(1)),
    avgCostlyDeaths: Number(avg(raws.map((x) => x.raw.costlyDeaths)).toFixed(1)),
    avgIsolatedDeaths: Number(avg(raws.map((x) => x.raw.isolatedDeaths)).toFixed(1)),
    avgTfSurvival: Math.round(avg(raws.map((x) => x.raw.tfSurvival))),
    avgEffDmgRatio: Math.round(avg(raws.map((x) => x.raw.effDmgRatio))),
    pillarPassRates: {
      early: Math.round((passCountsByPillar.early / n) * 100),
      objective: Math.round((passCountsByPillar.objective / n) * 100),
      risk: Math.round((passCountsByPillar.risk / n) * 100),
      combat: Math.round((passCountsByPillar.combat / n) * 100),
    },
  };
}

export interface MemberQuadrantDistribution {
  totalGames: number;
  guardrailCapCount: number;
  counts: Record<DiagnosticQuadrantId, number>;
  rates: Record<DiagnosticQuadrantId, number>;
  dominantQuadrant: DiagnosticQuadrantMeta;
}

export function computeMemberQuadrantDistribution(
  matches: AnalyzedMatch[],
  memberKey: string
): MemberQuadrantDistribution {
  const counts: Record<DiagnosticQuadrantId, number> = {
    perfect: 0,
    ace_loss: 0,
    bus_ride: 0,
    collapse: 0,
  };
  let totalGames = 0;
  let guardrailCapCount = 0;

  for (const m of matches) {
    const me = m.players.find((p) => p.memberKey === memberKey);
    if (!me) continue;
    const enemy = (m.enemies || []).find((e) => e.role === me.role) || null;
    const fourPillars = evaluateMatchFourPillars(m);
    const scorecard = evaluateTwoLayerRoleScorecard(me, enemy, m.gameDurationSec);
    const q = evaluateDiagnosticQuadrant(fourPillars, scorecard);
    counts[q.id] += 1;
    totalGames += 1;
    if (scorecard.gradeCapped) guardrailCapCount += 1;
  }

  const rateOf = (id: DiagnosticQuadrantId) =>
    totalGames > 0 ? Math.round((counts[id] / totalGames) * 100) : 0;

  const rates: Record<DiagnosticQuadrantId, number> = {
    perfect: rateOf('perfect'),
    ace_loss: rateOf('ace_loss'),
    bus_ride: rateOf('bus_ride'),
    collapse: rateOf('collapse'),
  };

  const dominantId = (Object.keys(counts) as DiagnosticQuadrantId[]).sort(
    (a, b) => counts[b] - counts[a]
  )[0];

  return {
    totalGames,
    guardrailCapCount,
    counts,
    rates,
    dominantQuadrant: QUADRANT_MAP.get(dominantId) || DIAGNOSTIC_QUADRANTS_META[1],
  };
}

// ============================================================================
// CANONICAL PROMPT FORMATTERS & AI AGENT RULEBOOK
// ============================================================================

export function formatFourPillarsForPrompt(
  evalSummary: SingleMatchFourPillarSummary
): string {
  const lines = evalSummary.pillars.map(
    (p) =>
      `- [0${p.order} ${p.title} (${p.phaseLabel}) · ${p.statusLabel}] ${p.primaryMetricLabel}: ${p.primaryValueDisplay} (목표 ${p.targetDisplay}) | ${p.secondaryDetail}`
  );
  return [
    `[팀 승리 기준 · 4대 기둥 판정: ${evalSummary.passCount}/4 충족]`,
    `총평: ${evalSummary.verdict} (${evalSummary.subVerdict})`,
    ...lines,
  ].join('\n');
}

export function formatTeamPillarEvidenceForPrompt(matches: AnalyzedMatch[]): string {
  const evidence = computeTeamPillarEvidence(matches);
  const agg = computeTeamFourPillarSummary(matches);
  const lines = evidence.map(
    (p) =>
      `- 0${p.order} ${p.title}(${p.metricName}, 목표 ${p.targetDisplay}): 승리 평균 ${p.winAvgDisplay} vs 패배 평균 ${p.lossAvgDisplay} | 충족 시 승률 ${p.metWinRate ?? '-'}%(${p.metSample}) vs 미달 시 ${p.missWinRate ?? '-'}%(${p.missSample}) [${p.winRateGap !== null ? `${p.winRateGap >= 0 ? '+' : ''}${p.winRateGap}%p` : '-'}] | 실행 규칙: ${p.actionRule}`
  );
  return [
    `[우리 팀 승리 공식 · 4대 기둥 실측 요약 (${agg.matchCount}경기)]`,
    `- 4대 기둥 3개↑ 충족 경기: ${agg.threePlusCount}/${agg.matchCount}판 (${agg.threePlusRate}%) · 충족 시 승률 ${agg.threePlusWinRate ?? '-'}% vs 미달 시 승률 ${agg.underThreeWinRate ?? '-'}% (경기당 평균 ${agg.avgPassCount}/4 충족)`,
    ...lines,
  ].join('\n');
}

export const ANALYSIS_PRINCIPLES_AGENT_RULES = `[RiftPulse 단일 평가 기준서 — 모든 AI 진단·코칭에서 반드시 준수]
1. 축 A · 개인 토탈 KPI 100점 (3계층 40 + 30 + 30 · 5단계 등급 S/A/B/C/D):
   - Layer 1 롤 공통 최소 (40점 = 4×10): ① 15분 골드·CS 격차 (≥0G/0CS, 불리 상성 -300G/-10CS), ② CS/min (라이너 ≥6.5 / 정글 ≥5.8 / 서폿 면제), ③ 솔로·고립 데스 (≤1.0회), ④ 개인 VSPM (라이너 ≥1.0 / 정글·서폿 ≥2.0)
   - Layer 2 역할별 핵심 (30점 = 2×15): TOP(손해데스≤1.5, 사이드 포탑≥7k/솔킬≥1.5), JUG(10분 정글CS≥55/XP≥0, DMG/Gold≥0.90), MID(DMG/Gold≥1.10, 유효딜≥50%), ADC(DMG/Gold≥1.25, 손해데스≤1.5), SUP(손해데스≤1.5, 와드설치≥18)
   - Layer 3 챔프 성향 특화 (30점 = 2×15): 챔피언 아키타입(탱커·브루저·스플릿·엔찬터·메이지·원거리 등) 고유 의무 2종
   - 5단계 등급만 사용: S(90~100 최상) / A(80~89 안정) / B(70~79 양호) / C(55~69 보완 필요) / D(0~54 집중 교정). (A+/B+/C+ 금지!)
   - Guardrail Gate: Layer 1(공통) + Layer 2(역할) 중 2개 이상 미달 시 최고 등급 B 상한 발동 → 특화 딜·킬보다 기본기(생존·시야·CS) 복구를 최우선 처방.
2. 축 B · 팀 운영 KPI 5종 100점 (홈·리플레이) / 본인 팀 기여 KPI 5종 100점 (멤버 개인):
   - 팀 운영 5종 (5×20): ① 초반 우위·포탑 압박(15분 ≥+1,000G · 팀 포탑딜 ≥22k), ② 오브젝트 선점(확보 ≥60% · 3인↑ 선합류 ≥55%), ③ 킬-오브젝트 전환(≥65% · 미전환 ≤0.8회), ④ 팀 합산 시야(팀 VSPM ≥6.5 · 4인↑ 시야 분담), ⑤ 리드 굳히기(15분 리드 승률 ≥75% · Throw ≤15%)
   - 본인 팀 기여 5종 (5×20 · 팀운 배제): ① 오브젝트 직전 생존(≤0.7회), ② 킬 관여율 KP%(정글·서폿≥62 / 미드·원딜≥55 / 탑≥45), ③ 팀 시야 제거·분담, ④ 오브젝트·포탑 전환 화력, ⑤ 한타 생존율(≥58%)
3. 단일 70점 4사분면 교차 판독 (두 축 평균 금지, 반드시 쌍으로 판정):
   - 이상적 싱크 (개인 ≥70 × 팀/기여 ≥70): 현재 루틴 표준화
   - 개인플레이 경향 (개인 ≥70 × 팀/기여 <70): 체급을 45초 전 선합류·오브젝트 턴으로 환원
   - 희생·과합류 (개인 <70 × 팀/기여 ≥70): 조기 합류 자제, 본인 웨이브 1턴 정리 후 이동
   - 동시 교정 (개인 <70 × 팀/기여 <70): 15분 방어선·고립 데스·오브젝트 직전 생존부터 단계 복구
4. 노이즈 필터 & 시즌 왜곡 지표 (메인 판정·감점·지적 절대 금지):
   - ❌ "오브젝트 60초 전 와드 단순 개수" → 대신 ② 오브젝트 3인↑ 선합류·인원 우세 및 팀 VSPM/시야 분담으로 진단하세요.
   - ❌ "골드 미사용 시간 / 미사용 보유 골드(Gold Hoard)" → 이기는 판에서 높게 나오는 역전 착시 지표이므로 절대 언급·감점하지 말고, 대신 한타 생존율(≥58%)·유효 딜(≥50%)로 진단하세요.
   - ❌ "단순 개인 제어와드 구매 수 · 퍼스트블러드 단독 판정" → 단독 기준 금지 (팀 4인↑ 시야 분담·와드 제거 결합 지표만 보조 활용).
   - ❌ "포탑 방패(Turret Plates) 채굴 수" → 시즌 2026 전체 포탑 누적 왜곡 지표이므로 채점·핵심 근거에서 제외하고 15분 골드차·팀 포탑 피해량(≥22k)으로 진단하세요.`;
