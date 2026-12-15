import {
  type ArchetypeDutyKey,
  type DutyEvaluationResult,
  evaluateRoleScorecard,
  type KpiStatus,
  type ScorecardEnemyInput,
  type ScorecardPlayerInput,
} from '@riftpulse/domain';
import {
  type EnemyPlayerSlot,
  type PlayerMatchMetrics,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import {
  ARCHETYPE_DUTY_COPY,
  ARCHETYPE_LABELS,
  STANDARD_DISPLAY_BUILDERS,
} from './archetypeDutyMeta.ts';
import type { AppearanceSample, IndividualLayerMetricRow } from './crossDiagnosisTypes.ts';
import { avg, clamp, statusToLabel } from './kpiMathHelpers.ts';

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

interface DutyAgg {
  label: string;
  standardDisplay: string;
  scores: number[];
  winScores: number[];
  lossScores: number[];
  notes: string[];
}

function recordArchetypeDuty(
  duty: DutyEvaluationResult,
  isWin: boolean,
  dutyAggMap: Map<string, DutyAgg>
): void {
  const key = duty.key as ArchetypeDutyKey;
  const copy = ARCHETYPE_DUTY_COPY[key];
  const label = duty.metrics.useAltMode && copy.altLabel ? copy.altLabel : copy.label;
  const shortDesc =
    duty.metrics.useAltMode && copy.altShortDesc ? copy.altShortDesc : copy.shortDesc;
  const standardDisplay = STANDARD_DISPLAY_BUILDERS[key](duty.metrics);

  const entry = dutyAggMap.get(label) ?? {
    label,
    standardDisplay,
    scores: [],
    winScores: [],
    lossScores: [],
    notes: [],
  };
  entry.scores.push(duty.score);
  if (isWin) entry.winScores.push(duty.score);
  else entry.lossScores.push(duty.score);
  entry.notes.push(shortDesc);
  dutyAggMap.set(label, entry);
}

export function evaluateArchetypeLayer3(apps: AppearanceSample[]): {
  archetypeScore: number;
  primaryArchetypes: Array<{
    archetypeId: string;
    label: string;
    games: number;
    avgScorePct: number;
  }>;
  archetypeMetrics: IndividualLayerMetricRow[];
} {
  const archGroupMap = new Map<string, { label: string; games: number; scorePcts: number[] }>();
  const dutyAggMap = new Map<string, DutyAgg>();

  for (const app of apps) {
    const sc = evaluateRoleScorecard(
      toScorecardPlayerInput(app.player),
      toScorecardEnemyInput(app.enemy),
      app.match.gameDurationSec
    );
    const archId = sc.archetypeId || `${app.player.role.toLowerCase()}_default`;
    const archLabel =
      ARCHETYPE_LABELS[sc.archetypeId] || `${ROLE_LABELS[app.player.role]} 표준 성향`;
    const archPct = Math.round(((sc.archetypeScore ?? 0) / 40) * 100);
    const existing = archGroupMap.get(archId) ?? { label: archLabel, games: 0, scorePcts: [] };
    existing.games += 1;
    existing.scorePcts.push(archPct);
    archGroupMap.set(archId, existing);

    for (const duty of sc.duties) {
      if (duty.tier === 'archetype') {
        recordArchetypeDuty(duty, app.match.win, dutyAggMap);
      }
    }
  }

  const primaryArchetypes = Array.from(archGroupMap.entries())
    .map(([archetypeId, info]) => ({
      archetypeId,
      label: info.label,
      games: info.games,
      avgScorePct: Math.round(avg(info.scorePcts)),
    }))
    .sort((a, b) => b.games - a.games)
    .slice(0, 3);

  const avgArchPctAll = avg(Array.from(archGroupMap.values()).flatMap((g) => g.scorePcts));
  const archetypeScore = clamp(Math.round((avgArchPctAll / 100) * 30), 0, 30);

  const topDuties = Array.from(dutyAggMap.values())
    .sort((a, b) => b.scores.length - a.scores.length)
    .slice(0, 2);

  const perDutyMax = topDuties.length > 0 ? Math.round((30 / topDuties.length) * 10) / 10 : 15;
  const rawDutyPts = topDuties.map((d) => clamp((avg(d.scores) / 20) * perDutyMax, 0, perDutyMax));
  const rawDutySum = rawDutyPts.reduce((s, v) => s + v, 0);
  const scaleFactor = rawDutySum > 0 ? archetypeScore / rawDutySum : 1;

  const archetypeMetrics: IndividualLayerMetricRow[] = topDuties.map((d, idx) => {
    const avgScore20 = avg(d.scores);
    const pct = clamp(Math.round((avgScore20 / 15) * 100), 0, 140);
    const rawPt = rawDutyPts[idx] ?? 0;
    const pts = Math.round(clamp(rawPt * scaleFactor, 0, perDutyMax) * 10) / 10;
    const status: KpiStatus = avgScore20 >= 15 ? 'pass' : avgScore20 >= 11 ? 'warn' : 'fail';
    return {
      id: `arch_duty_${idx}`,
      layer: 'archetype',
      label: d.label,
      shortLabel: d.label,
      actualDisplay: `평균 ${Math.round((avgScore20 / 20) * 100)}% (${d.scores.length}판)`,
      baselineDisplay: d.standardDisplay,
      points: pts,
      maxPoints: perDutyMax,
      baselinePct: pct,
      status,
      statusLabel: statusToLabel(status),
      winAvgDisplay:
        d.winScores.length > 0 ? `${Math.round((avg(d.winScores) / 20) * 100)}%` : null,
      lossAvgDisplay:
        d.lossScores.length > 0 ? `${Math.round((avg(d.lossScores) / 20) * 100)}%` : null,
      note: d.notes[0] || '챔피언 아키타입 특화 핵심 수행 지표',
    };
  });

  return { archetypeScore, primaryArchetypes, archetypeMetrics };
}
