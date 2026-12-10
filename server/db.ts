import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

function openDatabase(): Database.Database {
  const candidates = [
    path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'riftpulse-data'),
  ];
  let lastErr: unknown;
  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const dbPath = path.join(dir, 'riftpulse.db');
      return new Database(dbPath);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export const db = openDatabase();

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    passcode_hash TEXT NOT NULL,
    passcode_salt TEXT NOT NULL,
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
`);



