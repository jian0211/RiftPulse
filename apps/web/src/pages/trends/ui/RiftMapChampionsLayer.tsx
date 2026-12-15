import type React from 'react';
import type { MapChampionSnapshot } from '../../../shared/model/index.ts';
import { normalizeDdragonChampionId } from '../../../shared/ui/index.ts';
import {
  buildChampionTrail,
  projectRiftCoord,
  type RiftFocusTarget,
  sampleWaypointsAt,
} from './riftMapGeometry.ts';

interface RiftMapChampionsLayerProps {
  ddragonVersion: string;
  showChampions: boolean;
  spotlightMode: boolean;
  zoom: number;
  invScale: number;
  championSnapshots: MapChampionSnapshot[];
  highlightChampionName: string | null;
  focusTarget: RiftFocusTarget | null;
  focusProjected: { xPct: number; yPct: number } | null;
  movementProgress?: number;
  liveClockSec: number | null;
}

function getChampionRingColor(isHighlighted: boolean, isAlly: boolean): string {
  if (isHighlighted) return '#FACC15';
  return isAlly ? '#84CC16' : '#FB7185';
}

function getChampionRadius(isHighlighted: boolean, isAlly: boolean, invScale: number): number {
  if (isHighlighted) return 3.55 * invScale;
  return (isAlly ? 3.0 : 2.65) * invScale;
}

function getChampionStrokeWidth(isHighlighted: boolean, isAlly: boolean, invScale: number): number {
  if (isHighlighted) return 0.88 * invScale;
  return (isAlly ? 0.72 : 0.58) * invScale;
}

function formatChampionTooltip(snap: MapChampionSnapshot): string {
  const sideLabel = snap.isAlly ? '아군' : '상대';
  const levelLabel = snap.level ? ` · Lv.${snap.level}` : '';
  const goldLabel =
    typeof snap.currentGold === 'number' ? ` · 미사용 ${snap.currentGold.toLocaleString()}G` : '';
  return `[${sideLabel}] ${snap.displayName} (${snap.championName})${levelLabel}${goldLabel}`;
}

const ChampionSnapshotNode: React.FC<{
  snap: MapChampionSnapshot;
  sIdx: number;
  ddragonVersion: string;
  spotlightMode: boolean;
  zoom: number;
  invScale: number;
  highlightChampionName: string | null;
  liveClockSec: number | null;
  movementProgress?: number;
}> = ({
  snap,
  sIdx,
  ddragonVersion,
  spotlightMode,
  zoom,
  invScale,
  highlightChampionName,
  liveClockSec,
  movementProgress,
}) => {
  const interp = sampleWaypointsAt(
    snap,
    spotlightMode ? liveClockSec : null,
    spotlightMode ? movementProgress : undefined
  );
  const { xPct, yPct } = projectRiftCoord(interp.x, interp.y);
  const isHighlighted =
    Boolean(highlightChampionName) && snap.championName === highlightChampionName;
  const r = getChampionRadius(isHighlighted, snap.isAlly, invScale);
  const ringColor = getChampionRingColor(isHighlighted, snap.isAlly);
  const champId = normalizeDdragonChampionId(snap.championName);
  const clipId = `rp-champ-clip-${sIdx}-${champId}`;
  const imgHref = champId
    ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champId}.png`
    : '';
  const shortLabel =
    snap.displayName.length > 6 ? `${snap.displayName.slice(0, 5)}…` : snap.displayName;
  const showNameplate = snap.isAlly && zoom >= 1.75;

  return (
    <g>
      <title>{formatChampionTooltip(snap)}</title>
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
        strokeWidth={getChampionStrokeWidth(isHighlighted, snap.isAlly, invScale)}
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
};

export const RiftMapChampionsLayer: React.FC<RiftMapChampionsLayerProps> = ({
  ddragonVersion,
  showChampions,
  spotlightMode,
  zoom,
  invScale,
  championSnapshots,
  highlightChampionName,
  focusTarget,
  focusProjected,
  movementProgress,
  liveClockSec,
}) => {
  if (!showChampions || championSnapshots.length === 0) return null;

  const nearbyAllies =
    focusProjected && focusTarget && (spotlightMode || zoom >= 1.85)
      ? championSnapshots.filter(
          (s) => s.isAlly && Math.hypot(s.x - focusTarget.x, s.y - focusTarget.y) <= 4600
        )
      : [];

  const orderedSnapshots = [...championSnapshots].sort((a, b) => {
    const aHi = a.championName === highlightChampionName ? 2 : a.isAlly ? 1 : 0;
    const bHi = b.championName === highlightChampionName ? 2 : b.isAlly ? 1 : 0;
    return aHi - bHi;
  });

  return (
    <>
      {spotlightMode &&
        championSnapshots.map((snap, mIdx) => {
          const trail = buildChampionTrail(snap, liveClockSec, movementProgress);
          if (!trail) return null;
          const trailColor = snap.isAlly ? '#84CC16' : '#FB7185';
          const markerId = snap.isAlly ? 'url(#rp-arrow-ally)' : 'url(#rp-arrow-enemy)';
          return (
            <g key={`trail-${snap.isAlly ? 'a' : 'e'}-${snap.role}-${mIdx}`} pointerEvents="none">
              <circle
                cx={trail.startPct.xPct}
                cy={trail.startPct.yPct}
                r={0.85 * invScale}
                fill={trailColor}
                fillOpacity="0.45"
              />
              <path
                d={trail.fullPathD}
                fill="none"
                stroke={trailColor}
                strokeOpacity="0.22"
                strokeWidth={0.42 * invScale}
                strokeDasharray={`${1.1 * invScale} ${1.0 * invScale}`}
                strokeLinecap="round"
              />
              {trail.tailPathD && (
                <path
                  d={trail.tailPathD}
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

      {focusProjected &&
        nearbyAllies.map((snap, tIdx) => {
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

      {orderedSnapshots.map((snap, sIdx) => (
        <ChampionSnapshotNode
          key={`snap-${snap.isAlly ? 'a' : 'e'}-${snap.role}-${sIdx}`}
          snap={snap}
          sIdx={sIdx}
          ddragonVersion={ddragonVersion}
          spotlightMode={spotlightMode}
          zoom={zoom}
          invScale={invScale}
          highlightChampionName={highlightChampionName}
          liveClockSec={liveClockSec}
          movementProgress={movementProgress}
        />
      ))}
    </>
  );
};
