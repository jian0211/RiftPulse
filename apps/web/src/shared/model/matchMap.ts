import type { Role } from './roster.ts';

export interface MapWardPin {
  x: number;
  y: number;
  team: 'ally' | 'enemy';
  action: 'placed' | 'cleared';
  wardType?: string;
  actorName?: string;
  championName?: string;
  timestampSec: number;
}

interface ChampionWaypoint {
  tSec: number;
  x: number;
  y: number;
  action?: 'start' | 'ward' | 'kill' | 'assist' | 'death' | 'objective' | 'turret' | 'end';
}

export interface MapChampionSnapshot {
  role: Role;
  championName: string;
  displayName: string;
  isAlly: boolean;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  nextX?: number;
  nextY?: number;
  waypoints?: ChampionWaypoint[];
  currentGold?: number;
  level?: number;
  completedItemIds?: number[];
}

export interface DeathDamageSource {
  attackerChampion: string;
  attackerName?: string;
  spellName?: string;
  physicalDamage: number;
  magicDamage: number;
  trueDamage: number;
  totalDamage: number;
}

export interface MapMicroEvent {
  timestampSec: number;
  type: 'ward_placed' | 'ward_cleared' | 'kill' | 'objective' | 'turret';
  team: 'ally' | 'enemy';
  x: number;
  y: number;
  label: string;
  actorChampion?: string;
  targetChampion?: string;
  wardType?: string;
}

export interface DeathEvent {
  id: string;
  timestampSec: number;
  victimMemberKey: string | null;
  victimRole: Role;
  victimName: string;
  championName: string;
  killerChampion?: string;
  unspentGoldAtDeath?: number;
  x: number;
  y: number;
  zoneLabel: string;
  isIsolated: boolean;
  nearObjective: boolean;
  objectiveType?: 'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR';
  deathQuality?: 'value' | 'costly' | 'neutral';
  tradeSummary?: string;
  wardPins?: MapWardPin[];
  championSnapshots?: MapChampionSnapshot[];
  deathRecap?: DeathDamageSource[];
  microEvents?: MapMicroEvent[];
}

type ObjectiveOutcomeCategory =
  | 'VISION_CLEAN_TAKE'
  | 'NUMBERS_PICK_CONVERT'
  | 'CROSSMAP_UNCONTESTED'
  | 'TEAMFIGHT_WIN_TAKE'
  | 'CLUTCH_STEAL'
  | 'PRE_OBJ_PICK_LOSS'
  | 'BLIND_LATE_CONCEDE'
  | 'TEAMFIGHT_LOST'
  | 'CROSSMAP_TRADED'
  | 'SETUP_HESITATION_STEAL';

type ObjectiveAftermathRating =
  'snowball' | 'clean_reset' | 'overchase_throw' | 'damage_control' | 'wipe_collapse';

interface ObjectivePlayerDetails {
  wardContributors: string[];
  zeroWardAllies: string[];
  allyNearNames: string[];
  allyFarNotes: string[];
  wavePushSummary: string;
  unspentGoldHolders: string[];
  prePickActors: string[];
  aftermathActors: string[];
}

export interface ObjectiveVisionWindow {
  timestampSec: number;
  objectiveType: 'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR';
  securedByUs: boolean;
  allyWardsPlaced60s: number;
  allyWardsCleared60s: number;
  enemyWardsPlaced60s: number;
  monsterCount?: number;
  allySecuredCount?: number;
  outcomeCategory?: ObjectiveOutcomeCategory;
  outcomeLabel?: string;
  allyNearCount?: number;
  enemyNearCount?: number;
  preKillsForUs?: number;
  preKillsForEnemy?: number;
  afterKillsForUs?: number;
  afterKillsForEnemy?: number;
  afterTurretsTaken?: number;
  aftermathRating?: ObjectiveAftermathRating;
  aftermathLabel?: string;
  setupPhase?: {
    status: 'advantage' | 'contested' | 'blind';
    label: string;
    summary: string;
  };
  convergencePhase?: {
    status: 'advantage' | 'even' | 'disadvantage';
    label: string;
    summary: string;
  };
  executionPhase?: {
    status: 'success' | 'fail';
    label: string;
    summary: string;
  };
  aftermathPhase?: {
    rating: ObjectiveAftermathRating;
    label: string;
    summary: string;
  };
  playerDetails?: ObjectivePlayerDetails;
  wardPins?: MapWardPin[];
  championSnapshots?: MapChampionSnapshot[];
  microEvents?: MapMicroEvent[];
}
