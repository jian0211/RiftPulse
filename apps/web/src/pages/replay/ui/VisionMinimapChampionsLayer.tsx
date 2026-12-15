import type React from 'react';
import {
  formatClock,
  projectToSvg1000,
  type VisionDeathEvent,
  type VisionPerspectiveMode,
  type VisionSide,
} from '../../../entities/vision-replay/index.ts';
import { type AliveChampionRenderItem, ROLE_SHORT } from './visionMinimapState.ts';

interface VisionMinimapChampionsLayerProps {
  aliveChampions: AliveChampionRenderItem[];
  observerTeam: VisionSide | null;
  visionPerspective: VisionPerspectiveMode;
  showChampionTrails: boolean;
  activeRewindDeath: VisionDeathEvent | null;
  visibleAllyDeaths: VisionDeathEvent[];
  currentTimeSec: number;
  onClickDeath: (death: VisionDeathEvent) => void;
}

function getChampionMarkerMetrics(c: AliveChampionRenderItem) {
  const fogHidden = !c.isVisibleToObserver;
  const strokeColor = fogHidden ? '#64748B' : c.isAlly ? '#84CC16' : '#FB7185';
  return {
    fogHidden,
    strokeColor,
    outerR: c.isAlly ? 16.5 : 15,
    fill: c.isAlly ? '#13261A' : '#26121A',
    strokeWidth: c.isAlly ? 2.8 : 2.3,
    portraitRadius: c.isAlly ? 15.5 : 14,
    portraitSize: c.isAlly ? 31 : 28,
    textFill: c.isAlly ? '#ECFCCB' : '#FFE4E6',
  };
}

const AliveChampionMarker: React.FC<{
  champ: AliveChampionRenderItem;
  observerTeam: VisionSide | null;
}> = ({ champ: c, observerTeam }) => {
  const m = getChampionMarkerMetrics(c);
  const showSpottedRing = Boolean(observerTeam && c.team !== observerTeam && c.spottedByWard);

  return (
    <g pointerEvents="none" opacity={m.fogHidden ? 0.22 : 1}>
      {showSpottedRing && (
        <circle
          cx={c.sx}
          cy={c.sy}
          r="23"
          fill="none"
          stroke="#FACC15"
          strokeWidth="2.2"
          strokeDasharray="4 3"
        />
      )}
      <circle
        cx={c.sx}
        cy={c.sy}
        r={m.outerR}
        fill={m.fill}
        stroke={m.strokeColor}
        strokeWidth={m.strokeWidth}
        strokeDasharray={m.fogHidden ? '4 3' : undefined}
      />
      {c.hasPortrait && c.portraitUrl ? (
        <image
          href={c.portraitUrl}
          x={c.sx - m.portraitRadius}
          y={c.sy - m.portraitRadius}
          width={m.portraitSize}
          height={m.portraitSize}
          clipPath={`url(#vs-champ-clip-${c.participantId})`}
          preserveAspectRatio="xMidYMid slice"
        />
      ) : (
        <text
          x={c.sx}
          y={c.sy + 5}
          textAnchor="middle"
          fontSize="13.5"
          fontWeight="800"
          fontFamily="monospace"
          fill={m.textFill}
        >
          {ROLE_SHORT[c.role] || '?'}
        </text>
      )}
    </g>
  );
};

export const VisionMinimapChampionsLayer: React.FC<VisionMinimapChampionsLayerProps> = ({
  aliveChampions,
  observerTeam,
  visionPerspective,
  showChampionTrails,
  activeRewindDeath,
  visibleAllyDeaths,
  currentTimeSec,
  onClickDeath,
}) => {
  const rewindDistanceOverlay =
    activeRewindDeath?.rewind.victimCoordAtRewind && activeRewindDeath.rewind.nearestAllyCoord
      ? {
          vPt: projectToSvg1000(
            activeRewindDeath.rewind.victimCoordAtRewind.x,
            activeRewindDeath.rewind.victimCoordAtRewind.y
          ),
          aPt: projectToSvg1000(
            activeRewindDeath.rewind.nearestAllyCoord.x,
            activeRewindDeath.rewind.nearestAllyCoord.y
          ),
          distance: activeRewindDeath.rewind.nearestAllyDistance,
        }
      : null;

  const rewindDeathPt = activeRewindDeath
    ? projectToSvg1000(activeRewindDeath.x, activeRewindDeath.y)
    : null;

  return (
    <>
      {observerTeam &&
        aliveChampions
          .filter((c) => c.team === observerTeam)
          .map((c) => (
            <circle
              key={`vision-aura-${c.participantId}`}
              cx={c.sx}
              cy={c.sy}
              r="88"
              fill={
                visionPerspective === 'enemy'
                  ? 'url(#vs-champ-vision-enemy)'
                  : 'url(#vs-champ-vision-ally)'
              }
              pointerEvents="none"
            />
          ))}

      {showChampionTrails &&
        aliveChampions.map((c) => {
          if (c.trailPoints.length < 2 || !c.isVisibleToObserver) return null;
          const pts = c.trailPoints.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');
          return (
            <polyline
              key={`trail-${c.participantId}`}
              points={pts}
              fill="none"
              stroke={c.isAlly ? '#84CC16' : '#FB7185'}
              strokeOpacity={c.isAlly ? 0.65 : 0.5}
              strokeWidth={c.isAlly ? 3.2 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="5 5"
              pointerEvents="none"
            />
          );
        })}

      {aliveChampions.map((c) => (
        <AliveChampionMarker
          key={`champ-${c.participantId}`}
          champ={c}
          observerTeam={observerTeam}
        />
      ))}

      {activeRewindDeath && rewindDeathPt && (
        <g pointerEvents="none">
          {rewindDistanceOverlay && (
            <g>
              <line
                x1={rewindDistanceOverlay.vPt.sx}
                y1={rewindDistanceOverlay.vPt.sy}
                x2={rewindDistanceOverlay.aPt.sx}
                y2={rewindDistanceOverlay.aPt.sy}
                stroke="#FBBF24"
                strokeWidth="2.8"
                strokeDasharray="8 6"
              />
              <rect
                x={(rewindDistanceOverlay.vPt.sx + rewindDistanceOverlay.aPt.sx) / 2 - 58}
                y={(rewindDistanceOverlay.vPt.sy + rewindDistanceOverlay.aPt.sy) / 2 - 12}
                width="116"
                height="24"
                rx="6"
                fill="#1C1917"
                stroke="#FBBF24"
                strokeWidth="1.4"
              />
              <text
                x={(rewindDistanceOverlay.vPt.sx + rewindDistanceOverlay.aPt.sx) / 2}
                y={(rewindDistanceOverlay.vPt.sy + rewindDistanceOverlay.aPt.sy) / 2 + 4}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fontFamily="monospace"
                fill="#FEF08A"
              >
                거리 {rewindDistanceOverlay.distance?.toLocaleString()}
              </text>
            </g>
          )}
          <g>
            <circle
              cx={rewindDeathPt.sx}
              cy={rewindDeathPt.sy}
              r="34"
              fill="#FB7185"
              fillOpacity="0.16"
              stroke="#FB7185"
              strokeWidth="2.5"
              strokeDasharray="6 5"
            />
            <text
              x={rewindDeathPt.sx}
              y={rewindDeathPt.sy - 40}
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill="#FDA4AF"
              stroke="#0B140E"
              strokeWidth="3"
              paintOrder="stroke"
            >
              30초 뒤 데스 지점 ({formatClock(activeRewindDeath.timestampSec)})
            </text>
          </g>
        </g>
      )}

      {visibleAllyDeaths.map((d) => {
        const pt = projectToSvg1000(d.x, d.y);
        const isSelected = activeRewindDeath?.id === d.id;
        const elapsed = Math.max(0, currentTimeSec - d.timestampSec);
        const fadeOut = elapsed > 22 ? Math.max(0.25, 1 - (elapsed - 22) / 9) : 0.96;

        return (
          <a
            key={d.id}
            href={`#death-${d.id}`}
            style={{ opacity: isSelected ? 1 : fadeOut }}
            onClick={(e) => {
              e.preventDefault();
              onClickDeath(d);
            }}
            className="cursor-pointer"
          >
            <title>{`${formatClock(d.timestampSec)} ${d.victimLabel} 데스 — 클릭 시 30초 전(${formatClock(d.rewind.rewindSec)}) 스냅샷으로 역추적`}</title>
            <circle
              cx={pt.sx}
              cy={pt.sy}
              r={isSelected ? 22 : 14.5}
              fill="#3F0D1D"
              fillOpacity="0.92"
              stroke={isSelected ? '#FFFFFF' : '#FB7185'}
              strokeWidth={isSelected ? 3 : 2.1}
            />
            <line
              x1={pt.sx - 5.5}
              y1={pt.sy - 5.5}
              x2={pt.sx + 5.5}
              y2={pt.sy + 5.5}
              stroke="#FFE4E6"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line
              x1={pt.sx + 5.5}
              y1={pt.sy - 5.5}
              x2={pt.sx - 5.5}
              y2={pt.sy + 5.5}
              stroke="#FFE4E6"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </a>
        );
      })}
    </>
  );
};
