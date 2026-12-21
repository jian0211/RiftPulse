import type { EnemyPlayerSlot, PlayerMatchMetrics } from '../../../shared/model/index.ts';

export interface VisionScoreRow {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
}

export interface TeamVisionTotals {
  allyScore: number;
  enemyScore: number;
  allyVspmAvg: number;
  enemyVspmAvg: number;
  allyWardsPlaced: number;
  enemyWardsPlaced: number;
  allyWardsKilled: number;
  enemyWardsKilled: number;
  allyControlWards: number;
  enemyControlWards: number;
  hasEnemyData: boolean;
  maxAllyScore: number;
}

export interface ComputedVisionRow {
  myScore: number;
  enScore: number | null;
  scoreDiff: number | null;
  myVspm: number;
  enVspm: number | null;
  adv: number | undefined;
  enemySuffix: string;
}

export function summarizeTeamVision(rows: VisionScoreRow[], durMin: number): TeamVisionTotals {
  const allyScore = rows.reduce((sum, r) => sum + (r.player.visionScore ?? 0), 0);
  const allyWardsPlaced = rows.reduce((sum, r) => sum + (r.player.wardsPlaced ?? 0), 0);
  const allyWardsKilled = rows.reduce((sum, r) => sum + (r.player.wardsKilled ?? 0), 0);
  const allyControlWards = rows.reduce((sum, r) => sum + (r.player.controlWardsBought ?? 0), 0);
  const maxAllyScore = rows.reduce((max, r) => Math.max(max, r.player.visionScore ?? 0), 0);

  const enemies = rows.map((r) => r.enemy).filter((e): e is EnemyPlayerSlot => e !== null);
  const hasEnemyData = enemies.some((e) => typeof e.visionScore === 'number');
  const enemyScore = enemies.reduce((sum, e) => sum + (e.visionScore ?? 0), 0);
  const enemyWardsPlaced = enemies.reduce((sum, e) => sum + (e.wardsPlaced ?? 0), 0);
  const enemyWardsKilled = enemies.reduce((sum, e) => sum + (e.wardsKilled ?? 0), 0);
  const enemyControlWards = enemies.reduce((sum, e) => sum + (e.controlWardsBought ?? 0), 0);

  const allyCount = Math.max(1, rows.length);
  const enemyCount = Math.max(1, enemies.length);

  return {
    allyScore,
    enemyScore,
    allyVspmAvg: Number((allyScore / durMin / allyCount).toFixed(2)),
    enemyVspmAvg: Number((enemyScore / durMin / enemyCount).toFixed(2)),
    allyWardsPlaced,
    enemyWardsPlaced,
    allyWardsKilled,
    enemyWardsKilled,
    allyControlWards,
    enemyControlWards,
    hasEnemyData,
    maxAllyScore,
  };
}

export function computeVisionRowMetrics(
  p: PlayerMatchMetrics,
  enemy: EnemyPlayerSlot | null,
  durMin: number
): ComputedVisionRow {
  const myScore = p.visionScore ?? 0;
  const enScore = typeof enemy?.visionScore === 'number' ? enemy.visionScore : null;
  const scoreDiff = enScore !== null ? myScore - enScore : null;
  const myVspm = typeof p.vspm === 'number' ? p.vspm : myScore / durMin;
  const enVspm =
    typeof enemy?.vspm === 'number' ? enemy.vspm : enScore !== null ? enScore / durMin : null;
  return {
    myScore,
    enScore,
    scoreDiff,
    myVspm,
    enVspm,
    adv: p.visionScoreAdvantageLaneOpponent,
    enemySuffix: enemy ? ` vs ${enemy.championName}` : '',
  };
}

export function getDiffTextClass(diff: number): string {
  if (diff > 0) return 'text-[#3F6212]';
  if (diff < 0) return 'text-[#BE123C]';
  return 'text-[#5A665C]';
}

export function getAdvantageBadge(diff: number): { label: string; cls: string } {
  if (diff > 0) {
    return {
      label: `아군 +${diff} 우위`,
      cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    };
  }
  if (diff < 0) {
    return {
      label: `아군 ${diff} 열세`,
      cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    };
  }
  return {
    label: '시야 점수 동률',
    cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
  };
}
