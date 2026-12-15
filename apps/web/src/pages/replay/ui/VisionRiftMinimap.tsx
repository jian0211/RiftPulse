import type React from 'react';
import { useState } from 'react';
import type {
  PlaybackZone,
  StoryChapterBinding,
  VisionAnalysisDataset,
  VisionDeathEvent,
  VisionIntentId,
  VisionPerspectiveMode,
  VisionSide,
} from '../../../entities/vision-replay/index.ts';
import { DEFAULT_DDRAGON_VERSION } from '../../../shared/lib/index.ts';
import { VisionMinimapChampionsLayer } from './VisionMinimapChampionsLayer.tsx';
import { VisionMinimapHudOverlays, VisionMinimapToolbar } from './VisionMinimapToolbar.tsx';
import { VisionMinimapWardsLayer } from './VisionMinimapWardsLayer.tsx';
import { useVisionMinimapData } from './visionMinimapState.ts';

interface VisionRiftMinimapProps {
  dataset: VisionAnalysisDataset;
  currentTimeSec: number;
  perspectiveSide: VisionSide;
  activeIntents: Set<VisionIntentId>;
  activeRewindDeath: VisionDeathEvent | null;
  ddragonVersion?: string;
  onClickDeath: (death: VisionDeathEvent) => void;
  onToggleSide: (side: VisionSide) => void;
  onClearRewind: () => void;
  visionPerspective?: VisionPerspectiveMode;
  onChangeVisionPerspective?: (mode: VisionPerspectiveMode) => void;
  storyChapters?: StoryChapterBinding[];
  activeChapter?: StoryChapterBinding | null;
  playbackZone?: PlaybackZone;
  secondsUntilChapterEvent?: number | null;
  onSelectChapter?: (chapter: StoryChapterBinding) => void;
  controlledShowEnemyWards?: boolean;
  controlledShowChampions?: boolean;
  showChampionTrails?: boolean;
  zoomToFocus?: boolean;
  hideSideToggle?: boolean;
  hideTopControls?: boolean;
  phaseLabelOverride?: string;
}

const FALLBACK_LOCAL_MAP = `${import.meta.env.BASE_URL}src/assets/images/summoners_rift_tactical_map_1796805249840.jpg`;

export const VisionRiftMinimap: React.FC<VisionRiftMinimapProps> = ({
  dataset,
  currentTimeSec,
  perspectiveSide,
  activeIntents,
  activeRewindDeath,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  onClickDeath,
  onToggleSide,
  onClearRewind,
  visionPerspective = 'both',
  onChangeVisionPerspective,
  storyChapters,
  activeChapter,
  playbackZone = 'free_scrub',
  secondsUntilChapterEvent = null,
  onSelectChapter,
  controlledShowEnemyWards,
  controlledShowChampions,
  showChampionTrails = false,
  zoomToFocus = false,
  hideSideToggle = false,
  hideTopControls = false,
  phaseLabelOverride,
}) => {
  const [officialImgFallback, setOfficialImgFallback] = useState(false);
  const [internalShowEnemyWards, setInternalShowEnemyWards] = useState(true);
  const [internalShowChampions, setInternalShowChampions] = useState(true);
  const [hoveredWardId, setHoveredWardId] = useState<string | null>(null);

  const showEnemyWards =
    controlledShowEnemyWards !== undefined ? controlledShowEnemyWards : internalShowEnemyWards;
  const showChampions =
    controlledShowChampions !== undefined ? controlledShowChampions : internalShowChampions;

  const {
    enemySide,
    observerTeam,
    zones,
    intentMetaMap,
    zoomStyle,
    observerWards,
    activeWards,
    recentlyDestroyedWards,
    aliveChampions,
    currentlyDeadChampions,
    visibleAllyDeaths,
    visibleStoryChapters,
    activeObjectives,
  } = useVisionMinimapData({
    dataset,
    currentTimeSec,
    perspectiveSide,
    visionPerspective,
    activeIntents,
    activeRewindDeath,
    storyChapters,
    activeChapter,
    showEnemyWards,
    showChampions,
    showChampionTrails,
    zoomToFocus,
    ddragonVersion,
  });

  const officialBgUrl = officialImgFallback
    ? FALLBACK_LOCAL_MAP
    : `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/map/map11.png`;

  const hoveredWard = hoveredWardId
    ? [...activeWards, ...recentlyDestroyedWards].find((w) => w.id === hoveredWardId) || null
    : null;

  const isAfterPhaseShift = currentTimeSec >= dataset.phaseShift.timestampSec;

  return (
    <div className="flex flex-col h-full bg-[#132118] border border-[#263D2E] rounded-2xl overflow-hidden">
      <VisionMinimapToolbar
        currentTimeSec={currentTimeSec}
        perspectiveSide={perspectiveSide}
        enemySide={enemySide}
        visionPerspective={visionPerspective}
        isAfterPhaseShift={isAfterPhaseShift}
        hideTopControls={hideTopControls}
        hideSideToggle={hideSideToggle}
        phaseLabelOverride={phaseLabelOverride}
        showEnemyWards={showEnemyWards}
        showChampions={showChampions}
        onChangeVisionPerspective={onChangeVisionPerspective}
        onToggleSide={onToggleSide}
        onToggleInternalEnemyWards={() => setInternalShowEnemyWards((v) => !v)}
        onToggleInternalChampions={() => setInternalShowChampions((v) => !v)}
      />

      {/* Main Square Official Summoner's Rift Tactical Stage */}
      <div className="relative flex-1 p-3 sm:p-3.5 flex items-center justify-center bg-[#0B140E]">
        <div className="relative w-full max-w-[590px] aspect-square rounded-xl overflow-hidden border border-[#263D2E] bg-[#0B140E] select-none">
          <div
            className="relative w-full h-full transition-transform duration-500 ease-out origin-top-left"
            style={zoomStyle}
          >
            <img
              src={officialBgUrl}
              alt="소환사의 협곡 공식 맵"
              referrerPolicy="no-referrer"
              onError={() => setOfficialImgFallback(true)}
              className="absolute inset-0 w-full h-full object-cover"
              style={{
                filter:
                  observerTeam !== null
                    ? 'brightness(0.56) contrast(1.16) saturate(0.74)'
                    : 'brightness(0.76) contrast(1.12) saturate(0.84)',
              }}
            />

            <svg
              viewBox="0 0 1000 1000"
              className="relative z-10 w-full h-full block"
              role="img"
              aria-label="소환사의 협곡 공식 맵 통합 타임라인 및 시야 의도 오버레이"
            >
              <defs>
                <radialGradient id="vs-ward-ally" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#84CC16" stopOpacity="0.34" />
                  <stop offset="68%" stopColor="#84CC16" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#84CC16" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="vs-ward-control" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#C084FC" stopOpacity="0.36" />
                  <stop offset="68%" stopColor="#C084FC" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="vs-ward-enemy" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FB7185" stopOpacity="0.32" />
                  <stop offset="68%" stopColor="#FB7185" stopOpacity="0.11" />
                  <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="vs-champ-vision-ally" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#A3E635" stopOpacity="0.16" />
                  <stop offset="72%" stopColor="#A3E635" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#A3E635" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="vs-champ-vision-enemy" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FB7185" stopOpacity="0.16" />
                  <stop offset="72%" stopColor="#FB7185" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
                </radialGradient>
                {aliveChampions.map((c) =>
                  c.hasPortrait ? (
                    <clipPath
                      key={`clip-${c.participantId}`}
                      id={`vs-champ-clip-${c.participantId}`}
                    >
                      <circle cx={c.sx} cy={c.sy} r={c.isAlly ? 15.5 : 14} />
                    </clipPath>
                  ) : null
                )}
              </defs>

              <VisionMinimapWardsLayer
                zones={zones}
                intentMetaMap={intentMetaMap}
                visibleStoryChapters={visibleStoryChapters}
                activeChapter={activeChapter}
                activeObjectives={activeObjectives}
                activeWards={activeWards}
                recentlyDestroyedWards={recentlyDestroyedWards}
                currentTimeSec={currentTimeSec}
                observerTeam={observerTeam}
                onSelectChapter={onSelectChapter}
                onHoverWard={setHoveredWardId}
              />

              <VisionMinimapChampionsLayer
                aliveChampions={aliveChampions}
                observerTeam={observerTeam}
                visionPerspective={visionPerspective}
                showChampionTrails={showChampionTrails}
                activeRewindDeath={activeRewindDeath}
                visibleAllyDeaths={visibleAllyDeaths}
                currentTimeSec={currentTimeSec}
                onClickDeath={onClickDeath}
              />
            </svg>
          </div>

          <VisionMinimapHudOverlays
            playbackZone={playbackZone}
            activeChapter={activeChapter}
            secondsUntilChapterEvent={secondsUntilChapterEvent}
            activeRewindDeath={activeRewindDeath}
            currentlyDeadChampions={currentlyDeadChampions}
            hoveredWard={hoveredWard}
            currentTimeSec={currentTimeSec}
            onClearRewind={onClearRewind}
          />
        </div>
      </div>

      {/* Compact Legend Footer */}
      <div className="px-4 py-2 border-t border-[#263D2E] bg-[#101C14] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#9EB3A4]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#84CC16] bg-[#13261A]" />
            아군 와드
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-[#C084FC] bg-[#211330]" />
            제어 와드
          </span>
          {observerTeam ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-dashed border-[#FACC15]" />
              와드 시야 포착 · 흐림=전장의 안개
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-[#FB7185] bg-[#3F0D1D]" />
              데스 (클릭=T-30s)
            </span>
          )}
        </div>
        <span className="font-mono tabular-nums text-[#7D9484]">
          {observerTeam
            ? `${visionPerspective === 'enemy' ? '상대' : '아군'} 활성 와드 ${observerWards.length}개`
            : `활성 아군 와드 ${activeWards.filter((w) => w.isAlly).length}개`}
        </span>
      </div>
    </div>
  );
};
