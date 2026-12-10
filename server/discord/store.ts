import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { AnalyzedMatch } from '../../src/types/analytics.ts';
import { getDefaultLcuAutoRecord } from '../config/env.ts';
import { FIXED_TEAM_ID } from '../config/roster.ts';
import {
  findMatchesInTimeWindow,
  getActiveTeamRoster as getMainActiveTeamRoster,
  getParsedMatch,
} from '../db/repositories/index.ts';
import { syncSquadMatches } from '../services/riotSyncService.ts';
import { discordDb as defaultDiscordDb } from './discordDb.ts';
import type {
  CommsReview,
  DiscordMemberLink,
  VoiceSession,
  VoiceSessionStatus,
  VoiceUtterance,
} from './types.ts';

export const DEFAULT_TEAM_ID = FIXED_TEAM_ID;

export const getActiveTeamRoster = getMainActiveTeamRoster;

interface LinkRow {
  discord_user_id: string;
  team_id: string;
  member_key: string;
  discord_username: string;
  updated_at: string;
}

interface GuildSettingsRow {
  guild_id: string;
  text_channel_id: string | null;
  auto_record_enabled: number;
  updated_at: string;
}

interface SessionRow {
  id: string;
  team_id: string;
  guild_id: string;
  voice_channel_id: string;
  text_channel_id: string;
  started_by_discord_id: string;
  started_at: number;
  ended_at: number | null;
  match_id: string | null;
  status: string;
  created_at: string;
}

interface UtteranceRow {
  id: number;
  session_id: string;
  discord_user_id: string;
  member_key: string | null;
  speaker_name: string;
  started_at: number;
  ended_at: number;
  duration_ms: number;
  game_time_sec: number | null;
  text: string;
  created_at: string;
}

export interface GuildSettings {
  guildId: string;
  textChannelId: string | null;
  autoRecordEnabled: boolean;
  updatedAt: string;
}

function toLink(row: LinkRow): DiscordMemberLink {
  return {
    discordUserId: row.discord_user_id,
    teamId: row.team_id,
    memberKey: row.member_key,
    discordUsername: row.discord_username,
    updatedAt: row.updated_at,
  };
}

function toSession(row: SessionRow): VoiceSession {
  return {
    id: row.id,
    teamId: row.team_id,
    guildId: row.guild_id,
    voiceChannelId: row.voice_channel_id,
    textChannelId: row.text_channel_id,
    startedByDiscordId: row.started_by_discord_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    matchId: row.match_id,
    status: row.status as VoiceSessionStatus,
    createdAt: row.created_at,
  };
}

function toUtterance(row: UtteranceRow): VoiceUtterance {
  return {
    id: row.id,
    sessionId: row.session_id,
    discordUserId: row.discord_user_id,
    memberKey: row.member_key,
    speakerName: row.speaker_name,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationMs: row.duration_ms,
    gameTimeSec: row.game_time_sec,
    text: row.text,
    createdAt: row.created_at,
  };
}

export function getGuildSettings(
  guildId: string,
  conn: Database.Database = defaultDiscordDb
): GuildSettings {
  const row = conn
    .prepare(
      'SELECT guild_id, text_channel_id, auto_record_enabled, updated_at FROM guild_settings WHERE guild_id = ?'
    )
    .get(guildId) as GuildSettingsRow | undefined;

  if (!row) {
    return {
      guildId,
      textChannelId: null,
      autoRecordEnabled: getDefaultLcuAutoRecord(),
      updatedAt: '',
    };
  }

  return {
    guildId: row.guild_id,
    textChannelId: row.text_channel_id,
    autoRecordEnabled: row.auto_record_enabled !== 0,
    updatedAt: row.updated_at,
  };
}

export function upsertGuildSettings(
  guildId: string,
  patch: Partial<{ textChannelId: string | null; autoRecordEnabled: boolean }>,
  conn: Database.Database = defaultDiscordDb
): GuildSettings {
  const current = getGuildSettings(guildId, conn);
  const textChannelId =
    patch.textChannelId !== undefined ? patch.textChannelId : current.textChannelId;
  const autoRecordEnabled =
    patch.autoRecordEnabled !== undefined
      ? patch.autoRecordEnabled
      : current.autoRecordEnabled;
  const now = new Date().toISOString();

  conn
    .prepare(`
      INSERT INTO guild_settings (guild_id, text_channel_id, auto_record_enabled, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(guild_id) DO UPDATE SET
        text_channel_id = excluded.text_channel_id,
        auto_record_enabled = excluded.auto_record_enabled,
        updated_at = excluded.updated_at
    `)
    .run(guildId, textChannelId, autoRecordEnabled ? 1 : 0, now);

  return {
    guildId,
    textChannelId,
    autoRecordEnabled,
    updatedAt: now,
  };
}

export function upsertDiscordMemberLink(
  params: {
    discordUserId: string;
    memberKey: string;
    discordUsername: string;
    teamId?: string;
  },
  conn: Database.Database = defaultDiscordDb
): DiscordMemberLink {
  const teamId = params.teamId ?? DEFAULT_TEAM_ID;
  const now = new Date().toISOString();

  const tx = conn.transaction(() => {
    // Release any previous owner of this member_key slot before assigning the new user
    conn
      .prepare(
        'DELETE FROM discord_member_links WHERE team_id = ? AND member_key = ? AND discord_user_id != ?'
      )
      .run(teamId, params.memberKey, params.discordUserId);

    conn
      .prepare(`
        INSERT INTO discord_member_links (
          discord_user_id, team_id, member_key, discord_username, updated_at
        ) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(discord_user_id) DO UPDATE SET
          team_id = excluded.team_id,
          member_key = excluded.member_key,
          discord_username = excluded.discord_username,
          updated_at = excluded.updated_at
      `)
      .run(params.discordUserId, teamId, params.memberKey, params.discordUsername, now);
  });
  tx();

  return {
    discordUserId: params.discordUserId,
    teamId,
    memberKey: params.memberKey,
    discordUsername: params.discordUsername,
    updatedAt: now,
  };
}

export function listDiscordMemberLinks(
  teamId = DEFAULT_TEAM_ID,
  conn: Database.Database = defaultDiscordDb
): DiscordMemberLink[] {
  const rows = conn
    .prepare(
      'SELECT discord_user_id, team_id, member_key, discord_username, updated_at FROM discord_member_links WHERE team_id = ? ORDER BY updated_at DESC'
    )
    .all(teamId) as LinkRow[];
  return rows.map(toLink);
}

export function getDiscordMemberLink(
  discordUserId: string,
  conn: Database.Database = defaultDiscordDb
): DiscordMemberLink | null {
  const row = conn
    .prepare(
      'SELECT discord_user_id, team_id, member_key, discord_username, updated_at FROM discord_member_links WHERE discord_user_id = ?'
    )
    .get(discordUserId) as LinkRow | undefined;
  return row ? toLink(row) : null;
}

export function getDiscordMemberLinkByMemberKey(
  memberKey: string,
  teamId = DEFAULT_TEAM_ID,
  conn: Database.Database = defaultDiscordDb
): DiscordMemberLink | null {
  const row = conn
    .prepare(
      'SELECT discord_user_id, team_id, member_key, discord_username, updated_at FROM discord_member_links WHERE team_id = ? AND member_key = ?'
    )
    .get(teamId, memberKey) as LinkRow | undefined;
  return row ? toLink(row) : null;
}

export function createVoiceSession(
  params: {
    guildId: string;
    voiceChannelId: string;
    textChannelId: string;
    startedByDiscordId: string;
    teamId?: string;
  },
  conn: Database.Database = defaultDiscordDb
): VoiceSession {
  const id = `vs_${crypto.randomBytes(6).toString('hex')}`;
  const teamId = params.teamId ?? DEFAULT_TEAM_ID;
  const startedAt = Date.now();
  const createdAt = new Date(startedAt).toISOString();

  conn
    .prepare(`
      INSERT INTO voice_sessions (
        id, team_id, guild_id, voice_channel_id, text_channel_id,
        started_by_discord_id, started_at, ended_at, match_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'recording', ?)
    `)
    .run(
      id,
      teamId,
      params.guildId,
      params.voiceChannelId,
      params.textChannelId,
      params.startedByDiscordId,
      startedAt,
      createdAt
    );

  return {
    id,
    teamId,
    guildId: params.guildId,
    voiceChannelId: params.voiceChannelId,
    textChannelId: params.textChannelId,
    startedByDiscordId: params.startedByDiscordId,
    startedAt,
    endedAt: null,
    matchId: null,
    status: 'recording',
    createdAt,
  };
}

export function updateVoiceSession(
  sessionId: string,
  patch: Partial<{
    endedAt: number;
    matchId: string | null;
    status: VoiceSessionStatus;
  }>,
  conn: Database.Database = defaultDiscordDb
): void {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (patch.endedAt !== undefined) {
    sets.push('ended_at = ?');
    values.push(patch.endedAt);
  }
  if (patch.matchId !== undefined) {
    sets.push('match_id = ?');
    values.push(patch.matchId);
  }
  if (patch.status !== undefined) {
    sets.push('status = ?');
    values.push(patch.status);
  }
  if (sets.length === 0) return;

  values.push(sessionId);
  conn.prepare(`UPDATE voice_sessions SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

export function getVoiceSession(
  sessionId: string,
  conn: Database.Database = defaultDiscordDb
): VoiceSession | null {
  const row = conn
    .prepare('SELECT * FROM voice_sessions WHERE id = ?')
    .get(sessionId) as SessionRow | undefined;
  return row ? toSession(row) : null;
}

export function getLatestVoiceSession(
  guildId: string,
  conn: Database.Database = defaultDiscordDb
): VoiceSession | null {
  const row = conn
    .prepare('SELECT * FROM voice_sessions WHERE guild_id = ? ORDER BY started_at DESC LIMIT 1')
    .get(guildId) as SessionRow | undefined;
  return row ? toSession(row) : null;
}

export function insertVoiceUtterances(
  sessionId: string,
  utterances: Array<{
    discordUserId: string;
    memberKey: string | null;
    speakerName: string;
    startedAt: number;
    endedAt: number;
    durationMs: number;
    gameTimeSec?: number | null;
    text: string;
  }>,
  conn: Database.Database = defaultDiscordDb
): void {
  if (utterances.length === 0) return;
  const now = new Date().toISOString();
  const stmt = conn.prepare(`
    INSERT INTO voice_utterances (
      session_id, discord_user_id, member_key, speaker_name,
      started_at, ended_at, duration_ms, game_time_sec, text, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = conn.transaction((items: typeof utterances) => {
    for (const u of items) {
      stmt.run(
        sessionId,
        u.discordUserId,
        u.memberKey,
        u.speakerName,
        u.startedAt,
        u.endedAt,
        u.durationMs,
        u.gameTimeSec ?? null,
        u.text,
        now
      );
    }
  });
  tx(utterances);
}

export function getSessionUtterances(
  sessionId: string,
  conn: Database.Database = defaultDiscordDb
): VoiceUtterance[] {
  const rows = conn
    .prepare('SELECT * FROM voice_utterances WHERE session_id = ? ORDER BY started_at ASC')
    .all(sessionId) as UtteranceRow[];
  return rows.map(toUtterance);
}

export function updateUtterancesGameTime(
  sessionId: string,
  baseGameStartMs: number,
  conn: Database.Database = defaultDiscordDb
): void {
  conn
    .prepare(`
      UPDATE voice_utterances
      SET game_time_sec = MAX(0, CAST(ROUND((started_at - ?) / 1000.0) AS INTEGER))
      WHERE session_id = ?
    `)
    .run(baseGameStartMs, sessionId);
}

export function saveCommsReview(
  review: CommsReview,
  teamId = DEFAULT_TEAM_ID,
  conn: Database.Database = defaultDiscordDb
): void {
  conn
    .prepare(`
      INSERT INTO comms_reviews (session_id, team_id, match_id, review_json, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(session_id) DO UPDATE SET
        match_id = excluded.match_id,
        review_json = excluded.review_json,
        created_at = excluded.created_at
    `)
    .run(review.sessionId, teamId, review.matchId, JSON.stringify(review), review.generatedAt);
}

export function getCommsReview(
  sessionId: string,
  conn: Database.Database = defaultDiscordDb
): CommsReview | null {
  const row = conn
    .prepare('SELECT review_json FROM comms_reviews WHERE session_id = ?')
    .get(sessionId) as { review_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.review_json) as CommsReview;
  } catch {
    return null;
  }
}

/**
 * Delegates directly to the shared riotSyncService (Single Source of Truth with mutex & schema checks).
 */
export async function syncRecentMatchesIfPossible(
  teamId = DEFAULT_TEAM_ID
): Promise<{ syncedCount: number; error?: string }> {
  try {
    const res = await syncSquadMatches({
      teamId,
      matchCount: 5,
      batchLimit: 5,
    });
    return { syncedCount: res.syncedCount };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { syncedCount: 0, error: msg };
  }
}

/**
 * Find the Riot match in SQLite that best overlaps with the voice recording session window.
 */
export function findBestMatchingRiotMatch(session: VoiceSession): AnalyzedMatch | null {
  const sessionStart = session.startedAt;
  const sessionEnd = session.endedAt ?? Date.now();
  // Allow +/- 20 minutes window around session boundaries to account for champ select / late /rec stop
  const minCreation = sessionStart - 20 * 60 * 1000;
  const maxCreation = sessionEnd + 10 * 60 * 1000;

  const rows = findMatchesInTimeWindow({
    teamId: session.teamId,
    minCreation,
    maxCreation,
    limit: 10,
  });

  if (rows.length === 0) return null;

  let bestRow = rows[0];
  let bestScore = -Infinity;

  for (const row of rows) {
    const matchStart = row.game_creation;
    const matchEnd = row.game_creation + row.game_duration_sec * 1000;
    const overlapStart = Math.max(sessionStart, matchStart);
    const overlapEnd = Math.min(sessionEnd, matchEnd);
    const overlapMs = Math.max(0, overlapEnd - overlapStart);

    // Prefer maximum temporal overlap; break ties by closest start timestamp
    const startDeltaPenalty = Math.abs(matchStart - sessionStart) * 0.05;
    const score = overlapMs - startDeltaPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestRow = row;
    }
  }

  try {
    return JSON.parse(bestRow.payload_json) as AnalyzedMatch;
  } catch {
    return null;
  }
}

export function getMatchById(teamId: string, matchId: string): AnalyzedMatch | null {
  return getParsedMatch(matchId, teamId);
}
