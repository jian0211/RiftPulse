import type {
  MemberEnrichedMatchLog,
  MemberTraitTag,
} from '../../../entities/member-profile/index.ts';
import type {
  ActionItem,
  AiCoachPlayerPrescription,
  AiCoachReport,
  AnalyzedMatch,
  DifficultyLevel,
  MemberGrowthProfile,
  MetricKey,
  PlayerAggregate,
  Role,
  RosterMember,
  TeamAggregateSummary,
} from '../../../shared/model/index.ts';

export interface PersonalMissionPayload {
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  targetScope: string;
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
}

export interface IndividualPageProps {
  summary: TeamAggregateSummary;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  ddragonVersion?: string;
  selectedMemberKey: string;
  aiReport: AiCoachReport | null;
  generatingAiReport: boolean;
  onRefreshAiReport: () => Promise<void>;
  onSelectMember: (memberKey: string) => void;
  onCopyMemberLink: (memberKey: string) => void;
  onAddPersonalMission: (payload: PersonalMissionPayload) => Promise<void>;
  onToggleAction: (actionId: string, nextStatus: 'open' | 'done') => Promise<void>;
  onDeleteAction: (actionId: string) => Promise<void>;
  onInspectMatch: (matchId: string) => void;
  onGoToPrinciples?: () => void;
}

export type ProfileSubTab = 'profile' | 'coaching' | 'matches';

export interface ResolvedStrengthItem {
  key: string;
  category: string;
  title: string;
  evidence: string;
  potentialMessage: string;
  actionSteps: string[] | undefined;
  matchExamples: string[] | undefined;
}

export interface RecommendedMissionAction {
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
}

export interface ResolvedImprovementItem {
  key: string;
  category: string;
  title: string;
  evidence: string;
  potentialMessage: string;
  actionSteps: string[] | undefined;
  matchExamples: string[] | undefined;
  nextStepAction?: RecommendedMissionAction;
}

export interface ActiveNarrativeSummary {
  bannerTitle: string;
  bannerSummary: string;
  playstyleTitle: string;
  topImprovement: string;
  winFormula: string;
  reboundCue: string;
  isAiBacked: boolean;
}

export function gradeBadgeLightClass(grade: string): string {
  if (grade.startsWith('S')) {
    return 'bg-[#132118] text-[#84CC16] border-[#132118]';
  }
  if (grade.startsWith('A')) {
    return 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]';
  }
  if (grade.startsWith('B')) {
    return 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]';
  }
  if (grade.startsWith('C')) {
    return 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]';
  }
  return 'bg-[#FFE4E6] text-[#BE123C] border-[#FDA4AF]';
}

export function gradeBadgeAnchorClass(grade: string): string {
  if (grade.startsWith('S')) {
    return 'bg-[#84CC16] text-[#121A14] border-[#BEF264]';
  }
  if (grade.startsWith('A')) {
    return 'bg-[#ECFCCB] text-[#3F6212] border-[#84CC16]';
  }
  if (grade.startsWith('B')) {
    return 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]';
  }
  if (grade.startsWith('C')) {
    return 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]';
  }
  return 'bg-[#FFE4E6] text-[#BE123C] border-[#FDA4AF]';
}

export function winRateTextClass(wr: number): string {
  if (wr >= 60) return 'text-[#3F6212]';
  if (wr >= 50) return 'text-[#4D7C0F]';
  if (wr >= 40) return 'text-[#5A665C]';
  return 'text-[#E11D48]';
}

export function winRateBarClass(wr: number): string {
  if (wr >= 60) return 'bg-[#4D7C0F]';
  if (wr >= 50) return 'bg-[#84CC16]';
  if (wr >= 40) return 'bg-[#94A397]';
  return 'bg-[#E11D48]';
}

export function traitToneClass(tone: MemberTraitTag['tone']): string {
  if (tone === 'award') {
    return 'bg-[#84CC16]/20 border-[#84CC16]/55 text-[#D9F99D]';
  }
  if (tone === 'strength') {
    return 'bg-[#1B2F22] border-[#2A4534] text-[#84CC16]';
  }
  if (tone === 'caution') {
    return 'bg-[#E11D48]/20 border-[#FB7185]/45 text-[#FDA4AF]';
  }
  return 'bg-[#1B2F22] border-[#2A4534] text-[#C5D6C9]';
}

export function findAiPrescription(
  aiReport: AiCoachReport | null,
  player: PlayerAggregate | undefined
): AiCoachPlayerPrescription | null {
  if (!aiReport || !player) return null;
  return (
    aiReport.playerPrescriptions.find(
      (p) =>
        (p.memberKey && p.memberKey === player.memberKey) ||
        p.memberName.trim() === player.displayName.trim() ||
        p.memberName.trim() === player.gameName.trim()
    ) || null
  );
}

export function resolveStrengths(
  aiPrescription: AiCoachPlayerPrescription | null,
  growthProfile: MemberGrowthProfile | null
): ResolvedStrengthItem[] {
  if (aiPrescription?.strengths && aiPrescription.strengths.length > 0) {
    return aiPrescription.strengths.map((s, idx) => ({
      key: `ai_str_${idx}`,
      category: s.category,
      title: s.title,
      evidence: s.evidence,
      potentialMessage: s.detail,
      actionSteps: s.actionSteps,
      matchExamples: s.matchExamples,
    }));
  }
  return (growthProfile?.strengths || []).map((s) => ({
    ...s,
    actionSteps: undefined,
    matchExamples: undefined,
  }));
}

export function resolveImprovements(
  aiPrescription: AiCoachPlayerPrescription | null,
  growthProfile: MemberGrowthProfile | null
): ResolvedImprovementItem[] {
  if (aiPrescription?.criticalFixes && aiPrescription.criticalFixes.length > 0) {
    return aiPrescription.criticalFixes.map((f, idx) => ({
      key: `ai_fix_${idx}`,
      category: f.category,
      title: f.title,
      evidence: f.evidence,
      potentialMessage: f.detail,
      actionSteps: f.actionSteps,
      matchExamples: f.matchExamples,
      nextStepAction: {
        metricKey: 'fatal_deaths',
        difficulty: f.difficulty,
        title: f.title,
        currentValue: f.evidence,
        goalValue: f.goalValue,
        howToExecute: f.howToExecute,
      },
    }));
  }
  return (growthProfile?.growthOpportunities || []).map((g) => ({
    ...g,
    actionSteps: undefined,
    matchExamples: undefined,
  }));
}

export function resolveActiveNarrative(
  aiPrescription: AiCoachPlayerPrescription | null,
  growthProfile: MemberGrowthProfile | null
): ActiveNarrativeSummary {
  return {
    bannerTitle: aiPrescription?.bannerHeadline || growthProfile?.analysisBannerTitle || '',
    bannerSummary: aiPrescription?.bannerSummary || growthProfile?.analysisBannerSummary || '',
    playstyleTitle: aiPrescription?.playstyleTitle || growthProfile?.playstyleTitle || '',
    topImprovement:
      aiPrescription?.criticalFixes?.[0]?.title ||
      aiPrescription?.criticalFix ||
      growthProfile?.topImprovementTitle ||
      '',
    winFormula: aiPrescription?.winFormula || growthProfile?.winFormula || '',
    reboundCue: aiPrescription?.reboundCue || growthProfile?.reboundCue || '',
    isAiBacked: Boolean(aiPrescription?.bannerHeadline),
  };
}

export function filterMemberLogs(
  logs: MemberEnrichedMatchLog[] | undefined,
  roleFilter: Role | 'ALL',
  champFilter: string,
  resultFilter: 'ALL' | 'WIN' | 'LOSS'
): MemberEnrichedMatchLog[] {
  if (!logs) return [];
  return logs.filter((log) => {
    if (roleFilter !== 'ALL' && log.role !== roleFilter) return false;
    if (champFilter !== 'ALL' && log.championName !== champFilter) return false;
    if (resultFilter === 'WIN' && !log.win) return false;
    if (resultFilter === 'LOSS' && log.win) return false;
    return true;
  });
}
