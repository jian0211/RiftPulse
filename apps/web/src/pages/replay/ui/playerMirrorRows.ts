import { formatSigned } from '../../../shared/lib/index.ts';
import type { EnemyPlayerSlot, PlayerMatchMetrics } from '../../../shared/model/index.ts';

export interface PlayerMirrorRow {
  label: string;
  allyDisplay: string;
  enemyDisplay: string;
  allyVal: number | null;
  enemyVal: number | null;
  sectionBreak?: string;
}

function formatK(value: number): string {
  return `${(value / 1000).toFixed(1)}k`;
}

function fmtOrDash(value: number | null, suffix = ''): string {
  return value !== null ? `${value}${suffix}` : '-';
}

function numOrNull(value: number | undefined): number | null {
  return typeof value === 'number' ? value : null;
}

function resolveEnemyDpm(enemy: EnemyPlayerSlot | null, durMin: number): number | null {
  if (typeof enemy?.dpm === 'number') return Math.round(enemy.dpm);
  if (typeof enemy?.damageToChampions === 'number') {
    return Math.round(enemy.damageToChampions / durMin);
  }
  return null;
}

function buildCombatRows(
  p: PlayerMatchMetrics,
  e: EnemyPlayerSlot | null,
  durMin: number
): PlayerMirrorRow[] {
  const myDpm =
    typeof p.totalChampionDamage === 'number' ? Math.round(p.totalChampionDamage / durMin) : null;
  const enDpm = resolveEnemyDpm(e, durMin);
  const myCspm = numOrNull(p.cspm);
  const enCspm = numOrNull(e?.cspm);
  const myTurret = p.damageDealtToTurrets ?? 0;
  const enTurret = numOrNull(e?.damageDealtToTurrets);
  const myObj = p.damageDealtToObjectives ?? 0;
  const enObj = numOrNull(e?.damageDealtToObjectives);
  const enKp = numOrNull(e?.killParticipation);

  return [
    {
      label: 'K / D / A',
      allyDisplay: `${p.kills} / ${p.deaths} / ${p.assists}`,
      enemyDisplay: e ? `${e.kills} / ${e.deaths} / ${e.assists}` : '-',
      allyVal: p.kills + p.assists,
      enemyVal: e ? e.kills + e.assists : null,
    },
    {
      label: '15분 골드차',
      allyDisplay: `${formatSigned(p.goldDiff15)}G`,
      enemyDisplay: `${formatSigned(-p.goldDiff15)}G`,
      allyVal: p.goldDiff15,
      enemyVal: -p.goldDiff15,
    },
    {
      label: '분당 딜 (DPM)',
      allyDisplay: fmtOrDash(myDpm),
      enemyDisplay: fmtOrDash(enDpm),
      allyVal: myDpm,
      enemyVal: enDpm,
    },
    {
      label: '분당 CS (CSPM)',
      allyDisplay: myCspm !== null ? myCspm.toFixed(1) : '-',
      enemyDisplay: enCspm !== null ? enCspm.toFixed(1) : '-',
      allyVal: myCspm,
      enemyVal: enCspm,
    },
    {
      label: '킬 관여율',
      allyDisplay: `${p.killParticipation}%`,
      enemyDisplay: fmtOrDash(enKp, '%'),
      allyVal: p.killParticipation,
      enemyVal: enKp,
    },
    {
      label: '포탑 피해',
      allyDisplay: formatK(myTurret),
      enemyDisplay: enTurret !== null ? formatK(enTurret) : '-',
      allyVal: myTurret,
      enemyVal: enTurret,
    },
    {
      label: '오브젝트 딜',
      allyDisplay: formatK(myObj),
      enemyDisplay: enObj !== null ? formatK(enObj) : '-',
      allyVal: myObj,
      enemyVal: enObj,
    },
  ];
}

function formatVisionCell(score: number | null, vspm: number | null): string {
  if (score === null || vspm === null) return '-';
  return `${score} (${vspm.toFixed(2)})`;
}

function buildVisionRows(
  p: PlayerMatchMetrics,
  e: EnemyPlayerSlot | null,
  durMin: number
): PlayerMirrorRow[] {
  const myVision = p.visionScore ?? 0;
  const enVision = numOrNull(e?.visionScore);
  const myVspm = numOrNull(p.vspm) ?? myVision / durMin;
  const enVspm = enVision !== null ? (numOrNull(e?.vspm) ?? enVision / durMin) : null;
  const enPlaced = numOrNull(e?.wardsPlaced);
  const enKilled = e?.wardsKilled ?? 0;
  const enCtrl = e?.controlWardsBought ?? 0;

  return [
    {
      label: '시야 점수 (VSPM)',
      allyDisplay: formatVisionCell(myVision, myVspm),
      enemyDisplay: formatVisionCell(enVision, enVspm),
      allyVal: myVision,
      enemyVal: enVision,
      sectionBreak: '시야',
    },
    {
      label: '와드 설치 / 제거 / 제어',
      allyDisplay: `${p.wardsPlaced ?? 0} / ${p.wardsKilled ?? 0} / ${p.controlWardsBought ?? 0}`,
      enemyDisplay: enPlaced !== null ? `${enPlaced} / ${enKilled} / ${enCtrl}` : '-',
      allyVal: (p.wardsPlaced ?? 0) + (p.wardsKilled ?? 0),
      enemyVal: enPlaced !== null ? enPlaced + enKilled : null,
    },
  ];
}

export function buildPlayerMirrorRows(
  p: PlayerMatchMetrics,
  e: EnemyPlayerSlot | null,
  durMin: number
): PlayerMirrorRow[] {
  return [...buildCombatRows(p, e, durMin), ...buildVisionRows(p, e, durMin)];
}
