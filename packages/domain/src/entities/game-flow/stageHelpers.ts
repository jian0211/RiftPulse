import { clampNumber } from '../shared/index.ts';
import { GAME_FLOW_POLICY } from './policy.ts';
import type { GameFlowStatus } from './schema.ts';

export const STATUS_WEIGHT: Readonly<Record<GameFlowStatus, number>> = {
  weak: 0,
  warn: 1,
  good: 2,
};

function statusFromScore(score: number): GameFlowStatus {
  if (score >= GAME_FLOW_POLICY.scoreBands.goodMin) return 'good';
  if (score >= GAME_FLOW_POLICY.scoreBands.warnMin) return 'warn';
  return 'weak';
}

export function finalizeStageScore(
  rawScore: number,
  cap: number
): { score: number; status: GameFlowStatus } {
  const score = clampNumber(Math.round(rawScore), 0, Math.min(100, cap));
  return { score, status: statusFromScore(score) };
}
