import { scoreToGradeBand } from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  RosterMember,
  TeamAggregateSummary,
} from '../../../shared/model/index.ts';
import {
  computeChampionPool,
  computeMyArchetypes,
  computeRecentForm,
  computeRoleBreakdown,
} from './championPool.ts';
import { buildMemberEntries, computeQuadrantDistribution } from './domainAdapters.ts';
import { computeMatchupAnalysis } from './matchupAnalysis.ts';
import { computeConditionSplits, computeTeammateSynergies } from './synergyAndSplits.ts';
import { buildEnrichedMatchLogs, computeMemberTraits } from './traitsAndLogs.ts';
import type { MemberProfileComputeOptions, MemberProfileDeepDive } from './types.ts';

export function computeMemberProfileDeepDive(
  memberKey: string,
  matches: AnalyzedMatch[],
  summary: TeamAggregateSummary,
  roster: RosterMember[],
  options?: MemberProfileComputeOptions
): MemberProfileDeepDive | null {
  const player = summary.memberAggregates[memberKey];
  if (!player || player.games === 0) return null;

  const evaluateThreeLayer = options?.evaluateThreeLayer;
  const entries = buildMemberEntries(memberKey, matches, evaluateThreeLayer);
  if (entries.length === 0) return null;

  const totalGames = entries.length;
  const overallThreeLayer = evaluateThreeLayer
    ? evaluateThreeLayer(
        entries.map((e) => e.match),
        memberKey
      )
    : null;
  const avgRoleScore =
    overallThreeLayer?.totalScore ??
    Math.round(entries.reduce((s, e) => s + e.threeLayerScore, 0) / totalGames);
  const overallGrade = overallThreeLayer?.grade ?? scoreToGradeBand(avgRoleScore).grade;

  const recentForm = computeRecentForm(entries);
  const roleBreakdown = computeRoleBreakdown(entries, memberKey, totalGames, evaluateThreeLayer);
  const { championPool, uniqueChampionCount, poolStyleLabel, poolStyleHint } = computeChampionPool(
    entries,
    totalGames
  );
  const myArchetypes = computeMyArchetypes(entries);
  const matchupAnalysis = computeMatchupAnalysis(entries, memberKey);
  const teammateSynergies = computeTeammateSynergies(entries, memberKey, player.winRate, roster);
  const conditionSplits = computeConditionSplits(entries);
  const traits = computeMemberTraits({
    memberKey,
    player,
    summary,
    roleBreakdown,
    sides: conditionSplits.sides,
    weakestArchetype: matchupAnalysis.weakestArchetype,
  });
  const quadrantDistribution = computeQuadrantDistribution(matches, memberKey);
  const enrichedLogs = buildEnrichedMatchLogs(entries);

  return {
    memberKey,
    totalGames,
    avgRoleScore,
    overallGrade,
    uniqueChampionCount,
    poolStyleLabel,
    poolStyleHint,
    mostPlayedChampion: championPool[0]?.championName ?? null,
    traits,
    quadrantDistribution,
    recentForm,
    roleBreakdown,
    championPool,
    myArchetypes,
    matchupAnalysis,
    teammateSynergies,
    conditionSplits,
    enrichedLogs,
  };
}
