import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * Local-only SQLite database for Discord voice transcripts, member links, and comms reviews.
 * Intentionally separated from data/riftpulse.db (which is Git-tracked for GitHub Pages)
 * and excluded via .gitignore so private voice data is NEVER committed to GitHub.
 */
function openDiscordDatabase(): Database.Database {
  const candidates = [
    path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'riftpulse-discord-data'),
  ];
  let lastErr: unknown;
  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const dbPath = path.join(dir, 'discord-comms.local.db');
      return new Database(dbPath);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export const discordDb = openDiscordDatabase();

discordDb.pragma('journal_mode = WAL');
discordDb.pragma('foreign_keys = ON');

discordDb.exec(`
  CREATE TABLE IF NOT EXISTS discord_member_links (
    discord_user_id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    member_key TEXT NOT NULL,
    discord_username TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_discord_links_team
    ON discord_member_links(team_id, member_key);

  CREATE TABLE IF NOT EXISTS voice_sessions (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    guild_id TEXT NOT NULL,
    voice_channel_id TEXT NOT NULL,
    text_channel_id TEXT NOT NULL,
    started_by_discord_id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    match_id TEXT,
    status TEXT NOT NULL DEFAULT 'recording',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_voice_sessions_team_started
    ON voice_sessions(team_id, started_at DESC);

  CREATE TABLE IF NOT EXISTS voice_utterances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    discord_user_id TEXT NOT NULL,
    member_key TEXT,
    speaker_name TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    game_time_sec INTEGER,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES voice_sessions(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_voice_utterances_session_time
    ON voice_utterances(session_id, started_at ASC);

  CREATE TABLE IF NOT EXISTS comms_reviews (
    session_id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    match_id TEXT,
    review_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES voice_sessions(id) ON DELETE CASCADE
  );
`);
