import type React from 'react';
import { useRef } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../../../shared/lib/index.ts';
import type {
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  RosterMember,
} from '../../../shared/model/index.ts';
import { StoryChapterDetailPanel } from './StoryChapterDetailPanel.tsx';
import { StoryStageHeader } from './StoryStageHeader.tsx';
import { UnifiedStoryScrubber } from './UnifiedStoryScrubber.tsx';
import { useStoryStageState } from './useStoryStageState.ts';
import { VisionCoachingSections } from './VisionCoachingSections.tsx';
import { VisionLiveFeedPanel } from './VisionLiveFeedPanel.tsx';
import { VisionRiftMinimap } from './VisionRiftMinimap.tsx';

interface MatchStorytellingStageProps {
  match: AnalyzedMatch;
  roster?: RosterMember[];
  ddragonVersion?: string;
  initialSeekSec?: number | null;
  onMatchUpgraded?: (match: AnalyzedMatch) => void;
  onAddTeamPromise?: (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
}

export const MatchStorytellingStage: React.FC<MatchStorytellingStageProps> = ({
  match,
  roster,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  initialSeekSec = null,
  onMatchUpgraded,
  onAddTeamPromise,
}) => {
  const stageTopRef = useRef<HTMLDivElement | null>(null);
  const s = useStoryStageState({
    match,
    roster,
    initialSeekSec,
    onMatchUpgraded,
    stageTopRef,
  });

  return (
    <section
      ref={stageTopRef}
      className="rounded-[24px] bg-[#0B140E] border border-[#243B2D] p-4 sm:p-5 space-y-4 text-[#F2F7F3] shadow-xl"
    >
      <StoryStageHeader
        dataset={s.dataset}
        chapters={s.chapters}
        activeChapter={s.activeChapter}
        currentTimeSec={s.currentTimeSec}
        loadingTimeline={s.loadingTimeline}
        isFullTimelineMode={s.isFullTimelineMode}
        hasRichBeatTelemetry={s.hasRichBeatTelemetry}
        upgrading={s.upgrading}
        upgradeError={s.upgradeError}
        onToggleManualIntent={s.handleToggleManualIntent}
        onUpgradeTimeline={() => void s.handleUpgradeTimeline()}
        onJumpToStart={() => {
          s.setIsPlaying(false);
          s.handleSeek(0);
        }}
        onJumpToPhaseShift={() => {
          s.setIsPlaying(false);
          s.handleSeek(s.dataset.phaseShift.timestampSec);
        }}
        onSelectChapter={s.handleSelectChapter}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7">
          <VisionRiftMinimap
            dataset={s.dataset}
            currentTimeSec={s.currentTimeSec}
            perspectiveSide={s.perspectiveSide}
            visionPerspective={s.visionPerspective}
            onChangeVisionPerspective={s.setVisionPerspective}
            activeIntents={s.effectiveActiveIntents}
            activeRewindDeath={s.activeRewindDeath}
            ddragonVersion={ddragonVersion}
            onClickDeath={s.handleRewindToDeath}
            onToggleSide={() => {}}
            onClearRewind={() => s.setActiveRewindDeathId(null)}
            storyChapters={s.chapters}
            activeChapter={s.activeChapter}
            playbackZone={s.playbackCtx.playbackZone}
            secondsUntilChapterEvent={s.playbackCtx.secondsUntilChapterEvent}
            onSelectChapter={(ch) => s.handleSelectChapter(ch, 'event')}
            controlledShowEnemyWards={s.showEnemyWards}
            controlledShowChampions={true}
            showChampionTrails={s.showChampionTrails}
            zoomToFocus={s.zoomToFocus}
            hideSideToggle={true}
            hideTopControls={true}
            phaseLabelOverride={
              s.playbackCtx.isAfterPhaseShift ? '⚡ 15분+ 의도 시야' : '초반 시야'
            }
          />
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div
            className="grid grid-cols-2 p-1 rounded-xl bg-[#132118] border border-[#263D2E]"
            role="tablist"
            aria-label="우측 분석 패널 전환"
          >
            <button
              type="button"
              role="tab"
              aria-selected={s.rightPanelTab === 'story'}
              onClick={() => s.setRightPanelTab('story')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                s.rightPanelTab === 'story'
                  ? 'bg-[#84CC16] text-[#0B140E]'
                  : 'text-[#9EB3A4] hover:text-[#F2F7F3]'
              }`}
            >
              스토리 · 근거 ({s.chapters.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={s.rightPanelTab === 'feed'}
              onClick={() => s.setRightPanelTab('feed')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                s.rightPanelTab === 'feed'
                  ? 'bg-[#84CC16] text-[#0B140E]'
                  : 'text-[#9EB3A4] hover:text-[#F2F7F3]'
              }`}
            >
              와드 · 코칭 피드 ({s.dataset.feedItems.length})
            </button>
          </div>

          {s.rightPanelTab === 'feed' ? (
            <VisionLiveFeedPanel
              dataset={s.dataset}
              currentTimeSec={s.currentTimeSec}
              activeRewindDeath={s.activeRewindDeath}
              onSeek={s.handleSeek}
              onRewindToDeath={s.handleRewindToDeath}
              onClearRewind={() => s.setActiveRewindDeathId(null)}
            />
          ) : (
            <StoryChapterDetailPanel
              activeChapter={s.activeChapter}
              activeFactSheet={s.activeFactSheet}
              activeChapterAllyPresence={s.activeChapterAllyPresence}
              playbackCtx={s.playbackCtx}
              liveTelemetry={s.liveTelemetry}
              currentTimeSec={s.currentTimeSec}
              ddragonVersion={ddragonVersion}
              onSelectChapter={s.handleSelectChapter}
              onPlayFromCause={s.handlePlayFromCause}
            />
          )}
        </div>
      </div>

      <UnifiedStoryScrubber
        dataset={s.dataset}
        chapters={s.chapters}
        activeChapterId={s.activeChapter?.beat.id ?? null}
        currentTimeSec={s.currentTimeSec}
        isPlaying={s.isPlaying}
        playbackSpeed={s.playbackSpeed}
        activeRewindDeathId={s.activeRewindDeathId}
        lensMode={s.lensMode}
        manualIntents={s.manualIntents}
        autoIntentReason={s.playbackCtx.autoIntentReason}
        visionPerspective={s.visionPerspective}
        zoomToFocus={s.zoomToFocus}
        showChampionTrails={s.showChampionTrails}
        showEnemyWards={s.showEnemyWards}
        onSeek={s.handleSeek}
        onTogglePlay={() => s.setIsPlaying((p) => !p)}
        onChangeSpeed={s.setPlaybackSpeed}
        onSelectChapter={s.handleSelectChapter}
        onRewindToDeath={s.handleRewindToDeath}
        onSelectAutoLens={() => s.setLensMode('auto')}
        onTurnOffLens={() => s.setLensMode('off')}
        onToggleManualIntent={s.handleToggleManualIntent}
        onChangeVisionPerspective={s.setVisionPerspective}
        onToggleZoomToFocus={() => s.setZoomToFocus((v) => !v)}
        onToggleChampionTrails={() => s.setShowChampionTrails((v) => !v)}
        onToggleEnemyWards={() => s.setShowEnemyWards((v) => !v)}
      />

      <VisionCoachingSections
        dataset={s.dataset}
        lensMode={s.lensMode}
        effectiveActiveIntents={s.effectiveActiveIntents}
        onToggleIntent={s.handleToggleManualIntent}
        onShowAllIntents={s.handleShowAllIntents}
        onSelectAutoLens={() => s.setLensMode('auto')}
        onHideAllIntents={() => s.setLensMode('off')}
        onJumpToTime={s.handleJumpFromCoaching}
        onRewindToDeath={s.handleRewindToDeath}
        onAddTeamAction={onAddTeamPromise}
      />
    </section>
  );
};
