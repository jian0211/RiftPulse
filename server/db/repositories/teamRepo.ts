import type Database from 'better-sqlite3';
import type { RegionCode, RosterMember, TeamInfo } from '../../../src/types/analytics.ts';
import { getRiotApiKey } from '../../config/env.ts';
import {
  DEFAULT_TEAM_NAME,
  FIXED_SQUAD_ROSTER,
  FIXED_TEAM_CODE,
  FIXED_TEAM_ID,
} from '../../config/roster.ts';
import { db as defaultDb } from '../mainDb.ts';

export interface TeamRow {
  id: string;
  name: string;
  invite_code: string;
  region: string;
  roster_json: string;
  last_synced_at: string | null;
  created_at: string;
}

export function stripPrivateRosterFields(roster: RosterMember[]): RosterMember[] {
  return roster.map(({ memberKey, displayName, gameName, tagLine }) => ({
    memberKey,
    displayName,
    gameName,
    tagLine,
  }));
}

export function toTeamInfo(
  row: TeamRow,
  options: {
    ddragonVersion: string;
    stripPuuid?: boolean;
    riotKeyConfigured?: boolean;
  }
): TeamInfo {
  const parsedRoster = parseRosterJson(row.roster_json);
  return {
    id: row.id,
    name: row.name,
    region: (row.region as RegionCode) || 'kr',
    roster: options.stripPuuid ? stripPrivateRosterFields(parsedRoster) : parsedRoster,
    lastSyncedAt: row.last_synced_at,
    riotKeyConfigured:
      options.riotKeyConfigured !== undefined
        ? options.riotKeyConfigured
        : Boolean(getRiotApiKey()),
    ddragonVersion: options.ddragonVersion,
  };
}

export function parseRosterJson(rawJson: string): RosterMember[] {
  try {
    const parsed = JSON.parse(rawJson) as RosterMember[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to fixed roster
  }
  return FIXED_SQUAD_ROSTER;
}

export function sanitizeFixedRoster(
  input: unknown,
  previousRoster: RosterMember[]
): RosterMember[] {
  if (!Array.isArray(input) || input.length === 0) {
    return previousRoster.length > 0 ? previousRoster : FIXED_SQUAD_ROSTER;
  }

  const prevByKey = new Map<string, RosterMember>();
  previousRoster.forEach((m) => prevByKey.set(m.memberKey, m));

  return FIXED_SQUAD_ROSTER.map((base, idx) => {
    const raw = input[idx] as Record<string, unknown> | undefined;
    const prev = previousRoster[idx] || prevByKey.get(base.memberKey) || base;
    if (!raw || typeof raw !== 'object') {
      return prev;
    }

    const gameName =
      String(raw.gameName ?? prev.gameName).trim().slice(0, 24) || prev.gameName;
    const tagLine =
      String(raw.tagLine ?? prev.tagLine)
        .trim()
        .replace(/^#/, '')
        .slice(0, 10) || prev.tagLine;
    const displayName =
      String(raw.displayName ?? gameName).trim().slice(0, 32) || gameName;
    const memberKey = prev.memberKey;
    const riotIdChanged =
      gameName !== prev.gameName || tagLine !== prev.tagLine;

    return {
      memberKey,
      displayName,
      gameName,
      tagLine,
      puuid: riotIdChanged ? undefined : prev.puuid,
    };
  });
}

export function ensureFixedSquadTeam(conn: Database.Database = defaultDb): TeamRow {
  const existing = conn
    .prepare('SELECT id, name, invite_code, region, roster_json, last_synced_at, created_at FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow | undefined;

  if (existing) {
    // Permanently remove legacy sample matches & unused demo team rows
    conn
      .prepare(
        "DELETE FROM matches WHERE team_id = ? AND (source = 'sample' OR match_id LIKE 'KR_SAMPLE_%')"
      )
      .run(FIXED_TEAM_ID);
    conn
      .prepare("DELETE FROM teams WHERE id != ? AND (is_demo = 1 OR invite_code = 'RP-DEMO05')")
      .run(FIXED_TEAM_ID);
    return existing;
  }

  const now = new Date().toISOString();
  conn
    .prepare(`
      INSERT INTO teams (
        id, name, invite_code, passcode_hash, passcode_salt,
        region, roster_json, is_demo, last_synced_at, created_at
      ) VALUES (?, ?, ?, '', '', ?, ?, 0, NULL, ?)
    `)
    .run(
      FIXED_TEAM_ID,
      DEFAULT_TEAM_NAME,
      FIXED_TEAM_CODE,
      'kr',
      JSON.stringify(FIXED_SQUAD_ROSTER),
      now
    );

  return conn
    .prepare('SELECT id, name, invite_code, region, roster_json, last_synced_at, created_at FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow;
}

export function getActiveTeamRoster(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): {
  teamId: string;
  region: RegionCode;
  roster: RosterMember[];
} {
  const row = conn
    .prepare('SELECT id, region, roster_json FROM teams WHERE id = ?')
    .get(teamId) as { id: string; region: string; roster_json: string } | undefined;

  if (!row) {
    return {
      teamId,
      region: 'kr',
      roster: FIXED_SQUAD_ROSTER,
    };
  }

  return {
    teamId: row.id,
    region: (row.region as RegionCode) || 'kr',
    roster: parseRosterJson(row.roster_json),
  };
}

export function updateTeamMetadata(
  params: {
    teamId?: string;
    name: string;
    region: string;
    roster: RosterMember[];
  },
  conn: Database.Database = defaultDb
): void {
  const teamId = params.teamId ?? FIXED_TEAM_ID;
  conn
    .prepare('UPDATE teams SET name = ?, region = ?, roster_json = ? WHERE id = ?')
    .run(params.name, params.region, JSON.stringify(params.roster), teamId);
}

export function updateTeamSyncState(
  params: {
    teamId?: string;
    roster: RosterMember[];
    syncedAt: string;
  },
  conn: Database.Database = defaultDb
): void {
  const teamId = params.teamId ?? FIXED_TEAM_ID;
  conn
    .prepare('UPDATE teams SET roster_json = ?, last_synced_at = ? WHERE id = ?')
    .run(JSON.stringify(params.roster), params.syncedAt, teamId);
}
