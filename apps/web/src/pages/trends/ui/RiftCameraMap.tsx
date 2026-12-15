import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../../../shared/lib/index.ts';
import { RiftMapChampionsLayer } from './RiftMapChampionsLayer.tsx';
import { RiftMapControls, RiftMapHudOverlays, RiftSvgDefs } from './RiftMapControls.tsx';
import { RiftMapHeatmapAndRouteLayer } from './RiftMapHeatmapAndRouteLayer.tsx';
import { RiftMapWardsAndEventsLayer } from './RiftMapWardsAndEventsLayer.tsx';
import {
  buildRouteSvgPath,
  clamp,
  projectRiftCoord,
  type RiftCameraMapProps,
  type RiftFocusTarget,
} from './riftMapGeometry.ts';

export type { RiftCameraMapProps, RiftFocusTarget } from './riftMapGeometry.ts';

const FALLBACK_LOCAL_MAP = `${import.meta.env.BASE_URL}src/assets/images/summoners_rift_tactical_map_1796805249840.jpg`;

function computeCameraShift(
  zoom: number,
  focusTarget: RiftFocusTarget | null,
  manualPan: { x: number; y: number } | null
): { tx: number; ty: number } {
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
}

function getViewportClass(stageMode: boolean, zoom: number, compact: boolean): string {
  const dragCursor = zoom > 1.05 ? 'cursor-grab active:cursor-grabbing' : '';
  if (stageMode) {
    return `relative aspect-square w-full h-full mx-auto rounded-2xl overflow-hidden border border-[#243B2D] bg-[#0C1510] shadow-inner select-none ${dragCursor}`;
  }
  return `relative aspect-square w-full mx-auto rounded-2xl overflow-hidden border border-[#2A4534] bg-[#0C1510] select-none ${dragCursor} ${compact ? 'max-w-[380px]' : 'max-w-[540px]'}`;
}

const RiftBaseMapLayer: React.FC<{
  imgStage: 'official' | 'local' | 'svg';
  mapSrc: string;
  tacticalDim: boolean;
  onImageError: () => void;
}> = ({ imgStage, mapSrc, tacticalDim, onImageError }) => (
  <>
    {imgStage !== 'svg' ? (
      <img
        src={mapSrc}
        alt="소환사의 협곡 공식 전술 맵"
        referrerPolicy="no-referrer"
        draggable={false}
        onError={onImageError}
        className="w-full h-full object-cover block"
        style={{
          filter: tacticalDim
            ? 'brightness(0.76) contrast(1.12) saturate(0.84)'
            : 'brightness(0.98) contrast(1.04)',
          transition: 'filter 250ms ease',
        }}
      />
    ) : (
      <svg viewBox="0 0 100 100" className="w-full h-full block" aria-hidden="true">
        <rect width="100" height="100" fill="#101D16" />
        <line x1="10" y1="90" x2="90" y2="10" stroke="#243C2E" strokeWidth="3" />
        <line x1="14" y1="14" x2="86" y2="86" stroke="#1E3A3A" strokeWidth="6" />
      </svg>
    )}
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
  </>
);

function buildFocusKey(focusTarget: RiftFocusTarget | null): string {
  if (!focusTarget) return '';
  return `${focusTarget.x}:${focusTarget.y}:${focusTarget.zoom ?? ''}:${focusTarget.title ?? ''}`;
}

function getMapSrc(imgStage: 'official' | 'local' | 'svg', ddragonVersion: string): string {
  return imgStage === 'official'
    ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/map/map11.png`
    : FALLBACK_LOCAL_MAP;
}

function getContainerClass(stageMode: boolean, className: string): string {
  if (stageMode) {
    return `relative w-full h-full bg-[#09120D] overflow-hidden flex items-center justify-center ${className}`;
  }
  return `rp-anchor p-2.5 sm:p-3 space-y-2.5 ${className}`;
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

  const focusKey = buildFocusKey(focusTarget);
  const prevFocusKeyRef = useRef(focusKey);

  useEffect(() => {
    if (prevFocusKeyRef.current !== focusKey) {
      prevFocusKeyRef.current = focusKey;
      setManualZoom(null);
      setManualPan(null);
    }
  }, [focusKey]);

  const mapSrc = getMapSrc(imgStage, ddragonVersion);
  const zoom = manualZoom ?? focusTarget?.zoom ?? (focusTarget ? 2.15 : 1);
  const cameraShift = useMemo(
    () => computeCameraShift(zoom, focusTarget, manualPan),
    [zoom, focusTarget, manualPan]
  );
  const invScale = 1 / Math.max(1, zoom * 0.72 + 0.28);
  const routeSvgPath = useMemo(
    () => buildRouteSvgPath(showRoute, routePoints, activeRouteIndex),
    [showRoute, routePoints, activeRouteIndex]
  );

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
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
  };

  const focusProjected = focusTarget ? projectRiftCoord(focusTarget.x, focusTarget.y) : null;

  return (
    <div className={getContainerClass(stageMode, className)}>
      {!stageMode && (
        <RiftMapControls
          zoom={zoom}
          hasRoute={routePoints.length > 1}
          hasDeaths={deathEvents.length > 0}
          showRoute={showRoute}
          showHeatmap={showHeatmap}
          tacticalDim={tacticalDim}
          onToggleRoute={() => setShowRoute((v) => !v)}
          onToggleHeatmap={() => setShowHeatmap((v) => !v)}
          onToggleTacticalDim={() => setTacticalDim((v) => !v)}
          onZoomChange={setManualZoom}
          onResetView={() => {
            setManualZoom(1);
            setManualPan({ x: 0, y: 0 });
          }}
        />
      )}

      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={getViewportClass(stageMode, zoom, compact)}
      >
        <div
          className="relative w-full h-full will-change-transform"
          style={{
            transform: `scale(${zoom}) translate(${cameraShift.tx}%, ${cameraShift.ty}%)`,
            transition: dragRef.current ? 'none' : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            transformOrigin: 'center center',
          }}
        >
          <RiftBaseMapLayer
            imgStage={imgStage}
            mapSrc={mapSrc}
            tacticalDim={tacticalDim}
            onImageError={() => setImgStage((prev) => (prev === 'official' ? 'local' : 'svg'))}
          />

          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full"
            role="img"
            aria-label="소환사의 협곡 텔레메트리 오버레이"
          >
            <RiftSvgDefs />
            <RiftMapHeatmapAndRouteLayer
              showHeatmap={showHeatmap}
              showRoute={showRoute}
              routeSvgPath={routeSvgPath}
              deathEvents={deathEvents}
              objectiveWindows={objectiveWindows}
              routePoints={routePoints}
              activeRouteIndex={activeRouteIndex}
              selectedDeathId={selectedDeathId}
              invScale={invScale}
              onSelectDeath={onSelectDeath}
              onSelectRoutePoint={onSelectRoutePoint}
            />
            <RiftMapWardsAndEventsLayer
              ddragonVersion={ddragonVersion}
              showWards={showWards}
              wardPins={wardPins}
              focusTarget={focusTarget}
              focusProjected={focusProjected}
              spotlightMode={spotlightMode}
              microEvents={microEvents}
              liveClockSec={liveClockSec}
              invScale={invScale}
            />
            <RiftMapChampionsLayer
              ddragonVersion={ddragonVersion}
              showChampions={showChampions}
              spotlightMode={spotlightMode}
              zoom={zoom}
              invScale={invScale}
              championSnapshots={championSnapshots}
              highlightChampionName={highlightChampionName}
              focusTarget={focusTarget}
              focusProjected={focusProjected}
              movementProgress={movementProgress}
              liveClockSec={liveClockSec}
            />
          </svg>
        </div>

        {!stageMode && <RiftMapHudOverlays zoom={zoom} focusTarget={focusTarget} />}
      </div>
    </div>
  );
};
