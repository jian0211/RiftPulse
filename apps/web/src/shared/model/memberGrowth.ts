import type { DifficultyLevel, MetricKey, Role } from './roster.ts';

export interface MemberRadarAxis {
  axis: string;
  playerScore: number;
  teamAvgScore: number;
  rawLabel: string;
}

export interface MemberCoachingPoint {
  key: string;
  category: string;
  title: string;
  evidence: string;
  potentialMessage: string;
  nextStepAction?: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  };
}

export interface MemberWinLossCompareRow {
  label: string;
  winValue: string;
  lossValue: string;
  insight: string;
}

export interface MemberRecentMatchLog {
  matchId: string;
  gameCreation: number;
  gameDurationSec: number;
  win: boolean;
  role: Role;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  goldDiff15: number;
  csDiff15: number;
  controlWardsBought: number;
  isolatedDeaths: number;
  preObjectiveDeaths: number;
  goldHoardMinutes: number;
  damagePerGoldRatio: number;
  killParticipation: number;
  growthNote: string;
}

export interface MemberMeaningfulImpact {
  valueDeathRate: number;
  avgValueDeaths: number;
  avgCostlyDeaths: number;
  avgTotalDeaths: number;
  effectiveDamageRatio: number;
  valueDeathTitle: string;
  valueDeathSummary: string;
  effectiveDamageTitle: string;
  effectiveDamageSummary: string;
}

export interface MemberCoreMetricCard {
  key: 'objectives' | 'combat_control' | 'tempo' | 'laning_impact';
  title: string;
  primaryLabel: string;
  primaryValue: string;
  subMetrics: Array<{ label: string; value: string }>;
  verdict: 'strong' | 'average' | 'weak';
  verdictLabel: string;
  commentary: string;
}

export interface MemberGrowthProfile {
  memberKey: string;
  analysisBannerTitle: string;
  analysisBannerSummary: string;
  topImprovementTitle: string;
  playstyleTitle: string;
  playstyleSubtitle: string;
  growthHeadline: string;
  nextBreakthroughLabel: string;
  meaningfulImpact: MemberMeaningfulImpact;
  coreMetrics: MemberCoreMetricCard[];
  radarAxes: MemberRadarAxis[];
  strengths: MemberCoachingPoint[];
  growthOpportunities: MemberCoachingPoint[];
  winCount: number;
  lossCount: number;
  winFormula: string;
  reboundCue: string;
  winLossRows: MemberWinLossCompareRow[];
  topDeathZones: Array<{
    zoneLabel: string;
    count: number;
    tip: string;
  }>;
  recentLogs: MemberRecentMatchLog[];
}
