import { describe, expect, it, vi } from 'vitest';
import { FIXED_SQUAD_ROSTER, FIXED_TEAM_ID } from '../server/config/roster.ts';
import { createMainDatabase } from '../server/db/mainDb.ts';
import { parseRiotMatchAndTimeline } from '../server/services/riot/timelineAnalyzer.ts';
import { syncSquadMatches } from '../server/services/riotSyncService.ts';
import type { RosterMember } from '../src/types/analytics.ts';

function buildMinimalFlexMatch(puuidsBySlot: string[]) {
  const roles = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  const participants = puuidsBySlot.map((puuid, idx) => {
    const teamId = idx < 5 ? 100 : 200;
    const roleIdx = idx % 5;
    return {
      participantId: idx + 1,
      puuid,
      teamId,
      teamPosition: roles[roleIdx],
      championName: `Champ${idx + 1}`,
      riotIdGameName: `Player${idx + 1}`,
      riotIdTagline: 'KR1',
      win: teamId === 100,
      kills: 2,
      deaths: 2,
      assists: 4,
      totalMinionsKilled: 150,
      neutralMinionsKilled: roleIdx === 1 ? 80 : 4,
      visionScore: 20,
      wardsPlaced: 8,
      wardsKilled: 2,
      visionWardsBoughtInGame: 2,
      goldEarned: 10000,
      totalDamageDealtToChampions: 15000,
      totalDamageTaken: 14000,
      damageDealtToTurrets: 2500,
      damageDealtToObjectives: 4000,
      timeCCingOthers: 15,
      summoner1Id: roleIdx === 1 ? 11 : 4,
      summoner2Id: 4,
      item0: roleIdx === 4 ? 3865 : 0,
    };
  });

  const detail = {
    metadata: { matchId: 'KR_9999999999' },
    info: {
      queueId: 440,
      mapId: 11,
      gameCreation: Date.now(),
      gameDuration: 1500,
      participants,
      teams: [
        { teamId: 100, win: true, bans: [] },
        { teamId: 200, win: false, bans: [] },
      ],
    },
  };

  const timeline = {
    info: {
      frames: [],
    },
  };

  return { detail, timeline };
}

describe('riotSyncService mutex & single source of truth', () => {
  it('coalesces concurrent sync requests for the same team into a single upstream call', async () => {
    const conn = createMainDatabase(':memory:');
    try {
      let releaseSync!: () => void;
      const blocker = new Promise<void>((resolve) => {
        releaseSync = resolve;
      });

      const mockSyncFromRiot = vi.fn(async () => {
        await blocker;
        return {
          updatedRoster: FIXED_SQUAD_ROSTER,
          matches: [],
          candidateCount: 3,
          skippedExistingCount: 3,
          remainingCandidates: 0,
          rateLimitedPartial: false,
        };
      });

      const p1 = syncSquadMatches(
        { teamId: FIXED_TEAM_ID, apiKey: 'RGAPI-test-key' },
        { conn, syncFromRiot: mockSyncFromRiot }
      );
      const p2 = syncSquadMatches(
        { teamId: FIXED_TEAM_ID, apiKey: 'RGAPI-test-key' },
        { conn, syncFromRiot: mockSyncFromRiot }
      );

      releaseSync();
      const [r1, r2] = await Promise.all([p1, p2]);

      expect(mockSyncFromRiot).toHaveBeenCalledTimes(1);
      expect(r1.deduplicated).toBeUndefined();
      expect(r2.deduplicated).toBe(true);
      expect(r2.candidateCount).toBe(3);
    } finally {
      conn.close();
    }
  });
});

describe('parseRiotMatchAndTimeline minimum flex roster threshold (2+)', () => {
  const rosterByPuuid = new Map<string, RosterMember>([
    ['puuid-a', { ...FIXED_SQUAD_ROSTER[0], puuid: 'puuid-a' }],
    ['puuid-b', { ...FIXED_SQUAD_ROSTER[1], puuid: 'puuid-b' }],
  ]);

  it('accepts Ranked Flex matches with 2 roster members on the same team', () => {
    const { detail, timeline } = buildMinimalFlexMatch([
      'puuid-a',
      'puuid-b',
      'guest-3',
      'guest-4',
      'guest-5',
      'enemy-1',
      'enemy-2',
      'enemy-3',
      'enemy-4',
      'enemy-5',
    ]);

    const parsed = parseRiotMatchAndTimeline(detail, timeline, rosterByPuuid);
    expect(parsed).not.toBeNull();
    expect(parsed?.matchedRosterCount).toBe(2);
    expect(parsed?.ourTeamId).toBe(100);
  });

  it('rejects Ranked Flex matches when fewer than 2 roster members are on the same team', () => {
    const { detail, timeline } = buildMinimalFlexMatch([
      'puuid-a',
      'guest-2',
      'guest-3',
      'guest-4',
      'guest-5',
      'puuid-b',
      'enemy-2',
      'enemy-3',
      'enemy-4',
      'enemy-5',
    ]);

    const parsed = parseRiotMatchAndTimeline(detail, timeline, rosterByPuuid);
    expect(parsed).toBeNull();
  });
});
