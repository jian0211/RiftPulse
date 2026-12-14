import {
  type ChampionArchetypeId,
  type DutyEvaluationResult,
  ROLE_SCORECARD_POLICY,
  type RoleDutyStatus,
  type RoleDutyTier,
  type RoleDutyVsEnemyStatus,
  type RoleId,
  type RoleScorecardResult,
} from '@riftpulse/domain';
import { getDutyCopyMeta } from './archetypeDutyCatalog.ts';
import { type DutyCopyMeta, ROLE_LABELS_KO, ROLE_TITLES } from './coreDutyCatalog.ts';
import { formatDutyMetrics } from './formatArchetypeDutyMetrics.ts';

export interface ArchetypeSummaryRef {
  id: ChampionArchetypeId;
  role: RoleId;
  label: string;
  shortTag: string;
  summary: string;
  keyMetrics: string[];
}

export type ArchetypeInfoResolver = (id: ChampionArchetypeId) => ArchetypeSummaryRef;

export interface RoleDutyCheckView {
  key: string;
  tier: RoleDutyTier;
  label: string;
  shortDesc: string;
  myDisplay: string;
  standardDisplay: string;
  enemyDisplay: string | null;
  enemyDiffDisplay: string | null;
  status: RoleDutyStatus;
  statusLabel: string;
  vsEnemy: RoleDutyVsEnemyStatus;
  standardMet: boolean;
  standardPassButEnemyLost: boolean;
  score: number;
  coachingHint: string;
}

export interface RoleScorecardViewModel {
  role: RoleId;
  roleTitle: string;
  archetype: ArchetypeSummaryRef;
  memberKey: string | null;
  displayName: string;
  championName: string;
  enemyChampionName: string | null;
  hasEnemyComparison: boolean;
  totalScore: number;
  coreScore: number;
  archetypeScore: number;
  grade: string;
  gradeCapped: boolean;
  gradeCapReason: string | null;
  passCount: number;
  warnCount: number;
  failCount: number;
  enemyWinCount: number;
  enemyLoseCount: number;
  duties: RoleDutyCheckView[];
  topStrengthDuty: RoleDutyCheckView;
  topWeaknessDuty: RoleDutyCheckView;
}

function presentDutyStatusLabel(duty: DutyEvaluationResult): string {
  if (duty.standardPassButEnemyLost) return '표준충족·상대열세';
  switch (duty.status) {
    case 'pass':
      return duty.vsEnemy === 'win' ? '충족·상대우위' : '기준 충족';
    case 'warn':
      return duty.vsEnemy === 'lose' ? '보완·상대열세' : '보완 필요';
    case 'fail':
      return duty.vsEnemy === 'lose' ? '미달·상대열세' : '기준 미달';
    default: {
      const exhaustive: never = duty.status;
      throw new Error(`Unhandled RoleDutyStatus: ${String(exhaustive)}`);
    }
  }
}

function presentDutyHint(duty: DutyEvaluationResult, meta: DutyCopyMeta): string {
  if (duty.standardPassButEnemyLost) return meta.enemyLoseHint;
  switch (duty.status) {
    case 'pass':
      return meta.passHint;
    case 'warn':
      return duty.vsEnemy === 'lose' ? meta.enemyLoseHint : meta.warnHint;
    case 'fail':
      return meta.failHint;
    default: {
      const exhaustive: never = duty.status;
      throw new Error(`Unhandled RoleDutyStatus: ${String(exhaustive)}`);
    }
  }
}

function presentDuty(duty: DutyEvaluationResult): RoleDutyCheckView {
  const meta = getDutyCopyMeta(duty.key);
  const useAlt = Boolean(duty.metrics.useAltMode);
  const formatted = formatDutyMetrics(duty.key, duty.metrics);

  return {
    key: duty.key,
    tier: duty.tier,
    label: useAlt && meta.altLabel ? meta.altLabel : meta.label,
    shortDesc: useAlt && meta.altShortDesc ? meta.altShortDesc : meta.shortDesc,
    myDisplay: formatted.myDisplay,
    standardDisplay: formatted.standardDisplay,
    enemyDisplay: formatted.enemyDisplay,
    enemyDiffDisplay: formatted.enemyDiffDisplay,
    status: duty.status,
    statusLabel: presentDutyStatusLabel(duty),
    vsEnemy: duty.vsEnemy,
    standardMet: duty.standardMet,
    standardPassButEnemyLost: duty.standardPassButEnemyLost,
    score: duty.score,
    coachingHint: presentDutyHint(duty, meta),
  };
}

export function toRoleScorecardView(
  result: RoleScorecardResult,
  getArchetypeInfo: ArchetypeInfoResolver
): RoleScorecardViewModel {
  const duties = result.duties.map(presentDuty);
  const byKey = new Map(duties.map((d) => [d.key, d]));
  const topStrengthDuty = byKey.get(result.topStrengthDuty.key) ?? duties[0];
  const topWeaknessDuty = byKey.get(result.topWeaknessDuty.key) ?? duties[0];
  if (!topStrengthDuty || !topWeaknessDuty) {
    throw new Error('RoleScorecardViewModel requires at least one duty.');
  }

  const capGrade = ROLE_SCORECARD_POLICY.guardrail.capGrade;
  const gradeCapReason = result.gradeCapped
    ? `${ROLE_LABELS_KO[result.role]} 공통 기본 의무 ${result.coreFailCount}개 미달로 최고 등급 ${capGrade} 제한 (세부 역할 점수만으로는 상위 등급 불가)`
    : null;

  return {
    role: result.role,
    roleTitle: ROLE_TITLES[result.role],
    archetype: getArchetypeInfo(result.archetypeId),
    memberKey: result.memberKey,
    displayName: result.displayName,
    championName: result.championName,
    enemyChampionName: result.enemyChampionName,
    hasEnemyComparison: result.hasEnemyComparison,
    totalScore: result.totalScore,
    coreScore: result.coreScore,
    archetypeScore: result.archetypeScore,
    grade: result.grade,
    gradeCapped: result.gradeCapped,
    gradeCapReason,
    passCount: result.passCount,
    warnCount: result.warnCount,
    failCount: result.failCount,
    enemyWinCount: result.enemyWinCount,
    enemyLoseCount: result.enemyLoseCount,
    duties,
    topStrengthDuty,
    topWeaknessDuty,
  };
}
