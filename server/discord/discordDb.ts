import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { allowTmpDbFallback } from '../config/env.ts';

/**
 * Local-only SQLite database for Discord voice transcripts, member links, guild settings, and comms reviews.
 * Intentionally separated from data/riftpulse.db (which is Git-tracked for GitHub Pages)
 * and excluded via .gitignore so private voice data is NEVER committed to GitHub.
 */
export function createDiscordDatabase(dbFilePath?: string): Database.Database {
  if (dbFilePath) {
    const dir = path.dirname(dbFilePath);
    if (dbFilePath !== ':memory:' && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const conn = new Database(dbFilePath);
    initializeDiscordSchema(conn);
    return conn;
  }

  const primaryDir = path.resolve(process.cwd(), 'data');
  const candidates = allowTmpDbFallback()
    ? [primaryDir, path.join(os.tmpdir(), 'riftpulse-discord-data')]
    : [primaryDir];

  let lastErr: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const dir = candidates[i];
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const resolvedPath = path.join(dir, 'discord-comms.local.db');
      const conn = new Database(resolvedPath);
      if (i > 0) {
        console.warn(
          `[Discord DB] 기본 data/ 디렉터리에 접근할 수 없어 임시 경로(${resolvedPath})로 폴백했습니다.`
        );
      }
      initializeDiscordSchema(conn);
      return conn;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export function initializeDiscordSchema(conn: Database.Database): void {
  conn.pragma('journal_mode = WAL');
  conn.pragma('foreign_keys = ON');
  conn.pragma('busy_timeout = 5000');

  conn.exec(`
    CREATE TABLE IF NOT EXISTS discord_member_links (
      discord_user_id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      member_key TEXT NOT NULL,
      discord_username TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_discord_links_team
      ON discord_member_links(team_id, member_key);

    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id TEXT PRIMARY KEY,
      text_channel_id TEXT,
      auto_record_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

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

  // Deduplicate legacy duplicate (team_id, member_key) links keeping the newest row before adding unique index
  conn.exec(`
    DELETE FROM discord_member_links
    WHERE rowid NOT IN (
      SELECT MAX(rowid) FROM discord_member_links GROUP BY team_id, member_key
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_discord_links_unique_member
      ON discord_member_links(team_id, member_key);
  `);
}

let defaultDiscordDb: Database.Database | null = null;

export function getDiscordDb(): Database.Database {
  if (!defaultDiscordDb || !defaultDiscordDb.open) {
    defaultDiscordDb = createDiscordDatabase();
  }
  return defaultDiscordDb;
}

export const discordDb: Database.Database = new Proxy({} as Database.Database, {
  get(_target, prop, receiver) {
    const instance = getDiscordDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export function closeDiscordDatabase(conn?: Database.Database): void {
  const target = conn ?? defaultDiscordDb;
  if (!target || !target.open) return;
  try {
    target.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Ignore checkpoint errors
  }
  target.close();
  if (target === defaultDiscordDb) {
    defaultDiscordDb = null;
  }
}
