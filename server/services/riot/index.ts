import { ROLES } from '../../../src/types/analytics.ts';
import type {
  AnalyzedMatch,
  DraftBanSlot,
  EnemyPlayerSlot,
  RegionCode,
  Role,
  RosterMember,
} from '../../../src/types/analytics.ts';
import { getLatestDdragonVersion } from '../ddragonService.ts';
import {
  getAllowedRegionHost,
  RiotApiError,
  riotFetch,
  sleep,
  validateMatchId,
  validateRiotIdPart,
} from './client.ts';
import {
  classifyRiftZone,
  extractMatchNumericId,
  mapRiotPosition,
  MIN_FLEX_ROSTER_COUNT,
} from './constants.ts';
import { extractBansFromDetail, parseRiotMatchAndTimeline } from './timelineAnalyzer.ts';

export {
  RiotApiError,
  getAllowedRegionHost,
  validateMatchId,
  validateRiotIdPart,
} from './client.ts';
export { classifyRiftZone } from './constants.ts';

const CHAMPION_MAP_TTL_MS = 6 * 60 * 60 * 1000;
const DDRAGON_CHAMPION_TIMEOUT_MS = 5_000;

let cachedChampionIdMap: Map<number, string> | null = null;
let cachedChampionIdMapAt = 0;

export async function getChampionIdMap(): Promise<Map<number, string>> {
  const now = Date.now();
  if (cachedChampionIdMap && now - cachedChampionIdMapAt < CHAMPION_MAP_TTL_MS) {
    return cachedChampionIdMap;
  }
  try {
    const ver = await getLatestDdragonVersion();
    const cRes = await fetch(
      `https://ddragon.leagueoflegends.com/cdn/${ver}/data/en_US/champion.json`,
      { signal: AbortSignal.timeout(DDRAGON_CHAMPION_TIMEOUT_MS) }
    );
    if (!cRes.ok) {
      return cachedChampionIdMap || new Map<number, string>();
    }
    const cJson = (await cRes.json()) as {
      data?: Record<string, { key?: string; id?: string }>;
    };
    const map = new Map<number, string>();
    if (cJson?.data) {
      Object.values(cJson.data).forEach((entry) => {
        const numKey = Number(entry.key);
        if (Number.isFinite(numKey) && entry.id) {
          map.set(numKey, entry.id);
        }
      });
    }
    if (map.size > 0) {
      cachedChampionIdMap = map;
      cachedChampionIdMapAt = now;
      return map;
    }
  } catch {
    // Non-fatal: fallback to cached or empty map
  }
  return cachedChampionIdMap || new Map<number, string>();
}

export interface RiotSyncRawResult {
  updatedRoster: RosterMember[];
  matches: AnalyzedMatch[];
  candidateCount: number;
  skippedExistingCount: number;
  remainingCandidates: number;
  rateLimitedPartial: boolean;
}

export async function syncTeamMatchesFromRiot(params: {
  region: RegionCode;
  roster: RosterMember[];
  matchCount?: number;
  batchLimit?: number;
  startTimeSec?: number;
  endTimeSec?: number;
  existingMatchIds?: Set<string>;
  apiKey: string;
}): Promise<RiotSyncRawResult> {
  const host = getAllowedRegionHost(params.region);
  const targetPool = Math.min(300, Math.max(5, params.matchCount || 20));
  const batchLimit = Math.min(35, Math.max(5, params.batchLimit || Math.min(25, targetPool)));
  const existingIds = params.existingMatchIds || new Set<string>();
  const hasTimeRange =
    typeof params.startTimeSec === 'number' || typeof params.endTimeSec === 'number';

  const validRoster = params.roster.filter(
    (m) => m.gameName.trim() && m.tagLine.trim()
  );
  if (validRoster.length < MIN_FLEX_ROSTER_COUNT) {
    throw new RiotApiError(
      400,
      'EMPTY_ROSTER',
      `${MIN_FLEX_ROSTER_COUNT}인 이상 팀 경기 수집을 위해 최소 ${MIN_FLEX_ROSTER_COUNT}명 이상의 멤버 Riot ID(닉네임#태그)가 필요합니다.`
    );
  }

  // 1. Resolve PUUIDs via Account-V1 for all 6 members (reuse cached PUUID if available)
  const updatedRoster: RosterMember[] = [];
  for (const member of params.roster) {
    if (!member.gameName.trim() || !member.tagLine.trim()) {
      updatedRoster.push(member);
      continue;
    }
    if (member.puuid) {
      updatedRoster.push(member);
      continue;
    }
    const gName = validateRiotIdPart(member.gameName, 24);
    const tLine = validateRiotIdPart(member.tagLine, 10);
    const accountUrl = `https://${host}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gName)}/${encodeURIComponent(tLine)}`;
    const account = await riotFetch<{ puuid: string; gameName: string; tagLine: string }>(
      accountUrl,
      params.apiKey
    );
    updatedRoster.push({
      ...member,
      gameName: account.gameName,
      tagLine: account.tagLine,
      puuid: account.puuid,
    });
    await sleep(80);
  }

  const resolvedMembers = updatedRoster.filter((r) => Boolean(r.puuid));
  if (resolvedMembers.length < MIN_FLEX_ROSTER_COUNT) {
    throw new RiotApiError(
      400,
      'NO_PUUID',
      `PUUID를 조회할 수 있는 멤버가 ${MIN_FLEX_ROSTER_COUNT}명 미만입니다. Riot ID를 확인해 주세요.`
    );
  }

  // 2. Fetch Ranked Flex 5v5 (queue=440) match IDs per member with season time range & pagination
  const maxPagesPerMember = hasTimeRange || targetPool > 80 ? 4 : 1;
  const pageSize = hasTimeRange || targetPool > 30 ? 100 : 60;
  const matchFrequency = new Map<string, number>();

  for (const member of resolvedMembers) {
    const uniqueForMember = new Set<string>();
    for (let page = 0; page < maxPagesPerMember; page += 1) {
      const startOffset = page * pageSize;
      const query = new URLSearchParams({
        queue: '440',
        start: String(startOffset),
        count: String(pageSize),
      });
      if (typeof params.startTimeSec === 'number') {
        query.set('startTime', String(Math.floor(params.startTimeSec)));
      }
      if (typeof params.endTimeSec === 'number') {
        query.set('endTime', String(Math.floor(params.endTimeSec)));
      }
      const idsUrl = `https://${host}/lol/match/v5/matches/by-puuid/${encodeURIComponent(member.puuid!)}/ids?${query.toString()}`;
      const memberMatchIds = await riotFetch<string[]>(idsUrl, params.apiKey).catch(
        (err) => {
          if (
            err instanceof RiotApiError &&
            (err.code === 'RIOT_KEY_INVALID' || err.code === 'RIOT_RATE_LIMIT')
          ) {
            throw err;
          }
          return [] as string[];
        }
      );
      for (const mid of memberMatchIds) {
        uniqueForMember.add(mid);
      }
      await sleep(75);
      if (memberMatchIds.length < pageSize) {
        break;
      }
    }
    for (const mid of uniqueForMember) {
      matchFrequency.set(mid, (matchFrequency.get(mid) || 0) + 1);
    }
  }

  const squadCandidateIds = Array.from(matchFrequency.entries())
    .filter(([, coCount]) => coCount >= MIN_FLEX_ROSTER_COUNT)
    .map(([mid]) => mid)
    .sort((a, b) => {
      const na = extractMatchNumericId(a);
      const nb = extractMatchNumericId(b);
      return nb > na ? 1 : nb < na ? -1 : 0;
    })
    .slice(0, targetPool);

  const rosterByPuuid = new Map<string, RosterMember>();
  updatedRoster.forEach((r) => {
    if (r.puuid) rosterByPuuid.set(r.puuid, r);
  });

  const uncachedCandidates: string[] = [];
  let skippedExistingCount = 0;
  for (const rawMatchId of squadCandidateIds) {
    const matchId = validateMatchId(rawMatchId);
    if (existingIds.has(matchId)) {
      skippedExistingCount += 1;
    } else {
      uncachedCandidates.push(matchId);
    }
  }

  const batchToFetch = uncachedCandidates.slice(0, batchLimit);
  const analyzedMatches: AnalyzedMatch[] = [];
  let rateLimitedPartial = false;

  for (const matchId of batchToFetch) {
    const matchUrl = `https://${host}/lol/match/v5/matches/${encodeURIComponent(matchId)}`;
    const timelineUrl = `https://${host}/lol/match/v5/matches/${encodeURIComponent(matchId)}/timeline`;

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detail = await riotFetch<any>(matchUrl, params.apiKey);
      await sleep(110);

      // Strictly keep Ranked Flex 5v5 (queueId === 440), Summoner's Rift (mapId === 11), non-remakes (>= 5 min)
      if (
        Number(detail?.info?.queueId) !== 440 ||
        detail?.info?.mapId !== 11 ||
        (detail?.info?.gameDuration || 0) < 300
      ) {
        continue;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const timeline = await riotFetch<any>(timelineUrl, params.apiKey);
      await sleep(110);

      const championIdMap = await getChampionIdMap();
      const parsed = parseRiotMatchAndTimeline(detail, timeline, rosterByPuuid, championIdMap);
      if (parsed) {
        analyzedMatches.push(parsed);
      }
    } catch (err) {
      if (err instanceof RiotApiError && err.code === 'RIOT_RATE_LIMIT') {
        if (analyzedMatches.length > 0) {
          rateLimitedPartial = true;
          break;
        }
        throw err;
      }
      throw err;
    }
  }

  const remainingCandidates = Math.max(0, uncachedCandidates.length - analyzedMatches.length);

  return {
    updatedRoster,
    matches: analyzedMatches,
    candidateCount: squadCandidateIds.length,
    skippedExistingCount,
    remainingCandidates,
    rateLimitedPartial,
  };
}

/**
 * Lightweight 1-call backfill to fetch the 5 enemy champions, roles, and 10 draft bans
 * for an existing stored match.
 */
export async function fetchDraftBackfillForMatch(params: {
  region: RegionCode;
  matchId: string;
  ourTeamId: 100 | 200;
  apiKey: string;
}): Promise<{ enemies: EnemyPlayerSlot[]; bans: DraftBanSlot[] }> {
  const host = getAllowedRegionHost(params.region);
  const safeId = validateMatchId(params.matchId);
  const matchUrl = `https://${host}/lol/match/v5/matches/${encodeURIComponent(safeId)}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const detail = await riotFetch<any>(matchUrl, params.apiKey);
  const championIdMap = await getChampionIdMap();
  const bans = extractBansFromDetail(detail, championIdMap);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const participants: any[] = detail?.info?.participants || [];
  const enemyParts = participants.filter((p) => Number(p.teamId) !== params.ourTeamId);
  if (enemyParts.length === 0) return { enemies: [], bans };

  const SUPPORT_ITEM_IDS = new Set<number>([
    3865, 3866, 3867, 3869, 3870, 3871, 3876, 3877,
  ]);
  const hasSupportItem = (p: (typeof participants)[0]): boolean => {
    const items = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6];
    return items.some((id) => SUPPORT_ITEM_IDS.has(Number(id || 0))) || p.role === 'SUPPORT';
  };
  const hasSmite = (p: (typeof participants)[0]): boolean =>
    Number(p.summoner1Id) === 11 || Number(p.summoner2Id) === 11;
  const getTotalCs = (p: (typeof participants)[0]): number =>
    Number(p.totalMinionsKilled || 0) + Number(p.neutralMinionsKilled || 0);

  const assigned = new Map<number, Role>();
  const usedRoles = new Set<Role>();
  const posCounts = new Map<Role, number>();
  enemyParts.forEach((p) => {
    const mapped = mapRiotPosition(p.teamPosition);
    if (mapped) posCounts.set(mapped, (posCounts.get(mapped) || 0) + 1);
  });
  enemyParts.forEach((p) => {
    const mapped = mapRiotPosition(p.teamPosition);
    if (mapped && posCounts.get(mapped) === 1 && !usedRoles.has(mapped)) {
      assigned.set(p.participantId, mapped);
      usedRoles.add(mapped);
    }
  });

  let remaining = enemyParts.filter((p) => !assigned.has(p.participantId));
  if (!usedRoles.has('JUG') && remaining.length > 0) {
    const jug = remaining
      .filter((p) => hasSmite(p))
      .sort((a, b) => Number(b.neutralMinionsKilled || 0) - Number(a.neutralMinionsKilled || 0))[0];
    if (jug) {
      assigned.set(jug.participantId, 'JUG');
      usedRoles.add('JUG');
      remaining = remaining.filter((p) => p.participantId !== jug.participantId);
    }
  }
  if (!usedRoles.has('SUP') && remaining.length > 0) {
    const sup = remaining
      .filter((p) => hasSupportItem(p) || mapRiotPosition(p.individualPosition) === 'SUP')
      .sort((a, b) => getTotalCs(a) - getTotalCs(b))[0];
    if (sup) {
      assigned.set(sup.participantId, 'SUP');
      usedRoles.add('SUP');
      remaining = remaining.filter((p) => p.participantId !== sup.participantId);
    }
  }
  remaining.forEach((p) => {
    const ind = mapRiotPosition(p.individualPosition);
    if (ind && !usedRoles.has(ind)) {
      assigned.set(p.participantId, ind);
      usedRoles.add(ind);
    }
  });
  const stillLeft = enemyParts
    .filter((p) => !assigned.has(p.participantId))
    .sort((a, b) => getTotalCs(b) - getTotalCs(a));
  const openRoles = ROLES.filter((r) => !usedRoles.has(r));
  stillLeft.forEach((p, idx) => {
    assigned.set(p.participantId, openRoles[idx] || ROLES[idx % 5]);
  });

  const durationSec = Math.max(60, Number(detail?.info?.gameDuration || 1800));
  const durationMin = Math.max(1, durationSec / 60);
  const enemyTeamTotalKills = Math.max(
    1,
    enemyParts.reduce((sum, p) => sum + Number(p.kills || 0), 0)
  );
  const enemyTeamTotalGold = Math.max(
    1,
    enemyParts.reduce((sum, p) => sum + Number(p.goldEarned || 0), 0)
  );
  const enemyTeamTotalDamage = Math.max(
    1,
    enemyParts.reduce((sum, p) => sum + Number(p.totalDamageDealtToChampions || 0), 0)
  );

  const enemies: EnemyPlayerSlot[] = enemyParts
    .map((p) => {
      const kills = Number(p.kills || 0);
      const deaths = Number(p.deaths || 0);
      const assists = Number(p.assists || 0);
      const visionScore = Number(p.visionScore || 0);
      const totalCs =
        Number(p.totalMinionsKilled || 0) + Number(p.neutralMinionsKilled || 0);
      const goldEarned = Math.max(1, Number(p.goldEarned || 0));
      const damageToChampions = Number(p.totalDamageDealtToChampions || 0);
      const eGoldShare = Number(((goldEarned / enemyTeamTotalGold) * 100).toFixed(1));
      const eDmgShare = Number(((damageToChampions / enemyTeamTotalDamage) * 100).toFixed(1));
      return {
        role: assigned.get(p.participantId) || 'MID',
        championName: p.championName || 'Unknown',
        kills,
        deaths,
        assists,
        visionScore,
        vspm: Number((visionScore / durationMin).toFixed(2)),
        wardsPlaced: Number(p.wardsPlaced || 0),
        wardsKilled: Number(p.wardsKilled || 0),
        controlWardsBought: Number(p.visionWardsBoughtInGame || 0),
        cspm: Number((totalCs / durationMin).toFixed(1)),
        goldEarned,
        gpm: Math.round(goldEarned / durationMin),
        damageToChampions,
        dpm: Math.round(damageToChampions / durationMin),
        damageShare: Math.round(eDmgShare),
        damagePerGoldRatio: Number((eDmgShare / Math.max(1, eGoldShare)).toFixed(2)),
        damageDealtToObjectives: Number(p.damageDealtToObjectives || 0),
        damageDealtToTurrets: Number(p.damageDealtToTurrets || 0),
        timeCCingOthers: Math.round(Number(p.timeCCingOthers || 0)),
        damageSelfMitigated: Number(p.damageSelfMitigated || 0),
        killParticipation: Math.min(
          100,
          Math.round(((kills + assists) / enemyTeamTotalKills) * 100)
        ),
      };
    })
    .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));

  return { enemies, bans };
}

export async function fetchEnemyLineupForMatch(params: {
  region: RegionCode;
  matchId: string;
  ourTeamId: 100 | 200;
  apiKey: string;
}): Promise<EnemyPlayerSlot[]> {
  const { enemies } = await fetchDraftBackfillForMatch(params);
  return enemies;
}

/**
 * Re-fetches detail + timeline for a single existing match so older cached matches
 * immediately gain 4-phase objective situational analysis, enemies[], bans[], and missedOpportunities[].
 */
export async function reanalyzeSingleMatchFromRiot(params: {
  region: RegionCode;
  matchId: string;
  roster: RosterMember[];
  apiKey: string;
}): Promise<AnalyzedMatch | null> {
  const host = getAllowedRegionHost(params.region);
  const safeId = validateMatchId(params.matchId);
  const matchUrl = `https://${host}/lol/match/v5/matches/${encodeURIComponent(safeId)}`;
  const timelineUrl = `https://${host}/lol/match/v5/matches/${encodeURIComponent(safeId)}/timeline`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const detail = await riotFetch<any>(matchUrl, params.apiKey);
  await sleep(90);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const timeline = await riotFetch<any>(timelineUrl, params.apiKey);

  const rosterByPuuid = new Map<string, RosterMember>();
  params.roster.forEach((r) => {
    if (r.puuid) rosterByPuuid.set(r.puuid, r);
  });

  const championIdMap = await getChampionIdMap();
  return parseRiotMatchAndTimeline(detail, timeline, rosterByPuuid, championIdMap);
}

/**
 * Fetches the full official Riot Match-V5 timeline JSON for a single match.
 */
export async function fetchRawMatchTimeline(params: {
  region: RegionCode;
  matchId: string;
  apiKey: string;
}): Promise<unknown> {
  const host = getAllowedRegionHost(params.region);
  const safeId = validateMatchId(params.matchId);
  const timelineUrl = `https://${host}/lol/match/v5/matches/${encodeURIComponent(safeId)}/timeline`;
  return riotFetch<unknown>(timelineUrl, params.apiKey);
}

