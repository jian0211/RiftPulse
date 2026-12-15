import type { ChampionArchetypeId } from '@riftpulse/domain';
import { resolveArchetypeMeta, round1, round2 } from './domainAdapters.ts';
import type {
  ComparedMemberMatchEntry,
  MemberEnemyArchetypeMatchup,
  MemberEnemyChampionMatchup,
  MemberEnemyTeamThreat,
  MemberMatchEntry,
  MemberProfileDeepDive,
} from './types.ts';

function isComparedEntry(entry: MemberMatchEntry): entry is ComparedMemberMatchEntry {
  return entry.enemy !== null;
}

function computeVsEnemyArchetypes(comparedEntries: ComparedMemberMatchEntry[]): {
  vsEnemyArchetypes: MemberEnemyArchetypeMatchup[];
  weakestArchetype: MemberEnemyArchetypeMatchup | null;
  strongestArchetype: MemberEnemyArchetypeMatchup | null;
} {
  const vsEnemyArchMap = new Map<
    ChampionArchetypeId,
    { label: string; shortTag: string; list: ComparedMemberMatchEntry[] }
  >();

  for (const e of comparedEntries) {
    const eArch = resolveArchetypeMeta(e.enemy.championName, e.enemy.role);
    const existing = vsEnemyArchMap.get(eArch.id);
    if (existing) {
      existing.list.push(e);
    } else {
      vsEnemyArchMap.set(eArch.id, {
        label: eArch.label,
        shortTag: eArch.shortTag,
        list: [e],
      });
    }
  }

  const vsEnemyArchetypes: MemberEnemyArchetypeMatchup[] = Array.from(vsEnemyArchMap.entries())
    .map(([archetypeId, { label, shortTag, list }]) => {
      const g = list.length;
      const wins = list.filter((x) => x.match.win).length;
      const totalK = list.reduce((s, x) => s + x.me.kills, 0);
      const totalD = list.reduce((s, x) => s + x.me.deaths, 0);
      const totalA = list.reduce((s, x) => s + x.me.assists, 0);
      const sampleEnemies = Array.from(new Set(list.map((x) => x.enemy.championName))).slice(0, 4);
      return {
        archetypeId,
        label,
        shortTag,
        games: g,
        wins,
        losses: g - wins,
        winRate: Math.round((wins / g) * 100),
        avgGoldDiff15: Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g),
        avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
        avgKda: round2((totalK + totalA) / Math.max(1, totalD)),
        sampleEnemies,
      };
    })
    .sort((a, b) => b.games - a.games || a.winRate - b.winRate);

  const meaningfulArchMatchups = vsEnemyArchetypes.filter((a) => a.games >= 2);
  const archPool = meaningfulArchMatchups.length > 0 ? meaningfulArchMatchups : vsEnemyArchetypes;
  const weakestArchetype =
    [...archPool].sort(
      (a, b) => a.winRate - b.winRate || a.avgGoldDiff15 - b.avgGoldDiff15 || b.games - a.games
    )[0] ?? null;
  const strongestArchetype =
    [...archPool]
      .filter(
        (a) =>
          !weakestArchetype ||
          a.archetypeId !== weakestArchetype.archetypeId ||
          archPool.length === 1
      )
      .sort(
        (a, b) => b.winRate - a.winRate || b.avgGoldDiff15 - a.avgGoldDiff15 || b.games - a.games
      )[0] ?? null;

  return { vsEnemyArchetypes, weakestArchetype, strongestArchetype };
}

function computeEnemyChampionMatchups(comparedEntries: ComparedMemberMatchEntry[]): {
  hardestMatchups: MemberEnemyChampionMatchup[];
  bestMatchups: MemberEnemyChampionMatchup[];
} {
  const vsEnemyChampMap = new Map<string, ComparedMemberMatchEntry[]>();
  for (const e of comparedEntries) {
    const arr = vsEnemyChampMap.get(e.enemy.championName) ?? [];
    arr.push(e);
    vsEnemyChampMap.set(e.enemy.championName, arr);
  }

  const allEnemyChampMatchups: MemberEnemyChampionMatchup[] = [];
  for (const [championName, list] of vsEnemyChampMap.entries()) {
    const first = list[0];
    if (!first) continue;
    const g = list.length;
    const wins = list.filter((x) => x.match.win).length;
    const enemyRole = first.enemy.role;
    const arch = resolveArchetypeMeta(championName, enemyRole);
    allEnemyChampMatchups.push({
      championName,
      role: enemyRole,
      archetypeTag: arch.shortTag,
      games: g,
      wins,
      losses: g - wins,
      winRate: Math.round((wins / g) * 100),
      avgGoldDiff15: Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g),
      avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
      avgKills: round1(list.reduce((s, x) => s + x.me.kills, 0) / g),
      avgDeaths: round1(list.reduce((s, x) => s + x.me.deaths, 0) / g),
      avgRoleScore: Math.round(list.reduce((s, x) => s + x.threeLayerScore, 0) / g),
      myChampions: Array.from(new Set(list.map((x) => x.me.championName))).slice(0, 3),
    });
  }

  // Hardest matchups: prioritize repeated losses or severe negative GD@15
  const hardestMatchups = [...allEnemyChampMatchups]
    .filter((m) => m.losses >= 1 && (m.winRate <= 50 || m.avgGoldDiff15 < -250))
    .sort((a, b) => {
      const scoreA = a.losses * 35 + (100 - a.winRate) * 0.5 + Math.max(0, -a.avgGoldDiff15) / 40;
      const scoreB = b.losses * 35 + (100 - b.winRate) * 0.5 + Math.max(0, -b.avgGoldDiff15) / 40;
      return scoreB - scoreA;
    })
    .slice(0, 4);

  const hardestSet = new Set(hardestMatchups.map((m) => m.championName));
  const bestMatchups = [...allEnemyChampMatchups]
    .filter(
      (m) =>
        !hardestSet.has(m.championName) && m.wins >= 1 && (m.winRate >= 50 || m.avgGoldDiff15 > 250)
    )
    .sort((a, b) => {
      const scoreA = a.wins * 35 + a.winRate * 0.5 + Math.max(0, a.avgGoldDiff15) / 40;
      const scoreB = b.wins * 35 + b.winRate * 0.5 + Math.max(0, b.avgGoldDiff15) / 40;
      return scoreB - scoreA;
    })
    .slice(0, 4);

  return { hardestMatchups, bestMatchups };
}

function computeEnemyTeamThreats(entries: MemberMatchEntry[]): MemberEnemyTeamThreat[] {
  const enemyTeamMap = new Map<string, { games: number; wins: number; deaths: number }>();
  for (const e of entries) {
    const seen = new Set<string>();
    for (const en of e.match.enemies ?? []) {
      if (seen.has(en.championName)) continue;
      seen.add(en.championName);
      const cur = enemyTeamMap.get(en.championName) ?? { games: 0, wins: 0, deaths: 0 };
      cur.games += 1;
      if (e.match.win) cur.wins += 1;
      cur.deaths += e.me.deaths;
      enemyTeamMap.set(en.championName, cur);
    }
  }

  return Array.from(enemyTeamMap.entries())
    .filter(([, v]) => v.games >= 2 && v.games - v.wins >= 2)
    .map(([championName, v]) => ({
      championName,
      games: v.games,
      wins: v.wins,
      losses: v.games - v.wins,
      winRate: Math.round((v.wins / v.games) * 100),
      avgDeathsAgainst: round1(v.deaths / v.games),
    }))
    .sort((a, b) => a.winRate - b.winRate || b.losses - a.losses)
    .slice(0, 5);
}

function computeTopKillers(
  entries: MemberMatchEntry[],
  memberKey: string
): Array<{ championName: string; deaths: number }> {
  const killerCounts = new Map<string, number>();
  for (const e of entries) {
    for (const d of e.match.deathEvents) {
      if (d.victimMemberKey === memberKey && d.killerChampion) {
        killerCounts.set(d.killerChampion, (killerCounts.get(d.killerChampion) ?? 0) + 1);
      }
    }
  }
  return Array.from(killerCounts.entries())
    .map(([championName, deaths]) => ({ championName, deaths }))
    .sort((a, b) => b.deaths - a.deaths)
    .slice(0, 4);
}

export function computeMatchupAnalysis(
  entries: MemberMatchEntry[],
  memberKey: string
): MemberProfileDeepDive['matchupAnalysis'] {
  const comparedEntries = entries.filter(isComparedEntry);
  const { vsEnemyArchetypes, weakestArchetype, strongestArchetype } =
    computeVsEnemyArchetypes(comparedEntries);
  const { hardestMatchups, bestMatchups } = computeEnemyChampionMatchups(comparedEntries);
  const enemyTeamThreats = computeEnemyTeamThreats(entries);
  const topKillers = computeTopKillers(entries, memberKey);

  return {
    comparedGames: comparedEntries.length,
    vsEnemyArchetypes,
    weakestArchetype,
    strongestArchetype,
    hardestMatchups,
    bestMatchups,
    enemyTeamThreats,
    topKillers,
  };
}
