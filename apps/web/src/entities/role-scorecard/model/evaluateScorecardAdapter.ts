import {
  computeMemberRoleMastery as computeDomainRoleMastery,
  evaluateRoleScorecard,
  type RoleMasteryAppearanceInput,
  type ScorecardEnemyInput,
  type ScorecardPlayerInput,
} from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  MemberRoleMasterySummary,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  Role,
} from '../../../shared/model/index.ts';
import { toRoleMasteryView } from './presentMastery.ts';
import { type ArchetypeInfoResolver, toRoleScorecardView } from './presentScorecard.ts';

function toScorecardPlayerInput(player: PlayerMatchMetrics): ScorecardPlayerInput {
  return {
    memberKey: player.memberKey,
    displayName: player.displayName,
    role: player.role,
    championName: player.championName,
    kills: player.kills,
    assists: player.assists,
    totalDeaths: player.totalDeaths,
    csDiff15: player.csDiff15,
    goldDiff15: player.goldDiff15,
    vspm: player.vspm,
    wardsKilled: player.wardsKilled,
    isolatedDeaths: player.isolatedDeaths,
    preObjectiveDeaths: player.preObjectiveDeaths,
    killParticipation: player.killParticipation,
    damageShare: player.damageShare,
    damagePerGoldRatio: player.damagePerGoldRatio,
    totalChampionDamage: player.totalChampionDamage,
    cspm: player.cspm,
    damageDealtToObjectives: player.damageDealtToObjectives,
    damageDealtToTurrets: player.damageDealtToTurrets,
    timeCCingOthers: player.timeCCingOthers,
    damageTakenOnTeamPercentage: player.damageTakenOnTeamPercentage,
    tankShare: player.tankShare,
    teamfightSurvivalRate: player.teamfightSurvivalRate,
    effectiveDamageRatio: player.effectiveDamageRatio,
    costlyDeaths: player.costlyDeaths,
    immobilizeAndKillWithAlly: player.immobilizeAndKillWithAlly,
    pickKillWithAlly: player.pickKillWithAlly,
    effectiveHealAndShielding: player.effectiveHealAndShielding,
    saveAllyFromDeath: player.saveAllyFromDeath,
    jungleCsBefore10Minutes: player.jungleCsBefore10Minutes,
    scuttleCrabKills: player.scuttleCrabKills,
    soloKills: player.soloKills,
  };
}

function toScorecardEnemyInput(enemy?: EnemyPlayerSlot | null): ScorecardEnemyInput | null {
  if (!enemy) return null;
  return {
    championName: enemy.championName,
    kills: enemy.kills,
    deaths: enemy.deaths,
    assists: enemy.assists,
    cspm: enemy.cspm,
    vspm: enemy.vspm,
    dpm: enemy.dpm,
    killParticipation: enemy.killParticipation,
    damageShare: enemy.damageShare,
    damagePerGoldRatio: enemy.damagePerGoldRatio,
    damageDealtToObjectives: enemy.damageDealtToObjectives,
    damageDealtToTurrets: enemy.damageDealtToTurrets,
    timeCCingOthers: enemy.timeCCingOthers,
  };
}

export function evaluatePlayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy: EnemyPlayerSlot | null | undefined,
  gameDurationSec: number,
  getArchetypeInfo: ArchetypeInfoResolver
): PlayerRoleScorecard {
  const result = evaluateRoleScorecard(
    toScorecardPlayerInput(player),
    toScorecardEnemyInput(enemy),
    gameDurationSec
  );
  return toRoleScorecardView(result, getArchetypeInfo);
}

export function evaluateMatchRoleScorecards(
  match: AnalyzedMatch,
  getArchetypeInfo: ArchetypeInfoResolver
): PlayerRoleScorecard[] {
  const enemyByRole = new Map<Role, EnemyPlayerSlot>();
  for (const e of match.enemies ?? []) {
    enemyByRole.set(e.role, e);
  }
  return match.players.map((p) =>
    evaluatePlayerRoleScorecard(p, enemyByRole.get(p.role), match.gameDurationSec, getArchetypeInfo)
  );
}

export function computeMemberRoleMastery(
  matches: AnalyzedMatch[],
  memberKey: string,
  getArchetypeInfo: ArchetypeInfoResolver,
  roleFilter?: Role
): MemberRoleMasterySummary | null {
  const appearances: RoleMasteryAppearanceInput[] = [];
  for (const m of matches) {
    const p = m.players.find((pl) => pl.memberKey === memberKey);
    if (!p) continue;
    const enemy = (m.enemies ?? []).find((e) => e.role === p.role) ?? null;
    appearances.push({
      gameDurationSec: m.gameDurationSec,
      player: toScorecardPlayerInput(p),
      enemy: toScorecardEnemyInput(enemy),
    });
  }
  const result = computeDomainRoleMastery(appearances, roleFilter);
  return result ? toRoleMasteryView(result, getArchetypeInfo) : null;
}
