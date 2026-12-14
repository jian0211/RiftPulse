import { resolveChampionArchetypeId } from '../champion-archetype/index.ts';
import { clampNumber, DomainError } from '../shared/index.ts';
import { type PlayerEvalContext, scoreToGrade } from './dutyScoring.ts';
import { evaluateJungleAdcDuties } from './evaluateJungleAdcDuties.ts';
import { evaluateSoloLaneDuties } from './evaluateSoloLaneDuties.ts';
import { evaluateSupportDuties } from './evaluateSupportDuties.ts';
import { ROLE_SCORECARD_POLICY } from './policy.ts';
import {
  type DutyEvaluationResult,
  type ParsedScorecardEnemy,
  type ParsedScorecardPlayer,
  type RoleScorecardResult,
  type ScorecardEnemyInput,
  type ScorecardPlayerInput,
  scorecardEnemyInputSchema,
  scorecardPlayerInputSchema,
} from './schema.ts';

export function hasExtendedEnemyStats(enemy: ParsedScorecardEnemy | null): boolean {
  return Boolean(
    enemy &&
      (typeof enemy.cspm === 'number' ||
        typeof enemy.vspm === 'number' ||
        typeof enemy.dpm === 'number')
  );
}

function buildEvalContext(
  player: ParsedScorecardPlayer,
  enemy: ParsedScorecardEnemy | null,
  gameDurationSec: number
): PlayerEvalContext {
  const durationMin = Math.max(ROLE_SCORECARD_POLICY.minDurationMin, gameDurationSec / 60);
  return {
    player,
    enemy,
    durationMin,
    cspm: player.cspm ?? 0,
    dpm: Math.round(player.totalChampionDamage / durationMin),
    objDmg: player.damageDealtToObjectives ?? 0,
    turretDmg: player.damageDealtToTurrets ?? 0,
    ccSec: player.timeCCingOthers ?? 0,
    tankPct: player.damageTakenOnTeamPercentage ?? player.tankShare ?? 0,
    tfSurv: typeof player.teamfightSurvivalRate === 'number' ? player.teamfightSurvivalRate : null,
    effDmg: typeof player.effectiveDamageRatio === 'number' ? player.effectiveDamageRatio : null,
    costlyDeaths: player.costlyDeaths ?? Math.max(0, player.totalDeaths - 2),
    soloKills: player.soloKills ?? 0,
  };
}

export function evaluateRoleScorecard(
  playerInput: ScorecardPlayerInput,
  enemyInput?: ScorecardEnemyInput | null,
  gameDurationSec = 1800
): RoleScorecardResult {
  if (!Number.isFinite(gameDurationSec) || gameDurationSec < 0) {
    throw new DomainError(
      'INVALID_INPUT',
      `유효하지 않은 경기 시간(gameDurationSec)입니다: ${String(gameDurationSec)}`
    );
  }

  const parsedPlayer = scorecardPlayerInputSchema.safeParse(playerInput);
  if (!parsedPlayer.success) {
    throw new DomainError(
      'INVALID_INPUT',
      '플레이어 스코어카드 입력이 스키마와 일치하지 않습니다.',
      {
        details: { issues: parsedPlayer.error.issues },
      }
    );
  }

  let enemy: ParsedScorecardEnemy | null = null;
  if (enemyInput) {
    const parsedEnemy = scorecardEnemyInputSchema.safeParse(enemyInput);
    if (!parsedEnemy.success) {
      throw new DomainError('INVALID_INPUT', '상대 라이너 입력이 스키마와 일치하지 않습니다.', {
        details: { issues: parsedEnemy.error.issues },
      });
    }
    enemy = parsedEnemy.data;
  }

  const player = parsedPlayer.data;
  const archetypeId = resolveChampionArchetypeId(player.championName, player.role);
  const ctx = buildEvalContext(player, enemy, gameDurationSec);

  let evaluated: { coreDuties: DutyEvaluationResult[]; archetypeDuties: DutyEvaluationResult[] };
  switch (player.role) {
    case 'TOP':
    case 'MID':
      evaluated = evaluateSoloLaneDuties(ctx, archetypeId);
      break;
    case 'JUG':
    case 'ADC':
      evaluated = evaluateJungleAdcDuties(ctx, archetypeId);
      break;
    case 'SUP':
      evaluated = evaluateSupportDuties(ctx, archetypeId);
      break;
    default: {
      const exhaustive: never = player.role;
      throw new Error(`Unhandled RoleId: ${String(exhaustive)}`);
    }
  }

  const duties = [...evaluated.coreDuties, ...evaluated.archetypeDuties];
  const coreScore = evaluated.coreDuties.reduce((sum, d) => sum + d.score, 0);
  const archetypeScore = evaluated.archetypeDuties.reduce((sum, d) => sum + d.score, 0);
  const rawTotal = clampNumber(coreScore + archetypeScore, 0, 100);

  const coreFailCount = evaluated.coreDuties.filter((d) => d.status === 'fail').length;
  const gradeCapped = coreFailCount >= ROLE_SCORECARD_POLICY.guardrail.minCoreFails;
  const totalScore = gradeCapped
    ? Math.min(rawTotal, ROLE_SCORECARD_POLICY.guardrail.capScore)
    : rawTotal;

  const sortedByBest = [...duties].sort((a, b) => b.score - a.score);
  const sortedByWorst = [...duties].sort((a, b) => a.score - b.score);
  const topStrengthDuty = sortedByBest[0] ?? duties[0];
  const topWeaknessDuty = sortedByWorst[0] ?? duties[0];
  if (!topStrengthDuty || !topWeaknessDuty) {
    throw new DomainError('INVALID_INPUT', '역할 의무 목록이 비어 있습니다.');
  }

  return {
    role: player.role,
    archetypeId,
    memberKey: player.memberKey,
    displayName: player.displayName,
    championName: player.championName,
    enemyChampionName: enemy?.championName ? enemy.championName : null,
    hasEnemyComparison: hasExtendedEnemyStats(enemy),
    totalScore,
    coreScore,
    archetypeScore,
    grade: scoreToGrade(totalScore),
    coreFailCount,
    gradeCapped,
    passCount: duties.filter((d) => d.status === 'pass').length,
    warnCount: duties.filter((d) => d.status === 'warn').length,
    failCount: duties.filter((d) => d.status === 'fail').length,
    enemyWinCount: duties.filter((d) => d.vsEnemy === 'win').length,
    enemyLoseCount: duties.filter((d) => d.vsEnemy === 'lose').length,
    duties,
    topStrengthDuty,
    topWeaknessDuty,
  };
}
