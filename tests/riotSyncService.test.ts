import { describe, expect, it, vi } from 'vitest';
import { FIXED_SQUAD_ROSTER, FIXED_TEAM_ID } from '../server/config/roster.ts';
import { createMainDatabase } from '../server/db/mainDb.ts';
import { syncSquadMatches } from '../server/services/riotSyncService.ts';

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
