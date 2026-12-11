import { ROLE_LABELS } from '../types/analytics.ts';
import type {
  AnalyzedMatch,
  DifficultyLevel,
  EnemyPlayerSlot,
  MetricKey,
  PlayerMatchMetrics,
  Role,
} from '../types/analytics.ts';
import { evaluateTwoLayerRoleScorecard } from './twoLayerBenchmarks.ts';
import type {
  CompetencyId,
  KpiId,
  KpiScorecardRow,
  KpiStatus,
  TopActionItem,
} from './kpiCrossDiagnosis.ts';

export type KpiGrade = 'S' | 'A' | 'B' | 'C' | 'D';
export type ScoreBandLabel = '최상' | '안정' | '양호' | '보완 필요' | '집중 교정';

export type DualAxisPatternId =
  | 'ideal_sync'
  | 'solo_play'
  | 'over_sacrifice'
  | 'both_low';

export type PersonalContribKpiId =
  | 'contrib_pre_obj_survival'
  | 'contrib_kp_join'
  | 'contrib_vision_share'
  | 'contrib_obj_turret_conv'
  | 'contrib_tf_survival';

export interface ScoreBandResult {
  score: number;
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
}

export interface IndividualLayerMetricRow {
  id: string;
  layer: 'common' | 'role' | 'archetype';
  label: string;
  shortLabel: string;
  actualDisplay: string;
  baselineDisplay: string;
  points: number;
  maxPoints: number;
  baselinePct: number; // 0~130 normalized vs baseline=100
  status: KpiStatus;
  statusLabel: '충족' | '주의' | '미달' | '누락';
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  note: string;
}

export interface IndividualThreeLayerScore {
  totalScore: number; // 0~100
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
  gradeCapped: boolean;
  capReason: string | null;
  commonScore: number; // 0~40
  roleScore: number; // 0~30
  archetypeScore: number; // 0~30
  primaryArchetypes: Array<{
    archetypeId: string;
    label: string;
    games: number;
    avgScorePct: number;
  }>;
  commonMetrics: IndividualLayerMetricRow[]; // 4 × 10 = 40
  roleMetrics: IndividualLayerMetricRow[]; // 2 × 15 = 30
  archetypeMetrics: IndividualLayerMetricRow[]; // normalized to 30
}

export interface PersonalTeamContributionRow {
  id: PersonalContribKpiId;
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  actualDisplay: string;
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  points: number; // 0~20
  maxPoints: 20;
  baselinePct: number; // 0~130
  passRatePct: number;
  status: KpiStatus;
  statusLabel: '충족' | '주의' | '미달' | '누락';
  severityScore: number;
  note: string;
}

export interface PersonalTeamContributionScore {
  totalScore: number; // 0~100
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
  pass: number;
  warn: number;
  fail: number;
  rows: PersonalTeamContributionRow[];
}

export interface TeamScore100 {
  totalScore: number;
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
  itemPoints: Record<string, number>;
}

export interface TeamKpiWinEvidence {
  kpiId: KpiId;
  metWinRate: number | null;
  missWinRate: number | null;
  metSample: number;
  missSample: number;
  winRateGap: number | null;
}

export interface DualAxisDiagnosis {
  patternId: DualAxisPatternId;
  tag: string;
  headline: string;
  summary: string;
  individualScore: number;
  individualGrade: KpiGrade;
  individualStatusLabel: ScoreBandLabel;
  contributionScore: number;
  contributionGrade: KpiGrade;
  contributionStatusLabel: ScoreBandLabel;
  gapDelta: number; // individualScore - contributionScore
}

export const ROLE_CORE_LAYER2_SPEC: Record<
  Role,
  Array<{ label: string; baseline: string; desc: string }>
> = {
  TOP: [
    {
      label: '손해 데스 억제',
      baseline: '≤ 1.5회/판',
      desc: '교환 이득 없이 무리하게 내준 손해 데스를 억제해 사이드 주도권 유지',
    },
    {
      label: '사이드 압박 (포탑 철거 · 솔로킬)',
      baseline: '포탑 딜 ≥ 7k · 솔킬 ≥ 1.5 (압박 지수 ≥ 1.0)',
      desc: '1:1 라인전 주도권을 실제 사이드 포탑 철거 화력과 솔로킬 압박으로 환산',
    },
  ],
  JUG: [
    {
      label: '초반 정글링 · 성장 템포',
      baseline: '10분 정글CS ≥ 55 (또는 15분 XP차 ≥ 0)',
      desc: '초반 캠프 순환과 레벨 우위로 교전 타이밍 선점',
    },
    {
      label: '골드 대비 화력 (DMG/Gold)',
      baseline: '≥ 0.90',
      desc: '성장 자원을 소규모 교전과 한타 실질 화력으로 전환',
    },
  ],
  MID: [
    {
      label: '골드 대비 화력 (DMG/Gold)',
      baseline: '≥ 1.10',
      desc: '미드 핵심 딜러로서 획득 골드 대비 충분한 챔피언 딜량 산출',
    },
    {
      label: '유효 딜 집중도',
      baseline: '≥ 50%',
      desc: '단순 견제(허수 딜)가 아닌 실제 킬·교전으로 연결된 실질 딜 비중',
    },
  ],
  ADC: [
    {
      label: '골드 대비 화력 (DMG/Gold)',
      baseline: '≥ 1.25',
      desc: '팀 자원을 투자받는 주력 캐리로서 최고 수준의 골드당 딜 효율 달성',
    },
    {
      label: '손해 데스 억제 (원딜 생존)',
      baseline: '≤ 1.5회/판',
      desc: '교환 이득 없는 무리한 데스를 억제해 팀 주력 화력 공백 차단',
    },
  ],
  SUP: [
    {
      label: '손해 데스 억제',
      baseline: '≤ 1.5회/판',
      desc: '시야 작업·교전 설계 중 불필요한 무리 데스를 최소화해 턴 유지',
    },
    {
      label: '시야 설치량 (와드 경제)',
      baseline: '와드 설치 ≥ 18개/판',
      desc: '꾸준한 와드 설치량으로 아군 동선 안전망과 오브젝트 시야 공급',
    },
  ],
};

export const PERSONAL_CONTRIB_BASELINE_SPEC: Array<{
  id: PersonalContribKpiId;
  name: string;
  baseline: string;
  whyTeamContrib: string;
}> = [
  {
    id: 'contrib_pre_obj_survival',
    name: '오브젝트 직전 생존',
    baseline: '오브젝트 60초 전 데스 ≤ 0.7회/판',
    whyTeamContrib: '교전 직전 잘림을 막아 팀의 5:5 오브젝트 턴을 보전한 정도',
  },
  {
    id: 'contrib_kp_join',
    name: '팀 교전 · 킬 관여율 (KP)',
    baseline: '정글·서폿 ≥ 62% / 미드·원딜 ≥ 55% / 탑 ≥ 45%',
    whyTeamContrib: '혼자 사이드만 돌지 않고 아군 교전·합류에 실질적으로 참여한 비중',
  },
  {
    id: 'contrib_vision_share',
    name: '팀 시야 제거 · 분담 기여',
    baseline: '서폿 ≥ 16회 / 정글 ≥ 13회 / 미드·원딜 ≥ 7회 / 탑 ≥ 5회',
    whyTeamContrib: '서포터 단독 부담을 덜어주고 와드 제거와 팀 시야 분담에 참여한 정도 (단순 개인 제어와드 구매 수 단독 판정 배제)',
  },
  {
    id: 'contrib_obj_turret_conv',
    name: '오브젝트 · 포탑 전환 기여',
    baseline: '정글 ≥ 22k / 원딜 ≥ 12k / 탑 ≥ 9k / 미드 ≥ 8k / 서폿 ≥ 2k',
    whyTeamContrib: '개인 성장을 드래곤·바론·포탑 철거 등 팀 승리 목표로 환원한 순수 오브젝트·포탑 화력',
  },
  {
    id: 'contrib_tf_survival',
    name: '한타 생존 · 지속 기여',
    baseline: '12분+ 다수 교전 생존율 ≥ 58% (민감 구간 38~68%)',
    whyTeamContrib: '팀 한타에서 끝까지 살아남아 후속 오브젝트·포탑 턴까지 이어간 지속력',
  },
];

export const DUAL_AXIS_PATTERNS_SPEC: Array<{
  id: DualAxisPatternId;
  axisTag: string;
  title: string;
  summary: string;
  actionGuide: string;
}> = [
  {
    id: 'ideal_sync',
    axisTag: '개인 토탈 ≥ 70 × 팀(기여) ≥ 70',
    title: '이상적 캐리 · 싱크',
    summary:
      '개인 체급·포지션 본분과 팀 턴 환원이 모두 기준 이상으로 맞물려 승리를 견인하는 최상 패턴입니다.',
    actionGuide: '현재 웨이브 정리 → 오브젝트 45초 전 선합류 루틴을 팀 표준 콜로 고정합니다.',
  },
  {
    id: 'solo_play',
    axisTag: '개인 토탈 ≥ 70 × 팀(기여) < 70',
    title: '개인플레이 경향 (턴 환원 부족)',
    summary:
      '라인전·체급·챔프 수행은 우수하지만, 만든 우위를 오브젝트 선점·교전 합류·시야 분담으로 넘기는 속도가 늦습니다.',
    actionGuide:
      '오브젝트 생성 60초 전 사이드 웨이브 1턴만 밀고 즉시 합류해 내 체급을 팀 턴으로 환산합니다.',
  },
  {
    id: 'over_sacrifice',
    axisTag: '개인 토탈 < 70 × 팀(기여) ≥ 70',
    title: '희생 · 과합류 경향 (체급 손실)',
    summary:
      '팀 교전 합류와 시야·오브젝트 공헌은 높지만, 과도한 조기 합류로 본인 CS·15분 격차·챔프 체급이 무너진 상태입니다.',
    actionGuide:
      '합류 전 반드시 근접 미니언 1웨이브를 정리하고, 15분 마지노선(-300G / -10CS)부터 지킵니다.',
  },
  {
    id: 'both_low',
    axisTag: '개인 토탈 < 70 × 팀(기여) < 70',
    title: '기본기 · 기여 동시 교정',
    summary:
      '개인 라인전·생존 기본기와 팀 턴 합류가 동시에 흔들려 스노우볼이 크게 벌어진 상태입니다.',
    actionGuide:
      '복잡한 설계보다 15분 방어선, 고립 데스 ≤ 1회, 오브젝트 60초 전 생존부터 1단계씩 복구합니다.',
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function fmtK(v: number): string {
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

function statusToLabel(status: KpiStatus): '충족' | '주의' | '미달' | '누락' {
  if (status === 'pass') return '충족';
  if (status === 'warn') return '주의';
  if (status === 'fail') return '미달';
  return '누락';
}

export function scoreToBand(score: number, cappedAtB = false): ScoreBandResult {
  const s = clamp(Math.round(score), 0, 100);
  let grade: KpiGrade =
    s >= 90 ? 'S' : s >= 80 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : 'D';
  if (cappedAtB && (grade === 'S' || grade === 'A')) {
    grade = 'B';
  }
  const statusLabel: ScoreBandLabel =
    grade === 'S'
      ? '최상'
      : grade === 'A'
        ? '안정'
        : grade === 'B'
          ? '양호'
          : grade === 'C'
            ? '보완 필요'
            : '집중 교정';
  return { score: s, grade, statusLabel };
}

function baselinePctToPoints(baselinePct: number | null, maxPoints: number): number {
  if (baselinePct === null) return 0;
  // Sharpened discrimination curve:
  // - 0% ~ 100%: linear from 0 to 75% of maxPoints (no artificial 15% free floor)
  // - 100% Baseline = 75% of maxPoints (B-grade / 양호)
  // - 100% ~ 140%: scales smoothly from 75% to 100% of maxPoints (A/S requires exceeding baseline)
  const ratio =
    baselinePct >= 100
      ? 0.75 + Math.min(1, (baselinePct - 100) / 40) * 0.25
      : Math.max(0, (baselinePct / 100) * 0.75);
  return Math.round(clamp(ratio * maxPoints, 0, maxPoints) * 10) / 10;
}

export function computeTeamScore100(teamKpis: KpiScorecardRow[]): TeamScore100 {
  const active = teamKpis.filter((r) => r.status !== 'missing');
  const itemPoints: Record<string, number> = {};
  if (active.length === 0) {
    return { totalScore: 0, grade: 'D', statusLabel: '집중 교정', itemPoints };
  }

  let total = 0;
  for (const r of active) {
    const pts = baselinePctToPoints(r.baselinePct, 20);
    itemPoints[r.id] = Math.round(pts);
    total += pts;
  }
  const normalized = Math.round((total / (active.length * 20)) * 100);
  const band = scoreToBand(normalized);
  return {
    totalScore: band.score,
    grade: band.grade,
    statusLabel: band.statusLabel,
    itemPoints,
  };
}

export function computeTeamKpiWinEvidence(
  matches: AnalyzedMatch[]
): TeamKpiWinEvidence[] {
  const specs: Array<{
    kpiId: KpiId;
    isMet: (m: AnalyzedMatch) => boolean | null;
  }> = [
    {
      kpiId: 'team_early_plates',
      isMet: (m) => {
        const gd15 =
          typeof m.goldDiff15 === 'number' && Number.isFinite(m.goldDiff15)
            ? m.goldDiff15
            : m.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? 0;
        const turretSum = m.players.reduce(
          (s, p) => s + (p.damageDealtToTurrets || 0),
          0
        );
        return gd15 >= 1000 && turretSum >= 22000;
      },
    },
    {
      kpiId: 'team_obj_setup',
      isMet: (m) => {
        const objs = m.objectiveWindows || [];
        if (objs.length === 0) return null;
        const secured = objs.filter((o) => o.securedByUs).length;
        const setup = objs.filter((o) => (o.allyNearCount ?? 0) >= 3).length;
        return secured / objs.length >= 0.6 && setup / objs.length >= 0.55;
      },
    },
    {
      kpiId: 'team_kill_obj_conv',
      isMet: (m) => {
        const objs = m.objectiveWindows || [];
        const convertedObjs = objs.filter(
          (o) =>
            o.securedByUs &&
            (o.aftermathRating === 'clean_reset' || o.aftermathRating === 'snowball')
        ).length;
        const turretBonus =
          m.players.reduce((s, p) => s + (p.damageDealtToTurrets || 0), 0) >= 22000 ? 1 : 0;
        const converted = convertedObjs + turretBonus;
        const misses = (m.missedOpportunities || []).filter(
          (mo) =>
            mo.type === 'POST_FIGHT_OBJ_MISS' ||
            mo.type === 'POST_KILL_TURRET_WASTE'
        ).length;
        const total = converted + misses;
        if (total === 0) return null;
        return converted / total >= 0.65 && misses === 0;
      },
    },
    {
      kpiId: 'team_vspm',
      isMet: (m) => {
        const teamVspm = m.players.reduce((s, p) => s + (p.vspm || 0), 0);
        const cwBuyers = m.players.filter(
          (p) => (p.controlWardsBought || 0) >= 1
        ).length;
        return teamVspm >= 6.5 && cwBuyers >= 4;
      },
    },
    {
      kpiId: 'team_lead_closing',
      isMet: (m) => {
        const gd15 =
          typeof m.goldDiff15 === 'number' && Number.isFinite(m.goldDiff15)
            ? m.goldDiff15
            : m.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? 0;
        // 15분 리드(>= +500G)도 없고 Throw도 없었던 경기는 리드 굳히기 표본에서 제외
        if (gd15 < 500 && !m.throwPoint) return null;
        return !m.throwPoint && m.win;
      },
    },
  ];

  return specs.map(({ kpiId, isMet }) => {
    let metTotal = 0;
    let metWins = 0;
    let missTotal = 0;
    let missWins = 0;

    for (const m of matches) {
      const verdict = isMet(m);
      if (verdict === null) continue;
      if (verdict) {
        metTotal += 1;
        if (m.win) metWins += 1;
      } else {
        missTotal += 1;
        if (m.win) missWins += 1;
      }
    }

    const metWinRate = metTotal > 0 ? Math.round((metWins / metTotal) * 100) : null;
    const missWinRate =
      missTotal > 0 ? Math.round((missWins / missTotal) * 100) : null;
    const winRateGap =
      metWinRate !== null && missWinRate !== null ? metWinRate - missWinRate : null;

    return {
      kpiId,
      metWinRate,
      missWinRate,
      metSample: metTotal,
      missSample: missTotal,
      winRateGap,
    };
  });
}

interface AppearanceSample {
  match: AnalyzedMatch;
  player: PlayerMatchMetrics;
  enemy?: EnemyPlayerSlot;
}

function collectAppearances(
  scopedMatches: AnalyzedMatch[],
  targetScope: string
): AppearanceSample[] {
  const out: AppearanceSample[] = [];
  for (const m of scopedMatches) {
    const enemyMap = new Map<Role, EnemyPlayerSlot>();
    (m.enemies || []).forEach((e) => enemyMap.set(e.role, e));
    const list =
      targetScope === 'TEAM'
        ? m.players
        : m.players.filter((p) => p.memberKey === targetScope);
    for (const p of list) {
      out.push({ match: m, player: p, enemy: enemyMap.get(p.role) });
    }
  }
  return out;
}

function evaluateLayer2ForSingleRole(
  apps: AppearanceSample[],
  role: Role
): IndividualLayerMetricRow[] {
  if (apps.length === 0) return [];
  const winApps = apps.filter((a) => a.match.win);
  const lossApps = apps.filter((a) => !a.match.win);

  const evalMetric = (
    id: string,
    label: string,
    shortLabel: string,
    baselineDisplay: string,
    values: number[],
    winVals: number[],
    lossVals: number[],
    fmt: (v: number) => string,
    calcPct: (v: number) => number,
    calcStatus: (v: number) => KpiStatus,
    note: string,
    customDisplays?: {
      actual?: string;
      win?: string | null;
      loss?: string | null;
    }
  ): IndividualLayerMetricRow => {
    const cur = avg(values);
    const status = calcStatus(cur);
    let pct = clamp(Math.round(calcPct(cur)), 0, 140);
    if (status === 'pass') pct = Math.max(100, pct);
    else if (status === 'warn') pct = Math.min(99, pct);
    else if (status === 'fail') pct = Math.min(85, pct);
    return {
      id,
      layer: 'role',
      label,
      shortLabel,
      actualDisplay: customDisplays?.actual ?? fmt(cur),
      baselineDisplay,
      points: Math.round(baselinePctToPoints(pct, 15) * 10) / 10,
      maxPoints: 15,
      baselinePct: pct,
      status,
      statusLabel: statusToLabel(status),
      winAvgDisplay:
        customDisplays && 'win' in customDisplays
          ? customDisplays.win ?? null
          : winVals.length > 0
            ? fmt(avg(winVals))
            : null,
      lossAvgDisplay:
        customDisplays && 'loss' in customDisplays
          ? customDisplays.loss ?? null
          : lossVals.length > 0
            ? fmt(avg(lossVals))
            : null,
      note,
    };
  };

  if (role === 'TOP') {
    const costly = (a: AppearanceSample) =>
      a.player.costlyDeaths ?? Math.max(0, a.player.totalDeaths - 2);
    const pressure = (a: AppearanceSample) =>
      ((a.player.damageDealtToTurrets || 0) / 7000) * 0.6 +
      ((a.player.soloKills || 0) / 1.5) * 0.4;
    const fmtTopPressure = (slice: AppearanceSample[]) =>
      `포탑 ${fmtK(avg(slice.map((a) => a.player.damageDealtToTurrets || 0)))} · 솔킬 ${avg(
        slice.map((a) => a.player.soloKills || 0)
      ).toFixed(1)}`;

    return [
      evalMetric(
        'role_top_costly',
        '손해 데스 억제 (탑 고유)',
        '손해 데스 억제',
        '≤ 1.5회/판',
        apps.map(costly),
        winApps.map(costly),
        lossApps.map(costly),
        (v) => `${v.toFixed(1)}회`,
        (v) => (v <= 1.5 ? 100 + (1.5 - v) * 25 : Math.max(0, 100 - (v - 1.5) * 35)),
        (v) => (v <= 1.5 ? 'pass' : v <= 2.4 ? 'warn' : 'fail'),
        '사이드 라인전 중 교환 이득 없는 손해 데스를 줄여 스노우볼을 차단합니다.'
      ),
      evalMetric(
        'role_top_pressure',
        '사이드 압박 (포탑 철거 · 솔로킬)',
        '사이드 압박',
        '포탑 ≥ 7k · 솔킬 ≥ 1.5',
        apps.map(pressure),
        winApps.map(pressure),
        lossApps.map(pressure),
        (v) => `지수 ${v.toFixed(2)}`,
        (v) => v * 100,
        (v) => (v >= 1.0 ? 'pass' : v >= 0.7 ? 'warn' : 'fail'),
        '탑 라인 주도권을 실제 사이드 포탑 철거 화력(60%)과 1:1 솔로킬 압박(40%)으로 환산한 지표입니다.',
        {
          actual: fmtTopPressure(apps),
          win: winApps.length > 0 ? fmtTopPressure(winApps) : null,
          loss: lossApps.length > 0 ? fmtTopPressure(lossApps) : null,
        }
      ),
    ];
  }

  if (role === 'JUG') {
    const tempo = (a: AppearanceSample) =>
      typeof a.player.jungleCsBefore10Minutes === 'number' &&
      a.player.jungleCsBefore10Minutes > 0
        ? a.player.jungleCsBefore10Minutes
        : 55 + (a.player.xpDiff15 || 0) / 45;
    const dpg = (a: AppearanceSample) => a.player.damagePerGoldRatio || 0;

    return [
      evalMetric(
        'role_jug_tempo',
        '초반 정글링 · 성장 템포',
        '정글 성장 템포',
        '10분 정글CS ≥ 55 (또는 XP차 ≥ 0)',
        apps.map(tempo),
        winApps.map(tempo),
        lossApps.map(tempo),
        (v) => `${v.toFixed(0)}점`,
        (v) => (v / 55) * 100,
        (v) => (v >= 55 ? 'pass' : v >= 47 ? 'warn' : 'fail'),
        '초반 캠프 순환 속도와 15분 경험치 우위를 통한 정글 템포 지표입니다.'
      ),
      evalMetric(
        'role_jug_dpg',
        '골드 대비 교전 화력 (DMG/Gold)',
        '골드당 화력',
        '≥ 0.90',
        apps.map(dpg),
        winApps.map(dpg),
        lossApps.map(dpg),
        (v) => `${v.toFixed(2)}`,
        (v) => (v / 0.9) * 100,
        (v) => (v >= 0.9 ? 'pass' : v >= 0.72 ? 'warn' : 'fail'),
        '정글 획득 골드를 교전 화력으로 효율적으로 전환했는지 측정합니다.'
      ),
    ];
  }

  if (role === 'ADC') {
    const dpg = (a: AppearanceSample) => a.player.damagePerGoldRatio || 0;
    const costly = (a: AppearanceSample) =>
      a.player.costlyDeaths ?? Math.max(0, a.player.totalDeaths - 2);

    return [
      evalMetric(
        'role_adc_dpg',
        '골드 대비 주력 화력 (DMG/Gold)',
        '골드당 화력',
        '≥ 1.25',
        apps.map(dpg),
        winApps.map(dpg),
        lossApps.map(dpg),
        (v) => `${v.toFixed(2)}`,
        (v) => (v / 1.25) * 100,
        (v) => (v >= 1.25 ? 'pass' : v >= 1.0 ? 'warn' : 'fail'),
        '원딜 핵심 임무인 골드당 챔피언 딜량 효율을 기준(1.25)과 비교합니다.'
      ),
      evalMetric(
        'role_adc_costly',
        '손해 데스 억제 (원딜 생존)',
        '손해 데스 억제',
        '≤ 1.5회/판',
        apps.map(costly),
        winApps.map(costly),
        lossApps.map(costly),
        (v) => `${v.toFixed(1)}회`,
        (v) => (v <= 1.5 ? 100 + (1.5 - v) * 25 : Math.max(0, 100 - (v - 1.5) * 35)),
        (v) => (v <= 1.5 ? 'pass' : v <= 2.4 ? 'warn' : 'fail'),
        '교환 이득 없이 무리하게 내준 손해 데스를 억제해 팀 주력 딜러 공백을 차단합니다.'
      ),
    ];
  }

  if (role === 'SUP') {
    const costly = (a: AppearanceSample) =>
      a.player.costlyDeaths ?? Math.max(0, a.player.totalDeaths - 2);
    const wardEco = (a: AppearanceSample) => a.player.wardsPlaced || 0;

    return [
      evalMetric(
        'role_sup_costly',
        '손해 데스 억제 (서폿 고유)',
        '손해 데스 억제',
        '≤ 1.5회/판',
        apps.map(costly),
        winApps.map(costly),
        lossApps.map(costly),
        (v) => `${v.toFixed(1)}회`,
        (v) => (v <= 1.5 ? 100 + (1.5 - v) * 25 : Math.max(0, 100 - (v - 1.5) * 35)),
        (v) => (v <= 1.5 ? 'pass' : v <= 2.5 ? 'warn' : 'fail'),
        '시야 장악과 로밍 과정에서 불필요한 데스로 팀 턴을 잃지 않았는지 봅니다.'
      ),
      evalMetric(
        'role_sup_wards',
        '시야 설치량 (서폿 와드 경제)',
        '와드 설치량',
        '≥ 18개/판',
        apps.map(wardEco),
        winApps.map(wardEco),
        lossApps.map(wardEco),
        (v) => `${v.toFixed(1)}개`,
        (v) => (v / 18) * 100,
        (v) => (v >= 18 ? 'pass' : v >= 13 ? 'warn' : 'fail'),
        '서포터의 기본 와드 설치량을 통해 맵 안전망 공급량을 점검합니다.'
      ),
    ];
  }

  // MID
  const dpg = (a: AppearanceSample) => a.player.damagePerGoldRatio || 0;
  const effDmg = (a: AppearanceSample) => a.player.effectiveDamageRatio ?? 48;

  return [
    evalMetric(
      'role_mid_dpg',
      '골드 대비 화력 (DMG/Gold)',
      '골드당 화력',
      '≥ 1.10',
      apps.map(dpg),
      winApps.map(dpg),
      lossApps.map(dpg),
      (v) => `${v.toFixed(2)}`,
      (v) => (v / 1.1) * 100,
      (v) => (v >= 1.1 ? 'pass' : v >= 0.9 ? 'warn' : 'fail'),
      '획득 골드 대비 챔피언 딜량 효율을 통해 주력 화력 수행을 점검합니다.'
    ),
    evalMetric(
      'role_mid_effdmg',
      '유효 딜 집중도',
      '유효 딜 비율',
      '≥ 50%',
      apps.map(effDmg),
      winApps.map(effDmg),
      lossApps.map(effDmg),
      (v) => `${Math.round(v)}%`,
      (v) => (v / 50) * 100,
      (v) => (v >= 50 ? 'pass' : v >= 40 ? 'warn' : 'fail'),
      '허수 포킹이 아니라 실제 킬·교전 승리로 이어진 유효 딜 비중을 평가합니다.'
    ),
  ];
}

/**
 * Computes role-pure Layer 2 metrics & game-weighted role score (0~30) across all played roles.
 * Never contaminates one role's metrics (e.g. MID DMG/Gold) with another role's games (e.g. SUP).
 */
function buildLayer2RoleScoreAndMetrics(
  apps: AppearanceSample[],
  primaryRole: Role | null
): { roleScore: number; roleMetrics: IndividualLayerMetricRow[] } {
  if (apps.length === 0) return { roleScore: 0, roleMetrics: [] };

  const byRole = new Map<Role, AppearanceSample[]>();
  for (const app of apps) {
    const list = byRole.get(app.player.role) || [];
    list.push(app);
    byRole.set(app.player.role, list);
  }

  const roleGroups = Array.from(byRole.entries()).sort(
    (a, b) => b[1].length - a[1].length
  );

  // Single-role pure path
  if (roleGroups.length === 1) {
    const [singleRole, singleApps] = roleGroups[0];
    const metrics = evaluateLayer2ForSingleRole(singleApps, singleRole);
    const score = clamp(
      Math.round(metrics.reduce((s, m) => s + m.points, 0)),
      0,
      30
    );
    return { roleScore: score, roleMetrics: metrics };
  }

  // Multi-role path (TEAM mode or Individual 'ALL' mode with multiple roles):
  // Score every role group strictly against its OWN role KPIs and compute game-weighted average.
  let weightedScoreSum = 0;
  const evaluatedByRole = new Map<
    Role,
    { apps: AppearanceSample[]; metrics: IndividualLayerMetricRow[]; score: number }
  >();

  for (const [r, groupApps] of roleGroups) {
    const metrics = evaluateLayer2ForSingleRole(groupApps, r);
    const score = clamp(
      metrics.reduce((s, m) => s + m.points, 0),
      0,
      30
    );
    weightedScoreSum += score * groupApps.length;
    evaluatedByRole.set(r, { apps: groupApps, metrics, score });
  }

  const weightedRoleScore = clamp(
    Math.round(weightedScoreSum / apps.length),
    0,
    30
  );

  const displayRole: Role =
    primaryRole && evaluatedByRole.has(primaryRole)
      ? primaryRole
      : roleGroups[0][0];
  const primaryGroup = evaluatedByRole.get(displayRole)!;
  const displayMetrics = primaryGroup.metrics.map((m) => ({
    ...m,
    note: `[${ROLE_LABELS[displayRole]} ${primaryGroup.apps.length}판 순수 실측] ${m.note} (전체 점수는 출전한 ${roleGroups.length}개 포지션별 기준 가중 합산)`,
  }));

  return { roleScore: weightedRoleScore, roleMetrics: displayMetrics };
}

export function buildIndividualThreeLayerScore(
  scopedMatches: AnalyzedMatch[],
  individualKpis: KpiScorecardRow[],
  targetScope: string,
  targetRole: Role | null
): IndividualThreeLayerScore | null {
  const apps = collectAppearances(scopedMatches, targetScope);
  if (apps.length === 0) return null;

  // Layer 1: 4 Common Roll KPIs (40 pts = 4 × 10 pts)
  const commonIds: KpiId[] = [
    'ind_gd_csd_15',
    'ind_cspm',
    'ind_solo_deaths',
    'ind_vspm',
  ];
  const commonMetrics: IndividualLayerMetricRow[] = commonIds
    .map((id) => individualKpis.find((r) => r.id === id))
    .filter((r): r is KpiScorecardRow => Boolean(r))
    .map((r) => ({
      id: r.id,
      layer: 'common',
      label: r.label,
      shortLabel: r.shortLabel,
      actualDisplay: r.actualDisplay,
      baselineDisplay: r.baselineDisplay,
      points: Math.round(baselinePctToPoints(r.baselinePct, 10) * 10) / 10,
      maxPoints: 10,
      baselinePct: r.baselinePct ?? 0,
      status: r.status,
      statusLabel: r.statusLabel,
      winAvgDisplay: r.winAvgDisplay,
      lossAvgDisplay: r.lossAvgDisplay,
      note: r.measurementNote,
    }));

  const commonScore = Math.round(
    commonMetrics.reduce((s, m) => s + m.points, 0)
  );

  // Layer 2: Role-Specific Core KPIs (30 pts, role-pure per game without cross-role leakage)
  const { roleScore, roleMetrics } = buildLayer2RoleScoreAndMetrics(
    apps,
    targetRole
  );

  // Layer 3: Champion Archetype KPIs (30 pts, derived from real evaluateTwoLayerRoleScorecard archetypeDuties)
  const archGroupMap = new Map<
    string,
    { label: string; games: number; scorePcts: number[] }
  >();
  const dutyAggMap = new Map<
    string,
    {
      label: string;
      standardDisplay: string;
      scores: number[];
      winScores: number[];
      lossScores: number[];
      displays: string[];
      notes: string[];
    }
  >();

  for (const app of apps) {
    const sc = evaluateTwoLayerRoleScorecard(
      app.player,
      app.enemy,
      app.match.gameDurationSec
    );
    const archId = sc.archetype?.id || `${app.player.role.toLowerCase()}_default`;
    const archLabel = sc.archetype?.label || `${ROLE_LABELS[app.player.role]} 표준 성향`;
    const archScore40 = sc.archetypeScore ?? 0;
    const archPct = Math.round((archScore40 / 40) * 100);
    const existing = archGroupMap.get(archId) || {
      label: archLabel,
      games: 0,
      scorePcts: [] as number[],
    };
    existing.games += 1;
    existing.scorePcts.push(archPct);
    archGroupMap.set(archId, existing);

    const archDuties = sc.duties.filter((d) => d.tier === 'archetype');
    for (const duty of archDuties) {
      const d = dutyAggMap.get(duty.label) || {
        label: duty.label,
        standardDisplay: duty.standardDisplay,
        scores: [] as number[],
        winScores: [] as number[],
        lossScores: [] as number[],
        displays: [] as string[],
        notes: [] as string[],
      };
      d.scores.push(duty.score); // out of 20
      if (app.match.win) d.winScores.push(duty.score);
      else d.lossScores.push(duty.score);
      d.displays.push(duty.myDisplay);
      d.notes.push(duty.shortDesc);
      dutyAggMap.set(duty.label, d);
    }
  }

  const primaryArchetypes = Array.from(archGroupMap.entries())
    .map(([archetypeId, info]) => ({
      archetypeId,
      label: info.label,
      games: info.games,
      avgScorePct: Math.round(avg(info.scorePcts)),
    }))
    .sort((a, b) => b.games - a.games)
    .slice(0, 3);

  const avgArchPctAll = avg(
    Array.from(archGroupMap.values()).flatMap((g) => g.scorePcts)
  );
  const archetypeScore = clamp(Math.round((avgArchPctAll / 100) * 30), 0, 30);

  const topDuties = Array.from(dutyAggMap.values())
    .sort((a, b) => b.scores.length - a.scores.length)
    .slice(0, 2);

  const perDutyMax = topDuties.length > 0 ? Math.round((30 / topDuties.length) * 10) / 10 : 15;
  const rawDutyPts = topDuties.map((d) =>
    clamp((avg(d.scores) / 20) * perDutyMax, 0, perDutyMax)
  );
  const rawDutySum = rawDutyPts.reduce((s, v) => s + v, 0);
  const scaleFactor = rawDutySum > 0 ? archetypeScore / rawDutySum : 1;

  const archetypeMetrics: IndividualLayerMetricRow[] = topDuties.map((d, idx) => {
    const avgScore20 = avg(d.scores);
    const pct = clamp(Math.round((avgScore20 / 15) * 100), 0, 140);
    const scaledPts = clamp(rawDutyPts[idx] * scaleFactor, 0, perDutyMax);
    const pts = Math.round(scaledPts * 10) / 10;
    const status: KpiStatus =
      avgScore20 >= 15 ? 'pass' : avgScore20 >= 11 ? 'warn' : 'fail';
    return {
      id: `arch_duty_${idx}`,
      layer: 'archetype',
      label: d.label,
      shortLabel: d.label,
      actualDisplay: `평균 ${Math.round((avgScore20 / 20) * 100)}% (${d.scores.length}판)`,
      baselineDisplay: d.standardDisplay,
      points: pts,
      maxPoints: perDutyMax,
      baselinePct: pct,
      status,
      statusLabel: statusToLabel(status),
      winAvgDisplay:
        d.winScores.length > 0 ? `${Math.round((avg(d.winScores) / 20) * 100)}%` : null,
      lossAvgDisplay:
        d.lossScores.length > 0 ? `${Math.round((avg(d.lossScores) / 20) * 100)}%` : null,
      note: d.notes[0] || '챔피언 아키타입 특화 핵심 수행 지표',
    };
  });

  // Guardrail check: >= 2 failed items in Layer 1 (Common) + Layer 2 (Role) caps grade at B
  const coreFailures = [...commonMetrics, ...roleMetrics].filter(
    (m) => m.status === 'fail'
  ).length;
  const gradeCapped = coreFailures >= 2;
  const rawTotal = clamp(commonScore + roleScore + archetypeScore, 0, 100);
  const band = scoreToBand(rawTotal, gradeCapped);

  return {
    totalScore: band.score,
    grade: band.grade,
    statusLabel: band.statusLabel,
    gradeCapped,
    capReason: gradeCapped
      ? `공통·역할 기본 지표 ${coreFailures}개 미달로 Guardrail 발동 (최고 B등급 제한)`
      : null,
    commonScore,
    roleScore,
    archetypeScore,
    primaryArchetypes,
    commonMetrics,
    roleMetrics,
    archetypeMetrics,
  };
}

export function buildPersonalTeamContributionScore(
  scopedMatches: AnalyzedMatch[],
  targetScope: string,
  targetRole: Role | null
): PersonalTeamContributionScore | null {
  const apps = collectAppearances(scopedMatches, targetScope);
  if (apps.length === 0) return null;

  const winApps = apps.filter((a) => a.match.win);
  const lossApps = apps.filter((a) => !a.match.win);

  const distinctRoles = Array.from(new Set(apps.map((a) => a.player.role)));
  const isMixedRoles = distinctRoles.length > 1;
  const singleRole: Role =
    distinctRoles.length === 1 ? distinctRoles[0] : targetRole || 'MID';

  const kpTargetOf = (r: Role) => (r === 'JUG' || r === 'SUP' ? 62 : r === 'TOP' ? 45 : 55);
  const visShareTargetOf = (r: Role) =>
    r === 'SUP' ? 16 : r === 'JUG' ? 13 : r === 'TOP' ? 5 : 7;
  const convTargetOf = (r: Role) =>
    r === 'JUG'
      ? 22000
      : r === 'ADC'
        ? 12000
        : r === 'TOP'
          ? 9000
          : r === 'MID'
            ? 8000
            : 2000;

  // 1. Pre-objective deaths (<= 0.7 / game)
  const preObjAvg = avg(apps.map((a) => a.player.preObjectiveDeaths || 0));
  const preObjPassRate = Math.round(
    (apps.filter((a) => (a.player.preObjectiveDeaths || 0) <= 1).length /
      apps.length) *
      100
  );
  const preObjPct = clamp(
    Math.round(
      preObjAvg <= 0.7
        ? 100 + (0.7 - preObjAvg) * 55
        : Math.max(0, 100 - (preObjAvg - 0.7) * 55)
    ),
    0,
    140
  );
  const preObjStatus: KpiStatus =
    preObjAvg <= 0.7 ? 'pass' : preObjAvg <= 1.3 ? 'warn' : 'fail';

  // 2. Kill Participation (KP) — per-game role-aware
  const kpAvg = avg(apps.map((a) => a.player.killParticipation || 0));
  const kpRatioAvg = avg(
    apps.map((a) => (a.player.killParticipation || 0) / kpTargetOf(a.player.role))
  );
  const kpPassRate = Math.round(
    (apps.filter(
      (a) => (a.player.killParticipation || 0) >= kpTargetOf(a.player.role)
    ).length /
      apps.length) *
      100
  );
  const kpPct = clamp(Math.round(kpRatioAvg * 100), 0, 140);
  const kpStatus: KpiStatus =
    kpRatioAvg >= 1.0 ? 'pass' : kpRatioAvg >= 0.82 ? 'warn' : 'fail';

  // 3. Control Wards + Wards Killed Share — per-game role-aware (calibrated for 5-stack)
  const visShareVal = (a: AppearanceSample) =>
    (a.player.controlWardsBought || 0) + (a.player.wardsKilled || 0);
  const visShareAvg = avg(apps.map(visShareVal));
  const visShareRatioAvg = avg(
    apps.map((a) => visShareVal(a) / visShareTargetOf(a.player.role))
  );
  const visSharePassRate = Math.round(
    (apps.filter((a) => visShareVal(a) >= visShareTargetOf(a.player.role)).length /
      apps.length) *
      100
  );
  const visSharePct = clamp(Math.round(visShareRatioAvg * 100), 0, 140);
  const visShareStatus: KpiStatus =
    visShareRatioAvg >= 1.0
      ? 'pass'
      : visShareRatioAvg >= 0.7
        ? 'warn'
        : 'fail';

  // 4. Objective + Turret Conversion Damage — Riot's damageDealtToObjectives already includes turret damage (no double-counting!)
  const convVal = (a: AppearanceSample) => a.player.damageDealtToObjectives || 0;
  const convAvg = avg(apps.map(convVal));
  const convRatioAvg = avg(
    apps.map((a) => convVal(a) / convTargetOf(a.player.role))
  );
  const convPassRate = Math.round(
    (apps.filter((a) => convVal(a) >= convTargetOf(a.player.role)).length /
      apps.length) *
      100
  );
  const convPct = clamp(Math.round(convRatioAvg * 100), 0, 140);
  const convStatus: KpiStatus =
    convRatioAvg >= 1.0
      ? 'pass'
      : convRatioAvg >= 0.72
        ? 'warn'
        : 'fail';

  // 5. Teamfight Survival Rate (12m+) — sharpened sensitivity around 38%~68% band
  const tfTarget = 58;
  const tfAvg = avg(apps.map((a) => a.player.teamfightSurvivalRate ?? 55));
  const tfPassRate = Math.round(
    (apps.filter((a) => (a.player.teamfightSurvivalRate ?? 55) >= tfTarget)
      .length /
      apps.length) *
      100
  );
  const tfPct = clamp(
    Math.round(
      tfAvg >= tfTarget
        ? 100 + ((tfAvg - tfTarget) / 10) * 40
        : Math.max(0, ((tfAvg - 38) / 20) * 100)
    ),
    0,
    140
  );
  const tfStatus: KpiStatus =
    tfAvg >= tfTarget ? 'pass' : tfAvg >= 50 ? 'warn' : 'fail';

  const makeRow = (
    id: PersonalContribKpiId,
    label: string,
    shortLabel: string,
    baselineDisplay: string,
    actualDisplay: string,
    winAvgDisplay: string | null,
    lossAvgDisplay: string | null,
    baselinePct: number,
    passRatePct: number,
    status: KpiStatus,
    note: string
  ): PersonalTeamContributionRow => {
    let alignedPct = clamp(Math.round(baselinePct), 0, 140);
    if (status === 'pass') alignedPct = Math.max(100, alignedPct);
    else if (status === 'warn') alignedPct = Math.min(99, alignedPct);
    else if (status === 'fail') alignedPct = Math.min(85, alignedPct);
    const pts = Math.round(baselinePctToPoints(alignedPct, 20) * 10) / 10;
    const severityScore =
      (status === 'fail' ? 60 : status === 'warn' ? 30 : 5) +
      Math.max(0, 100 - alignedPct) * 0.4;
    return {
      id,
      label,
      shortLabel,
      baselineDisplay,
      actualDisplay,
      winAvgDisplay,
      lossAvgDisplay,
      points: pts,
      maxPoints: 20,
      baselinePct: alignedPct,
      passRatePct,
      status,
      statusLabel: statusToLabel(status),
      severityScore,
      note,
    };
  };

  const rows: PersonalTeamContributionRow[] = [
    makeRow(
      'contrib_pre_obj_survival',
      '오브젝트 직전 생존 (60초 전 데스 억제)',
      '오브젝트 직전 생존',
      '≤ 0.7회/판',
      `${preObjAvg.toFixed(1)}회/판`,
      winApps.length > 0
        ? `${avg(winApps.map((a) => a.player.preObjectiveDeaths || 0)).toFixed(1)}회`
        : null,
      lossApps.length > 0
        ? `${avg(lossApps.map((a) => a.player.preObjectiveDeaths || 0)).toFixed(1)}회`
        : null,
      preObjPct,
      preObjPassRate,
      preObjStatus,
      '용·전령·바론 60초 전 잘림을 막아 팀이 5:5로 턴을 설계할 수 있게 지킨 지표입니다.'
    ),
    makeRow(
      'contrib_kp_join',
      '팀 교전 · 킬 관여율 (KP)',
      '교전 관여율(KP)',
      isMixedRoles
        ? '포지션별 기준 (탑 45% · 미드/원딜 55% · 정글/서폿 62%)'
        : `${ROLE_LABELS[singleRole]} ≥ ${kpTargetOf(singleRole)}%`,
      isMixedRoles ? `${Math.round(kpAvg)}% (달성률 ${kpPct}%)` : `${Math.round(kpAvg)}%`,
      winApps.length > 0
        ? `${Math.round(avg(winApps.map((a) => a.player.killParticipation || 0)))}%`
        : null,
      lossApps.length > 0
        ? `${Math.round(avg(lossApps.map((a) => a.player.killParticipation || 0)))}%`
        : null,
      kpPct,
      kpPassRate,
      kpStatus,
      '혼자 사이드만 돌지 않고 팀 교전에 실제 합류해 킬·어시스트를 만든 비중입니다.'
    ),
    makeRow(
      'contrib_vision_share',
      '팀 제어와드 · 와드 제거 분담',
      '제어·제거 분담',
      isMixedRoles
        ? '포지션별 기준 (탑 5 · 미드/원딜 7 · 정글 13 · 서폿 16)'
        : `${ROLE_LABELS[singleRole]} ≥ ${visShareTargetOf(singleRole)}회/판`,
      `${visShareAvg.toFixed(1)}회 (제어 ${avg(
        apps.map((a) => a.player.controlWardsBought || 0)
      ).toFixed(1)} · 제거 ${avg(apps.map((a) => a.player.wardsKilled || 0)).toFixed(1)})`,
      winApps.length > 0 ? `${avg(winApps.map(visShareVal)).toFixed(1)}회` : null,
      lossApps.length > 0 ? `${avg(lossApps.map(visShareVal)).toFixed(1)}회` : null,
      visSharePct,
      visSharePassRate,
      visShareStatus,
      '제어와드 구매와 적 와드 제거를 통해 5인 큐 팀 시야 장악 부담을 분담한 기여도입니다.'
    ),
    makeRow(
      'contrib_obj_turret_conv',
      '오브젝트 · 포탑 전환 기여',
      '오브젝트·포탑 전환',
      isMixedRoles
        ? '포지션별 기준 (정글 22k · 원딜 12k · 탑 9k · 미드 8k · 서폿 2k)'
        : `${ROLE_LABELS[singleRole]} ≥ ${fmtK(convTargetOf(singleRole))}`,
      isMixedRoles ? `${fmtK(convAvg)} (달성률 ${convPct}%)` : fmtK(convAvg),
      winApps.length > 0 ? fmtK(avg(winApps.map(convVal))) : null,
      lossApps.length > 0 ? fmtK(avg(lossApps.map(convVal))) : null,
      convPct,
      convPassRate,
      convStatus,
      '개인 성장을 드래곤·바론·포탑 철거 등 팀 승리 목표로 환원한 순수 오브젝트·포탑 화력입니다(포탑 딜 중복 합산 제거).'
    ),
    makeRow(
      'contrib_tf_survival',
      '한타 생존 · 지속 기여 (12분+)',
      '한타 생존율',
      `≥ ${tfTarget}%`,
      `${Math.round(tfAvg)}%`,
      winApps.length > 0
        ? `${Math.round(avg(winApps.map((a) => a.player.teamfightSurvivalRate ?? 55)))}%`
        : null,
      lossApps.length > 0
        ? `${Math.round(avg(lossApps.map((a) => a.player.teamfightSurvivalRate ?? 55)))}%`
        : null,
      tfPct,
      tfPassRate,
      tfStatus,
      '중후반 다수 교전에서 살아남아 후속 오브젝트·포탑 턴까지 이어간 지속 기여율입니다.'
    ),
  ];

  const totalScore = clamp(
    Math.round(rows.reduce((s, r) => s + r.points, 0)),
    0,
    100
  );
  const band = scoreToBand(totalScore);

  return {
    totalScore: band.score,
    grade: band.grade,
    statusLabel: band.statusLabel,
    pass: rows.filter((r) => r.status === 'pass').length,
    warn: rows.filter((r) => r.status === 'warn').length,
    fail: rows.filter((r) => r.status === 'fail').length,
    rows,
  };
}

export const DUAL_AXIS_PASS_CUTOFF = 70;

export function classifyDualAxis70(
  individualScore: number,
  teamOrContribScore: number
): DualAxisPatternId {
  const indGood = individualScore >= DUAL_AXIS_PASS_CUTOFF;
  const teamGood = teamOrContribScore >= DUAL_AXIS_PASS_CUTOFF;
  if (indGood && teamGood) return 'ideal_sync';
  if (indGood && !teamGood) return 'solo_play';
  if (!indGood && teamGood) return 'over_sacrifice';
  return 'both_low';
}

export function buildDualAxisDiagnosis(
  targetLabel: string,
  individual: IndividualThreeLayerScore | null,
  contribution: PersonalTeamContributionScore | null
): DualAxisDiagnosis | null {
  if (!individual || !contribution) return null;

  const indScore = individual.totalScore;
  const contribScore = contribution.totalScore;
  const gapDelta = indScore - contribScore;

  const patternId = classifyDualAxis70(indScore, contribScore);
  let tag: string;
  let headline: string;
  let summary: string;

  if (patternId === 'ideal_sync') {
    tag = '이상적 캐리 · 싱크';
    headline = `개인 토탈(${indScore}점)과 팀 기여(${contribScore}점)가 모두 70점 이상 안정권 — 내 성장이 팀 이득으로 연결 중`;
    summary =
      Math.abs(gapDelta) >= 15
        ? `${targetLabel}의 3계층 개인 수행(공통 ${individual.commonScore} · 역할 ${individual.roleScore} · 성향 ${individual.archetypeScore})과 본인 팀 기여(${contribScore}점)가 모두 70점 기준선을 넘었습니다. 다만 두 축 간 ${Math.abs(gapDelta)}점 편차가 있으므로 ${gapDelta > 0 ? '오브젝트 선합류·턴 환원' : '개인 라인전·CS 체급'}을 미세 조정하면 완성도가 더욱 올라갑니다.`
        : `${targetLabel}의 3계층 개인 수행(공통 ${individual.commonScore} · 역할 ${individual.roleScore} · 성향 ${individual.archetypeScore})과 본인 팀 기여(${contribScore}점)가 균형을 이루고 있습니다. 현재 루틴을 유지하세요.`;
  } else if (patternId === 'solo_play') {
    tag = '개인플레이 경향';
    headline = `개인 토탈(${indScore}점)은 70점 이상이나 본인 팀 기여(${contribScore}점)가 미달 — 턴 환원 필요`;
    summary = `라인전·체급·챔프 본분은 잘 수행했지만, 오브젝트 직전 생존·교전 합류·시야 분담·포탑 전환으로 연결되는 팀 공헌이 70점 기준선에 못 미칩니다. 개인플레이 비중을 줄이고 45초 전 선합류로 체급을 팀 턴에 실어주세요.`;
  } else if (patternId === 'over_sacrifice') {
    tag = '희생 · 과합류 경향';
    headline = `본인 팀 기여(${contribScore}점)는 70점 이상이나 개인 토탈(${indScore}점)이 미달 — 체급 관리 필요`;
    summary = `팀 교전 합류와 시야·오브젝트 기여는 헌신적이지만, 조기 로밍·합류 과정에서 본인 CS·15분 격차·역할 기본기가 70점 아래로 떨어졌습니다. 움직이기 전 본인 웨이브 1턴 정리를 먼저 챙기세요.`;
  } else {
    tag = '기본기 · 기여 동시 교정';
    headline = `개인 토탈(${indScore}점)과 본인 팀 기여(${contribScore}점)가 모두 70점 미만 — 핵심 마지노선부터 복구`;
    summary = `개인 체급 형성(공통 ${individual.commonScore}/40)과 팀 턴 합류(${contribScore}/100)가 동시에 흔들리고 있습니다. 15분 격차 방어·고립 데스 억제·오브젝트 60초 전 생존 3가지부터 단계적으로 회복하세요.`;
  }

  return {
    patternId,
    tag,
    headline,
    summary,
    individualScore: indScore,
    individualGrade: individual.grade,
    individualStatusLabel: individual.statusLabel,
    contributionScore: contribScore,
    contributionGrade: contribution.grade,
    contributionStatusLabel: contribution.statusLabel,
    gapDelta,
  };
}

function makeContributionActionItem(
  row: PersonalTeamContributionRow,
  targetLabel: string,
  rank: 1 | 2 | 3
): TopActionItem {
  const base = {
    rank,
    kpiId: 'team_obj_setup' as KpiId,
    competencyId: 'objective_side' as CompetencyId,
    competencyLabel: '본인 팀 기여',
    pillarId: 'objective' as const,
    currentValue: row.actualDisplay,
    goalValue: row.baselineDisplay,
  };

  switch (row.id) {
    case 'contrib_pre_obj_survival':
      return {
        ...base,
        kpiId: 'ind_solo_deaths',
        competencyId: 'death_control',
        competencyLabel: '팀 기여 · 오브젝트 생존',
        pillarId: 'risk',
        metricKey: 'fatal_deaths' as MetricKey,
        difficulty: 'easy' as DifficultyLevel,
        title: '오브젝트 60초 전 잘림 억제 (팀 턴 보전)',
        situation: `드래곤·유충·바론 생성 60초 전 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
        problem: `오브젝트 직전 데스가 기준(≤ 0.7회)을 넘어, 본인의 잘림 때문에 팀이 4:5로 오브젝트를 내주는 구도가 반복됩니다.`,
        action:
          '오브젝트 타이머 1:10에 즉시 귀환해 템을 정비하고, 0:45부터는 시야가 확보된 아군 본대 라인 안쪽에서만 포지션을 잡으세요.',
      };
    case 'contrib_kp_join':
      return {
        ...base,
        kpiId: 'team_obj_setup',
        competencyId: 'objective_side',
        competencyLabel: '팀 기여 · 교전 합류',
        pillarId: 'objective',
        metricKey: 'early_skirmish_join' as MetricKey,
        difficulty: 'medium' as DifficultyLevel,
        title: '개인플레이 비중 축소 · 오브젝트 45초 전 선합류로 KP 끌어올리기',
        situation: `12~25분 중반 소규모 교전 및 오브젝트 대치 (${targetLabel} 현재 ${row.actualDisplay})`,
        problem: `킬 관여율이 포지션 기준(${row.baselineDisplay})에 미달해, 키워 둔 개인 체급이 팀 교전 화력으로 연결되지 못하고 있습니다.`,
        action:
          '웨이브를 상대 1차~2차 사이까지만 밀어 넣은 뒤 추가 욕심을 멈추고, 오브젝트 45초 전 본대와 합류하는 턴을 고정하세요.',
      };
    case 'contrib_vision_share':
      return {
        ...base,
        kpiId: 'ind_vspm',
        competencyId: 'map_vision',
        competencyLabel: '팀 기여 · 시야 분담',
        pillarId: 'objective',
        metricKey: 'vision_habits' as MetricKey,
        difficulty: 'easy' as DifficultyLevel,
        title: '오브젝트 귀환마다 제어와드 1개 분담 · 적 시야 제거 참여',
        situation: `오브젝트 생성 60초 전 귀환 타이밍 (${targetLabel} 현재 ${row.actualDisplay})`,
        problem: `제어와드 구매와 와드 제거 분담이 기준(${row.baselineDisplay})에 못 미쳐 서폿·정글에 시야 부담이 편중되고 있습니다.`,
        action:
          '코어 직전 귀환을 제외하고 75G 여유가 있으면 제어와드 1개를 챙겨 강가 삼거리·칼날부리 입구에 직접 설치하세요.',
      };
    case 'contrib_obj_turret_conv':
      return {
        ...base,
        kpiId: 'team_kill_obj_conv',
        competencyId: 'objective_side',
        competencyLabel: '팀 기여 · 이득 전환',
        pillarId: 'combat',
        metricKey: 'gold_efficiency_kp' as MetricKey,
        difficulty: 'medium' as DifficultyLevel,
        title: '교전 승리 직후 추격 중단 → 포탑·오브젝트 타격 우선',
        situation: `교전 승리 및 라인 우위 직후 30초 턴 (${targetLabel} 현재 ${row.actualDisplay})`,
        problem: `개인 성장 대비 오브젝트·포탑 누적 딜이 기준(${row.baselineDisplay})보다 낮아, 이긴 싸움이 건물·오브젝트 철거로 덜 이어집니다.`,
        action:
          '킬을 낸 직후 딸피 1명 추격 대신 가장 가까운 포탑·드래곤·바론에 즉시 화력을 집중해 팀 이득을 확정하세요.',
      };
    case 'contrib_tf_survival':
    default:
      return {
        ...base,
        kpiId: 'ind_dmg_per_gold',
        competencyId: 'combat_positioning',
        competencyLabel: '팀 기여 · 한타 지속력',
        pillarId: 'combat',
        metricKey: 'fatal_deaths' as MetricKey,
        difficulty: 'medium' as DifficultyLevel,
        title: '한타 1차 진입 스킬 확인 후 포지셔닝으로 생존율 ≥ 58% 확보',
        situation: `12분 이후 4:4 · 5:5 한타 교전 (${targetLabel} 현재 ${row.actualDisplay})`,
        problem: `한타 생존율이 기준(≥ 58%)에 미달해 교전 초중반 이탈이 잦고, 승리 후에도 후속 오브젝트·포탑 턴에 함께하지 못합니다.`,
        action:
          '상대 핵심 이니시·CC 1개가 빠진 걸 확인한 뒤 진입 각을 열고, 체력 30% 이하에서는 무리한 1:1 교환 대신 한 발 빼서 스킬 쿨을 돌리세요.',
      };
  }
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
  const merged: TopActionItem[] = [];

  if (dualAxis.patternId === 'solo_play' && weakContribs.length > 0) {
    // Prioritize 2 team-contribution actions + 1 individual action
    weakContribs.slice(0, 2).forEach((row) => {
      merged.push(
        makeContributionActionItem(row, targetLabel, (merged.length + 1) as 1 | 2 | 3)
      );
    });
    if (indPool[0] && merged.length < 3) {
      merged.push({ ...indPool[0], rank: (merged.length + 1) as 1 | 2 | 3 });
    }
  } else if (dualAxis.patternId === 'over_sacrifice') {
    // Prioritize 2 individual actions + 1 contribution action
    indPool.slice(0, 2).forEach((act) => {
      merged.push({ ...act, rank: (merged.length + 1) as 1 | 2 | 3 });
    });
    if (weakContribs[0] && merged.length < 3) {
      merged.push(
        makeContributionActionItem(
          weakContribs[0],
          targetLabel,
          (merged.length + 1) as 1 | 2 | 3
        )
      );
    }
  } else {
    // Balanced mix: top 2 individual + top 1 contribution (or fill to 3)
    if (indPool[0]) merged.push({ ...indPool[0], rank: 1 });
    if (weakContribs[0]) {
      merged.push(makeContributionActionItem(weakContribs[0], targetLabel, 2));
    } else if (indPool[1]) {
      merged.push({ ...indPool[1], rank: 2 });
    }
  }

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
