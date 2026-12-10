import { describe, expect, it } from 'vitest';
import {
  computeMemberGrowthProfile,
  computeTeamAnalytics,
  filterMatchesByQueue,
  formatSecToMinSec,
  formatSigned,
  makeMemberKey,
} from '../src/lib/analyticsEngine.ts';
import { FIXED_SQUAD_ROSTER } from '../server/config/roster.ts';
import type { AnalyzedMatch } from '../src/types/analytics.ts';

describe('analyticsEngine modular barrel exports', () => {
  it('formats member keys, timestamps, and signed numbers consistently', () => {
    expect(makeMemberKey('  우유할배 ', '#KR1')).toBe('우유할배#KR1');
    expect(formatSecToMinSec(125)).toBe('2:05');
    expect(formatSecToMinSec(null)).toBe('-');
    expect(formatSigned(150)).toBe('+150');
    expect(formatSigned(-40)).toBe('-40');
    expect(formatSigned(0)).toBe('0');
  });

  it('filters matches by queue and handles empty team analytics gracefully', () => {
    const sample = [
      { queueId: 440, matchedRosterCount: 5 },
      { queueId: 440, matchedRosterCount: 3 },
      { queueId: 420, matchedRosterCount: 2 },
    ] as unknown as AnalyzedMatch[];

    expect(filterMatchesByQueue(sample, 'all')).toHaveLength(3);
    expect(filterMatchesByQueue(sample, 'flex')).toHaveLength(2);
    expect(filterMatchesByQueue(sample, 'five_stack')).toHaveLength(1);

    const summary = computeTeamAnalytics([], FIXED_SQUAD_ROSTER);
    expect(summary.totalMatches).toBe(0);
    expect(summary.memberOrder).toHaveLength(FIXED_SQUAD_ROSTER.length);
  });

  it('keeps radar axes centered near baseline without vision/laning saturation or survivability floor-clamping', () => {
    const targetMember = FIXED_SQUAD_ROSTER[0];
    const match = {
      matchId: 'KR_BASE_1',
      queueId: 440,
      queueLabel: '자유랭크 5:5',
      gameCreation: Date.now(),
      gameDurationSec: 1800,
      win: true,
      ourTeamId: 100,
      matchedRosterCount: 5,
      compTag: '밸런스 조합',
      players: [
        {
          memberKey: targetMember.memberKey,
          isSquadMember: true,
          role: 'MID',
          displayName: targetMember.displayName,
          gameName: targetMember.gameName,
          tagLine: targetMember.tagLine,
          championName: 'Ahri',
          kills: 5,
          deaths: 5,
          assists: 7,
          win: true,
          csDiff10: 0,
          csDiff15: 0,
          goldDiff10: 0,
          goldDiff15: 0,
          xpDiff10: 0,
          xpDiff15: 0,
          turretPlates: 9, // Season 2026 full-game plates should not inflate 15m laning score
          controlWardsBought: 3,
          wardsPlaced: 10,
          wardsKilled: 3,
          visionScore: 26,
          vspm: 0.85,
          trinketSwapSec: 600,
          isolatedDeaths: 2,
          preObjectiveDeaths: 1,
          totalDeaths: 5,
          firstCoreItemName: 'Malignance',
          firstCoreSec: 720,
          goldHoardMinutes: 1,
          goldShare: 21,
          damageShare: 23,
          tankShare: 18,
          damagePerGoldRatio: 0.9,
          killParticipation: 55,
          valueDeaths: 1,
          costlyDeaths: 2,
          effectiveDamageRatio: 48,
          teamfightSurvivalRate: 58,
          damageDealtToTurrets: 3000,
          damageDealtToObjectives: 6000,
          cspm: 6.8,
          timeCCingOthers: 18,
        },
      ],
      deathEvents: [],
      objectiveWindows: [],
      earlySkirmishes: [],
      goldTimeline: [{ minute: 15, teamGoldDiff: 0 }],
      goldDiff15: 0,
      throwPoint: null,
      missedOpportunities: [],
      note: '',
      source: 'riot',
    } as unknown as AnalyzedMatch;

    const summary = computeTeamAnalytics([match], FIXED_SQUAD_ROSTER);
    const profile = computeMemberGrowthProfile(targetMember.memberKey, summary, [match]);
    expect(profile).not.toBeNull();
    const byAxis = Object.fromEntries(profile!.radarAxes.map((a) => [a.axis, a.playerScore]));
    expect(byAxis['시야 기여도']).toBeGreaterThanOrEqual(50);
    expect(byAxis['시야 기여도']).toBeLessThanOrEqual(66);
    expect(byAxis['라인전 주도력']).toBeGreaterThanOrEqual(52);
    expect(byAxis['라인전 주도력']).toBeLessThanOrEqual(64);
    expect(byAxis['생존 · 안정성']).toBeGreaterThanOrEqual(50);
    expect(byAxis['생존 · 안정성']).toBeLessThanOrEqual(66);
  });
});
