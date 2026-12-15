import type React from 'react';
import {
  PIT_CENTERS,
  projectToSvg1000,
  type StoryChapterBinding,
  type VisionIntentGuideMeta,
  type VisionIntentId,
  type VisionObjectiveEvent,
  type VisionSide,
  type VisionWardRecord,
  type VisionZonePolygon,
} from '../../../entities/vision-replay/index.ts';
import { ActiveWardMarker, DestroyedWardMarker } from './VisionMinimapWardMarkers.tsx';
import { polygonCentroid } from './visionMinimapState.ts';

interface VisionMinimapWardsLayerProps {
  zones: VisionZonePolygon[];
  intentMetaMap: Map<VisionIntentId, VisionIntentGuideMeta>;
  visibleStoryChapters: StoryChapterBinding[];
  activeChapter?: StoryChapterBinding | null;
  activeObjectives: VisionObjectiveEvent[];
  activeWards: VisionWardRecord[];
  recentlyDestroyedWards: VisionWardRecord[];
  currentTimeSec: number;
  observerTeam: VisionSide | null;
  onSelectChapter?: (chapter: StoryChapterBinding) => void;
  onHoverWard: (wardId: string | null) => void;
}

function getChapterStrokeColor(tone: StoryChapterBinding['beat']['tone']): string {
  if (tone === 'lime') return '#84CC16';
  if (tone === 'warn') return '#F59E0B';
  return '#FB7185';
}

export const VisionMinimapWardsLayer: React.FC<VisionMinimapWardsLayerProps> = ({
  zones,
  intentMetaMap,
  visibleStoryChapters,
  activeChapter,
  activeObjectives,
  activeWards,
  recentlyDestroyedWards,
  currentTimeSec,
  observerTeam,
  onSelectChapter,
  onHoverWard,
}) => {
  const baronPt = projectToSvg1000(PIT_CENTERS.BARON_NASHOR.x, PIT_CENTERS.BARON_NASHOR.y);
  const dragonPt = projectToSvg1000(PIT_CENTERS.DRAGON.x, PIT_CENTERS.DRAGON.y);

  return (
    <>
      <g pointerEvents="none" opacity="0.8">
        <text
          x={baronPt.sx}
          y={baronPt.sy + 4}
          textAnchor="middle"
          fontSize="13"
          fontWeight="800"
          fill="#E9D5FF"
          stroke="#0B140E"
          strokeWidth="3"
          paintOrder="stroke"
        >
          BARON
        </text>
        <text
          x={dragonPt.sx}
          y={dragonPt.sy + 4}
          textAnchor="middle"
          fontSize="13"
          fontWeight="800"
          fill="#FDE68A"
          stroke="#0B140E"
          strokeWidth="3"
          paintOrder="stroke"
        >
          DRAGON
        </text>
      </g>

      {zones.map((zone) => {
        const meta = intentMetaMap.get(zone.intent);
        const projected = zone.points.map((pt) => projectToSvg1000(pt.x, pt.y));
        const pointsAttr = projected.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');
        const { cx, cy } = polygonCentroid(projected);

        return (
          <g key={zone.id} className="transition-opacity duration-200" pointerEvents="none">
            <polygon
              points={pointsAttr}
              fill={meta?.fillRgba || 'rgba(132,204,22,0.18)'}
              stroke={meta?.strokeHex || '#84CC16'}
              strokeWidth="2.6"
              strokeDasharray={
                zone.intent === 'preview' ? '9 5' : zone.intent === 'darkness' ? '4 4' : undefined
              }
            />
            <rect
              x={cx - 64}
              y={cy - 13}
              width="128"
              height="24"
              rx="6"
              fill="#0B140E"
              fillOpacity="0.88"
              stroke={meta?.strokeHex || '#84CC16'}
              strokeOpacity="0.72"
              strokeWidth="1.2"
            />
            <text
              x={cx}
              y={cy + 4}
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill={meta?.strokeHex || '#D9F99D'}
            >
              {zone.shortLabel}
            </text>
          </g>
        );
      })}

      {visibleStoryChapters.length > 0 && (
        <g>
          {visibleStoryChapters.map((ch) => {
            const pt = projectToSvg1000(ch.beat.x, ch.beat.y);
            const isActive = activeChapter?.beat.id === ch.beat.id;
            const strokeColor = getChapterStrokeColor(ch.beat.tone);
            return (
              <a
                key={`ch-pin-${ch.beat.id}`}
                href={`#chapter-${ch.beat.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectChapter?.(ch);
                }}
                className="cursor-pointer"
                style={{ opacity: isActive ? 1 : 0.48 }}
              >
                <title>{`#${ch.index + 1} ${ch.beat.clock} ${ch.beat.title}`}</title>
                {isActive && (
                  <circle
                    cx={pt.sx}
                    cy={pt.sy}
                    r="34"
                    fill={strokeColor}
                    fillOpacity="0.16"
                    stroke={strokeColor}
                    strokeWidth="2.4"
                    strokeDasharray="6 5"
                  />
                )}
                <circle
                  cx={pt.sx}
                  cy={pt.sy}
                  r={isActive ? 16 : 12}
                  fill="#0B140E"
                  stroke={strokeColor}
                  strokeWidth={isActive ? 2.8 : 1.8}
                />
                <text
                  x={pt.sx}
                  y={pt.sy + 4.5}
                  textAnchor="middle"
                  fontSize={isActive ? 12.5 : 10.5}
                  fontWeight="800"
                  fontFamily="monospace"
                  fill={strokeColor}
                >
                  {String(ch.index + 1).padStart(2, '0')}
                </text>
              </a>
            );
          })}
        </g>
      )}

      {activeObjectives.map((obj) => {
        const pt = projectToSvg1000(obj.x, obj.y);
        const isSetup = currentTimeSec < obj.timestampSec;
        const ringColor = obj.hasPreviewCoverage ? '#84CC16' : '#F59E0B';
        return (
          <g key={obj.id} pointerEvents="none">
            <circle
              cx={pt.sx}
              cy={pt.sy}
              r={isSetup ? 58 : 48}
              fill="none"
              stroke={ringColor}
              strokeWidth="2.5"
              strokeDasharray={isSetup ? '8 6' : undefined}
              opacity="0.88"
            />
            <rect
              x={pt.sx - 68}
              y={pt.sy - 68}
              width="136"
              height="24"
              rx="6"
              fill="#0B140E"
              fillOpacity="0.92"
              stroke={ringColor}
              strokeWidth="1.4"
            />
            <text
              x={pt.sx}
              y={pt.sy - 51}
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill={ringColor}
            >
              {isSetup
                ? `${obj.label} T-${Math.max(0, Math.round(obj.timestampSec - currentTimeSec))}s`
                : `${obj.label} ${obj.securedByAlly ? '확보' : '헌납'}`}
            </text>
          </g>
        );
      })}

      {activeWards.map((w) => (
        <ActiveWardMarker
          key={w.id}
          ward={w}
          currentTimeSec={currentTimeSec}
          observerTeam={observerTeam}
          onHoverWard={onHoverWard}
        />
      ))}

      {recentlyDestroyedWards.map((w) => (
        <DestroyedWardMarker key={`destroyed-${w.id}`} ward={w} onHoverWard={onHoverWard} />
      ))}
    </>
  );
};
