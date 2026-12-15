import type { KpiStatus } from '@riftpulse/domain';
import {
  type AnalyzedMatch,
  type PlayerMatchMetrics,
  ROLE_LABELS,
  type Role,
} from '../../../shared/model/index.ts';
import { PILLAR_SHORT_LABELS } from './crossDiagnosisSpecs.ts';
import {
  alignPctWithStatus,
  avg,
  clampPct,
  fmtSigned,
  round2,
  statusToLabel,
} from './kpiMathHelpers.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';

const LANER_ROLES: Role[] = ['TOP', 'MID', 'ADC'];

export interface MatchPlayerEntry {
  match: AnalyzedMatch;
  players: PlayerMatchMetrics[];
}

export interface IndividualEvalCtx {
  isTeam: boolean;
  targetRole: Role | null;
  isMixedIndividualRoles: boolean;
  matchEntries: MatchPlayerEntry[];
  winEntries: MatchPlayerEntry[];
  lossEntries: MatchPlayerEntry[];
}

function evalGdCsdPlayer(p: PlayerMatchMetrics): KpiStatus {
  if (p.role === 'SUP') {
    if (p.goldDiff15 >= 0) return 'pass';
    return p.goldDiff15 >= -300 ? 'warn' : 'fail';
  }
  if (p.goldDiff15 >= 0 && p.csDiff15 >= 0) return 'pass';
  return p.goldDiff15 >= -300 && p.csDiff15 >= -10 ? 'warn' : 'fail';
}

function resolveGdStatus(isSupOnly: boolean, avgGd15: number, avgCsd15: number): KpiStatus {
  if (isSupOnly) {
    if (avgGd15 >= 0) return 'pass';
    return avgGd15 >= -300 ? 'warn' : 'fail';
  }
  if (avgGd15 >= 0 && avgCsd15 >= 0) return 'pass';
  return avgGd15 >= -300 && avgCsd15 >= -10 ? 'warn' : 'fail';
}

function resolveGdContext(ctx: IndividualEvalCtx, isSupOnly: boolean): string {
  if (ctx.isTeam) return '탑·정글·미드·원딜 평균 (서폿 CS 제외)';
  if (isSupOnly) return '서포터 특성상 15분 골드차 중심 탄력 판정';
  if (ctx.isMixedIndividualRoles) return '포지션별 탄력 적용 (서폿 판 CS 격차 제외)';
  return `${ctx.targetRole ? ROLE_LABELS[ctx.targetRole] : '개인'} 15분 맞라인 격차`;
}

export function evalGdCsdRow(ctx: IndividualEvalCtx): KpiScorecardRow {
  const pickPool = (entries: MatchPlayerEntry[]) =>
    entries.flatMap((e) => {
      if (!ctx.isTeam) return e.players;
      const laners = e.players.filter((p) => p.role !== 'SUP');
      return laners.length > 0 ? laners : e.players;
    });

  const allGd = pickPool(ctx.matchEntries);
  const winGd = pickPool(ctx.winEntries);
  const lossGd = pickPool(ctx.lossEntries);
  const nonSupAll = allGd.filter((p) => p.role !== 'SUP');
  const isSupOnly = !ctx.isTeam && nonSupAll.length === 0;

  const avgGd15 = avg(allGd.map((p) => p.goldDiff15));
  const avgCsd15 = avg((nonSupAll.length > 0 ? nonSupAll : allGd).map((p) => p.csDiff15));
  const gdPassRate = Math.round(
    (allGd.filter((p) => evalGdCsdPlayer(p) === 'pass').length / Math.max(1, allGd.length)) * 100
  );
  const gdStatus = resolveGdStatus(isSupOnly, avgGd15, avgCsd15);

  const gdOnlyPct = clampPct(100 + avgGd15 / 15);
  const csdOnlyPct = clampPct(100 + avgCsd15 * 2.5);
  let gdBaselinePct = isSupOnly
    ? gdOnlyPct
    : Math.min(gdOnlyPct, Math.round((gdOnlyPct + csdOnlyPct) / 2));
  if (gdStatus === 'fail') gdBaselinePct = Math.min(gdBaselinePct, 85);
  else if (gdStatus === 'warn') gdBaselinePct = Math.min(gdBaselinePct, 96);

  const fmtSlice = (slice: PlayerMatchMetrics[]) => {
    const g = avg(slice.map((p) => p.goldDiff15));
    if (isSupOnly) return fmtSigned(g, 'G');
    const nonSup = slice.filter((p) => p.role !== 'SUP');
    const c = avg((nonSup.length > 0 ? nonSup : slice).map((p) => p.csDiff15));
    return `${fmtSigned(g, 'G')} / ${fmtSigned(c, 'CS', 1)}`;
  };

  return {
    id: 'ind_gd_csd_15',
    group: 'individual',
    label: '15분 격차 (GD@15 / CSD@15)',
    shortLabel: '15분 격차',
    baselineDisplay: isSupOnly ? 'GD ≥ 0G (방어 -300G)' : '≥ 0G / 0CS (불리 상성 -300G / -10CS)',
    positionContext: resolveGdContext(ctx, isSupOnly),
    actualDisplay: isSupOnly
      ? `${fmtSigned(avgGd15, 'G')} (CS ${fmtSigned(avgCsd15)})`
      : `${fmtSigned(avgGd15, 'G')} / ${fmtSigned(avgCsd15, 'CS', 1)}`,
    winAvgDisplay: winGd.length > 0 ? fmtSlice(winGd) : null,
    lossAvgDisplay: lossGd.length > 0 ? fmtSlice(lossGd) : null,
    passRatePct: gdPassRate,
    baselinePct: gdBaselinePct,
    status: gdStatus,
    statusLabel: statusToLabel(gdStatus),
    severityScore:
      gdStatus === 'fail'
        ? Math.min(98, 68 + Math.round(Math.max(0, -avgGd15) / 45 + Math.max(0, -avgCsd15)))
        : gdStatus === 'warn'
          ? 48
          : 12,
    competencyId: 'laning_wave',
    pillarId: 'early',
    pillarLabel: PILLAR_SHORT_LABELS.early,
    dataQuality: 'direct',
    measurementNote: 'Riot Timeline 15분 스냅샷 맞라인 실측',
  };
}

function buildEmptyCspmRow(isSupOnlyCs: boolean): KpiScorecardRow {
  return {
    id: 'ind_cspm',
    group: 'individual',
    label: '분당 CS (CS/min)',
    shortLabel: '분당 CS',
    baselineDisplay: isSupOnlyCs ? '서포터 면제 (라이너 ≥ 6.5~7.0)' : '라이너 평균 ≥ 6.5 ~ 7.0',
    positionContext: isSupOnlyCs ? '서포터는 라인 CS 수급 의무 면제' : '라이너(탑·미드·원딜) 기준',
    actualDisplay: isSupOnlyCs ? '면제' : '누락',
    winAvgDisplay: null,
    lossAvgDisplay: null,
    passRatePct: null,
    baselinePct: isSupOnlyCs ? 100 : null,
    status: isSupOnlyCs ? 'pass' : 'missing',
    statusLabel: isSupOnlyCs ? '충족' : '누락',
    severityScore: isSupOnlyCs ? 10 : 0,
    competencyId: 'laning_wave',
    pillarId: 'early',
    pillarLabel: PILLAR_SHORT_LABELS.early,
    dataQuality: isSupOnlyCs ? 'direct' : 'missing',
    measurementNote: isSupOnlyCs
      ? '서포터 포지션은 CS 수급 의무 면제'
      : '표본 내 분당 CS 필드 미포함',
  };
}

function resolveCspmMeta(
  ctx: IndividualEvalCtx,
  isSupOnlyCs: boolean,
  isJugOnlyCs: boolean,
  count: number
): { baselineDisplay: string; positionContext: string } {
  if (isSupOnlyCs) {
    return {
      baselineDisplay: '서포터 면제 (라이너 ≥ 6.5~7.0)',
      positionContext: '서포터는 라인 CS 수급 의무 면제 (참고 표기)',
    };
  }
  if (isJugOnlyCs) {
    return {
      baselineDisplay: '정글 탄력 ≥ 5.8 (라이너 ≥ 6.5~7.0)',
      positionContext: '정글 캠프 수급 특성 반영 탄력 기준',
    };
  }
  if (ctx.isMixedIndividualRoles) {
    return {
      baselineDisplay: '포지션별 탄력 (라이너 ≥ 6.5 · 정글 ≥ 5.8 · 서폿 면제)',
      positionContext: `비서폿 ${count}판 포지션별 기준 적용`,
    };
  }
  return {
    baselineDisplay: '라이너 ≥ 6.5 ~ 7.0',
    positionContext: ctx.isTeam
      ? '라이너 3포지션(탑·미드·원딜) 실측 평균'
      : `${ctx.targetRole ? ROLE_LABELS[ctx.targetRole] : '라이너'} 수급 효율`,
  };
}

function resolveCspmStatus(params: {
  isSupOnlyCs: boolean;
  isMixed: boolean;
  avgCsRatio: number;
  avgCspm: number;
  passThresh: number;
  warnThresh: number;
}): KpiStatus {
  if (params.isSupOnlyCs) return 'pass';
  if (params.isMixed) {
    if (params.avgCsRatio >= 1.0) return 'pass';
    return params.avgCsRatio >= 0.89 ? 'warn' : 'fail';
  }
  if (params.avgCspm >= params.passThresh) return 'pass';
  return params.avgCspm >= params.warnThresh ? 'warn' : 'fail';
}

function pickCspmPool(ctx: IndividualEvalCtx, entries: MatchPlayerEntry[]): PlayerMatchMetrics[] {
  return entries
    .flatMap((e) => {
      if (ctx.isTeam) return e.players.filter((p) => LANER_ROLES.includes(p.role));
      if (ctx.isMixedIndividualRoles) return e.players.filter((p) => p.role !== 'SUP');
      return e.players;
    })
    .filter((p) => typeof p.cspm === 'number' && Number.isFinite(p.cspm));
}

function fmtCspmSlice(players: PlayerMatchMetrics[]): string | null {
  if (players.length === 0) return null;
  return `${round2(avg(players.map((p) => p.cspm ?? 0))).toFixed(2)}/분`;
}

export function evalCspmRow(ctx: IndividualEvalCtx): KpiScorecardRow {
  const cspmThreshOf = (role: Role) => (role === 'JUG' ? 5.8 : 6.5);
  const allCs = pickCspmPool(ctx, ctx.matchEntries);
  const isSupOnlyCs = !ctx.isTeam && !ctx.isMixedIndividualRoles && ctx.targetRole === 'SUP';
  const isJugOnlyCs = !ctx.isTeam && !ctx.isMixedIndividualRoles && ctx.targetRole === 'JUG';

  if (allCs.length === 0) return buildEmptyCspmRow(isSupOnlyCs);

  const passThresh = isJugOnlyCs ? 5.8 : isSupOnlyCs ? 1.0 : 6.5;
  const warnThresh = isJugOnlyCs ? 5.2 : isSupOnlyCs ? 0.7 : 5.8;
  const avgCspm = avg(allCs.map((p) => p.cspm ?? 0));
  const avgCsRatio = ctx.isMixedIndividualRoles
    ? avg(allCs.map((p) => (p.cspm ?? 0) / cspmThreshOf(p.role)))
    : avgCspm / Math.max(0.1, passThresh);
  const csPassRate = Math.round(
    (allCs.filter((p) => (p.cspm ?? 0) >= cspmThreshOf(p.role)).length / allCs.length) * 100
  );
  const csStatus = resolveCspmStatus({
    isSupOnlyCs,
    isMixed: ctx.isMixedIndividualRoles,
    avgCsRatio,
    avgCspm,
    passThresh,
    warnThresh,
  });
  const meta = resolveCspmMeta(ctx, isSupOnlyCs, isJugOnlyCs, allCs.length);
  const severityScore =
    csStatus === 'fail'
      ? Math.min(92, 62 + Math.round(Math.max(0, 1 - avgCsRatio) * 100))
      : csStatus === 'warn'
        ? 44
        : 10;

  return {
    id: 'ind_cspm',
    group: 'individual',
    label: '분당 CS (CS/min)',
    shortLabel: '분당 CS',
    baselineDisplay: meta.baselineDisplay,
    positionContext: meta.positionContext,
    actualDisplay: `${round2(avgCspm).toFixed(2)}/분`,
    winAvgDisplay: fmtCspmSlice(pickCspmPool(ctx, ctx.winEntries)),
    lossAvgDisplay: fmtCspmSlice(pickCspmPool(ctx, ctx.lossEntries)),
    passRatePct: isSupOnlyCs ? null : csPassRate,
    baselinePct: isSupOnlyCs ? 100 : alignPctWithStatus(avgCsRatio * 100, csStatus),
    status: csStatus,
    statusLabel: statusToLabel(csStatus),
    severityScore,
    competencyId: 'laning_wave',
    pillarId: 'early',
    pillarLabel: PILLAR_SHORT_LABELS.early,
    dataQuality: 'direct',
    measurementNote: '전체 경기 시간 대비 미니언·중립 몬스터 CS/분 실측',
  };
}
