import { type AnalyzedMatch, type EnemyPlayerSlot, ROLES } from '../../../shared/model/index.ts';

interface TeamMirrorRow {
  label: string;
  allyDisplay: string;
  enemyDisplay: string;
  allyNum: number | null;
  enemyNum: number | null;
}

interface TeamMirrorSummary {
  rows: TeamMirrorRow[];
  hasEnemyVision: boolean;
  allyVisionPct: number;
}

function sumNums(items: readonly number[]): number {
  return items.reduce((s, v) => s + v, 0);
}

function formatK(value: number): string {
  return `${(value / 1000).toFixed(1)}k`;
}

function formatTeamPair(value: number, hasData: boolean, formatter: (v: number) => string): string {
  return hasData ? formatter(value) : '-';
}

function summarizeVision(match: AnalyzedMatch, enemies: EnemyPlayerSlot[]) {
  const allyScore = sumNums(match.players.map((p) => p.visionScore ?? 0));
  const allyWardsPlaced = sumNums(match.players.map((p) => p.wardsPlaced ?? 0));
  const allyWardsKilled = sumNums(match.players.map((p) => p.wardsKilled ?? 0));
  const allyControlWards = sumNums(match.players.map((p) => p.controlWardsBought ?? 0));

  const hasEnemyData = enemies.some((e) => typeof e.visionScore === 'number');
  const enemyScore = sumNums(enemies.map((e) => e.visionScore ?? 0));
  const enemyWardsPlaced = sumNums(enemies.map((e) => e.wardsPlaced ?? 0));
  const enemyWardsKilled = sumNums(enemies.map((e) => e.wardsKilled ?? 0));
  const enemyControlWards = sumNums(enemies.map((e) => e.controlWardsBought ?? 0));

  return {
    allyScore,
    enemyScore,
    allyWardsPlaced,
    enemyWardsPlaced,
    allyWardsKilled,
    enemyWardsKilled,
    allyControlWards,
    enemyControlWards,
    hasEnemyData,
  };
}

export function buildTeamTotals(match: AnalyzedMatch): TeamMirrorSummary {
  const durMin = Math.max(1, match.gameDurationSec / 60);
  const enemies = match.enemies || [];
  const enemyByRole = new Map<string, EnemyPlayerSlot>(enemies.map((e) => [e.role, e]));
  const orderedEnemies = ROLES.flatMap((r) => {
    const e = enemyByRole.get(r);
    return e ? [e] : [];
  });
  const vision = summarizeVision(match, orderedEnemies);

  const allyKills = sumNums(match.players.map((p) => p.kills));
  const allyDeaths = sumNums(match.players.map((p) => p.deaths));
  const allyAssists = sumNums(match.players.map((p) => p.assists));
  const hasEnemies = enemies.length > 0;
  const enemyKills = sumNums(enemies.map((e) => e.kills));
  const enemyDeaths = sumNums(enemies.map((e) => e.deaths));
  const enemyAssists = sumNums(enemies.map((e) => e.assists));

  const hasGold = enemies.some((e) => typeof e.goldEarned === 'number');
  const enemyGold = sumNums(enemies.map((e) => e.goldEarned ?? 0));
  const allyGold = sumNums(match.players.map((p) => Math.round((p.gpm ?? 0) * durMin)));

  const allyTurret = sumNums(match.players.map((p) => p.damageDealtToTurrets ?? 0));
  const enemyTurret = sumNums(enemies.map((e) => e.damageDealtToTurrets ?? 0));
  const hasTurret = enemies.some((e) => typeof e.damageDealtToTurrets === 'number');

  const allyObj = sumNums(match.players.map((p) => p.damageDealtToObjectives ?? 0));
  const enemyObj = sumNums(enemies.map((e) => e.damageDealtToObjectives ?? 0));
  const hasObj = enemies.some((e) => typeof e.damageDealtToObjectives === 'number');

  const rows: TeamMirrorRow[] = [
    {
      label: 'K / D / A',
      allyDisplay: `${allyKills} / ${allyDeaths} / ${allyAssists}`,
      enemyDisplay: hasEnemies ? `${enemyKills} / ${enemyDeaths} / ${enemyAssists}` : '-',
      allyNum: allyKills,
      enemyNum: hasEnemies ? enemyKills : null,
    },
    {
      label: '총 골드',
      allyDisplay: formatTeamPair(allyGold, allyGold > 0, (v) => `${v.toLocaleString()}G`),
      enemyDisplay: formatTeamPair(enemyGold, hasGold, (v) => `${v.toLocaleString()}G`),
      allyNum: allyGold > 0 ? allyGold : null,
      enemyNum: hasGold ? enemyGold : null,
    },
    {
      label: '포탑 피해',
      allyDisplay: formatK(allyTurret),
      enemyDisplay: formatTeamPair(enemyTurret, hasTurret, formatK),
      allyNum: allyTurret,
      enemyNum: hasTurret ? enemyTurret : null,
    },
    {
      label: '오브젝트 딜',
      allyDisplay: formatK(allyObj),
      enemyDisplay: formatTeamPair(enemyObj, hasObj, formatK),
      allyNum: allyObj,
      enemyNum: hasObj ? enemyObj : null,
    },
    {
      label: '시야 점수',
      allyDisplay: `${vision.allyScore}`,
      enemyDisplay: formatTeamPair(vision.enemyScore, vision.hasEnemyData, String),
      allyNum: vision.allyScore,
      enemyNum: vision.hasEnemyData ? vision.enemyScore : null,
    },
    {
      label: '와드 설치 / 제거 / 제어',
      allyDisplay: `${vision.allyWardsPlaced} / ${vision.allyWardsKilled} / ${vision.allyControlWards}`,
      enemyDisplay: vision.hasEnemyData
        ? `${vision.enemyWardsPlaced} / ${vision.enemyWardsKilled} / ${vision.enemyControlWards}`
        : '-',
      allyNum: vision.allyWardsPlaced + vision.allyWardsKilled,
      enemyNum: vision.hasEnemyData ? vision.enemyWardsPlaced + vision.enemyWardsKilled : null,
    },
  ];

  const totalVision = Math.max(1, vision.allyScore + vision.enemyScore);
  const allyVisionPct = vision.hasEnemyData
    ? Math.round((vision.allyScore / totalVision) * 100)
    : 100;

  return { rows, hasEnemyVision: vision.hasEnemyData, allyVisionPct };
}
