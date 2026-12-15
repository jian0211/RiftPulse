import { formatSigned } from '../../../shared/lib/index.ts';
import type { EnemyPlayerSlot, PlayerMatchMetrics } from '../../../shared/model/index.ts';

export interface MirrorMetricRow {
  key: string;
  label: string;
  myValue: number;
  enemyValue: number;
  myDisplay: string;
  enemyDisplay: string;
  diffDisplay: string;
  myWins: boolean;
  isTie: boolean;
  lowerIsBetter?: boolean;
}

interface ExtractedMirrorStats {
  myDpm: number | null;
  enDpm: number | null;
  myCspm: number | null;
  enCspm: number | null;
  myGpm: number | null;
  enGpm: number | null;
  myKp: number;
  enKp: number | null;
  myVspm: number;
  enVspm: number | null;
  myWardsKilled: number;
  enWardsKilled: number | null;
  myObjDmg: number;
  enObjDmg: number | null;
  myTurretDmg: number;
  enTurretDmg: number | null;
  myMitigated: number;
  enMitigated: number | null;
  myCc: number;
  enCc: number | null;
  myDmgPerGold: number;
  enDmgPerGold: number | null;
}

function fmtK(val: number): string {
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return `${Math.round(val)}`;
}

function fmtSignedK(val: number): string {
  if (Math.abs(val) >= 1000) {
    return `${val > 0 ? '+' : ''}${(val / 1000).toFixed(1)}k`;
  }
  return `${val > 0 ? '+' : ''}${Math.round(val)}`;
}

function makeMirrorRow(
  key: string,
  label: string,
  myV: number | null,
  enV: number | null,
  fmt: (v: number) => string,
  fmtDiff: (d: number) => string,
  lowerIsBetter = false
): MirrorMetricRow | null {
  if (myV === null || enV === null) return null;
  const diff = myV - enV;
  const isTie = Math.abs(diff) < 0.005;
  const myWins = lowerIsBetter ? diff < 0 : diff > 0;
  return {
    key,
    label,
    myValue: myV,
    enemyValue: enV,
    myDisplay: fmt(myV),
    enemyDisplay: fmt(enV),
    diffDisplay: isTie ? '동률' : fmtDiff(diff),
    myWins,
    isTie,
    lowerIsBetter,
  };
}

function resolveEnemyPerMin(
  direct: number | undefined,
  total: number | undefined,
  durMin: number
): number | null {
  if (typeof direct === 'number') return Math.round(direct);
  if (typeof total === 'number') return Math.round(total / durMin);
  return null;
}

function resolveEnemyDmgPerGold(enemy: EnemyPlayerSlot): number | null {
  if (typeof enemy.damagePerGoldRatio === 'number') {
    return Number(enemy.damagePerGoldRatio.toFixed(2));
  }
  if (enemy.goldEarned && enemy.goldEarned > 0 && typeof enemy.damageToChampions === 'number') {
    return Number((enemy.damageToChampions / enemy.goldEarned).toFixed(2));
  }
  return null;
}

function numOrNull(v: number | undefined): number | null {
  return typeof v === 'number' ? v : null;
}

function roundOrNull(v: number | undefined): number | null {
  return typeof v === 'number' ? Math.round(v) : null;
}

function fixedOrNull(v: number | undefined, digits: number): number | null {
  return typeof v === 'number' ? Number(v.toFixed(digits)) : null;
}

function extractMirrorStats(
  player: PlayerMatchMetrics,
  enemy: EnemyPlayerSlot,
  durMin: number
): ExtractedMirrorStats {
  const myTotalDmg = player.totalChampionDamage ?? 0;
  return {
    myDpm: myTotalDmg > 0 ? Math.round(myTotalDmg / durMin) : null,
    enDpm: resolveEnemyPerMin(enemy.dpm, enemy.damageToChampions, durMin),
    myCspm: fixedOrNull(player.cspm, 1),
    enCspm: fixedOrNull(enemy.cspm, 1),
    myGpm: roundOrNull(player.gpm),
    enGpm: resolveEnemyPerMin(enemy.gpm, enemy.goldEarned, durMin),
    myKp: Math.round(player.killParticipation || 0),
    enKp: roundOrNull(enemy.killParticipation),
    myVspm: Number((player.vspm || 0).toFixed(2)),
    enVspm: fixedOrNull(enemy.vspm, 2),
    myWardsKilled: player.wardsKilled ?? 0,
    enWardsKilled: numOrNull(enemy.wardsKilled),
    myObjDmg: player.damageDealtToObjectives ?? 0,
    enObjDmg: numOrNull(enemy.damageDealtToObjectives),
    myTurretDmg: player.damageDealtToTurrets ?? 0,
    enTurretDmg: numOrNull(enemy.damageDealtToTurrets),
    myMitigated: player.damageSelfMitigated ?? 0,
    enMitigated: numOrNull(enemy.damageSelfMitigated),
    myCc: Math.round(player.timeCCingOthers ?? 0),
    enCc: roundOrNull(enemy.timeCCingOthers),
    myDmgPerGold: Number((player.damagePerGoldRatio ?? 0).toFixed(2)),
    enDmgPerGold: resolveEnemyDmgPerGold(enemy),
  };
}

export function buildMirrorMetrics(
  player: PlayerMatchMetrics,
  enemy: EnemyPlayerSlot | null,
  gameDurationSec: number
): MirrorMetricRow[] {
  if (!enemy) return [];
  const durMin = Math.max(1, gameDurationSec / 60);
  const s = extractMirrorStats(player, enemy, durMin);

  const dpmRow = makeMirrorRow(
    'dpm',
    '분당 딜 (DPM)',
    s.myDpm,
    s.enDpm,
    (v) => `${v}`,
    (d) => `${formatSigned(d)}`
  );
  const cspmRow = makeMirrorRow(
    'cspm',
    '분당 CS',
    s.myCspm,
    s.enCspm,
    (v) => v.toFixed(1),
    (d) => formatSigned(d, 1)
  );
  const gpmRow = makeMirrorRow(
    'gpm',
    '분당 골드 (GPM)',
    s.myGpm,
    s.enGpm,
    (v) => `${v}G`,
    (d) => `${formatSigned(d)}G`
  );
  const kpRow = makeMirrorRow(
    'kp',
    '킬 관여율 (KP)',
    s.myKp,
    s.enKp,
    (v) => `${v}%`,
    (d) => `${formatSigned(d)}%p`
  );
  const vspmRow = makeMirrorRow(
    'vspm',
    '분당 시야 (VSPM)',
    s.myVspm,
    s.enVspm,
    (v) => v.toFixed(2),
    (d) => formatSigned(d, 2)
  );
  const deathsRow = makeMirrorRow(
    'deaths',
    '총 데스 (적을수록 우세)',
    player.deaths,
    enemy.deaths,
    (v) => `${v}회`,
    (d) => `${formatSigned(d)}회`,
    true
  );

  let rows: Array<MirrorMetricRow | null>;
  if (player.role === 'TOP') {
    rows = [
      dpmRow,
      cspmRow,
      gpmRow,
      makeMirrorRow('turret', '포탑 피해량', s.myTurretDmg, s.enTurretDmg, fmtK, fmtSignedK),
      makeMirrorRow(
        'mitigated',
        '탱킹 (감소 피해)',
        s.myMitigated,
        s.enMitigated,
        fmtK,
        fmtSignedK
      ),
      kpRow,
    ];
  } else if (player.role === 'JUG') {
    rows = [
      makeMirrorRow('obj', '오브젝트 피해량', s.myObjDmg, s.enObjDmg, fmtK, fmtSignedK),
      kpRow,
      dpmRow,
      gpmRow,
      vspmRow,
      deathsRow,
    ];
  } else if (player.role === 'MID') {
    rows = [dpmRow, cspmRow, gpmRow, kpRow, vspmRow, deathsRow];
  } else if (player.role === 'ADC') {
    rows = [
      dpmRow,
      makeMirrorRow(
        'dpg',
        '골드당 딜 효율',
        s.myDmgPerGold,
        s.enDmgPerGold,
        (v) => v.toFixed(2),
        (d) => formatSigned(d, 2)
      ),
      cspmRow,
      gpmRow,
      kpRow,
      deathsRow,
    ];
  } else {
    rows = [
      vspmRow,
      makeMirrorRow(
        'wards',
        '와드 제거',
        s.myWardsKilled,
        s.enWardsKilled,
        (v) => `${v}개`,
        (d) => `${formatSigned(d)}개`
      ),
      kpRow,
      makeMirrorRow(
        'cc',
        'CC 제어 시간',
        s.myCc,
        s.enCc,
        (v) => `${v}초`,
        (d) => `${formatSigned(d)}초`
      ),
      dpmRow,
      deathsRow,
    ];
  }

  return rows.filter((r): r is MirrorMetricRow => r !== null);
}
