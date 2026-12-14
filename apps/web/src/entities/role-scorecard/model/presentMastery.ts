import type {
  ChampionArchetypeId,
  CumulativeDutyResult,
  RoleDutyStatus,
  RoleDutyTier,
  RoleId,
  RoleMasteryResult,
} from '@riftpulse/domain';
import { getDutyCopyMeta } from './archetypeDutyCatalog.ts';
import { type DutyCopyMeta, ROLE_TITLES } from './coreDutyCatalog.ts';
import { formatDutyMetrics } from './formatArchetypeDutyMetrics.ts';
import type { ArchetypeInfoResolver } from './presentScorecard.ts';

export interface CumulativeRoleDutyView {
  key: string;
  tier: RoleDutyTier;
  sampleGames: number;
  label: string;
  standardDisplay: string;
  avgMyDisplay: string;
  avgEnemyDisplay: string | null;
  avgDiffDisplay: string | null;
  standardPassRate: number;
  enemyWinRate: number | null;
  enemyComparedGames: number;
  avgScore: number;
  status: RoleDutyStatus;
  statusLabel: string;
  coachingHint: string;
}

export interface MemberRoleArchetypeMasteryView {
  archetypeId: ChampionArchetypeId;
  label: string;
  shortTag: string;
  games: number;
  avgScore: number;
  avgCoreScore: number;
  avgArchetypeScore: number;
  grade: string;
  guardrailCapCount: number;
}

export interface MemberRoleMasteryViewModel {
  memberKey: string;
  displayName: string;
  role: RoleId;
  roleTitle: string;
  games: number;
  enemyComparedGames: number;
  avgScore: number;
  avgCoreScore: number;
  avgArchetypeScore: number;
  guardrailCapCount: number;
  grade: string;
  availableRoles: Array<{ role: RoleId; games: number }>;
  archetypeBreakdown: MemberRoleArchetypeMasteryView[];
  duties: CumulativeRoleDutyView[];
  strongestDuty: CumulativeRoleDutyView;
  weakestDuty: CumulativeRoleDutyView;
}

function presentCumulativeStatusLabel(status: RoleDutyStatus): string {
  switch (status) {
    case 'pass':
      return '역할 안정';
    case 'warn':
      return '기복·보완';
    case 'fail':
      return '핵심 보완 필요';
    default: {
      const exhaustive: never = status;
      throw new Error(`Unhandled RoleDutyStatus: ${String(exhaustive)}`);
    }
  }
}

function selectHintByKind(
  kind: CumulativeDutyResult['representativeHintKind'],
  meta: DutyCopyMeta
): string {
  switch (kind) {
    case 'pass':
      return meta.passHint;
    case 'enemyLose':
      return meta.enemyLoseHint;
    case 'warn':
      return meta.warnHint;
    case 'fail':
      return meta.failHint;
    default: {
      const exhaustive: never = kind;
      throw new Error(`Unhandled hint kind: ${String(exhaustive)}`);
    }
  }
}

function presentCumulativeDuty(duty: CumulativeDutyResult): CumulativeRoleDutyView {
  const meta = getDutyCopyMeta(duty.key);
  const useAlt = Boolean(duty.avgMetrics.useAltMode);
  const formatted = formatDutyMetrics(duty.key, duty.avgMetrics);

  return {
    key: duty.key,
    tier: duty.tier,
    sampleGames: duty.sampleGames,
    label: useAlt && meta.altLabel ? meta.altLabel : meta.label,
    standardDisplay: formatted.standardDisplay,
    avgMyDisplay: formatted.myDisplay,
    avgEnemyDisplay: formatted.enemyDisplay,
    avgDiffDisplay: formatted.enemyDiffDisplay,
    standardPassRate: duty.standardPassRate,
    enemyWinRate: duty.enemyWinRate,
    enemyComparedGames: duty.enemyComparedGames,
    avgScore: duty.avgScore,
    status: duty.status,
    statusLabel: presentCumulativeStatusLabel(duty.status),
    coachingHint: selectHintByKind(duty.representativeHintKind, meta),
  };
}

export function toRoleMasteryView(
  result: RoleMasteryResult,
  getArchetypeInfo: ArchetypeInfoResolver
): MemberRoleMasteryViewModel {
  const duties = result.duties.map(presentCumulativeDuty);
  const byKey = new Map(duties.map((d) => [d.key, d]));
  const strongestDuty = byKey.get(result.strongestDuty.key) ?? duties[0];
  const weakestDuty = byKey.get(result.weakestDuty.key) ?? duties[0];
  if (!strongestDuty || !weakestDuty) {
    throw new Error('MemberRoleMasteryViewModel requires at least one duty.');
  }

  return {
    memberKey: result.memberKey,
    displayName: result.displayName,
    role: result.role,
    roleTitle: ROLE_TITLES[result.role],
    games: result.games,
    enemyComparedGames: result.enemyComparedGames,
    avgScore: result.avgScore,
    avgCoreScore: result.avgCoreScore,
    avgArchetypeScore: result.avgArchetypeScore,
    guardrailCapCount: result.guardrailCapCount,
    grade: result.grade,
    availableRoles: result.availableRoles,
    archetypeBreakdown: result.archetypeBreakdown.map((item) => {
      const info = getArchetypeInfo(item.archetypeId);
      return {
        archetypeId: item.archetypeId,
        label: info.label,
        shortTag: info.shortTag,
        games: item.games,
        avgScore: item.avgScore,
        avgCoreScore: item.avgCoreScore,
        avgArchetypeScore: item.avgArchetypeScore,
        grade: item.grade,
        guardrailCapCount: item.guardrailCapCount,
      };
    }),
    duties,
    strongestDuty,
    weakestDuty,
  };
}
