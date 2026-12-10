import { describe, expect, it } from 'vitest';
import { buildStaticSnapshot } from '../scripts/export-snapshot.ts';
import { FIXED_SQUAD_ROSTER, FIXED_TEAM_ID } from '../server/config/roster.ts';
import { createMainDatabase } from '../server/db/mainDb.ts';
import {
  ensureFixedSquadTeam,
  saveCoachMessagePair,
  updateTeamSyncState,
  upsertMatches,
} from '../server/db/repositories/index.ts';
import type { AnalyzedMatch } from '../src/types/analytics.ts';

function makeDummyMatch(): AnalyzedMatch {
  return {
    matchId: 'KR_9999999999',
    queueId: 440,
    queueLabel: '자유랭크 5:5',
    gameCreation: Date.now() - 1_800_000,
    gameDurationSec: 1800,
    win: true,
    ourTeamId: 100,
    matchedRosterCount: 5,
    compTag: '밸런스 · 오브젝트 조합',
    goldDiff10: 500,
    goldDiff15: 1200,
    goldTimeline: [],
    players: [],
    enemies: [],
    objectiveWindows: [],
    deathEvents: [],
    missedOpportunities: [],
    note: '우리 팀 내부 비공개 메모입니다',
    source: 'riot',
  } as unknown as AnalyzedMatch;
}

describe('buildStaticSnapshot privacy & DTO filtering', () => {
  it('strips puuid and excludes coach_messages and match notes by default', () => {
    const conn = createMainDatabase(':memory:');
    try {
      ensureFixedSquadTeam(conn);
      const rosterWithPuuids = FIXED_SQUAD_ROSTER.map((m, i) => ({
        ...m,
        puuid: `secret-puuid-value-${i}`,
      }));
      updateTeamSyncState(
        {
          teamId: FIXED_TEAM_ID,
          roster: rosterWithPuuids,
          syncedAt: new Date().toISOString(),
        },
        conn
      );
      upsertMatches(FIXED_TEAM_ID, [makeDummyMatch()], conn);
      saveCoachMessagePair(
        {
          id: 'u1',
          role: 'user',
          content: '민감한 팀 내부 채팅',
          matchCount: 1,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'c1',
          role: 'coach',
          content: '코치 응답',
          matchCount: 1,
          createdAt: new Date().toISOString(),
        },
        FIXED_TEAM_ID,
        conn
      );

      const publicSnap = buildStaticSnapshot(conn, {
        ddragonVersion: '16.2.1',
        includePrivateFields: false,
      });

      const serialized = JSON.stringify(publicSnap);
      expect(serialized).not.toContain('secret-puuid-value');
      expect(publicSnap.workspace.team.roster.every((r) => r.puuid === undefined)).toBe(true);
      expect(publicSnap.workspace.matches[0].note).toBe('');
      expect(publicSnap.coachState.messages).toHaveLength(0);

      // Explicit opt-in includes notes and chat while still stripping puuid
      const optInSnap = buildStaticSnapshot(conn, {
        ddragonVersion: '16.2.1',
        includePrivateFields: true,
      });
      expect(optInSnap.workspace.team.roster.every((r) => r.puuid === undefined)).toBe(true);
      expect(optInSnap.workspace.matches[0].note).toBe('우리 팀 내부 비공개 메모입니다');
      expect(optInSnap.coachState.messages).toHaveLength(2);
    } finally {
      conn.close();
    }
  });

  it('gracefully returns empty maps when newer AI cache tables do not exist yet', () => {
    const conn = createMainDatabase(':memory:');
    try {
      ensureFixedSquadTeam(conn);
      conn.exec('DROP TABLE match_story_feedbacks');
      conn.exec('DROP TABLE match_deep_reviews');
      conn.exec('DROP TABLE match_comp_analyses');

      const snap = buildStaticSnapshot(conn, {
        ddragonVersion: '16.2.1',
        includePrivateFields: false,
      });

      expect(snap.storyFeedbacks).toEqual({});
      expect(snap.deepReviews).toEqual({});
      expect(snap.compAnalyses).toEqual({});
    } finally {
      conn.close();
    }
  });
});
