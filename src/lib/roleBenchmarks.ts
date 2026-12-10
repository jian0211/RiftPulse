import { ROLE_LABELS } from '../types/analytics.ts';
import type {
  AnalyzedMatch,
  ChampionArchetypeId,
  CumulativeRoleDutyStat,
  EnemyPlayerSlot,
  MemberRoleArchetypeMastery,
  MemberRoleMasterySummary,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  Role,
  RoleDutyCheck,
  RoleDutyStatus,
} from '../types/analytics.ts';
import { evaluateTwoLayerRoleScorecard } from './twoLayerBenchmarks.ts';

export const ROLE_TITLES: Record<Role, string> = {
  TOP: '사이드 주도권 · 고립 억제',
  JUG: '초반 템포 · 오브젝트 설계',
  MID: '라인 선푸시 · 합류 · 화력',
  ADC: '안전 성장 · 최대 화력 · 생존',
  SUP: '시야 경제 · 선세팅 · 교전 제어',
};

export function scoreToGrade(score: number): string {
  if (score >= 90) return 'S';
  if (score >= 82) return 'A+';
  if (score >= 74) return 'A';
  if (score >= 66) return 'B+';
  if (score >= 58) return 'B';
  if (score >= 50) return 'C+';
  if (score >= 42) return 'C';
  return 'D';
}

function fmtK(val: number): string {
  if (Math.abs(val) >= 1000) {
    return `${(val / 1000).toFixed(1)}k`;
  }
  return `${Math.round(val)}`;
}

function fmtSignedNum(val: number, suffix = '', decimals = 0): string {
  const fixed = decimals > 0 ? val.toFixed(decimals) : `${Math.round(val)}`;
  return `${val > 0 ? '+' : ''}${fixed}${suffix}`;
}

function fmtSignedK(val: number): string {
  if (Math.abs(val) >= 1000) {
    const k = val / 1000;
    return `${k > 0 ? '+' : ''}${k.toFixed(1)}k`;
  }
  return `${val > 0 ? '+' : ''}${Math.round(val)}`;
}

function avg(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

export function hasExtendedEnemyStats(enemy?: EnemyPlayerSlot | null): boolean {
  return Boolean(
    enemy &&
      (typeof enemy.vspm === 'number' ||
        typeof enemy.cspm === 'number' ||
        typeof enemy.dpm === 'number')
  );
}

export function evaluatePlayerRoleScorecard(
  player: PlayerMatchMetrics,
  enemy?: EnemyPlayerSlot | null,
  gameDurationSec = 1800
): PlayerRoleScorecard {
  return evaluateTwoLayerRoleScorecard(player, enemy, gameDurationSec);
}

export function evaluateMatchRoleScorecards(
  match: AnalyzedMatch
): PlayerRoleScorecard[] {
  const enemyByRole = new Map<Role, EnemyPlayerSlot>();
  (match.enemies || []).forEach((e) => enemyByRole.set(e.role, e));
  return match.players.map((p) =>
    evaluatePlayerRoleScorecard(p, enemyByRole.get(p.role), match.gameDurationSec)
  );
}

interface RoleAppearance {
  match: AnalyzedMatch;
  player: PlayerMatchMetrics;
  enemy?: EnemyPlayerSlot;
  scorecard: PlayerRoleScorecard;
}

function computeCumulativeDutyDisplay(
  key: string,
  apps: RoleAppearance[],
  fallbackDisplay: string
): {
  avgMyDisplay: string;
  avgEnemyDisplay: string | null;
  avgDiffDisplay: string | null;
} {
  const myPlayers = apps.map((a) => a.player);
  const pairedBasic = apps.filter((a) => Boolean(a.enemy));
  const pairedExt = apps.filter((a) => hasExtendedEnemyStats(a.enemy));

  let avgMyDisplay = fallbackDisplay;
  let avgEnemyDisplay: string | null = null;
  let avgDiffDisplay: string | null = null;

  switch (key) {
    // --- Layer 1 Core Duties (60 pts) ---
    case 'top_core_lane15':
    case 'mid_core_lane15': {
      const cs = avg(myPlayers.map((p) => p.csDiff15));
      const gd = avg(myPlayers.map((p) => p.goldDiff15));
      avgMyDisplay = `CS ${fmtSignedNum(cs, '', 1)} · ${fmtSignedK(gd)}G`;
      avgEnemyDisplay = '맞라이너 기준 0';
      avgDiffDisplay = `${fmtSignedNum(cs, ' CS', 1)}`;
      break;
    }
    case 'top_core_isolated': {
      const iso = avg(myPlayers.map((p) => p.isolatedDeaths));
      avgMyDisplay = `${iso.toFixed(1)}회`;
      if (pairedBasic.length > 0) {
        const enD = avg(pairedBasic.map((a) => a.enemy!.deaths));
        const myD = avg(pairedBasic.map((a) => a.player.totalDeaths));
        avgEnemyDisplay = `총 ${enD.toFixed(1)}데스`;
        avgDiffDisplay = fmtSignedNum(myD - enD, '데스', 1);
      }
      break;
    }
    case 'top_core_costly': {
      const costly = avg(
        myPlayers.map((p) => p.costlyDeaths ?? Math.max(0, p.totalDeaths - 2))
      );
      avgMyDisplay = `${costly.toFixed(1)}회`;
      if (pairedBasic.length > 0) {
        const enD = avg(pairedBasic.map((a) => a.enemy!.deaths));
        avgEnemyDisplay = `총 ${enD.toFixed(1)}데스`;
      }
      break;
    }
    case 'jug_core_obj': {
      const myV = avg(myPlayers.map((p) => p.damageDealtToObjectives ?? 0));
      avgMyDisplay = fmtK(myV);
      const paired = pairedExt.filter(
        (a) => typeof a.enemy?.damageDealtToObjectives === 'number'
      );
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.damageDealtToObjectives || 0));
        const myP = avg(paired.map((a) => a.player.damageDealtToObjectives ?? 0));
        avgEnemyDisplay = fmtK(enV);
        avgDiffDisplay = fmtSignedK(myP - enV);
      }
      break;
    }
    case 'jug_core_kp':
    case 'mid_core_kp':
    case 'sup_core_kp':
    case 'adc_arch_util_kp': {
      const myV = avg(myPlayers.map((p) => p.killParticipation));
      avgMyDisplay = `${Math.round(myV)}%`;
      const paired = pairedExt.filter(
        (a) => typeof a.enemy?.killParticipation === 'number'
      );
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.killParticipation || 0));
        const myP = avg(paired.map((a) => a.player.killParticipation));
        avgEnemyDisplay = `${Math.round(enV)}%`;
        avgDiffDisplay = fmtSignedNum(myP - enV, '%p');
      }
      break;
    }
    case 'jug_core_preobj': {
      const pre = avg(myPlayers.map((p) => p.preObjectiveDeaths));
      const iso = avg(myPlayers.map((p) => p.isolatedDeaths));
      avgMyDisplay = `직전 ${pre.toFixed(1)} · 고립 ${iso.toFixed(1)}회`;
      if (pairedBasic.length > 0) {
        const enD = avg(pairedBasic.map((a) => a.enemy!.deaths));
        const myD = avg(pairedBasic.map((a) => a.player.totalDeaths));
        avgEnemyDisplay = `총 ${enD.toFixed(1)}데스`;
        avgDiffDisplay = fmtSignedNum(myD - enD, '데스', 1);
      }
      break;
    }
    case 'mid_core_preobj':
    case 'sup_core_risk': {
      const pre = avg(myPlayers.map((p) => p.preObjectiveDeaths));
      const costly = avg(
        myPlayers.map((p) => p.costlyDeaths ?? Math.max(0, p.totalDeaths - 2))
      );
      avgMyDisplay = `직전 ${pre.toFixed(1)} · 손해 ${costly.toFixed(1)}회`;
      if (pairedBasic.length > 0) {
        const enD = avg(pairedBasic.map((a) => a.enemy!.deaths));
        const myD = avg(pairedBasic.map((a) => a.player.totalDeaths));
        avgEnemyDisplay = `총 ${enD.toFixed(1)}데스`;
        avgDiffDisplay = fmtSignedNum(myD - enD, '데스', 1);
      }
      break;
    }
    case 'adc_core_farm':
    case 'jug_arch_carry_farm': {
      const myV = avg(myPlayers.map((p) => p.cspm ?? 0));
      avgMyDisplay = `${myV.toFixed(1)} CS/분`;
      const paired = pairedExt.filter((a) => typeof a.enemy?.cspm === 'number');
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.cspm || 0));
        const myP = avg(paired.map((a) => a.player.cspm ?? 0));
        avgEnemyDisplay = `${enV.toFixed(1)}/분`;
        avgDiffDisplay = fmtSignedNum(myP - enV, '/분', 1);
      }
      break;
    }
    case 'adc_core_surv':
    case 'jug_arch_bruiser_surv':
    case 'mid_arch_mage_surv':
    case 'sup_arch_ench_surv': {
      const surv = avg(myPlayers.map((p) => p.teamfightSurvivalRate ?? 55));
      avgMyDisplay = `${Math.round(surv)}%`;
      if (pairedBasic.length > 0) {
        const enD = avg(pairedBasic.map((a) => a.enemy!.deaths));
        const myD = avg(pairedBasic.map((a) => a.player.totalDeaths));
        avgEnemyDisplay = `총 ${enD.toFixed(1)}데스`;
        avgDiffDisplay = fmtSignedNum(myD - enD, '데스', 1);
      }
      break;
    }
    case 'adc_core_risk': {
      const iso = avg(myPlayers.map((p) => p.isolatedDeaths));
      const costly = avg(
        myPlayers.map((p) => p.costlyDeaths ?? Math.max(0, p.totalDeaths - 2))
      );
      avgMyDisplay = `고립 ${iso.toFixed(1)} · 손해 ${costly.toFixed(1)}회`;
      break;
    }
    case 'sup_core_vision': {
      const vspm = avg(myPlayers.map((p) => p.vspm));
      const cleared = avg(myPlayers.map((p) => p.wardsKilled));
      avgMyDisplay = `${vspm.toFixed(2)}/분 (제거 ${cleared.toFixed(1)})`;
      const paired = pairedExt.filter((a) => typeof a.enemy?.vspm === 'number');
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.vspm || 0));
        const myP = avg(paired.map((a) => a.player.vspm));
        avgEnemyDisplay = `${enV.toFixed(2)}/분`;
        avgDiffDisplay = fmtSignedNum(myP - enV, '/분', 2);
      }
      break;
    }

    // --- Layer 2 Archetype Duties (40 pts) ---
    case 'top_arch_tank_soak':
    case 'jug_arch_tank_soak':
    case 'sup_arch_tank_soak': {
      const tank = avg(
        myPlayers.map((p) => p.damageTakenOnTeamPercentage ?? p.tankShare ?? 0)
      );
      avgMyDisplay = `${tank.toFixed(1)}%`;
      break;
    }
    case 'top_arch_tank_cc':
    case 'jug_arch_tank_cc':
    case 'mid_arch_roam_cc':
    case 'sup_arch_catch_cc':
    case 'sup_arch_tank_cc': {
      const cc = avg(myPlayers.map((p) => p.timeCCingOthers ?? 0));
      const immoVals = myPlayers
        .map((p) => p.immobilizeAndKillWithAlly)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      avgMyDisplay =
        immoVals.length > 0
          ? `연계 ${avg(immoVals).toFixed(1)}회 (CC ${Math.round(cc)}초)`
          : `CC ${Math.round(cc)}초`;
      const paired = pairedExt.filter(
        (a) => typeof a.enemy?.timeCCingOthers === 'number'
      );
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.timeCCingOthers || 0));
        const myP = avg(paired.map((a) => a.player.timeCCingOthers ?? 0));
        avgEnemyDisplay = `CC ${Math.round(enV)}초`;
        avgDiffDisplay = fmtSignedNum(myP - enV, '초');
      }
      break;
    }
    case 'top_arch_ranged_eff':
    case 'jug_arch_carry_eff':
    case 'mid_arch_ass_eff':
    case 'mid_arch_mage_eff':
    case 'sup_arch_mage_eff': {
      const eff = avg(myPlayers.map((p) => p.effectiveDamageRatio ?? 48));
      const dpm = avg(
        apps.map(
          (a) =>
            (a.player.totalChampionDamage || 0) /
            Math.max(10, a.match.gameDurationSec / 60)
        )
      );
      avgMyDisplay = `${Math.round(eff)}% (DPM ${Math.round(dpm)})`;
      const paired = pairedExt.filter((a) => typeof a.enemy?.dpm === 'number');
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.dpm || 0));
        const myP = avg(
          paired.map(
            (a) =>
              (a.player.totalChampionDamage || 0) /
              Math.max(10, a.match.gameDurationSec / 60)
          )
        );
        avgEnemyDisplay = `DPM ${Math.round(enV)}`;
        avgDiffDisplay = fmtSignedNum(myP - enV);
      }
      break;
    }
    case 'top_arch_ranged_dpg':
    case 'adc_arch_hyper_dpg': {
      const dpg = avg(myPlayers.map((p) => p.damagePerGoldRatio));
      avgMyDisplay = `${dpg.toFixed(2)}x`;
      const paired = pairedExt.filter(
        (a) => typeof a.enemy?.damagePerGoldRatio === 'number'
      );
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.damagePerGoldRatio || 0));
        const myP = avg(paired.map((a) => a.player.damagePerGoldRatio));
        avgEnemyDisplay = `${enV.toFixed(2)}x`;
        avgDiffDisplay = fmtSignedNum(myP - enV, 'x', 2);
      }
      break;
    }
    case 'top_arch_split_turret':
    case 'mid_arch_roam_push':
    case 'adc_arch_util_obj':
    case 'adc_arch_lane_turret': {
      const tur = avg(myPlayers.map((p) => p.damageDealtToTurrets ?? 0));
      avgMyDisplay = fmtK(tur);
      const paired = pairedExt.filter(
        (a) => typeof a.enemy?.damageDealtToTurrets === 'number'
      );
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.damageDealtToTurrets || 0));
        const myP = avg(paired.map((a) => a.player.damageDealtToTurrets ?? 0));
        avgEnemyDisplay = fmtK(enV);
        avgDiffDisplay = fmtSignedK(myP - enV);
      }
      break;
    }
    case 'top_arch_split_duel': {
      const solo = avg(myPlayers.map((p) => p.soloKills ?? 0));
      const gd = avg(myPlayers.map((p) => p.goldDiff15));
      avgMyDisplay = `솔로킬 ${solo.toFixed(1)} · GD@15 ${fmtSignedK(gd)}G`;
      avgEnemyDisplay = '기준선 0G';
      avgDiffDisplay = `${fmtSignedK(gd)}G`;
      break;
    }
    case 'jug_arch_bruiser_tempo':
    case 'adc_arch_lane_gd15': {
      const gd = avg(myPlayers.map((p) => p.goldDiff15));
      const cs = avg(myPlayers.map((p) => p.csDiff15));
      avgMyDisplay = `GD@15 ${fmtSignedK(gd)}G · CS ${fmtSignedNum(cs, '', 1)}`;
      avgEnemyDisplay = '맞라이너 기준 0G';
      avgDiffDisplay = `${fmtSignedK(gd)}G`;
      break;
    }
    case 'mid_arch_ass_pick': {
      const kills = avg(myPlayers.map((p) => p.kills));
      const solo = avg(myPlayers.map((p) => p.soloKills ?? 0));
      avgMyDisplay = `킬 ${kills.toFixed(1)} · 솔로킬 ${solo.toFixed(1)}`;
      if (pairedBasic.length > 0) {
        const enK = avg(pairedBasic.map((a) => a.enemy!.kills));
        const myK = avg(pairedBasic.map((a) => a.player.kills));
        avgEnemyDisplay = `상대 ${enK.toFixed(1)}킬`;
        avgDiffDisplay = fmtSignedNum(myK - enK, '킬', 1);
      }
      break;
    }
    case 'adc_arch_hyper_share':
    case 'sup_arch_mage_pressure': {
      const share = avg(myPlayers.map((p) => p.damageShare));
      avgMyDisplay = `${share.toFixed(1)}%`;
      const paired = pairedExt.filter((a) => typeof a.enemy?.damageShare === 'number');
      if (paired.length > 0) {
        const enV = avg(paired.map((a) => a.enemy!.damageShare || 0));
        const myP = avg(paired.map((a) => a.player.damageShare));
        avgEnemyDisplay = `${enV.toFixed(1)}%`;
        avgDiffDisplay = fmtSignedNum(myP - enV, '%p', 1);
      }
      break;
    }
    case 'sup_arch_ench_heal': {
      const healPerMinVals = apps
        .filter(
          (a) =>
            typeof a.player.effectiveHealAndShielding === 'number' &&
            a.player.effectiveHealAndShielding > 0
        )
        .map(
          (a) =>
            a.player.effectiveHealAndShielding! /
            Math.max(10, a.match.gameDurationSec / 60)
        );
      if (healPerMinVals.length > 0) {
        avgMyDisplay = `${Math.round(avg(healPerMinVals))}/분`;
      } else {
        avgMyDisplay = `${avg(myPlayers.map((p) => p.assists)).toFixed(1)} 어시스트`;
      }
      break;
    }
    case 'sup_arch_catch_pick': {
      const pickVals = myPlayers
        .map((p) => p.pickKillWithAlly)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      if (pickVals.length > 0) {
        avgMyDisplay = `픽오프 ${avg(pickVals).toFixed(1)}회`;
      } else {
        avgMyDisplay = `${avg(myPlayers.map((p) => p.kills + p.assists)).toFixed(1)} 관여`;
      }
      if (pairedBasic.length > 0) {
        const enKA = avg(pairedBasic.map((a) => a.enemy!.kills + a.enemy!.assists));
        const myKA = avg(pairedBasic.map((a) => a.player.kills + a.player.assists));
        avgEnemyDisplay = `상대 ${enKA.toFixed(1)} 관여`;
        avgDiffDisplay = fmtSignedNum(myKA - enKA, '', 1);
      }
      break;
    }
    default:
      avgMyDisplay = fallbackDisplay;
  }

  return { avgMyDisplay, avgEnemyDisplay, avgDiffDisplay };
}

function summarizeDutyGroup(
  dutyKey: string,
  apps: RoleAppearance[]
): CumulativeRoleDutyStat {
  const rows: RoleDutyCheck[] = [];
  const matchedApps: RoleAppearance[] = [];
  for (const app of apps) {
    const found = app.scorecard.duties.find((d) => d.key === dutyKey);
    if (found) {
      rows.push(found);
      matchedApps.push(app);
    }
  }
  const tmpl = rows[0];
  const n = Math.max(1, rows.length);
  const avgDutyScore = Number(
    (rows.reduce((s, r) => s + r.score, 0) / n).toFixed(1)
  );
  const stdPassRate = Math.round(
    (rows.filter((r) => r.standardMet).length / n) * 100
  );
  const enemyRows = rows.filter((r) => r.vsEnemy !== 'na');
  const enemyWinRate =
    enemyRows.length > 0
      ? Math.round(
          (enemyRows.filter((r) => r.vsEnemy === 'win').length / enemyRows.length) *
            100
        )
      : null;

  const { avgMyDisplay, avgEnemyDisplay, avgDiffDisplay } =
    computeCumulativeDutyDisplay(dutyKey, matchedApps, tmpl.myDisplay);

  const status: RoleDutyStatus =
    avgDutyScore >= 15 ? 'pass' : avgDutyScore >= 11 ? 'warn' : 'fail';
  const statusLabel =
    status === 'pass'
      ? '역할 안정'
      : status === 'warn'
        ? '기복·보완'
        : '핵심 보완 필요';

  const representative =
    status === 'pass'
      ? rows.find((r) => r.status === 'pass') || rows[0]
      : rows.find((r) => r.status === 'fail') ||
        rows.find((r) => r.status === 'warn') ||
        rows[0];

  return {
    key: tmpl.key,
    tier: tmpl.tier,
    sampleGames: rows.length,
    label: tmpl.label,
    standardDisplay: tmpl.standardDisplay,
    avgMyDisplay,
    avgEnemyDisplay,
    avgDiffDisplay,
    standardPassRate: stdPassRate,
    enemyWinRate,
    enemyComparedGames: enemyRows.length,
    avgScore: avgDutyScore,
    status,
    statusLabel,
    coachingHint: representative.coachingHint,
  };
}

/**
 * Cumulative two-layer role mastery across all matches played by a member in their primary (or selected) role.
 * Layer 1 (3 Core Duties, 60 pts) is averaged across ALL games of that role.
 * Layer 2 (2 Archetype Duties, 40 pts) is averaged strictly within the member's most-played archetype
 * for that role so incompatible archetype metrics are never mixed, and full archetypeBreakdown is returned.
 */
export function computeMemberRoleMastery(
  matches: AnalyzedMatch[],
  memberKey: string,
  roleFilter?: Role
): MemberRoleMasterySummary | null {
  const rawAppearances: Array<{
    match: AnalyzedMatch;
    player: PlayerMatchMetrics;
    enemy?: EnemyPlayerSlot;
  }> = [];

  matches.forEach((m) => {
    const p = m.players.find((pl) => pl.memberKey === memberKey);
    if (!p) return;
    const enemy = (m.enemies || []).find((e) => e.role === p.role);
    rawAppearances.push({ match: m, player: p, enemy });
  });

  if (rawAppearances.length === 0) return null;

  const roleCounts = new Map<Role, number>();
  rawAppearances.forEach((a) => {
    roleCounts.set(a.player.role, (roleCounts.get(a.player.role) || 0) + 1);
  });

  const availableRoles = Array.from(roleCounts.entries())
    .map(([role, games]) => ({ role, games }))
    .sort((a, b) => b.games - a.games);

  const targetRole: Role =
    roleFilter && roleCounts.has(roleFilter)
      ? roleFilter
      : availableRoles[0].role;

  const roleApps: RoleAppearance[] = rawAppearances
    .filter((a) => a.player.role === targetRole)
    .map((a) => ({
      ...a,
      scorecard: evaluatePlayerRoleScorecard(a.player, a.enemy, a.match.gameDurationSec),
    }));

  const games = roleApps.length;
  const enemyComparedGames = roleApps.filter(
    (a) => a.scorecard.hasEnemyComparison
  ).length;
  const avgScore = Math.round(
    roleApps.reduce((sum, a) => sum + a.scorecard.totalScore, 0) / Math.max(1, games)
  );
  const avgCoreScore = Math.round(
    roleApps.reduce((sum, a) => sum + (a.scorecard.coreScore ?? 0), 0) /
      Math.max(1, games)
  );
  const avgArchetypeScore = Math.round(
    roleApps.reduce((sum, a) => sum + (a.scorecard.archetypeScore ?? 0), 0) /
      Math.max(1, games)
  );
  const guardrailCapCount = roleApps.filter((a) => a.scorecard.gradeCapped).length;

  // Group by archetype for clean Layer-2 breakdown
  const archMap = new Map<ChampionArchetypeId, RoleAppearance[]>();
  for (const app of roleApps) {
    const archId = app.scorecard.archetype?.id;
    if (!archId) continue;
    const list = archMap.get(archId) || [];
    list.push(app);
    archMap.set(archId, list);
  }

  const archetypeBreakdown: MemberRoleArchetypeMastery[] = Array.from(
    archMap.entries()
  )
    .map(([archetypeId, list]) => {
      const info = list[0].scorecard.archetype!;
      const g = list.length;
      const aScore = Math.round(
        list.reduce((s, x) => s + x.scorecard.totalScore, 0) / g
      );
      return {
        archetypeId,
        label: info.label,
        shortTag: info.shortTag,
        games: g,
        avgScore: aScore,
        avgCoreScore: Math.round(
          list.reduce((s, x) => s + (x.scorecard.coreScore ?? 0), 0) / g
        ),
        avgArchetypeScore: Math.round(
          list.reduce((s, x) => s + (x.scorecard.archetypeScore ?? 0), 0) / g
        ),
        grade: scoreToGrade(aScore),
        guardrailCapCount: list.filter((x) => x.scorecard.gradeCapped).length,
      };
    })
    .sort((a, b) => b.games - a.games || b.avgScore - a.avgScore);

  // Layer 1: 3 Core duties (identical across all games of this role)
  const coreKeys = roleApps[0].scorecard.duties
    .filter((d) => d.tier === 'core')
    .map((d) => d.key);
  const coreDuties: CumulativeRoleDutyStat[] = coreKeys.map((key) =>
    summarizeDutyGroup(key, roleApps)
  );

  // Layer 2: 2 Archetype duties from the member's most-played archetype in this role
  const primaryArchApps =
    archetypeBreakdown.length > 0
      ? archMap.get(archetypeBreakdown[0].archetypeId) || roleApps
      : roleApps;
  const archKeys = primaryArchApps[0].scorecard.duties
    .filter((d) => d.tier === 'archetype')
    .map((d) => d.key);
  const archDuties: CumulativeRoleDutyStat[] = archKeys.map((key) =>
    summarizeDutyGroup(key, primaryArchApps)
  );

  const duties = [...coreDuties, ...archDuties];
  const sortedBest = [...duties].sort((a, b) => b.avgScore - a.avgScore);
  const sortedWorst = [...duties].sort((a, b) => a.avgScore - b.avgScore);

  return {
    memberKey,
    displayName: roleApps[0].player.displayName,
    role: targetRole,
    roleTitle: ROLE_TITLES[targetRole],
    games,
    enemyComparedGames,
    avgScore,
    avgCoreScore,
    avgArchetypeScore,
    guardrailCapCount,
    grade: scoreToGrade(avgScore),
    availableRoles,
    archetypeBreakdown,
    duties,
    strongestDuty: sortedBest[0],
    weakestDuty: sortedWorst[0],
  };
}

/**
 * Compact, high-signal Korean rubric block for single-match Gemini AI Coach prompts.
 */
export function formatRoleScorecardForPrompt(sc: PlayerRoleScorecard): string {
  const dutyLines = sc.duties
    .map((d) => {
      const tierTag = d.tier === 'core' ? '기본의무' : '아키타입특화';
      const vsPart = d.enemyDisplay
        ? ` | 상대 ${d.enemyDisplay}(${d.enemyDiffDisplay || '비교'})`
        : '';
      return `    - [${tierTag} · ${d.statusLabel}] ${d.label}: 내 수치 ${d.myDisplay} (표준 ${d.standardDisplay}${vsPart}) → ${d.score}/20점`;
    })
    .join('\n');

  const archTag = sc.archetype ? ` · 아키타입: ${sc.archetype.label}` : '';
  const layerSplit =
    typeof sc.coreScore === 'number' && typeof sc.archetypeScore === 'number'
      ? ` (기본 ${sc.coreScore}/60 + 특화 ${sc.archetypeScore}/40)`
      : '';
  const capLine =
    sc.gradeCapped && sc.gradeCapReason
      ? `\n    ⚠ Guardrail 발동: ${sc.gradeCapReason}`
      : '';

  return [
    `  • ${ROLE_LABELS[sc.role]} ${sc.displayName}(${sc.championName}${sc.enemyChampionName ? ` vs ${sc.enemyChampionName}` : ''}${archTag}) — 2계층 역할수행 ${sc.totalScore}점(${sc.grade})${layerSplit} · 충족 ${sc.passCount}/보완 ${sc.warnCount}/미달 ${sc.failCount}${capLine}`,
    dutyLines,
  ].join('\n');
}

/**
 * Compact Korean summary block for cumulative Head Coach Gemini prompts.
 */
export function formatMemberMasteryForPrompt(m: MemberRoleMasterySummary): string {
  const dutyText = m.duties
    .map((d) => {
      const tierTag = d.tier === 'core' ? '기본' : '특화';
      const vsPart = d.avgEnemyDisplay
        ? ` / 상대평균 ${d.avgEnemyDisplay}(${d.avgDiffDisplay || '-'}, 우위율 ${d.enemyWinRate ?? 0}%)`
        : '';
      return `[${tierTag}]${d.label}: 평균 ${d.avgMyDisplay} [표준 ${d.standardDisplay}, 충족률 ${d.standardPassRate}%${vsPart}] (${d.statusLabel})`;
    })
    .join(' | ');
  const layerPart =
    typeof m.avgCoreScore === 'number' && typeof m.avgArchetypeScore === 'number'
      ? ` · 기본 ${m.avgCoreScore}/60 + 특화 ${m.avgArchetypeScore}/40`
      : '';
  const capPart =
    typeof m.guardrailCapCount === 'number' && m.guardrailCapCount > 0
      ? ` · ⚠Guardrail B상한 ${m.guardrailCapCount}/${m.games}판`
      : '';
  const archPart =
    m.archetypeBreakdown && m.archetypeBreakdown.length > 0
      ? ` | 주력아키타입: ${m.archetypeBreakdown
          .slice(0, 2)
          .map((a) => `${a.shortTag}(${a.games}판 ${a.avgScore}점/${a.grade})`)
          .join(', ')}`
      : '';
  return `- ${m.displayName} (주포지션 ${ROLE_LABELS[m.role]} ${m.games}판 · 2계층 평균 ${m.avgScore}점 ${m.grade}${layerPart}${capPart}${archPart}): ${dutyText} → 최우선 교정 항목: ${m.weakestDuty.label}`;
}
