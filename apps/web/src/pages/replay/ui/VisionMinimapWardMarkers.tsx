import type React from 'react';
import {
  projectToSvg1000,
  type VisionSide,
  type VisionWardRecord,
} from '../../../entities/vision-replay/index.ts';

function getWardColors(isAlly: boolean, isControl: boolean): { stroke: string; grad: string } {
  if (isAlly) {
    return isControl
      ? { stroke: '#C084FC', grad: 'url(#vs-ward-control)' }
      : { stroke: '#84CC16', grad: 'url(#vs-ward-ally)' };
  }
  return { stroke: isControl ? '#F472B6' : '#FB7185', grad: 'url(#vs-ward-enemy)' };
}

function getWardVisionRadiusSvg(observerTeam: VisionSide | null, isControl: boolean): number {
  if (observerTeam) return isControl ? 74 : 70;
  return isControl ? 66 : 58;
}

export const ActiveWardMarker: React.FC<{
  ward: VisionWardRecord;
  currentTimeSec: number;
  observerTeam: VisionSide | null;
  onHoverWard: (wardId: string | null) => void;
}> = ({ ward: w, currentTimeSec, observerTeam, onHoverWard }) => {
  const pt = projectToSvg1000(w.x, w.y);
  const isControl = w.wardType === 'CONTROL_WARD';
  const { stroke: strokeColor, grad: visionGrad } = getWardColors(w.isAlly, isControl);
  const ageSec = Math.max(0, currentTimeSec - w.placedSec);
  const remainingRatio = isControl
    ? 1
    : Math.max(0.05, Math.min(1, (w.endSec - currentTimeSec) / Math.max(1, w.maxDurationSec)));
  const ringR = 16.5;
  const circumference = 2 * Math.PI * ringR;
  const dashOffset = circumference * (1 - remainingRatio);
  const hasAntiPattern = w.antiPatterns.length > 0;
  const visionRadiusSvg = getWardVisionRadiusSvg(observerTeam, isControl);

  return (
    <a
      href={`#ward-${w.id}`}
      onClick={(e) => e.preventDefault()}
      onMouseEnter={() => onHoverWard(w.id)}
      onMouseLeave={() => onHoverWard(null)}
      className="cursor-pointer"
    >
      <circle cx={pt.sx} cy={pt.sy} r={visionRadiusSvg} fill={visionGrad} pointerEvents="none" />
      {ageSec <= 5 && (
        <circle
          cx={pt.sx}
          cy={pt.sy}
          r={26 + ageSec * 4.5}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeOpacity={Math.max(0.15, 0.9 - ageSec * 0.16)}
          pointerEvents="none"
        />
      )}
      <circle
        cx={pt.sx}
        cy={pt.sy}
        r={ringR + 2}
        fill="#0B140E"
        stroke="#263D2E"
        strokeWidth="1.5"
      />
      <circle cx={pt.sx} cy={pt.sy} r={ringR} fill="none" stroke="#24382B" strokeWidth="3.5" />
      <circle
        cx={pt.sx}
        cy={pt.sy}
        r={ringR}
        fill="none"
        stroke={hasAntiPattern ? '#FB7185' : strokeColor}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform={`rotate(-90 ${pt.sx} ${pt.sy})`}
      />
      <circle cx={pt.sx} cy={pt.sy} r="8" fill={strokeColor} fillOpacity="0.22" />
      <text
        x={pt.sx}
        y={pt.sy + 5}
        textAnchor="middle"
        fontSize="13"
        fontWeight="800"
        fontFamily="monospace"
        fill={strokeColor}
      >
        {isControl ? 'C' : 'W'}
      </text>
      {hasAntiPattern && (
        <circle
          cx={pt.sx + 13}
          cy={pt.sy - 13}
          r="6"
          fill="#E11D48"
          stroke="#0B140E"
          strokeWidth="1.5"
        />
      )}
    </a>
  );
};

export const DestroyedWardMarker: React.FC<{
  ward: VisionWardRecord;
  onHoverWard: (wardId: string | null) => void;
}> = ({ ward: w, onHoverWard }) => {
  const pt = projectToSvg1000(w.x, w.y);
  const badgeWidth = 148;
  const badgeX = Math.max(10, Math.min(1000 - badgeWidth - 10, pt.sx - badgeWidth / 2));
  const badgeY = pt.sy > 88 ? pt.sy - 48 : pt.sy + 24;

  return (
    <a
      href={`#destroyed-ward-${w.id}`}
      onClick={(e) => e.preventDefault()}
      onMouseEnter={() => onHoverWard(w.id)}
      onMouseLeave={() => onHoverWard(null)}
      className="cursor-pointer"
    >
      <circle
        cx={pt.sx}
        cy={pt.sy}
        r="30"
        fill="#F43F5E"
        fillOpacity="0.24"
        className="rp-pulse-ring"
      />
      <circle
        cx={pt.sx}
        cy={pt.sy}
        r="15"
        fill="#2A0E17"
        stroke="#FB7185"
        strokeWidth="2.4"
        strokeDasharray="4 3"
      />
      <line
        x1={pt.sx - 6}
        y1={pt.sy - 6}
        x2={pt.sx + 6}
        y2={pt.sy + 6}
        stroke="#FDA4AF"
        strokeWidth="2.6"
      />
      <line
        x1={pt.sx + 6}
        y1={pt.sy - 6}
        x2={pt.sx - 6}
        y2={pt.sy + 6}
        stroke="#FDA4AF"
        strokeWidth="2.6"
      />
      <rect
        x={badgeX}
        y={badgeY}
        width={badgeWidth}
        height="24"
        rx="6"
        fill="#2D0C17"
        stroke="#FB7185"
        strokeWidth="1.4"
      />
      <text
        x={badgeX + badgeWidth / 2}
        y={badgeY + 16}
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fontFamily="monospace"
        fill="#FFE4E6"
      >
        {`파괴됨 (유지 ${w.uptimeSec}초)`}
      </text>
    </a>
  );
};
