import { Compass, Eye, Flame, Maximize2, Route, ZoomIn, ZoomOut } from 'lucide-react';
import type React from 'react';
import { clamp, type RiftFocusTarget, toneHex } from './riftMapGeometry.ts';

interface RiftMapControlsProps {
  zoom: number;
  hasRoute: boolean;
  hasDeaths: boolean;
  showRoute: boolean;
  showHeatmap: boolean;
  tacticalDim: boolean;
  onToggleRoute: () => void;
  onToggleHeatmap: () => void;
  onToggleTacticalDim: () => void;
  onZoomChange: (nextZoom: number) => void;
  onResetView: () => void;
}

export const RiftMapControls: React.FC<RiftMapControlsProps> = ({
  zoom,
  hasRoute,
  hasDeaths,
  showRoute,
  showHeatmap,
  tacticalDim,
  onToggleRoute,
  onToggleHeatmap,
  onToggleTacticalDim,
  onZoomChange,
  onResetView,
}) => (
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
      {hasRoute && (
        <button
          type="button"
          onClick={onToggleRoute}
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

      {hasDeaths && (
        <button
          type="button"
          onClick={onToggleHeatmap}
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
        onClick={onToggleTacticalDim}
        title="원본 맵 / 전술 대비 모드 전환"
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1B2F22] hover:bg-[#243D2D] text-[#D9F99D] border border-[#2A4534] transition-colors cursor-pointer"
      >
        <Eye className="w-3 h-3" />
        <span>{tacticalDim ? '전술 대비' : '원본 맵'}</span>
      </button>

      <div className="inline-flex items-center rounded-full bg-[#1B2F22] border border-[#2A4534] p-0.5">
        <button
          type="button"
          onClick={() => onZoomChange(clamp(zoom - 0.45, 1, 3.0))}
          aria-label="축소"
          className="p-1 text-[#A3B8A9] hover:text-white cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(clamp(zoom + 0.45, 1, 3.0))}
          aria-label="확대"
          className="p-1 text-[#A3B8A9] hover:text-white cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onResetView}
          aria-label="전체 보기"
          title="1.0x 전체 맵으로 리셋"
          className="p-1 text-[#A3B8A9] hover:text-[#84CC16] cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  </div>
);

interface RiftMapHudOverlaysProps {
  zoom: number;
  focusTarget: RiftFocusTarget | null;
}

export const RiftMapHudOverlays: React.FC<RiftMapHudOverlaysProps> = ({ zoom, focusTarget }) => (
  <>
    {zoom > 1.05 && (
      <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#132118]/85 backdrop-blur-md border border-[#2A4534] text-[11px] font-mono text-[#D9F99D] flex items-center gap-1.5 pointer-events-none">
        <Compass className="w-3 h-3 text-[#84CC16]" />
        <span>드래그로 시점 이동</span>
      </div>
    )}

    {focusTarget?.title && (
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
            <span className="text-xs font-bold text-[#F7FAF7] truncate">{focusTarget.title}</span>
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
  </>
);

export const RiftSvgDefs: React.FC = () => (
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
);
