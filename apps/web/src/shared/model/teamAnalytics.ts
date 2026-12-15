import type { QuickWinRecommendation, Role, ZoneCluster } from './roster.ts';

export interface PlayerAggregate {
  memberKey: string;
  displayName: string;
  gameName: string;
  tagLine: string;
  roleCounts: Record<Role, number>;
  primaryRole: Role | null;
  roleSummary: string;
  expectedControlWards: number;
  games: number;
  wins: number;
  winRate: number;
  avgKda: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  avgCsDiff10: number;
  avgCsDiff15: number;
  avgGoldDiff10: number;
  avgGoldDiff15: number;
  avgXpDiff10: number;
  avgXpDiff15: number;
  avgTurretPlates: number;
  avgControlWards: number;
  avgVspm: number;
  avgWardsCleared: number;
  avgTrinketSwapSec: number | null;
  avgIsolatedDeaths: number;
  isolatedDeathRate: number;
  avgPreObjectiveDeaths: number;
  avgFirstCoreSec: number | null;
  avgGoldHoardMinutes: number;
  avgGoldShare: number;
  avgDamageShare: number;
  avgTankShare: number;
  avgDamagePerGold: number;
  avgKp: number;
  avgValueDeaths: number;
  valueDeathRate: number;
  avgCostlyDeaths: number;
  avgEffectiveDamageRatio: number;
  avgObjectiveDamage: number;
  avgTurretDamage: number;
  avgCcSeconds: number;
  avgDamageMitigated: number;
  avgTeamfightSurvivalRate: number;
  avgCspm: number;
  avgGpm: number;
  avgSoloKills: number;
  firstBloodRate: number;
  champions: Array<{
    championName: string;
    games: number;
    wins: number;
    winRate: number;
    kda: number;
  }>;
  matchHistory: Array<{
    matchId: string;
    label: string;
    role: Role;
    championName: string;
    win: boolean;
    csDiff15: number;
    goldDiff15: number;
    controlWards: number;
    isolatedDeaths: number;
    goldHoardMinutes: number;
    damagePerGoldRatio: number;
  }>;
}

export interface WinLossPatternItem {
  key: string;
  category: string;
  headline: string;
  winAvg: string;
  lossAvg: string;
  frequencyLabel: string;
  detail: string;
  gapScore: number;
}

export interface WinLossMetricCompareRow {
  label: string;
  winValue: string;
  lossValue: string;
  deltaNote: string;
}

export interface WinLossCommonAnalysis {
  winCount: number;
  lossCount: number;
  winCommonPatterns: WinLossPatternItem[];
  lossCommonPatterns: WinLossPatternItem[];
  metricComparisons: WinLossMetricCompareRow[];
}

export interface TeamAggregateSummary {
  totalMatches: number;
  wins: number;
  winRate: number;
  avgDurationSec: number;
  avgGoldDiff15: number;
  avgControlWardsPerGame: number;
  objectiveVisionScoreRate: number;
  avgAllyWardsBeforeObj: number;
  avgAllyClearsBeforeObj: number;
  objectiveSecureRate: number;
  avgObjNumAdv?: number | null;
  avgTeamfightSurvivalRate?: number;
  avgPreObjectiveDeathsPerGame?: number;
  objectiveBreakdown: Array<{
    objectiveType: 'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR';
    label: string;
    total: number;
    secured: number;
    avgWards60s: number;
    avgClears60s: number;
    avgNumAdv?: number | null;
    numAdvRate?: number | null;
  }>;
  earlySkirmishTotal: number;
  earlySkirmishWinRate: number;
  avgSkirmishAllyJoiners: number;
  memberSkirmishJoinRates: Record<string, number>;
  leadAt15Count: number;
  leadAt15Wins: number;
  leadConversionRate: number;
  throwMatchesCount: number;
  compSynergies: Array<{
    compTag: string;
    games: number;
    wins: number;
    winRate: number;
  }>;
  duoSynergies: Array<{
    pairLabel: string;
    members: [string, string];
    games: number;
    wins: number;
    winRate: number;
    avgCombinedKp: number;
  }>;
  vulnerableZones: ZoneCluster[];
  memberOrder: string[];
  memberAggregates: Record<string, PlayerAggregate>;
  quickWins: QuickWinRecommendation[];
  winLossAnalysis: WinLossCommonAnalysis;
}
