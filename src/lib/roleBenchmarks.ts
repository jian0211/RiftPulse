import {
  computeMemberRoleMastery as computeDomainRoleMastery,
  type RoleMasteryAppearanceInput,
} from '@riftpulse/domain';
import { getChampionArchetypeInfo } from '@riftpulse/web/entities/champion-archetype';
import { toRoleMasteryView } from '@riftpulse/web/entities/role-scorecard';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  MemberRoleMasterySummary,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  Role,
} from '../types/analytics.ts';
import {
  evaluateTwoLayerRoleScorecard,
  toScorecardEnemyInput,
  toScorecardPlayerInput,
} from './twoLayerBenchmarks.ts';

export function evaluatePlayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy?: EnemyPlayerSlot | null,
  gameDurationSec = 1800
): PlayerRoleScorecard {
  return evaluateTwoLayerRoleScorecard(player, enemy, gameDurationSec);
}

export function evaluateMatchRoleScorecards(match: AnalyzedMatch): PlayerRoleScorecard[] {
  const enemyByRole = new Map<Role, EnemyPlayerSlot>();
  for (const e of match.enemies || []) {
    enemyByRole.set(e.role, e);
  }
  return match.players.map((p) =>
    evaluatePlayerRoleScorecard(p, enemyByRole.get(p.role), match.gameDurationSec)
  );
}

export function computeMemberRoleMastery(
  matches: AnalyzedMatch[],
  memberKey: string,
  roleFilter?: Role
): MemberRoleMasterySummary | null {
  const appearances: RoleMasteryAppearanceInput[] = [];
  for (const m of matches) {
    const p = m.players.find((pl) => pl.memberKey === memberKey);
    if (!p) continue;
    const enemy = (m.enemies || []).find((e) => e.role === p.role) ?? null;
    appearances.push({
      gameDurationSec: m.gameDurationSec,
      player: toScorecardPlayerInput(p),
      enemy: toScorecardEnemyInput(enemy),
    });
  }
  const result = computeDomainRoleMastery(appearances, roleFilter);
  return result ? toRoleMasteryView(result, getChampionArchetypeInfo) : null;
}
