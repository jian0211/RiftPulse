import type { Role } from './roster.ts';

export type RoleDutyStatus = 'pass' | 'warn' | 'fail';

type RoleDutyVsEnemyStatus = 'win' | 'even' | 'lose' | 'na';

type RoleDutyTier = 'core' | 'archetype';

export type ChampionArchetypeId =
  | 'sup_tank'
  | 'sup_enchanter'
  | 'sup_catcher'
  | 'sup_mage'
  | 'jug_tank'
  | 'jug_bruiser'
  | 'jug_carry'
  | 'top_tank'
  | 'top_split'
  | 'top_ranged'
  | 'mid_mage'
  | 'mid_assassin'
  | 'mid_roam'
  | 'adc_hyper'
  | 'adc_utility'
  | 'adc_lane';

interface ChampionArchetypeInfo {
  id: ChampionArchetypeId;
  role: Role;
  label: string;
  shortTag: string;
  summary: string;
  keyMetrics: string[];
}

export interface RoleDutyCheck {
  key: string;
  tier?: RoleDutyTier;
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

export interface PlayerRoleScorecard {
  role: Role;
  roleTitle: string;
  archetype?: ChampionArchetypeInfo;
  memberKey: string | null;
  displayName: string;
  championName: string;
  enemyChampionName: string | null;
  hasEnemyComparison: boolean;
  totalScore: number;
  coreScore?: number;
  archetypeScore?: number;
  grade: string;
  gradeCapped?: boolean;
  gradeCapReason?: string | null;
  passCount: number;
  warnCount: number;
  failCount: number;
  enemyWinCount: number;
  enemyLoseCount: number;
  duties: RoleDutyCheck[];
  topStrengthDuty: RoleDutyCheck;
  topWeaknessDuty: RoleDutyCheck;
}

interface CumulativeRoleDutyStat {
  key: string;
  tier?: RoleDutyTier;
  sampleGames?: number;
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

interface MemberRoleArchetypeMastery {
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

export interface MemberRoleMasterySummary {
  memberKey: string;
  displayName: string;
  role: Role;
  roleTitle: string;
  games: number;
  enemyComparedGames: number;
  avgScore: number;
  avgCoreScore?: number;
  avgArchetypeScore?: number;
  guardrailCapCount?: number;
  grade: string;
  availableRoles: Array<{ role: Role; games: number }>;
  archetypeBreakdown?: MemberRoleArchetypeMastery[];
  duties: CumulativeRoleDutyStat[];
  strongestDuty: CumulativeRoleDutyStat;
  weakestDuty: CumulativeRoleDutyStat;
}
