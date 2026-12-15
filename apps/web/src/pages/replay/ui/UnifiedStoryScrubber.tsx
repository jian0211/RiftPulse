import { FastForward, Pause, Play, Rewind } from 'lucide-react';
import type React from 'react';
import {
  formatClock,
  interpolateGoldDiffAt,
  type StoryChapterBinding,
  type VisionAnalysisDataset,
  type VisionDeathEvent,
  type VisionIntentId,
  type VisionPerspectiveMode,
} from '../../../entities/vision-replay/index.ts';
import { type IntentLensMode, StoryScrubberControls } from './StoryScrubberControls.tsx';
import { StoryScrubberTrack } from './StoryScrubberTrack.tsx';

export type { IntentLensMode };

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

function getGoldDiffColorClass(liveGoldDiff: number): string {
  if (liveGoldDiff >= 500) return 'text-[#84CC16]';
  if (liveGoldDiff <= -500) return 'text-[#FB7185]';
  return 'text-[#CBD8CF]';
}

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
  const duration = Math.max(60, dataset.sourceMeta.durationSec);
  const progressPct = Math.min(100, Math.max(0, (currentTimeSec / duration) * 100));
  const phaseShiftPct = Math.min(
    100,
    Math.max(0, (dataset.phaseShift.timestampSec / duration) * 100)
  );
  const liveGoldDiff = interpolateGoldDiffAt(dataset.frames, currentTimeSec);
  const isAfterPhaseShift = currentTimeSec >= dataset.phaseShift.timestampSec;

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

          <fieldset
            className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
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
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
          <span className="text-[#F2F7F3] font-bold text-sm">
            {formatClock(currentTimeSec)}
            <span className="text-[#7D9484] font-normal"> / {formatClock(duration)}</span>
          </span>
          <span className="text-[#4B6353]" aria-hidden="true">
            ·
          </span>
          <span className={`font-bold ${getGoldDiffColorClass(liveGoldDiff)}`}>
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
      <StoryScrubberTrack
        dataset={dataset}
        chapters={chapters}
        activeChapterId={activeChapterId}
        activeRewindDeathId={activeRewindDeathId}
        duration={duration}
        progressPct={progressPct}
        phaseShiftPct={phaseShiftPct}
        onSeek={onSeek}
        onSelectChapter={onSelectChapter}
        onRewindToDeath={onRewindToDeath}
      />

      {/* Row 3: Detailed Controls Below Scrubber */}
      <StoryScrubberControls
        lensMode={lensMode}
        manualIntents={manualIntents}
        visionPerspective={visionPerspective}
        zoomToFocus={zoomToFocus}
        showChampionTrails={showChampionTrails}
        showEnemyWards={showEnemyWards}
        onSelectAutoLens={onSelectAutoLens}
        onTurnOffLens={onTurnOffLens}
        onToggleManualIntent={onToggleManualIntent}
        onChangeVisionPerspective={onChangeVisionPerspective}
        onToggleZoomToFocus={onToggleZoomToFocus}
        onToggleChampionTrails={onToggleChampionTrails}
        onToggleEnemyWards={onToggleEnemyWards}
      />
    </div>
  );
};
