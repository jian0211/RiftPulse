import type { AnalyzedMatch } from './match.ts';
import type { DifficultyLevel, MetricKey, Role } from './roster.ts';
import type { WinLossCommonAnalysis } from './teamAnalytics.ts';

export type TeamCoachingHorizon = 'recent5' | 'all';

export interface TeamCoachingPoint {
  key: string;
  category: string;
  title: string;
  evidence: string;
  coachingNote: string;
}

export interface TeamMatchSnapshot {
  matchId: string;
  gameCreation: number;
  gameDurationSec: number;
  win: boolean;
  compTag: string;
  goldDiff15: number;
  startState: 'ahead' | 'behind';
  strongRole: Role | null;
  strongGold15: number;
  weakRole: Role | null;
  weakGold15: number;
  laneSpread15: number;
  isAsymmetric: boolean;
  objectiveSecureRate: number;
  fourPillarPassCount?: number;
  valueDeathRate: number;
  effectiveDamageRatio: number;
  throwOccurred: boolean;
  oneLineSummary: string;
}

export interface TeamLaneAsymmetryAnalysis {
  asymmetricMatchCount: number;
  totalAnalyzedCount: number;
  avgLaneSpread15: number;
  weakSideMatchCount: number;
  weakSideAvgIsolatedDeaths: number;
  weakSideValueDeathRate: number;
  weakSideResilienceScore: number;
  weakSideHeadline: string;
  weakSideCoaching: string;
  weakSideVoiceCue: string;
  strongSideMatchCount: number;
  strongSideObjVisionRate: number;
  strongSideObjSecureRate: number;
  strongSideConversionScore: number;
  strongSideHeadline: string;
  strongSideCoaching: string;
  strongSideVoiceCue: string;
  matchSnapshots: TeamMatchSnapshot[];
}

export interface TeamGameStateCoaching {
  aheadCount: number;
  aheadWins: number;
  aheadWinRate: number;
  aheadThrowCount: number;
  aheadAvgPreObjDeaths: number;
  aheadObjSecureRate: number;
  aheadHeadline: string;
  aheadStrength: string;
  aheadGrowthPoint: string;
  aheadPlaybook: string;
  behindCount: number;
  behindWins: number;
  behindWinRate: number;
  behindAvgGoldSwing15to25: number;
  behindValueDeathRate: number;
  behindEffectiveDmgRatio: number;
  behindAvgIsolatedDeaths: number;
  behindHeadline: string;
  behindStrength: string;
  behindGrowthPoint: string;
  behindPlaybook: string;
}

export interface TeamPhaseCoachingItem {
  phaseKey: 'early' | 'mid' | 'late';
  phaseLabel: string;
  timeWindow: string;
  status: 'strength' | 'balanced' | 'growth';
  statusLabel: string;
  headline: string;
  metrics: Array<{ label: string; value: string }>;
  didWell: string;
  growthPoint: string;
}

export interface TeamVoiceCallPromise {
  key: string;
  timingTag: string;
  title: string;
  voiceScript: string;
  whyNow: string;
  currentValue: string;
  goalValue: string;
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
}

export interface TeamCoachingBriefing {
  horizon: TeamCoachingHorizon;
  analyzedMatchCount: number;
  totalFlexMatchCount: number;
  wins: number;
  losses: number;
  winRate: number;
  overallWinRate: number;
  winRateDeltaFromAll: number;
  avgGoldDiff15: number;
  objectiveVisionRate: number;
  objectiveSecureRate: number;
  avgObjNumAdv?: number | null;
  avgPreObjDeaths?: number;
  avgTfSurvival?: number;
  fourPillarThreePlusRate?: number;
  teamValueDeathRate: number;
  teamEffectiveDmgRatio: number;
  bannerTitle: string;
  bannerSummary: string;
  growthDirectionTag: string;
  strengths: TeamCoachingPoint[];
  growthPoints: TeamCoachingPoint[];
  asymmetry: TeamLaneAsymmetryAnalysis;
  gameState: TeamGameStateCoaching;
  phases: TeamPhaseCoachingItem[];
  voiceCallPromises: TeamVoiceCallPromise[];
  recentMatches: TeamMatchSnapshot[];
  winLossAnalysis: WinLossCommonAnalysis;
}

export interface LatestMatchLaneRow {
  role: Role;
  memberKey: string | null;
  displayName: string;
  championName: string;
  goldDiff10: number;
  csDiff10: number;
  goldDiff15: number;
  csDiff15: number;
  xpDiff15: number;
  soloKills: number;
  firstBloodInvolved: boolean;
  turretPlates: number;
  sideStatus: 'strong' | 'weak' | 'even';
  sideLabel: string;
}

export interface LatestMatchPlayerCoaching {
  memberKey: string | null;
  displayName: string;
  role: Role;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  goldDiff15: number;
  csDiff15: number;
  cspm: number;
  effectiveDamageRatio: number;
  valueDeaths: number;
  totalDeaths: number;
  damageDealtToObjectives: number;
  damageDealtToTurrets: number;
  timeCCingOthers: number;
  teamfightSurvivalRate: number;
  didWell: string;
  mustFix: string;
}

export interface LatestMatchReport {
  match: AnalyzedMatch;
  verdictHeadline: string;
  rootCauseLines: string[];
  turningPointMinute: number | null;
  turningPointLabel: string;
  peakLeadGold: number;
  peakLeadMinute: number;
  laneRows: LatestMatchLaneRow[];
  strongSideSummary: string;
  weakSideSummary: string;
  playerCoachings: LatestMatchPlayerCoaching[];
  nextGamePromise: {
    timingTag: string;
    title: string;
    voiceScript: string;
    whyNow: string;
    currentValue: string;
    goalValue: string;
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
  };
}
