import type { GameFlowStageView } from '../../../entities/game-flow/index.ts';
import { formatKstDateTime } from '../../../shared/lib/index.ts';
import type { AiCoachTeamBriefing } from '../../../shared/model/index.ts';

export interface CoachTraitItem {
  key: string;
  category: string;
  title: string;
  evidence: string;
  coachingNote: string;
  actionSteps: string[];
  matchExamples: string[];
}

export interface AiVoiceRecommendationItem {
  key: string;
  timingTag: string;
  title: string;
  currentVsGoal: string;
  voiceScript: string;
  whyNow: string;
}

export function formatShortDate(ts: number): string {
  return formatKstDateTime(ts);
}

export function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}분`;
}

export function flowStatusBadgeClass(status: GameFlowStageView['status']): string {
  if (status === 'good') return 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]';
  if (status === 'warn') return 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]';
  return 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';
}

export function flowStatusAccentColor(status: GameFlowStageView['status']): string {
  if (status === 'good') return 'text-[#3F6212]';
  if (status === 'warn') return 'text-[#A16207]';
  return 'text-[#BE123C]';
}

export function mapAiStrengths(aiTeam: AiCoachTeamBriefing | null): CoachTraitItem[] {
  if (!aiTeam?.strengths || aiTeam.strengths.length === 0) return [];
  return aiTeam.strengths.map((s, idx) => ({
    key: `ai_team_str_${idx}`,
    category: s.category,
    title: s.title,
    evidence: s.evidence,
    coachingNote: s.detail,
    actionSteps: s.actionSteps ?? [],
    matchExamples: s.matchExamples ?? [],
  }));
}

export function mapAiWeaknesses(aiTeam: AiCoachTeamBriefing | null): CoachTraitItem[] {
  if (!aiTeam?.weaknesses || aiTeam.weaknesses.length === 0) return [];
  return aiTeam.weaknesses.map((w, idx) => ({
    key: `ai_team_weak_${idx}`,
    category: w.category,
    title: w.title,
    evidence: w.evidence,
    coachingNote: w.detail,
    actionSteps: w.actionSteps ?? [],
    matchExamples: w.matchExamples ?? [],
  }));
}

export function mapAiVoiceRecommendations(
  aiTeam: AiCoachTeamBriefing | null
): AiVoiceRecommendationItem[] {
  if (!aiTeam?.voiceCallPromises || aiTeam.voiceCallPromises.length === 0) {
    return [];
  }
  return aiTeam.voiceCallPromises.map((v, idx) => ({
    key: `ai_rec_${idx}`,
    timingTag: v.timingTag,
    title: v.title,
    currentVsGoal: `목표 ${v.goalValue}`,
    voiceScript: v.voiceScript,
    whyNow: v.whyNow,
  }));
}
