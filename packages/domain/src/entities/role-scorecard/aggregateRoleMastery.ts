import type { ChampionArchetypeId } from '../champion-archetype/index.ts';
import { averageNumbers, averageOptional, type RoleId, round1 } from '../shared/index.ts';
import { scoreToGrade } from './dutyScoring.ts';
import { evaluateRoleScorecard } from './evaluateRoleScorecard.ts';
import { ROLE_SCORECARD_POLICY } from './policy.ts';
import type {
  ArchetypeMasteryResult,
  CumulativeDutyResult,
  DutyEvaluationResult,
  DutyMetricSnapshot,
  RoleDutyKey,
  RoleDutyStatus,
  RoleMasteryAppearanceInput,
  RoleMasteryResult,
  RoleScorecardResult,
} from './schema.ts';

const PRIMARY_ALT_UNIT_KEYS: ReadonlySet<RoleDutyKey> = new Set([
  'top_arch_tank_cc',
  'jug_arch_tank_cc',
  'mid_arch_roam_cc',
  'sup_arch_catch_cc',
  'sup_arch_tank_cc',
  'sup_arch_ench_heal',
  'sup_arch_catch_pick',
  'mid_arch_ass_pick',
]);

const SECONDARY_ALT_UNIT_KEYS: ReadonlySet<RoleDutyKey> = new Set(['mid_arch_ass_pick']);

function averageDutyMetrics(
  dutyKey: RoleDutyKey,
  rows: readonly DutyEvaluationResult[]
): DutyMetricSnapshot {
  const altRows = rows.filter((r) => r.metrics.useAltMode === true);
  const useAltMode = altRows.length > 0;
  const primarySource = useAltMode && PRIMARY_ALT_UNIT_KEYS.has(dutyKey) ? altRows : rows;
  const secondarySource = useAltMode && SECONDARY_ALT_UNIT_KEYS.has(dutyKey) ? altRows : rows;

  return {
    primary: averageOptional(primarySource.map((r) => r.metrics.primary ?? null)),
    secondary: averageOptional(secondarySource.map((r) => r.metrics.secondary ?? null)),
    tertiary: averageOptional(rows.map((r) => r.metrics.tertiary ?? null)),
    useAltMode,
    enemyValue: averageOptional(rows.map((r) => r.metrics.enemyValue ?? null)),
    diffValue: averageOptional(rows.map((r) => r.metrics.diffValue ?? null)),
    isCumulative: true,
  };
}

function pickHintKind(
  status: RoleDutyStatus,
  rows: readonly DutyEvaluationResult[]
): 'pass' | 'enemyLose' | 'warn' | 'fail' {
  const rep =
    status === 'pass'
      ? (rows.find((r) => r.status === 'pass') ?? rows[0])
      : (rows.find((r) => r.status === 'fail') ?? rows.find((r) => r.status === 'warn') ?? rows[0]);

  if (!rep) return 'warn';
  if (rep.standardPassButEnemyLost) return 'enemyLose';
  if (rep.status === 'pass') return 'pass';
  if (rep.status === 'warn') return rep.vsEnemy === 'lose' ? 'enemyLose' : 'warn';
  return 'fail';
}

function summarizeDutyGroup(
  dutyKey: RoleDutyKey,
  scorecards: readonly RoleScorecardResult[]
): CumulativeDutyResult | null {
  const rows: DutyEvaluationResult[] = [];
  for (const sc of scorecards) {
    const found = sc.duties.find((d) => d.key === dutyKey);
    if (found) rows.push(found);
  }
  const tmpl = rows[0];
  if (!tmpl) return null;

  const n = rows.length;
  const avgScore = round1(averageNumbers(rows.map((r) => r.score)));
  const standardPassRate = Math.round((rows.filter((r) => r.standardMet).length / n) * 100);
  const enemyRows = rows.filter((r) => r.vsEnemy !== 'na');
  const enemyWinRate =
    enemyRows.length > 0
      ? Math.round((enemyRows.filter((r) => r.vsEnemy === 'win').length / enemyRows.length) * 100)
      : null;

  const p = ROLE_SCORECARD_POLICY.cumulativeStatus;
  const status: RoleDutyStatus =
    avgScore >= p.passMinAvgScore ? 'pass' : avgScore >= p.warnMinAvgScore ? 'warn' : 'fail';

  return {
    key: tmpl.key,
    tier: tmpl.tier,
    sampleGames: n,
    standardPassRate,
    enemyWinRate,
    enemyComparedGames: enemyRows.length,
    avgScore,
    status,
    representativeHintKind: pickHintKind(status, rows),
    avgMetrics: averageDutyMetrics(tmpl.key, rows),
  };
}

function buildArchetypeBreakdown(scorecards: readonly RoleScorecardResult[]): {
  breakdown: ArchetypeMasteryResult[];
  byArchetype: Map<ChampionArchetypeId, RoleScorecardResult[]>;
} {
  const byArchetype = new Map<ChampionArchetypeId, RoleScorecardResult[]>();
  for (const sc of scorecards) {
    const list = byArchetype.get(sc.archetypeId) ?? [];
    list.push(sc);
    byArchetype.set(sc.archetypeId, list);
  }

  const breakdown: ArchetypeMasteryResult[] = Array.from(byArchetype.entries())
    .map(([archetypeId, list]) => {
      const avgScore = Math.round(averageNumbers(list.map((x) => x.totalScore)));
      return {
        archetypeId,
        games: list.length,
        avgScore,
        avgCoreScore: Math.round(averageNumbers(list.map((x) => x.coreScore))),
        avgArchetypeScore: Math.round(averageNumbers(list.map((x) => x.archetypeScore))),
        grade: scoreToGrade(avgScore),
        guardrailCapCount: list.filter((x) => x.gradeCapped).length,
      };
    })
    .sort((a, b) => b.games - a.games || b.avgScore - a.avgScore);

  return { breakdown, byArchetype };
}

export function computeMemberRoleMastery(
  appearances: readonly RoleMasteryAppearanceInput[],
  roleFilter?: RoleId
): RoleMasteryResult | null {
  if (appearances.length === 0) return null;

  const allScorecards = appearances.map((a) =>
    evaluateRoleScorecard(a.player, a.enemy, a.gameDurationSec)
  );

  const roleCounts = new Map<RoleId, number>();
  for (const sc of allScorecards) {
    roleCounts.set(sc.role, (roleCounts.get(sc.role) ?? 0) + 1);
  }
  const availableRoles = Array.from(roleCounts.entries())
    .map(([role, games]) => ({ role, games }))
    .sort((a, b) => b.games - a.games);

  const firstRole = availableRoles[0]?.role;
  if (!firstRole) return null;
  const targetRole: RoleId = roleFilter && roleCounts.has(roleFilter) ? roleFilter : firstRole;

  const roleCards = allScorecards.filter((sc) => sc.role === targetRole);
  const firstCard = roleCards[0];
  if (!firstCard) return null;

  const avgScore = Math.round(averageNumbers(roleCards.map((sc) => sc.totalScore)));
  const avgCoreScore = Math.round(averageNumbers(roleCards.map((sc) => sc.coreScore)));
  const avgArchetypeScore = Math.round(averageNumbers(roleCards.map((sc) => sc.archetypeScore)));
  const { breakdown, byArchetype } = buildArchetypeBreakdown(roleCards);

  const coreKeys = firstCard.duties.filter((d) => d.tier === 'core').map((d) => d.key);
  const coreDuties = coreKeys
    .map((key) => summarizeDutyGroup(key, roleCards))
    .filter((d): d is CumulativeDutyResult => d !== null);

  const primaryArchId = breakdown[0]?.archetypeId;
  const primaryArchCards =
    (primaryArchId ? byArchetype.get(primaryArchId) : undefined) ?? roleCards;
  const archKeys = (primaryArchCards[0]?.duties ?? [])
    .filter((d) => d.tier === 'archetype')
    .map((d) => d.key);
  const archDuties = archKeys
    .map((key) => summarizeDutyGroup(key, primaryArchCards))
    .filter((d): d is CumulativeDutyResult => d !== null);

  const duties = [...coreDuties, ...archDuties];
  const sortedBest = [...duties].sort((a, b) => b.avgScore - a.avgScore);
  const sortedWorst = [...duties].sort((a, b) => a.avgScore - b.avgScore);
  const strongestDuty = sortedBest[0] ?? duties[0];
  const weakestDuty = sortedWorst[0] ?? duties[0];
  if (!strongestDuty || !weakestDuty) return null;

  return {
    memberKey: firstCard.memberKey ?? '',
    displayName: firstCard.displayName,
    role: targetRole,
    games: roleCards.length,
    enemyComparedGames: roleCards.filter((sc) => sc.hasEnemyComparison).length,
    avgScore,
    avgCoreScore,
    avgArchetypeScore,
    guardrailCapCount: roleCards.filter((sc) => sc.gradeCapped).length,
    grade: scoreToGrade(avgScore),
    availableRoles,
    archetypeBreakdown: breakdown,
    duties,
    strongestDuty,
    weakestDuty,
  };
}
