import type { RichStoryBeat } from './storyBeatTypes.ts';
import {
  evaluateChapterVerdict,
  getAntiPatternKoreanLabel,
  getIntentKoreanLabel,
  resolveRecommendedIntentForBeat,
} from './storyChapterVerdict.ts';
import type {
  VisionAntiPatternId,
  VisionDeathEvent,
  VisionIntentId,
  VisionObjectiveEvent,
} from './visionCoreTypes.ts';
import type { VisionAnalysisDataset } from './visionDatasetTypes.ts';

export type PlaybackZone = 'cause_window' | 'event_focus' | 'free_scrub';

interface ChapterT30Snapshot {
  rewindSec: number;
  activeAllyCoreWards: number;
  activeEnemyCoreWards: number;
  borderWards: number;
  darknessActions: number;
  previewWards: number;
  hasRecommendedVision: boolean;
  antiPatternsInWindow: VisionAntiPatternId[];
  nearestAllyDistance: number | null;
  nearestAllyLabel: string;
  verdictStatus: 'good' | 'warn' | 'bad' | 'early';
  verdictHeadline: string;
  verdictDetail: string;
}

export interface StoryChapterBinding {
  beat: RichStoryBeat;
  index: number;
  afterPhaseShift: boolean;
  rewindSec: number;
  causeWindowStartSec: number;
  windowEndSec: number;
  recommendedIntent: VisionIntentId | null;
  recommendedIntentLabel: string;
  recommendedIntentShortReason: string;
  linkedDeath: VisionDeathEvent | null;
  linkedObjective: VisionObjectiveEvent | null;
  t30: ChapterT30Snapshot;
}

export interface TimelinePlaybackContext {
  isAfterPhaseShift: boolean;
  activeChapter: StoryChapterBinding | null;
  playbackZone: PlaybackZone;
  secondsUntilChapterEvent: number | null;
  prevChapter: StoryChapterBinding | null;
  nextChapter: StoryChapterBinding | null;
  autoActiveIntents: Set<VisionIntentId>;
  autoIntentReason: string;
}

function findClosestDeath(
  beat: RichStoryBeat,
  allyDeaths: VisionDeathEvent[]
): VisionDeathEvent | null {
  if (beat.kind !== 'death') return null;
  return allyDeaths.reduce<VisionDeathEvent | null>((best, d) => {
    const diff = Math.abs(d.timestampSec - beat.timestampSec);
    if (diff > 15) return best;
    if (!best) return d;
    return diff < Math.abs(best.timestampSec - beat.timestampSec) ? d : best;
  }, null);
}

function findClosestObjective(
  beat: RichStoryBeat,
  objectives: VisionObjectiveEvent[]
): VisionObjectiveEvent | null {
  if (beat.kind !== 'objective') return null;
  return objectives.reduce<VisionObjectiveEvent | null>((best, o) => {
    const diff = Math.abs(o.timestampSec - beat.timestampSec);
    if (diff > 20) return best;
    if (!best) return o;
    return diff < Math.abs(best.timestampSec - beat.timestampSec) ? o : best;
  }, null);
}

function collectAntiPatternsInWindow(
  dataset: VisionAnalysisDataset,
  beatTimestampSec: number
): VisionAntiPatternId[] {
  const startSec = Math.max(0, beatTimestampSec - 60);
  const endSec = beatTimestampSec + 10;
  const antiSet = new Set<VisionAntiPatternId>();
  for (const w of dataset.wards) {
    if (w.isAlly && w.placedSec >= startSec && w.placedSec <= endSec) {
      for (const ap of w.antiPatterns) antiSet.add(ap);
    }
  }
  return Array.from(antiSet);
}

function checkHasRecommendedVision(params: {
  recommendedIntent: VisionIntentId | null;
  borderWards: number;
  darknessActions: number;
  previewWards: number;
  linkedObjective: VisionObjectiveEvent | null;
  allyAtT30Count: number;
}): boolean {
  if (params.recommendedIntent === 'border') return params.borderWards > 0;
  if (params.recommendedIntent === 'darkness') return params.darknessActions > 0;
  if (params.recommendedIntent === 'preview') {
    return params.previewWards > 0 || Boolean(params.linkedObjective?.hasPreviewCoverage);
  }
  return params.allyAtT30Count > 0;
}

function buildSingleChapterBinding(
  beat: RichStoryBeat,
  index: number,
  dataset: VisionAnalysisDataset,
  allyDeaths: VisionDeathEvent[]
): StoryChapterBinding {
  const phaseShiftSec = dataset.phaseShift.timestampSec;
  const afterPhaseShift = beat.timestampSec >= phaseShiftSec;
  const rewindSec = Math.max(0, beat.timestampSec - 30);
  const windowEndSec = Math.min(dataset.sourceMeta.durationSec, beat.timestampSec + 15);
  const linkedDeath = findClosestDeath(beat, allyDeaths);
  const linkedObjective = findClosestObjective(beat, dataset.objectives);

  const { intent: recommendedIntent, reason: recommendedIntentShortReason } =
    resolveRecommendedIntentForBeat(beat, afterPhaseShift, linkedObjective, linkedDeath);

  const activeAtT30 = dataset.wards.filter(
    (w) => w.category === 'core' && w.placedSec <= rewindSec && rewindSec < w.endSec
  );
  const allyAtT30 = activeAtT30.filter((w) => w.isAlly);
  const enemyAtT30 = activeAtT30.filter((w) => !w.isAlly);

  const borderWards = allyAtT30.filter((w) => w.classifiedIntent === 'border').length;
  const previewWards = allyAtT30.filter((w) => w.classifiedIntent === 'preview').length;
  const darknessWards = allyAtT30.filter((w) => w.classifiedIntent === 'darkness').length;
  const darknessClears = dataset.wardKills.filter(
    (k) =>
      k.isAllyKill &&
      k.inDarknessZone &&
      k.timestampSec >= Math.max(0, beat.timestampSec - 60) &&
      k.timestampSec <= beat.timestampSec
  ).length;
  const darknessActions = darknessWards + darknessClears;

  const antiPatternsInWindow = collectAntiPatternsInWindow(dataset, beat.timestampSec);
  const hasRecommendedVision = checkHasRecommendedVision({
    recommendedIntent,
    borderWards,
    darknessActions,
    previewWards,
    linkedObjective,
    allyAtT30Count: allyAtT30.length,
  });

  const verdict = evaluateChapterVerdict({
    afterPhaseShift,
    phaseShiftSec,
    rewindSec,
    recommendedIntent,
    allyAtT30Count: allyAtT30.length,
    enemyAtT30Count: enemyAtT30.length,
    borderWards,
    previewWards,
    darknessActions,
    hasRecommendedVision,
    antiPatternsInWindow,
    linkedDeath,
    linkedObjective,
  });

  return {
    beat,
    index,
    afterPhaseShift,
    rewindSec,
    causeWindowStartSec: rewindSec,
    windowEndSec,
    recommendedIntent,
    recommendedIntentLabel: getIntentKoreanLabel(recommendedIntent),
    recommendedIntentShortReason,
    linkedDeath,
    linkedObjective,
    t30: {
      rewindSec,
      activeAllyCoreWards: allyAtT30.length,
      activeEnemyCoreWards: enemyAtT30.length,
      borderWards,
      darknessActions,
      previewWards,
      hasRecommendedVision,
      antiPatternsInWindow,
      nearestAllyDistance: linkedDeath?.rewind.nearestAllyDistance ?? null,
      nearestAllyLabel: linkedDeath?.rewind.nearestAllyLabel ?? '',
      ...verdict,
    },
  };
}

/**
 * Binds curated RichStoryBeats to the unified VisionAnalysisDataset on a shared 0:00 -> END timeline.
 * Each post-Phase-Shift chapter receives:
 * - A single context-matched Vision Intent lens (Principle 2)
 * - A T-30s cause-window snapshot for natural cause->effect playback & 1-click rewind (Principle 3)
 */
export function buildStoryChapterBindings(
  beats: RichStoryBeat[],
  dataset: VisionAnalysisDataset
): StoryChapterBinding[] {
  const allyDeaths = dataset.deaths.filter((d) => d.isAllyDeath);
  return beats.map((beat, index) => buildSingleChapterBinding(beat, index, dataset, allyDeaths));
}

function findActiveChapterAt(
  chapters: StoryChapterBinding[],
  currentTimeSec: number
): StoryChapterBinding | null {
  const matching = chapters.filter(
    (ch) => currentTimeSec >= ch.causeWindowStartSec && currentTimeSec <= ch.windowEndSec
  );
  if (matching.length === 0) return null;
  if (matching.length === 1) return matching[0] ?? null;
  return matching.reduce((best, cur) =>
    Math.abs(cur.beat.timestampSec - currentTimeSec) <
    Math.abs(best.beat.timestampSec - currentTimeSec)
      ? cur
      : best
  );
}

/**
 * Resolves the exact chapter, cause-window banner state, and auto-matched single Vision Intent zone
 * at any continuous second along 0:00 -> END.
 */
export function resolveTimelinePlaybackContext(
  chapters: StoryChapterBinding[],
  dataset: VisionAnalysisDataset,
  currentTimeSec: number
): TimelinePlaybackContext {
  const isAfterPhaseShift = currentTimeSec >= dataset.phaseShift.timestampSec;
  const activeChapter = findActiveChapterAt(chapters, currentTimeSec);

  let playbackZone: PlaybackZone = 'free_scrub';
  let secondsUntilChapterEvent: number | null = null;
  if (activeChapter) {
    const diff = activeChapter.beat.timestampSec - currentTimeSec;
    playbackZone = diff > 4 ? 'cause_window' : 'event_focus';
    secondsUntilChapterEvent = Math.round(diff);
  }

  const prevChapter =
    [...chapters].reverse().find((ch) => ch.beat.timestampSec < currentTimeSec - 2) || null;
  const nextChapter = chapters.find((ch) => ch.beat.timestampSec > currentTimeSec + 2) || null;

  const autoActiveIntents = new Set<VisionIntentId>();
  let autoIntentReason = '전환점 이전 (초반 점 시야 단계 · 구역 숨김)';

  if (isAfterPhaseShift) {
    if (activeChapter?.recommendedIntent) {
      autoActiveIntents.add(activeChapter.recommendedIntent);
      autoIntentReason = `${activeChapter.beat.clock} ${activeChapter.beat.title} → ${activeChapter.recommendedIntentLabel} 자동 점등`;
    } else {
      const nearObj = dataset.objectives.find(
        (o) =>
          o.afterPhaseShift &&
          currentTimeSec >= o.setupStartSec - 5 &&
          currentTimeSec <= o.timestampSec + 10
      );
      if (nearObj) {
        autoActiveIntents.add('preview');
        autoIntentReason = `${nearObj.label} 셋업 구간 → 예고편 시야 자동 점등`;
      } else {
        autoActiveIntents.add('border');
        autoIntentReason = '15분 이후 일반 운영 구간 → 국경선 시야 자동 점등';
      }
    }
  }

  return {
    isAfterPhaseShift,
    activeChapter,
    playbackZone,
    secondsUntilChapterEvent,
    prevChapter,
    nextChapter,
    autoActiveIntents,
    autoIntentReason,
  };
}

export { getAntiPatternKoreanLabel };
