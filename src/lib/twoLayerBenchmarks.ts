import {
  evaluateRoleScorecard,
  type ScorecardEnemyInput,
  type ScorecardPlayerInput,
} from '@riftpulse/domain';
import { getChampionArchetypeInfo } from '@riftpulse/web/entities/champion-archetype';
import { toRoleScorecardView } from '@riftpulse/web/entities/role-scorecard';
import type {
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
} from '../types/analytics.ts';

export function toScorecardPlayerInput(player: PlayerMatchMetrics): ScorecardPlayerInput {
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

export function toScorecardEnemyInput(
  enemy?: EnemyPlayerSlot | null
): ScorecardEnemyInput | null {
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

export function evaluateTwoLayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy?: EnemyPlayerSlot | null,
  gameDurationSec = 1800
): PlayerRoleScorecard {
  const result = evaluateRoleScorecard(
    toScorecardPlayerInput(player),
    toScorecardEnemyInput(enemy),
    gameDurationSec
  );
  return toRoleScorecardView(result, getChampionArchetypeInfo);
}
