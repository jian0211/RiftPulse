import type React from 'react';
import type { DeathEvent, ObjectiveVisionWindow } from '../../../shared/model/index.ts';
import {
  OBJECTIVE_COORDS,
  projectRiftCoord,
  type RiftRoutePoint,
  toneHex,
} from './riftMapGeometry.ts';

interface RiftMapHeatmapAndRouteLayerProps {
  showHeatmap: boolean;
  showRoute: boolean;
  routeSvgPath: string;
  deathEvents: DeathEvent[];
  objectiveWindows: ObjectiveVisionWindow[];
  routePoints: RiftRoutePoint[];
  activeRouteIndex: number;
  selectedDeathId: string | null;
  invScale: number;
  onSelectDeath?: (id: string) => void;
  onSelectRoutePoint?: (index: number) => void;
}

function getDeathHeatStyle(ev: DeathEvent): { grad: string; ringColor: string } {
  if (ev.deathQuality === 'value') {
    return { grad: 'url(#rp-heat-value)', ringColor: '#84CC16' };
  }
  if (ev.nearObjective) {
    return { grad: 'url(#rp-heat-danger)', ringColor: '#FB7185' };
  }
  return { grad: 'url(#rp-heat-warn)', ringColor: '#FACC15' };
}

function getDeathPinColor(ev: DeathEvent): string {
  if (ev.deathQuality === 'value') return '#84CC16';
  if (ev.nearObjective) return '#FB7185';
  if (ev.isIsolated) return '#FACC15';
  return '#38BDF8';
}

const RouteNodePin: React.FC<{
  pt: RiftRoutePoint;
  idx: number;
  activeRouteIndex: number;
  invScale: number;
  onSelectRoutePoint?: (index: number) => void;
}> = ({ pt, idx, activeRouteIndex, invScale, onSelectRoutePoint }) => {
  const { xPct, yPct } = projectRiftCoord(pt.x, pt.y);
  const isActive = idx === activeRouteIndex;
  const isFuture = activeRouteIndex >= 0 && idx > activeRouteIndex;
  const fill = toneHex(pt.tone);

  return (
    <g
      opacity={isFuture ? 0.38 : 1}
      role="menuitem"
      tabIndex={0}
      aria-label={pt.label ?? `동선 포인트 ${idx + 1}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelectRoutePoint?.(idx);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelectRoutePoint?.(idx);
        }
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
};

const DeathEventPin: React.FC<{
  ev: DeathEvent;
  isSelected: boolean;
  invScale: number;
  onSelectDeath?: (id: string) => void;
}> = ({ ev, isSelected, invScale, onSelectDeath }) => {
  const { xPct, yPct } = projectRiftCoord(ev.x, ev.y);
  const fillColor = getDeathPinColor(ev);

  return (
    <g
      role="menuitem"
      tabIndex={0}
      aria-label={`${ev.victimName} 데스 위치`}
      onClick={(e) => {
        e.stopPropagation();
        onSelectDeath?.(ev.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelectDeath?.(ev.id);
        }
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
};

export const RiftMapHeatmapAndRouteLayer: React.FC<RiftMapHeatmapAndRouteLayerProps> = ({
  showHeatmap,
  showRoute,
  routeSvgPath,
  deathEvents,
  objectiveWindows,
  routePoints,
  activeRouteIndex,
  selectedDeathId,
  invScale,
  onSelectDeath,
  onSelectRoutePoint,
}) => {
  const orderedRouteNodes = showRoute
    ? routePoints
        .map((pt, idx) => ({ pt, idx }))
        .sort((a, b) => {
          if (a.idx === activeRouteIndex) return 1;
          if (b.idx === activeRouteIndex) return -1;
          return a.idx - b.idx;
        })
    : [];

  return (
    <>
      {showHeatmap &&
        deathEvents.map((ev) => {
          const { xPct, yPct } = projectRiftCoord(ev.x, ev.y);
          const { grad, ringColor } = getDeathHeatStyle(ev);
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

      {orderedRouteNodes.map(({ pt, idx }) => (
        <RouteNodePin
          key={`route-node-${pt.id}`}
          pt={pt}
          idx={idx}
          activeRouteIndex={activeRouteIndex}
          invScale={invScale}
          onSelectRoutePoint={onSelectRoutePoint}
        />
      ))}

      {deathEvents.map((ev) => (
        <DeathEventPin
          key={ev.id}
          ev={ev}
          isSelected={selectedDeathId === ev.id}
          invScale={invScale}
          onSelectDeath={onSelectDeath}
        />
      ))}
    </>
  );
};
