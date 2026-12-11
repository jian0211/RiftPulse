import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Swords,
  Target,
} from 'lucide-react';
import { api, IS_STATIC_MODE } from '../lib/api';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
import {
  buildStoryBeatFactSheet,
  buildStoryBeats,
} from '../lib/storyBeats';
import {
  buildParticipantsMetaFromMatch,
  buildStoryChapterBindings,
  getAntiPatternKoreanLabel,
  resolveTimelinePlaybackContext,
  type StoryChapterBinding,
} from '../lib/vision/storyVisionBridge';
import {
  buildVisionDatasetFromAnalyzedMatch,
  formatClock,
  interpolateGoldDiffAt,
  parseRiotTimelineToVisionDataset,
} from '../lib/vision/visionAnalyzer';
import type {
  RiotMatchTimelineRaw,
  VisionAnalysisDataset,
  VisionDeathEvent,
  VisionIntentId,
  VisionPerspectiveMode,
  VisionSide,
} from '../lib/vision/visionTypes';
import {
  ROLE_LABELS,
  type AnalyzedMatch,
  type DifficultyLevel,
  type MetricKey,
  type RosterMember,
} from '../types/analytics';
import { ChampionAvatar } from './ChampionAvatar';
import {
  UnifiedStoryScrubber,
  type IntentLensMode,
} from './vision/UnifiedStoryScrubber';
import { VisionCoachingSections } from './vision/VisionCoachingSections';
import { VisionLiveFeedPanel } from './vision/VisionLiveFeedPanel';
import { VisionRiftMinimap } from './vision/VisionRiftMinimap';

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
  const perspectiveSide: VisionSide = match.ourTeamId === 200 ? 'RED' : 'BLUE';

  // Raw Riot Match-V5 timeline fetched from SQLite cache or Riot API
  const [rawTimeline, setRawTimeline] = useState<RiotMatchTimelineRaw | null>(null);
  const [timelineNotice, setTimelineNotice] = useState<string | undefined>(undefined);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  // Unified 0:00 -> END playback state
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(
    typeof initialSeekSec === 'number' && Number.isFinite(initialSeekSec)
      ? Math.max(0, Math.min(match.gameDurationSec, initialSeekSec))
      : 0
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(2);
  const [activeRewindDeathId, setActiveRewindDeathId] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'story' | 'feed'>('story');

  // Map & Vision Intent Lens Controls
  const [lensMode, setLensMode] = useState<IntentLensMode>('auto');
  const [manualIntents, setManualIntents] = useState<Set<VisionIntentId>>(
    () => new Set<VisionIntentId>(['border', 'preview'])
  );
  const [visionPerspective, setVisionPerspective] = useState<VisionPerspectiveMode>('both');
  const [zoomToFocus, setZoomToFocus] = useState<boolean>(false);
  const [showChampionTrails, setShowChampionTrails] = useState<boolean>(true);
  const [showEnemyWards, setShowEnemyWards] = useState<boolean>(true);

  // Upgrade state
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTimeSec(
      typeof initialSeekSec === 'number' && Number.isFinite(initialSeekSec)
        ? Math.max(0, Math.min(match.gameDurationSec, initialSeekSec))
        : 0
    );
    setActiveRewindDeathId(null);
    setRawTimeline(null);
    setTimelineNotice(undefined);
    setUpgradeError(null);

    if (!IS_STATIC_MODE) {
      setLoadingTimeline(true);
      api
        .getMatchVisionTimeline(match.matchId)
        .then((res) => {
          if (cancelled) return;
          if (res.available && res.timeline) {
            setRawTimeline(res.timeline as RiotMatchTimelineRaw);
          } else {
            setTimelineNotice(res.reason);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setTimelineNotice('요약 타임라인 모드');
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingTimeline(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [match.matchId, initialSeekSec, match.gameDurationSec]);

  // Build unified VisionAnalysisDataset
  const dataset: VisionAnalysisDataset = useMemo(() => {
    if (rawTimeline) {
      return parseRiotTimelineToVisionDataset(rawTimeline, {
        perspectiveSide,
        mode: 'synced_full',
        title: `${match.matchId} 타임라인`,
        subtitle: match.compTag,
        matchId: match.matchId,
        participantsMeta: buildParticipantsMetaFromMatch(match, rawTimeline, roster),
        notice: timelineNotice,
      });
    }
    return buildVisionDatasetFromAnalyzedMatch(match, perspectiveSide, timelineNotice);
  }, [rawTimeline, match, roster, perspectiveSide, timelineNotice]);

  // Build curated Story Beats & bind to Vision Dataset
  const beats = useMemo(() => buildStoryBeats(match), [match]);
  const chapters = useMemo(
    () => buildStoryChapterBindings(beats, dataset),
    [beats, dataset]
  );

  // Resolve current context along 0:00 -> END
  const playbackCtx = useMemo(
    () => resolveTimelinePlaybackContext(chapters, dataset, currentTimeSec),
    [chapters, dataset, currentTimeSec]
  );

  const activeChapter = playbackCtx.activeChapter;

  // Determine effective Vision Intent polygon set
  const effectiveActiveIntents = useMemo(() => {
    if (lensMode === 'off') return new Set<VisionIntentId>();
    if (lensMode === 'manual') return manualIntents;
    return playbackCtx.autoActiveIntents;
  }, [lensMode, manualIntents, playbackCtx.autoActiveIntents]);

  const activeRewindDeath = useMemo(() => {
    if (!activeRewindDeathId) return null;
    return dataset.deaths.find((d) => d.id === activeRewindDeathId) || null;
  }, [dataset.deaths, activeRewindDeathId]);

  // Smooth continuous 0:00 -> END playback loop
  const lastTickRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying) {
      lastTickRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current !== null) {
        const dtSec = (now - lastTickRef.current) / 1000;
        const advance = dtSec * playbackSpeed * 6;
        setCurrentTimeSec((prev) => {
          const next = prev + advance;
          if (next >= dataset.sourceMeta.durationSec) {
            setIsPlaying(false);
            return dataset.sourceMeta.durationSec;
          }
          return next;
        });
      }
      lastTickRef.current = now;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed, dataset.sourceMeta.durationSec]);

  // Handlers
  const handleSeek = useCallback(
    (sec: number) => {
      setActiveRewindDeathId(null);
      setCurrentTimeSec(Math.max(0, Math.min(dataset.sourceMeta.durationSec, sec)));
    },
    [dataset.sourceMeta.durationSec]
  );

  const handleSelectChapter = useCallback(
    (chapter: StoryChapterBinding, mode: 'event' | 'cause' = 'event') => {
      setIsPlaying(false);
      setRightPanelTab('story');
      if (mode === 'cause') {
        setCurrentTimeSec(chapter.rewindSec);
        setActiveRewindDeathId(chapter.linkedDeath?.id ?? null);
      } else {
        setCurrentTimeSec(chapter.beat.timestampSec);
        setActiveRewindDeathId(null);
      }
    },
    []
  );

  const handlePlayFromCause = useCallback((chapter: StoryChapterBinding) => {
    setRightPanelTab('story');
    setCurrentTimeSec(chapter.rewindSec);
    setActiveRewindDeathId(chapter.linkedDeath?.id ?? null);
    setIsPlaying(true);
  }, []);

  const scrollToStageTop = useCallback(() => {
    if (stageTopRef.current) {
      const top = stageTopRef.current.getBoundingClientRect().top;
      if (top < 0 || top > 180) {
        stageTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, []);

  const handleRewindToDeath = useCallback(
    (death: VisionDeathEvent) => {
      setIsPlaying(false);
      setActiveRewindDeathId(death.id);
      setCurrentTimeSec(death.rewind.rewindSec);
      setRightPanelTab('feed');
      scrollToStageTop();
    },
    [scrollToStageTop]
  );

  const handleJumpFromCoaching = useCallback(
    (sec: number) => {
      setIsPlaying(false);
      setActiveRewindDeathId(null);
      setCurrentTimeSec(Math.max(0, Math.min(dataset.sourceMeta.durationSec, sec)));
      setRightPanelTab('feed');
      scrollToStageTop();
    },
    [dataset.sourceMeta.durationSec, scrollToStageTop]
  );

  const handleToggleManualIntent = useCallback((id: VisionIntentId) => {
    setLensMode('manual');
    setManualIntents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleShowAllIntents = useCallback(() => {
    setLensMode('manual');
    setManualIntents(new Set<VisionIntentId>(['border', 'darkness', 'preview']));
  }, []);

  const handleUpgradeTimeline = async () => {
    if (upgrading || IS_STATIC_MODE) return;
    setUpgrading(true);
    setUpgradeError(null);
    try {
      const res = await api.reanalyzeMatch(match.matchId);
      if (res?.match && onMatchUpgraded) {
        onMatchUpgraded(res.match);
      }
    } catch (err) {
      setUpgradeError(err instanceof Error ? err.message : '재분석 실패');
    } finally {
      setUpgrading(false);
    }
  };

  const activeFactSheet = useMemo(() => {
    if (!activeChapter) return null;
    return buildStoryBeatFactSheet(match, activeChapter.beat);
  }, [match, activeChapter]);

  const liveTelemetry = useMemo(() => {
    const activeWards = dataset.wards.filter(
      (w) => w.category === 'core' && w.placedSec <= currentTimeSec && currentTimeSec < w.endSec
    );
    const allyWards = activeWards.filter((w) => w.isAlly);
    const enemyWards = activeWards.filter((w) => !w.isAlly);
    const goldDiff = interpolateGoldDiffAt(dataset.frames, currentTimeSec);
    const activeBlindSpot =
      dataset.blindSpots.find(
        (b) => currentTimeSec >= b.startSec && currentTimeSec <= b.endSec
      ) || null;
    return {
      allyWardCount: allyWards.length,
      enemyWardCount: enemyWards.length,
      borderCount: allyWards.filter((w) => w.classifiedIntent === 'border').length,
      previewCount: allyWards.filter((w) => w.classifiedIntent === 'preview').length,
      goldDiff,
      activeBlindSpot,
    };
  }, [dataset, currentTimeSec]);

  const activeChapterAllyPresence = useMemo(() => {
    if (!activeChapter) return [];
    const beat = activeChapter.beat;
    const allySnaps = beat.championSnapshots.filter((s) => s.isAlly);
    return match.players
      .map((p) => {
        const snap = allySnaps.find(
          (s) => s.role === p.role || s.championName === p.championName
        );
        const distance = snap
          ? Math.round(Math.hypot(snap.x - beat.x, snap.y - beat.y))
          : null;
        const isNear =
          distance !== null
            ? distance <= 4800 || p.championName === beat.highlightChampionName
            : false;
        return {
          championName: p.championName,
          role: p.role,
          isNear,
          distance,
        };
      })
      .sort((a, b) => Number(b.isNear) - Number(a.isNear));
  }, [activeChapter, match.players]);

  const intentGaugeList = [
    { id: 'border' as const, label: '국경선', score: dataset.intentScores.border.score, barColor: '#84CC16' },
    { id: 'darkness' as const, label: '어둠', score: dataset.intentScores.darkness.score, barColor: '#C084FC' },
    { id: 'preview' as const, label: '예고편', score: dataset.intentScores.preview.score, barColor: '#F59E0B' },
  ];

  const isFullTimelineMode = dataset.sourceMeta.mode === 'synced_full';
  const hasRichBeatTelemetry = useMemo(
    () => beats.some((b) => b.championSnapshots.length > 0 && b.microEvents.length > 0),
    [beats]
  );

  return (
    <section
      ref={stageTopRef}
      className="rounded-[24px] bg-[#0B140E] border border-[#243B2D] p-4 sm:p-5 space-y-4 text-[#F2F7F3] shadow-xl"
    >
      {/* 1. Compact Executive Strip: 1-Line Core Diagnosis + 3 Vision Intent Bars */}
      <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-[#F2F7F3] tracking-tight">
              시간순 스토리 · 시야 복기
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-[#9EB3A4]">
              14:30{' '}
              <strong
                className={
                  dataset.phaseShift.pre15GoldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                }
              >
                {dataset.phaseShift.pre15GoldDiff >= 0 ? '+' : ''}
                {dataset.phaseShift.pre15GoldDiff.toLocaleString()}G
              </strong>
              {' → 종료 '}
              <strong
                className={
                  dataset.phaseShift.post15EndGoldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                }
              >
                {dataset.phaseShift.post15EndGoldDiff >= 0 ? '+' : ''}
                {dataset.phaseShift.post15EndGoldDiff.toLocaleString()}G
              </strong>
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#7D9484]">
              · {loadingTimeline ? '불러오는 중' : isFullTimelineMode ? '정밀 타임라인' : '요약 모드'}
              {dataset.blindSpots.length > 0 ? ` · 공백기 ${dataset.blindSpots.length}회` : ''}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:grid grid-cols-3 gap-3 w-[270px]">
              {intentGaugeList.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleToggleManualIntent(g.id)}
                  className="text-left space-y-1 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#9EB3A4] group-hover:text-[#F2F7F3]">{g.label}</span>
                    <span className="font-bold text-[#F2F7F3]">{g.score}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#0B140E] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${g.score}%`, backgroundColor: g.barColor }}
                    />
                  </div>
                </button>
              ))}
            </div>

            {!hasRichBeatTelemetry && !IS_STATIC_MODE && (
              <button
                type="button"
                disabled={upgrading}
                onClick={handleUpgradeTimeline}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A2B20] hover:bg-[#22382A] border border-[#355541] text-[11px] font-semibold text-[#D7E4DA] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${upgrading ? 'animate-spin' : ''}`} />
                <span>{upgrading ? '재분석 중' : '정밀 업그레이드'}</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#CBD8CF] leading-snug pt-2 border-t border-[#213629]">
          <span className="text-[#FDA4AF] font-bold mr-1.5">핵심 진단</span>
          {dataset.intentScores.headlineDiagnosis}
        </p>

        {upgradeError && <p className="text-xs text-[#FDA4AF]">{upgradeError}</p>}
      </div>

      {/* 2. Restored Key Turning Points Timeline Grid (핵심 전환점 타임라인) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-[#F2F7F3]">
              핵심 전환점 타임라인 ({chapters.length}개)
            </span>
            <span className="text-[11px] text-[#7D9484]">클릭 시 해당 시점으로 이동</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                handleSeek(0);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                currentTimeSec < 15 && !activeChapter
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                  : 'bg-[#132118] text-[#CBD8CF] border-[#263D2E] hover:border-[#84CC16]/60'
              }`}
            >
              00:00 시작
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                handleSeek(dataset.phaseShift.timestampSec);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-[#17291B] text-[#BEF264] border border-[#84CC16]/45 hover:bg-[#1F3824] transition-colors cursor-pointer"
            >
              ⚡ {formatClock(dataset.phaseShift.timestampSec)} 전환점
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {chapters.map((ch) => {
            const isCurrent = activeChapter?.beat.id === ch.beat.id;
            const dotColor =
              ch.beat.tone === 'lime'
                ? 'bg-[#84CC16]'
                : ch.beat.tone === 'warn'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#FB7185]';

            return (
              <button
                key={ch.beat.id}
                type="button"
                onClick={() => handleSelectChapter(ch, 'event')}
                className={`text-left rounded-xl px-3 py-2 border transition-colors cursor-pointer space-y-1 ${
                  isCurrent
                    ? 'bg-[#1B331F] border-[#84CC16] shadow-sm'
                    : 'bg-[#132118] border-[#263D2E] hover:border-[#4B6353]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#BEF264]">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                    {String(ch.index + 1).padStart(2, '0')} · {ch.beat.clock}
                  </span>
                  <span className="text-[10px] text-[#8EA495] truncate">
                    {ch.beat.badge}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#F2F7F3] leading-snug line-clamp-1">
                  {ch.beat.title}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Main 2-Column Stage (Left: Official Map | Right: Story / Feed) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT COLUMN (7/12): Official Map */}
        <div className="lg:col-span-7">
          <VisionRiftMinimap
            dataset={dataset}
            currentTimeSec={currentTimeSec}
            perspectiveSide={perspectiveSide}
            visionPerspective={visionPerspective}
            onChangeVisionPerspective={setVisionPerspective}
            activeIntents={effectiveActiveIntents}
            activeRewindDeath={activeRewindDeath}
            ddragonVersion={ddragonVersion}
            onClickDeath={handleRewindToDeath}
            onToggleSide={() => {}}
            onClearRewind={() => setActiveRewindDeathId(null)}
            storyChapters={chapters}
            activeChapter={activeChapter}
            playbackZone={playbackCtx.playbackZone}
            secondsUntilChapterEvent={playbackCtx.secondsUntilChapterEvent}
            onSelectChapter={(ch) => handleSelectChapter(ch, 'event')}
            controlledShowEnemyWards={showEnemyWards}
            controlledShowChampions={true}
            showChampionTrails={showChampionTrails}
            zoomToFocus={zoomToFocus}
            hideSideToggle={true}
            hideTopControls={true}
            phaseLabelOverride={
              playbackCtx.isAfterPhaseShift ? '⚡ 15분+ 의도 시야' : '초반 시야'
            }
          />
        </div>

        {/* RIGHT COLUMN (5/12) */}
        <div className="lg:col-span-5 space-y-3">
          {/* 2-Way Segmented Switcher */}
          <div
            className="grid grid-cols-2 p-1 rounded-xl bg-[#132118] border border-[#263D2E]"
            role="tablist"
            aria-label="우측 분석 패널 전환"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightPanelTab === 'story'}
              onClick={() => setRightPanelTab('story')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                rightPanelTab === 'story'
                  ? 'bg-[#84CC16] text-[#0B140E]'
                  : 'text-[#9EB3A4] hover:text-[#F2F7F3]'
              }`}
            >
              스토리 · 근거 ({chapters.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightPanelTab === 'feed'}
              onClick={() => setRightPanelTab('feed')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                rightPanelTab === 'feed'
                  ? 'bg-[#84CC16] text-[#0B140E]'
                  : 'text-[#9EB3A4] hover:text-[#F2F7F3]'
              }`}
            >
              와드 · 코칭 피드 ({dataset.feedItems.length})
            </button>
          </div>

          {rightPanelTab === 'feed' ? (
            <VisionLiveFeedPanel
              dataset={dataset}
              currentTimeSec={currentTimeSec}
              activeRewindDeath={activeRewindDeath}
              onSeek={handleSeek}
              onRewindToDeath={handleRewindToDeath}
              onClearRewind={() => setActiveRewindDeathId(null)}
            />
          ) : activeChapter && activeFactSheet ? (
            <>
              {/* Active Chapter Card */}
              <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3">
                {playbackCtx.playbackZone === 'cause_window' ? (
                  <div className="px-3 py-1.5 rounded-xl bg-[#271C0B] border border-[#F59E0B]/50 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 text-[#FEF3C7] font-bold truncate">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                      사건 {playbackCtx.secondsUntilChapterEvent ?? 30}초 전 시야 체크
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectChapter(activeChapter, 'event')}
                      className="text-[11px] font-bold text-[#FCD34D] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      결과(T-0s) →
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8EA495]">
                    <span>
                      #{String(activeChapter.index + 1).padStart(2, '0')} · {activeChapter.beat.clock} ·{' '}
                      {activeChapter.beat.badge}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!playbackCtx.prevChapter}
                        onClick={() =>
                          playbackCtx.prevChapter &&
                          handleSelectChapter(playbackCtx.prevChapter, 'event')
                        }
                        aria-label="이전 전환점"
                        className="p-1 rounded bg-[#0B140E] border border-[#263D2E] text-[#CBD8CF] hover:border-[#84CC16] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!playbackCtx.nextChapter}
                        onClick={() =>
                          playbackCtx.nextChapter &&
                          handleSelectChapter(playbackCtx.nextChapter, 'event')
                        }
                        aria-label="다음 전환점"
                        className="p-1 rounded bg-[#0B140E] border border-[#263D2E] text-[#CBD8CF] hover:border-[#84CC16] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <h4 className="text-sm sm:text-base font-extrabold text-[#F2F7F3] leading-snug">
                  {activeChapter.beat.title}
                </h4>

                {/* 1-Click T-30s Cause <-> T-0s Result Bar */}
                {activeChapter.beat.timestampSec >= 30 && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectChapter(activeChapter, 'cause')}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        playbackCtx.playbackZone === 'cause_window'
                          ? 'bg-[#F59E0B] text-[#0B140E] border-[#F59E0B]'
                          : 'bg-[#0E1912] text-[#FCD34D] border-[#F59E0B]/40 hover:bg-[#241B0D]'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" />
                      <span>T-30s 원인</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePlayFromCause(activeChapter)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-[#1A2B20] hover:bg-[#233A2C] text-[#BEF264] border border-[#84CC16]/45 transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 shrink-0" />
                      <span>30초 재생</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectChapter(activeChapter, 'event')}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        playbackCtx.playbackZone === 'event_focus'
                          ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                          : 'bg-[#0E1912] text-[#D7E4DA] border-[#263D2E] hover:border-[#4B6353]'
                      }`}
                    >
                      <Crosshair className="w-3 h-3 shrink-0" />
                      <span>T-0s 결과</span>
                    </button>
                  </div>
                )}

                {/* Concise T-30s Vision Verdict */}
                <div
                  className={`rounded-xl p-3 border space-y-1.5 ${
                    activeChapter.t30.verdictStatus === 'bad'
                      ? 'bg-[#251017] border-[#FB7185]/40'
                      : activeChapter.t30.verdictStatus === 'warn'
                        ? 'bg-[#241B0C] border-[#F59E0B]/40'
                        : activeChapter.t30.verdictStatus === 'good'
                          ? 'bg-[#152819] border-[#84CC16]/40'
                          : 'bg-[#0E1812] border-[#263D2E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#F2F7F3]">
                    <span className="flex items-center gap-1.5 truncate">
                      {activeChapter.t30.verdictStatus === 'good' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#84CC16] shrink-0" />
                      ) : activeChapter.t30.verdictStatus === 'early' ? (
                        <Clock className="w-3.5 h-3.5 text-[#9EB3A4] shrink-0" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
                      )}
                      <span className="truncate">{activeChapter.t30.verdictHeadline}</span>
                    </span>
                    <span className="text-[10.5px] font-mono tabular-nums text-[#9EB3A4] shrink-0">
                      와드 {activeChapter.t30.activeAllyCoreWards}:{activeChapter.t30.activeEnemyCoreWards}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#D7E4DA] leading-snug">
                    {activeChapter.t30.verdictDetail}
                  </p>
                  {activeChapter.t30.antiPatternsInWindow.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {activeChapter.t30.antiPatternsInWindow.map((ap) => (
                        <span
                          key={ap}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#3B101E] border border-[#FB7185]/45 text-[#FFE4E6]"
                        >
                          {getAntiPatternKoreanLabel(ap)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Compact 4-Fact Evidence + Team Presence */}
              <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#F2F7F3] flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-[#84CC16]" />
                    핵심 근거
                  </span>
                  <span className="text-[11px] font-mono text-[#8EA495] tabular-nums">
                    골드차 {activeFactSheet.goldAtMoment >= 0 ? '+' : ''}
                    {Math.round(activeFactSheet.goldAtMoment).toLocaleString()}G
                  </span>
                </div>

                <dl className="divide-y divide-[#1F3326] text-[11.5px]">
                  <div className="py-1.5 first:pt-0">
                    <dt className="text-[10px] font-bold text-[#84CC16]">발발</dt>
                    <dd className="text-[#D7E4DA] leading-snug">{activeFactSheet.triggerFact}</dd>
                  </div>
                  <div className="py-1.5">
                    <dt className="text-[10px] font-bold text-[#84CC16]">오브젝트 · 합류</dt>
                    <dd className="text-[#D7E4DA] leading-snug">{activeFactSheet.objectiveCallFact}</dd>
                  </div>
                  <div className="py-1.5">
                    <dt className="text-[10px] font-bold text-[#84CC16]">시야 제어 · 합류 거리</dt>
                    <dd className="text-[#D7E4DA] leading-snug">{activeFactSheet.visionTimingFact}</dd>
                  </div>
                  <div className="py-1.5 last:pb-0">
                    <dt className="text-[10px] font-bold text-[#84CC16]">전투력</dt>
                    <dd className="text-[#D7E4DA] leading-snug">{activeFactSheet.combatPowerFact}</dd>
                  </div>
                </dl>

                {activeChapterAllyPresence.length > 0 && (
                  <div className="pt-2 border-t border-[#213629] grid grid-cols-5 gap-1.5">
                    {activeChapterAllyPresence.map((a) => (
                      <div
                        key={a.role}
                        className={`rounded-lg p-1.5 border text-center space-y-0.5 ${
                          a.isNear
                            ? 'bg-[#172A1C] border-[#84CC16]/45'
                            : 'bg-[#0D1711] border-[#213327] opacity-65'
                        }`}
                      >
                        <div className="flex justify-center">
                          <ChampionAvatar
                            championName={a.championName}
                            ddragonVersion={ddragonVersion}
                            size="sm"
                            tone="ally"
                            className="!w-6 !h-6"
                          />
                        </div>
                        <p className="text-[10px] font-bold text-[#F2F7F3] truncate">
                          {ROLE_LABELS[a.role]}
                        </p>
                        <p className="text-[9.5px] font-mono tabular-nums text-[#9EB3A4]">
                          {a.distance !== null ? `${(a.distance / 1000).toFixed(1)}k` : '-'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* FREE-SCRUB MODE (Compact Live Snapshot + Next Turning Point) */
            <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#F2F7F3] flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#84CC16]" />
                  실시간 현황
                </span>
                <span className="font-mono text-xs font-bold text-[#BEF264] tabular-nums">
                  {formatClock(currentTimeSec)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
                  <p className="text-[10.5px] text-[#8EA495]">팀 골드차</p>
                  <p
                    className={`text-sm font-mono font-extrabold tabular-nums mt-0.5 ${
                      liveTelemetry.goldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                    }`}
                  >
                    {liveTelemetry.goldDiff >= 0 ? '+' : ''}
                    {liveTelemetry.goldDiff.toLocaleString()}G
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
                  <p className="text-[10.5px] text-[#8EA495]">활성 와드</p>
                  <p className="text-sm font-mono font-extrabold tabular-nums mt-0.5 text-[#F2F7F3]">
                    아군 <span className="text-[#84CC16]">{liveTelemetry.allyWardCount}</span> · 적{' '}
                    <span className="text-[#FB7185]">{liveTelemetry.enemyWardCount}</span>
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
                  <p className="text-[10.5px] text-[#8EA495]">시야 단계</p>
                  <p
                    className={`text-xs font-bold mt-1 ${
                      playbackCtx.isAfterPhaseShift ? 'text-[#84CC16]' : 'text-[#D7E4DA]'
                    }`}
                  >
                    {playbackCtx.isAfterPhaseShift ? '⚡ 15분+ 의도 시야' : '초반 시야'}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
                  <p className="text-[10.5px] text-[#8EA495]">의도 구역</p>
                  <p className="text-xs font-mono font-bold tabular-nums mt-1 text-[#CBD8CF]">
                    국경 {liveTelemetry.borderCount} · 예고편 {liveTelemetry.previewCount}
                  </p>
                </div>
              </div>

              {liveTelemetry.activeBlindSpot && (
                <div className="px-3 py-2 rounded-xl bg-[#271018] border border-[#FB7185]/45 text-xs text-[#FFE4E6] font-semibold">
                  ⚠ 시야 공백 · {liveTelemetry.activeBlindSpot.reason}
                </div>
              )}

              {playbackCtx.nextChapter && (
                <div className="p-3 rounded-xl bg-[#0E1A12] border border-[#2C4736] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#84CC16]">다음 전환점</span>
                    <span className="font-mono text-[#9EB3A4] tabular-nums">
                      {playbackCtx.nextChapter.beat.clock} (
                      {Math.max(
                        1,
                        Math.round(playbackCtx.nextChapter.beat.timestampSec - currentTimeSec)
                      )}
                      초 뒤)
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#F2F7F3]">
                    #{playbackCtx.nextChapter.index + 1} {playbackCtx.nextChapter.beat.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {playbackCtx.nextChapter.afterPhaseShift && (
                      <button
                        type="button"
                        onClick={() => handleSelectChapter(playbackCtx.nextChapter!, 'cause')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#261D0D] hover:bg-[#352811] border border-[#F59E0B]/45 text-[11px] font-bold text-[#FCD34D] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>T-30s 원인</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSelectChapter(playbackCtx.nextChapter!, 'event')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#84CC16] hover:bg-[#9BE22B] text-[#0B140E] text-[11px] font-extrabold cursor-pointer"
                    >
                      <span>바로 이동</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3.5 Full-Width Video Playback & Timeline Control Deck */}
      <UnifiedStoryScrubber
        dataset={dataset}
        chapters={chapters}
        activeChapterId={activeChapter?.beat.id ?? null}
        currentTimeSec={currentTimeSec}
        isPlaying={isPlaying}
        playbackSpeed={playbackSpeed}
        activeRewindDeathId={activeRewindDeathId}
        lensMode={lensMode}
        manualIntents={manualIntents}
        autoIntentReason={playbackCtx.autoIntentReason}
        visionPerspective={visionPerspective}
        zoomToFocus={zoomToFocus}
        showChampionTrails={showChampionTrails}
        showEnemyWards={showEnemyWards}
        onSeek={handleSeek}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onChangeSpeed={setPlaybackSpeed}
        onSelectChapter={handleSelectChapter}
        onRewindToDeath={handleRewindToDeath}
        onSelectAutoLens={() => setLensMode('auto')}
        onTurnOffLens={() => setLensMode('off')}
        onToggleManualIntent={handleToggleManualIntent}
        onChangeVisionPerspective={setVisionPerspective}
        onToggleZoomToFocus={() => setZoomToFocus((v) => !v)}
        onToggleChampionTrails={() => setShowChampionTrails((v) => !v)}
        onToggleEnemyWards={() => setShowEnemyWards((v) => !v)}
      />

      {/* 4. Compact Vision Intent Cards, Anti-Patterns & Role Promises */}
      <VisionCoachingSections
        dataset={dataset}
        lensMode={lensMode}
        effectiveActiveIntents={effectiveActiveIntents}
        onToggleIntent={handleToggleManualIntent}
        onShowAllIntents={handleShowAllIntents}
        onSelectAutoLens={() => setLensMode('auto')}
        onHideAllIntents={() => setLensMode('off')}
        onJumpToTime={handleJumpFromCoaching}
        onRewindToDeath={handleRewindToDeath}
        onAddTeamAction={onAddTeamPromise}
      />
    </section>
  );
};
