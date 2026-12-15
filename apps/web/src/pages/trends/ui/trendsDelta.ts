import { computeTeamAnalytics } from '../../../entities/team-report/index.ts';
import { computeTeamFourPillarSummary } from '../../../entities/win-pillar/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import type { AnalyzedMatch, RosterMember } from '../../../shared/model/index.ts';

export interface TrendDeltaMetric {
  key: string;
  label: string;
  recentDisplay: string;
  prevDisplay: string;
  deltaDisplay: string;
  status: 'improved' | 'regressed' | 'steady';
  note: string;
}

export interface ProgressComparison {
  recentCount: number;
  prevCount: number;
  metrics: TrendDeltaMetric[];
  improved: TrendDeltaMetric[];
  regressed: TrendDeltaMetric[];
}

function classifyDelta(
  diff: number,
  threshold: number,
  higherIsBetter = true
): 'improved' | 'regressed' | 'steady' {
  const signed = higherIsBetter ? diff : -diff;
  if (signed >= threshold) return 'improved';
  if (signed <= -threshold) return 'regressed';
  return 'steady';
}

export function computeProgressComparison(
  sortedMatches: AnalyzedMatch[],
  roster: RosterMember[]
): ProgressComparison | null {
  if (sortedMatches.length < 4) {
    return null;
  }
  const recentCount = Math.min(10, Math.floor(sortedMatches.length / 2));
  const recentSlice = sortedMatches.slice(0, recentCount);
  const prevSlice = sortedMatches.slice(recentCount);

  const recentSummary = computeTeamAnalytics(recentSlice, roster);
  const prevSummary = computeTeamAnalytics(prevSlice, roster);
  const recentFp = computeTeamFourPillarSummary(recentSlice);
  const prevFp = computeTeamFourPillarSummary(prevSlice);

  const recentNumAdv = recentFp.avgObjNumAdv ?? 0;
  const prevNumAdv = prevFp.avgObjNumAdv ?? 0;
  const numAdvDelta = Number((recentNumAdv - prevNumAdv).toFixed(2));
  const preObjDelta = Number((recentFp.avgPreObjDeaths - prevFp.avgPreObjDeaths).toFixed(1));
  const winRateDelta = recentSummary.winRate - prevSummary.winRate;
  const pillarRateDelta = recentFp.threePlusRate - prevFp.threePlusRate;
  const gd15Delta = recentFp.avgGd15 - prevFp.avgGd15;
  const tfSurvivalDelta = recentFp.avgTfSurvival - prevFp.avgTfSurvival;

  const metrics: TrendDeltaMetric[] = [
    {
      key: 'winRate',
      label: '팀 승률',
      recentDisplay: `${recentSummary.winRate}%`,
      prevDisplay: `${prevSummary.winRate}%`,
      deltaDisplay: `${formatSigned(winRateDelta)}%p`,
      status: classifyDelta(winRateDelta, 5),
      note: `최근 ${recentSlice.length}판 vs 이전 ${prevSlice.length}판`,
    },
    {
      key: 'fourPillarRate',
      label: '4대 기둥 3개↑ 충족률',
      recentDisplay: `${recentFp.threePlusRate}%`,
      prevDisplay: `${prevFp.threePlusRate}%`,
      deltaDisplay: `${formatSigned(pillarRateDelta)}%p`,
      status: classifyDelta(pillarRateDelta, 5),
      note: `평균 ${recentFp.avgPassCount}/4 vs 이전 ${prevFp.avgPassCount}/4 충족`,
    },
    {
      key: 'gd15',
      label: '① 15분 팀 골드 격차',
      recentDisplay: `${formatSigned(recentFp.avgGd15)}G`,
      prevDisplay: `${formatSigned(prevFp.avgGd15)}G`,
      deltaDisplay: `${formatSigned(gd15Delta)}G`,
      status: classifyDelta(gd15Delta, 350),
      note: '초반 기반 · 목표 ≥ 0G',
    },
    {
      key: 'objNumAdv',
      label: '② 오브젝트 합류 인원차',
      recentDisplay: `${formatSigned(recentNumAdv, 2)}명`,
      prevDisplay: `${formatSigned(prevNumAdv, 2)}명`,
      deltaDisplay: `${formatSigned(numAdvDelta, 2)}명`,
      status: classifyDelta(numAdvDelta, 0.2),
      note: `확보율 ${recentSummary.objectiveSecureRate}% (이전 ${prevSummary.objectiveSecureRate}%) · 목표 ≥ 0명`,
    },
    {
      key: 'preObjDeaths',
      label: '③ 오브젝트 직전 데스',
      recentDisplay: `${recentFp.avgPreObjDeaths}회`,
      prevDisplay: `${prevFp.avgPreObjDeaths}회`,
      deltaDisplay: `${formatSigned(preObjDelta, 1)}회`,
      status: classifyDelta(preObjDelta, 0.4, false),
      note: '낮을수록 개선 · 목표 ≤ 4회',
    },
    {
      key: 'tfSurvival',
      label: '④ 팀 한타 생존율',
      recentDisplay: `${recentFp.avgTfSurvival}%`,
      prevDisplay: `${prevFp.avgTfSurvival}%`,
      deltaDisplay: `${formatSigned(tfSurvivalDelta)}%p`,
      status: classifyDelta(tfSurvivalDelta, 3),
      note: '전투 마무리 · 목표 ≥ 58%',
    },
  ];

  return {
    recentCount: recentSlice.length,
    prevCount: prevSlice.length,
    metrics,
    improved: metrics.filter((m) => m.status === 'improved'),
    regressed: metrics.filter((m) => m.status === 'regressed'),
  };
}
