import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type {
  ActionItem,
  AiCoachChatMessage,
  AiCoachReport,
  AiCoachState,
  AnalyzedMatch,
  DifficultyLevel,
  MatchCompEarlyAnalysis,
  MatchDeepReview,
  MetricKey,
  RegionCode,
  RosterMember,
  TeamInfo,
} from '../src/types/analytics.ts';
import { FIXED_SQUAD_ROSTER } from '../server/roster.ts';

const FIXED_TEAM_ID = 'fixed-squad-6';
const DEFAULT_DDRAGON_VERSION = '16.2.1';

async function getLatestDdragonVersion(): Promise<string> {
  try {
    const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    if (res.ok) {
      const versions = (await res.json()) as string[];
      if (Array.isArray(versions) && versions[0]) {
        return String(versions[0]);
      }
    }
  } catch {
    // Fallback to default version if offline
  }
  return DEFAULT_DDRAGON_VERSION;
}

interface TeamRow {
  id: string;
  name: string;
  region: string;
  roster_json: string;
  last_synced_at: string | null;
}

interface MatchRow {
  match_id: string;
  payload_json: string;
  note: string;
  source: string;
}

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

async function main() {
  const dbPath = path.resolve(process.cwd(), 'data', 'riftpulse.db');
  if (!fs.existsSync(dbPath)) {
    throw new Error(`SQLite DB not found at ${dbPath}`);
  }

  const db = new Database(dbPath, { readonly: true });
  const ddragonVersion = await getLatestDdragonVersion();

  const teamRow = db
    .prepare('SELECT id, name, region, roster_json, last_synced_at FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow | undefined;

  const team: TeamInfo = teamRow
    ? {
        id: teamRow.id,
        name: teamRow.name,
        region: (teamRow.region as RegionCode) || 'kr',
        roster: JSON.parse(teamRow.roster_json) as RosterMember[],
        lastSyncedAt: teamRow.last_synced_at,
        riotKeyConfigured: false,
        ddragonVersion,
      }
    : {
        id: FIXED_TEAM_ID,
        name: '우리 6인 고정팀',
        region: 'kr',
        roster: FIXED_SQUAD_ROSTER,
        lastSyncedAt: null,
        riotKeyConfigured: false,
        ddragonVersion,
      };

  const matchRows = db
    .prepare(
      "SELECT match_id, payload_json, note, source FROM matches WHERE team_id = ? AND source != 'sample' AND match_id NOT LIKE 'KR_SAMPLE_%' ORDER BY game_creation DESC LIMIT 100"
    )
    .all(FIXED_TEAM_ID) as MatchRow[];

  const matches: AnalyzedMatch[] = matchRows.map((row) => {
    const parsed = JSON.parse(row.payload_json) as AnalyzedMatch;
    return {
      ...parsed,
      note: row.note || parsed.note || '',
      source: 'riot',
    };
  });

  const actionRows = db
    .prepare(
      'SELECT * FROM action_items WHERE team_id = ? ORDER BY status ASC, created_at DESC LIMIT 80'
    )
    .all(FIXED_TEAM_ID) as ActionRow[];

  const actions: ActionItem[] = actionRows.map((row) => ({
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

  const reportRow = db
    .prepare(
      'SELECT report_json FROM coach_reports WHERE team_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(FIXED_TEAM_ID) as { report_json: string } | undefined;

  const msgRows = db
    .prepare(
      'SELECT id, role, content, match_count, created_at FROM coach_messages WHERE team_id = ? ORDER BY created_at ASC LIMIT 60'
    )
    .all(FIXED_TEAM_ID) as Array<{
    id: string;
    role: 'user' | 'coach';
    content: string;
    match_count: number;
    created_at: string;
  }>;

  const coachState: AiCoachState = {
    latestReport: reportRow ? (JSON.parse(reportRow.report_json) as AiCoachReport) : null,
    messages: msgRows.map(
      (r): AiCoachChatMessage => ({
        id: r.id,
        role: r.role,
        content: r.content,
        matchCount: r.match_count,
        createdAt: r.created_at,
      })
    ),
    storedMatchCount: matches.length,
    geminiConfigured: false,
  };

  const compRows = db
    .prepare('SELECT match_id, analysis_json FROM match_comp_analyses WHERE team_id = ?')
    .all(FIXED_TEAM_ID) as Array<{ match_id: string; analysis_json: string }>;

  const compAnalyses: Record<string, MatchCompEarlyAnalysis> = {};
  for (const row of compRows) {
    compAnalyses[row.match_id] = JSON.parse(row.analysis_json) as MatchCompEarlyAnalysis;
  }

  const deepRows = db
    .prepare('SELECT match_id, review_json FROM match_deep_reviews WHERE team_id = ?')
    .all(FIXED_TEAM_ID) as Array<{ match_id: string; review_json: string }>;

  const deepReviews: Record<string, MatchDeepReview> = {};
  for (const row of deepRows) {
    deepReviews[row.match_id] = JSON.parse(row.review_json) as MatchDeepReview;
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    ddragonVersion,
    workspace: { team, matches, actions },
    coachState,
    compAnalyses,
    deepReviews,
  };

  const outDir = path.resolve(process.cwd(), 'public');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'snapshot.json');
  fs.writeFileSync(outPath, JSON.stringify(snapshot), 'utf-8');

  db.close();
  console.log(
    `Exported snapshot to ${outPath} (${matches.length} matches, ${actions.length} actions, ${Object.keys(compAnalyses).length} comp analyses, ${Object.keys(deepReviews).length} deep reviews)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
