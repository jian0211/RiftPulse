import { baselinePctToPoints, type KpiStatus } from '@riftpulse/domain';
import { ROLE_LABELS, type Role } from '../../../shared/model/index.ts';
import type { AppearanceSample, IndividualLayerMetricRow } from './crossDiagnosisTypes.ts';
import { alignPctWithStatus, avg, clamp, fmtK, statusToLabel } from './kpiMathHelpers.ts';

interface Layer2MetricSpec {
  id: string;
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  values: number[];
  winVals: number[];
  lossVals: number[];
  fmt: (v: number) => string;
  calcPct: (v: number) => number;
  calcStatus: (v: number) => KpiStatus;
  note: string;
  customDisplays?: {
    actual?: string;
    win?: string | null;
    loss?: string | null;
  };
}

function buildLayer2Row(spec: Layer2MetricSpec): IndividualLayerMetricRow {
  const cur = avg(spec.values);
  const status = spec.calcStatus(cur);
  const pct = alignPctWithStatus(spec.calcPct(cur), status);
  const custom = spec.customDisplays;
  const winAvgDisplay =
    custom && 'win' in custom
      ? (custom.win ?? null)
      : spec.winVals.length > 0
        ? spec.fmt(avg(spec.winVals))
        : null;
  const lossAvgDisplay =
    custom && 'loss' in custom
      ? (custom.loss ?? null)
      : spec.lossVals.length > 0
        ? spec.fmt(avg(spec.lossVals))
        : null;

  return {
    id: spec.id,
    layer: 'role',
    label: spec.label,
    shortLabel: spec.shortLabel,
    actualDisplay: custom?.actual ?? spec.fmt(cur),
    baselineDisplay: spec.baselineDisplay,
    points: Math.round(baselinePctToPoints(pct, 15) * 10) / 10,
    maxPoints: 15,
    baselinePct: pct,
    status,
    statusLabel: statusToLabel(status),
    winAvgDisplay,
    lossAvgDisplay,
    note: spec.note,
  };
}

const costlyOf = (a: AppearanceSample) =>
  a.player.costlyDeaths ?? Math.max(0, a.player.totalDeaths - 2);
const dpgOf = (a: AppearanceSample) => a.player.damagePerGoldRatio || 0;
const costlyPct = (v: number) =>
  v <= 1.5 ? 100 + (1.5 - v) * 25 : Math.max(0, 100 - (v - 1.5) * 35);

function evalTopLayer2(
  apps: AppearanceSample[],
  winApps: AppearanceSample[],
  lossApps: AppearanceSample[]
): IndividualLayerMetricRow[] {
  const pressure = (a: AppearanceSample) =>
    ((a.player.damageDealtToTurrets || 0) / 7000) * 0.6 + ((a.player.soloKills || 0) / 1.5) * 0.4;
  const fmtTopPressure = (slice: AppearanceSample[]) =>
    `포탑 ${fmtK(avg(slice.map((a) => a.player.damageDealtToTurrets || 0)))} · 솔킬 ${avg(
      slice.map((a) => a.player.soloKills || 0)
    ).toFixed(1)}`;

  return [
    buildLayer2Row({
      id: 'role_top_costly',
      label: '손해 데스 억제 (탑 고유)',
      shortLabel: '손해 데스 억제',
      baselineDisplay: '≤ 1.5회/판',
      values: apps.map(costlyOf),
      winVals: winApps.map(costlyOf),
      lossVals: lossApps.map(costlyOf),
      fmt: (v) => `${v.toFixed(1)}회`,
      calcPct: costlyPct,
      calcStatus: (v) => (v <= 1.5 ? 'pass' : v <= 2.4 ? 'warn' : 'fail'),
      note: '사이드 라인전 중 교환 이득 없는 손해 데스를 줄여 스노우볼을 차단합니다.',
    }),
    buildLayer2Row({
      id: 'role_top_pressure',
      label: '사이드 압박 (포탑 철거 · 솔로킬)',
      shortLabel: '사이드 압박',
      baselineDisplay: '포탑 ≥ 7k · 솔킬 ≥ 1.5',
      values: apps.map(pressure),
      winVals: winApps.map(pressure),
      lossVals: lossApps.map(pressure),
      fmt: (v) => `지수 ${v.toFixed(2)}`,
      calcPct: (v) => v * 100,
      calcStatus: (v) => (v >= 1.0 ? 'pass' : v >= 0.7 ? 'warn' : 'fail'),
      note: '탑 라인 주도권을 실제 사이드 포탑 철거 화력(60%)과 1:1 솔로킬 압박(40%)으로 환산한 지표입니다.',
      customDisplays: {
        actual: fmtTopPressure(apps),
        win: winApps.length > 0 ? fmtTopPressure(winApps) : null,
        loss: lossApps.length > 0 ? fmtTopPressure(lossApps) : null,
      },
    }),
  ];
}

function evalJugLayer2(
  apps: AppearanceSample[],
  winApps: AppearanceSample[],
  lossApps: AppearanceSample[]
): IndividualLayerMetricRow[] {
  const tempo = (a: AppearanceSample) =>
    typeof a.player.jungleCsBefore10Minutes === 'number' && a.player.jungleCsBefore10Minutes > 0
      ? a.player.jungleCsBefore10Minutes
      : 55 + (a.player.xpDiff15 || 0) / 45;

  return [
    buildLayer2Row({
      id: 'role_jug_tempo',
      label: '초반 정글링 · 성장 템포',
      shortLabel: '정글 성장 템포',
      baselineDisplay: '10분 정글CS ≥ 55 (또는 XP차 ≥ 0)',
      values: apps.map(tempo),
      winVals: winApps.map(tempo),
      lossVals: lossApps.map(tempo),
      fmt: (v) => `${v.toFixed(0)}점`,
      calcPct: (v) => (v / 55) * 100,
      calcStatus: (v) => (v >= 55 ? 'pass' : v >= 47 ? 'warn' : 'fail'),
      note: '초반 캠프 순환 속도와 15분 경험치 우위를 통한 정글 템포 지표입니다.',
    }),
    buildLayer2Row({
      id: 'role_jug_dpg',
      label: '골드 대비 교전 화력 (DMG/Gold)',
      shortLabel: '골드당 화력',
      baselineDisplay: '≥ 0.90',
      values: apps.map(dpgOf),
      winVals: winApps.map(dpgOf),
      lossVals: lossApps.map(dpgOf),
      fmt: (v) => `${v.toFixed(2)}`,
      calcPct: (v) => (v / 0.9) * 100,
      calcStatus: (v) => (v >= 0.9 ? 'pass' : v >= 0.72 ? 'warn' : 'fail'),
      note: '정글 획득 골드를 교전 화력으로 효율적으로 전환했는지 측정합니다.',
    }),
  ];
}

function evalAdcLayer2(
  apps: AppearanceSample[],
  winApps: AppearanceSample[],
  lossApps: AppearanceSample[]
): IndividualLayerMetricRow[] {
  return [
    buildLayer2Row({
      id: 'role_adc_dpg',
      label: '골드 대비 주력 화력 (DMG/Gold)',
      shortLabel: '골드당 화력',
      baselineDisplay: '≥ 1.25',
      values: apps.map(dpgOf),
      winVals: winApps.map(dpgOf),
      lossVals: lossApps.map(dpgOf),
      fmt: (v) => `${v.toFixed(2)}`,
      calcPct: (v) => (v / 1.25) * 100,
      calcStatus: (v) => (v >= 1.25 ? 'pass' : v >= 1.0 ? 'warn' : 'fail'),
      note: '원딜 핵심 임무인 골드당 챔피언 딜량 효율을 기준(1.25)과 비교합니다.',
    }),
    buildLayer2Row({
      id: 'role_adc_costly',
      label: '손해 데스 억제 (원딜 생존)',
      shortLabel: '손해 데스 억제',
      baselineDisplay: '≤ 1.5회/판',
      values: apps.map(costlyOf),
      winVals: winApps.map(costlyOf),
      lossVals: lossApps.map(costlyOf),
      fmt: (v) => `${v.toFixed(1)}회`,
      calcPct: costlyPct,
      calcStatus: (v) => (v <= 1.5 ? 'pass' : v <= 2.4 ? 'warn' : 'fail'),
      note: '교환 이득 없이 무리하게 내준 손해 데스를 억제해 팀 주력 딜러 공백을 차단합니다.',
    }),
  ];
}

function evalSupLayer2(
  apps: AppearanceSample[],
  winApps: AppearanceSample[],
  lossApps: AppearanceSample[]
): IndividualLayerMetricRow[] {
  const wardEco = (a: AppearanceSample) => a.player.wardsPlaced || 0;
  return [
    buildLayer2Row({
      id: 'role_sup_costly',
      label: '손해 데스 억제 (서폿 고유)',
      shortLabel: '손해 데스 억제',
      baselineDisplay: '≤ 1.5회/판',
      values: apps.map(costlyOf),
      winVals: winApps.map(costlyOf),
      lossVals: lossApps.map(costlyOf),
      fmt: (v) => `${v.toFixed(1)}회`,
      calcPct: costlyPct,
      calcStatus: (v) => (v <= 1.5 ? 'pass' : v <= 2.5 ? 'warn' : 'fail'),
      note: '시야 장악과 로밍 과정에서 불필요한 데스로 팀 턴을 잃지 않았는지 봅니다.',
    }),
    buildLayer2Row({
      id: 'role_sup_wards',
      label: '시야 설치량 (서폿 와드 경제)',
      shortLabel: '와드 설치량',
      baselineDisplay: '≥ 18개/판',
      values: apps.map(wardEco),
      winVals: winApps.map(wardEco),
      lossVals: lossApps.map(wardEco),
      fmt: (v) => `${v.toFixed(1)}개`,
      calcPct: (v) => (v / 18) * 100,
      calcStatus: (v) => (v >= 18 ? 'pass' : v >= 13 ? 'warn' : 'fail'),
      note: '서포터의 기본 와드 설치량을 통해 맵 안전망 공급량을 점검합니다.',
    }),
  ];
}

function evalMidLayer2(
  apps: AppearanceSample[],
  winApps: AppearanceSample[],
  lossApps: AppearanceSample[]
): IndividualLayerMetricRow[] {
  const effDmg = (a: AppearanceSample) => a.player.effectiveDamageRatio ?? 48;
  return [
    buildLayer2Row({
      id: 'role_mid_dpg',
      label: '골드 대비 화력 (DMG/Gold)',
      shortLabel: '골드당 화력',
      baselineDisplay: '≥ 1.10',
      values: apps.map(dpgOf),
      winVals: winApps.map(dpgOf),
      lossVals: lossApps.map(dpgOf),
      fmt: (v) => `${v.toFixed(2)}`,
      calcPct: (v) => (v / 1.1) * 100,
      calcStatus: (v) => (v >= 1.1 ? 'pass' : v >= 0.9 ? 'warn' : 'fail'),
      note: '획득 골드 대비 챔피언 딜량 효율을 통해 주력 화력 수행을 점검합니다.',
    }),
    buildLayer2Row({
      id: 'role_mid_effdmg',
      label: '유효 딜 집중도',
      shortLabel: '유효 딜 비율',
      baselineDisplay: '≥ 50%',
      values: apps.map(effDmg),
      winVals: winApps.map(effDmg),
      lossVals: lossApps.map(effDmg),
      fmt: (v) => `${Math.round(v)}%`,
      calcPct: (v) => (v / 50) * 100,
      calcStatus: (v) => (v >= 50 ? 'pass' : v >= 40 ? 'warn' : 'fail'),
      note: '허수 포킹이 아니라 실제 킬·교전 승리로 이어진 유효 딜 비중을 평가합니다.',
    }),
  ];
}

function evaluateLayer2ForSingleRole(
  apps: AppearanceSample[],
  role: Role
): IndividualLayerMetricRow[] {
  if (apps.length === 0) return [];
  const winApps = apps.filter((a) => a.match.win);
  const lossApps = apps.filter((a) => !a.match.win);
  switch (role) {
    case 'TOP':
      return evalTopLayer2(apps, winApps, lossApps);
    case 'JUG':
      return evalJugLayer2(apps, winApps, lossApps);
    case 'ADC':
      return evalAdcLayer2(apps, winApps, lossApps);
    case 'SUP':
      return evalSupLayer2(apps, winApps, lossApps);
    case 'MID':
      return evalMidLayer2(apps, winApps, lossApps);
  }
}

export function buildLayer2RoleScoreAndMetrics(
  apps: AppearanceSample[],
  primaryRole: Role | null
): { roleScore: number; roleMetrics: IndividualLayerMetricRow[] } {
  if (apps.length === 0) return { roleScore: 0, roleMetrics: [] };

  const byRole = new Map<Role, AppearanceSample[]>();
  for (const app of apps) {
    const list = byRole.get(app.player.role) ?? [];
    list.push(app);
    byRole.set(app.player.role, list);
  }

  const roleGroups = Array.from(byRole.entries()).sort((a, b) => b[1].length - a[1].length);
  const firstGroup = roleGroups[0];
  if (!firstGroup) return { roleScore: 0, roleMetrics: [] };

  if (roleGroups.length === 1) {
    const [singleRole, singleApps] = firstGroup;
    const metrics = evaluateLayer2ForSingleRole(singleApps, singleRole);
    const score = clamp(Math.round(metrics.reduce((s, m) => s + m.points, 0)), 0, 30);
    return { roleScore: score, roleMetrics: metrics };
  }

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

  const weightedRoleScore = clamp(Math.round(weightedScoreSum / apps.length), 0, 30);
  const displayRole: Role =
    primaryRole && evaluatedByRole.has(primaryRole) ? primaryRole : firstGroup[0];
  const primaryGroup = evaluatedByRole.get(displayRole);
  if (!primaryGroup) return { roleScore: weightedRoleScore, roleMetrics: [] };

  const displayMetrics = primaryGroup.metrics.map((m) => ({
    ...m,
    note: `[${ROLE_LABELS[displayRole]} ${primaryGroup.apps.length}판 순수 실측] ${m.note} (전체 점수는 출전한 ${roleGroups.length}개 포지션별 기준 가중 합산)`,
  }));

  return { roleScore: weightedRoleScore, roleMetrics: displayMetrics };
}
