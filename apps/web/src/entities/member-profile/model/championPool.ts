import { type ChampionArchetypeId, scoreToGradeBand } from '@riftpulse/domain';
import { ROLE_LABELS, type Role } from '../../../shared/model/index.ts';
import { resolveArchetypeMeta, round1, round2 } from './domainAdapters.ts';
import type {
  MemberArchetypeStat,
  MemberChampionStat,
  MemberFormGame,
  MemberMatchEntry,
  MemberProfileDeepDive,
  MemberRoleBreakdownItem,
  ThreeLayerEvaluator,
} from './types.ts';

function computeStreak(entries: MemberMatchEntry[]): {
  streakLabel: string;
  streakTone: 'win' | 'loss' | 'none';
} {
  const firstEntry = entries[0];
  if (!firstEntry) {
    return { streakLabel: '직전 패배', streakTone: 'none' };
  }
  const firstResult = firstEntry.match.win;
  let streakCount = 0;
  for (const e of entries) {
    if (e.match.win === firstResult) streakCount += 1;
    else break;
  }
  if (streakCount >= 2) {
    return {
      streakLabel: firstResult ? `${streakCount}연승 중` : `${streakCount}연패 중`,
      streakTone: firstResult ? 'win' : 'loss',
    };
  }
  return {
    streakLabel: firstResult ? '직전 승리' : '직전 패배',
    streakTone: 'none',
  };
}

export function computeRecentForm(
  entries: MemberMatchEntry[]
): MemberProfileDeepDive['recentForm'] {
  const recent10 = entries.slice(0, 10);
  const games: MemberFormGame[] = recent10.map((e) => ({
    matchId: e.match.matchId,
    win: e.match.win,
    championName: e.me.championName,
    role: e.me.role,
    kills: e.me.kills,
    deaths: e.me.deaths,
    assists: e.me.assists,
    kda: e.kda,
    roleScore: e.threeLayerScore,
    roleGrade: e.threeLayerGrade,
    goldDiff15: e.me.goldDiff15,
    gameCreation: e.match.gameCreation,
  }));

  const { streakLabel, streakTone } = computeStreak(entries);
  const recentWinRate = Math.round(
    (recent10.filter((e) => e.match.win).length / Math.max(1, recent10.length)) * 100
  );

  const scores = entries.map((e) => e.threeLayerScore);
  const meanScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((s, v) => s + (v - meanScore) ** 2, 0) / scores.length;
  const scoreStdDev = round1(Math.sqrt(variance));
  // Lower stdDev => higher consistency (stdDev 6 => ~90, stdDev 15 => ~60, stdDev 22 => ~35)
  const consistencyScore = Math.max(20, Math.min(98, Math.round(108 - scoreStdDev * 3.1)));
  const consistencyLabel =
    consistencyScore >= 78
      ? '안정적 일관성'
      : consistencyScore >= 58
        ? '무난한 편차'
        : '기복 관리 필요';

  return {
    games,
    streakLabel,
    streakTone,
    recentWinRate,
    consistencyScore,
    consistencyLabel,
    scoreStdDev,
  };
}

export function computeRoleBreakdown(
  entries: MemberMatchEntry[],
  memberKey: string,
  totalGames: number,
  evaluateThreeLayer?: ThreeLayerEvaluator
): MemberRoleBreakdownItem[] {
  const roleMap = new Map<Role, MemberMatchEntry[]>();
  for (const e of entries) {
    const arr = roleMap.get(e.me.role) ?? [];
    arr.push(e);
    roleMap.set(e.me.role, arr);
  }

  return Array.from(roleMap.entries())
    .map(([role, list]) => {
      const wins = list.filter((x) => x.match.win).length;
      const g = list.length;
      const kills = list.reduce((s, x) => s + x.me.kills, 0);
      const deaths = list.reduce((s, x) => s + x.me.deaths, 0);
      const assists = list.reduce((s, x) => s + x.me.assists, 0);
      const roleThreeLayer = evaluateThreeLayer
        ? evaluateThreeLayer(
            list.map((x) => x.match),
            memberKey,
            role
          )
        : null;
      const avgRS =
        roleThreeLayer?.totalScore ??
        Math.round(list.reduce((s, x) => s + x.threeLayerScore, 0) / g);
      const champCount = new Map<string, number>();
      for (const x of list) {
        champCount.set(x.me.championName, (champCount.get(x.me.championName) ?? 0) + 1);
      }
      const topChampions = Array.from(champCount.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name]) => name);

      return {
        role,
        label: ROLE_LABELS[role],
        games: g,
        wins,
        losses: g - wins,
        winRate: Math.round((wins / g) * 100),
        pickRate: Math.round((g / totalGames) * 100),
        avgKda: round2((kills + assists) / Math.max(1, deaths)),
        avgGoldDiff15: Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g),
        avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
        avgCspm: round1(list.reduce((s, x) => s + (x.me.cspm ?? 0), 0) / g),
        avgKp: Math.round(list.reduce((s, x) => s + x.me.killParticipation, 0) / g),
        avgRoleScore: avgRS,
        roleGrade: roleThreeLayer?.grade ?? scoreToGradeBand(avgRS).grade,
        topChampions,
      };
    })
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);
}

function buildChampionStat(
  championName: string,
  list: MemberMatchEntry[]
): MemberChampionStat | null {
  const first = list[0];
  if (!first) return null;
  const g = list.length;
  const wins = list.filter((x) => x.match.win).length;
  const roleCounts = new Map<Role, number>();
  for (const x of list) {
    roleCounts.set(x.me.role, (roleCounts.get(x.me.role) ?? 0) + 1);
  }
  const primaryRole =
    Array.from(roleCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? first.me.role;
  const arch = resolveArchetypeMeta(championName, primaryRole);
  const totalK = list.reduce((s, x) => s + x.me.kills, 0);
  const totalD = list.reduce((s, x) => s + x.me.deaths, 0);
  const totalA = list.reduce((s, x) => s + x.me.assists, 0);
  const avgRS = Math.round(list.reduce((s, x) => s + x.threeLayerScore, 0) / g);

  return {
    championName,
    primaryRole,
    archetypeId: arch.id,
    archetypeTag: arch.shortTag,
    archetypeLabel: arch.label,
    games: g,
    wins,
    losses: g - wins,
    winRate: Math.round((wins / g) * 100),
    avgKills: round1(totalK / g),
    avgDeaths: round1(totalD / g),
    avgAssists: round1(totalA / g),
    kda: round2((totalK + totalA) / Math.max(1, totalD)),
    avgCspm: round1(list.reduce((s, x) => s + (x.me.cspm ?? 0), 0) / g),
    avgGoldDiff15: Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g),
    avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
    avgDamageShare: Math.round(list.reduce((s, x) => s + x.me.damageShare, 0) / g),
    avgKp: Math.round(list.reduce((s, x) => s + x.me.killParticipation, 0) / g),
    avgRoleScore: avgRS,
    roleGrade: scoreToGradeBand(avgRS).grade,
  };
}

export function computeChampionPool(
  entries: MemberMatchEntry[],
  totalGames: number
): {
  championPool: MemberChampionStat[];
  uniqueChampionCount: number;
  poolStyleLabel: string;
  poolStyleHint: string;
} {
  const champGroup = new Map<string, MemberMatchEntry[]>();
  for (const e of entries) {
    const arr = champGroup.get(e.me.championName) ?? [];
    arr.push(e);
    champGroup.set(e.me.championName, arr);
  }

  const championPool = Array.from(champGroup.entries())
    .map(([championName, list]) => buildChampionStat(championName, list))
    .filter((item): item is MemberChampionStat => item !== null)
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate || b.kda - a.kda);

  const uniqueChampionCount = championPool.length;
  const diversityRatio = uniqueChampionCount / Math.max(1, totalGames);
  const top3Share = Math.round(
    (championPool.slice(0, 3).reduce((s, c) => s + c.games, 0) / totalGames) * 100
  );

  let poolStyleLabel = '균형 챔프 폭';
  let poolStyleHint = `주력 TOP 3 비중 ${top3Share}% · 조합에 맞춰 유연하게 픽을 조절하는 편입니다.`;
  if (totalGames >= 6 && top3Share >= 62) {
    poolStyleLabel = '장인 · 집중 챔프 풀';
    poolStyleHint = `상위 3개 챔피언 비중 ${top3Share}% · 숙련도 높은 시그니처 픽 중심으로 안정감을 만듭니다.`;
  } else if (totalGames >= 8 && diversityRatio >= 0.65) {
    poolStyleLabel = '초광폭 올라운더';
    poolStyleHint = `${totalGames}경기 ${uniqueChampionCount}챔프 출전 · 승률 상위 3~4개 주력 픽으로 압축하면 승률 상승 여지가 큽니다.`;
  }

  return { championPool, uniqueChampionCount, poolStyleLabel, poolStyleHint };
}

export function computeMyArchetypes(entries: MemberMatchEntry[]): MemberArchetypeStat[] {
  const myArchMap = new Map<ChampionArchetypeId, MemberMatchEntry[]>();
  for (const e of entries) {
    const arr = myArchMap.get(e.archetype.id) ?? [];
    arr.push(e);
    myArchMap.set(e.archetype.id, arr);
  }

  const result: MemberArchetypeStat[] = [];
  for (const [archetypeId, list] of myArchMap.entries()) {
    const first = list[0];
    if (!first) continue;
    const g = list.length;
    const wins = list.filter((x) => x.match.win).length;
    const totalK = list.reduce((s, x) => s + x.me.kills, 0);
    const totalD = list.reduce((s, x) => s + x.me.deaths, 0);
    const totalA = list.reduce((s, x) => s + x.me.assists, 0);
    const archInfo = first.archetype;
    const champs = Array.from(new Set(list.map((x) => x.me.championName))).slice(0, 4);
    result.push({
      archetypeId,
      role: archInfo.role,
      label: archInfo.label,
      shortTag: archInfo.shortTag,
      games: g,
      wins,
      losses: g - wins,
      winRate: Math.round((wins / g) * 100),
      avgKda: round2((totalK + totalA) / Math.max(1, totalD)),
      avgGoldDiff15: Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g),
      avgRoleScore: Math.round(list.reduce((s, x) => s + x.threeLayerScore, 0) / g),
      champions: champs,
    });
  }

  return result.sort((a, b) => b.games - a.games || b.winRate - a.winRate);
}
