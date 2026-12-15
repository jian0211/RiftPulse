import type {
  DeathDamageSource,
  DeathEvent,
  MapChampionSnapshot,
  MapMicroEvent,
  MapWardPin,
  MissedOpportunityEvent,
  ObjectiveVisionWindow,
  Role,
} from '../../../shared/model/index.ts';

export const STORY_OBJ_LABELS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  string
> = {
  VOID_GRUB: '공허 유충',
  DRAGON: '드래곤',
  RIFT_HERALD: '협곡의 전령',
  BARON_NASHOR: '바론 내셔',
};

export const STORY_OBJECTIVE_COORDS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  { x: number; y: number; label: string }
> = {
  VOID_GRUB: { x: 4950, y: 10350, label: '공허 유충 둥지' },
  RIFT_HERALD: { x: 4980, y: 10420, label: '협곡의 전령 둥지' },
  BARON_NASHOR: { x: 5007, y: 10471, label: '바론 둥지' },
  DRAGON: { x: 9866, y: 4414, label: '드래곤 둥지' },
};

export const DEFAULT_ROLE_COORDS: Record<Role, { x: number; y: number }> = {
  TOP: { x: 2600, y: 12100 },
  JUG: { x: 5200, y: 7400 },
  MID: { x: 7400, y: 7400 },
  ADC: { x: 12000, y: 2700 },
  SUP: { x: 11200, y: 3400 },
};

export function formatStoryClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface RichStoryBeat {
  id: string;
  kind: 'objective' | 'death';
  timestampSec: number;
  minute: number;
  clock: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: 'lime' | 'warn' | 'danger';
  x: number;
  y: number;
  zoom: number;
  isSpotlight: boolean;
  spotlightReason?: string;
  hasEstimatedPositions?: boolean;
  objective?: ObjectiveVisionWindow;
  death?: DeathEvent;
  wardPins: MapWardPin[];
  championSnapshots: MapChampionSnapshot[];
  microEvents: MapMicroEvent[];
  deathRecap?: DeathDamageSource[];
  highlightChampionName?: string | null;
  relatedMissed?: MissedOpportunityEvent | null;
  isNearThrowPoint?: boolean;
}

export interface StoryBeatFactSheet {
  triggerFact: string;
  objectiveCallFact: string;
  visionTimingFact: string;
  combatPowerFact: string;
  goldAtMoment: number;
  goldSwing2m: number;
  observedBullets: Array<{ timestamp: string; timestampSec: number; text: string }>;
  unobservableNote: string;
}
