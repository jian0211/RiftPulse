import type Database from 'better-sqlite3';
import { getSyncSeasonTimeRange } from '../../src/lib/seasons.ts';
import type {
  AnalyzedMatch,
  DraftBanSlot,
  EnemyPlayerSlot,
  RegionCode,
  Role,
} from '../../src/types/analytics.ts';
import { getRiotApiKey } from '../config/env.ts';
import { FIXED_TEAM_ID } from '../config/roster.ts';
import { db as defaultDb } from '../db/mainDb.ts';
import {
  deleteNonFlexMatches,
  ensureFixedSquadTeam,
  getMatchRow,
  getUpToDateFlexMatchIds,
  listRecentRawMatches,
  parseRosterJson,
  sanitizeFixedRoster,
  updateMatchPayload,
  updateTeamSyncState,
  upsertMatches,
} from '../db/repositories/index.ts';
import {
  fetchDraftBackfillForMatch,
  fetchEnemyLineupForMatch,
  reanalyzeSingleMatchFromRiot,
  RiotApiError,
  syncTeamMatchesFromRiot,
  type RiotSyncRawResult,
} from './riot/index.ts';

export interface TeamSyncResult {
  syncedCount: number;
  candidateCount: number;
  skippedExistingCount: number;
  remainingCandidates: number;
  rateLimitedPartial: boolean;
  deduplicated?: boolean;
}

export interface RiotSyncDependencies {
  syncFromRiot?: typeof syncTeamMatchesFromRiot;
  conn?: Database.Database;
}

const activeSyncByTeam = new Map<string, Promise<TeamSyncResult>>();

/**
 * Single Source of Truth for syncing Ranked Flex 5v5 (queue=440) matches from Riot API.
 * Supports season time ranges (via seasonId) and in-process per-team Mutex coalescing.
 */
export async function syncSquadMatches(
  params: {
    teamId?: string;
    rosterOverride?: unknown;
    seasonId?: string;
    matchCount?: number;
    batchLimit?: number;
    apiKey?: string;
  } = {},
  deps: RiotSyncDependencies = {}
): Promise<TeamSyncResult> {
  const teamId = params.teamId ?? FIXED_TEAM_ID;
  const inflight = activeSyncByTeam.get(teamId);
  if (inflight) {
    const res = await inflight;
    return { ...res, deduplicated: true };
  }

  const apiKey = params.apiKey?.trim() || getRiotApiKey();
  if (!apiKey) {
    throw new RiotApiError(
      503,
      'RIOT_KEY_MISSING',
      '서버에 RIOT_API_KEY가 아직 설정되지 않았습니다. .env 또는 Secrets에 RIOT_API_KEY를 추가하면 6명 중 3인 이상 함께한 최근 자유랭크 5:5 경기를 자동으로 수집할 수 있습니다.'
    );
  }

  const conn = deps.conn ?? defaultDb;
  const syncFn = deps.syncFromRiot ?? syncTeamMatchesFromRiot;

  const task = (async (): Promise<TeamSyncResult> => {
    const teamRow = ensureFixedSquadTeam(conn);
    const prevRoster = parseRosterJson(teamRow.roster_json);
    const roster = params.rosterOverride
      ? sanitizeFixedRoster(params.rosterOverride, prevRoster)
      : prevRoster;
    const region = (teamRow.region as RegionCode) || 'kr';
    const seasonRange = getSyncSeasonTimeRange(params.seasonId);
    const matchCount = Math.min(300, Math.max(5, Number(params.matchCount || 20)));
    const batchLimit = Math.min(35, Math.max(5, Number(params.batchLimit || 25)));
    const existingMatchIds = getUpToDateFlexMatchIds(teamId, conn);

    const raw: RiotSyncRawResult = await syncFn({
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
    updateTeamSyncState({ teamId, roster: raw.updatedRoster, syncedAt: now }, conn);
    deleteNonFlexMatches(teamId, conn);
    if (raw.matches.length > 0) {
      upsertMatches(teamId, raw.matches, conn);
    }

    return {
      syncedCount: raw.matches.length,
      candidateCount: raw.candidateCount,
      skippedExistingCount: raw.skippedExistingCount,
      remainingCandidates: raw.remainingCandidates,
      rateLimitedPartial: raw.rateLimitedPartial,
    };
  })();

  activeSyncByTeam.set(teamId, task);
  try {
    return await task;
  } finally {
    if (activeSyncByTeam.get(teamId) === task) {
      activeSyncByTeam.delete(teamId);
    }
  }
}

export async function ensureMatchWithEnemies(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Promise<{
  match: AnalyzedMatch;
  enemies: EnemyPlayerSlot[];
  bans: DraftBanSlot[];
} | null> {
  const row = getMatchRow(matchId, teamId, conn);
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

  const apiKey = getRiotApiKey();
  if (!apiKey) {
    return { match, enemies: match.enemies || [], bans: match.bans || [] };
  }

  try {
    const teamRow = ensureFixedSquadTeam(conn);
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
    updateMatchPayload(matchId, updatedMatch, teamId, conn);
    return { match: updatedMatch, enemies: nextEnemies, bans: nextBans };
  } catch {
    // Non-fatal: return existing match even if Riot backfill fails transiently
  }

  return { match, enemies: match.enemies || [], bans: match.bans || [] };
}

export function buildMemberChampionPools(
  match: AnalyzedMatch,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Array<{ role: Role; displayName: string; poolSummary: string }> {
  const recentRows = listRecentRawMatches(60, teamId, conn);
  const poolByMember = new Map<string, Map<string, { games: number; wins: number }>>();

  for (const r of recentRows) {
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
      // Ignore malformed row
    }
  }

  return match.players.map((pl) => {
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
}

export async function reanalyzeStoredMatch(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Promise<{ match: AnalyzedMatch; upgraded: boolean } | null> {
  const row = getMatchRow(matchId, teamId, conn);
  if (!row) return null;

  const existing = JSON.parse(row.payload_json) as AnalyzedMatch;
  const hasPhases =
    !existing.objectiveWindows ||
    existing.objectiveWindows.length === 0 ||
    Boolean(existing.objectiveWindows[0]?.setupPhase);

  if (hasPhases && Array.isArray(existing.enemies) && existing.enemies.length >= 5) {
    return {
      match: { ...existing, note: row.note || existing.note || '' },
      upgraded: false,
    };
  }

  const apiKey = getRiotApiKey();
  if (!apiKey) {
    throw new RiotApiError(
      503,
      'RIOT_KEY_MISSING',
      'RIOT_API_KEY가 설정되어 있지 않아 타임라인 재분석을 수행할 수 없습니다.'
    );
  }

  const teamRow = ensureFixedSquadTeam(conn);
  const region = (teamRow.region as RegionCode) || 'kr';
  const roster = parseRosterJson(teamRow.roster_json);
  const upgraded = await reanalyzeSingleMatchFromRiot({
    region,
    matchId,
    roster,
    apiKey,
  });
  if (!upgraded) {
    throw new RiotApiError(400, 'REANALYZE_FAILED', '해당 경기의 타임라인을 재분석하지 못했습니다.');
  }

  const merged: AnalyzedMatch = { ...upgraded, note: row.note || existing.note || '' };
  upsertMatches(teamId, [merged], conn);
  return { match: merged, upgraded: true };
}

export async function enrichStoredMatchForDeepReview(
  matchId: string,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Promise<{ match: AnalyzedMatch; upgradedMatch: AnalyzedMatch | null } | null> {
  const row = getMatchRow(matchId, teamId, conn);
  if (!row) return null;

  let match = JSON.parse(row.payload_json) as AnalyzedMatch;
  let upgradedMatch: AnalyzedMatch | null = null;

  const needsTimelineEnrichment =
    (match.objectiveWindows.length > 0 && !match.objectiveWindows[0]?.playerDetails) ||
    (match.deathEvents.length > 0 && match.deathEvents[0]?.unspentGoldAtDeath === undefined);
  const needsEnemyKpiEnrichment =
    !Array.isArray(match.enemies) ||
    match.enemies.length < 5 ||
    typeof match.enemies[0]?.vspm !== 'number';

  if (needsTimelineEnrichment) {
    const apiKey = getRiotApiKey();
    if (apiKey) {
      try {
        const teamRow = ensureFixedSquadTeam(conn);
        const region = (teamRow.region as RegionCode) || 'kr';
        const roster = parseRosterJson(teamRow.roster_json);
        const reanalyzed = await reanalyzeSingleMatchFromRiot({
          region,
          matchId,
          roster,
          apiKey,
        });
        if (reanalyzed) {
          match = { ...reanalyzed, note: row.note || match.note || '' };
          upsertMatches(teamId, [match], conn);
          upgradedMatch = match;
        }
      } catch {
        // Non-fatal: continue AI review with existing stored match telemetry
      }
    }
  } else if (needsEnemyKpiEnrichment) {
    const enriched = await ensureMatchWithEnemies(matchId, teamId, conn);
    if (enriched && enriched.enemies.length >= 5 && typeof enriched.enemies[0]?.vspm === 'number') {
      match = enriched.match;
      upgradedMatch = enriched.match;
    }
  }

  return { match, upgradedMatch };
}

export async function enrichRecentMatchesEnemies(
  limit: number,
  teamId = FIXED_TEAM_ID,
  conn: Database.Database = defaultDb
): Promise<{ checked: number; enrichedCount: number }> {
  const apiKey = getRiotApiKey();
  if (!apiKey) {
    throw new RiotApiError(503, 'RIOT_KEY_MISSING', 'RIOT_API_KEY가 설정되어 있지 않습니다.');
  }

  const safeLimit = Math.max(1, Math.min(35, Number.isFinite(limit) ? limit : 15));
  const rows = listRecentRawMatches(safeLimit, teamId, conn);
  const teamRow = ensureFixedSquadTeam(conn);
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
        updateMatchPayload(r.match_id, updated, teamId, conn);
        enrichedCount += 1;
      }
    } catch {
      // Skip transient single-match failure and continue
    }
    await new Promise((resolve) => setTimeout(resolve, 110));
  }

  return { checked: rows.length, enrichedCount };
}
