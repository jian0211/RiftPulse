import crypto from 'crypto';
import { db } from '../db.ts';
import { discordDb } from './discordDb.ts';
import { FIXED_SQUAD_ROSTER } from '../roster.ts';
import { syncTeamMatchesFromRiot } from '../riotAnalyzer.ts';
import type { AnalyzedMatch, RegionCode, RosterMember } from '../../src/types/analytics.ts';
import type {
  CommsReview,
  DiscordMemberLink,
  VoiceSession,
  VoiceSessionStatus,
  VoiceUtterance,
} from './types.ts';

export const DEFAULT_TEAM_ID = 'fixed-squad-6';

interface LinkRow {
  discord_user_id: string;
  team_id: string;
  member_key: string;
  discord_username: string;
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

interface TeamRow {
  id: string;
  region: string;
  roster_json: string;
}

interface MatchRow {
  match_id: string;
  game_creation: number;
  game_duration_sec: number;
  payload_json: string;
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

export function getActiveTeamRoster(teamId = DEFAULT_TEAM_ID): {
  teamId: string;
  region: RegionCode;
  roster: RosterMember[];
} {
  const row = db
    .prepare('SELECT id, region, roster_json FROM teams WHERE id = ?')
    .get(teamId) as TeamRow | undefined;

  if (!row) {
    return {
      teamId,
      region: 'kr',
      roster: FIXED_SQUAD_ROSTER,
    };
  }

  try {
    const parsed = JSON.parse(row.roster_json) as RosterMember[];
    return {
      teamId: row.id,
      region: (row.region as RegionCode) || 'kr',
      roster: Array.isArray(parsed) && parsed.length > 0 ? parsed : FIXED_SQUAD_ROSTER,
    };
  } catch {
    return {
      teamId: row.id,
      region: (row.region as RegionCode) || 'kr',
      roster: FIXED_SQUAD_ROSTER,
    };
  }
}

export function upsertDiscordMemberLink(params: {
  discordUserId: string;
  memberKey: string;
  discordUsername: string;
  teamId?: string;
}): DiscordMemberLink {
  const teamId = params.teamId ?? DEFAULT_TEAM_ID;
  const now = new Date().toISOString();
  discordDb.prepare(`
    INSERT INTO discord_member_links (
      discord_user_id, team_id, member_key, discord_username, updated_at
    ) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(discord_user_id) DO UPDATE SET
      team_id = excluded.team_id,
      member_key = excluded.member_key,
      discord_username = excluded.discord_username,
      updated_at = excluded.updated_at
  `).run(params.discordUserId, teamId, params.memberKey, params.discordUsername, now);

  return {
    discordUserId: params.discordUserId,
    teamId,
    memberKey: params.memberKey,
    discordUsername: params.discordUsername,
    updatedAt: now,
  };
}

export function listDiscordMemberLinks(teamId = DEFAULT_TEAM_ID): DiscordMemberLink[] {
  const rows = discordDb
    .prepare(
      'SELECT discord_user_id, team_id, member_key, discord_username, updated_at FROM discord_member_links WHERE team_id = ? ORDER BY updated_at DESC'
    )
    .all(teamId) as LinkRow[];
  return rows.map(toLink);
}

export function getDiscordMemberLink(discordUserId: string): DiscordMemberLink | null {
  const row = discordDb
    .prepare(
      'SELECT discord_user_id, team_id, member_key, discord_username, updated_at FROM discord_member_links WHERE discord_user_id = ?'
    )
    .get(discordUserId) as LinkRow | undefined;
  return row ? toLink(row) : null;
}

export function createVoiceSession(params: {
  guildId: string;
  voiceChannelId: string;
  textChannelId: string;
  startedByDiscordId: string;
  teamId?: string;
}): VoiceSession {
  const id = `vs_${crypto.randomBytes(6).toString('hex')}`;
  const teamId = params.teamId ?? DEFAULT_TEAM_ID;
  const startedAt = Date.now();
  const createdAt = new Date(startedAt).toISOString();

  discordDb.prepare(`
    INSERT INTO voice_sessions (
      id, team_id, guild_id, voice_channel_id, text_channel_id,
      started_by_discord_id, started_at, ended_at, match_id, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'recording', ?)
  `).run(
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
  }>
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
  discordDb.prepare(`UPDATE voice_sessions SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

export function getVoiceSession(sessionId: string): VoiceSession | null {
  const row = discordDb
    .prepare('SELECT * FROM voice_sessions WHERE id = ?')
    .get(sessionId) as SessionRow | undefined;
  return row ? toSession(row) : null;
}

export function getLatestVoiceSession(guildId: string): VoiceSession | null {
  const row = discordDb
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
  }>
): void {
  if (utterances.length === 0) return;
  const now = new Date().toISOString();
  const stmt = discordDb.prepare(`
    INSERT INTO voice_utterances (
      session_id, discord_user_id, member_key, speaker_name,
      started_at, ended_at, duration_ms, game_time_sec, text, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = discordDb.transaction((items: typeof utterances) => {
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

export function getSessionUtterances(sessionId: string): VoiceUtterance[] {
  const rows = discordDb
    .prepare('SELECT * FROM voice_utterances WHERE session_id = ? ORDER BY started_at ASC')
    .all(sessionId) as UtteranceRow[];
  return rows.map(toUtterance);
}

export function updateUtterancesGameTime(sessionId: string, baseGameStartMs: number): void {
  discordDb.prepare(`
    UPDATE voice_utterances
    SET game_time_sec = MAX(0, CAST(ROUND((started_at - ?) / 1000.0) AS INTEGER))
    WHERE session_id = ?
  `).run(baseGameStartMs, sessionId);
}

export function saveCommsReview(review: CommsReview, teamId = DEFAULT_TEAM_ID): void {
  discordDb.prepare(`
    INSERT INTO comms_reviews (session_id, team_id, match_id, review_json, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      match_id = excluded.match_id,
      review_json = excluded.review_json,
      created_at = excluded.created_at
  `).run(review.sessionId, teamId, review.matchId, JSON.stringify(review), review.generatedAt);
}

export function getCommsReview(sessionId: string): CommsReview | null {
  const row = discordDb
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
 * Sync recent matches from Riot API (if RIOT_API_KEY is configured) and store them in RiftPulse DB.
 */
export async function syncRecentMatchesIfPossible(
  teamId = DEFAULT_TEAM_ID
): Promise<{ syncedCount: number; error?: string }> {
  const apiKey = process.env.RIOT_API_KEY?.trim();
  if (!apiKey) {
    return { syncedCount: 0, error: 'RIOT_API_KEY가 설정되어 있지 않습니다.' };
  }

  const { region, roster } = getActiveTeamRoster(teamId);
  try {
    const existingRows = db
      .prepare('SELECT match_id FROM matches WHERE team_id = ?')
      .all(teamId) as Array<{ match_id: string }>;
    const existingIds = new Set(existingRows.map((r) => r.match_id));

    const { matches, updatedRoster } = await syncTeamMatchesFromRiot({
      apiKey,
      region,
      roster,
      existingMatchIds: existingIds,
      matchCount: 5,
      batchLimit: 3,
    });

    if (matches.length > 0) {
      const now = new Date().toISOString();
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
          payload_json = excluded.payload_json
      `);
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

      db.prepare('UPDATE teams SET roster_json = ?, last_synced_at = ? WHERE id = ?').run(
        JSON.stringify(updatedRoster),
        now,
        teamId
      );
    }

    return { syncedCount: matches.length };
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

  const rows = db
    .prepare(
      `SELECT match_id, game_creation, game_duration_sec, payload_json
       FROM matches
       WHERE team_id = ? AND game_creation BETWEEN ? AND ?
       ORDER BY game_creation DESC
       LIMIT 10`
    )
    .all(session.teamId, minCreation, maxCreation) as MatchRow[];

  if (rows.length === 0) return null;

  let bestRow: MatchRow | null = null;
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

  if (!bestRow) return null;
  try {
    return JSON.parse(bestRow.payload_json) as AnalyzedMatch;
  } catch {
    return null;
  }
}

export function getMatchById(teamId: string, matchId: string): AnalyzedMatch | null {
  const row = db
    .prepare('SELECT payload_json FROM matches WHERE team_id = ? AND match_id = ?')
    .get(teamId, matchId) as { payload_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as AnalyzedMatch;
  } catch {
    return null;
  }
}
