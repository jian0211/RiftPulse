import type { GameFlowStageEvaluation, GameFlowStageId, GameFlowStatus } from '@riftpulse/domain';

export interface GameFlowSubMetricView {
  label: string;
  value: string;
  target: string;
  met: boolean;
}

export interface GameFlowStageView {
  id: GameFlowStageId;
  order: number;
  title: string;
  phaseLabel: string;
  status: GameFlowStatus;
  statusLabel: string;
  score: number;
  primaryLabel: string;
  primaryValue: string;
  targetLabel: string;
  summary: string;
  subMetrics: GameFlowSubMetricView[];
  winAvgDisplay: string;
  lossAvgDisplay: string;
  metWinRate: number | null;
  missWinRate: number | null;
  metSample: string;
  missSample: string;
  recommendation: {
    timingTag: string;
    title: string;
    currentVsGoal: string;
    voiceScript: string;
    whyNow: string;
    actionSteps: string[];
  };
}

export function formatStatusLabel(status: GameFlowStatus): string {
  switch (status) {
    case 'good':
      return '잘함';
    case 'warn':
      return '보통';
    case 'weak':
      return '보완 필요';
    default: {
      const exhaustive: never = status;
      throw new Error(`Unhandled GameFlowStatus: ${String(exhaustive)}`);
    }
  }
}

export function formatSignedGold(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toLocaleString()}G`;
}

export function formatOptionalGold(value: number | null, fallback = '표본 없음'): string {
  return value !== null ? formatSignedGold(value) : fallback;
}

export function formatOptionalPct(value: number | null, fallback = '표본 없음'): string {
  return value !== null ? `${value}%` : fallback;
}

export function formatNumAdv(value: number | null): string {
  if (value === null) return '표본 없음';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}명`;
}

export function formatSplit(stage: GameFlowStageEvaluation) {
  return {
    metWinRate: stage.split.metWinRate,
    missWinRate: stage.split.missWinRate,
    metSample: `${stage.split.metWins}/${stage.split.metTotal}`,
    missSample: `${stage.split.missWins}/${stage.split.missTotal}`,
  };
}
