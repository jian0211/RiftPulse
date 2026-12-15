import type React from 'react';
import type { MapMicroEvent, MapWardPin } from '../../../shared/model/index.ts';
import {
  getWardItemId,
  getWardLabel,
  projectRiftCoord,
  type RiftFocusTarget,
  toneHex,
} from './riftMapGeometry.ts';

interface RiftMapWardsAndEventsLayerProps {
  ddragonVersion: string;
  showWards: boolean;
  wardPins: MapWardPin[];
  focusTarget: RiftFocusTarget | null;
  focusProjected: { xPct: number; yPct: number } | null;
  spotlightMode: boolean;
  microEvents: MapMicroEvent[];
  liveClockSec: number | null;
  invScale: number;
}

function getWardColor(isControl: boolean, isAlly: boolean): string {
  if (isControl) return '#F472B6';
  return isAlly ? '#84CC16' : '#FB7185';
}

function getWardOpacity(isFutureWard: boolean, isCleared: boolean): number {
  if (isFutureWard) return 0.22;
  return isCleared ? 0.62 : 0.98;
}

function getMicroEventGlyph(type: MapMicroEvent['type']): string {
  if (type === 'kill') return '⚔';
  if (type === 'objective') return '★';
  return '♜';
}

const WardPinNode: React.FC<{
  wp: MapWardPin;
  wIdx: number;
  ddragonVersion: string;
  liveClockSec: number | null;
  invScale: number;
}> = ({ wp, wIdx, ddragonVersion, liveClockSec, invScale }) => {
  const { xPct, yPct } = projectRiftCoord(wp.x, wp.y);
  const isControl = wp.wardType === 'CONTROL_WARD' || wp.wardType === 'VISION_WARD';
  const isAlly = wp.team === 'ally';
  const isCleared = wp.action === 'cleared';
  const color = getWardColor(isControl, isAlly);
  const rVision = (isControl ? 7.0 : 5.6) * invScale;
  const iconR = (isControl ? 2.25 : 1.95) * invScale;
  const wardItemId = getWardItemId(wp.wardType);
  const wardClipId = `rp-ward-clip-${wIdx}-${wp.timestampSec}`;
  const wardImgHref = `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${wardItemId}.png`;
  const actorSuffix = wp.actorName ? ` (${wp.actorName})` : '';
  const wardTooltip = `${isAlly ? '아군' : '상대'} ${getWardLabel(wp.wardType)} · ${
    isCleared ? '제거' : '설치'
  }${actorSuffix}`;
  const isFutureWard = typeof liveClockSec === 'number' && wp.timestampSec > liveClockSec;

  return (
    <g opacity={getWardOpacity(isFutureWard, isCleared)}>
      <title>{wardTooltip}</title>
      <defs>
        <clipPath id={wardClipId}>
          <circle cx={xPct} cy={yPct} r={iconR} />
        </clipPath>
      </defs>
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
          strokeDasharray={isControl ? undefined : `${1.0 * invScale} ${0.8 * invScale}`}
          pointerEvents="none"
        />
      )}
      <circle
        cx={xPct}
        cy={yPct}
        r={iconR + 0.42 * invScale}
        fill="#0C1510"
        stroke={color}
        strokeWidth={(isControl ? 0.58 : 0.48) * invScale}
      />
      <image
        href={wardImgHref}
        x={xPct - iconR}
        y={yPct - iconR}
        width={iconR * 2}
        height={iconR * 2}
        clipPath={`url(#${wardClipId})`}
        preserveAspectRatio="xMidYMid slice"
      />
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
};

export const RiftMapWardsAndEventsLayer: React.FC<RiftMapWardsAndEventsLayerProps> = ({
  ddragonVersion,
  showWards,
  wardPins,
  focusTarget,
  focusProjected,
  spotlightMode,
  microEvents,
  liveClockSec,
  invScale,
}) => {
  const visibleMicroEvents =
    spotlightMode && typeof liveClockSec === 'number'
      ? microEvents.filter(
          (me) =>
            me.type !== 'ward_placed' &&
            me.type !== 'ward_cleared' &&
            me.timestampSec <= liveClockSec
        )
      : [];

  return (
    <>
      {showWards &&
        wardPins.map((wp, wIdx) => (
          <WardPinNode
            key={`ward-${wp.timestampSec}-${wp.x}-${wp.y}-${wIdx}`}
            wp={wp}
            wIdx={wIdx}
            ddragonVersion={ddragonVersion}
            liveClockSec={liveClockSec}
            invScale={invScale}
          />
        ))}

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

      {typeof liveClockSec === 'number' &&
        visibleMicroEvents.map((me, eIdx) => {
          const { xPct, yPct } = projectRiftCoord(me.x, me.y);
          const isFresh = liveClockSec - me.timestampSec <= 5;
          const evColor = me.team === 'ally' ? '#84CC16' : '#FB7185';
          return (
            <g key={`micro-${me.timestampSec}-${me.x}-${eIdx}`} pointerEvents="none">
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
                {getMicroEventGlyph(me.type)}
              </text>
            </g>
          );
        })}
    </>
  );
};
