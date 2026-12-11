import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { allowTmpDbFallback } from '../config/env.ts';

/**
 * Increment whenever AnalyzedMatch payload structure adds required fields
 * so cached matches are cleanly re-analyzed without brittle duck-typing.
 */
export const CURRENT_MATCH_SCHEMA_VERSION = 2;

export function createMainDatabase(dbFilePath?: string): Database.Database {
  if (dbFilePath) {
    const dir = path.dirname(dbFilePath);
    if (dbFilePath !== ':memory:' && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const conn = new Database(dbFilePath);
    initializeMainSchema(conn);
    return conn;
  }

  const primaryDir = path.resolve(process.cwd(), 'data');
  const candidates = allowTmpDbFallback()
    ? [primaryDir, path.join(os.tmpdir(), 'riftpulse-data')]
    : [primaryDir];

  let lastErr: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const dir = candidates[i];
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const resolvedPath = path.join(dir, 'riftpulse.db');
      const conn = new Database(resolvedPath);
      if (i > 0) {
        console.warn(
          `[DB] 기본 data/ 디렉터리에 접근할 수 없어 임시 경로(${resolvedPath})로 폴백했습니다.`
        );
      }
      initializeMainSchema(conn);
      return conn;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export function initializeMainSchema(conn: Database.Database): void {
  conn.pragma('journal_mode = WAL');
  conn.pragma('foreign_keys = ON');
  conn.pragma('busy_timeout = 5000');

  conn.exec(`
    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT UNIQUE NOT NULL,
      passcode_hash TEXT NOT NULL DEFAULT '',
      passcode_salt TEXT NOT NULL DEFAULT '',
      region TEXT NOT NULL DEFAULT 'kr',
      roster_json TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      last_synced_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      queue_id INTEGER NOT NULL,
      game_creation INTEGER NOT NULL,
      game_duration_sec INTEGER NOT NULL,
      win INTEGER NOT NULL,
      matched_roster_count INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'riot',
      schema_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(team_id, match_id),
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_matches_team_created
      ON matches(team_id, game_creation DESC);

    CREATE TABLE IF NOT EXISTS action_items (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      metric_key TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      target_scope TEXT NOT NULL,
      target_name TEXT NOT NULL,
      title TEXT NOT NULL,
      current_value TEXT NOT NULL,
      goal_value TEXT NOT NULL,
      how_to_execute TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_actions_team_status
      ON action_items(team_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS coach_reports (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      match_count INTEGER NOT NULL,
      report_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_coach_reports_team_created
      ON coach_reports(team_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      match_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_coach_messages_team_created
      ON coach_messages(team_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS match_comp_analyses (
      match_id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      analysis_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_deep_reviews (
      match_id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      review_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_story_feedbacks (
      match_id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      feedback_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_raw_timelines (
      match_id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      timeline_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );
  `);

  // Idempotent migration for existing databases missing matches.schema_version
  const matchCols = conn
    .prepare('PRAGMA table_info(matches)')
    .all() as Array<{ name: string }>;
  if (!matchCols.some((col) => col.name === 'schema_version')) {
    conn.exec('ALTER TABLE matches ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 1');
  }
}

let defaultMainDb: Database.Database | null = null;

export function getMainDb(): Database.Database {
  if (!defaultMainDb || !defaultMainDb.open) {
    defaultMainDb = createMainDatabase();
  }
  return defaultMainDb;
}

export const db: Database.Database = new Proxy({} as Database.Database, {
  get(_target, prop, receiver) {
    const instance = getMainDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export function closeMainDatabase(conn?: Database.Database): void {
  const target = conn ?? defaultMainDb;
  if (!target || !target.open) return;
  try {
    target.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Ignore checkpoint errors on readonly/in-memory connections
  }
  target.close();
  if (target === defaultMainDb) {
    defaultMainDb = null;
  }
}
