import { ROLE_LABELS, ROLES, type Role } from '../../../shared/model/index.ts';
import type {
  Point2D,
  RawWardType,
  VisionFrameSnapshot,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionSide,
} from './visionCoreTypes.ts';

/** Team fountain respawn coordinates in Riot 15000x15000 world space */
export const FOUNTAIN_COORDS: Record<VisionSide, Point2D> = {
  BLUE: { x: 420, y: 420 },
  RED: { x: 14320, y: 14360 },
};

// Standard League of Legends Base Respawn Wait (BRW) by champion level (1..18)
const BASE_RESPAWN_WAIT_BY_LEVEL = [
  6, 6, 8, 8, 10, 12, 16, 21, 26, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50, 52.5,
];

/** Estimates League of Legends respawn timer (seconds) from champion level & game clock */
export function estimateRespawnDurationSec(level: number, deathSec: number): number {
  const safeLvl = Math.max(1, Math.min(18, Math.round(level || 1)));
  const brw = BASE_RESPAWN_WAIT_BY_LEVEL[safeLvl - 1] ?? 12;
  // Time increase factor starts at 15:00 (900s), ramping smoothly up to +50%
  const tif = deathSec > 900 ? Math.min(0.5, ((deathSec - 900) / 30) * 0.00425) : 0;
  return Math.round(Math.max(6, Math.min(68, brw * (1 + tif))));
}

const CORE_WARD_TYPES = new Set(['CONTROL_WARD', 'VISION_WARD', 'SIGHT_WARD', 'YELLOW_TRINKET']);

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function normalizeWardType(raw?: string): RawWardType {
  const upper = String(raw || 'UNDEFINED').toUpperCase();
  if (upper === 'VISION_WARD') return 'CONTROL_WARD';
  return upper;
}

export function isCoreWardType(raw?: string): boolean {
  return CORE_WARD_TYPES.has(normalizeWardType(raw));
}

export function getWardKoreanLabel(raw?: string): string {
  const t = normalizeWardType(raw);
  if (t === 'CONTROL_WARD') return '제어 와드';
  if (t === 'SIGHT_WARD') return '시야 와드';
  if (t === 'YELLOW_TRINKET') return '투명 와드';
  if (t === 'BLUE_TRINKET') return '망원형 와드 (필터 제외)';
  if (t === 'TEEMO_MUSHROOM') return '함정 오브젝트 (필터 제외)';
  return '기타 와드';
}

export function getDefaultWardDurationSec(wardType: RawWardType, placedSec: number): number {
  const t = normalizeWardType(wardType);
  if (t === 'CONTROL_WARD') return 240; // Visual uptime ring reference; persists until destroyed/replaced
  if (t === 'SIGHT_WARD') return 150;
  if (t === 'YELLOW_TRINKET') {
    // Scales 90s..120s over game time
    const mins = Math.min(18, placedSec / 60);
    return Math.round(90 + (mins / 18) * 30);
  }
  return 90;
}

export function getObjectiveLabel(type: VisionObjectiveEvent['objectiveType']): string {
  if (type === 'BARON_NASHOR') return '바론 내셔';
  if (type === 'DRAGON') return '드래곤';
  if (type === 'RIFT_HERALD') return '협곡의 전령';
  return '공허 유충';
}

export function mapMonsterType(raw?: string): VisionObjectiveEvent['objectiveType'] | null {
  const m = String(raw || '').toUpperCase();
  if (m === 'BARON_NASHOR') return 'BARON_NASHOR';
  if (m === 'DRAGON') return 'DRAGON';
  if (m === 'RIFTHERALD' || m === 'RIFT_HERALD') return 'RIFT_HERALD';
  if (m === 'HORDE' || m === 'VOID_GRUB') return 'VOID_GRUB';
  return null;
}

export function buildDefaultParticipants(meta?: VisionParticipantMeta[]): VisionParticipantMeta[] {
  if (meta && meta.length >= 10) return meta;
  const list: VisionParticipantMeta[] = [];
  for (let pid = 1; pid <= 10; pid += 1) {
    const team: VisionSide = pid <= 5 ? 'BLUE' : 'RED';
    const role: Role = ROLES[(pid - 1) % 5] ?? 'MID';
    list.push({
      participantId: pid,
      team,
      role,
      championName: `${team === 'BLUE' ? 'Blue' : 'Red'}_${role}`,
      displayName: `${team === 'BLUE' ? '블루' : '레드'} ${ROLE_LABELS[role]}`,
    });
  }
  return list;
}

function interpolatePairPosition(
  a: VisionFrameSnapshot,
  b: VisionFrameSnapshot,
  participantId: number,
  sec: number
): Point2D | null {
  const pa = a.participants[participantId];
  const pb = b.participants[participantId];
  if (!pa && !pb) return null;
  if (!pa && pb) return { x: pb.x, y: pb.y };
  if (pa && !pb) return { x: pa.x, y: pa.y };
  if (!pa || !pb) return null;
  const span = Math.max(1, b.timestampSec - a.timestampSec);
  const t = (sec - a.timestampSec) / span;
  return {
    x: Math.round(pa.x + (pb.x - pa.x) * t),
    y: Math.round(pa.y + (pb.y - pa.y) * t),
  };
}

/** Smoothly interpolates a participant's 15000x15000 position at any second from minute frames */
export function interpolateParticipantPosition(
  frames: VisionFrameSnapshot[],
  participantId: number,
  sec: number
): Point2D | null {
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (!first || !last) return null;

  if (sec <= first.timestampSec) {
    const p = first.participants[participantId];
    return p ? { x: p.x, y: p.y } : null;
  }
  if (sec >= last.timestampSec) {
    const p = last.participants[participantId];
    return p ? { x: p.x, y: p.y } : null;
  }

  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (a && b && sec >= a.timestampSec && sec <= b.timestampSec) {
      return interpolatePairPosition(a, b, participantId, sec);
    }
  }
  return null;
}

export function interpolateGoldDiffAt(frames: VisionFrameSnapshot[], sec: number): number {
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (!first || !last) return 0;
  if (sec <= first.timestampSec) return first.goldDiff;
  if (sec >= last.timestampSec) return last.goldDiff;
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (a && b && sec >= a.timestampSec && sec <= b.timestampSec) {
      const t = (sec - a.timestampSec) / Math.max(1, b.timestampSec - a.timestampSec);
      return Math.round(a.goldDiff + (b.goldDiff - a.goldDiff) * t);
    }
  }
  return last.goldDiff;
}
