import type { KpiStatus } from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  Role,
} from '../../../shared/model/index.ts';
import type { AppearanceSample } from './crossDiagnosisTypes.ts';

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function clampPct(n: number): number {
  return Math.max(0, Math.min(140, Math.round(n)));
}

export function alignPctWithStatus(rawPct: number, status: KpiStatus): number {
  const pct = clampPct(rawPct);
  if (status === 'pass') return Math.max(100, pct);
  if (status === 'warn') return Math.min(99, pct);
  if (status === 'fail') return Math.min(85, pct);
  return pct;
}

export function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((sum, n) => sum + n, 0) / nums.length;
}

export function round2(n: number): number {
  return Number(n.toFixed(2));
}

export function fmtK(v: number): string {
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

export function fmtSigned(n: number, suffix = '', decimals = 0): string {
  const fixed = decimals > 0 ? n.toFixed(decimals) : `${Math.round(n)}`;
  return `${n > 0 ? '+' : ''}${fixed}${suffix}`;
}

export function statusToLabel(status: KpiStatus): '충족' | '주의' | '미달' | '누락' {
  if (status === 'pass') return '충족';
  if (status === 'warn') return '주의';
  if (status === 'fail') return '미달';
  return '누락';
}

export function statusToPoints(status: KpiStatus): number | null {
  if (status === 'pass') return 100;
  if (status === 'warn') return 58;
  if (status === 'fail') return 15;
  return null;
}

export function getPrimaryRoleFromPlayers(players: PlayerMatchMetrics[]): Role | null {
  if (players.length === 0) return null;
  const counts: Record<Role, number> = { TOP: 0, JUG: 0, MID: 0, ADC: 0, SUP: 0 };
  for (const p of players) {
    counts[p.role] = (counts[p.role] || 0) + 1;
  }
  const sorted = (Object.keys(counts) as Role[]).sort((a, b) => counts[b] - counts[a]);
  const topRole = sorted[0];
  return topRole && counts[topRole] > 0 ? topRole : null;
}

export function resolveDominantRole(matches: AnalyzedMatch[], memberKey: string): Role | null {
  const counts = new Map<Role, number>();
  for (const m of matches) {
    const p = m.players.find((pl) => pl.memberKey === memberKey);
    if (p) {
      counts.set(p.role, (counts.get(p.role) ?? 0) + 1);
    }
  }
  let best: Role | null = null;
  let bestCount = 0;
  for (const [r, c] of counts.entries()) {
    if (c > bestCount) {
      best = r;
      bestCount = c;
    }
  }
  return best;
}

export function getMatchGoldDiff15(m: AnalyzedMatch): number {
  if (typeof m.goldDiff15 === 'number' && Number.isFinite(m.goldDiff15)) {
    return m.goldDiff15;
  }
  return m.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? 0;
}

export function getMatchConversionStats(m: AnalyzedMatch) {
  const objs = m.objectiveWindows || [];
  const missed = (m.missedOpportunities || []).filter(
    (ev) => ev.type === 'POST_FIGHT_OBJ_MISS' || ev.type === 'POST_KILL_TURRET_WASTE'
  );
  let converted = 0;
  for (const o of objs) {
    if (
      o.securedByUs ||
      (o.afterTurretsTaken && o.afterTurretsTaken > 0) ||
      o.aftermathRating === 'snowball'
    ) {
      converted += 1;
    }
  }
  const totalChances = converted + missed.length;
  return {
    converted,
    missedCount: missed.length,
    totalChances,
    ratePct: totalChances > 0 ? Math.round((converted / totalChances) * 100) : null,
  };
}

export function collectAppearances(
  scopedMatches: AnalyzedMatch[],
  targetScope: string
): AppearanceSample[] {
  const out: AppearanceSample[] = [];
  for (const m of scopedMatches) {
    const enemyMap = new Map<Role, EnemyPlayerSlot>();
    for (const e of m.enemies || []) {
      enemyMap.set(e.role, e);
    }
    const list =
      targetScope === 'TEAM' ? m.players : m.players.filter((p) => p.memberKey === targetScope);
    for (const p of list) {
      out.push({ match: m, player: p, enemy: enemyMap.get(p.role) });
    }
  }
  return out;
}
