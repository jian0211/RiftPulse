import type { AnalyzedMatch } from '../types/analytics.ts';

export type GameFlowStageId =
  | 'early_lane'
  | 'vision_control'
  | 'objective_setup'
  | 'risk_management'
  | 'teamfight_closing';

export type GameFlowStatus = 'good' | 'warn' | 'weak';

export interface GameFlowSubMetric {
  label: string;
  value: string;
  target: string;
  met: boolean;
}

export interface GameFlowStageEval {
  id: GameFlowStageId;
  order: number;
  title: string;
  phaseLabel: string;
  status: GameFlowStatus;
  statusLabel: string;
  score: number; // 0..100 for sorting priority
  primaryLabel: string;
  primaryValue: string;
  targetLabel: string;
  summary: string;
  subMetrics: GameFlowSubMetric[];
  winAvgDisplay: string;
  lossAvgDisplay: string;
  metWinRate: number | null;
  missWinRate: number | null;
  metSample: string;
  missSample: string;
  recommendation: {
    timingTag: string;
    title: string;
    currentVsGoal: string;
    voiceScript: string;
    whyNow: string;
    actionSteps: string[];
  };
}

export interface GameFlowRecommendation {
  key: string;
  stageId: GameFlowStageId;
  stageOrder: number;
  stageTitle: string;
  stageStatus: GameFlowStatus;
  stageStatusLabel: string;
  timingTag: string;
  title: string;
  currentVsGoal: string;
  voiceScript: string;
  whyNow: string;
  actionSteps: string[];
}

export interface TeamGameFlowDiagnosis {
  analyzedCount: number;
  stages: GameFlowStageEval[];
  goodCount: number;
  warnCount: number;
  weakCount: number;
  strongestStage: GameFlowStageEval | null;
  weakestStage: GameFlowStageEval | null;
  headline: string;
  recommendations: GameFlowRecommendation[];
}

function avg(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function statusLabelOf(status: GameFlowStatus): string {
  if (status === 'good') return '잘함';
  if (status === 'warn') return '보통';
  return '보완 필요';
}

function alignStageScore(rawScore: number, status: GameFlowStatus): number {
  if (status === 'good') return clamp(rawScore, 70, 98);
  if (status === 'warn') return clamp(rawScore, 50, 69);
  return clamp(rawScore, 10, 49);
}

interface MatchFlowRaw {
  win: boolean;
  gd15: number;
  earlyDeaths14m: number;
  skirmishTotal: number;
  skirmishWins: number;
  objTotal: number;
  objSecured: number;
  objGather3PlusCount: number;
  objBlindCount: number;
  objNumAdv: number | null;
  objCleanAftermathCount: number;
  teamVspmSum: number;
  visionShare4Plus: boolean;
  teamWardsKilled: number;
  preObjDeaths: number;
  isolatedDeaths: number;
  valueDeaths: number;
  totalDeaths: number;
  hasThrow: boolean;
  tfSurvival: number;
  effDmgRatio: number;
  turretDmg: number;
  missedOppCount: number;
}

function extractMatchFlowRaw(m: AnalyzedMatch): MatchFlowRaw {
  const players = m.players || [];
  const objs = m.objectiveWindows || [];
  const deaths = m.deathEvents || [];
  const skirmishes = m.earlySkirmishes || [];

  const gd15 =
    typeof m.goldDiff15 === 'number'
      ? m.goldDiff15
      : m.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? 0;

  const earlyDeaths14m = deaths.filter((d) => d.timestampSec <= 840).length;
  const skirmishTotal = skirmishes.length;
  const skirmishWins = skirmishes.filter((sk) => sk.wonSkirmish).length;

  const objTotal = objs.length;
  const objSecured = objs.filter((o) => o.securedByUs).length;
  const objGather3PlusCount = objs.filter((o) => (o.allyNearCount || 0) >= 3).length;
  const objBlindCount = objs.filter((o) => o.setupPhase?.status === 'blind').length;
  const objNumAdv =
    objTotal > 0
      ? avg(objs.map((o) => (o.allyNearCount || 0) - (o.enemyNearCount || 0)))
      : null;
  const objCleanAftermathCount = objs.filter(
    (o) => o.aftermathRating === 'snowball' || o.aftermathRating === 'clean_reset'
  ).length;

  const teamVspmSum = players.reduce((s, p) => s + (p.vspm || 0), 0);
  const visionShareBuyers = players.filter((p) => (p.controlWardsBought || 0) >= 1).length;
  const visionShare4Plus = visionShareBuyers >= 4;
  const teamWardsKilled = players.reduce((s, p) => s + (p.wardsKilled || 0), 0);

  const preObjDeaths = players.reduce((s, p) => s + (p.preObjectiveDeaths || 0), 0);
  const isolatedDeaths = players.reduce((s, p) => s + (p.isolatedDeaths || 0), 0);
  const valueDeaths = players.reduce((s, p) => s + (p.valueDeaths || 0), 0);
  const totalDeaths = players.reduce((s, p) => s + (p.totalDeaths || p.deaths || 0), 0);
  const hasThrow = Boolean(m.throwPoint);

  const survVals = players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  const tfSurvival = survVals.length > 0 ? avg(survVals) : 50;

  const effVals = players
    .filter((p) => p.role !== 'SUP')
    .map((p) => p.effectiveDamageRatio)
    .filter((v): v is number => typeof v === 'number');
  const effDmgRatio = effVals.length > 0 ? avg(effVals) : 45;

  const turretDmg = players.reduce((s, p) => s + (p.damageDealtToTurrets || 0), 0);
  const missedOppCount = (m.missedOpportunities || []).length;

  return {
    win: m.win,
    gd15,
    earlyDeaths14m,
    skirmishTotal,
    skirmishWins,
    objTotal,
    objSecured,
    objGather3PlusCount,
    objBlindCount,
    objNumAdv,
    objCleanAftermathCount,
    teamVspmSum,
    visionShare4Plus,
    teamWardsKilled,
    preObjDeaths,
    isolatedDeaths,
    valueDeaths,
    totalDeaths,
    hasThrow,
    tfSurvival,
    effDmgRatio,
    turretDmg,
    missedOppCount,
  };
}

function calcWinRateSplit(
  rows: MatchFlowRaw[],
  predicate: (r: MatchFlowRaw) => boolean | null
) {
  const met = rows.filter((r) => predicate(r) === true);
  const miss = rows.filter((r) => predicate(r) === false);
  const metWins = met.filter((r) => r.win).length;
  const missWins = miss.filter((r) => r.win).length;
  return {
    metWinRate: met.length > 0 ? Math.round((metWins / met.length) * 100) : null,
    missWinRate: miss.length > 0 ? Math.round((missWins / miss.length) * 100) : null,
    metSample: `${metWins}/${met.length}`,
    missSample: `${missWins}/${miss.length}`,
  };
}

export function computeTeamGameFlowDiagnosis(
  scopedMatches: AnalyzedMatch[],
  allMatches: AnalyzedMatch[] = scopedMatches
): TeamGameFlowDiagnosis {
  if (scopedMatches.length === 0) {
    return {
      analyzedCount: 0,
      stages: [],
      goodCount: 0,
      warnCount: 0,
      weakCount: 0,
      strongestStage: null,
      weakestStage: null,
      headline: '경기 데이터를 동기화하면 5단계 흐름 진단이 생성됩니다.',
      recommendations: [],
    };
  }

  const scoped = scopedMatches.map(extractMatchFlowRaw);
  const benchmarkPool = allMatches.length >= scopedMatches.length ? allMatches.map(extractMatchFlowRaw) : scoped;
  const winsPool = benchmarkPool.filter((r) => r.win);
  const lossesPool = benchmarkPool.filter((r) => !r.win);

  // --- Stage 1: Early Laning (0~14m) ---
  const avgGd15 = Math.round(avg(scoped.map((r) => r.gd15)));
  const avgEarlyDeaths = Number(avg(scoped.map((r) => r.earlyDeaths14m)).toFixed(1));
  const gd15LeadRate = Math.round(
    (scoped.filter((r) => r.gd15 >= 0).length / Math.max(1, scoped.length)) * 100
  );
  const totalSkirmishes = scoped.reduce((s, r) => s + r.skirmishTotal, 0);
  const totalSkirmishWins = scoped.reduce((s, r) => s + r.skirmishWins, 0);
  const skirmishWinRate =
    totalSkirmishes > 0 ? Math.round((totalSkirmishWins / totalSkirmishes) * 100) : null;

  const s1Status: GameFlowStatus =
    avgGd15 >= 0 && avgEarlyDeaths <= 10
      ? 'good'
      : avgGd15 >= -900 && avgEarlyDeaths <= 12
        ? 'warn'
        : 'weak';
  const s1Score = alignStageScore(
    Math.round(55 + avgGd15 / 70 - Math.max(0, avgEarlyDeaths - 8) * 5),
    s1Status
  );
  const s1Split = calcWinRateSplit(benchmarkPool, (r) => r.gd15 >= 0 && r.earlyDeaths14m <= 10);
  const winGd15 = winsPool.length > 0 ? Math.round(avg(winsPool.map((r) => r.gd15))) : null;
  const lossGd15 = lossesPool.length > 0 ? Math.round(avg(lossesPool.map((r) => r.gd15))) : null;

  const stage1: GameFlowStageEval = {
    id: 'early_lane',
    order: 1,
    title: '초반 라인전',
    phaseLabel: '0~14분',
    status: s1Status,
    statusLabel: statusLabelOf(s1Status),
    score: s1Score,
    primaryLabel: '15분 팀 골드차',
    primaryValue: `${avgGd15 >= 0 ? '+' : ''}${avgGd15.toLocaleString()}G`,
    targetLabel: '≥ 0G · 14분 전 데스 ≤ 10',
    summary:
      s1Status === 'good'
        ? '초반 라인전 기반이 탄탄해 중반 운영으로 매끄럽게 넘어가고 있습니다.'
        : avgEarlyDeaths > 10
          ? `14분 전 데스가 평균 ${avgEarlyDeaths}회로 많아 초반 주도권이 흔들립니다.`
          : `15분 골드가 평균 ${avgGd15.toLocaleString()}G로 밀려 중반 설계가 빡빡해집니다.`,
    subMetrics: [
      {
        label: '15분 골드차',
        value: `${avgGd15 >= 0 ? '+' : ''}${avgGd15.toLocaleString()}G`,
        target: '≥ 0G',
        met: avgGd15 >= 0,
      },
      {
        label: '14분 전 팀 데스',
        value: `${avgEarlyDeaths}회`,
        target: '≤ 10회',
        met: avgEarlyDeaths <= 10,
      },
      {
        label: '초반 소규모 교전',
        value: skirmishWinRate !== null ? `${skirmishWinRate}%` : '표본 없음',
        target: '≥ 50%',
        met: skirmishWinRate === null || skirmishWinRate >= 50,
      },
      {
        label: '15분 골드 우세율',
        value: `${gd15LeadRate}%`,
        target: '≥ 55%',
        met: gd15LeadRate >= 55,
      },
    ],
    winAvgDisplay:
      winGd15 !== null ? `${winGd15 >= 0 ? '+' : ''}${winGd15.toLocaleString()}G` : '-',
    lossAvgDisplay:
      lossGd15 !== null ? `${lossGd15 >= 0 ? '+' : ''}${lossGd15.toLocaleString()}G` : '-',
    ...s1Split,
    recommendation:
      avgEarlyDeaths > 10
        ? {
            timingTag: '초반 3~14분',
            title: '14분 전 무리한 킬각·갱킹 노출 줄이기',
            currentVsGoal: `14분 전 데스 ${avgEarlyDeaths}회 → 목표 10회 이하`,
            voiceScript:
              '상대 정글 위치 안 보이면 웨이브만 받아먹자, 14분 전 데스 줄이고 반반만 가도 이긴다',
            whyNow: `초반 데스가 쌓이면 15분 골드(${avgGd15 >= 0 ? '+' : ''}${avgGd15.toLocaleString()}G)가 벌어져 중반 오브젝트 설계가 어려워집니다.`,
            actionSteps: [
              '3분 30초 첫 바위게 타이밍에 상대 정글 시작 위치 브리핑하기',
              '불리한 라인은 무리한 딜교환 대신 CS·경험치 손실 최소화하기',
            ],
          }
        : {
            timingTag: '초반 5~14분',
            title: '라인 주도권 확보 후 첫 유충·1차 포탑 압박 연결',
            currentVsGoal: `15분 골드 ${avgGd15 >= 0 ? '+' : ''}${avgGd15.toLocaleString()}G → 목표 +1,000G 이상`,
            voiceScript:
              '우리 강사이드 웨이브 먼저 밀고 정글이랑 유충·1차 포탑 압박까지 턴 맞춰서 챙기자',
            whyNow:
              '초반에 0G 이상(+1,000G 목표) 우위를 만들면 중반 오브젝트 합류 주도권과 팀 승률이 크게 올라갑니다.',
            actionSteps: [
              '유리한 라인(강사이드)을 중심으로 정글 동선 맞추기',
              '라인전 킬/귀환 직후 빅웨이브를 1차 포탑에 박아 골드 격차와 유충 턴 연결하기',
            ],
          },
  };

  // --- Stage 2: Vision & Information (All Game — Noise Filter #1 Applied: Team VSPM Sum + 4-Player Vision Share) ---
  const totalObjCount = scoped.reduce((s, r) => s + r.objTotal, 0);
  const totalBlind = scoped.reduce((s, r) => s + r.objBlindCount, 0);
  const blindRate = totalObjCount > 0 ? Math.round((totalBlind / totalObjCount) * 100) : 0;
  const avgTeamVspmSum = Number(avg(scoped.map((r) => r.teamVspmSum)).toFixed(2));
  const visionShareRate = Math.round(
    (scoped.filter((r) => r.visionShare4Plus).length / scoped.length) * 100
  );
  const avgWardsKilled = Number(avg(scoped.map((r) => r.teamWardsKilled)).toFixed(1));

  const s2Status: GameFlowStatus =
    avgTeamVspmSum >= 6.5 && visionShareRate >= 65 && blindRate <= 25
      ? 'good'
      : avgTeamVspmSum >= 5.5 && blindRate <= 40
        ? 'warn'
        : 'weak';
  const s2Score = alignStageScore(
    Math.round(
      Math.min(100, (avgTeamVspmSum / 6.5) * 75) +
        (visionShareRate / 100) * 15 +
        (100 - blindRate) * 0.12
    ),
    s2Status
  );
  const s2Split = calcWinRateSplit(benchmarkPool, (r) => r.teamVspmSum >= 6.5 && r.visionShare4Plus);
  const winVspmSum =
    winsPool.length > 0 ? Number(avg(winsPool.map((r) => r.teamVspmSum)).toFixed(2)) : null;
  const lossVspmSum =
    lossesPool.length > 0 ? Number(avg(lossesPool.map((r) => r.teamVspmSum)).toFixed(2)) : null;

  const stage2: GameFlowStageEval = {
    id: 'vision_control',
    order: 2,
    title: '시야 & 정보전',
    phaseLabel: '전 구간',
    status: s2Status,
    statusLabel: statusLabelOf(s2Status),
    score: s2Score,
    primaryLabel: '팀 합산 VSPM',
    primaryValue: `${avgTeamVspmSum.toFixed(2)}점/분`,
    targetLabel: '≥ 6.5 · 4인+ 분담 ≥ 65%',
    summary:
      s2Status === 'good'
        ? '팀 전체 시야 점수(VSPM ≥ 6.5)와 4인 이상 시야 분담·적 와드 제거가 안정적으로 작동하고 있습니다.'
        : `팀 합산 VSPM(${avgTeamVspmSum.toFixed(2)}점/분) 또는 4인+ 시야 분담(${visionShareRate}%)이 낮고, 블라인드 진입(${blindRate}%)이 잦습니다.`,
    subMetrics: [
      {
        label: '팀 합산 VSPM',
        value: `${avgTeamVspmSum.toFixed(2)}/분`,
        target: '≥ 6.5/분',
        met: avgTeamVspmSum >= 6.5,
      },
      {
        label: '4인+ 시야 분담률',
        value: `${visionShareRate}%`,
        target: '≥ 65%',
        met: visionShareRate >= 65,
      },
      {
        label: '블라인드 진입률',
        value: `${blindRate}%`,
        target: '≤ 25%',
        met: blindRate <= 25,
      },
      {
        label: '경기당 와드 제거',
        value: `${avgWardsKilled}개`,
        target: '≥ 14개',
        met: avgWardsKilled >= 14,
      },
    ],
    winAvgDisplay: winVspmSum !== null ? `${winVspmSum.toFixed(2)}/분` : '-',
    lossAvgDisplay: lossVspmSum !== null ? `${lossVspmSum.toFixed(2)}/분` : '-',
    ...s2Split,
    recommendation: {
      timingTag: '15분+ · 오브젝트 60초 전',
      title: '팀 VSPM 6.5 달성 · 4인 이상 시야 분담 & 블라인드 진입 금지',
      currentVsGoal: `팀 VSPM ${avgTeamVspmSum.toFixed(2)}/분 · 4인+ 분담 ${visionShareRate}% → 6.5 / 65%+`,
      voiceScript:
        '오브젝트 1분 전 귀환 시 정글·서폿 외 라이너 2명도 시야 같이 분담하고, 어두운 강가는 2인 이상 동행하자',
      whyNow: `단순 60초 전 와드 개수가 아니라 팀 합산 VSPM(${avgTeamVspmSum.toFixed(2)})과 4인+ 시야 분담·블라인드 억제(${blindRate}%)가 실제 승패를 가릅니다.`,
      actionSteps: [
        '15분 이후 미드 선푸시와 동시에 정글·서폿+라이너가 강가 국경선 시야와 렌즈 제거를 함께 분담하기',
        '시야 없는 부시 체크는 절대 혼자 가지 말고 2인 이상 함께 진입하기',
      ],
    },
  };

  // --- Stage 3: Objective Setup (Mid Game — Aligned with Constitution: >= 60% secure & >= 55% 3+ gather) ---
  const totalObjSecured = scoped.reduce((s, r) => s + r.objSecured, 0);
  const objSecureRate =
    totalObjCount > 0 ? Math.round((totalObjSecured / totalObjCount) * 100) : 0;
  const totalGather3Plus = scoped.reduce((s, r) => s + r.objGather3PlusCount, 0);
  const gather3PlusRate =
    totalObjCount > 0 ? Math.round((totalGather3Plus / totalObjCount) * 100) : 0;
  const numAdvValues = scoped
    .map((r) => r.objNumAdv)
    .filter((v): v is number => v !== null);
  const avgNumAdv =
    numAdvValues.length > 0 ? Number(avg(numAdvValues).toFixed(2)) : 0;
  const totalCleanAftermath = scoped.reduce((s, r) => s + r.objCleanAftermathCount, 0);
  const cleanAftermathRate =
    totalObjCount > 0 ? Math.round((totalCleanAftermath / totalObjCount) * 100) : 0;

  const s3Status: GameFlowStatus =
    objSecureRate >= 60 && gather3PlusRate >= 55 && avgNumAdv >= 0
      ? 'good'
      : objSecureRate >= 48 || gather3PlusRate >= 45 || avgNumAdv >= 0
        ? 'warn'
        : 'weak';
  const s3Score = alignStageScore(
    Math.round(objSecureRate * 0.6 + gather3PlusRate * 0.25 + (avgNumAdv + 1.5) * 10),
    s3Status
  );
  const s3Split = calcWinRateSplit(benchmarkPool, (r) =>
    r.objTotal > 0
      ? r.objSecured / r.objTotal >= 0.6 && r.objGather3PlusCount / r.objTotal >= 0.55
      : null
  );
  const winObjRate =
    winsPool.reduce((s, r) => s + r.objTotal, 0) > 0
      ? Math.round(
          (winsPool.reduce((s, r) => s + r.objSecured, 0) /
            winsPool.reduce((s, r) => s + r.objTotal, 0)) *
            100
        )
      : null;
  const lossObjRate =
    lossesPool.reduce((s, r) => s + r.objTotal, 0) > 0
      ? Math.round(
          (lossesPool.reduce((s, r) => s + r.objSecured, 0) /
            lossesPool.reduce((s, r) => s + r.objTotal, 0)) *
            100
        )
      : null;

  const stage3: GameFlowStageEval = {
    id: 'objective_setup',
    order: 3,
    title: '오브젝트 설계',
    phaseLabel: '중반 운영',
    status: s3Status,
    statusLabel: statusLabelOf(s3Status),
    score: s3Score,
    primaryLabel: '오브젝트 확보율',
    primaryValue: totalObjCount > 0 ? `${objSecureRate}%` : '표본 없음',
    targetLabel: '≥ 60% · 3인+ 선합류 ≥ 55%',
    summary:
      s3Status === 'good'
        ? '오브젝트 타이밍에 3인 이상 먼저 모여 수적 우세로 이득을 잘 챙기고 있습니다.'
        : avgNumAdv < 0
          ? `평균 합류 인원차가 ${avgNumAdv.toFixed(1)}명(3인+ 합류 ${gather3PlusRate}%)으로, 상대보다 늦게 합류해 불리한 싸움을 여는 편입니다.`
          : `오브젝트 확보율이 ${objSecureRate}%로 기준(60%)에 미달해 교전 전 라인 정리와 선집결이 필요합니다.`,
    subMetrics: [
      {
        label: '오브젝트 확보율',
        value: `${objSecureRate}% (${totalObjSecured}/${totalObjCount})`,
        target: '≥ 60%',
        met: objSecureRate >= 60,
      },
      {
        label: '3인+ 선합류율',
        value: `${gather3PlusRate}%`,
        target: '≥ 55%',
        met: gather3PlusRate >= 55,
      },
      {
        label: '합류 인원차',
        value: `${avgNumAdv >= 0 ? '+' : ''}${avgNumAdv.toFixed(2)}명`,
        target: '≥ 0명',
        met: avgNumAdv >= 0,
      },
      {
        label: '후속 정리 안정률',
        value: `${cleanAftermathRate}%`,
        target: '≥ 55%',
        met: cleanAftermathRate >= 55,
      },
    ],
    winAvgDisplay: winObjRate !== null ? `${winObjRate}%` : '-',
    lossAvgDisplay: lossObjRate !== null ? `${lossObjRate}%` : '-',
    ...s3Split,
    recommendation: {
      timingTag: '오브젝트 45초 전',
      title: '미드·사이드 선푸시 후 먼저 합류 · 열세 시 과감한 교환',
      currentVsGoal: `확보율 ${objSecureRate}% · 합류 ${avgNumAdv >= 0 ? '+' : ''}${avgNumAdv.toFixed(1)}명 → 우세 전환`,
      voiceScript:
        '40초 전 미드 먼저 밀고 4명 모여주자! 인원 안 맞으면 싸우지 말고 반대편 포탑·유충 교환!',
      whyNow: `오브젝트 싸움에서 먼저 인원 우세를 잡는 것이 우리 팀 승패를 가장 크게 가릅니다.`,
      actionSteps: [
        '오브젝트 45초 전 미드 웨이브 선푸시로 합류 턴 먼저 잡기',
        '아군 1명 이상 귀환/사이드로 인원 열세면 핑 찍고 반대편 포탑·캠프 교환 선택하기',
      ],
    },
  };

  // --- Stage 4: Risk Management (Anti-Throw) ---
  const avgPreObjDeaths = Number(avg(scoped.map((r) => r.preObjDeaths)).toFixed(1));
  const avgIsoDeaths = Number(avg(scoped.map((r) => r.isolatedDeaths)).toFixed(1));
  const throwCount = scoped.filter((r) => r.hasThrow).length;
  const throwRate = scoped.length > 0 ? throwCount / scoped.length : 0;
  const throwRatePct = Math.round(throwRate * 100);
  const totalValueDeaths = scoped.reduce((s, r) => s + r.valueDeaths, 0);
  const totalDeathsAll = scoped.reduce((s, r) => s + r.totalDeaths, 0);
  const valueDeathRate =
    totalDeathsAll > 0 ? Math.round((totalValueDeaths / totalDeathsAll) * 100) : 0;

  const s4Status: GameFlowStatus =
    avgPreObjDeaths <= 4 && avgIsoDeaths <= 5.5 && throwRate <= 0.15
      ? 'good'
      : avgPreObjDeaths <= 6 && avgIsoDeaths <= 7.5
        ? 'warn'
        : 'weak';
  const s4Score = alignStageScore(
    Math.round(
      92 - avgPreObjDeaths * 6.5 - Math.max(0, avgIsoDeaths - 5.5) * 3.5 - throwRate * 40
    ),
    s4Status
  );
  const s4Split = calcWinRateSplit(benchmarkPool, (r) => r.preObjDeaths <= 4);
  const winPreObj =
    winsPool.length > 0 ? Number(avg(winsPool.map((r) => r.preObjDeaths)).toFixed(1)) : null;
  const lossPreObj =
    lossesPool.length > 0
      ? Number(avg(lossesPool.map((r) => r.preObjDeaths)).toFixed(1))
      : null;

  const stage4: GameFlowStageEval = {
    id: 'risk_management',
    order: 4,
    title: '리스크 관리',
    phaseLabel: '던짐 방지',
    status: s4Status,
    statusLabel: statusLabelOf(s4Status),
    score: s4Score,
    primaryLabel: '오브젝트 직전 데스',
    primaryValue: `${avgPreObjDeaths}회`,
    targetLabel: '≤ 4.0회 · 고립사 ≤ 5.5회',
    summary:
      s4Status === 'good'
        ? '중요한 타이밍에 잘리는 실수가 적어 경기 흐름을 안정적으로 지키고 있습니다.'
        : `오브젝트 직전 잘림(${avgPreObjDeaths}회)이나 고립사(${avgIsoDeaths}회)로 흐름을 넘겨주는 장면이 반복됩니다.`,
    subMetrics: [
      {
        label: '오브젝트 직전 데스',
        value: `${avgPreObjDeaths}회`,
        target: '≤ 4.0회',
        met: avgPreObjDeaths <= 4,
      },
      {
        label: '경기당 고립사',
        value: `${avgIsoDeaths}회`,
        target: '≤ 5.5회',
        met: avgIsoDeaths <= 5.5,
      },
      {
        label: '리드 소실(던짐)',
        value: `${throwCount}/${scoped.length}경기 (${throwRatePct}%)`,
        target: '≤ 15%',
        met: throwRate <= 0.15,
      },
      {
        label: '가치 데스 비율',
        value: `${valueDeathRate}%`,
        target: '≥ 35%',
        met: valueDeathRate >= 35,
      },
    ],
    winAvgDisplay: winPreObj !== null ? `${winPreObj}회` : '-',
    lossAvgDisplay: lossPreObj !== null ? `${lossPreObj}회` : '-',
    ...s4Split,
    recommendation: {
      timingTag: '중후반 15분+',
      title: '오브젝트 1분 전 단독 전진 금지 · 유리할수록 템포 끊기',
      currentVsGoal: `오브젝트 직전 데스 ${avgPreObjDeaths}회 → 목표 4회 이하`,
      voiceScript:
        '오브젝트 1분 전이야, 사이드 욕심내지 말고 바로 빠져! 킬 땄으면 추격 말고 정비하자',
      whyNow: `오브젝트 직전 데스(${avgPreObjDeaths}회)와 고립사(${avgIsoDeaths}회)만 줄여도 역전패 확률이 급격히 떨어집니다.`,
      actionSteps: [
        '오브젝트 60초 전에는 시야 없는 사이드 2차 라인 깊게 밀지 않기',
        '유리한 교전 후 딸피 무리 추격 대신 턴 끊고 집 정비 콜 외치기',
      ],
    },
  };

  // --- Stage 5: Teamfight & Closing (Late Game — Aligned with Constitution: >= 58% survival, >= 50% eff dmg, >= 22k turret, <= 0.8 missed) ---
  const avgTfSurvival = Math.round(avg(scoped.map((r) => r.tfSurvival)));
  const avgEffDmg = Math.round(avg(scoped.map((r) => r.effDmgRatio)));
  const avgTurretDmg = Math.round(avg(scoped.map((r) => r.turretDmg)));
  const avgMissedOpp = Number(avg(scoped.map((r) => r.missedOppCount)).toFixed(1));

  const s5Status: GameFlowStatus =
    avgTfSurvival >= 58 && avgEffDmg >= 50
      ? 'good'
      : avgTfSurvival >= 50 || avgEffDmg >= 46
        ? 'warn'
        : 'weak';
  const s5Score = alignStageScore(
    Math.round(avgTfSurvival * 0.65 + avgEffDmg * 0.75 - avgMissedOpp * 4),
    s5Status
  );
  const s5Split = calcWinRateSplit(benchmarkPool, (r) => r.tfSurvival >= 58);
  const winTfSurv =
    winsPool.length > 0 ? Math.round(avg(winsPool.map((r) => r.tfSurvival))) : null;
  const lossTfSurv =
    lossesPool.length > 0 ? Math.round(avg(lossesPool.map((r) => r.tfSurvival))) : null;

  const stage5: GameFlowStageEval = {
    id: 'teamfight_closing',
    order: 5,
    title: '한타 & 마무리',
    phaseLabel: '후반 교전',
    status: s5Status,
    statusLabel: statusLabelOf(s5Status),
    score: s5Score,
    primaryLabel: '팀 한타 생존율',
    primaryValue: `${avgTfSurvival}%`,
    targetLabel: '≥ 58% · 유효 딜 ≥ 50%',
    summary:
      s5Status === 'good'
        ? '한타에서 살아서 딜을 넣고 포탑·오브젝트 철거로 게임을 잘 마무리하고 있습니다.'
        : `한타 생존율(${avgTfSurvival}%) 또는 유효 딜 전환(${avgEffDmg}%)이 낮아 교전 승리 후 스노우볼이 끊기는 경향이 있습니다.`,
    subMetrics: [
      {
        label: '팀 한타 생존율',
        value: `${avgTfSurvival}%`,
        target: '≥ 58%',
        met: avgTfSurvival >= 58,
      },
      {
        label: '유효 딜 비율',
        value: `${avgEffDmg}%`,
        target: '≥ 50%',
        met: avgEffDmg >= 50,
      },
      {
        label: '평균 팀 포탑 딜',
        value: `${(avgTurretDmg / 1000).toFixed(1)}k`,
        target: '≥ 22.0k',
        met: avgTurretDmg >= 22000,
      },
      {
        label: '놓친 마무리 기회',
        value: `${avgMissedOpp}회`,
        target: '≤ 0.8회',
        met: avgMissedOpp <= 0.8,
      },
    ],
    winAvgDisplay: winTfSurv !== null ? `${winTfSurv}%` : '-',
    lossAvgDisplay: lossTfSurv !== null ? `${lossTfSurv}%` : '-',
    ...s5Split,
    recommendation: {
      timingTag: '한타 직전 · 직후',
      title: '포커싱 통일 + 한타 승리 직후 포탑·바론 즉시 전환',
      currentVsGoal: `한타 생존율 ${avgTfSurvival}% · 유효 딜 ${avgEffDmg}% → 58% / 50%+`,
      voiceScript:
        '우리 진입 각 맞추고 앞라인부터 같이 녹이자! 이겼으면 집 가지 말고 바로 미드 포탑·바론!',
      whyNow: `한타에서 살아서 나와야 포탑과 바론으로 게임을 닫을 수 있습니다 (놓친 마무리 기회 평균 ${avgMissedOpp}회).`,
      actionSteps: [
        '교전 전 "먼저 열지 / 받아칠지" 한 줄로 합의하고 점사 대상 콜하기',
        '한타 승리 직후 체력 남았으면 정글 캠프 대신 포탑·바론부터 밀기',
      ],
    },
  };

  const stages = [stage1, stage2, stage3, stage4, stage5];
  const goodCount = stages.filter((s) => s.status === 'good').length;
  const warnCount = stages.filter((s) => s.status === 'warn').length;
  const weakCount = stages.filter((s) => s.status === 'weak').length;

  const statusWeight: Record<GameFlowStatus, number> = {
    weak: 0,
    warn: 1,
    good: 2,
  };

  // Strongest stage strictly prioritizes status tier (good > warn > weak) before numeric score,
  // so a 'weak' (보완 필요) stage can NEVER beat a 'good' or 'warn' stage.
  const sortedByStrength = [...stages].sort((a, b) => {
    if (statusWeight[b.status] !== statusWeight[a.status]) {
      return statusWeight[b.status] - statusWeight[a.status];
    }
    return b.score - a.score;
  });
  const strongestStage = sortedByStrength[0] || null;
  const weakestStage = sortedByStrength[sortedByStrength.length - 1] || null;

  let headline = '';
  if (goodCount >= 4) {
    headline = `전반적인 경기 흐름이 매우 탄탄합니다 (${goodCount}/5단계 양호). ${weakestStage?.title ?? ''}만 다듬으면 완성도가 더 올라갑니다.`;
  } else if (weakCount >= 2 && weakestStage) {
    const weakNames = stages
      .filter((s) => s.status === 'weak')
      .map((s) => s.title)
      .slice(0, 2)
      .join(' · ');
    headline = `${weakNames} 단계에서 흐름이 자주 끊기고 있습니다. 아래 추천 가이드를 다음 판 1순위로 적용해 보세요.`;
  } else if (weakestStage) {
    headline =
      strongestStage?.status === 'good'
        ? `${strongestStage.title}은 강점이고, ${weakestStage.title} 단계가 현재 승률을 끌어올릴 핵심 레버입니다.`
        : `현재 5단계 모두 양호 기준에 못 미칩니다. 상대적으로 버티는 ${strongestStage?.title ?? ''} 외에 ${weakestStage.title} 단계부터 보완해 보세요.`;
  }

  // Prioritize recommendations from weakest/lowest-score stages first (top 3)
  const priorityStages = [...stages]
    .sort((a, b) => {
      if (statusWeight[a.status] !== statusWeight[b.status]) {
        return statusWeight[a.status] - statusWeight[b.status];
      }
      return a.score - b.score;
    })
    .slice(0, 3);

  const recommendations: GameFlowRecommendation[] = priorityStages.map((s) => ({
    key: `flow_rec_${s.id}`,
    stageId: s.id,
    stageOrder: s.order,
    stageTitle: s.title,
    stageStatus: s.status,
    stageStatusLabel: s.statusLabel,
    timingTag: s.recommendation.timingTag,
    title: s.recommendation.title,
    currentVsGoal: s.recommendation.currentVsGoal,
    voiceScript: s.recommendation.voiceScript,
    whyNow: s.recommendation.whyNow,
    actionSteps: s.recommendation.actionSteps,
  }));

  return {
    analyzedCount: scopedMatches.length,
    stages,
    goodCount,
    warnCount,
    weakCount,
    strongestStage,
    weakestStage,
    headline,
    recommendations,
  };
}
