import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildParticipantsMetaFromMatch,
  buildStoryBeatFactSheet,
  buildStoryBeats,
  buildStoryChapterBindings,
  buildVisionDatasetFromAnalyzedMatch,
  interpolateGoldDiffAt,
  parseRiotTimelineToVisionDataset,
  type RiotMatchTimelineRaw,
  resolveTimelinePlaybackContext,
  type StoryChapterBinding,
  type VisionAnalysisDataset,
  type VisionDeathEvent,
  type VisionIntentId,
  type VisionPerspectiveMode,
  type VisionSide,
} from '../../../entities/vision-replay/index.ts';
import { api, IS_STATIC_MODE } from '../../../shared/api/index.ts';
import type { AnalyzedMatch, RosterMember } from '../../../shared/model/index.ts';
import type { IntentLensMode } from './UnifiedStoryScrubber.tsx';

function isRiotMatchTimelineRaw(val: unknown): val is RiotMatchTimelineRaw {
  return typeof val === 'object' && val !== null;
}

function clampInitialSeek(initialSeekSec: number | null, durationSec: number): number {
  if (typeof initialSeekSec === 'number' && Number.isFinite(initialSeekSec)) {
    return Math.max(0, Math.min(durationSec, initialSeekSec));
  }
  return 0;
}

export function useStoryStageState(params: {
  match: AnalyzedMatch;
  roster?: RosterMember[];
  initialSeekSec: number | null;
  onMatchUpgraded?: (match: AnalyzedMatch) => void;
  stageTopRef: RefObject<HTMLDivElement | null>;
}) {
  const { match, roster, initialSeekSec, onMatchUpgraded, stageTopRef } = params;
  const perspectiveSide: VisionSide = match.ourTeamId === 200 ? 'RED' : 'BLUE';

  const [rawTimeline, setRawTimeline] = useState<RiotMatchTimelineRaw | null>(null);
  const [timelineNotice, setTimelineNotice] = useState<string | undefined>(undefined);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(() =>
    clampInitialSeek(initialSeekSec, match.gameDurationSec)
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(2);
  const [activeRewindDeathId, setActiveRewindDeathId] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'story' | 'feed'>('story');
  const [lensMode, setLensMode] = useState<IntentLensMode>('auto');
  const [manualIntents, setManualIntents] = useState<Set<VisionIntentId>>(
    () => new Set<VisionIntentId>(['border', 'preview'])
  );
  const [visionPerspective, setVisionPerspective] = useState<VisionPerspectiveMode>('both');
  const [zoomToFocus, setZoomToFocus] = useState<boolean>(false);
  const [showChampionTrails, setShowChampionTrails] = useState<boolean>(true);
  const [showEnemyWards, setShowEnemyWards] = useState<boolean>(true);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTimeSec(clampInitialSeek(initialSeekSec, match.gameDurationSec));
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
          if (res.available && isRiotMatchTimelineRaw(res.timeline)) {
            setRawTimeline(res.timeline);
          } else {
            setTimelineNotice(res.reason);
          }
        })
        .catch(() => {
          if (!cancelled) setTimelineNotice('요약 타임라인 모드');
        })
        .finally(() => {
          if (!cancelled) setLoadingTimeline(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [match.matchId, initialSeekSec, match.gameDurationSec]);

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

  const beats = useMemo(() => buildStoryBeats(match), [match]);
  const chapters = useMemo(() => buildStoryChapterBindings(beats, dataset), [beats, dataset]);
  const playbackCtx = useMemo(
    () => resolveTimelinePlaybackContext(chapters, dataset, currentTimeSec),
    [chapters, dataset, currentTimeSec]
  );

  const activeChapter = playbackCtx.activeChapter;
  const effectiveActiveIntents = useMemo(() => {
    if (lensMode === 'off') return new Set<VisionIntentId>();
    if (lensMode === 'manual') return manualIntents;
    return playbackCtx.autoActiveIntents;
  }, [lensMode, manualIntents, playbackCtx.autoActiveIntents]);

  const activeRewindDeath = useMemo(() => {
    if (!activeRewindDeathId) return null;
    return dataset.deaths.find((d) => d.id === activeRewindDeathId) || null;
  }, [dataset.deaths, activeRewindDeathId]);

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
    if (!stageTopRef.current) return;
    const top = stageTopRef.current.getBoundingClientRect().top;
    if (top < 0 || top > 180) {
      stageTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [stageTopRef]);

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
      if (res?.match && onMatchUpgraded) onMatchUpgraded(res.match);
    } catch (err) {
      setUpgradeError(err instanceof Error ? err.message : '재분석 실패');
    } finally {
      setUpgrading(false);
    }
  };

  const activeFactSheet = useMemo(
    () => (activeChapter ? buildStoryBeatFactSheet(match, activeChapter.beat) : null),
    [match, activeChapter]
  );

  const liveTelemetry = useMemo(() => {
    const activeWards = dataset.wards.filter(
      (w) => w.category === 'core' && w.placedSec <= currentTimeSec && currentTimeSec < w.endSec
    );
    const allyWards = activeWards.filter((w) => w.isAlly);
    return {
      allyWardCount: allyWards.length,
      enemyWardCount: activeWards.length - allyWards.length,
      borderCount: allyWards.filter((w) => w.classifiedIntent === 'border').length,
      previewCount: allyWards.filter((w) => w.classifiedIntent === 'preview').length,
      goldDiff: interpolateGoldDiffAt(dataset.frames, currentTimeSec),
      activeBlindSpot:
        dataset.blindSpots.find(
          (b) => currentTimeSec >= b.startSec && currentTimeSec <= b.endSec
        ) || null,
    };
  }, [dataset, currentTimeSec]);

  const activeChapterAllyPresence = useMemo(() => {
    if (!activeChapter) return [];
    const beat = activeChapter.beat;
    const allySnaps = beat.championSnapshots.filter((s) => s.isAlly);
    return match.players
      .map((p) => {
        const snap = allySnaps.find((s) => s.role === p.role || s.championName === p.championName);
        const distance = snap ? Math.round(Math.hypot(snap.x - beat.x, snap.y - beat.y)) : null;
        const isNear =
          distance !== null
            ? distance <= 4800 || p.championName === beat.highlightChampionName
            : false;
        return { championName: p.championName, role: p.role, isNear, distance };
      })
      .sort((a, b) => Number(b.isNear) - Number(a.isNear));
  }, [activeChapter, match.players]);

  const hasRichBeatTelemetry = useMemo(
    () => beats.some((b) => b.championSnapshots.length > 0 && b.microEvents.length > 0),
    [beats]
  );

  return {
    perspectiveSide,
    loadingTimeline,
    currentTimeSec,
    isPlaying,
    setIsPlaying,
    playbackSpeed,
    setPlaybackSpeed,
    activeRewindDeathId,
    setActiveRewindDeathId,
    rightPanelTab,
    setRightPanelTab,
    lensMode,
    setLensMode,
    manualIntents,
    visionPerspective,
    setVisionPerspective,
    zoomToFocus,
    setZoomToFocus,
    showChampionTrails,
    setShowChampionTrails,
    showEnemyWards,
    setShowEnemyWards,
    upgrading,
    upgradeError,
    dataset,
    chapters,
    playbackCtx,
    activeChapter,
    effectiveActiveIntents,
    activeRewindDeath,
    activeFactSheet,
    liveTelemetry,
    activeChapterAllyPresence,
    isFullTimelineMode: dataset.sourceMeta.mode === 'synced_full',
    hasRichBeatTelemetry,
    handleSeek,
    handleSelectChapter,
    handlePlayFromCause,
    handleRewindToDeath,
    handleJumpFromCoaching,
    handleToggleManualIntent,
    handleShowAllIntents,
    handleUpgradeTimeline,
  };
}
