import React, { useRef } from 'react';
import {
  Eye,
  FastForward,
  GitBranch,
  Pause,
  Play,
  Rewind,
  Skull,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatClock, interpolateGoldDiffAt } from '../../lib/vision/visionAnalyzer';
import type { StoryChapterBinding } from '../../lib/vision/storyVisionBridge';
import type {
  VisionAnalysisDataset,
  VisionDeathEvent,
  VisionIntentId,
  VisionPerspectiveMode,
} from '../../lib/vision/visionTypes';
import { VISION_INTENT_GUIDES } from '../../lib/vision/visionZones';

export type IntentLensMode = 'auto' | 'manual' | 'off';

interface UnifiedStoryScrubberProps {
  dataset: VisionAnalysisDataset;
  chapters: StoryChapterBinding[];
  activeChapterId: string | null;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2 | 4;
  activeRewindDeathId: string | null;
  lensMode: IntentLensMode;
  manualIntents: Set<VisionIntentId>;
  autoIntentReason: string;
  visionPerspective: VisionPerspectiveMode;
  zoomToFocus: boolean;
  showChampionTrails: boolean;
  showEnemyWards: boolean;
  onSeek: (sec: number) => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onSelectChapter: (chapter: StoryChapterBinding, mode?: 'event' | 'cause') => void;
  onRewindToDeath: (death: VisionDeathEvent) => void;
  onSelectAutoLens: () => void;
  onTurnOffLens: () => void;
  onToggleManualIntent: (intent: VisionIntentId) => void;
  onChangeVisionPerspective: (mode: VisionPerspectiveMode) => void;
  onToggleZoomToFocus: () => void;
  onToggleChampionTrails: () => void;
  onToggleEnemyWards: () => void;
}

const MACRO_STAGES = [
  { label: '초반 라인전', startRatio: 0, endRatio: 0.22 },
  { label: '첫 오브젝트', startRatio: 0.22, endRatio: 0.38 },
  { label: '포탑 공방', startRatio: 0.38, endRatio: 0.56 },
  { label: '전환 · 운영', startRatio: 0.56, endRatio: 0.72 },
  { label: '대형 셋업', startRatio: 0.72, endRatio: 0.88 },
  { label: '후반 결전', startRatio: 0.88, endRatio: 1 },
];

export const UnifiedStoryScrubber: React.FC<UnifiedStoryScrubberProps> = ({
  dataset,
  chapters,
  activeChapterId,
  currentTimeSec,
  isPlaying,
  playbackSpeed,
  activeRewindDeathId,
  lensMode,
  manualIntents,
  autoIntentReason,
  visionPerspective,
  zoomToFocus,
  showChampionTrails,
  showEnemyWards,
  onSeek,
  onTogglePlay,
  onChangeSpeed,
  onSelectChapter,
  onRewindToDeath,
  onSelectAutoLens,
  onTurnOffLens,
  onToggleManualIntent,
  onChangeVisionPerspective,
  onToggleZoomToFocus,
  onToggleChampionTrails,
  onToggleEnemyWards,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const duration = Math.max(60, dataset.sourceMeta.durationSec);
  const progressPct = Math.min(100, Math.max(0, (currentTimeSec / duration) * 100));
  const phaseShiftPct = Math.min(100, Math.max(0, (dataset.phaseShift.timestampSec / duration) * 100));
  const liveGoldDiff = interpolateGoldDiffAt(dataset.frames, currentTimeSec);
  const isAfterPhaseShift = currentTimeSec >= dataset.phaseShift.timestampSec;

  const allyDeaths = dataset.deaths.filter((d) => d.isAllyDeath);

  const seekFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(Math.round(ratio * duration));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    seekFromClientX(e.clientX);
  };

  return (
    <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3.5">
      {/* Row 1: Continuous 0:00 -> END Playback Controls + Live Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? '일시정지' : '재생'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#84CC16] hover:bg-[#9BE22B] text-[#0B140E] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? '일시정지' : '연속 재생'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTimeSec - 30))}
            title="30초 뒤로 이동"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#1A2B20] hover:bg-[#22382A] border border-[#2C4736] text-xs font-mono text-[#D7E4DA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rewind className="w-3.5 h-3.5" />
            <span>-30s</span>
          </button>

          <button
            type="button"
            onClick={() => onSeek(Math.min(duration, currentTimeSec + 30))}
            title="30초 앞으로 이동"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#1A2B20] hover:bg-[#22382A] border border-[#2C4736] text-xs font-mono text-[#D7E4DA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>+30s</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>

          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
            role="group"
            aria-label="재생 배속"
          >
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`px-2 py-1 text-[11px] font-mono font-bold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playbackSpeed === spd
                    ? 'bg-[#263D2E] text-[#84CC16]'
                    : 'text-[#8EA495] hover:text-[#F2F7F3]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
          <span className="text-[#F2F7F3] font-bold text-sm">
            {formatClock(currentTimeSec)}
            <span className="text-[#7D9484] font-normal"> / {formatClock(duration)}</span>
          </span>
          <span className="text-[#4B6353]" aria-hidden="true">
            ·
          </span>
          <span
            className={`font-bold ${
              liveGoldDiff >= 500
                ? 'text-[#84CC16]'
                : liveGoldDiff <= -500
                  ? 'text-[#FB7185]'
                  : 'text-[#CBD8CF]'
            }`}
          >
            {liveGoldDiff >= 0 ? '+' : ''}
            {liveGoldDiff.toLocaleString()}G
          </span>
          <span className="text-[#4B6353]" aria-hidden="true">
            ·
          </span>
          <span className={isAfterPhaseShift ? 'text-[#84CC16] font-bold' : 'text-[#9EB3A4]'}>
            {isAfterPhaseShift ? '⚡ 15분+ 의도 시야' : '초반 점 시야'}
          </span>
        </div>
      </div>

      {/* Row 2: Dual-Layer 0:00 -> END Interactive Chapter & Vision Scrubber */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative rounded-xl bg-[#0B140E] border border-[#263D2E] px-3 py-3 space-y-2.5 cursor-pointer select-none"
      >
        {/* Phase Shift Vertical Gate */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#84CC16] z-20 pointer-events-none"
          style={{ left: `${phaseShiftPct}%` }}
        >
          <div className="absolute -top-2.5 -translate-x-1/2 px-2 py-0.5 rounded bg-[#132118] border border-[#84CC16] text-[10px] font-mono font-bold text-[#BEF264] whitespace-nowrap">
            ⚡ 전환점 {formatClock(dataset.phaseShift.timestampSec)}
          </div>
        </div>

        {/* Playhead Needle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#F2F7F3] z-30 pointer-events-none"
          style={{ left: `${progressPct}%` }}
        >
          <div className="w-3 h-3 rounded-full bg-[#F2F7F3] border-2 border-[#0B140E] -translate-x-[5px] -translate-y-1 shadow" />
        </div>

        {/* Upper Track: Story Chapters + T-30s Cause Windows */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#7D9484]">
            <span>스토리 챕터</span>
            <span className="font-mono tabular-nums">{chapters.length}개</span>
          </div>
          <div className="relative h-9 rounded-lg bg-[#111E16] border border-[#213629]">
            <div className="absolute inset-0 flex overflow-hidden rounded-lg pointer-events-none">
              {MACRO_STAGES.map((stage, idx) => (
                <div
                  key={stage.label}
                  style={{ width: `${(stage.endRatio - stage.startRatio) * 100}%` }}
                  className={`h-full flex items-end justify-center pb-0.5 px-1 text-[9.5px] truncate border-r border-[#1F3427] last:border-r-0 ${
                    idx >= 3 ? 'bg-[#15261C]/65 text-[#6F8777]' : 'text-[#546B5C]'
                  }`}
                >
                  <span className="hidden sm:inline truncate">{stage.label}</span>
                </div>
              ))}
              <div
                className="absolute top-0 bottom-0 left-0 bg-[#84CC16]/10"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {chapters
              .filter((ch) => ch.afterPhaseShift)
              .map((ch) => {
                const leftPct = (ch.causeWindowStartSec / duration) * 100;
                const widthPct = Math.max(
                  1.4,
                  ((ch.beat.timestampSec - ch.causeWindowStartSec) / duration) * 100
                );
                return (
                  <button
                    key={`cause-${ch.beat.id}`}
                    type="button"
                    title={`${ch.beat.title} 원인 구간 (${formatClock(ch.causeWindowStartSec)}~${formatClock(ch.beat.timestampSec)}) — 클릭 시 T-30s 원인 시점으로 이동`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectChapter(ch, 'cause');
                    }}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className="absolute top-1 bottom-1 z-10 rounded-l bg-[#F59E0B]/28 border border-[#F59E0B]/65 hover:bg-[#F59E0B]/45 transition-colors cursor-pointer"
                  >
                    <span className="sr-only">{ch.beat.title} T-30s 원인 구간</span>
                  </button>
                );
              })}

            {chapters.map((ch) => {
              const leftPct = Math.min(98.5, Math.max(1.5, (ch.beat.timestampSec / duration) * 100));
              const isActive = activeChapterId === ch.beat.id;
              const toneCls =
                ch.beat.tone === 'lime'
                  ? isActive
                    ? 'bg-[#84CC16] border-white text-[#0B140E]'
                    : 'bg-[#1B3318] border-[#84CC16] text-[#BEF264]'
                  : ch.beat.tone === 'warn'
                    ? isActive
                      ? 'bg-[#F59E0B] border-white text-[#0B140E]'
                      : 'bg-[#2E210C] border-[#F59E0B] text-[#FCD34D]'
                    : isActive
                      ? 'bg-[#E11D48] border-white text-white'
                      : 'bg-[#3A111D] border-[#FB7185] text-[#FDA4AF]';

              return (
                <button
                  key={`pin-${ch.beat.id}`}
                  type="button"
                  title={`#${ch.index + 1} ${ch.beat.clock} ${ch.beat.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectChapter(ch, 'event');
                  }}
                  style={{ left: `${leftPct}%` }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full flex items-center justify-center border font-mono text-[10px] font-extrabold transition-transform cursor-pointer ${toneCls} ${
                    isActive ? 'scale-115 shadow-lg' : 'hover:scale-110'
                  }`}
                >
                  {ch.index + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lower Track: Objective T-60s Setup Windows + Blind Spots + Ally Death T-30s Pins */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#7D9484]">
            <span>오브젝트 · 데스</span>
            <span className="font-mono tabular-nums">데스 {allyDeaths.length}회</span>
          </div>
          <div className="relative h-8 rounded-lg bg-[#111E16] border border-[#213629]">
            {dataset.objectives.map((obj) => {
              const leftPct = (obj.setupStartSec / duration) * 100;
              const widthPct = Math.max(1.4, ((obj.timestampSec - obj.setupStartSec) / duration) * 100);
              return (
                <div
                  key={obj.id}
                  title={`${obj.label} 셋업 (${formatClock(obj.setupStartSec)}~${formatClock(obj.timestampSec)}) · ${obj.verdictLabel}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeek(obj.setupStartSec);
                  }}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-1 bottom-1 rounded border transition-colors cursor-pointer ${
                    obj.hasPreviewCoverage
                      ? 'bg-[#84CC16]/22 border-[#84CC16]/55 hover:bg-[#84CC16]/35'
                      : 'bg-[#F59E0B]/22 border-[#F59E0B]/60 hover:bg-[#F59E0B]/35'
                  }`}
                />
              );
            })}

            {dataset.blindSpots.map((bs, idx) => {
              const leftPct = (bs.startSec / duration) * 100;
              const widthPct = Math.max(1, ((bs.endSec - bs.startSec) / duration) * 100);
              return (
                <div
                  key={`bs-${idx}`}
                  title={`시야 공백기: ${bs.reason}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className="absolute bottom-0 h-1.5 bg-[#FB7185]/45 pointer-events-none"
                />
              );
            })}

            {allyDeaths.map((d) => {
              const leftPct = Math.min(99, Math.max(1, (d.timestampSec / duration) * 100));
              const isSelected = activeRewindDeathId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  title={`${formatClock(d.timestampSec)} ${d.victimLabel} 데스 — 클릭 시 30초 전(${formatClock(d.rewind.rewindSec)}) 역추적`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRewindToDeath(d);
                  }}
                  style={{ left: `${leftPct}%` }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full flex items-center justify-center border transition-transform cursor-pointer ${
                    isSelected
                      ? 'bg-[#E11D48] border-white text-white scale-115 shadow-lg'
                      : d.afterPhaseShift
                        ? 'bg-[#3F0D1D] border-[#FB7185] text-[#FDA4AF] hover:scale-110'
                        : 'bg-[#27181E] border-[#9F5566] text-[#D498A5] hover:scale-105'
                  }`}
                >
                  <Skull className="w-2.5 h-2.5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Detailed Controls Below Scrubber (Vision Perspective + Intent Lens + View Toggles) */}
      <div className="pt-2 border-t border-[#213629] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Team Vision Perspective Switcher (Both / Our Team / Enemy Team) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#7D9484] mr-0.5 whitespace-nowrap">
              시야 기준
            </span>
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
              role="group"
              aria-label="시야 기준 전환"
            >
              {(
                [
                  { id: 'both', label: '전체 보기' },
                  { id: 'ally', label: '우리팀 시야' },
                  { id: 'enemy', label: '상대팀 시야' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeVisionPerspective(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    visionPerspective === opt.id
                      ? opt.id === 'enemy'
                        ? 'bg-[#BE123C]/45 text-[#FFE4E6] border border-[#FB7185]/55'
                        : 'bg-[#84CC16] text-[#0B140E] border border-[#84CC16]'
                      : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Map View Detail Toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleZoomToFocus}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                zoomToFocus
                  ? 'bg-[#1D3525] text-[#BEF264] border-[#84CC16]/60'
                  : 'bg-[#0E1912] text-[#9EB3A4] border-[#263D2E] hover:text-[#F2F7F3]'
              }`}
            >
              {zoomToFocus ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
              <span>{zoomToFocus ? '교전 줌 ON' : '전체 맵'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleChampionTrails}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showChampionTrails
                  ? 'bg-[#1D3525] text-[#F2F7F3] border-[#355541]'
                  : 'bg-[#0E1912] text-[#7D9484] border-[#263D2E]'
              }`}
            >
              <GitBranch className="w-3 h-3" />
              <span>이동 궤적</span>
            </button>

            {visionPerspective === 'both' && (
              <button
                type="button"
                onClick={onToggleEnemyWards}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showEnemyWards
                    ? 'bg-[#1D3525] text-[#F2F7F3] border-[#355541]'
                    : 'bg-[#0E1912] text-[#7D9484] border-[#263D2E]'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>적 와드</span>
              </button>
            )}
          </div>
        </div>

        {/* Vision Intent Lens Selector Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#1B2E22]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#7D9484] mr-0.5 whitespace-nowrap">
              시야 의도 구역
            </span>
            <button
              type="button"
              onClick={onSelectAutoLens}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lensMode === 'auto'
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                  : 'bg-[#0E1912] text-[#9EB3A4] border-[#263D2E] hover:text-[#F2F7F3]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>자동 맥락</span>
            </button>

            {VISION_INTENT_GUIDES.map((g) => {
              const active = lensMode === 'manual' && manualIntents.has(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onToggleManualIntent(g.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1D3525] text-[#ECFCCB] border-[#84CC16]'
                      : 'bg-[#0E1912] text-[#9EB3A4] border-[#263D2E] hover:text-[#F2F7F3]'
                  }`}
                >
                  {g.title.replace(' 시야', '')}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onTurnOffLens}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lensMode === 'off'
                  ? 'bg-[#263D2E] text-[#F2F7F3] border-[#4B6353]'
                  : 'bg-[#0E1912] text-[#7D9484] border-[#263D2E] hover:text-[#F2F7F3]'
              }`}
            >
              숨김
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
