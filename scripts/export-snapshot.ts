import { validateStaticSnapshot } from '@riftpulse/server/adapters/snapshot';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type { AiCoachState, TeamInfo } from '../src/types/analytics.ts';
import { includePrivateSnapshotFields } from '../server/config/env.ts';
import {
  DEFAULT_TEAM_NAME,
  FIXED_SQUAD_ROSTER,
  FIXED_TEAM_ID,
} from '../server/config/roster.ts';
import {
  getLatestCoachReport,
  listActions,
  listAllCompAnalyses,
  listAllDeepReviews,
  listAllStoryFeedbacks,
  listCoachMessages,
  listMatches,
  stripPrivateRosterFields,
  toTeamInfo,
  type TeamRow,
} from '../server/db/repositories/index.ts';
import { getLatestDdragonVersion } from '../server/services/ddragonService.ts';

export interface StaticSnapshotBuildOptions {
  ddragonVersion: string;
  includePrivateFields?: boolean;
}

export function buildStaticSnapshot(
  conn: Database.Database,
  options: StaticSnapshotBuildOptions
) {
  const includePrivate = options.includePrivateFields ?? includePrivateSnapshotFields();

  const teamRow = conn
    .prepare(
      'SELECT id, name, invite_code, region, roster_json, last_synced_at, created_at FROM teams WHERE id = ?'
    )
    .get(FIXED_TEAM_ID) as TeamRow | undefined;

  const team: TeamInfo = teamRow
    ? toTeamInfo(teamRow, {
        ddragonVersion: options.ddragonVersion,
        stripPuuid: true,
        riotKeyConfigured: false,
      })
    : {
        id: FIXED_TEAM_ID,
        name: DEFAULT_TEAM_NAME,
        region: 'kr',
        roster: stripPrivateRosterFields(FIXED_SQUAD_ROSTER),
        lastSyncedAt: null,
        riotKeyConfigured: false,
        ddragonVersion: options.ddragonVersion,
      };

  const matches = listMatches(
    {
      teamId: FIXED_TEAM_ID,
      limit: 500,
      includeNotes: includePrivate,
    },
    conn
  );

  const actions = listActions(FIXED_TEAM_ID, 80, conn);

  const coachState: AiCoachState = {
    latestReport: getLatestCoachReport(FIXED_TEAM_ID, conn),
    messages: includePrivate ? listCoachMessages(FIXED_TEAM_ID, 60, conn) : [],
    storedMatchCount: matches.length,
    geminiConfigured: false,
  };

  const compAnalyses = listAllCompAnalyses(FIXED_TEAM_ID, conn);
  const deepReviews = listAllDeepReviews(FIXED_TEAM_ID, conn);
  const storyFeedbacks = listAllStoryFeedbacks(FIXED_TEAM_ID, conn);

  return validateStaticSnapshot({
    generatedAt: new Date().toISOString(),
    ddragonVersion: options.ddragonVersion,
    workspace: { team, matches, actions },
    coachState,
    compAnalyses,
    deepReviews,
    storyFeedbacks,
  });
}

async function main() {
  const dbPath = path.resolve(process.cwd(), 'data', 'riftpulse.db');
  if (!fs.existsSync(dbPath)) {
    throw new Error(`SQLite DB not found at ${dbPath}`);
  }

  const conn = new Database(dbPath, { readonly: true });
  try {
    const ddragonVersion = await getLatestDdragonVersion();
    const snapshot = buildStaticSnapshot(conn, { ddragonVersion });

    const outDir = path.resolve(process.cwd(), 'public');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, 'snapshot.json');
    fs.writeFileSync(outPath, JSON.stringify(snapshot), 'utf-8');

    console.log(
      `Exported snapshot to ${outPath} (${snapshot.workspace.matches.length} matches, ${snapshot.workspace.actions.length} actions, ${Object.keys(snapshot.compAnalyses).length} comp analyses, ${Object.keys(snapshot.deepReviews).length} deep reviews)`
    );
  } finally {
    conn.close();
  }
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('export-snapshot.ts') ||
    process.argv[1].endsWith('export-snapshot.js'));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
