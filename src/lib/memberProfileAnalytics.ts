import {
  AnalyzedMatch,
  ChampionArchetypeId,
  PlayerAggregate,
  PlayerMatchMetrics,
  Role,
  ROLE_LABELS,
  ROLES,
  RosterMember,
  TeamAggregateSummary,
} from '../types/analytics';
import { resolveChampionArchetype } from './championArchetypes';
import { evaluatePlayerRoleScorecard } from './roleBenchmarks';
import {
  evaluateMemberThreeLayerForMatches,
  scoreToBand,
} from './kpiCrossDiagnosis';
import {
  computeMemberQuadrantDistribution,
  DiagnosticQuadrantId,
  evaluateDiagnosticQuadrant,
  evaluateMatchFourPillars,
  MemberQuadrantDistribution,
} from './winPillars';

export interface MemberTraitTag {
  key: string;
  label: string;
  detail: string;
  tone: 'award' | 'strength' | 'caution' | 'neutral';
}

export interface MemberFormGame {
  matchId: string;
  win: boolean;
  championName: string;
  role: Role;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  roleScore: number;
  roleGrade: string;
  goldDiff15: number;
  gameCreation: number;
}

export interface MemberRoleBreakdownItem {
  role: Role;
  label: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  pickRate: number;
  avgKda: number;
  avgGoldDiff15: number;
  avgCsDiff15: number;
  avgCspm: number;
  avgKp: number;
  avgRoleScore: number;
  roleGrade: string;
  topChampions: string[];
}

export interface MemberChampionStat {
  championName: string;
  primaryRole: Role;
  archetypeId: ChampionArchetypeId;
  archetypeTag: string;
  archetypeLabel: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  kda: number;
  avgCspm: number;
  avgGoldDiff15: number;
  avgCsDiff15: number;
  avgDamageShare: number;
  avgKp: number;
  avgRoleScore: number;
  roleGrade: string;
}

export interface MemberArchetypeStat {
  archetypeId: ChampionArchetypeId;
  role: Role;
  label: string;
  shortTag: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  avgKda: number;
  avgGoldDiff15: number;
  avgRoleScore: number;
  champions: string[];
}

export interface MemberEnemyArchetypeMatchup {
  archetypeId: ChampionArchetypeId;
  label: string;
  shortTag: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  avgGoldDiff15: number;
  avgCsDiff15: number;
  avgKda: number;
  sampleEnemies: string[];
}

export interface MemberEnemyChampionMatchup {
  championName: string;
  role: Role;
  archetypeTag: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  avgGoldDiff15: number;
  avgCsDiff15: number;
  avgKills: number;
  avgDeaths: number;
  avgRoleScore: number;
  myChampions: string[];
}

export interface MemberEnemyTeamThreat {
  championName: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  avgDeathsAgainst: number;
}

export interface MemberTeammateSynergy {
  memberKey: string;
  displayName: string;
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  deltaFromOwnWinRate: number;
  avgCombinedKp: number;
  avgTeamGoldDiff15: number;
  topRolesPair: string;
}

export interface MemberConditionStat {
  key: string;
  label: string;
  sublabel: string;
  games: number;
  wins: number;
  winRate: number;
  avgGoldDiff15: number;
}

export interface MemberEnrichedMatchLog {
  matchId: string;
  gameCreation: number;
  gameDurationSec: number;
  gameVersion?: string;
  win: boolean;
  ourTeamId: 100 | 200;
  role: Role;
  championName: string;
  archetypeTag: string;
  enemyChampionName: string | null;
  enemyKills?: number;
  enemyDeaths?: number;
  enemyAssists?: number;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  cspm: number;
  goldDiff15: number;
  csDiff15: number;
  damageShare: number;
  killParticipation: number;
  controlWardsBought: number;
  visionScore: number;
  vspm: number;
  teamfightSurvivalRate: number;
  isolatedDeaths: number;
  preObjectiveDeaths: number;
  roleScore: number;
  coreScore: number;
  archetypeScore: number;
  roleGrade: string;
  gradeCapped: boolean;
  fourPillarPassCount: number;
  quadrantId: DiagnosticQuadrantId;
  quadrantShortLabel: string;
  quadrantPillClass: string;
  growthNote: string;
}

export interface MemberProfileDeepDive {
  memberKey: string;
  totalGames: number;
  avgRoleScore: number;
  overallGrade: string;
  uniqueChampionCount: number;
  poolStyleLabel: string;
  poolStyleHint: string;
  mostPlayedChampion: string | null;
  traits: MemberTraitTag[];
  quadrantDistribution: MemberQuadrantDistribution;
  recentForm: {
    games: MemberFormGame[];
    streakLabel: string;
    streakTone: 'win' | 'loss' | 'none';
    recentWinRate: number;
    consistencyScore: number;
    consistencyLabel: string;
    scoreStdDev: number;
  };
  roleBreakdown: MemberRoleBreakdownItem[];
  championPool: MemberChampionStat[];
  myArchetypes: MemberArchetypeStat[];
  matchupAnalysis: {
    comparedGames: number;
    vsEnemyArchetypes: MemberEnemyArchetypeMatchup[];
    weakestArchetype: MemberEnemyArchetypeMatchup | null;
    strongestArchetype: MemberEnemyArchetypeMatchup | null;
    hardestMatchups: MemberEnemyChampionMatchup[];
    bestMatchups: MemberEnemyChampionMatchup[];
    enemyTeamThreats: MemberEnemyTeamThreat[];
    topKillers: Array<{ championName: string; deaths: number }>;
  };
  teammateSynergies: MemberTeammateSynergy[];
  conditionSplits: {
    sides: MemberConditionStat[];
    durations: MemberConditionStat[];
    comps: MemberConditionStat[];
  };
  enrichedLogs: MemberEnrichedMatchLog[];
}

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function buildQuickMatchNote(
  me: PlayerMatchMetrics,
  win: boolean,
  roleScore: number,
  gradeCapped: boolean,
  quadrantTitle: string
): string {
  if (gradeCapped) {
    return `⚠ 기본 의무(L1+L2) 2개↑ 미달로 B 상한 발동 · 성향 지표보다 기본 생존·시야·CS 회복 우선`;
  }
  if (me.preObjectiveDeaths >= 1 && !win) {
    return `${quadrantTitle} · 오브젝트 직전 ${me.preObjectiveDeaths}데스 발생 · 선합류 타이밍 점검 필요`;
  }
  if (me.isolatedDeaths >= 2) {
    return `${quadrantTitle} · 단독 고립사 ${me.isolatedDeaths}회 · 시야 없는 사이드 전진 주의`;
  }
  if (win && roleScore >= 70) {
    return `${quadrantTitle} · 개인 토탈(3계층) ${roleScore}점 · 한타 생존 ${me.teamfightSurvivalRate ?? 55}%로 팀 승리 견인`;
  }
  if (me.goldDiff15 >= 500) {
    return `${quadrantTitle} · 초반 15분 +${me.goldDiff15}G 리드 확보 · 주도권 구간 강점 발휘`;
  }
  if (me.goldDiff15 <= -600) {
    return `${quadrantTitle} · 초반 15분 ${me.goldDiff15}G 열세 · 불리한 매치업 데스 관리 포인트`;
  }
  if ((me.teamfightSurvivalRate ?? 60) < 48) {
    return `${quadrantTitle} · 한타 생존율 ${me.teamfightSurvivalRate}% 저조 · 교전 포지셔닝 보완 필요`;
  }
  if ((me.effectiveDamageRatio ?? 48) >= 56) {
    return `${quadrantTitle} · 유효 딜 ${me.effectiveDamageRatio}% · 한타 화력 전환 우수`;
  }
  return win
    ? `${quadrantTitle} · KP ${me.killParticipation}% · 한타 생존 ${me.teamfightSurvivalRate ?? 55}%로 안정적인 승리 기여`
    : `${quadrantTitle} · KP ${me.killParticipation}% · 한타 생존 ${me.teamfightSurvivalRate ?? 55}% · 중반 오브젝트 합류 복기 추천`;
}

export function computeMemberProfileDeepDive(
  memberKey: string,
  matches: AnalyzedMatch[],
  summary: TeamAggregateSummary,
  roster: RosterMember[]
): MemberProfileDeepDive | null {
  const player = summary.memberAggregates[memberKey];
  if (!player || player.games === 0) return null;

  const entries = matches
    .map((match) => {
      const me = match.players.find((p) => p.memberKey === memberKey);
      if (!me) return null;
      const enemy = match.enemies?.find((e) => e.role === me.role) || null;
      const scorecard = evaluatePlayerRoleScorecard(me, enemy, match.gameDurationSec);
      const threeLayer = evaluateMemberThreeLayerForMatches([match], memberKey, me.role);
      const threeLayerScore = threeLayer?.totalScore ?? scorecard.totalScore;
      const threeLayerGrade = threeLayer?.grade ?? scoreToBand(threeLayerScore).grade;
      const threeLayerCapped = Boolean(threeLayer?.gradeCapped ?? scorecard.gradeCapped);
      const fourPillars = evaluateMatchFourPillars(match);
      const quadrant = evaluateDiagnosticQuadrant(fourPillars, {
        ...scorecard,
        totalScore: threeLayerScore,
        grade: threeLayerGrade,
        gradeCapped: threeLayerCapped,
      });
      const archetype = resolveChampionArchetype(me.championName, me.role);
      const kda = round2((me.kills + me.assists) / Math.max(1, me.deaths));
      return {
        match,
        me,
        enemy,
        scorecard,
        threeLayer,
        threeLayerScore,
        threeLayerGrade,
        threeLayerCapped,
        fourPillars,
        quadrant,
        archetype,
        kda,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.match.gameCreation - a.match.gameCreation);

  if (entries.length === 0) return null;

  const totalGames = entries.length;
  const overallThreeLayer = evaluateMemberThreeLayerForMatches(
    entries.map((e) => e.match),
    memberKey
  );
  const avgRoleScore =
    overallThreeLayer?.totalScore ??
    Math.round(entries.reduce((s, e) => s + e.threeLayerScore, 0) / totalGames);
  const overallGrade = overallThreeLayer?.grade ?? scoreToBand(avgRoleScore).grade;

  // 1. Recent 10-game form & consistency
  const recent10 = entries.slice(0, 10);
  const formGames: MemberFormGame[] = recent10.map((e) => ({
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

  let streakCount = 0;
  const firstResult = entries[0].match.win;
  for (const e of entries) {
    if (e.match.win === firstResult) streakCount += 1;
    else break;
  }
  const streakLabel =
    streakCount >= 2
      ? firstResult
        ? `${streakCount}연승 중`
        : `${streakCount}연패 중`
      : firstResult
        ? '직전 승리'
        : '직전 패배';
  const streakTone: 'win' | 'loss' | 'none' =
    streakCount >= 2 ? (firstResult ? 'win' : 'loss') : 'none';

  const recentWinRate = Math.round(
    (recent10.filter((e) => e.match.win).length / Math.max(1, recent10.length)) * 100
  );

  const scores = entries.map((e) => e.threeLayerScore);
  const meanScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance =
    scores.reduce((s, v) => s + (v - meanScore) ** 2, 0) / scores.length;
  const scoreStdDev = round1(Math.sqrt(variance));
  // Lower stdDev => higher consistency (stdDev 6 => ~90, stdDev 15 => ~60, stdDev 22 => ~35)
  const consistencyScore = Math.max(
    20,
    Math.min(98, Math.round(108 - scoreStdDev * 3.1))
  );
  const consistencyLabel =
    consistencyScore >= 78
      ? '안정적 일관성'
      : consistencyScore >= 58
        ? '무난한 편차'
        : '기복 관리 필요';

  // 2. Role Breakdown
  const roleMap = new Map<Role, typeof entries>();
  entries.forEach((e) => {
    const arr = roleMap.get(e.me.role) || [];
    arr.push(e);
    roleMap.set(e.me.role, arr);
  });

  const roleBreakdown: MemberRoleBreakdownItem[] = Array.from(roleMap.entries())
    .map(([role, list]) => {
      const wins = list.filter((x) => x.match.win).length;
      const g = list.length;
      const kills = list.reduce((s, x) => s + x.me.kills, 0);
      const deaths = list.reduce((s, x) => s + x.me.deaths, 0);
      const assists = list.reduce((s, x) => s + x.me.assists, 0);
      const roleThreeLayer = evaluateMemberThreeLayerForMatches(
        list.map((x) => x.match),
        memberKey,
        role
      );
      const avgRS =
        roleThreeLayer?.totalScore ??
        Math.round(list.reduce((s, x) => s + x.threeLayerScore, 0) / g);
      const champCount = new Map<string, number>();
      list.forEach((x) =>
        champCount.set(x.me.championName, (champCount.get(x.me.championName) || 0) + 1)
      );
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
        avgGoldDiff15: Math.round(
          list.reduce((s, x) => s + x.me.goldDiff15, 0) / g
        ),
        avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
        avgCspm: round1(list.reduce((s, x) => s + (x.me.cspm ?? 0), 0) / g),
        avgKp: Math.round(
          list.reduce((s, x) => s + x.me.killParticipation, 0) / g
        ),
        avgRoleScore: avgRS,
        roleGrade: roleThreeLayer?.grade ?? scoreToBand(avgRS).grade,
        topChampions,
      };
    })
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

  // 3. Detailed Champion Pool
  const champGroup = new Map<string, typeof entries>();
  entries.forEach((e) => {
    const arr = champGroup.get(e.me.championName) || [];
    arr.push(e);
    champGroup.set(e.me.championName, arr);
  });

  const championPool: MemberChampionStat[] = Array.from(champGroup.entries())
    .map(([championName, list]) => {
      const g = list.length;
      const wins = list.filter((x) => x.match.win).length;
      const roleCounts = new Map<Role, number>();
      list.forEach((x) =>
        roleCounts.set(x.me.role, (roleCounts.get(x.me.role) || 0) + 1)
      );
      const primaryRole =
        Array.from(roleCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        list[0].me.role;
      const arch = resolveChampionArchetype(championName, primaryRole);
      const totalK = list.reduce((s, x) => s + x.me.kills, 0);
      const totalD = list.reduce((s, x) => s + x.me.deaths, 0);
      const totalA = list.reduce((s, x) => s + x.me.assists, 0);
      const avgRS = Math.round(
        list.reduce((s, x) => s + x.threeLayerScore, 0) / g
      );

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
        avgGoldDiff15: Math.round(
          list.reduce((s, x) => s + x.me.goldDiff15, 0) / g
        ),
        avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
        avgDamageShare: Math.round(
          list.reduce((s, x) => s + x.me.damageShare, 0) / g
        ),
        avgKp: Math.round(
          list.reduce((s, x) => s + x.me.killParticipation, 0) / g
        ),
        avgRoleScore: avgRS,
        roleGrade: scoreToBand(avgRS).grade,
      };
    })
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

  // 4. My Champion Archetype Mastery
  const myArchMap = new Map<ChampionArchetypeId, typeof entries>();
  entries.forEach((e) => {
    const arr = myArchMap.get(e.archetype.id) || [];
    arr.push(e);
    myArchMap.set(e.archetype.id, arr);
  });

  const myArchetypes: MemberArchetypeStat[] = Array.from(myArchMap.entries())
    .map(([archetypeId, list]) => {
      const g = list.length;
      const wins = list.filter((x) => x.match.win).length;
      const totalK = list.reduce((s, x) => s + x.me.kills, 0);
      const totalD = list.reduce((s, x) => s + x.me.deaths, 0);
      const totalA = list.reduce((s, x) => s + x.me.assists, 0);
      const archInfo = list[0].archetype;
      const champs = Array.from(new Set(list.map((x) => x.me.championName))).slice(0, 4);
      return {
        archetypeId,
        role: archInfo.role,
        label: archInfo.label,
        shortTag: archInfo.shortTag,
        games: g,
        wins,
        losses: g - wins,
        winRate: Math.round((wins / g) * 100),
        avgKda: round2((totalK + totalA) / Math.max(1, totalD)),
        avgGoldDiff15: Math.round(
          list.reduce((s, x) => s + x.me.goldDiff15, 0) / g
        ),
        avgRoleScore: Math.round(
          list.reduce((s, x) => s + x.threeLayerScore, 0) / g
        ),
        champions: champs,
      };
    })
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

  // 5. Opponent Matchup & Weakness Analysis ("이런 챔프에 약하다")
  const comparedEntries = entries.filter((e) => Boolean(e.enemy));
  const vsEnemyArchMap = new Map<
    ChampionArchetypeId,
    { label: string; shortTag: string; list: typeof comparedEntries }
  >();
  const vsEnemyChampMap = new Map<string, typeof comparedEntries>();

  comparedEntries.forEach((e) => {
    const enemy = e.enemy!;
    const eArch = resolveChampionArchetype(enemy.championName, enemy.role);
    const existingArch = vsEnemyArchMap.get(eArch.id);
    if (existingArch) {
      existingArch.list.push(e);
    } else {
      vsEnemyArchMap.set(eArch.id, {
        label: eArch.label,
        shortTag: eArch.shortTag,
        list: [e],
      });
    }
    const cArr = vsEnemyChampMap.get(enemy.championName) || [];
    cArr.push(e);
    vsEnemyChampMap.set(enemy.championName, cArr);
  });

  const vsEnemyArchetypes: MemberEnemyArchetypeMatchup[] = Array.from(
    vsEnemyArchMap.entries()
  )
    .map(([archetypeId, { label, shortTag, list }]) => {
      const g = list.length;
      const wins = list.filter((x) => x.match.win).length;
      const totalK = list.reduce((s, x) => s + x.me.kills, 0);
      const totalD = list.reduce((s, x) => s + x.me.deaths, 0);
      const totalA = list.reduce((s, x) => s + x.me.assists, 0);
      const sampleEnemies = Array.from(
        new Set(list.map((x) => x.enemy!.championName))
      ).slice(0, 4);
      return {
        archetypeId,
        label,
        shortTag,
        games: g,
        wins,
        losses: g - wins,
        winRate: Math.round((wins / g) * 100),
        avgGoldDiff15: Math.round(
          list.reduce((s, x) => s + x.me.goldDiff15, 0) / g
        ),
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
      (a, b) =>
        a.winRate - b.winRate ||
        a.avgGoldDiff15 - b.avgGoldDiff15 ||
        b.games - a.games
    )[0] || null;
  const strongestArchetype =
    [...archPool]
      .filter((a) => !weakestArchetype || a.archetypeId !== weakestArchetype.archetypeId || archPool.length === 1)
      .sort(
        (a, b) =>
          b.winRate - a.winRate ||
          b.avgGoldDiff15 - a.avgGoldDiff15 ||
          b.games - a.games
      )[0] || null;

  const allEnemyChampMatchups: MemberEnemyChampionMatchup[] = Array.from(
    vsEnemyChampMap.entries()
  ).map(([championName, list]) => {
    const g = list.length;
    const wins = list.filter((x) => x.match.win).length;
    const enemyRole = list[0].enemy!.role;
    const arch = resolveChampionArchetype(championName, enemyRole);
    return {
      championName,
      role: enemyRole,
      archetypeTag: arch.shortTag,
      games: g,
      wins,
      losses: g - wins,
      winRate: Math.round((wins / g) * 100),
      avgGoldDiff15: Math.round(
        list.reduce((s, x) => s + x.me.goldDiff15, 0) / g
      ),
      avgCsDiff15: round1(list.reduce((s, x) => s + x.me.csDiff15, 0) / g),
      avgKills: round1(list.reduce((s, x) => s + x.me.kills, 0) / g),
      avgDeaths: round1(list.reduce((s, x) => s + x.me.deaths, 0) / g),
      avgRoleScore: Math.round(
        list.reduce((s, x) => s + x.threeLayerScore, 0) / g
      ),
      myChampions: Array.from(new Set(list.map((x) => x.me.championName))).slice(0, 3),
    };
  });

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
    .filter((m) => !hardestSet.has(m.championName) && m.wins >= 1 && (m.winRate >= 50 || m.avgGoldDiff15 > 250))
    .sort((a, b) => {
      const scoreA = a.wins * 35 + a.winRate * 0.5 + Math.max(0, a.avgGoldDiff15) / 40;
      const scoreB = b.wins * 35 + b.winRate * 0.5 + Math.max(0, b.avgGoldDiff15) / 40;
      return scoreB - scoreA;
    })
    .slice(0, 4);

  // Enemy Team Threats (any role on enemy team where this member lost frequently, min 2 games)
  const enemyTeamMap = new Map<string, { games: number; wins: number; deaths: number }>();
  entries.forEach((e) => {
    const seen = new Set<string>();
    (e.match.enemies || []).forEach((en) => {
      if (seen.has(en.championName)) return;
      seen.add(en.championName);
      const cur = enemyTeamMap.get(en.championName) || { games: 0, wins: 0, deaths: 0 };
      cur.games += 1;
      if (e.match.win) cur.wins += 1;
      cur.deaths += e.me.deaths;
      enemyTeamMap.set(en.championName, cur);
    });
  });

  const enemyTeamThreats: MemberEnemyTeamThreat[] = Array.from(enemyTeamMap.entries())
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

  // Top killer champions from deathEvents (optional bonus when synced with killerChampion)
  const killerCounts = new Map<string, number>();
  entries.forEach((e) => {
    e.match.deathEvents.forEach((d) => {
      if (d.victimMemberKey === memberKey && d.killerChampion) {
        killerCounts.set(d.killerChampion, (killerCounts.get(d.killerChampion) || 0) + 1);
      }
    });
  });
  const topKillers = Array.from(killerCounts.entries())
    .map(([championName, deaths]) => ({ championName, deaths }))
    .sort((a, b) => b.deaths - a.deaths)
    .slice(0, 4);

  // 6. Teammate Duo Chemistry (with each of the other squad members)
  const teammateSynergies: MemberTeammateSynergy[] = roster
    .filter((r) => r.memberKey !== memberKey)
    .map((mate) => {
      const shared = entries.filter((e) =>
        e.match.players.some((p) => p.memberKey === mate.memberKey)
      );
      const g = shared.length;
      if (g === 0) {
        return {
          memberKey: mate.memberKey,
          displayName: mate.displayName,
          games: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          deltaFromOwnWinRate: 0,
          avgCombinedKp: 0,
          avgTeamGoldDiff15: 0,
          topRolesPair: '출전 기록 없음',
        };
      }
      const wins = shared.filter((e) => e.match.win).length;
      const wr = Math.round((wins / g) * 100);
      const pairCounts = new Map<string, number>();
      let combinedKpSum = 0;
      let teamG15Sum = 0;
      shared.forEach((e) => {
        const matePlayer = e.match.players.find((p) => p.memberKey === mate.memberKey)!;
        combinedKpSum += (e.me.killParticipation + matePlayer.killParticipation) / 2;
        teamG15Sum += e.match.goldDiff15;
        const pairKey = `${ROLE_LABELS[e.me.role]}×${ROLE_LABELS[matePlayer.role]}`;
        pairCounts.set(pairKey, (pairCounts.get(pairKey) || 0) + 1);
      });
      const topRolesPair =
        Array.from(pairCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      return {
        memberKey: mate.memberKey,
        displayName: mate.displayName,
        games: g,
        wins,
        losses: g - wins,
        winRate: wr,
        deltaFromOwnWinRate: wr - player.winRate,
        avgCombinedKp: Math.round(combinedKpSum / g),
        avgTeamGoldDiff15: Math.round(teamG15Sum / g),
        topRolesPair,
      };
    })
    .filter((s) => s.games > 0)
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games);

  // 7. Condition Splits (Side, Game Duration, Team Comp)
  const buildCondition = (
    key: string,
    label: string,
    sublabel: string,
    list: typeof entries
  ): MemberConditionStat => {
    const g = list.length;
    const w = list.filter((x) => x.match.win).length;
    return {
      key,
      label,
      sublabel,
      games: g,
      wins: w,
      winRate: g > 0 ? Math.round((w / g) * 100) : 0,
      avgGoldDiff15:
        g > 0 ? Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g) : 0,
    };
  };

  const blueGames = entries.filter((e) => e.match.ourTeamId === 100);
  const redGames = entries.filter((e) => e.match.ourTeamId === 200);
  const sides: MemberConditionStat[] = [
    buildCondition('blue', '블루 진영', '선픽 · 하단 진영', blueGames),
    buildCondition('red', '레드 진영', '후픽 · 상단 진영', redGames),
  ];

  const earlyGames = entries.filter((e) => e.match.gameDurationSec < 25 * 60);
  const midGames = entries.filter(
    (e) => e.match.gameDurationSec >= 25 * 60 && e.match.gameDurationSec < 35 * 60
  );
  const lateGames = entries.filter((e) => e.match.gameDurationSec >= 35 * 60);
  const durations: MemberConditionStat[] = [
    buildCondition('early', '초반 종결', '25분 미만', earlyGames),
    buildCondition('mid', '중반 승부', '25 ~ 35분', midGames),
    buildCondition('late', '후반 장기전', '35분 이상', lateGames),
  ];

  const compMap = new Map<string, typeof entries>();
  entries.forEach((e) => {
    const tag = e.match.compTag || '밸런스 · 오브젝트 조합';
    const arr = compMap.get(tag) || [];
    arr.push(e);
    compMap.set(tag, arr);
  });
  const comps: MemberConditionStat[] = Array.from(compMap.entries())
    .map(([tag, list]) => buildCondition(tag, tag, `${list.length}경기`, list))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

  // 8. Playstyle Trait Tags & Team #1 Awards (Porofessor-inspired)
  const traits: MemberTraitTag[] = [];
  const activeMembers = summary.memberOrder
    .map((mk) => summary.memberAggregates[mk])
    .filter((m): m is PlayerAggregate => Boolean(m && m.games >= 3));

  if (activeMembers.length >= 2 && player.games >= 3) {
    const isTop = (fn: (m: PlayerAggregate) => number) => {
      const sorted = [...activeMembers].sort((a, b) => fn(b) - fn(a));
      return sorted[0]?.memberKey === memberKey && fn(sorted[0]) > fn(sorted[1]);
    };
    if (isTop((m) => m.avgGoldDiff15) && player.avgGoldDiff15 > 0) {
      traits.push({
        key: 'award_g15',
        label: '팀 내 라인전 1위',
        detail: `15분 평균 +${player.avgGoldDiff15}G로 팀 최고 초반 주도권`,
        tone: 'award',
      });
    }
    if (isTop((m) => m.avgKda)) {
      traits.push({
        key: 'award_kda',
        label: '팀 내 KDA 1위',
        detail: `평균 KDA ${player.avgKda}로 팀 최상위 전투 효율`,
        tone: 'award',
      });
    }
    if (isTop((m) => m.avgKp)) {
      traits.push({
        key: 'award_kp',
        label: '팀 내 합류왕',
        detail: `평균 킬 관여율 ${player.avgKp}%로 팀 1위`,
        tone: 'award',
      });
    }
    if (isTop((m) => m.avgVspm)) {
      traits.push({
        key: 'award_vision',
        label: '팀 내 시야 1위',
        detail: `분당 시야 점수 ${player.avgVspm} · 적 와드 제거 ${player.avgWardsCleared}개`,
        tone: 'award',
      });
    }
    if (isTop((m) => m.avgSoloKills) && player.avgSoloKills >= 0.6) {
      traits.push({
        key: 'award_solo',
        label: '솔로킬 사냥꾼',
        detail: `경기당 평균 솔로킬 ${player.avgSoloKills}회로 팀 1위`,
        tone: 'award',
      });
    }
  }

  if (player.avgGoldDiff15 >= 280) {
    traits.push({
      key: 'str_lane',
      label: '초반 라인전 강자',
      detail: `15분 평균 +${player.avgGoldDiff15}G · CS +${player.avgCsDiff15}`,
      tone: 'strength',
    });
  }
  if (player.avgTeamfightSurvivalRate >= 64) {
    traits.push({
      key: 'str_tf_surv',
      label: '한타 생존력 우수',
      detail: `한타 생존율 ${player.avgTeamfightSurvivalRate}%`,
      tone: 'strength',
    });
  }
  if (player.avgDamagePerGold >= 1.1 || player.avgEffectiveDamageRatio >= 55) {
    traits.push({
      key: 'str_dpg',
      label: '고효율 유효 딜러',
      detail: `유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x`,
      tone: 'strength',
    });
  }
  if ((player.primaryRole === 'SUP' || player.primaryRole === 'JUG') && player.avgVspm >= 2.0) {
    traits.push({
      key: 'str_vspm',
      label: '시야 장악 모범생',
      detail: `분당 시야 점수 ${player.avgVspm} (공통 KPI 기준 ≥ 2.0)`,
      tone: 'strength',
    });
  }
  if (roleBreakdown.length >= 4) {
    traits.push({
      key: 'neu_flex',
      label: `${roleBreakdown.length}포지션 올라운더`,
      detail: `${roleBreakdown.map((r) => r.label).join(' · ')} 소화`,
      tone: 'neutral',
    });
  } else if (roleBreakdown[0]?.pickRate >= 70) {
    traits.push({
      key: 'neu_main',
      label: `${roleBreakdown[0].label} 전문`,
      detail: `${roleBreakdown[0].label} 비중 ${roleBreakdown[0].pickRate}%`,
      tone: 'neutral',
    });
  }

  const blueSide = sides[0];
  const redSide = sides[1];
  if (blueSide.games >= 4 && redSide.games >= 4) {
    if (blueSide.winRate - redSide.winRate >= 20) {
      traits.push({
        key: 'neu_blue',
        label: '블루 진영 강세',
        detail: `블루 ${blueSide.winRate}% vs 레드 ${redSide.winRate}%`,
        tone: 'neutral',
      });
    } else if (redSide.winRate - blueSide.winRate >= 20) {
      traits.push({
        key: 'neu_red',
        label: '레드 진영 강세',
        detail: `레드 ${redSide.winRate}% vs 블루 ${blueSide.winRate}%`,
        tone: 'neutral',
      });
    }
  }

  // Caution tags (max 2 — strictly aligned to 4 Win Pillars & 2-Layer duties, NO gold hoarding)
  const cautions: MemberTraitTag[] = [];
  if (player.avgPreObjectiveDeaths >= 0.55) {
    cautions.push({
      key: 'caut_preobj',
      label: '오브젝트 직전 데스 주의',
      detail: `경기당 ${player.avgPreObjectiveDeaths}회 오브젝트 직전 사망`,
      tone: 'caution',
    });
  }
  if (player.avgIsolatedDeaths >= 1.45) {
    cautions.push({
      key: 'caut_iso',
      label: '단독 고립사 주의',
      detail: `경기당 고립사 ${player.avgIsolatedDeaths}회 (전체의 ${player.isolatedDeathRate}%)`,
      tone: 'caution',
    });
  }
  if (player.avgTeamfightSurvivalRate < 50) {
    cautions.push({
      key: 'caut_surv',
      label: '한타 생존율 보강',
      detail: `평균 한타 생존율 ${player.avgTeamfightSurvivalRate}% (목표 ≥ 58%)`,
      tone: 'caution',
    });
  }
  if (player.avgGoldDiff15 <= -350) {
    cautions.push({
      key: 'caut_lane',
      label: '초반 라인전 열세',
      detail: `15분 평균 ${player.avgGoldDiff15}G`,
      tone: 'caution',
    });
  }
  if (weakestArchetype && weakestArchetype.games >= 2 && weakestArchetype.winRate <= 35) {
    cautions.push({
      key: 'caut_arch',
      label: `${weakestArchetype.shortTag} 상대 약세`,
      detail: `상대 ${weakestArchetype.label} 맞라인 승률 ${weakestArchetype.winRate}% (${weakestArchetype.games}경기)`,
      tone: 'caution',
    });
  }

  // Pick a crisp balanced set of up to 6 tags (awards + strengths + neutral + up to 2 cautions)
  const finalTraits: MemberTraitTag[] = [
    ...traits.filter((t) => t.tone === 'award').slice(0, 2),
    ...traits.filter((t) => t.tone === 'strength').slice(0, 2),
    ...traits.filter((t) => t.tone === 'neutral').slice(0, 1),
    ...cautions.slice(0, 2),
  ].slice(0, 6);

  // 2x2 Quadrant Distribution across all matches in selected season
  const quadrantDistribution = computeMemberQuadrantDistribution(matches, memberKey);

  // 9. Enriched Match Logs (all games in selected season)
  const enrichedLogs: MemberEnrichedMatchLog[] = entries.map((e) => ({
    matchId: e.match.matchId,
    gameCreation: e.match.gameCreation,
    gameDurationSec: e.match.gameDurationSec,
    gameVersion: e.match.gameVersion,
    win: e.match.win,
    ourTeamId: e.match.ourTeamId,
    role: e.me.role,
    championName: e.me.championName,
    archetypeTag: e.archetype.shortTag,
    enemyChampionName: e.enemy?.championName || null,
    enemyKills: e.enemy?.kills,
    enemyDeaths: e.enemy?.deaths,
    enemyAssists: e.enemy?.assists,
    kills: e.me.kills,
    deaths: e.me.deaths,
    assists: e.me.assists,
    kda: e.kda,
    cspm: round1(e.me.cspm ?? 0),
    goldDiff15: e.me.goldDiff15,
    csDiff15: round1(e.me.csDiff15),
    damageShare: e.me.damageShare,
    killParticipation: e.me.killParticipation,
    controlWardsBought: e.me.controlWardsBought,
    visionScore: e.me.visionScore,
    vspm: round2(e.me.vspm),
    teamfightSurvivalRate: e.me.teamfightSurvivalRate ?? 55,
    isolatedDeaths: e.me.isolatedDeaths,
    preObjectiveDeaths: e.me.preObjectiveDeaths,
    roleScore: e.threeLayerScore,
    coreScore: (e.threeLayer?.commonScore ?? 0) + (e.threeLayer?.roleScore ?? 0),
    archetypeScore: e.threeLayer?.archetypeScore ?? 0,
    roleGrade: e.threeLayerGrade,
    gradeCapped: e.threeLayerCapped,
    fourPillarPassCount: e.fourPillars.passCount,
    quadrantId: e.quadrant.id,
    quadrantShortLabel: e.quadrant.shortLabel,
    quadrantPillClass: e.quadrant.pillClass,
    growthNote: buildQuickMatchNote(
      e.me,
      e.match.win,
      e.threeLayerScore,
      e.threeLayerCapped,
      e.quadrant.shortLabel
    ),
  }));

  return {
    memberKey,
    totalGames,
    avgRoleScore,
    overallGrade,
    uniqueChampionCount,
    poolStyleLabel,
    poolStyleHint,
    mostPlayedChampion: championPool[0]?.championName || null,
    traits: finalTraits,
    quadrantDistribution,
    recentForm: {
      games: formGames,
      streakLabel,
      streakTone,
      recentWinRate,
      consistencyScore,
      consistencyLabel,
      scoreStdDev,
    },
    roleBreakdown,
    championPool,
    myArchetypes,
    matchupAnalysis: {
      comparedGames: comparedEntries.length,
      vsEnemyArchetypes,
      weakestArchetype,
      strongestArchetype,
      hardestMatchups,
      bestMatchups,
      enemyTeamThreats,
      topKillers,
    },
    teammateSynergies,
    conditionSplits: {
      sides,
      durations,
      comps,
    },
    enrichedLogs,
  };
}
