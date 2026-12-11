import type Database from 'better-sqlite3';
import type { AnalyzedMatch } from '../../../src/types/analytics.ts';
import { FIXED_TEAM_ID } from '../../config/roster.ts';
import { CURRENT_MATCH_SCHEMA_VERSION, db as defaultDb } from '../mainDb.ts';

export interface MatchRow {
  match_id: string;
  payload_json: string;
  note: string;
  source: string;
  schema_version?: number;
}

export interface MatchTimeRow {
  match_id: string;
  game_creation: number;
  game_duration_sec: number;
  payload_json: string;
}

/**
 * Checks whether a stored match payload satisfies the current analysis schema
 * (used as a fallback when schema_version is still legacy 1 from older rows).
 */
export function isMatchPayloadCurrent(parsed: AnalyzedMatch): boolean {
  const hasObjectivePhases =
    !parsed.objectiveWindows ||
    parsed.objectiveWindows.length === 0 ||
    Boolean(parsed.objectiveWindows[0]?.setupPhase);

  return (
    typeof parsed.players?.[0]?.damageDealtToObjectives === 'number' &&
    Array.isArray(parsed.missedOpportunities) &&
    Array.isArray(parsed.enemies) &&
    parsed.enemies.length >= 5 &&
    hasObjectivePhases
  );
}

export function upsertMatches(
  teamId: string,
  matches: AnalyzedMatch[],
  conn: Database.Database = defaultDb
): void {
  if (matches.length === 0) return;

  const stmt = conn.prepare(`
    INSERT INTO matches (
      team_id, match_id, queue_id, game_creation, game_duration_sec,
      win, matched_roster_count, payload_json, note, source, schema_version, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(team_id, match_id) DO UPDATE SET
      queue_id = excluded.queue_id,
      game_creation = excluded.game_creation,
      game_duration_sec = excluded.game_duration_sec,
      win = excluded.win,
      matched_roster_count = excluded.matched_roster_count,
      payload_json = excluded.payload_json,
      source = excluded.source,
      schema_version = excluded.schema_version
  `);

  const now = new Date().toISOString();
  const tx = conn.transaction((items: AnalyzedMatch[]) => {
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
        CURRENT_MATCH_SCHEMA_VERSION,
        now
      );
    }
  });
  tx(matches);
}

export function listMatches(
  options: {
    teamId?: string;
    limit?: number;
    includeNotes?: boolean;
  } = {},
  conn: Database.Database = defaultDb
): AnalyzedMatch[] {
  const teamId = options.teamId ?? FIXED_TEAM_ID;
  const limit = options.limit ?? 100;
  const includeNotes = options.includeNotes ?? true;

  const rows = conn
    .prepare(
      "SELECT match_id, payload_json, note, source FROM matches WHERE team_id = ? AND source != 'sample' AND match_id NOT LIKE 'KR_SAMPLE_%' ORDER BY game_creation DESC LIMIT ?"
    )
    .all(teamId, limit) as MatchRow[];

  return rows.map((row) => {
    const parsed = JSON.parse(row.payload_json) as AnalyzedMatch;
    return {
      ...parsed,
      note: includeNotes ? row.note || parsed.note || '' : '',
      source: 'riot',
    };
  });
}

export function getMatchRow(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): { payload_json: string; note: string } | undefined {
  return conn
    .prepare('SELECT payload_json, note FROM matches WHERE team_id = ? AND match_id = ?')
    .get(teamId, matchId) as { payload_json: string; note: string } | undefined;
}

export function getParsedMatch(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): AnalyzedMatch | null {
  const row = getMatchRow(matchId, teamId, conn);
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.payload_json) as AnalyzedMatch;
    return {
      ...parsed,
      note: row.note || parsed.note || '',
    };
  } catch {
    return null;
  }
}

export function getUpToDateFlexMatchIds(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Set<string> {
  const existingRows = conn
    .prepare(
      "SELECT match_id, payload_json, schema_version FROM matches WHERE team_id = ? AND source = 'riot' AND queue_id = 440"
    )
    .all(teamId) as Array<{ match_id: string; payload_json: string; schema_version: number }>;

  const upToDate = new Set<string>();
  const bumpVersionIds: string[] = [];

  for (const r of existingRows) {
    if (r.schema_version >= CURRENT_MATCH_SCHEMA_VERSION) {
      upToDate.add(r.match_id);
      continue;
    }
    try {
      const parsed = JSON.parse(r.payload_json) as AnalyzedMatch;
      if (isMatchPayloadCurrent(parsed)) {
        upToDate.add(r.match_id);
        bumpVersionIds.push(r.match_id);
      }
    } catch {
      // Re-fetch malformed cache
    }
  }

  // Opportunistically upgrade schema_version for already-valid legacy rows
  if (bumpVersionIds.length > 0 && !conn.readonly) {
    const updateStmt = conn.prepare(
      'UPDATE matches SET schema_version = ? WHERE team_id = ? AND match_id = ?'
    );
    const tx = conn.transaction((ids: string[]) => {
      for (const id of ids) {
        updateStmt.run(CURRENT_MATCH_SCHEMA_VERSION, teamId, id);
      }
    });
    tx(bumpVersionIds);
  }

  return upToDate;
}

export function deleteNonFlexMatches(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare("DELETE FROM matches WHERE team_id = ? AND source = 'riot' AND queue_id != 440")
    .run(teamId);
}

export function updateMatchNote(
  matchId: string,
  note: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): boolean {
  const result = conn
    .prepare('UPDATE matches SET note = ? WHERE team_id = ? AND match_id = ?')
    .run(note, teamId, matchId);
  return result.changes > 0;
}

export function updateMatchPayload(
  matchId: string,
  match: AnalyzedMatch,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare(
      'UPDATE matches SET payload_json = ?, schema_version = ? WHERE team_id = ? AND match_id = ?'
    )
    .run(JSON.stringify(match), CURRENT_MATCH_SCHEMA_VERSION, teamId, matchId);
}

export function listRecentRawMatches(
  limit: number,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Array<{ match_id: string; payload_json: string }> {
  return conn
    .prepare(
      'SELECT match_id, payload_json FROM matches WHERE team_id = ? ORDER BY game_creation DESC LIMIT ?'
    )
    .all(teamId, limit) as Array<{ match_id: string; payload_json: string }>;
}

export function findMatchesInTimeWindow(
  params: {
    teamId?: string;
    minCreation: number;
    maxCreation: number;
    limit?: number;
  },
  conn: Database.Database = defaultDb
): MatchTimeRow[] {
  const teamId = params.teamId ?? FIXED_TEAM_ID;
  const limit = params.limit ?? 10;
  return conn
    .prepare(
      `SELECT match_id, game_creation, game_duration_sec, payload_json
       FROM matches
       WHERE team_id = ? AND game_creation BETWEEN ? AND ?
       ORDER BY game_creation DESC
       LIMIT ?`
    )
    .all(teamId, params.minCreation, params.maxCreation, limit) as MatchTimeRow[];
}

export function getRawMatchTimeline(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): unknown | null {
  const row = conn
    .prepare(
      'SELECT timeline_json FROM match_raw_timelines WHERE team_id = ? AND match_id = ?'
    )
    .get(teamId, matchId) as { timeline_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.timeline_json);
  } catch {
    return null;
  }
}

export function saveRawMatchTimeline(
  matchId: string,
  timeline: unknown,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  const now = new Date().toISOString();
  conn
    .prepare(
      `INSERT INTO match_raw_timelines (match_id, team_id, timeline_json, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(match_id) DO UPDATE SET
         team_id = excluded.team_id,
         timeline_json = excluded.timeline_json,
         created_at = excluded.created_at`
    )
    .run(matchId, teamId, JSON.stringify(timeline), now);
}

