import type Database from 'better-sqlite3';
import type {
  AiCoachChatMessage,
  AiCoachReport,
  MatchCompEarlyAnalysis,
  MatchDeepReview,
  MatchStoryFeedbackBundle,
} from '../../../src/types/analytics.ts';
import { FIXED_TEAM_ID } from '../../config/roster.ts';
import { db as defaultDb } from '../mainDb.ts';

export function getLatestCoachReport(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): AiCoachReport | null {
  const row = conn
    .prepare(
      'SELECT report_json FROM coach_reports WHERE team_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(teamId) as { report_json: string } | undefined;
  return row ? (JSON.parse(row.report_json) as AiCoachReport) : null;
}

export function saveCoachReport(
  report: AiCoachReport,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare(
      'INSERT INTO coach_reports (id, team_id, match_count, report_json, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(report.id, teamId, report.matchCount, JSON.stringify(report), report.createdAt);
}

export function listCoachMessages(
  teamId = FIXED_TEAM_ID,
  limit = 60,
  conn: Database.Database = defaultDb
): AiCoachChatMessage[] {
  const rows = conn
    .prepare(
      'SELECT id, role, content, match_count, created_at FROM coach_messages WHERE team_id = ? ORDER BY created_at ASC LIMIT ?'
    )
    .all(teamId, limit) as Array<{
    id: string;
    role: 'user' | 'coach';
    content: string;
    match_count: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    matchCount: r.match_count,
    createdAt: r.created_at,
  }));
}

export function saveCoachMessagePair(
  userMsg: AiCoachChatMessage,
  coachMsg: AiCoachChatMessage,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  const stmt = conn.prepare(
    'INSERT INTO coach_messages (id, team_id, role, content, match_count, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const tx = conn.transaction(() => {
    stmt.run(
      userMsg.id,
      teamId,
      userMsg.role,
      userMsg.content,
      userMsg.matchCount,
      userMsg.createdAt
    );
    stmt.run(
      coachMsg.id,
      teamId,
      coachMsg.role,
      coachMsg.content,
      coachMsg.matchCount,
      coachMsg.createdAt
    );
  });
  tx();
}

export function clearCoachMessages(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn.prepare('DELETE FROM coach_messages WHERE team_id = ?').run(teamId);
}

function hasTable(conn: Database.Database, tableName: string): boolean {
  const row = conn
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  return Boolean(row);
}

export function getCompAnalysis(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): MatchCompEarlyAnalysis | null {
  if (!hasTable(conn, 'match_comp_analyses')) return null;
  const row = conn
    .prepare('SELECT analysis_json FROM match_comp_analyses WHERE team_id = ? AND match_id = ?')
    .get(teamId, matchId) as { analysis_json: string } | undefined;
  return row ? (JSON.parse(row.analysis_json) as MatchCompEarlyAnalysis) : null;
}

export function saveCompAnalysis(
  matchId: string,
  analysis: MatchCompEarlyAnalysis,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare(`
      INSERT INTO match_comp_analyses (match_id, team_id, analysis_json, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(match_id) DO UPDATE SET
        analysis_json = excluded.analysis_json,
        created_at = excluded.created_at
    `)
    .run(matchId, teamId, JSON.stringify(analysis), analysis.createdAt);
}

export function listAllCompAnalyses(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Record<string, MatchCompEarlyAnalysis> {
  if (!hasTable(conn, 'match_comp_analyses')) return {};
  const rows = conn
    .prepare('SELECT match_id, analysis_json FROM match_comp_analyses WHERE team_id = ?')
    .all(teamId) as Array<{ match_id: string; analysis_json: string }>;
  const out: Record<string, MatchCompEarlyAnalysis> = {};
  for (const row of rows) {
    out[row.match_id] = JSON.parse(row.analysis_json) as MatchCompEarlyAnalysis;
  }
  return out;
}

export function getDeepReview(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): MatchDeepReview | null {
  if (!hasTable(conn, 'match_deep_reviews')) return null;
  const row = conn
    .prepare('SELECT review_json FROM match_deep_reviews WHERE team_id = ? AND match_id = ?')
    .get(teamId, matchId) as { review_json: string } | undefined;
  return row ? (JSON.parse(row.review_json) as MatchDeepReview) : null;
}

export function saveDeepReview(
  matchId: string,
  review: MatchDeepReview,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare(`
      INSERT INTO match_deep_reviews (match_id, team_id, review_json, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(match_id) DO UPDATE SET
        review_json = excluded.review_json,
        created_at = excluded.created_at
    `)
    .run(matchId, teamId, JSON.stringify(review), review.createdAt);
}

export function listAllDeepReviews(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Record<string, MatchDeepReview> {
  if (!hasTable(conn, 'match_deep_reviews')) return {};
  const rows = conn
    .prepare('SELECT match_id, review_json FROM match_deep_reviews WHERE team_id = ?')
    .all(teamId) as Array<{ match_id: string; review_json: string }>;
  const out: Record<string, MatchDeepReview> = {};
  for (const row of rows) {
    out[row.match_id] = JSON.parse(row.review_json) as MatchDeepReview;
  }
  return out;
}

export function getStoryFeedback(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): MatchStoryFeedbackBundle | null {
  if (!hasTable(conn, 'match_story_feedbacks')) return null;
  const row = conn
    .prepare(
      'SELECT feedback_json FROM match_story_feedbacks WHERE team_id = ? AND match_id = ?'
    )
    .get(teamId, matchId) as { feedback_json: string } | undefined;
  return row ? (JSON.parse(row.feedback_json) as MatchStoryFeedbackBundle) : null;
}

export function saveStoryFeedback(
  matchId: string,
  feedback: MatchStoryFeedbackBundle,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): void {
  conn
    .prepare(`
      INSERT INTO match_story_feedbacks (match_id, team_id, feedback_json, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(match_id) DO UPDATE SET
        feedback_json = excluded.feedback_json,
        created_at = excluded.created_at
    `)
    .run(matchId, teamId, JSON.stringify(feedback), feedback.createdAt);
}

export function listAllStoryFeedbacks(
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Record<string, MatchStoryFeedbackBundle> {
  if (!hasTable(conn, 'match_story_feedbacks')) return {};
  const rows = conn
    .prepare('SELECT match_id, feedback_json FROM match_story_feedbacks WHERE team_id = ?')
    .all(teamId) as Array<{ match_id: string; feedback_json: string }>;
  const out: Record<string, MatchStoryFeedbackBundle> = {};
  for (const row of rows) {
    out[row.match_id] = JSON.parse(row.feedback_json) as MatchStoryFeedbackBundle;
  }
  return out;
}

