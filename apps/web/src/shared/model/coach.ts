import type { DifficultyLevel, Role } from './roster.ts';

interface MatchFeedbackPoint {
  timestamp: string;
  topic: string;
  observation: string;
  actionRule: string;
}

interface AiCoachPoint {
  category: string;
  title: string;
  evidence: string;
  detail: string;
  actionSteps?: string[];
  matchExamples?: string[];
}

interface AiCoachFixPoint extends AiCoachPoint {
  goalValue: string;
  howToExecute: string;
  difficulty: DifficultyLevel;
}

interface AiCoachVoiceCall {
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

interface AiCoachTeamPhaseFeedback {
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

interface DraftAlternativePick {
  role: Role;
  originalChampion: string;
  suggestedChampion: string;
  reason: string;
  impactSummary: string;
  rosterFitNote?: string;
}

interface DraftSynergyPair {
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

interface MatchPlayerDeepReview {
  role: Role;
  memberKey: string | null;
  displayName: string;
  championName: string;
  summaryHeadline: string;
  didWellPoints: MatchFeedbackPoint[];
  mustFixPoints: MatchFeedbackPoint[];
}

interface MatchObjectiveDeepReview {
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

interface StoryMomentEvidenceItem {
  timestamp: string;
  timestampSec?: number;
  category: 'trigger' | 'objective' | 'vision' | 'combat' | 'positioning';
  fact: string;
}

interface StoryMomentFeedback {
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
