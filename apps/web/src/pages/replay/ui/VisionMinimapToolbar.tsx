import { Eye, Layers, RotateCcw } from 'lucide-react';
import type React from 'react';
import {
  formatClock,
  type PlaybackZone,
  type StoryChapterBinding,
  type VisionDeathEvent,
  type VisionPerspectiveMode,
  type VisionSide,
  type VisionWardRecord,
} from '../../../entities/vision-replay/index.ts';
import { type ResolvedParticipantEntry, ROLE_SHORT } from './visionMinimapState.ts';

interface VisionMinimapToolbarProps {
  currentTimeSec: number;
  perspectiveSide: VisionSide;
  enemySide: VisionSide;
  visionPerspective: VisionPerspectiveMode;
  isAfterPhaseShift: boolean;
  hideTopControls: boolean;
  hideSideToggle: boolean;
  phaseLabelOverride?: string;
  showEnemyWards: boolean;
  showChampions: boolean;
  onChangeVisionPerspective?: (mode: VisionPerspectiveMode) => void;
  onToggleSide: (side: VisionSide) => void;
  onToggleInternalEnemyWards: () => void;
  onToggleInternalChampions: () => void;
}

const PERSPECTIVE_OPTS: ReadonlyArray<{ id: VisionPerspectiveMode; label: string }> = [
  { id: 'both', label: '전체' },
  { id: 'ally', label: '우리팀 시야' },
  { id: 'enemy', label: '상대팀 시야' },
];

function getPerspectiveBadgeText(
  visionPerspective: VisionPerspectiveMode,
  perspectiveSide: VisionSide,
  enemySide: VisionSide
): string {
  if (visionPerspective === 'ally') return `우리팀(${perspectiveSide}) 시야 기준`;
  if (visionPerspective === 'enemy') return `상대팀(${enemySide}) 시야 기준`;
  return '양 팀 전체 시야';
}

const VisionToolbarSideControls: React.FC<{
  perspectiveSide: VisionSide;
  visionPerspective: VisionPerspectiveMode;
  hideSideToggle: boolean;
  onChangeVisionPerspective?: (mode: VisionPerspectiveMode) => void;
  onToggleSide: (side: VisionSide) => void;
}> = ({
  perspectiveSide,
  visionPerspective,
  hideSideToggle,
  onChangeVisionPerspective,
  onToggleSide,
}) => {
  if (onChangeVisionPerspective) {
    return (
      <fieldset
        className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
        aria-label="시야 기준 선택"
      >
        {PERSPECTIVE_OPTS.map((opt) => {
          const selectedCls =
            opt.id === 'enemy'
              ? 'bg-[#BE123C]/40 text-[#FDA4AF] border border-[#FB7185]/45'
              : 'bg-[#84CC16] text-[#0B140E] border border-[#84CC16] font-bold';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeVisionPerspective(opt.id)}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                visionPerspective === opt.id
                  ? selectedCls
                  : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </fieldset>
    );
  }
  if (hideSideToggle) return null;

  return (
    <fieldset
      className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
      aria-label="기준 진영 선택"
    >
      <button
        type="button"
        onClick={() => onToggleSide('BLUE')}
        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          perspectiveSide === 'BLUE'
            ? 'bg-[#1D4ED8]/35 text-[#93C5FD] border border-[#3B82F6]/45'
            : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
        }`}
      >
        BLUE 기준
      </button>
      <button
        type="button"
        onClick={() => onToggleSide('RED')}
        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          perspectiveSide === 'RED'
            ? 'bg-[#BE123C]/35 text-[#FDA4AF] border border-[#FB7185]/45'
            : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
        }`}
      >
        RED 기준
      </button>
    </fieldset>
  );
};

export const VisionMinimapToolbar: React.FC<VisionMinimapToolbarProps> = ({
  currentTimeSec,
  perspectiveSide,
  enemySide,
  visionPerspective,
  isAfterPhaseShift,
  hideTopControls,
  hideSideToggle,
  phaseLabelOverride,
  showEnemyWards,
  showChampions,
  onChangeVisionPerspective,
  onToggleSide,
  onToggleInternalEnemyWards,
  onToggleInternalChampions,
}) => {
  const perspectiveBadgeText = getPerspectiveBadgeText(
    visionPerspective,
    perspectiveSide,
    enemySide
  );
  const defaultPhaseLabel = isAfterPhaseShift ? '⚡ 15분+ 의도 시야 단계' : '초반 점 시야 단계';

  return (
    <div className="px-4 py-2.5 border-b border-[#263D2E] flex flex-wrap items-center justify-between gap-2 bg-[#101C14]">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-xs font-bold text-[#F2F7F3] whitespace-nowrap">
          소환사의 협곡 공식 맵
        </span>
        <span className="text-xs text-[#7D9484] font-mono tabular-nums whitespace-nowrap">
          {formatClock(currentTimeSec)} · {perspectiveBadgeText}
        </span>
      </div>

      {hideTopControls ? (
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span
            className={
              isAfterPhaseShift ? 'text-[#84CC16] font-bold' : 'text-[#9EB3A4] font-semibold'
            }
          >
            {phaseLabelOverride || defaultPhaseLabel}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <VisionToolbarSideControls
            perspectiveSide={perspectiveSide}
            visionPerspective={visionPerspective}
            hideSideToggle={hideSideToggle}
            onChangeVisionPerspective={onChangeVisionPerspective}
            onToggleSide={onToggleSide}
          />

          {visionPerspective === 'both' && (
            <button
              type="button"
              onClick={onToggleInternalEnemyWards}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showEnemyWards
                  ? 'bg-[#1A2B20] text-[#F2F7F3] border-[#355541]'
                  : 'bg-[#0E1812] text-[#7D9484] border-[#223629]'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>적 와드</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleInternalChampions}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showChampions
                ? 'bg-[#1A2B20] text-[#F2F7F3] border-[#355541]'
                : 'bg-[#0E1812] text-[#7D9484] border-[#223629]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>챔피언</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface VisionMinimapHudOverlaysProps {
  playbackZone: PlaybackZone;
  activeChapter?: StoryChapterBinding | null;
  secondsUntilChapterEvent: number | null;
  activeRewindDeath: VisionDeathEvent | null;
  currentlyDeadChampions: ResolvedParticipantEntry[];
  hoveredWard: VisionWardRecord | null;
  currentTimeSec: number;
  onClearRewind: () => void;
}

function formatWardTelemetry(ward: VisionWardRecord, currentTimeSec: number): string {
  if (ward.destroyedEarly && currentTimeSec >= ward.endSec) {
    return `조기 파괴됨 (유지 ${ward.uptimeSec}초)`;
  }
  if (ward.wardType === 'CONTROL_WARD') {
    return `설치 후 ${Math.max(0, Math.round(currentTimeSec - ward.placedSec))}초 경과 (파괴·교체 전까지 유지)`;
  }
  return `잔여 ${Math.max(0, Math.round(ward.endSec - currentTimeSec))}초 / 총 ${ward.uptimeSec}초`;
}

export const VisionMinimapHudOverlays: React.FC<VisionMinimapHudOverlaysProps> = ({
  playbackZone,
  activeChapter,
  secondsUntilChapterEvent,
  activeRewindDeath,
  currentlyDeadChampions,
  hoveredWard,
  currentTimeSec,
  onClearRewind,
}) => {
  return (
    <>
      {playbackZone === 'cause_window' && activeChapter && !hoveredWard && (
        <div className="absolute top-3 left-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#271C0B]/92 border border-[#F59E0B]/55 text-xs text-[#FEF3C7] flex items-center justify-between gap-2 pointer-events-none">
          <span className="truncate font-bold">
            원인 구간 · {activeChapter.beat.title} {secondsUntilChapterEvent ?? 30}초 전 시야 체크
          </span>
          <span className="font-mono text-[11px] text-[#FCD34D] shrink-0">
            {activeChapter.recommendedIntentLabel}
          </span>
        </div>
      )}

      {activeRewindDeath && playbackZone !== 'cause_window' && !hoveredWard && (
        <div className="absolute top-3 left-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#271019]/92 border border-[#FB7185]/50 text-xs text-[#FFE4E6] flex items-center justify-between gap-2">
          <span className="truncate font-semibold">
            T-30s 역추적 중 · {formatClock(activeRewindDeath.rewind.rewindSec)} 상태 (데스:{' '}
            {formatClock(activeRewindDeath.timestampSec)})
          </span>
          <button
            type="button"
            onClick={onClearRewind}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#3F1624] hover:bg-[#571D31] text-[11px] font-semibold text-[#FFE4E6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>해제</span>
          </button>
        </div>
      )}

      {currentlyDeadChampions.length > 0 && !hoveredWard && (
        <div className="absolute bottom-3 left-3 right-3 z-20 px-3 py-1.5 rounded-xl bg-[#0B140E]/90 border border-[#3F1D28] text-[11px] text-[#FDA4AF] flex flex-wrap items-center gap-x-3 gap-y-1 pointer-events-none">
          <span className="font-bold text-[#FFE4E6]">사망(부활 대기):</span>
          {currentlyDeadChampions.map((d) => (
            <span key={`dead-tag-${d.participantId}`} className="font-mono tabular-nums">
              <span className={d.isAlly ? 'text-[#BEF264]' : 'text-[#FDA4AF]'}>
                {d.isAlly ? '아군' : '적'} {ROLE_SHORT[d.role]}({d.championName})
              </span>{' '}
              {d.state.remainingRespawnSec}초
            </span>
          ))}
        </div>
      )}

      {hoveredWard && (
        <div className="absolute bottom-3 left-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#0B140E]/92 border border-[#2C4736] text-xs text-[#E4EFE7] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="font-semibold">
            {hoveredWard.isAlly ? '아군' : '적군'} {hoveredWard.wardLabel} ·{' '}
            {hoveredWard.actorLabel}
            {hoveredWard.positionEstimated && (
              <span className="ml-1.5 text-[10px] font-normal text-[#8EA495]">
                (설치자 동선 추정)
              </span>
            )}
          </div>
          <div className="font-mono tabular-nums text-[11px] text-[#9EB3A4]">
            {hoveredWard.zoneLabel} · {formatWardTelemetry(hoveredWard, currentTimeSec)}
          </div>
        </div>
      )}
    </>
  );
};
