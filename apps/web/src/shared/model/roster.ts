export type Role = 'TOP' | 'JUG' | 'MID' | 'ADC' | 'SUP';

export const ROLES: Role[] = ['TOP', 'JUG', 'MID', 'ADC', 'SUP'];

export const ROLE_LABELS: Record<Role, string> = {
  TOP: '탑',
  JUG: '정글',
  MID: '미드',
  ADC: '원딜',
  SUP: '서폿',
};

export type RegionCode = 'kr' | 'na' | 'eu' | 'sea';

export type QueueFilter = 'all' | 'flex' | 'five_stack';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type MetricKey =
  | 'lane_diff_15'
  | 'vision_habits'
  | 'fatal_deaths'
  | 'core_and_gold_hoard'
  | 'gold_efficiency_kp'
  | 'objective_vision_60s'
  | 'death_heatmap'
  | 'early_skirmish_join'
  | 'lead_conversion_throw'
  | 'champ_pool_synergy';

export interface RosterMember {
  memberKey: string;
  displayName: string;
  gameName: string;
  tagLine: string;
  puuid?: string;
}

export interface TeamInfo {
  id: string;
  name: string;
  region: RegionCode;
  roster: RosterMember[];
  lastSyncedAt: string | null;
  riotKeyConfigured: boolean;
  ddragonVersion?: string;
}

export interface ActionItem {
  id: string;
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  targetScope: string; // 'TEAM' or memberKey
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
  status: 'open' | 'done';
  createdAt: string;
}

export interface QuickWinRecommendation {
  key: string;
  metricKey: MetricKey;
  metricLabel: string;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  targetScope: string; // 'TEAM' or memberKey
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
  impactScore: number;
  priorityScore: number;
}

export interface ZoneCluster {
  zoneLabel: string;
  count: number;
  isolatedCount: number;
  preObjectiveCount: number;
  topVictim: string;
  avgMinute: number;
}
