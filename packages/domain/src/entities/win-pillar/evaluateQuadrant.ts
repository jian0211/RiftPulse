import { DomainError } from '../shared/index.ts';
import { WIN_PILLARS_POLICY } from './policy.ts';
import {
  DIAGNOSTIC_QUADRANT_IDS,
  type DiagnosticQuadrantId,
  type QuadrantDistributionResult,
  type QuadrantEvalInput,
  type QuadrantEvaluationResult,
  quadrantEvalInputSchema,
} from './schema.ts';

export function evaluateQuadrant(input: QuadrantEvalInput): QuadrantEvaluationResult {
  const parsed = quadrantEvalInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new DomainError('INVALID_INPUT', '4사분면 평가 입력값이 올바르지 않습니다.', {
      details: { issues: parsed.error.issues },
    });
  }

  const { teamPassCount, playerScore, playerGrade, gradeCapped } = parsed.data;
  const teamMet = teamPassCount >= WIN_PILLARS_POLICY.quadrant.teamMinPassCount;
  const individualMet =
    !gradeCapped && playerScore >= WIN_PILLARS_POLICY.quadrant.individualMinScore;

  let id: DiagnosticQuadrantId;
  if (teamMet && individualMet) {
    id = 'perfect';
  } else if (!teamMet && individualMet) {
    id = 'ace_loss';
  } else if (teamMet && !individualMet) {
    id = 'bus_ride';
  } else {
    id = 'collapse';
  }

  return {
    id,
    teamMet,
    individualMet,
    teamPassCount,
    playerScore,
    playerGrade,
    gradeCapped,
  };
}

export function aggregateQuadrantDistribution(
  entries: readonly QuadrantEvalInput[]
): QuadrantDistributionResult {
  const counts: Record<DiagnosticQuadrantId, number> = {
    perfect: 0,
    ace_loss: 0,
    bus_ride: 0,
    collapse: 0,
  };
  let guardrailCapCount = 0;

  for (const entry of entries) {
    const evalRes = evaluateQuadrant(entry);
    counts[evalRes.id] += 1;
    if (evalRes.gradeCapped) {
      guardrailCapCount += 1;
    }
  }

  const totalGames = entries.length;
  const rateOf = (id: DiagnosticQuadrantId) =>
    totalGames > 0 ? Math.round((counts[id] / totalGames) * 100) : 0;

  const rates: Record<DiagnosticQuadrantId, number> = {
    perfect: rateOf('perfect'),
    ace_loss: rateOf('ace_loss'),
    bus_ride: rateOf('bus_ride'),
    collapse: rateOf('collapse'),
  };

  let dominantQuadrantId: DiagnosticQuadrantId = 'perfect';
  let maxCount = -1;
  for (const id of DIAGNOSTIC_QUADRANT_IDS) {
    if (counts[id] > maxCount) {
      maxCount = counts[id];
      dominantQuadrantId = id;
    }
  }

  return {
    totalGames,
    guardrailCapCount,
    counts,
    rates,
    dominantQuadrantId,
  };
}
