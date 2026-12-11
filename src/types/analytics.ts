export type Role = 'TOP' | 'JUG' | 'MID' | 'ADC' | 'SUP';

export const ROLES: Role[] = ['TOP', 'JUG', 'MID', 'ADC', 'SUP'];

export const ROLE_LABELS: Record<Role, string> = {
  TOP: '탑',
  JUG: '정글',
  MID: '미드',
  ADC: '원딜',
  SUP: '서폿',
};

export type RegionCode = 'kr' | 'na' | 'eu' | 'sea';

export type QueueFilter = 'all' | 'flex' | 'five_stack';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type MetricKey =
  | 'lane_diff_15'
  | 'vision_habits'
  | 'fatal_deaths'
  | 'core_and_gold_hoard'
  | 'gold_efficiency_kp'
  | 'objective_vision_60s'
  | 'death_heatmap'
  | 'early_skirmish_join'
  | 'lead_conversion_throw'
  | 'champ_pool_synergy';

export interface RosterMember {
  memberKey: string;
  displayName: string;
  gameName: string;
  tagLine: string;
  puuid?: string;
}

export interface TeamInfo {
  id: string;
  name: string;
  region: RegionCode;
  roster: RosterMember[];
  lastSyncedAt: string | null;
  riotKeyConfigured: boolean;
  ddragonVersion?: string;
}

export interface EnemyPlayerSlot {
  role: Role;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  // Extended opponent KPIs for 1:1 role benchmarking (optional for backwards compatibility)
  visionScore?: number;
  vspm?: number;
  wardsPlaced?: number;
  wardsKilled?: number;
  controlWardsBought?: number;
  cspm?: number;
  goldEarned?: number;
  gpm?: number;
  damageToChampions?: number;
  dpm?: number;
  damageShare?: number;
  damagePerGoldRatio?: number;
  damageDealtToObjectives?: number;
  damageDealtToTurrets?: number;
  timeCCingOthers?: number;
  damageSelfMitigated?: number;
  killParticipation?: number;
}

export interface PlayerMatchMetrics {
  memberKey: string | null;
  isSquadMember: boolean;
  role: Role;
  displayName: string;
  gameName: string;
  tagLine: string;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  win: boolean;
  // 1. 10m / 15m Laning Diff
  csDiff10: number;
  csDiff15: number;
  goldDiff10: number;
  goldDiff15: number;
  xpDiff10: number;
  xpDiff15: number;
  turretPlates: number;
  // 2. Vision & Control Ward Habits
  controlWardsBought: number;
  wardsPlaced: number;
  wardsKilled: number;
  visionScore: number;
  vspm: number;
  trinketSwapSec: number | null;
  // 3. Isolated & Pre-Objective Fatal Deaths
  isolatedDeaths: number;
  preObjectiveDeaths: number;
  totalDeaths: number;
  // 4. First Core Timing & Gold Hoarding
  firstCoreItemName: string;
  firstCoreSec: number | null;
  goldHoardMinutes: number;
  // 5. Gold Share vs Damage/Tank Efficiency & KP%
  goldShare: number;
  damageShare: number;
  tankShare: number;
  damagePerGoldRatio: number;
  killParticipation: number;
  // 6. Meaningful Impact Metrics (Productive Deaths & Kill-Conversion Effective Damage)
  valueDeaths?: number;
  costlyDeaths?: number;
  effectiveDamage?: number;
  totalChampionDamage?: number;
  effectiveDamageRatio?: number;
  // 7. Extended 4 Core Real-Match Metric Groups
  damageDealtToObjectives?: number;
  damageDealtToTurrets?: number;
  timeCCingOthers?: number;
  damageSelfMitigated?: number;
  teamfightSurvivalRate?: number;
  cspm?: number;
  gpm?: number;
  soloKills?: number;
  firstBloodInvolved?: boolean;
  peakGoldHoard?: { minute: number; gold: number } | null;
  // 8. Riot Match-V5 Subclass / Archetype Challenge Signals
  effectiveHealAndShielding?: number;
  saveAllyFromDeath?: number;
  immobilizeAndKillWithAlly?: number;
  pickKillWithAlly?: number;
  damageTakenOnTeamPercentage?: number; // 0..100
  jungleCsBefore10Minutes?: number;
  scuttleCrabKills?: number;
  soloTurretsLategame?: number;
  // 9. Riot Match-V5 Advanced Micro / Laning / Vision Challenges
  skillshotsHit?: number;
  skillshotsDodged?: number;
  visionScoreAdvantageLaneOpponent?: number; // percentage, e.g. +24.5 or -18.2
  outnumberedKills?: number;
  turretPlatesTaken?: number;
  wardTakedownsBefore20M?: number;
}

export interface MapWardPin {
  x: number;
  y: number;
  team: 'ally' | 'enemy';
  action: 'placed' | 'cleared';
  wardType?: string;
  actorName?: string;
  championName?: string;
  timestampSec: number;
}

export interface ChampionWaypoint {
  tSec: number;
  x: number;
  y: number;
  action?: 'start' | 'ward' | 'kill' | 'assist' | 'death' | 'objective' | 'turret' | 'end';
}

export interface MapChampionSnapshot {
  role: Role;
  championName: string;
  displayName: string;
  isAlly: boolean;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  nextX?: number;
  nextY?: number;
  waypoints?: ChampionWaypoint[];
  currentGold?: number;
  level?: number;
  completedItemIds?: number[];
}

export interface DeathDamageSource {
  attackerChampion: string;
  attackerName?: string;
  spellName?: string;
  physicalDamage: number;
  magicDamage: number;
  trueDamage: number;
  totalDamage: number;
}

export interface MapMicroEvent {
  timestampSec: number;
  type: 'ward_placed' | 'ward_cleared' | 'kill' | 'objective' | 'turret';
  team: 'ally' | 'enemy';
  x: number;
  y: number;
  label: string;
  actorChampion?: string;
  targetChampion?: string;
  wardType?: string;
}

export interface DeathEvent {
  id: string;
  timestampSec: number;
  victimMemberKey: string | null;
  victimRole: Role;
  victimName: string;
  championName: string;
  killerChampion?: string;
  unspentGoldAtDeath?: number;
  x: number;
  y: number;
  zoneLabel: string;
  isIsolated: boolean;
  nearObjective: boolean;
  objectiveType?: 'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR';
  deathQuality?: 'value' | 'costly' | 'neutral';
  tradeSummary?: string;
  wardPins?: MapWardPin[];
  championSnapshots?: MapChampionSnapshot[];
  deathRecap?: DeathDamageSource[];
  microEvents?: MapMicroEvent[];
}

export type ObjectiveOutcomeCategory =
  // Success patterns
  | 'VISION_CLEAN_TAKE'
  | 'NUMBERS_PICK_CONVERT'
  | 'CROSSMAP_UNCONTESTED'
  | 'TEAMFIGHT_WIN_TAKE'
  | 'CLUTCH_STEAL'
  // Failure patterns
  | 'PRE_OBJ_PICK_LOSS'
  | 'BLIND_LATE_CONCEDE'
  | 'TEAMFIGHT_LOST'
  | 'CROSSMAP_TRADED'
  | 'SETUP_HESITATION_STEAL';

export type ObjectiveAftermathRating =
  | 'snowball'
  | 'clean_reset'
  | 'overchase_throw'
  | 'damage_control'
  | 'wipe_collapse';

export interface ObjectiveVisionWindow {
  timestampSec: number;
  objectiveType: 'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR';
  securedByUs: boolean;
  allyWardsPlaced60s: number;
  allyWardsCleared60s: number;
  enemyWardsPlaced60s: number;
  // Upgraded 4-phase situational breakdown
  monsterCount?: number;
  allySecuredCount?: number;
  outcomeCategory?: ObjectiveOutcomeCategory;
  outcomeLabel?: string;
  allyNearCount?: number;
  enemyNearCount?: number;
  preKillsForUs?: number;
  preKillsForEnemy?: number;
  afterKillsForUs?: number;
  afterKillsForEnemy?: number;
  afterTurretsTaken?: number;
  aftermathRating?: ObjectiveAftermathRating;
  aftermathLabel?: string;
  setupPhase?: {
    status: 'advantage' | 'contested' | 'blind';
    label: string;
    summary: string;
  };
  convergencePhase?: {
    status: 'advantage' | 'even' | 'disadvantage';
    label: string;
    summary: string;
  };
  executionPhase?: {
    status: 'success' | 'fail';
    label: string;
    summary: string;
  };
  aftermathPhase?: {
    rating: ObjectiveAftermathRating;
    label: string;
    summary: string;
  };
  playerDetails?: ObjectivePlayerDetails;
  wardPins?: MapWardPin[];
  championSnapshots?: MapChampionSnapshot[];
  microEvents?: MapMicroEvent[];
}

export interface ObjectivePlayerDetails {
  wardContributors: string[];
  zeroWardAllies: string[];
  allyNearNames: string[];
  allyFarNotes: string[];
  wavePushSummary: string;
  unspentGoldHolders: string[];
  prePickActors: string[];
  aftermathActors: string[];
}

export interface EarlySkirmishEvent {
  timestampSec: number;
  locationZone: string;
  allyParticipants: number;
  enemyParticipants: number;
  allyRoles: Role[];
  allyMemberKeys: string[];
  wonSkirmish: boolean;
  killsForUs: number;
  killsForEnemy: number;
}

export interface GoldTimelinePoint {
  minute: number;
  teamGoldDiff: number;
}

export interface ThrowPoint {
  minute: number;
  peakLeadGold: number;
  dropGold: number;
  summary: string;
}

export type MissedOpportunityType =
  | 'POST_FIGHT_OBJ_MISS'
  | 'CROSSMAP_FREE_OBJ'
  | 'POST_KILL_TURRET_WASTE'
  | 'SETUP_HESITATION_LOSS';

export interface MissedOpportunityEvent {
  id: string;
  timestampSec: number;
  type: MissedOpportunityType;
  typeLabel: string;
  targetLabel: string;
  situationEvidence: string;
  recommendedVoiceCall: string;
  severity: 'high' | 'medium';
}

export interface DraftBanSlot {
  championId: number;
  championName: string;
  pickTurn: number;
  teamId: 100 | 200;
}

export interface AnalyzedMatch {
  matchId: string;
  queueId: number;
  queueLabel: string;
  gameVersion?: string;
  gameCreation: number;
  gameDurationSec: number;
  win: boolean;
  ourTeamId: 100 | 200;
  matchedRosterCount: number;
  compTag: string;
  players: PlayerMatchMetrics[];
  enemies?: EnemyPlayerSlot[];
  bans?: DraftBanSlot[];
  deathEvents: DeathEvent[];
  objectiveWindows: ObjectiveVisionWindow[];
  earlySkirmishes: EarlySkirmishEvent[];
  goldTimeline: GoldTimelinePoint[];
  goldDiff15: number;
  throwPoint: ThrowPoint | null;
  missedOpportunities?: MissedOpportunityEvent[];
  note: string;
  source: 'riot';
}

export interface ActionItem {
  id: string;
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  targetScope: string; // 'TEAM' or memberKey
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
  status: 'open' | 'done';
  createdAt: string;
}

export interface QuickWinRecommendation {
  key: string;
  metricKey: MetricKey;
  metricLabel: string;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  targetScope: string; // 'TEAM' or memberKey
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
  impactScore: number;
  priorityScore: number;
}

export interface ZoneCluster {
  zoneLabel: string;
  count: number;
  isolatedCount: number;
  preObjectiveCount: number;
  topVictim: string;
  avgMinute: number;
}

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
  // Extended 4 Core Metric Group Averages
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

export interface MatchDriverFactor {
  key: string;
  category: string;
  headline: string;
  evidence: string;
  impact: 'positive' | 'negative' | 'warning';
  weight: number;
}

export interface MatchDiagnosis {
  verdictLabel: string;
  summaryLine: string;
  primaryFactors: MatchDriverFactor[];
  watchOutOrHighlight: MatchDriverFactor | null;
  nextGameCue: string;
}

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

export interface AiCoachPoint {
  category: string;
  title: string;
  evidence: string;
  detail: string;
  actionSteps?: string[];
  matchExamples?: string[];
}

export interface AiCoachFixPoint extends AiCoachPoint {
  goalValue: string;
  howToExecute: string;
  difficulty: DifficultyLevel;
}

export interface AiCoachVoiceCall {
  timingTag: string;
  title: string;
  voiceScript: string;
  whyNow: string;
  goalValue: string;
  difficulty: DifficultyLevel;
}

export interface AiCoachPlayerPrescription {
  memberKey?: string;
  memberName: string;
  primaryRole: string;
  grade: string;
  keyStrength: string;
  criticalFix: string;
  practiceDrill: string;
  playstyleTitle?: string;
  bannerHeadline?: string;
  bannerSummary?: string;
  strengths?: AiCoachPoint[];
  criticalFixes?: AiCoachFixPoint[];
  winFormula?: string;
  reboundCue?: string;
}

export interface AiCoachTeamPhaseFeedback {
  phaseKey: 'early' | 'mid' | 'late';
  phaseLabel: string;
  didWellPoints: MatchFeedbackPoint[];
  mustFixPoints: MatchFeedbackPoint[];
}

export interface AiCoachTeamBriefing {
  bannerTitle: string;
  bannerSummary: string;
  growthDirectionTag: string;
  strengths: AiCoachPoint[];
  weaknesses: AiCoachPoint[];
  voiceCallPromises: AiCoachVoiceCall[];
  phaseFeedback?: AiCoachTeamPhaseFeedback[];
}

export interface AiCoachRecommendedAction {
  title: string;
  targetScope: string;
  targetName: string;
  difficulty: DifficultyLevel;
  goalValue: string;
  howToExecute: string;
}

export interface AiCoachReport {
  id: string;
  createdAt: string;
  matchCount: number;
  headline: string;
  executiveSummary: string;
  teamIdentity: string;
  trendAnalysis: string;
  structuralWinFactors: string[];
  structuralLossCauses: string[];
  rosterAndDraftStrategy: string[];
  playerPrescriptions: AiCoachPlayerPrescription[];
  tenGameTrainingPlan: string[];
  recommendedActions: AiCoachRecommendedAction[];
  teamBriefing?: AiCoachTeamBriefing;
}

export interface AiCoachChatMessage {
  id: string;
  role: 'user' | 'coach';
  content: string;
  matchCount: number;
  createdAt: string;
}

export interface AiCoachState {
  latestReport: AiCoachReport | null;
  messages: AiCoachChatMessage[];
  storedMatchCount: number;
  geminiConfigured: boolean;
}

export interface MatchLaneMatchupTip {
  role: Role;
  allyChampion: string;
  enemyChampion: string;
  advantage: 'ally' | 'even' | 'enemy';
  advantageLabel: string;
  earlyTip: string;
}

export interface DraftStoryStep {
  stepNumber: number;
  phaseLabel: string;
  turnTag: string;
  headline: string;
  narrative: string;
  highlightChampions: string[];
  tacticalNote: string;
  tone: 'ally' | 'enemy' | 'neutral';
}

export interface DraftPlaybookItem {
  title: string;
  detail: string;
  executionStatus: 'executed' | 'partial' | 'missed';
  actualEvidence: string;
}

export interface DraftAlternativePick {
  role: Role;
  originalChampion: string;
  suggestedChampion: string;
  reason: string;
  impactSummary: string;
  rosterFitNote?: string;
}

export interface DraftSynergyPair {
  pairLabel: string;
  champions: string[];
  note: string;
}

export interface MatchCompEarlyAnalysis {
  matchId: string;
  createdAt: string;
  draftVersion?: number;
  headline: string;
  draftVerdictBadge?: string;
  draftScoreAlly?: number;
  draftScoreEnemy?: number;
  executionDifficulty?: 'low' | 'medium' | 'high';
  executionDifficultyNote?: string;
  allyCompIdentity: string;
  enemyCompIdentity: string;
  earlyWinCondition: string;
  actualVsPlanReview: string;
  junglePathingPlan: string;
  strongSideTarget: string;
  weakSideSurvivalPlan: string;
  firstObjectivePlan: string;
  earlyDangerWatchouts: string[];
  laneMatchupTips: MatchLaneMatchupTip[];
  draftStorySteps?: DraftStoryStep[];
  mustDoPlays?: DraftPlaybookItem[];
  mustAvoidPlays?: DraftPlaybookItem[];
  whatIfAlternatives?: DraftAlternativePick[];
  synergyPairs?: DraftSynergyPair[];
}

export interface MatchFeedbackPoint {
  timestamp: string;
  topic: string;
  observation: string;
  actionRule: string;
}

export interface MatchPlayerDeepReview {
  role: Role;
  memberKey: string | null;
  displayName: string;
  championName: string;
  summaryHeadline: string;
  didWellPoints: MatchFeedbackPoint[];
  mustFixPoints: MatchFeedbackPoint[];
}

export interface MatchObjectiveDeepReview {
  objectiveIndex: number;
  timestampSec: number;
  tacticalVerdict: string;
  setupNote: string;
  convergenceNote: string;
  executionNote: string;
  aftermathNote: string;
  nextTimeCall: string;
}

export interface MatchDeepReview {
  matchId: string;
  createdAt: string;
  matchHeadline: string;
  playerReviews: MatchPlayerDeepReview[];
  objectiveReviews: MatchObjectiveDeepReview[];
}

export type RoleDutyStatus = 'pass' | 'warn' | 'fail';

export type RoleDutyVsEnemyStatus = 'win' | 'even' | 'lose' | 'na';

export type RoleDutyTier = 'core' | 'archetype';

export type ChampionArchetypeId =
  | 'sup_tank'
  | 'sup_enchanter'
  | 'sup_catcher'
  | 'sup_mage'
  | 'jug_tank'
  | 'jug_bruiser'
  | 'jug_carry'
  | 'top_tank'
  | 'top_split'
  | 'top_ranged'
  | 'mid_mage'
  | 'mid_assassin'
  | 'mid_roam'
  | 'adc_hyper'
  | 'adc_utility'
  | 'adc_lane';

export interface ChampionArchetypeInfo {
  id: ChampionArchetypeId;
  role: Role;
  label: string; // e.g. '탱커 · 이니시'
  shortTag: string; // e.g. '탱커/이니시'
  summary: string;
  keyMetrics: string[];
}

export interface RoleDutyCheck {
  key: string;
  tier?: RoleDutyTier;
  label: string;
  shortDesc: string;
  myDisplay: string;
  standardDisplay: string;
  enemyDisplay: string | null;
  enemyDiffDisplay: string | null;
  status: RoleDutyStatus;
  statusLabel: string;
  vsEnemy: RoleDutyVsEnemyStatus;
  standardMet: boolean;
  standardPassButEnemyLost: boolean;
  score: number; // 0..20
  coachingHint: string;
}

export interface PlayerRoleScorecard {
  role: Role;
  roleTitle: string;
  archetype?: ChampionArchetypeInfo;
  memberKey: string | null;
  displayName: string;
  championName: string;
  enemyChampionName: string | null;
  hasEnemyComparison: boolean;
  totalScore: number; // 0..100
  coreScore?: number; // 0..60
  archetypeScore?: number; // 0..40
  grade: string; // S, A, B, C, D (5-tier canonical scale)
  gradeCapped?: boolean;
  gradeCapReason?: string | null;
  passCount: number;
  warnCount: number;
  failCount: number;
  enemyWinCount: number;
  enemyLoseCount: number;
  duties: RoleDutyCheck[];
  topStrengthDuty: RoleDutyCheck;
  topWeaknessDuty: RoleDutyCheck;
}

export interface CumulativeRoleDutyStat {
  key: string;
  tier?: RoleDutyTier;
  sampleGames?: number;
  label: string;
  standardDisplay: string;
  avgMyDisplay: string;
  avgEnemyDisplay: string | null;
  avgDiffDisplay: string | null;
  standardPassRate: number; // 0..100
  enemyWinRate: number | null; // 0..100
  enemyComparedGames: number;
  avgScore: number; // 0..20
  status: RoleDutyStatus;
  statusLabel: string;
  coachingHint: string;
}

export interface MemberRoleArchetypeMastery {
  archetypeId: ChampionArchetypeId;
  label: string;
  shortTag: string;
  games: number;
  avgScore: number;
  avgCoreScore: number;
  avgArchetypeScore: number;
  grade: string;
  guardrailCapCount: number;
}

export interface MemberRoleMasterySummary {
  memberKey: string;
  displayName: string;
  role: Role;
  roleTitle: string;
  games: number;
  enemyComparedGames: number;
  avgScore: number; // 0..100
  avgCoreScore?: number; // 0..60
  avgArchetypeScore?: number; // 0..40
  guardrailCapCount?: number;
  grade: string;
  availableRoles: Array<{ role: Role; games: number }>;
  archetypeBreakdown?: MemberRoleArchetypeMastery[];
  duties: CumulativeRoleDutyStat[];
  strongestDuty: CumulativeRoleDutyStat;
  weakestDuty: CumulativeRoleDutyStat;
}

export interface StoryMomentEvidenceItem {
  timestamp: string;
  timestampSec?: number;
  category: 'trigger' | 'objective' | 'vision' | 'combat' | 'positioning';
  fact: string;
}

export interface StoryMomentFeedback {
  beatId: string;
  clock: string;
  verdictTone: 'good' | 'mixed' | 'regret';
  verdictBadge: string;
  headline: string;
  fightTriggerAnalysis: string;
  objectiveCallVerdict: string;
  visionTimingVerdict: string;
  turningPointClock: string;
  turningPointSec: number;
  betterAlternative: string;
  evidenceList: StoryMomentEvidenceItem[];
  retroQuestions: string[];
  nextTimeCall: string;
}

export interface MatchStoryFeedbackBundle {
  matchId: string;
  modelUsed: string;
  overallFlowSummary: string;
  moments: StoryMomentFeedback[];
  createdAt: string;
}

