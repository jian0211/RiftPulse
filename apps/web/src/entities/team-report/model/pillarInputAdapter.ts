import {
  computeTeamPillarSummary as computeDomainTeamPillarSummary,
  evaluateMatchFourPillars as evaluateDomainMatchFourPillars,
  type MatchFourPillarsResult,
  type MatchPillarMetrics,
  type TeamFourPillarSummaryResult,
  type WinPillarId,
  type WinPillarMatchInput,
} from '@riftpulse/domain';
import type { AnalyzedMatch } from '../../../shared/model/index.ts';

const NO_DATA_LABEL = '집계 없음';

export interface NormalizedTeamPillarSummary {
  matchCount: number;
  avgPassCount: number;
  threePlusCount: number;
  threePlusRate: number;
  avgEarlyDeaths14m: number;
  avgObjNumAdv: number | null;
  objSecureRate: number;
  avgPreObjDeaths: number;
  avgCostlyDeaths: number;
  avgIsolatedDeaths: number;
  avgTfSurvival: number;
  avgEffDmgRatio: number;
}

function toWinPillarMatchInput(match: AnalyzedMatch): WinPillarMatchInput {
  const goldDiff15 =
    typeof match.goldDiff15 === 'number'
      ? match.goldDiff15
      : (match.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? null);

  return {
    win: Boolean(match.win),
    goldDiff15,
    earlyDeathTimestampsSec: (match.deathEvents ?? []).map((d) => d.timestampSec),
    objectives: (match.objectiveWindows ?? []).map((o) => ({
      securedByUs: o.securedByUs,
      allyNearCount: o.allyNearCount,
      enemyNearCount: o.enemyNearCount,
    })),
    players: (match.players ?? []).map((p) => ({
      role: p.role,
      preObjectiveDeaths: p.preObjectiveDeaths,
      costlyDeaths: p.costlyDeaths,
      isolatedDeaths: p.isolatedDeaths,
      teamfightSurvivalRate: p.teamfightSurvivalRate,
      effectiveDamageRatio: p.effectiveDamageRatio,
      damageDealtToTurrets: p.damageDealtToTurrets,
    })),
  };
}

export function evaluateMatchPillarsForReport(match: AnalyzedMatch): MatchFourPillarsResult {
  return evaluateDomainMatchFourPillars(toWinPillarMatchInput(match));
}

export function computeTeamPillarSummaryForReport(
  matches: AnalyzedMatch[]
): NormalizedTeamPillarSummary {
  const summary: TeamFourPillarSummaryResult = computeDomainTeamPillarSummary(
    matches.map(toWinPillarMatchInput)
  );
  return {
    matchCount: summary.matchCount,
    avgPassCount: summary.avgPassCount,
    threePlusCount: summary.threePlusCount,
    threePlusRate: summary.threePlusRate,
    avgEarlyDeaths14m: summary.avgEarlyDeaths14m,
    avgObjNumAdv: summary.avgObjNumAdv,
    objSecureRate: summary.objSecureRate ?? 0,
    avgPreObjDeaths: summary.avgPreObjDeaths,
    avgCostlyDeaths: summary.avgCostlyDeaths,
    avgIsolatedDeaths: summary.avgIsolatedDeaths,
    avgTfSurvival: summary.avgTfSurvival ?? 0,
    avgEffDmgRatio: summary.avgEffDmgRatio ?? 0,
  };
}

export function formatPillarPrimaryDisplay(id: WinPillarId, m: MatchPillarMetrics): string {
  switch (id) {
    case 'early': {
      if (m.gd15 === null) return NO_DATA_LABEL;
      const rounded = Math.round(m.gd15);
      return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString()}G`;
    }
    case 'objective':
      return m.objWinRate !== null
        ? `${m.objWinRate}% (${m.objSecured}/${m.objTotal})`
        : NO_DATA_LABEL;
    case 'risk':
      return `${m.preObjDeaths}회`;
    case 'combat':
      return m.tfSurvival !== null ? `${m.tfSurvival}%` : NO_DATA_LABEL;
  }
}

export function formatPillarSecondaryDetail(id: WinPillarId, m: MatchPillarMetrics): string {
  switch (id) {
    case 'early':
      return `14분 전 팀 데스 ${m.earlyDeaths14m}회`;
    case 'objective':
      return m.objNumAdv !== null
        ? `평균 합류 인원차 ${m.objNumAdv >= 0 ? '+' : ''}${m.objNumAdv.toFixed(1)}명`
        : '오브젝트 교전 데이터 없음';
    case 'risk':
      return `손해 데스 ${m.costlyDeaths}회 · 고립사 ${m.isolatedDeaths}회`;
    case 'combat':
      return `유효 딜 ${m.effDmgRatio !== null ? `${m.effDmgRatio}%` : NO_DATA_LABEL} · 포탑 딜 ${(m.turretDmg / 1000).toFixed(1)}k`;
  }
}
