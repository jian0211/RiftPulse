import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type {
  ActionItem,
  DifficultyLevel,
  MetricKey,
  RosterMember,
} from '../../../src/types/analytics.ts';
import { FIXED_TEAM_ID } from '../../config/roster.ts';
import { db as defaultDb } from '../mainDb.ts';

interface ActionRow {
  id: string;
  metric_key: string;
  difficulty: string;
  target_scope: string;
  target_name: string;
  title: string;
  current_value: string;
  goal_value: string;
  how_to_execute: string;
  status: string;
  created_at: string;
}

export function listActions(
  teamId = FIXED_TEAM_ID,
  limit = 80,
  conn: Database.Database = defaultDb
): ActionItem[] {
  const rows = conn
    .prepare(
      'SELECT * FROM action_items WHERE team_id = ? ORDER BY status ASC, created_at DESC LIMIT ?'
    )
    .all(teamId, limit) as ActionRow[];

  return rows.map((row) => ({
    id: row.id,
    metricKey: row.metric_key as MetricKey,
    difficulty: row.difficulty as DifficultyLevel,
    targetScope: row.target_scope,
    targetName: row.target_name,
    title: row.title,
    currentValue: row.current_value,
    goalValue: row.goal_value,
    howToExecute: row.how_to_execute,
    status: row.status as 'open' | 'done',
    createdAt: row.created_at,
  }));
}

export function createActionItem(
  params: {
    teamId?: string;
    metricKey: string;
    difficulty: DifficultyLevel;
    targetScope: string;
    targetName: string;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  },
  conn: Database.Database = defaultDb
): string {
  const teamId = params.teamId ?? FIXED_TEAM_ID;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  conn
    .prepare(`
      INSERT INTO action_items (
        id, team_id, metric_key, difficulty, target_scope, target_name,
        title, current_value, goal_value, how_to_execute, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `)
    .run(
      id,
      teamId,
      params.metricKey,
      params.difficulty,
      params.targetScope,
      params.targetName,
      params.title,
      params.currentValue,
      params.goalValue,
      params.howToExecute,
      now
    );

  return id;
}

export function updateActionStatus(
  actionId: string,
  status: 'open' | 'done',
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): boolean {
  const result = conn
    .prepare('UPDATE action_items SET status = ? WHERE team_id = ? AND id = ?')
    .run(status, teamId, actionId);
  return result.changes > 0;
}

export function deleteActionItem(
  actionId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare('DELETE FROM action_items WHERE team_id = ? AND id = ?')
    .run(teamId, actionId);
}

export function syncActionTargetNames(
  roster: RosterMember[],
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  const stmt = conn.prepare(
    'UPDATE action_items SET target_name = ? WHERE team_id = ? AND target_scope = ?'
  );
  const tx = conn.transaction((members: RosterMember[]) => {
    for (const member of members) {
      stmt.run(member.displayName, teamId, member.memberKey);
    }
  });
  tx(roster);
}
