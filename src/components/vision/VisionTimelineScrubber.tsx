import React, { useRef } from 'react';
import { FastForward, Pause, Play, Rewind, Skull } from 'lucide-react';
import { formatClock, interpolateGoldDiffAt } from '../../lib/vision/visionAnalyzer';
import type { VisionAnalysisDataset, VisionDeathEvent } from '../../lib/vision/visionTypes';

interface VisionTimelineScrubberProps {
  dataset: VisionAnalysisDataset;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2 | 4;
  activeRewindDeathId: string | null;
  onSeek: (sec: number) => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onRewindToDeath: (death: VisionDeathEvent) => void;
}

const MACRO_STAGES = [
  { label: '1. 초반 라인전', startRatio: 0, endRatio: 0.22 },
  { label: '2. 첫 오브젝트', startRatio: 0.22, endRatio: 0.38 },
  { label: '3. 포탑 공방', startRatio: 0.38, endRatio: 0.56 },
  { label: '4. 전환 · 운영', startRatio: 0.56, endRatio: 0.72 },
  { label: '5. 대형 셋업', startRatio: 0.72, endRatio: 0.88 },
  { label: '6. 후반 결전', startRatio: 0.88, endRatio: 1 },
];

export const VisionTimelineScrubber: React.FC<VisionTimelineScrubberProps> = ({
  dataset,
  currentTimeSec,
  isPlaying,
  playbackSpeed,
  activeRewindDeathId,
  onSeek,
  onTogglePlay,
  onChangeSpeed,
  onRewindToDeath,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const duration = Math.max(60, dataset.sourceMeta.durationSec);
  const progressPct = Math.min(100, Math.max(0, (currentTimeSec / duration) * 100));
  const phaseShiftPct = Math.min(100, Math.max(0, (dataset.phaseShift.timestampSec / duration) * 100));
  const liveGoldDiff = interpolateGoldDiffAt(dataset.frames, currentTimeSec);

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
    <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Top Playback Controls + Key Moment Jump Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? '일시정지' : '재생'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#84CC16] hover:bg-[#9BE22B] text-[#0B140E] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? '일시정지' : '타임라인 재생'}</span>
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

          {/* Playback Speed Selector */}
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
                className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        {/* Live Clock + Gold Diff Readout */}
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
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
            골드 {liveGoldDiff >= 0 ? '+' : ''}
            {liveGoldDiff.toLocaleString()}G
          </span>
          <span className="text-[#4B6353]" aria-hidden="true">
            ·
          </span>
          <span className={currentTimeSec >= dataset.phaseShift.timestampSec ? 'text-[#84CC16]' : 'text-[#9EB3A4]'}>
            {currentTimeSec >= dataset.phaseShift.timestampSec ? '전환점 이후 (운영)' : '전환점 이전 (라인전)'}
          </span>
        </div>
      </div>

      {/* Key Moment Quick Jump Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-[#7D9484] mr-1 whitespace-nowrap">핵심 구간 점프</span>
        {dataset.keyMoments.map((km) => {
          const linkedDeath = km.deathId ? dataset.deaths.find((d) => d.id === km.deathId) : null;
          return (
            <button
              key={km.id}
              type="button"
              onClick={() => {
                if (linkedDeath) {
                  onRewindToDeath(linkedDeath);
                } else {
                  onSeek(km.timestampSec);
                }
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                km.tone === 'rose'
                  ? 'bg-[#2A1019] border-[#FB7185]/35 text-[#FDA4AF] hover:bg-[#3A1623]'
                  : km.tone === 'amber'
                    ? 'bg-[#261D0D] border-[#F59E0B]/35 text-[#FCD34D] hover:bg-[#362811]'
                    : 'bg-[#17281B] border-[#84CC16]/35 text-[#BEF264] hover:bg-[#203826]'
              }`}
            >
              {km.label}
            </button>
          );
        })}
      </div>

      {/* Dual-Layer Interactive Scrubber Surface */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative rounded-xl bg-[#0B140E] border border-[#263D2E] px-3 py-3 space-y-2.5 cursor-pointer select-none"
      >
        {/* Phase Shift Vertical Reference Line */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#84CC16] z-20 pointer-events-none"
          style={{ left: `${phaseShiftPct}%` }}
        >
          <div className="absolute -top-2.5 -translate-x-1/2 px-2 py-0.5 rounded bg-[#132118] border border-[#84CC16] text-[10px] font-mono font-bold text-[#BEF264] whitespace-nowrap">
            전환점 {formatClock(dataset.phaseShift.timestampSec)}
          </div>
        </div>

        {/* Playhead Needle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#F2F7F3] z-30 pointer-events-none"
          style={{ left: `${progressPct}%` }}
        >
          <div className="w-3 h-3 rounded-full bg-[#F2F7F3] border-2 border-[#0B140E] -translate-x-[5px] -translate-y-1 shadow" />
        </div>

        {/* Track 1: Macro 6-Stage Flow */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#7D9484]">
            <span>상단 트랙 · 거시적 6단계 흐름 &amp; 15분 전환점 기준선</span>
            <span className="font-mono tabular-nums">00:00 → {formatClock(duration)}</span>
          </div>
          <div className="relative h-8 rounded-lg bg-[#111E16] border border-[#213629] overflow-hidden flex">
            {MACRO_STAGES.map((stage, idx) => (
              <div
                key={stage.label}
                style={{ width: `${(stage.endRatio - stage.startRatio) * 100}%` }}
                className={`h-full flex items-center justify-center px-1 text-[10px] font-medium truncate border-r border-[#1F3427] last:border-r-0 ${
                  idx >= 3 ? 'bg-[#15261C]/70 text-[#A7BEA9]' : 'text-[#738A7B]'
                }`}
              >
                <span className="hidden sm:inline truncate">{stage.label}</span>
              </div>
            ))}
            {/* Active Progress Fill */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-[#84CC16]/12 pointer-events-none"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Track 2: Objective T-60s ~ T-0s Setup Highlights + Clickable Death Markers */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#7D9484]">
            <span>하단 트랙 · 오브젝트 T-60s~T-0s 셋업 구간 (앰버) &amp; 아군 데스 마커 (클릭 시 T-30s 역추적)</span>
            <span className="font-mono tabular-nums">아군 데스 {allyDeaths.length}회</span>
          </div>
          <div className="relative h-10 rounded-lg bg-[#111E16] border border-[#213629]">
            {/* Objective T-60s ~ T-0s Setup Bands */}
            {dataset.objectives.map((obj) => {
              const leftPct = (obj.setupStartSec / duration) * 100;
              const widthPct = Math.max(1.5, ((obj.timestampSec - obj.setupStartSec) / duration) * 100);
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
                      ? 'bg-[#84CC16]/25 border-[#84CC16]/60 hover:bg-[#84CC16]/35'
                      : 'bg-[#F59E0B]/25 border-[#F59E0B]/65 hover:bg-[#F59E0B]/40'
                  }`}
                >
                  <span className="sr-only">{obj.label} 셋업 구간</span>
                </div>
              );
            })}

            {/* Post-Phase-Shift Blind Spot Subtle Shading */}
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

            {/* Clickable Ally Death Markers (Triggers T-30s Rewind Snapshot) */}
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
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full flex items-center justify-center border transition-transform cursor-pointer ${
                    isSelected
                      ? 'bg-[#E11D48] border-white text-white scale-115 shadow-lg'
                      : d.afterPhaseShift
                        ? 'bg-[#3F0D1D] border-[#FB7185] text-[#FDA4AF] hover:scale-110'
                        : 'bg-[#27181E] border-[#9F5566] text-[#D498A5] hover:scale-105'
                  }`}
                >
                  <Skull className="w-3 h-3" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
