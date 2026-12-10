import { getRiotApiKey } from '../server/config/env.ts';
import { FIXED_TEAM_ID } from '../server/config/roster.ts';
import { closeMainDatabase } from '../server/db/mainDb.ts';
import { ensureFixedSquadTeam, parseRosterJson } from '../server/db/repositories/index.ts';
import { RiotApiError } from '../server/services/riot/index.ts';
import { syncSquadMatches } from '../server/services/riotSyncService.ts';
import { getSyncSeasonTimeRange } from '../src/lib/seasons.ts';

async function main() {
  const apiKey = getRiotApiKey();
  if (!apiKey) {
    console.error(
      'RIOT_API_KEY is not set. Add RIOT_API_KEY to GitHub Actions Secrets (Settings -> Secrets and variables -> Actions) or your local .env file.'
    );
    process.exit(1);
  }

  const teamRow = ensureFixedSquadTeam();
  const roster = parseRosterJson(teamRow.roster_json);
  const seasonId = process.env.SEASON_ID?.trim() || '2026';
  const seasonRange = getSyncSeasonTimeRange(seasonId);
  const matchCount = Math.min(
    300,
    Math.max(5, Number(process.env.MATCH_COUNT || (seasonId === 'recent' ? 20 : 200)))
  );
  const batchLimit = Math.min(35, Math.max(5, Number(process.env.BATCH_LIMIT || 25)));

  console.log(
    `Starting Riot sync for team "${teamRow.name}" (${teamRow.region}, ${roster.length} members, season=${seasonId} [${seasonRange.label}], matchCount=${matchCount}, batchLimit=${batchLimit})...`
  );

  try {
    const result = await syncSquadMatches({
      teamId: FIXED_TEAM_ID,
      seasonId,
      matchCount,
      batchLimit,
      apiKey,
    });

    console.log(
      `Riot sync complete: synced=${result.syncedCount}, candidates=${result.candidateCount}, skippedExisting=${result.skippedExistingCount}, remaining=${result.remainingCandidates}, rateLimitedPartial=${result.rateLimitedPartial}`
    );
  } catch (err) {
    if (err instanceof RiotApiError) {
      console.error(`Riot API Error (${err.status}, ${err.code || 'UNKNOWN'}): ${err.message}`);
      process.exit(1);
    }
    throw err;
  } finally {
    // Flush WAL into main database file and close cleanly so git commits a clean snapshot
    closeMainDatabase();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
