import type { KpiStatus } from '@riftpulse/domain';
import type { AnalyzedMatch } from '../../../shared/model/index.ts';
import { PILLAR_SHORT_LABELS } from './crossDiagnosisSpecs.ts';
import { capTeamBaselinePct, evalLeadClosingRow, evalObjSetupRow } from './evalTeamMacroKpis.ts';
import {
  avg,
  clampPct,
  fmtK,
  fmtSigned,
  getMatchConversionStats,
  getMatchGoldDiff15,
  statusToLabel,
} from './kpiMathHelpers.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';
import { buildMissingTeamRows } from './missingKpiRows.ts';

function evalEarlyPlatesRow(
  matches: AnalyzedMatch[],
  wins: AnalyzedMatch[],
  losses: AnalyzedMatch[]
): KpiScorecardRow {
  const turretDmgOf = (m: AnalyzedMatch) =>
    m.players.reduce((sum, p) => sum + (p.damageDealtToTurrets || 0), 0);
  const avgTeamGd15 = avg(matches.map(getMatchGoldDiff15));
  const avgTeamTurretDmg = avg(matches.map(turretDmgOf));
  const earlyPassRate = Math.round(
    (matches.filter((m) => getMatchGoldDiff15(m) >= 1000 && turretDmgOf(m) >= 22000).length /
      matches.length) *
      100
  );
  const status: KpiStatus =
    avgTeamGd15 >= 1000 && avgTeamTurretDmg >= 22000
      ? 'pass'
      : avgTeamGd15 >= 0 || avgTeamTurretDmg >= 18000
        ? 'warn'
        : 'fail';

  const gd15Pct = clampPct(100 + (avgTeamGd15 - 1000) / 35);
  const turretPct = clampPct((avgTeamTurretDmg / 22000) * 100);
  const baselinePct = capTeamBaselinePct(gd15Pct * 0.55 + turretPct * 0.45, status);
  const fmtSlice = (slice: AnalyzedMatch[]) =>
    `${fmtSigned(avg(slice.map(getMatchGoldDiff15)), 'G')} · 포탑 ${fmtK(
      avg(slice.map(turretDmgOf))
    )}`;

  return {
    id: 'team_early_plates',
    group: 'team',
    label: '초반 우위 · 포탑 압박 (15분 골드차 · 포탑 철거)',
    shortLabel: '초반·포탑 압박',
    baselineDisplay: '15분 ≥ +1,000G · 포탑 ≥ 22k',
    positionContext: '15분 팀 골드 격차(55%) + 팀 합산 포탑 철거 화력(45%) 실측',
    actualDisplay: `${fmtSigned(avgTeamGd15, 'G')} · 포탑 ${fmtK(avgTeamTurretDmg)}`,
    winAvgDisplay: wins.length > 0 ? fmtSlice(wins) : null,
    lossAvgDisplay: losses.length > 0 ? fmtSlice(losses) : null,
    passRatePct: earlyPassRate,
    baselinePct,
    status,
    statusLabel: statusToLabel(status),
    severityScore:
      status === 'fail'
        ? Math.min(92, 64 + Math.round(Math.max(0, 1000 - avgTeamGd15) / 100))
        : status === 'warn'
          ? 44
          : 10,
    competencyId: 'laning_wave',
    pillarId: 'early',
    pillarLabel: PILLAR_SHORT_LABELS.early,
    dataQuality: 'direct',
    measurementNote:
      'Riot 타임라인 15분 팀 골드차와 팀 합산 포탑 철거 딜 실측 (최근 패치 과다 집계되는 방패 수치 대체)',
  };
}

function evalKillObjConvRow(matches: AnalyzedMatch[]): KpiScorecardRow {
  const convPerMatch = matches.map((m) => ({ win: m.win, ...getMatchConversionStats(m) }));
  const totalConverted = convPerMatch.reduce((s, x) => s + x.converted, 0);
  const totalMissed = convPerMatch.reduce((s, x) => s + x.missedCount, 0);
  const totalChances = totalConverted + totalMissed;
  const avgMissedPerGame = avg(convPerMatch.map((x) => x.missedCount));

  if (totalChances === 0) {
    return {
      id: 'team_kill_obj_conv',
      group: 'team',
      label: '킬-오브젝트 전환율 (후속 이득 연결)',
      shortLabel: '킬-오브젝트 전환',
      baselineDisplay: '교전 승 후 30초 내 전환 ≥ 65%',
      positionContext: '오브젝트 후속 철거/스노우볼 및 미전환 기회 로그 기준',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'objective_side',
      pillarId: 'combat',
      pillarLabel: PILLAR_SHORT_LABELS.combat,
      dataQuality: 'missing',
      measurementNote: '교전 후 전환 집계 대상 이벤트 없음',
    };
  }

  const convRate = Math.round((totalConverted / totalChances) * 100);
  const calcGroupRate = (arr: typeof convPerMatch) => {
    const c = arr.reduce((s, x) => s + x.converted, 0);
    const t = arr.reduce((s, x) => s + x.totalChances, 0);
    return t > 0 ? `${Math.round((c / t) * 100)}%` : null;
  };
  const status: KpiStatus =
    convRate >= 65 && avgMissedPerGame <= 0.8 ? 'pass' : convRate >= 45 ? 'warn' : 'fail';
  const convPassGames = convPerMatch.filter((x) => x.ratePct !== null && x.ratePct >= 65).length;
  const convEligible = convPerMatch.filter((x) => x.ratePct !== null).length;

  const convOnlyPct = clampPct((convRate / 65) * 100);
  const missOnlyPct = clampPct(
    avgMissedPerGame <= 0.8
      ? 100 + (0.8 - avgMissedPerGame) * 35
      : Math.max(0, 100 - (avgMissedPerGame - 0.8) * 35)
  );

  return {
    id: 'team_kill_obj_conv',
    group: 'team',
    label: '킬-오브젝트 전환율 (후속 이득 연결)',
    shortLabel: '킬-오브젝트 전환',
    baselineDisplay: '전환율 ≥ 65% · 미전환 ≤ 0.8회/판',
    positionContext: `전환 ${totalConverted}회 vs 미전환 기회 ${totalMissed}회 (판당 ${avgMissedPerGame.toFixed(1)}회)`,
    actualDisplay: `${convRate}% (미전환 ${avgMissedPerGame.toFixed(1)}회/판)`,
    winAvgDisplay: calcGroupRate(convPerMatch.filter((x) => x.win)),
    lossAvgDisplay: calcGroupRate(convPerMatch.filter((x) => !x.win)),
    passRatePct: convEligible > 0 ? Math.round((convPassGames / convEligible) * 100) : null,
    baselinePct: capTeamBaselinePct(convOnlyPct * 0.6 + missOnlyPct * 0.4, status),
    status,
    statusLabel: statusToLabel(status),
    severityScore:
      status === 'fail'
        ? Math.min(94, 65 + Math.round((65 - convRate) * 0.7))
        : status === 'warn'
          ? 46
          : 10,
    competencyId: 'objective_side',
    pillarId: 'combat',
    pillarLabel: PILLAR_SHORT_LABELS.combat,
    dataQuality: 'proxy',
    measurementNote: '오브젝트 후속 전환율(60%)과 미전환 기회 빈도(40%) 동시 반영',
  };
}

function evalTeamVspmRow(
  matches: AnalyzedMatch[],
  wins: AnalyzedMatch[],
  losses: AnalyzedMatch[]
): KpiScorecardRow {
  const teamVspmOf = (m: AnalyzedMatch) => m.players.reduce((sum, p) => sum + (p.vspm ?? 0), 0);
  const teamCwOf = (m: AnalyzedMatch) =>
    m.players.reduce((sum, p) => sum + (p.controlWardsBought ?? 0), 0);
  const cwBuyersOf = (m: AnalyzedMatch) =>
    m.players.filter((p) => (p.controlWardsBought ?? 0) >= 1).length;

  const avgTeamVspm = avg(matches.map(teamVspmOf));
  const avgTeamCw = avg(matches.map(teamCwOf));
  const avgCwBuyers = avg(matches.map(cwBuyersOf));
  const passRatePct = Math.round(
    (matches.filter((m) => teamVspmOf(m) >= 6.5 && cwBuyersOf(m) >= 4).length / matches.length) *
      100
  );
  const status: KpiStatus =
    avgTeamVspm >= 6.5 && avgCwBuyers >= 4.0
      ? 'pass'
      : avgTeamVspm >= 5.5 && avgCwBuyers >= 3.0
        ? 'warn'
        : 'fail';
  const vspmPct = clampPct((avgTeamVspm / 6.5) * 100);
  const cwPct = clampPct((avgCwBuyers / 4.0) * 100);

  return {
    id: 'team_vspm',
    group: 'team',
    label: '팀 합산 시야 점수 (팀 VSPM · 제어와드 분담)',
    shortLabel: '팀 합산 시야',
    baselineDisplay: '팀 합산 ≥ 6.5점/분 · 제어와드 ≥ 4인 분담',
    positionContext: `경기당 제어와드 ${avgTeamCw.toFixed(1)}개 · 평균 ${avgCwBuyers.toFixed(1)}/5인 분담`,
    actualDisplay: `${avgTeamVspm.toFixed(2)}점/분 (${avgCwBuyers.toFixed(1)}인 분담)`,
    winAvgDisplay: wins.length > 0 ? `${avg(wins.map(teamVspmOf)).toFixed(2)}/분` : null,
    lossAvgDisplay: losses.length > 0 ? `${avg(losses.map(teamVspmOf)).toFixed(2)}/분` : null,
    passRatePct,
    baselinePct: capTeamBaselinePct(vspmPct * 0.75 + cwPct * 0.25, status),
    status,
    statusLabel: statusToLabel(status),
    severityScore:
      status === 'fail'
        ? Math.min(86, 58 + Math.round((6.5 - avgTeamVspm) * 18))
        : status === 'warn'
          ? 38
          : 10,
    competencyId: 'map_vision',
    pillarId: 'objective',
    pillarLabel: PILLAR_SHORT_LABELS.objective,
    dataQuality: 'direct',
    measurementNote:
      '5인 고정 큐 실측 기준 팀 5인 VSPM 합산(75%)과 제어와드 분담 인원(25%) 병행 판정',
  };
}

export function evaluateTeamKpis(matches: AnalyzedMatch[]): KpiScorecardRow[] {
  if (matches.length === 0) return buildMissingTeamRows();
  const wins = matches.filter((m) => m.win);
  const losses = matches.filter((m) => !m.win);

  return [
    evalEarlyPlatesRow(matches, wins, losses),
    evalObjSetupRow(matches, wins, losses),
    evalKillObjConvRow(matches),
    evalTeamVspmRow(matches, wins, losses),
    evalLeadClosingRow(matches, wins, losses),
  ];
}
