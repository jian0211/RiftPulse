import type {
  GameFlowEvaluation,
  GameFlowStageEvaluation,
  GameFlowStageId,
  GameFlowStatus,
} from '@riftpulse/domain';
import { presentEarlyLane, presentVisionControl } from './presentEarlyStages.ts';
import {
  presentObjectiveSetup,
  presentRiskManagement,
  presentTeamfightClosing,
} from './presentMidLateStages.ts';
import type { GameFlowStageView } from './stageViewTypes.ts';

function presentGameFlowStage(stage: GameFlowStageEvaluation): GameFlowStageView {
  switch (stage.id) {
    case 'early_lane':
      return presentEarlyLane(stage);
    case 'vision_control':
      return presentVisionControl(stage);
    case 'objective_setup':
      return presentObjectiveSetup(stage);
    case 'risk_management':
      return presentRiskManagement(stage);
    case 'teamfight_closing':
      return presentTeamfightClosing(stage);
    default: {
      const exhaustive: never = stage;
      throw new Error(`Unhandled GameFlowStageEvaluation: ${String(exhaustive)}`);
    }
  }
}

export interface GameFlowRecommendationView {
  key: string;
  stageId: GameFlowStageId;
  stageOrder: number;
  stageTitle: string;
  stageStatus: GameFlowStatus;
  stageStatusLabel: string;
  timingTag: string;
  title: string;
  currentVsGoal: string;
  voiceScript: string;
  whyNow: string;
  actionSteps: string[];
}

export interface GameFlowViewModel {
  analyzedCount: number;
  stages: GameFlowStageView[];
  goodCount: number;
  warnCount: number;
  weakCount: number;
  strongestStage: GameFlowStageView | null;
  weakestStage: GameFlowStageView | null;
  headline: string;
  recommendations: GameFlowRecommendationView[];
}

function buildHeadline(
  evaluation: GameFlowEvaluation,
  byId: ReadonlyMap<GameFlowStageId, GameFlowStageView>,
  strongest: GameFlowStageView | null,
  weakest: GameFlowStageView | null
): string {
  if (evaluation.goodCount >= 4) {
    return `전반적인 경기 흐름이 매우 탄탄합니다 (${evaluation.goodCount}/5단계 양호). ${weakest?.title ?? ''}만 다듬으면 완성도가 더 올라갑니다.`;
  }
  if (evaluation.weakCount >= 2 && weakest) {
    const weakNames = evaluation.priorityStageIds
      .map((id) => byId.get(id))
      .filter((s): s is GameFlowStageView => s !== undefined && s.status === 'weak')
      .slice(0, 2)
      .map((s) => s.title)
      .join(' · ');
    return `${weakNames} 단계에서 흐름이 자주 끊기고 있습니다. 아래 추천 가이드를 다음 판 1순위로 적용해 보세요.`;
  }
  if (weakest) {
    return strongest?.status === 'good'
      ? `${strongest.title}은 강점이고, ${weakest.title} 단계가 현재 승률을 끌어올릴 핵심 레버입니다.`
      : `현재 5단계 모두 양호 기준에 못 미칩니다. 상대적으로 버티는 ${strongest?.title ?? ''} 외에 ${weakest.title} 단계부터 보완해 보세요.`;
  }
  return '';
}

export function toGameFlowViewModel(evaluation: GameFlowEvaluation): GameFlowViewModel {
  if (evaluation.analyzedCount === 0) {
    return {
      analyzedCount: 0,
      stages: [],
      goodCount: 0,
      warnCount: 0,
      weakCount: 0,
      strongestStage: null,
      weakestStage: null,
      headline: '경기 데이터를 동기화하면 5단계 흐름 진단이 생성됩니다.',
      recommendations: [],
    };
  }

  const stages = evaluation.stages.map(presentGameFlowStage);
  const byId = new Map(stages.map((s) => [s.id, s]));
  const strongestStage = evaluation.strongestStageId
    ? (byId.get(evaluation.strongestStageId) ?? null)
    : null;
  const weakestStage = evaluation.weakestStageId
    ? (byId.get(evaluation.weakestStageId) ?? null)
    : null;

  const recommendations: GameFlowRecommendationView[] = evaluation.priorityStageIds
    .map((id) => byId.get(id))
    .filter((s): s is GameFlowStageView => s !== undefined)
    .map((s) => ({
      key: `flow_rec_${s.id}`,
      stageId: s.id,
      stageOrder: s.order,
      stageTitle: s.title,
      stageStatus: s.status,
      stageStatusLabel: s.statusLabel,
      timingTag: s.recommendation.timingTag,
      title: s.recommendation.title,
      currentVsGoal: s.recommendation.currentVsGoal,
      voiceScript: s.recommendation.voiceScript,
      whyNow: s.recommendation.whyNow,
      actionSteps: s.recommendation.actionSteps,
    }));

  return {
    analyzedCount: evaluation.analyzedCount,
    stages,
    goodCount: evaluation.goodCount,
    warnCount: evaluation.warnCount,
    weakCount: evaluation.weakCount,
    strongestStage,
    weakestStage,
    headline: buildHeadline(evaluation, byId, strongestStage, weakestStage),
    recommendations,
  };
}
