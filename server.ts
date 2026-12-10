import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  RegionCode,
  RosterMember,
  TeamInfo,
} from './src/types/analytics.ts';
import { db } from './server/db.ts';
import {
  askHeadCoach,
  CoachAgentError,
  generateHeadCoachReport,
  generateMatchCompEarlyAnalysis,
  generateMatchDeepReview,
} from './server/coachAgent.ts';
import {
  fetchDraftBackfillForMatch,
  fetchEnemyLineupForMatch,
  reanalyzeSingleMatchFromRiot,
  RiotApiError,
  syncTeamMatchesFromRiot,
} from './server/riotAnalyzer.ts';
import { FIXED_SQUAD_ROSTER } from './server/roster.ts';
import { getSyncSeasonTimeRange } from './src/lib/seasons.ts';

dotenv.config();

const DEFAULT_DDRAGON_VERSION = '16.2.1';
let cachedDdragonVersion = DEFAULT_DDRAGON_VERSION;
let ddragonFetchedAt = 0;

async function getLatestDdragonVersion(): Promise<string> {
  if (Date.now() - ddragonFetchedAt < 6 * 60 * 60 * 1000 && ddragonFetchedAt > 0) {
    return cachedDdragonVersion;
  }
  try {
    const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    if (res.ok) {
      const versions = (await res.json()) as string[];
      if (Array.isArray(versions) && versions[0]) {
        cachedDdragonVersion = String(versions[0]);
        ddragonFetchedAt = Date.now();
      }
    }
  } catch {
    // Keep cached fallback version
  }
  return cachedDdragonVersion;
}

const PORT = Number(process.env.PORT) || 3000;
const FIXED_TEAM_ID = 'fixed-squad-6';
const FIXED_TEAM_CODE = 'FIXED-SQUAD-6';
const DEFAULT_TEAM_NAME = '우리 6인 고정팀';

interface TeamRow {
  id: string;
  name: string;
  invite_code: string;
  region: string;
  roster_json: string;
  last_synced_at: string | null;
  created_at: string;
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

function toTeamInfo(row: TeamRow): TeamInfo {
  return {
    id: row.id,
    name: row.name,
    region: (row.region as RegionCode) || 'kr',
    roster: JSON.parse(row.roster_json) as RosterMember[],
    lastSyncedAt: row.last_synced_at,
    riotKeyConfigured: Boolean(process.env.RIOT_API_KEY?.trim()),
    ddragonVersion: cachedDdragonVersion,
  };
}

function sanitizeFixedRoster(
  input: unknown,
  previousRoster: RosterMember[]
): RosterMember[] {
  if (!Array.isArray(input) || input.length === 0) {
    return previousRoster.length > 0 ? previousRoster : FIXED_SQUAD_ROSTER;
  }

  const prevByKey = new Map<string, RosterMember>();
  previousRoster.forEach((m) => prevByKey.set(m.memberKey, m));

  return FIXED_SQUAD_ROSTER.map((base, idx) => {
    const raw = input[idx] as Record<string, unknown> | undefined;
    const prev = previousRoster[idx] || prevByKey.get(base.memberKey) || base;
    if (!raw || typeof raw !== 'object') {
      return prev;
    }

    const gameName =
      String(raw.gameName ?? prev.gameName).trim().slice(0, 24) || prev.gameName;
    const tagLine =
      String(raw.tagLine ?? prev.tagLine)
        .trim()
        .replace(/^#/, '')
        .slice(0, 10) || prev.tagLine;
    const displayName =
      String(raw.displayName ?? gameName).trim().slice(0, 32) || gameName;
    const memberKey = prev.memberKey;
    const riotIdChanged =
      gameName !== prev.gameName || tagLine !== prev.tagLine;

    return {
      memberKey,
      displayName,
      gameName,
      tagLine,
      puuid: riotIdChanged ? undefined : prev.puuid,
    };
  });
}

function insertMatches(teamId: string, matches: AnalyzedMatch[]) {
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
      payload_json = excluded.payload_json,
      source = excluded.source
  `);
  const now = new Date().toISOString();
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
}

function ensureFixedSquadTeam(): TeamRow {
  const existing = db
    .prepare('SELECT * FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow | undefined;

  if (existing) {
    // Permanently remove any legacy sample matches so only authentic Riot data remains
    db.prepare(
      "DELETE FROM matches WHERE team_id = ? AND (source = 'sample' OR match_id LIKE 'KR_SAMPLE_%')"
    ).run(FIXED_TEAM_ID);
    return existing;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO teams (
      id, name, invite_code, passcode_hash, passcode_salt,
      region, roster_json, is_demo, last_synced_at, created_at
    ) VALUES (?, ?, ?, '', '', ?, ?, 0, NULL, ?)
  `).run(
    FIXED_TEAM_ID,
    DEFAULT_TEAM_NAME,
    FIXED_TEAM_CODE,
    'kr',
    JSON.stringify(FIXED_SQUAD_ROSTER),
    now
  );

  return db
    .prepare('SELECT * FROM teams WHERE id = ?')
    .get(FIXED_TEAM_ID) as TeamRow;
}

function getTeamBundle() {
  const teamRow = ensureFixedSquadTeam();
  const matchRows = db
    .prepare(
      'SELECT match_id, payload_json, note, source FROM matches WHERE team_id = ? ORDER BY game_creation DESC LIMIT 500'
    )
    .all(FIXED_TEAM_ID) as MatchRow[];
  const actionRows = db
    .prepare(
      'SELECT * FROM action_items WHERE team_id = ? ORDER BY status ASC, created_at DESC LIMIT 80'
    )
    .all(FIXED_TEAM_ID) as ActionRow[];

  const matches: AnalyzedMatch[] = matchRows.map((row) => {
    const parsed = JSON.parse(row.payload_json) as AnalyzedMatch;
    return {
      ...parsed,
      note: row.note || parsed.note || '',
      source: 'riot',
    };
  });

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

  return {
    team: toTeamInfo(teamRow),
    matches,
    actions,
  };
}

async function startServer() {
  ensureFixedSquadTeam();
  // Warm up latest Riot Data Dragon patch version in background
  void getLatestDdragonVersion();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & public config
  app.get('/api/status', async (_req, res) => {
    const ddragonVersion = await getLatestDdragonVersion();
    res.json({
      ok: true,
      riotKeyConfigured: Boolean(process.env.RIOT_API_KEY?.trim()),
      squadSize: FIXED_SQUAD_ROSTER.length,
      ddragonVersion,
    });
  });

  // Fetch fixed 6-member squad workspace immediately (no login required)
  app.get('/api/workspace', async (_req, res) => {
    await getLatestDdragonVersion();
    res.json(getTeamBundle());
  });

  // Update team name, region, and fixed 6-member Riot IDs / display names
  app.put('/api/team/roster', (req, res) => {
    const current = ensureFixedSquadTeam();
    const prevRoster = JSON.parse(current.roster_json) as RosterMember[];

    const name =
      String(req.body?.name || current.name).trim().slice(0, 40) || current.name;
    const region = ['kr', 'na', 'eu', 'sea'].includes(String(req.body?.region))
      ? String(req.body?.region)
      : current.region;
    const roster = sanitizeFixedRoster(req.body?.roster, prevRoster);

    db.prepare(
      'UPDATE teams SET name = ?, region = ?, roster_json = ? WHERE id = ?'
    ).run(name, region, JSON.stringify(roster), FIXED_TEAM_ID);

    const updateActionTarget = db.prepare(
      'UPDATE action_items SET target_name = ? WHERE team_id = ? AND target_scope = ?'
    );
    roster.forEach((member) => {
      updateActionTarget.run(member.displayName, FIXED_TEAM_ID, member.memberKey);
    });

    res.json(getTeamBundle());
  });

  // Sync live 3+ squad Ranked Flex 5v5 (queue=440) matches from Riot Games API (server-side proxy)
  app.post('/api/riot/sync', async (req, res) => {
    const apiKey = process.env.RIOT_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        code: 'RIOT_KEY_MISSING',
        error:
          '서버에 RIOT_API_KEY가 아직 설정되지 않았습니다. AI Studio 우측 Secrets 패널에 RIOT_API_KEY를 추가하면 6명 중 3인 이상 함께한 최근 자유랭크 5:5 경기를 자동으로 수집할 수 있습니다.',
      });
      return;
    }

    const teamRow = ensureFixedSquadTeam();
    const prevRoster = JSON.parse(teamRow.roster_json) as RosterMember[];
    const roster = req.body?.roster
      ? sanitizeFixedRoster(req.body.roster, prevRoster)
      : prevRoster;
    const region = (teamRow.region as RegionCode) || 'kr';
    const seasonId =
      typeof req.body?.seasonId === 'string' ? req.body.seasonId.trim() : undefined;
    const seasonRange = getSyncSeasonTimeRange(seasonId);
    const matchCount = Math.min(300, Math.max(5, Number(req.body?.matchCount || 20)));
    const batchLimit = Math.min(35, Math.max(5, Number(req.body?.batchLimit || 25)));
    const existingRows = db
      .prepare(
        "SELECT match_id, payload_json FROM matches WHERE team_id = ? AND source = 'riot' AND queue_id = 440"
      )
      .all(FIXED_TEAM_ID) as Array<{ match_id: string; payload_json: string }>;

    // Only skip cached matches that already contain the upgraded 4-metric + missedOpportunities + 4-phase objective schema; older ones auto-backfill
    const existingMatchIds = new Set<string>();
    existingRows.forEach((r) => {
      try {
        const parsed = JSON.parse(r.payload_json) as AnalyzedMatch;
        const hasObjectivePhases =
          !parsed.objectiveWindows ||
          parsed.objectiveWindows.length === 0 ||
          Boolean(parsed.objectiveWindows[0]?.setupPhase);
        if (
          typeof parsed.players?.[0]?.damageDealtToObjectives === 'number' &&
          Array.isArray(parsed.missedOpportunities) &&
          Array.isArray(parsed.enemies) &&
          parsed.enemies.length >= 5 &&
          hasObjectivePhases
        ) {
          existingMatchIds.add(r.match_id);
        }
      } catch {
        // Re-fetch malformed cache
      }
    });

    try {
      const {
        updatedRoster,
        matches,
        candidateCount,
        skippedExistingCount,
        remainingCandidates,
        rateLimitedPartial,
      } = await syncTeamMatchesFromRiot({
        region,
        roster,
        matchCount,
        batchLimit,
        startTimeSec: seasonRange.startTimeSec,
        endTimeSec: seasonRange.endTimeSec,
        existingMatchIds,
        apiKey,
      });

      const now = new Date().toISOString();
      db.prepare(
        'UPDATE teams SET roster_json = ?, last_synced_at = ? WHERE id = ?'
      ).run(JSON.stringify(updatedRoster), now, FIXED_TEAM_ID);

      // Remove any previously cached non-Flex Riot matches so all live data stays strictly Ranked Flex 5v5
      db.prepare(
        "DELETE FROM matches WHERE team_id = ? AND source = 'riot' AND queue_id != 440"
      ).run(FIXED_TEAM_ID);

      if (matches.length > 0) {
        insertMatches(FIXED_TEAM_ID, matches);
      }

      res.json({
        syncedCount: matches.length,
        candidateCount,
        skippedExistingCount,
        remainingCandidates,
        rateLimitedPartial,
        ...getTeamBundle(),
      });
    } catch (err) {
      if (err instanceof RiotApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Riot API 동기화 중 예기치 못한 오류가 발생했습니다.',
      });
    }
  });

  // --- AI Head Coach Agent Endpoints (Up to 100 Stored Flex Matches) ---
  app.get('/api/coach/state', (_req, res) => {
    const bundle = getTeamBundle();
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

    res.json({
      latestReport: reportRow ? JSON.parse(reportRow.report_json) : null,
      messages: msgRows.map((r) => ({
        id: r.id,
        role: r.role,
        content: r.content,
        matchCount: r.match_count,
        createdAt: r.created_at,
      })),
      storedMatchCount: bundle.matches.length,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/coach/report', async (_req, res) => {
    const bundle = getTeamBundle();
    if (bundle.matches.length === 0) {
      res.status(400).json({
        error: '분석할 자유랭크 경기가 아직 없습니다. 먼저 Riot 경기 동기화를 진행해 주세요.',
      });
      return;
    }

    try {
      const report = await generateHeadCoachReport(bundle.matches, bundle.team.roster);
      db.prepare(
        'INSERT INTO coach_reports (id, team_id, match_count, report_json, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(
        report.id,
        FIXED_TEAM_ID,
        report.matchCount,
        JSON.stringify(report),
        report.createdAt
      );
      res.json({ report });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'AI 감독 리포트 생성 중 오류가 발생했습니다.' });
    }
  });

  app.post('/api/coach/chat', async (req, res) => {
    const question = String(req.body?.question || '').trim().slice(0, 1000);
    if (question.length < 2) {
      res.status(400).json({ error: '감독님께 물어볼 질문을 입력해 주세요.' });
      return;
    }
    const bundle = getTeamBundle();
    if (bundle.matches.length === 0) {
      res.status(400).json({
        error: '분석할 자유랭크 경기가 아직 없습니다. 먼저 Riot 동기화로 경기를 불러와 주세요.',
      });
      return;
    }

    const msgRows = db
      .prepare(
        'SELECT id, role, content, match_count, created_at FROM coach_messages WHERE team_id = ? ORDER BY created_at ASC LIMIT 40'
      )
      .all(FIXED_TEAM_ID) as Array<{
      id: string;
      role: 'user' | 'coach';
      content: string;
      match_count: number;
      created_at: string;
    }>;

    const history = msgRows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      matchCount: r.match_count,
      createdAt: r.created_at,
    }));

    try {
      const answer = await askHeadCoach({
        matches: bundle.matches,
        roster: bundle.team.roster,
        history,
        question,
      });

      const nowUser = new Date().toISOString();
      const nowCoach = new Date(Date.now() + 5).toISOString();
      const userMsg = {
        id: crypto.randomUUID(),
        role: 'user' as const,
        content: question,
        matchCount: bundle.matches.length,
        createdAt: nowUser,
      };
      const coachMsg = {
        id: crypto.randomUUID(),
        role: 'coach' as const,
        content: answer,
        matchCount: bundle.matches.length,
        createdAt: nowCoach,
      };

      const insertMsg = db.prepare(
        'INSERT INTO coach_messages (id, team_id, role, content, match_count, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      insertMsg.run(userMsg.id, FIXED_TEAM_ID, userMsg.role, userMsg.content, userMsg.matchCount, userMsg.createdAt);
      insertMsg.run(coachMsg.id, FIXED_TEAM_ID, coachMsg.role, coachMsg.content, coachMsg.matchCount, coachMsg.createdAt);

      res.json({ userMessage: userMsg, coachMessage: coachMsg });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'AI 감독 질의응답 중 오류가 발생했습니다.' });
    }
  });

  app.delete('/api/coach/chat', (_req, res) => {
    db.prepare('DELETE FROM coach_messages WHERE team_id = ?').run(FIXED_TEAM_ID);
    res.json({ ok: true });
  });

  // Re-analyze a single stored match from Riot Match-V5 + Timeline to populate 4-phase objective breakdown
  app.post('/api/matches/:matchId/reanalyze', async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const row = db
      .prepare('SELECT payload_json, note FROM matches WHERE team_id = ? AND match_id = ?')
      .get(FIXED_TEAM_ID, matchId) as { payload_json: string; note: string } | undefined;
    if (!row) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    const existing = JSON.parse(row.payload_json) as AnalyzedMatch;
    const hasPhases =
      !existing.objectiveWindows ||
      existing.objectiveWindows.length === 0 ||
      Boolean(existing.objectiveWindows[0]?.setupPhase);
    if (hasPhases && Array.isArray(existing.enemies) && existing.enemies.length >= 5) {
      res.json({ match: { ...existing, note: row.note || existing.note || '' } });
      return;
    }

    const apiKey = process.env.RIOT_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        code: 'RIOT_KEY_MISSING',
        error: 'RIOT_API_KEY가 설정되어 있지 않아 타임라인 재분석을 수행할 수 없습니다.',
      });
      return;
    }

    try {
      const teamRow = ensureFixedSquadTeam();
      const region = (teamRow.region as RegionCode) || 'kr';
      const roster = JSON.parse(teamRow.roster_json) as RosterMember[];
      const upgraded = await reanalyzeSingleMatchFromRiot({
        region,
        matchId,
        roster,
        apiKey,
      });
      if (!upgraded) {
        res.status(400).json({ error: '해당 경기의 타임라인을 재분석하지 못했습니다.' });
        return;
      }
      const merged: AnalyzedMatch = { ...upgraded, note: row.note || existing.note || '' };
      insertMatches(FIXED_TEAM_ID, [merged]);
      res.json({ match: merged });
    } catch (err) {
      if (err instanceof RiotApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '단일 경기 타임라인 재분석 중 오류가 발생했습니다.' });
    }
  });

  // Save team reflection note on a match
  app.put('/api/matches/:matchId/note', (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const note = String(req.body?.note || '').trim().slice(0, 1000);

    const updated = db
      .prepare('UPDATE matches SET note = ? WHERE team_id = ? AND match_id = ?')
      .run(note, FIXED_TEAM_ID, matchId);

    if (updated.changes === 0) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }
    res.json({ ok: true, matchId, note });
  });

  // Helper: ensure a stored match has enemies[] & bans[] populated (1-call Riot backfill if missing)
  const ensureMatchWithEnemies = async (
    matchId: string
  ): Promise<{
    match: AnalyzedMatch;
    enemies: NonNullable<AnalyzedMatch['enemies']>;
    bans: NonNullable<AnalyzedMatch['bans']>;
  } | null> => {
    const row = db
      .prepare('SELECT payload_json, note FROM matches WHERE team_id = ? AND match_id = ?')
      .get(FIXED_TEAM_ID, matchId) as { payload_json: string; note: string } | undefined;
    if (!row) return null;

    const match = JSON.parse(row.payload_json) as AnalyzedMatch;
    const hasEnemies =
      Array.isArray(match.enemies) &&
      match.enemies.length >= 5 &&
      typeof match.enemies[0]?.vspm === 'number';
    const hasBans = Array.isArray(match.bans);

    if (hasEnemies && hasBans) {
      return { match, enemies: match.enemies!, bans: match.bans! };
    }

    const apiKey = process.env.RIOT_API_KEY?.trim();
    if (!apiKey) {
      return { match, enemies: match.enemies || [], bans: match.bans || [] };
    }

    try {
      const teamRow = ensureFixedSquadTeam();
      const region = (teamRow.region as RegionCode) || 'kr';
      const fetched = await fetchDraftBackfillForMatch({
        region,
        matchId,
        ourTeamId: match.ourTeamId,
        apiKey,
      });
      const nextEnemies = fetched.enemies.length > 0 ? fetched.enemies : match.enemies || [];
      const nextBans = fetched.bans;
      const updatedMatch: AnalyzedMatch = {
        ...match,
        enemies: nextEnemies,
        bans: nextBans,
      };
      db.prepare(
        'UPDATE matches SET payload_json = ? WHERE team_id = ? AND match_id = ?'
      ).run(JSON.stringify(updatedMatch), FIXED_TEAM_ID, matchId);
      return { match: updatedMatch, enemies: nextEnemies, bans: nextBans };
    } catch {
      // Non-fatal: return existing match even if Riot backfill fails transiently
    }
    return { match, enemies: match.enemies || [], bans: match.bans || [] };
  };

  // Get cached 5v5 composition & draft storytelling AI analysis (and backfill enemies/bans if missing)
  app.get('/api/matches/:matchId/comp-analysis', async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const resolved = await ensureMatchWithEnemies(matchId);
    if (!resolved) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    const cached = db
      .prepare('SELECT analysis_json FROM match_comp_analyses WHERE team_id = ? AND match_id = ?')
      .get(FIXED_TEAM_ID, matchId) as { analysis_json: string } | undefined;

    const ddragonVersion = await getLatestDdragonVersion();
    res.json({
      matchId,
      enemies: resolved.enemies,
      bans: resolved.bans,
      analysis: cached ? JSON.parse(cached.analysis_json) : null,
      ddragonVersion,
    });
  });

  // Generate (or refresh) AI 10-champion 5v5 draft storytelling & What-If coaching for a single match
  app.post('/api/matches/:matchId/comp-analysis', async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const force = Boolean(req.body?.force);

    const resolved = await ensureMatchWithEnemies(matchId);
    if (!resolved) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    const ddragonVersion = await getLatestDdragonVersion();
    if (!force) {
      const cached = db
        .prepare('SELECT analysis_json FROM match_comp_analyses WHERE team_id = ? AND match_id = ?')
        .get(FIXED_TEAM_ID, matchId) as { analysis_json: string } | undefined;
      if (cached) {
        const parsedCached = JSON.parse(cached.analysis_json);
        if (Number(parsedCached?.draftVersion || 1) >= 2) {
          res.json({
            matchId,
            enemies: resolved.enemies,
            bans: resolved.bans,
            analysis: parsedCached,
            ddragonVersion,
          });
          return;
        }
      }
    }

    if (resolved.enemies.length === 0) {
      res.status(400).json({
        error: '상대 팀 챔피언 정보를 불러오지 못했습니다. Riot 동기화 또는 키 상태를 확인해 주세요.',
      });
      return;
    }

    try {
      // Build recent champion pools per participating squad member for realistic What-If picks
      const recentRows = db
        .prepare(
          'SELECT payload_json FROM matches WHERE team_id = ? ORDER BY game_creation DESC LIMIT 60'
        )
        .all(FIXED_TEAM_ID) as Array<{ payload_json: string }>;
      const poolByMember = new Map<string, Map<string, { games: number; wins: number }>>();
      recentRows.forEach((r) => {
        try {
          const m = JSON.parse(r.payload_json) as AnalyzedMatch;
          (m.players || []).forEach((pl) => {
            const key = pl.memberKey || pl.displayName;
            if (!key) return;
            const cMap = poolByMember.get(key) || new Map<string, { games: number; wins: number }>();
            const prev = cMap.get(pl.championName) || { games: 0, wins: 0 };
            prev.games += 1;
            if (m.win) prev.wins += 1;
            cMap.set(pl.championName, prev);
            poolByMember.set(key, cMap);
          });
        } catch {
          // ignore malformed row
        }
      });

      const memberChampionPools = resolved.match.players.map((pl) => {
        const key = pl.memberKey || pl.displayName;
        const cMap = poolByMember.get(key);
        const topList = cMap
          ? Array.from(cMap.entries())
              .sort((a, b) => b[1].games - a[1].games || b[1].wins - a[1].wins)
              .slice(0, 6)
              .map(
                ([champ, st]) =>
                  `${champ}(${st.games}판 ${Math.round((st.wins / st.games) * 100)}%)`
              )
              .join(', ')
          : '기록 부족';
        return {
          role: pl.role,
          displayName: pl.displayName,
          poolSummary: topList,
        };
      });

      const analysis = await generateMatchCompEarlyAnalysis({
        match: resolved.match,
        enemies: resolved.enemies,
        memberChampionPools,
      });

      db.prepare(`
        INSERT INTO match_comp_analyses (match_id, team_id, analysis_json, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(match_id) DO UPDATE SET
          analysis_json = excluded.analysis_json,
          created_at = excluded.created_at
      `).run(matchId, FIXED_TEAM_ID, JSON.stringify(analysis), analysis.createdAt);

      res.json({
        matchId,
        enemies: resolved.enemies,
        bans: resolved.bans,
        analysis,
        ddragonVersion,
      });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '경기 조합 AI 분석 중 오류가 발생했습니다.' });
    }
  });

  // Get cached per-match deep AI review (5 players + 4-phase objectives)
  app.get('/api/matches/:matchId/deep-review', (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const row = db
      .prepare('SELECT payload_json FROM matches WHERE team_id = ? AND match_id = ?')
      .get(FIXED_TEAM_ID, matchId) as { payload_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    const cached = db
      .prepare('SELECT review_json FROM match_deep_reviews WHERE team_id = ? AND match_id = ?')
      .get(FIXED_TEAM_ID, matchId) as { review_json: string } | undefined;

    res.json({
      matchId,
      review: cached ? JSON.parse(cached.review_json) : null,
    });
  });

  // Generate (or force-refresh) per-match deep AI coaching review (auto-upgrades timeline playerDetails if missing)
  app.post('/api/matches/:matchId/deep-review', async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const force = Boolean(req.body?.force);

    const row = db
      .prepare('SELECT payload_json, note FROM matches WHERE team_id = ? AND match_id = ?')
      .get(FIXED_TEAM_ID, matchId) as { payload_json: string; note: string } | undefined;
    if (!row) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    let match = JSON.parse(row.payload_json) as AnalyzedMatch;

    if (!force) {
      const cached = db
        .prepare('SELECT review_json FROM match_deep_reviews WHERE team_id = ? AND match_id = ?')
        .get(FIXED_TEAM_ID, matchId) as { review_json: string } | undefined;
      if (cached) {
        res.json({
          matchId,
          review: JSON.parse(cached.review_json),
          upgradedMatch: null,
        });
        return;
      }
    }

    // Ensure detailed playerDetails + extended opponent KPIs exist before AI review
    let upgradedMatch: AnalyzedMatch | null = null;
    const needsTimelineEnrichment =
      (match.objectiveWindows.length > 0 && !match.objectiveWindows[0]?.playerDetails) ||
      (match.deathEvents.length > 0 && match.deathEvents[0]?.unspentGoldAtDeath === undefined);
    const needsEnemyKpiEnrichment =
      !Array.isArray(match.enemies) ||
      match.enemies.length < 5 ||
      typeof match.enemies[0]?.vspm !== 'number';

    if (needsTimelineEnrichment) {
      const apiKey = process.env.RIOT_API_KEY?.trim();
      if (apiKey) {
        try {
          const teamRow = ensureFixedSquadTeam();
          const region = (teamRow.region as RegionCode) || 'kr';
          const roster = JSON.parse(teamRow.roster_json) as RosterMember[];
          const reanalyzed = await reanalyzeSingleMatchFromRiot({
            region,
            matchId,
            roster,
            apiKey,
          });
          if (reanalyzed) {
            match = { ...reanalyzed, note: row.note || match.note || '' };
            insertMatches(FIXED_TEAM_ID, [match]);
            upgradedMatch = match;
          }
        } catch {
          // Non-fatal: continue AI review with existing stored match telemetry
        }
      }
    } else if (needsEnemyKpiEnrichment) {
      const enriched = await ensureMatchWithEnemies(matchId);
      if (enriched && enriched.enemies.length >= 5 && typeof enriched.enemies[0]?.vspm === 'number') {
        match = enriched.match;
        upgradedMatch = enriched.match;
      }
    }

    try {
      const review = await generateMatchDeepReview({ match });
      db.prepare(`
        INSERT INTO match_deep_reviews (match_id, team_id, review_json, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(match_id) DO UPDATE SET
          review_json = excluded.review_json,
          created_at = excluded.created_at
      `).run(matchId, FIXED_TEAM_ID, JSON.stringify(review), review.createdAt);

      res.json({
        matchId,
        review,
        upgradedMatch,
      });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '경기 심층 AI 복기 생성 중 오류가 발생했습니다.' });
    }
  });

  // Batch-backfill extended opponent KPIs (vspm, cspm, dpm, kp, obj/turret dmg, cc) for stored matches
  app.post('/api/matches/enrich-enemies', async (req, res) => {
    const apiKey = process.env.RIOT_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({ error: 'RIOT_API_KEY가 설정되어 있지 않습니다.' });
      return;
    }
    const rawLimit = Number(req.body?.limit ?? 15);
    const limit = Math.max(1, Math.min(35, Number.isFinite(rawLimit) ? rawLimit : 15));

    const rows = db
      .prepare(
        'SELECT match_id, payload_json FROM matches WHERE team_id = ? ORDER BY game_creation DESC LIMIT ?'
      )
      .all(FIXED_TEAM_ID, limit) as Array<{ match_id: string; payload_json: string }>;

    const teamRow = ensureFixedSquadTeam();
    const region = (teamRow.region as RegionCode) || 'kr';
    let enrichedCount = 0;

    for (const r of rows) {
      const match = JSON.parse(r.payload_json) as AnalyzedMatch;
      if (
        Array.isArray(match.enemies) &&
        match.enemies.length >= 5 &&
        typeof match.enemies[0]?.vspm === 'number'
      ) {
        continue;
      }
      try {
        const fetchedEnemies = await fetchEnemyLineupForMatch({
          region,
          matchId: r.match_id,
          ourTeamId: match.ourTeamId,
          apiKey,
        });
        if (fetchedEnemies.length > 0) {
          const updated: AnalyzedMatch = { ...match, enemies: fetchedEnemies };
          db.prepare(
            'UPDATE matches SET payload_json = ? WHERE team_id = ? AND match_id = ?'
          ).run(JSON.stringify(updated), FIXED_TEAM_ID, r.match_id);
          enrichedCount += 1;
        }
      } catch {
        // Skip transient single-match failure and continue
      }
      await new Promise((resolve) => setTimeout(resolve, 110));
    }

    res.json({
      checked: rows.length,
      enrichedCount,
    });
  });

  // Create improvement action item
  app.post('/api/actions', (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (title.length < 2) {
      res.status(400).json({ error: '과제 제목을 입력해 주세요.' });
      return;
    }

    const teamRow = ensureFixedSquadTeam();
    const roster = JSON.parse(teamRow.roster_json) as RosterMember[];
    const allowedScopes = new Set(['TEAM', ...roster.map((m) => m.memberKey)]);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const difficulty = ['easy', 'medium', 'hard'].includes(req.body?.difficulty)
      ? req.body.difficulty
      : 'easy';
    const rawScope = String(req.body?.targetScope || 'TEAM');
    const targetScope = allowedScopes.has(rawScope) ? rawScope : 'TEAM';
    const matchedMember = roster.find((m) => m.memberKey === targetScope);
    const defaultTargetName = matchedMember ? matchedMember.displayName : '팀 전체';

    db.prepare(`
      INSERT INTO action_items (
        id, team_id, metric_key, difficulty, target_scope, target_name,
        title, current_value, goal_value, how_to_execute, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `).run(
      id,
      FIXED_TEAM_ID,
      String(req.body?.metricKey || 'vision_habits').slice(0, 40),
      difficulty,
      targetScope,
      String(req.body?.targetName || defaultTargetName).trim().slice(0, 50),
      title,
      String(req.body?.currentValue || '-').trim().slice(0, 80),
      String(req.body?.goalValue || '-').trim().slice(0, 80),
      String(req.body?.howToExecute || '').trim().slice(0, 300),
      now
    );

    res.status(201).json(getTeamBundle());
  });

  // Toggle action item status
  app.patch('/api/actions/:actionId', (req, res) => {
    const actionId = String(req.params.actionId || '').trim();
    const status = req.body?.status === 'done' ? 'done' : 'open';

    const result = db
      .prepare('UPDATE action_items SET status = ? WHERE team_id = ? AND id = ?')
      .run(status, FIXED_TEAM_ID, actionId);

    if (result.changes === 0) {
      res.status(404).json({ error: '개선 과제를 찾을 수 없습니다.' });
      return;
    }
    res.json(getTeamBundle());
  });

  // Delete action item
  app.delete('/api/actions/:actionId', (req, res) => {
    const actionId = String(req.params.actionId || '').trim();
    db.prepare('DELETE FROM action_items WHERE team_id = ? AND id = ?').run(
      FIXED_TEAM_ID,
      actionId
    );
    res.json(getTeamBundle());
  });

  // Mount Vite dev server or production static files
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RiftPulse server running on http://0.0.0.0:${PORT}`);

    if (
      process.env.DISCORD_BOT_TOKEN?.trim() &&
      process.env.DISABLE_DISCORD_BOT?.trim().toLowerCase() !== 'true'
    ) {
      import('./server/discord/bot.ts')
        .then(({ startDiscordBot }) => startDiscordBot())
        .catch((err) => {
          console.error(
            '[Discord Bot] 자동 시작 실패 (웹 대시보드는 정상 동작합니다):',
            err instanceof Error ? err.message : err
          );
        });
    }
  });
}

startServer();
