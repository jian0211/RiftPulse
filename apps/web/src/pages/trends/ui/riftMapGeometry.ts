import type {
  DeathEvent,
  MapChampionSnapshot,
  MapMicroEvent,
  MapWardPin,
  ObjectiveVisionWindow,
} from '../../../shared/model/index.ts';

// Official Riot Match-V5 Summoner's Rift coordinate domain (1:1 parity with Data Dragon map11.png)
const RIFT_MIN_X = -120;
const RIFT_MAX_X = 14870;
const RIFT_MIN_Y = -120;
const RIFT_MAX_Y = 14980;

// Official Riot coordinate landmarks for objective pits
export const OBJECTIVE_COORDS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  { x: number; y: number; label: string }
> = {
  VOID_GRUB: { x: 4950, y: 10350, label: '공허 유충 둥지' },
  RIFT_HERALD: { x: 4980, y: 10420, label: '협곡의 전령 둥지' },
  BARON_NASHOR: { x: 5007, y: 10471, label: '바론 둥지' },
  DRAGON: { x: 9866, y: 4414, label: '드래곤 둥지' },
};

export interface RiftFocusTarget {
  x: number;
  y: number;
  zoom?: number;
  clock?: string;
  title?: string;
  subtitle?: string;
  badge?: string;
  tone?: 'lime' | 'warn' | 'danger';
}

export interface RiftRoutePoint {
  id: string;
  x: number;
  y: number;
  clock?: string;
  label?: string;
  tone?: 'lime' | 'warn' | 'danger';
}

export interface RiftCameraMapProps {
  ddragonVersion?: string;
  focusTarget?: RiftFocusTarget | null;
  deathEvents?: DeathEvent[];
  objectiveWindows?: ObjectiveVisionWindow[];
  routePoints?: RiftRoutePoint[];
  activeRouteIndex?: number;
  selectedDeathId?: string | null;
  onSelectDeath?: (id: string) => void;
  onSelectRoutePoint?: (index: number) => void;
  defaultShowHeatmap?: boolean;
  defaultShowRoute?: boolean;
  compact?: boolean;
  className?: string;
  stageMode?: boolean;
  wardPins?: MapWardPin[];
  championSnapshots?: MapChampionSnapshot[];
  highlightChampionName?: string | null;
  showRouteOverride?: boolean;
  showHeatmapOverride?: boolean;
  showWardsOverride?: boolean;
  showChampionsOverride?: boolean;
  tacticalDimOverride?: boolean;
  spotlightMode?: boolean;
  movementProgress?: number;
  microEvents?: MapMicroEvent[];
  liveClockSec?: number | null;
}

export function projectRiftCoord(x: number, y: number): { xPct: number; yPct: number } {
  const normX = Math.max(0, Math.min(1, (x - RIFT_MIN_X) / (RIFT_MAX_X - RIFT_MIN_X)));
  const normY = Math.max(0, Math.min(1, (y - RIFT_MIN_Y) / (RIFT_MAX_Y - RIFT_MIN_Y)));
  return {
    xPct: normX * 100,
    yPct: (1 - normY) * 100,
  };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function toneHex(tone?: 'lime' | 'warn' | 'danger'): string {
  if (tone === 'danger') return '#FB7185';
  if (tone === 'warn') return '#FACC15';
  return '#84CC16';
}

function sampleFromWaypointTrack(
  wps: NonNullable<MapChampionSnapshot['waypoints']>,
  liveClockSec: number
): { x: number; y: number } | null {
  const first = wps[0];
  const last = wps[wps.length - 1];
  if (!first || !last) return null;
  if (liveClockSec <= first.tSec) return { x: first.x, y: first.y };
  if (liveClockSec >= last.tSec) return { x: last.x, y: last.y };
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i];
    const b = wps[i + 1];
    if (a && b && liveClockSec >= a.tSec && liveClockSec <= b.tSec) {
      const span = Math.max(0.001, b.tSec - a.tSec);
      const t = (liveClockSec - a.tSec) / span;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      };
    }
  }
  return null;
}

export function sampleWaypointsAt(
  snap: MapChampionSnapshot,
  liveClockSec?: number | null,
  fallbackProgress?: number
): { x: number; y: number } {
  if (snap.waypoints && snap.waypoints.length >= 2 && typeof liveClockSec === 'number') {
    const sampled = sampleFromWaypointTrack(snap.waypoints, liveClockSec);
    if (sampled) return sampled;
  }
  if (typeof fallbackProgress !== 'number') return { x: snap.x, y: snap.y };
  const p = clamp(fallbackProgress, 0, 1);
  if (p < 0.5 && typeof snap.prevX === 'number' && typeof snap.prevY === 'number') {
    const t = p / 0.5;
    return {
      x: snap.prevX + (snap.x - snap.prevX) * t,
      y: snap.prevY + (snap.y - snap.prevY) * t,
    };
  }
  if (p > 0.5 && typeof snap.nextX === 'number' && typeof snap.nextY === 'number') {
    const t = (p - 0.5) / 0.5;
    return {
      x: snap.x + (snap.nextX - snap.x) * t,
      y: snap.y + (snap.nextY - snap.y) * t,
    };
  }
  return { x: snap.x, y: snap.y };
}

function buildSmoothSvgPath(pts: { xPct: number; yPct: number }[]): string {
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (pts.length < 2 || !first || !last) return '';
  let d = `M ${first.xPct.toFixed(2)},${first.yPct.toFixed(2)}`;
  if (pts.length === 2) {
    return `${d} L ${last.xPct.toFixed(2)},${last.yPct.toFixed(2)}`;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const curr = pts[i];
    const next = pts[i + 1];
    if (!curr || !next) continue;
    const midX = ((curr.xPct + next.xPct) / 2).toFixed(2);
    const midY = ((curr.yPct + next.yPct) / 2).toFixed(2);
    d += ` Q ${curr.xPct.toFixed(2)},${curr.yPct.toFixed(2)} ${midX},${midY}`;
  }
  d += ` L ${last.xPct.toFixed(2)},${last.yPct.toFixed(2)}`;
  return d;
}

export function buildRouteSvgPath(
  showRoute: boolean,
  routePoints: RiftRoutePoint[],
  activeRouteIndex: number
): string {
  if (!showRoute || routePoints.length < 2) return '';
  const limit =
    activeRouteIndex >= 0 ? Math.min(routePoints.length, activeRouteIndex + 1) : routePoints.length;
  const pts = routePoints.slice(0, Math.max(2, limit)).map((pt) => projectRiftCoord(pt.x, pt.y));
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (pts.length < 2 || !first || !last) return '';
  let d = `M ${first.xPct.toFixed(2)},${first.yPct.toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    if (!prev || !curr) continue;
    const midX = ((prev.xPct + curr.xPct) / 2).toFixed(2);
    const midY = ((prev.yPct + curr.yPct) / 2).toFixed(2);
    d += ` Q ${prev.xPct.toFixed(2)},${prev.yPct.toFixed(2)} ${midX},${midY}`;
  }
  d += ` T ${last.xPct.toFixed(2)},${last.yPct.toFixed(2)}`;
  return d;
}

export function getWardItemId(wardType?: string): string {
  const t = (wardType || '').toUpperCase();
  if (t.includes('CONTROL') || t.includes('VISION')) return '2055';
  if (t.includes('BLUE')) return '3363';
  return '3340';
}

export function getWardLabel(wardType?: string): string {
  const t = (wardType || '').toUpperCase();
  if (t.includes('CONTROL') || t.includes('VISION')) return '제어 와드';
  if (t.includes('BLUE')) return '망원형 개조 와드';
  if (t.includes('SIGHT')) return '시야 와드';
  return '투명 와드';
}

export interface ChampionTrailRenderData {
  startPct: { xPct: number; yPct: number };
  fullPathD: string;
  tailPathD: string;
}

function buildRawTrack(
  snap: MapChampionSnapshot,
  liveClockSec: number | null
): { tSec: number; x: number; y: number }[] {
  if (snap.waypoints && snap.waypoints.length >= 2) {
    return snap.waypoints;
  }
  const baseSec = liveClockSec ?? 0;
  const track: { tSec: number; x: number; y: number }[] = [];
  if (typeof snap.prevX === 'number' && typeof snap.prevY === 'number') {
    track.push({ tSec: baseSec - 30, x: snap.prevX, y: snap.prevY });
  }
  track.push({ tSec: baseSec, x: snap.x, y: snap.y });
  if (typeof snap.nextX === 'number' && typeof snap.nextY === 'number') {
    track.push({ tSec: baseSec + 30, x: snap.nextX, y: snap.nextY });
  }
  return track;
}

function computeTrackDistance(track: { x: number; y: number }[]): number {
  let totalDist = 0;
  for (let i = 1; i < track.length; i++) {
    const prev = track[i - 1];
    const curr = track[i];
    if (prev && curr) {
      totalDist += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }
  }
  return totalDist;
}

function buildTailPoints(
  snap: MapChampionSnapshot,
  startPct: { xPct: number; yPct: number },
  liveClockSec: number | null,
  movementProgress?: number
): { xPct: number; yPct: number }[] {
  const currWorld = sampleWaypointsAt(snap, liveClockSec, movementProgress);
  if (!snap.waypoints || snap.waypoints.length < 2 || typeof liveClockSec !== 'number') {
    return [startPct, projectRiftCoord(currWorld.x, currWorld.y)];
  }
  const tailStartSec = liveClockSec - 16;
  const tailStartWorld = sampleWaypointsAt(snap, tailStartSec, movementProgress);
  const tailPts: { xPct: number; yPct: number }[] = [
    projectRiftCoord(tailStartWorld.x, tailStartWorld.y),
  ];
  for (const wp of snap.waypoints) {
    if (wp.tSec > tailStartSec && wp.tSec < liveClockSec) {
      tailPts.push(projectRiftCoord(wp.x, wp.y));
    }
  }
  tailPts.push(projectRiftCoord(currWorld.x, currWorld.y));
  return tailPts;
}

export function buildChampionTrail(
  snap: MapChampionSnapshot,
  liveClockSec: number | null,
  movementProgress?: number
): ChampionTrailRenderData | null {
  const rawTrack = buildRawTrack(snap, liveClockSec);
  if (rawTrack.length < 2 || computeTrackDistance(rawTrack) < 600) {
    return null;
  }
  const projectedAll = rawTrack.map((p) => projectRiftCoord(p.x, p.y));
  const startPct = projectedAll[0];
  if (!startPct) return null;

  const tailPts = buildTailPoints(snap, startPct, liveClockSec, movementProgress);
  return {
    startPct,
    fullPathD: buildSmoothSvgPath(projectedAll),
    tailPathD: buildSmoothSvgPath(tailPts),
  };
}
