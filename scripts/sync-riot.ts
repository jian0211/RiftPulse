import 'dotenv/config';
import { db } from '../server/db.ts';
import { RiotApiError, syncTeamMatchesFromRiot } from '../server/riotAnalyzer.ts';
import { FIXED_SQUAD_ROSTER } from '../server/roster.ts';
import { getSyncSeasonTimeRange } from '../src/lib/seasons.ts';
import type { AnalyzedMatch, RegionCode, RosterMember } from '../src/types/analytics.ts';

const FIXED_TEAM_ID = 'fixed-squad-6';
const FIXED_TEAM_CODE = 'FIXED-SQUAD-6';
const DEFAULT_TEAM_NAME = '우리 6인 고정팀';

interface TeamRow {
  id: string;
  name: string;
  region: string;
  roster_json: string;
  last_synced_at: string | null;
}

function ensureFixedSquadTeam(): TeamRow {
  const existing = db
    .prepare('SELECT id, name, region, roster_json, last_synced_at FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow | undefined;

  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO teams (
      id, name, invite_code, passcode_hash, passcode_salt,
      region, roster_json, is_demo, last_synced_at, created_at
    ) VALUES (?, ?, ?, '', '', ?, ?, 0, NULL, ?)
  `).run(
    FIXED_TEAM_ID,
    DEFAULT_TEAM_NAME,
    FIXED_TEAM_CODE,
    'kr',
    JSON.stringify(FIXED_SQUAD_ROSTER),
    now
  );

  return db
    .prepare('SELECT id, name, region, roster_json, last_synced_at FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow;
}

function insertMatches(teamId: string, matches: AnalyzedMatch[]) {
  const stmt = db.prepare(`
    INSERT INTO matches (
      team_id, match_id, queue_id, game_creation, game_duration_sec,
      win, matched_roster_count, payload_json, note, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(team_id, match_id) DO UPDATE SET
      queue_id = excluded.queue_id,
      game_creation = excluded.game_creation,
      game_duration_sec = excluded.game_duration_sec,
      win = excluded.win,
      matched_roster_count = excluded.matched_roster_count,
      payload_json = excluded.payload_json,
      source = excluded.source
  `);
  const now = new Date().toISOString();
  const tx = db.transaction((items: AnalyzedMatch[]) => {
    for (const m of items) {
      stmt.run(
        teamId,
        m.matchId,
        m.queueId,
        m.gameCreation,
        m.gameDurationSec,
        m.win ? 1 : 0,
        m.matchedRosterCount,
        JSON.stringify(m),
        m.note || '',
        m.source,
        now
      );
    }
  });
  tx(matches);
}

async function main() {
  const apiKey = process.env.RIOT_API_KEY?.trim();
  if (!apiKey) {
    console.error(
      'RIOT_API_KEY is not set. Add RIOT_API_KEY to GitHub Actions Secrets (Settings -> Secrets and variables -> Actions) or your local .env file.'
    );
    process.exit(1);
  }

  const teamRow = ensureFixedSquadTeam();
  const roster = JSON.parse(teamRow.roster_json) as RosterMember[];
  const region = (teamRow.region as RegionCode) || 'kr';
  const seasonId = process.env.SEASON_ID?.trim() || '2026';
  const seasonRange = getSyncSeasonTimeRange(seasonId);
  const matchCount = Math.min(300, Math.max(5, Number(process.env.MATCH_COUNT || (seasonId === 'recent' ? 20 : 200))));
  const batchLimit = Math.min(35, Math.max(5, Number(process.env.BATCH_LIMIT || 25)));

  const existingRows = db
    .prepare(
      "SELECT match_id, payload_json FROM matches WHERE team_id = ? AND source = 'riot' AND queue_id = 440"
    )
    .all(FIXED_TEAM_ID) as Array<{ match_id: string; payload_json: string }>;

  const existingMatchIds = new Set<string>();
  for (const r of existingRows) {
    try {
      const parsed = JSON.parse(r.payload_json) as AnalyzedMatch;
      const hasObjectivePhases =
        !parsed.objectiveWindows ||
        parsed.objectiveWindows.length === 0 ||
        Boolean(parsed.objectiveWindows[0]?.setupPhase);
      if (
        typeof parsed.players?.[0]?.damageDealtToObjectives === 'number' &&
        Array.isArray(parsed.missedOpportunities) &&
        Array.isArray(parsed.enemies) &&
        parsed.enemies.length >= 5 &&
        hasObjectivePhases
      ) {
        existingMatchIds.add(r.match_id);
      }
    } catch {
      // Re-fetch malformed cache
    }
  }

  console.log(
    `Starting Riot sync for team "${teamRow.name}" (${region}, ${roster.length} members, season=${seasonId} [${seasonRange.label}], matchCount=${matchCount}, batchLimit=${batchLimit}, cached=${existingMatchIds.size})...`
  );

  try {
    const {
      updatedRoster,
      matches,
      candidateCount,
      skippedExistingCount,
      remainingCandidates,
      rateLimitedPartial,
    } = await syncTeamMatchesFromRiot({
      region,
      roster,
      matchCount,
      batchLimit,
      startTimeSec: seasonRange.startTimeSec,
      endTimeSec: seasonRange.endTimeSec,
      existingMatchIds,
      apiKey,
    });

    const now = new Date().toISOString();
    db.prepare('UPDATE teams SET roster_json = ?, last_synced_at = ? WHERE id = ?').run(
      JSON.stringify(updatedRoster),
      now,
      FIXED_TEAM_ID
    );

    db.prepare(
      "DELETE FROM matches WHERE team_id = ? AND source = 'riot' AND queue_id != 440"
    ).run(FIXED_TEAM_ID);

    if (matches.length > 0) {
      insertMatches(FIXED_TEAM_ID, matches);
    }

    // Flush WAL into main database file so git commits a clean snapshot
    db.pragma('wal_checkpoint(TRUNCATE)');

    console.log(
      `Riot sync complete: synced=${matches.length}, candidates=${candidateCount}, skippedExisting=${skippedExistingCount}, remaining=${remainingCandidates}, rateLimitedPartial=${rateLimitedPartial}`
    );
  } catch (err) {
    if (err instanceof RiotApiError) {
      console.error(`Riot API Error (${err.status}, ${err.code || 'UNKNOWN'}): ${err.message}`);
      process.exit(1);
    }
    throw err;
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
