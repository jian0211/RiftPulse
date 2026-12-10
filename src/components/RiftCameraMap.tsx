import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Eye,
  Flame,
  Maximize2,
  Route,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DeathEvent,
  MapChampionSnapshot,
  MapMicroEvent,
  MapWardPin,
  ObjectiveVisionWindow,
} from '../types/analytics';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
import { normalizeDdragonChampionId } from './ChampionAvatar';

// Official Riot Match-V5 Summoner's Rift coordinate domain (1:1 parity with Data Dragon map11.png)
export const RIFT_MIN_X = -120;
export const RIFT_MAX_X = 14870;
export const RIFT_MIN_Y = -120;
export const RIFT_MAX_Y = 14980;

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

export function projectRiftCoord(x: number, y: number): { xPct: number; yPct: number } {
  const normX = Math.max(0, Math.min(1, (x - RIFT_MIN_X) / (RIFT_MAX_X - RIFT_MIN_X)));
  const normY = Math.max(0, Math.min(1, (y - RIFT_MIN_Y) / (RIFT_MAX_Y - RIFT_MIN_Y)));
  return {
    xPct: normX * 100,
    yPct: (1 - normY) * 100,
  };
}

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

interface RiftCameraMapProps {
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
  // Enhanced Full-Stage & Live Telemetry Props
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
  movementProgress?: number; // 0..1 (0=prev, 0.65=curr, 1=next)
  microEvents?: MapMicroEvent[];
  liveClockSec?: number | null;
}

const FALLBACK_LOCAL_MAP = `${import.meta.env.BASE_URL}src/assets/images/summoners_rift_tactical_map_1796805249840.jpg`;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function toneHex(tone?: 'lime' | 'warn' | 'danger'): string {
  if (tone === 'danger') return '#FB7185';
  if (tone === 'warn') return '#FACC15';
  return '#84CC16';
}

function sampleWaypointsAt(
  snap: MapChampionSnapshot,
  liveClockSec?: number | null,
  fallbackProgress?: number
): { x: number; y: number } {
  const wps = snap.waypoints;
  if (wps && wps.length >= 2 && typeof liveClockSec === 'number') {
    if (liveClockSec <= wps[0].tSec) return { x: wps[0].x, y: wps[0].y };
    const last = wps[wps.length - 1];
    if (liveClockSec >= last.tSec) return { x: last.x, y: last.y };
    for (let i = 0; i < wps.length - 1; i++) {
      const a = wps[i];
      const b = wps[i + 1];
      if (liveClockSec >= a.tSec && liveClockSec <= b.tSec) {
        const span = Math.max(0.001, b.tSec - a.tSec);
        const t = (liveClockSec - a.tSec) / span;
        return {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        };
      }
    }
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
  if (pts.length < 2) return '';
  let d = `M ${pts[0].xPct.toFixed(2)},${pts[0].yPct.toFixed(2)}`;
  if (pts.length === 2) {
    return `${d} L ${pts[1].xPct.toFixed(2)},${pts[1].yPct.toFixed(2)}`;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const curr = pts[i];
    const next = pts[i + 1];
    const midX = ((curr.xPct + next.xPct) / 2).toFixed(2);
    const midY = ((curr.yPct + next.yPct) / 2).toFixed(2);
    d += ` Q ${curr.xPct.toFixed(2)},${curr.yPct.toFixed(2)} ${midX},${midY}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.xPct.toFixed(2)},${last.yPct.toFixed(2)}`;
  return d;
}

export function getWardItemId(wardType?: string): string {
  const t = (wardType || '').toUpperCase();
  if (t.includes('CONTROL') || t.includes('VISION')) return '2055';
  if (t.includes('BLUE')) return '3363';
  return '3340';
}

function getWardLabel(wardType?: string): string {
  const t = (wardType || '').toUpperCase();
  if (t.includes('CONTROL') || t.includes('VISION')) return '제어 와드';
  if (t.includes('BLUE')) return '망원형 개조 와드';
  if (t.includes('SIGHT')) return '시야 와드';
  return '투명 와드';
}

export const RiftCameraMap: React.FC<RiftCameraMapProps> = ({
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  focusTarget = null,
  deathEvents = [],
  objectiveWindows = [],
  routePoints = [],
  activeRouteIndex = -1,
  selectedDeathId = null,
  onSelectDeath,
  onSelectRoutePoint,
  defaultShowHeatmap = false,
  defaultShowRoute = true,
  compact = false,
  className = '',
  stageMode = false,
  wardPins = [],
  championSnapshots = [],
  highlightChampionName = null,
  showRouteOverride,
  showHeatmapOverride,
  showWardsOverride,
  showChampionsOverride,
  tacticalDimOverride,
  spotlightMode = false,
  movementProgress,
  microEvents = [],
  liveClockSec = null,
}) => {
  const [imgStage, setImgStage] = useState<'official' | 'local' | 'svg'>('official');
  const [tacticalDimState, setTacticalDim] = useState(true);
  const [showHeatmapState, setShowHeatmap] = useState(defaultShowHeatmap);
  const [showRouteState, setShowRoute] = useState(defaultShowRoute);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [manualPan, setManualPan] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const tacticalDim = tacticalDimOverride ?? tacticalDimState;
  const showHeatmap = showHeatmapOverride ?? showHeatmapState;
  const showRoute = showRouteOverride ?? showRouteState;
  const showWards = showWardsOverride ?? true;
  const showChampions = showChampionsOverride ?? true;

  // Reset manual camera overrides whenever external focusTarget changes (e.g., scroll/timeline click)
  useEffect(() => {
    setManualZoom(null);
    setManualPan(null);
  }, [focusTarget?.x, focusTarget?.y, focusTarget?.zoom, focusTarget?.title]);

  const mapSrc =
    imgStage === 'official'
      ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/map/map11.png`
      : FALLBACK_LOCAL_MAP;

  const zoom = manualZoom ?? (focusTarget ? focusTarget.zoom ?? 2.15 : 1);

  const cameraShift = useMemo(() => {
    if (zoom <= 1.01) return { tx: 0, ty: 0 };
    const maxShift = ((zoom - 1) / (2 * zoom)) * 100;
    if (manualPan) {
      return {
        tx: clamp(manualPan.x, -maxShift, maxShift),
        ty: clamp(manualPan.y, -maxShift, maxShift),
      };
    }
    if (!focusTarget) return { tx: 0, ty: 0 };
    const { xPct, yPct } = projectRiftCoord(focusTarget.x, focusTarget.y);
    return {
      tx: clamp(50 - xPct, -maxShift, maxShift),
      ty: clamp(50 - yPct, -maxShift, maxShift),
    };
  }, [zoom, focusTarget, manualPan]);

  const invScale = 1 / Math.max(1, zoom * 0.72 + 0.28);

  // Build SVG smooth polyline/curve path for chronological storytelling route
  const routeSvgPath = useMemo(() => {
    if (!showRoute || routePoints.length < 2) return '';
    const limit =
      activeRouteIndex >= 0 ? Math.min(routePoints.length, activeRouteIndex + 1) : routePoints.length;
    const pts = routePoints.slice(0, Math.max(2, limit)).map((pt) => projectRiftCoord(pt.x, pt.y));
    if (pts.length < 2) return '';
    let d = `M ${pts[0].xPct.toFixed(2)},${pts[0].yPct.toFixed(2)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const midX = ((prev.xPct + curr.xPct) / 2).toFixed(2);
      const midY = ((prev.yPct + curr.yPct) / 2).toFixed(2);
      d += ` Q ${prev.xPct.toFixed(2)},${prev.yPct.toFixed(2)} ${midX},${midY}`;
    }
    const last = pts[pts.length - 1];
    d += ` T ${last.xPct.toFixed(2)},${last.yPct.toFixed(2)}`;
    return d;
  }, [showRoute, routePoints, activeRouteIndex]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1.05) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: cameraShift.tx,
      origY: cameraShift.ty,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragRef.current.startX) / rect.width) * (100 / zoom);
    const dyPct = ((e.clientY - dragRef.current.startY) / rect.height) * (100 / zoom);
    setManualPan({
      x: dragRef.current.origX + dxPct,
      y: dragRef.current.origY + dyPct,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  };

  const focusProjected = focusTarget ? projectRiftCoord(focusTarget.x, focusTarget.y) : null;

  return (
    <div
      className={
        stageMode
          ? `relative w-full h-full bg-[#09120D] overflow-hidden flex items-center justify-center ${className}`
          : `rp-anchor p-2.5 sm:p-3 space-y-2.5 ${className}`
      }
    >
      {/* Optical Bezel Top Control Bar (hidden in full-bleed stageMode) */}
      {!stageMode && (
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#84CC16] shrink-0" />
          <span className="font-mono text-[11px] font-bold tracking-wide text-[#F7FAF7] truncate">
            SUMMONER&apos;S RIFT · LIVE CAMERA
          </span>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#84CC16] tabular-nums shrink-0">
            {zoom.toFixed(1)}x
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Layer Toggles */}
          {routePoints.length > 1 && (
            <button
              type="button"
              onClick={() => setShowRoute((v) => !v)}
              title="시간순 이동 동선 표시"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                showRoute
                  ? 'bg-[#84CC16] text-[#121A14]'
                  : 'bg-[#1B2F22] text-[#A3B8A9] hover:text-white border border-[#2A4534]'
              }`}
            >
              <Route className="w-3 h-3" />
              <span>동선</span>
            </button>
          )}

          {deathEvents.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHeatmap((v) => !v)}
              title="등고선 히트맵 오버레이"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                showHeatmap
                  ? 'bg-[#84CC16] text-[#121A14]'
                  : 'bg-[#1B2F22] text-[#A3B8A9] hover:text-white border border-[#2A4534]'
              }`}
            >
              <Flame className="w-3 h-3" />
              <span>히트맵</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTacticalDim((v) => !v)}
            title="원본 맵 / 전술 대비 모드 전환"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1B2F22] hover:bg-[#243D2D] text-[#D9F99D] border border-[#2A4534] transition-colors cursor-pointer"
          >
            <Eye className="w-3 h-3" />
            <span>{tacticalDim ? '전술 대비' : '원본 맵'}</span>
          </button>

          {/* Zoom Controls */}
          <div className="inline-flex items-center rounded-full bg-[#1B2F22] border border-[#2A4534] p-0.5">
            <button
              type="button"
              onClick={() => setManualZoom(clamp(zoom - 0.45, 1, 3.0))}
              aria-label="축소"
              className="p-1 text-[#A3B8A9] hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setManualZoom(clamp(zoom + 0.45, 1, 3.0))}
              aria-label="확대"
              className="p-1 text-[#A3B8A9] hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setManualZoom(1);
                setManualPan({ x: 0, y: 0 });
              }}
              aria-label="전체 보기"
              title="1.0x 전체 맵으로 리셋"
              className="p-1 text-[#A3B8A9] hover:text-[#84CC16] cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Main Optical Viewport (Real Official Summoner's Rift + Pan/Zoom Camera) */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={
          stageMode
            ? `relative aspect-square w-full h-full mx-auto rounded-2xl overflow-hidden border border-[#243B2D] bg-[#0C1510] shadow-inner select-none ${
                zoom > 1.05 ? 'cursor-grab active:cursor-grabbing' : ''
              }`
            : `relative aspect-square w-full mx-auto rounded-2xl overflow-hidden border border-[#2A4534] bg-[#0C1510] select-none ${
                zoom > 1.05 ? 'cursor-grab active:cursor-grabbing' : ''
              } ${compact ? 'max-w-[380px]' : 'max-w-[540px]'}`
        }
      >
        {/* Transforming Camera Stage */}
        <div
          className="relative w-full h-full will-change-transform"
          style={{
            transform: `scale(${zoom}) translate(${cameraShift.tx}%, ${cameraShift.ty}%)`,
            transition: dragRef.current ? 'none' : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            transformOrigin: 'center center',
          }}
        >
          {/* Official Summoner's Rift Base Layer */}
          {imgStage !== 'svg' ? (
            <img
              src={mapSrc}
              alt="소환사의 협곡 공식 전술 맵"
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => {
                setImgStage((prev) => (prev === 'official' ? 'local' : 'svg'));
              }}
              className="w-full h-full object-cover block"
              style={{
                filter: tacticalDim
                  ? 'brightness(0.76) contrast(1.12) saturate(0.84)'
                  : 'brightness(0.98) contrast(1.04)',
                transition: 'filter 250ms ease',
              }}
            />
          ) : (
            <svg viewBox="0 0 100 100" className="w-full h-full block">
              <rect width="100" height="100" fill="#101D16" />
              <line x1="10" y1="90" x2="90" y2="10" stroke="#243C2E" strokeWidth="3" />
              <line x1="14" y1="14" x2="86" y2="86" stroke="#1E3A3A" strokeWidth="6" />
            </svg>
          )}

          {/* Subtle Coordinate Grid Overlay in Tactical Dim Mode */}
          {tacticalDim && (
            <div
              className="absolute inset-0 pointer-events-none opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(132,204,22,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(132,204,22,0.22) 1px, transparent 1px)',
                backgroundSize: '12.5% 12.5%',
              }}
            />
          )}

          {/* Unified Exact-Coordinate SVG Telemetry Layer (0..100 matches Riot X/Y) */}
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full"
            role="img"
            aria-label="소환사의 협곡 텔레메트리 오버레이"
          >
            <defs>
              <radialGradient id="rp-heat-danger" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.65" />
                <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#84CC16" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="rp-heat-warn" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.52" />
                <stop offset="65%" stopColor="#84CC16" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#84CC16" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="rp-heat-value" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#84CC16" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#84CC16" stopOpacity="0" />
              </radialGradient>
              <marker
                id="rp-arrow-ally"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="4.5"
                markerHeight="4.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#84CC16" fillOpacity="0.85" />
              </marker>
              <marker
                id="rp-arrow-enemy"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="4.5"
                markerHeight="4.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#FB7185" fillOpacity="0.85" />
              </marker>
            </defs>

            {/* Layer 1: Concentric WeatherSwim-Style Heatmap Zones */}
            {showHeatmap &&
              deathEvents.map((ev) => {
                const { xPct, yPct } = projectRiftCoord(ev.x, ev.y);
                const grad =
                  ev.deathQuality === 'value'
                    ? 'url(#rp-heat-value)'
                    : ev.nearObjective
                      ? 'url(#rp-heat-danger)'
                      : 'url(#rp-heat-warn)';
                const ringColor =
                  ev.deathQuality === 'value'
                    ? '#84CC16'
                    : ev.nearObjective
                      ? '#FB7185'
                      : '#FACC15';
                return (
                  <g key={`heat-${ev.id}`} pointerEvents="none">
                    <circle cx={xPct} cy={yPct} r={11.5 * invScale} fill={grad} />
                    <circle
                      cx={xPct}
                      cy={yPct}
                      r={6.4 * invScale}
                      fill="none"
                      stroke={ringColor}
                      strokeOpacity="0.42"
                      strokeWidth={0.35 * invScale}
                      strokeDasharray={`${1.2 * invScale} ${1.0 * invScale}`}
                    />
                  </g>
                );
              })}

            {/* Layer 2: Chronological Storytelling Route (Animated Lime Beam) */}
            {showRoute && routeSvgPath && (
              <g pointerEvents="none">
                <path
                  d={routeSvgPath}
                  fill="none"
                  stroke="#132118"
                  strokeOpacity="0.65"
                  strokeWidth={2.2 * invScale}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={routeSvgPath}
                  fill="none"
                  stroke="#84CC16"
                  strokeOpacity="0.32"
                  strokeWidth={1.6 * invScale}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={routeSvgPath}
                  fill="none"
                  stroke="#BEF264"
                  strokeWidth={0.85 * invScale}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="rp-beam-fast"
                />
              </g>
            )}

            {/* Layer 3: Objective Pit Summary Markers */}
            {objectiveWindows.length > 0 &&
              (['BARON_NASHOR', 'DRAGON'] as const).map((pitKey) => {
                const pit = OBJECTIVE_COORDS[pitKey];
                const { xPct, yPct } = projectRiftCoord(pit.x, pit.y);
                return (
                  <g key={`pit-${pitKey}`} pointerEvents="none">
                    <circle
                      cx={xPct}
                      cy={yPct}
                      r={3.2 * invScale}
                      fill="#132118"
                      fillOpacity="0.65"
                      stroke="#84CC16"
                      strokeOpacity="0.45"
                      strokeWidth={0.3 * invScale}
                    />
                  </g>
                );
              })}

            {/* Layer 4: Story Route Nodes (clickable milestones, active rendered on top) */}
            {showRoute &&
              [...routePoints.map((pt, idx) => ({ pt, idx }))]
                .sort((a, b) => (a.idx === activeRouteIndex ? 1 : b.idx === activeRouteIndex ? -1 : a.idx - b.idx))
                .map(({ pt, idx }) => {
                  const { xPct, yPct } = projectRiftCoord(pt.x, pt.y);
                  const isActive = idx === activeRouteIndex;
                  const isFuture = activeRouteIndex >= 0 && idx > activeRouteIndex;
                  const fill = toneHex(pt.tone);
                  return (
                    <g
                      key={`route-node-${pt.id}`}
                      opacity={isFuture ? 0.38 : 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRoutePoint?.(idx);
                      }}
                      className={onSelectRoutePoint ? 'cursor-pointer' : undefined}
                    >
                      {isActive && (
                        <circle
                          cx={xPct}
                          cy={yPct}
                          r={5.8 * invScale}
                          fill={fill}
                          fillOpacity="0.28"
                          className="rp-pulse-ring"
                        />
                      )}
                      <circle
                        cx={xPct}
                        cy={yPct}
                        r={(isActive ? 3.3 : 2.1) * invScale}
                        fill="#132118"
                        stroke={fill}
                        strokeWidth={(isActive ? 0.95 : 0.6) * invScale}
                      />
                      <text
                        x={xPct}
                        y={yPct + 0.85 * invScale}
                        textAnchor="middle"
                        fontSize={2.2 * invScale}
                        fontWeight="700"
                        fontFamily="monospace"
                        fill="#F7FAF7"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}

            {/* Layer 5: Clickable Death Event Pins */}
            {deathEvents.map((ev) => {
              const { xPct, yPct } = projectRiftCoord(ev.x, ev.y);
              const isSelected = selectedDeathId === ev.id;
              const fillColor =
                ev.deathQuality === 'value'
                  ? '#84CC16'
                  : ev.nearObjective
                    ? '#FB7185'
                    : ev.isIsolated
                      ? '#FACC15'
                      : '#38BDF8';

              return (
                <g
                  key={ev.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDeath?.(ev.id);
                  }}
                  className={onSelectDeath ? 'cursor-pointer' : undefined}
                >
                  {isSelected && (
                    <circle
                      cx={xPct}
                      cy={yPct}
                      r={6.2 * invScale}
                      fill={fillColor}
                      fillOpacity="0.32"
                      className="rp-pulse-ring"
                    />
                  )}
                  <circle
                    cx={xPct}
                    cy={yPct}
                    r={(isSelected ? 4.4 : 3.2) * invScale}
                    fill={fillColor}
                    fillOpacity={isSelected ? 0.34 : 0.18}
                  />
                  <circle
                    cx={xPct}
                    cy={yPct}
                    r={(isSelected ? 2.1 : 1.5) * invScale}
                    fill={fillColor}
                    stroke={isSelected ? '#FFFFFF' : '#132118'}
                    strokeWidth={(isSelected ? 0.7 : 0.45) * invScale}
                  />
                </g>
              );
            })}

            {/* Layer 5.5: Actual 60s Ward Pins with Official LoL Ward Images */}
            {showWards &&
              wardPins.map((wp, wIdx) => {
                const { xPct, yPct } = projectRiftCoord(wp.x, wp.y);
                const isControl =
                  wp.wardType === 'CONTROL_WARD' || wp.wardType === 'VISION_WARD';
                const isAlly = wp.team === 'ally';
                const isCleared = wp.action === 'cleared';
                const color = isControl
                  ? '#F472B6'
                  : isAlly
                    ? '#84CC16'
                    : '#FB7185';
                const rVision = (isControl ? 7.0 : 5.6) * invScale;
                const iconR = (isControl ? 2.25 : 1.95) * invScale;
                const wardItemId = getWardItemId(wp.wardType);
                const wardClipId = `rp-ward-clip-${wIdx}-${wp.timestampSec}`;
                const wardImgHref = `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${wardItemId}.png`;
                const wardTooltip = `${isAlly ? '아군' : '상대'} ${getWardLabel(wp.wardType)} · ${
                  isCleared ? '제거' : '설치'
                }${wp.actorName ? ` (${wp.actorName})` : ''}`;

                const isFutureWard =
                  typeof liveClockSec === 'number' && wp.timestampSec > liveClockSec;

                return (
                  <g
                    key={`ward-${wp.timestampSec}-${wIdx}`}
                    opacity={isFutureWard ? 0.22 : isCleared ? 0.62 : 0.98}
                  >
                    <title>{wardTooltip}</title>
                    <defs>
                      <clipPath id={wardClipId}>
                        <circle cx={xPct} cy={yPct} r={iconR} />
                      </clipPath>
                    </defs>
                    {/* Vision aura ring for active placed wards */}
                    {!isCleared && (
                      <circle
                        cx={xPct}
                        cy={yPct}
                        r={rVision}
                        fill={color}
                        fillOpacity={isAlly ? 0.13 : 0.1}
                        stroke={color}
                        strokeOpacity={isAlly ? 0.44 : 0.36}
                        strokeWidth={0.28 * invScale}
                        strokeDasharray={
                          isControl ? undefined : `${1.0 * invScale} ${0.8 * invScale}`
                        }
                        pointerEvents="none"
                      />
                    )}
                    {/* Outer team-colored bezel */}
                    <circle
                      cx={xPct}
                      cy={yPct}
                      r={iconR + 0.42 * invScale}
                      fill="#0C1510"
                      stroke={color}
                      strokeWidth={(isControl ? 0.58 : 0.48) * invScale}
                    />
                    {/* Official Ward Item Icon */}
                    <image
                      href={wardImgHref}
                      x={xPct - iconR}
                      y={yPct - iconR}
                      width={iconR * 2}
                      height={iconR * 2}
                      clipPath={`url(#${wardClipId})`}
                      preserveAspectRatio="xMidYMid slice"
                    />
                    {/* Cleared ward X overlay */}
                    {isCleared && (
                      <g
                        stroke="#FB7185"
                        strokeWidth={0.55 * invScale}
                        strokeLinecap="round"
                        pointerEvents="none"
                      >
                        <line
                          x1={xPct - iconR * 0.72}
                          y1={yPct - iconR * 0.72}
                          x2={xPct + iconR * 0.72}
                          y2={yPct + iconR * 0.72}
                        />
                        <line
                          x1={xPct + iconR * 0.72}
                          y1={yPct - iconR * 0.72}
                          x2={xPct - iconR * 0.72}
                          y2={yPct + iconR * 0.72}
                        />
                      </g>
                    )}
                  </g>
                );
              })}

            {/* Layer 6: Active Focus Target Reticle (Enhanced Magnifier Ring in Spotlight Mode) */}
            {focusProjected && (
              <g pointerEvents="none">
                {spotlightMode && (
                  <circle
                    cx={focusProjected.xPct}
                    cy={focusProjected.yPct}
                    r={10.8 * invScale}
                    fill={toneHex(focusTarget?.tone)}
                    fillOpacity="0.08"
                    stroke={toneHex(focusTarget?.tone)}
                    strokeOpacity="0.45"
                    strokeWidth={0.35 * invScale}
                    className="rp-pulse-ring"
                  />
                )}
                <circle
                  cx={focusProjected.xPct}
                  cy={focusProjected.yPct}
                  r={(spotlightMode ? 7.6 : 6.8) * invScale}
                  fill="none"
                  stroke={toneHex(focusTarget?.tone)}
                  strokeWidth={(spotlightMode ? 0.65 : 0.55) * invScale}
                  strokeDasharray={`${1.8 * invScale} ${1.2 * invScale}`}
                />
              </g>
            )}

            {/* Layer 6.1: ±30s Curved Waypoint Paths + 15s Glowing Comet Tail */}
            {showChampions &&
              spotlightMode &&
              championSnapshots.map((snap, mIdx) => {
                const trailColor = snap.isAlly ? '#84CC16' : '#FB7185';
                const markerId = snap.isAlly ? 'url(#rp-arrow-ally)' : 'url(#rp-arrow-enemy)';

                // Build full trajectory points (multi-waypoint if available, else prev -> curr -> next)
                const rawTrack: { tSec: number; x: number; y: number }[] =
                  snap.waypoints && snap.waypoints.length >= 2
                    ? snap.waypoints
                    : [
                        ...(typeof snap.prevX === 'number' && typeof snap.prevY === 'number'
                          ? [{ tSec: (liveClockSec ?? 0) - 30, x: snap.prevX, y: snap.prevY }]
                          : []),
                        { tSec: liveClockSec ?? 0, x: snap.x, y: snap.y },
                        ...(typeof snap.nextX === 'number' && typeof snap.nextY === 'number'
                          ? [{ tSec: (liveClockSec ?? 0) + 30, x: snap.nextX, y: snap.nextY }]
                          : []),
                      ];

                if (rawTrack.length < 2) return null;
                let totalDist = 0;
                for (let i = 1; i < rawTrack.length; i++) {
                  totalDist += Math.hypot(
                    rawTrack[i].x - rawTrack[i - 1].x,
                    rawTrack[i].y - rawTrack[i - 1].y
                  );
                }
                if (totalDist < 600) return null;

                const projectedAll = rawTrack.map((p) => projectRiftCoord(p.x, p.y));
                const fullPathD = buildSmoothSvgPath(projectedAll);

                // Build live glowing 15-second comet tail ending at current interpolated position
                const currWorld = sampleWaypointsAt(snap, liveClockSec, movementProgress);
                const tailPts: { xPct: number; yPct: number }[] = [];
                if (snap.waypoints && snap.waypoints.length >= 2 && typeof liveClockSec === 'number') {
                  const tailStartSec = liveClockSec - 16;
                  const tailStartWorld = sampleWaypointsAt(snap, tailStartSec, movementProgress);
                  tailPts.push(projectRiftCoord(tailStartWorld.x, tailStartWorld.y));
                  snap.waypoints.forEach((wp) => {
                    if (wp.tSec > tailStartSec && wp.tSec < liveClockSec) {
                      tailPts.push(projectRiftCoord(wp.x, wp.y));
                    }
                  });
                  tailPts.push(projectRiftCoord(currWorld.x, currWorld.y));
                } else {
                  tailPts.push(projectedAll[0], projectRiftCoord(currWorld.x, currWorld.y));
                }
                const tailPathD = buildSmoothSvgPath(tailPts);

                return (
                  <g key={`trail-${snap.isAlly ? 'a' : 'e'}-${snap.role}-${mIdx}`} pointerEvents="none">
                    {/* Faint T-30s start dot */}
                    <circle
                      cx={projectedAll[0].xPct}
                      cy={projectedAll[0].yPct}
                      r={0.85 * invScale}
                      fill={trailColor}
                      fillOpacity="0.45"
                    />
                    {/* Faint full ±30s path preview */}
                    <path
                      d={fullPathD}
                      fill="none"
                      stroke={trailColor}
                      strokeOpacity="0.22"
                      strokeWidth={0.42 * invScale}
                      strokeDasharray={`${1.1 * invScale} ${1.0 * invScale}`}
                      strokeLinecap="round"
                    />
                    {/* Bright 15-second glowing comet tail up to current live position */}
                    {tailPathD && (
                      <path
                        d={tailPathD}
                        fill="none"
                        stroke={trailColor}
                        strokeOpacity="0.82"
                        strokeWidth={0.78 * invScale}
                        strokeLinecap="round"
                        markerEnd={markerId}
                      />
                    )}
                  </g>
                );
              })}

            {/* Layer 6.2: Tactical Proximity Tethers from Focal Event to Nearby Allies */}
            {showChampions &&
              focusProjected &&
              focusTarget &&
              (spotlightMode || zoom >= 1.85) &&
              championSnapshots
                .filter((s) => s.isAlly && Math.hypot(s.x - focusTarget.x, s.y - focusTarget.y) <= 4600)
                .map((snap, tIdx) => {
                  const interp = sampleWaypointsAt(
                    snap,
                    spotlightMode ? liveClockSec : null,
                    spotlightMode ? movementProgress : undefined
                  );
                  const { xPct, yPct } = projectRiftCoord(interp.x, interp.y);
                  return (
                    <line
                      key={`tether-${snap.role}-${tIdx}`}
                      x1={focusProjected.xPct}
                      y1={focusProjected.yPct}
                      x2={xPct}
                      y2={yPct}
                      stroke="#84CC16"
                      strokeOpacity="0.26"
                      strokeWidth={0.28 * invScale}
                      strokeDasharray={`${1.1 * invScale} ${0.9 * invScale}`}
                      pointerEvents="none"
                    />
                  );
                })}

            {/* Layer 6.3: Second-by-Second Micro-Event Action Pulses (Kills / Objectives / Turrets) */}
            {spotlightMode &&
              typeof liveClockSec === 'number' &&
              microEvents
                .filter((me) => me.type !== 'ward_placed' && me.type !== 'ward_cleared' && me.timestampSec <= liveClockSec)
                .map((me, eIdx) => {
                  const { xPct, yPct } = projectRiftCoord(me.x, me.y);
                  const isFresh = liveClockSec - me.timestampSec <= 5;
                  const evColor = me.team === 'ally' ? '#84CC16' : '#FB7185';
                  return (
                    <g key={`micro-${me.timestampSec}-${eIdx}`} pointerEvents="none">
                      <title>{me.label}</title>
                      {isFresh && (
                        <circle
                          cx={xPct}
                          cy={yPct}
                          r={6.2 * invScale}
                          fill={evColor}
                          fillOpacity="0.28"
                          className="rp-pulse-ring"
                        />
                      )}
                      <circle
                        cx={xPct}
                        cy={yPct}
                        r={2.2 * invScale}
                        fill="#09120D"
                        stroke={evColor}
                        strokeWidth={0.65 * invScale}
                      />
                      <text
                        x={xPct}
                        y={yPct + 0.75 * invScale}
                        textAnchor="middle"
                        fontSize={1.8 * invScale}
                        fontWeight="800"
                        fill={evColor}
                      >
                        {me.type === 'kill' ? '⚔' : me.type === 'objective' ? '★' : '♜'}
                      </text>
                    </g>
                  );
                })}

            {/* Layer 6.5: Real 10-Champion Position Snapshot Icons (All Allies & Enemies) */}
            {showChampions &&
              championSnapshots.length > 0 &&
              [...championSnapshots]
                .sort((a, b) => {
                  const aHi = a.championName === highlightChampionName ? 2 : a.isAlly ? 1 : 0;
                  const bHi = b.championName === highlightChampionName ? 2 : b.isAlly ? 1 : 0;
                  return aHi - bHi;
                })
                .map((snap, sIdx) => {
                  const interp = sampleWaypointsAt(
                    snap,
                    spotlightMode ? liveClockSec : null,
                    spotlightMode ? movementProgress : undefined
                  );
                  const { xPct, yPct } = projectRiftCoord(interp.x, interp.y);
                  const isHighlighted =
                    Boolean(highlightChampionName) &&
                    snap.championName === highlightChampionName;
                  const r = (isHighlighted ? 3.55 : snap.isAlly ? 3.0 : 2.65) * invScale;
                  const ringColor = isHighlighted
                    ? '#FACC15'
                    : snap.isAlly
                      ? '#84CC16'
                      : '#FB7185';
                  const champId = normalizeDdragonChampionId(snap.championName);
                  const clipId = `rp-champ-clip-${sIdx}-${champId}`;
                  const imgHref = champId
                    ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champId}.png`
                    : '';
                  const shortLabel =
                    snap.displayName.length > 6
                      ? `${snap.displayName.slice(0, 5)}…`
                      : snap.displayName;
                  const showNameplate = snap.isAlly && zoom >= 1.75;
                  const tooltipText = `[${snap.isAlly ? '아군' : '상대'}] ${snap.displayName} (${
                    snap.championName
                  })${snap.level ? ` · Lv.${snap.level}` : ''}${
                    typeof snap.currentGold === 'number'
                      ? ` · 미사용 ${snap.currentGold.toLocaleString()}G`
                      : ''
                  }`;

                  return (
                    <g key={`snap-${snap.isAlly ? 'a' : 'e'}-${snap.role}-${sIdx}`}>
                      <title>{tooltipText}</title>
                      <defs>
                        <clipPath id={clipId}>
                          <circle cx={xPct} cy={yPct} r={r} />
                        </clipPath>
                      </defs>
                      {isHighlighted && (
                        <circle
                          cx={xPct}
                          cy={yPct}
                          r={r * 1.75}
                          fill="#FB7185"
                          fillOpacity="0.28"
                          className="rp-pulse-ring"
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        cx={xPct}
                        cy={yPct}
                        r={r + 0.55 * invScale}
                        fill="#0C1510"
                        stroke={ringColor}
                        strokeWidth={(isHighlighted ? 0.88 : snap.isAlly ? 0.72 : 0.58) * invScale}
                      />
                      {imgHref ? (
                        <image
                          href={imgHref}
                          x={xPct - r}
                          y={yPct - r}
                          width={r * 2}
                          height={r * 2}
                          clipPath={`url(#${clipId})`}
                          preserveAspectRatio="xMidYMid slice"
                        />
                      ) : (
                        <text
                          x={xPct}
                          y={yPct + 0.7 * invScale}
                          textAnchor="middle"
                          fontSize={1.8 * invScale}
                          fontWeight="700"
                          fill="#F7FAF7"
                        >
                          {snap.championName.slice(0, 2)}
                        </text>
                      )}
                      {/* Compact Ally Nameplate Pill when Zoomed In */}
                      {showNameplate && (
                        <g pointerEvents="none">
                          <rect
                            x={xPct - 5.2 * invScale}
                            y={yPct + r + 0.7 * invScale}
                            width={10.4 * invScale}
                            height={2.5 * invScale}
                            rx={1.1 * invScale}
                            fill="#09120D"
                            fillOpacity="0.86"
                            stroke={isHighlighted ? '#FACC15' : '#2A4534'}
                            strokeWidth={0.22 * invScale}
                          />
                          <text
                            x={xPct}
                            y={yPct + r + 2.45 * invScale}
                            textAnchor="middle"
                            fontSize={1.65 * invScale}
                            fontWeight="700"
                            fill={isHighlighted ? '#FEF08A' : '#ECFCCB'}
                          >
                            {shortLabel}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
          </svg>
        </div>

        {/* Floating Top-Right Telemetry Hint when Zoomed (non-stageMode) */}
        {!stageMode && zoom > 1.05 && (
          <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#132118]/85 backdrop-blur-md border border-[#2A4534] text-[11px] font-mono text-[#D9F99D] flex items-center gap-1.5 pointer-events-none">
            <Compass className="w-3 h-3 text-[#84CC16]" />
            <span>드래그로 시점 이동</span>
          </div>
        )}

        {/* Floating Bottom Callout Card (hidden in stageMode where side HUDs own telemetry) */}
        {!stageMode && focusTarget?.title && (
          <div className="absolute left-2.5 right-2.5 bottom-2.5 rounded-2xl bg-[#132118]/90 backdrop-blur-md border border-[#2A4534] px-3.5 py-2.5 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: toneHex(focusTarget.tone) }}
                />
                {focusTarget.clock && (
                  <span className="font-mono text-xs font-bold text-[#84CC16] tabular-nums shrink-0">
                    {focusTarget.clock}
                  </span>
                )}
                <span className="text-xs font-bold text-[#F7FAF7] truncate">
                  {focusTarget.title}
                </span>
              </div>
              {focusTarget.badge && (
                <span
                  className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: 'rgba(27, 47, 34, 0.95)',
                    color: toneHex(focusTarget.tone),
                    border: '1px solid #2A4534',
                  }}
                >
                  {focusTarget.badge}
                </span>
              )}
            </div>
            {focusTarget.subtitle && (
              <p className="text-[11px] text-[#A3B8A9] mt-1 leading-relaxed line-clamp-2">
                {focusTarget.subtitle}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
