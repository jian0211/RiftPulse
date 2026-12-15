import { Skull } from 'lucide-react';
import type React from 'react';
import { useRef } from 'react';
import {
  formatClock,
  type StoryChapterBinding,
  type VisionAnalysisDataset,
  type VisionDeathEvent,
} from '../../../entities/vision-replay/index.ts';

interface StoryScrubberTrackProps {
  dataset: VisionAnalysisDataset;
  chapters: StoryChapterBinding[];
  activeChapterId: string | null;
  activeRewindDeathId: string | null;
  duration: number;
  progressPct: number;
  phaseShiftPct: number;
  onSeek: (sec: number) => void;
  onSelectChapter: (chapter: StoryChapterBinding, mode?: 'event' | 'cause') => void;
  onRewindToDeath: (death: VisionDeathEvent) => void;
}

const MACRO_STAGES = [
  { label: '초반 라인전', startRatio: 0, endRatio: 0.22 },
  { label: '첫 오브젝트', startRatio: 0.22, endRatio: 0.38 },
  { label: '포탑 공방', startRatio: 0.38, endRatio: 0.56 },
  { label: '전환 · 운영', startRatio: 0.56, endRatio: 0.72 },
  { label: '대형 셋업', startRatio: 0.72, endRatio: 0.88 },
  { label: '후반 결전', startRatio: 0.88, endRatio: 1 },
];

function getChapterPinToneClass(
  tone: StoryChapterBinding['beat']['tone'],
  isActive: boolean
): string {
  if (tone === 'lime') {
    return isActive
      ? 'bg-[#84CC16] border-white text-[#0B140E]'
      : 'bg-[#1B3318] border-[#84CC16] text-[#BEF264]';
  }
  if (tone === 'warn') {
    return isActive
      ? 'bg-[#F59E0B] border-white text-[#0B140E]'
      : 'bg-[#2E210C] border-[#F59E0B] text-[#FCD34D]';
  }
  return isActive
    ? 'bg-[#E11D48] border-white text-white'
    : 'bg-[#3A111D] border-[#FB7185] text-[#FDA4AF]';
}

function getDeathPinClass(isSelected: boolean, afterPhaseShift: boolean): string {
  if (isSelected) return 'bg-[#E11D48] border-white text-white scale-115 shadow-lg';
  if (afterPhaseShift) return 'bg-[#3F0D1D] border-[#FB7185] text-[#FDA4AF] hover:scale-110';
  return 'bg-[#27181E] border-[#9F5566] text-[#D498A5] hover:scale-105';
}

export const StoryScrubberTrack: React.FC<StoryScrubberTrackProps> = ({
  dataset,
  chapters,
  activeChapterId,
  activeRewindDeathId,
  duration,
  progressPct,
  phaseShiftPct,
  onSeek,
  onSelectChapter,
  onRewindToDeath,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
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
            const toneCls = getChapterPinToneClass(ch.beat.tone, isActive);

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
            const widthPct = Math.max(
              1.4,
              ((obj.timestampSec - obj.setupStartSec) / duration) * 100
            );
            return (
              <button
                key={obj.id}
                type="button"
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
              >
                <span className="sr-only">{obj.label} 셋업 구간</span>
              </button>
            );
          })}

          {dataset.blindSpots.map((bs) => {
            const leftPct = (bs.startSec / duration) * 100;
            const widthPct = Math.max(1, ((bs.endSec - bs.startSec) / duration) * 100);
            return (
              <div
                key={`bs-${bs.startSec}-${bs.endSec}`}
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
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full flex items-center justify-center border transition-transform cursor-pointer ${getDeathPinClass(
                  isSelected,
                  d.afterPhaseShift
                )}`}
              >
                <Skull className="w-2.5 h-2.5" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
