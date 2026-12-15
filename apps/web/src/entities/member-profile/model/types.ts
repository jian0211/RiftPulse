import type {
  ChampionArchetypeId,
  DiagnosticQuadrantId,
  MatchFourPillarsResult,
  QuadrantEvaluationResult,
  RoleScorecardResult,
} from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  Role,
} from '../../../shared/model/index.ts';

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

export interface MemberProfileQuadrantMeta {
  id: DiagnosticQuadrantId;
  title: string;
  shortLabel: string;
  badge: string;
  toneClass: string;
  pillClass: string;
  activeClass: string;
  summary: string;
  howToRead: string;
  nextAction: string;
}

export interface MemberProfileQuadrantDistribution {
  totalGames: number;
  guardrailCapCount: number;
  counts: Record<DiagnosticQuadrantId, number>;
  rates: Record<DiagnosticQuadrantId, number>;
  dominantQuadrant: MemberProfileQuadrantMeta;
}

interface MemberThreeLayerSummary {
  totalScore: number;
  commonScore: number;
  roleScore: number;
  archetypeScore: number;
  grade: string;
  gradeCapped?: boolean;
}

export type ThreeLayerEvaluator = (
  matches: AnalyzedMatch[],
  memberKey: string | null,
  role?: Role | null
) => MemberThreeLayerSummary | null;

export interface MemberProfileComputeOptions {
  evaluateThreeLayer?: ThreeLayerEvaluator;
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
  quadrantDistribution: MemberProfileQuadrantDistribution;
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

export interface ArchetypeLabelMeta {
  id: ChampionArchetypeId;
  role: Role;
  label: string;
  shortTag: string;
}

export interface MemberMatchEntry {
  match: AnalyzedMatch;
  me: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: RoleScorecardResult;
  threeLayer: MemberThreeLayerSummary | null;
  threeLayerScore: number;
  threeLayerGrade: string;
  threeLayerCapped: boolean;
  fourPillars: MatchFourPillarsResult;
  quadrant: QuadrantEvaluationResult & MemberProfileQuadrantMeta;
  archetype: ArchetypeLabelMeta;
  kda: number;
}

export interface ComparedMemberMatchEntry extends MemberMatchEntry {
  enemy: EnemyPlayerSlot;
}
