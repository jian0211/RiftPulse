import { useMemo } from 'react';
import {
  distance2D,
  getIntentZonesForSide,
  projectToSvg1000,
  type ResolvedParticipantState,
  resolveParticipantStateAt,
  type StoryChapterBinding,
  sampleParticipantTrail,
  VISION_INTENT_GUIDES,
  type VisionAnalysisDataset,
  type VisionDeathEvent,
  type VisionIntentId,
  type VisionParticipantMeta,
  type VisionPerspectiveMode,
  type VisionSide,
} from '../../../entities/vision-replay/index.ts';

export const ROLE_SHORT: Record<string, string> = {
  TOP: 'T',
  JUG: 'J',
  MID: 'M',
  ADC: 'A',
  SUP: 'S',
};

const CHAMPION_VISION_RADIUS = 1350;
const WARD_VISION_RADIUS = 1050;
const CONTROL_WARD_REVEAL_RADIUS = 950;

export interface ResolvedParticipantEntry extends VisionParticipantMeta {
  isAlly: boolean;
  state: ResolvedParticipantState;
}

export interface AliveChampionRenderItem extends ResolvedParticipantEntry {
  sx: number;
  sy: number;
  trailPoints: Array<{ sx: number; sy: number }>;
  isVisibleToObserver: boolean;
  spottedByWard: boolean;
  hasPortrait: boolean;
  portraitUrl: string | null;
}

export function polygonCentroid(pts: Array<{ sx: number; sy: number }>): {
  cx: number;
  cy: number;
} {
  const n = Math.max(1, pts.length);
  const sum = pts.reduce((acc, p) => ({ x: acc.x + p.sx, y: acc.y + p.sy }), { x: 0, y: 0 });
  return { cx: sum.x / n, cy: sum.y / n };
}

function isRealChampionSlug(name: string): boolean {
  if (!name || name.includes('_')) return false;
  return /^[A-Za-z][A-Za-z0-9']+$/.test(name);
}

function normalizeChampionDdragonKey(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9]/g, '');
  if (cleaned === 'FiddleSticks') return 'Fiddlesticks';
  if (cleaned === 'Wukong') return 'MonkeyKing';
  return cleaned;
}

interface UseVisionMinimapDataParams {
  dataset: VisionAnalysisDataset;
  currentTimeSec: number;
  perspectiveSide: VisionSide;
  visionPerspective: VisionPerspectiveMode;
  activeIntents: Set<VisionIntentId>;
  activeRewindDeath: VisionDeathEvent | null;
  storyChapters?: StoryChapterBinding[];
  activeChapter?: StoryChapterBinding | null;
  showEnemyWards: boolean;
  showChampions: boolean;
  showChampionTrails: boolean;
  zoomToFocus: boolean;
  ddragonVersion: string;
}

export function useVisionMinimapData({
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
}: UseVisionMinimapDataParams) {
  const enemySide: VisionSide = perspectiveSide === 'BLUE' ? 'RED' : 'BLUE';
  const effectiveZoneSide: VisionSide = visionPerspective === 'enemy' ? enemySide : perspectiveSide;
  const observerTeam: VisionSide | null =
    visionPerspective === 'both'
      ? null
      : visionPerspective === 'ally'
        ? perspectiveSide
        : enemySide;

  const zones = useMemo(
    () => getIntentZonesForSide(effectiveZoneSide).filter((z) => activeIntents.has(z.intent)),
    [effectiveZoneSide, activeIntents]
  );

  const intentMetaMap = useMemo(() => {
    const map = new Map<VisionIntentId, (typeof VISION_INTENT_GUIDES)[number]>();
    for (const g of VISION_INTENT_GUIDES) {
      map.set(g.id, g);
    }
    return map;
  }, []);

  const zoomStyle = useMemo(() => {
    if (!zoomToFocus || !activeChapter) {
      return { transform: 'translate(0%, 0%) scale(1)' };
    }
    const target = projectToSvg1000(activeChapter.beat.x, activeChapter.beat.y);
    const scale = 1.95;
    const halfSpan = 500 / scale;
    const cx = Math.max(halfSpan, Math.min(1000 - halfSpan, target.sx));
    const cy = Math.max(halfSpan, Math.min(1000 - halfSpan, target.sy));
    const txPct = (-(cx - halfSpan) / 10) * scale;
    const tyPct = (-(cy - halfSpan) / 10) * scale;
    return { transform: `translate(${txPct.toFixed(3)}%, ${tyPct.toFixed(3)}%) scale(${scale})` };
  }, [zoomToFocus, activeChapter]);

  const allActiveCoreWards = useMemo(
    () =>
      dataset.wards.filter(
        (w) => w.category === 'core' && w.placedSec <= currentTimeSec && currentTimeSec < w.endSec
      ),
    [dataset.wards, currentTimeSec]
  );

  const observerWards = useMemo(() => {
    if (!observerTeam) return allActiveCoreWards;
    return allActiveCoreWards.filter((w) => w.team === observerTeam);
  }, [allActiveCoreWards, observerTeam]);

  const activeWards = useMemo(() => {
    if (!observerTeam) {
      return allActiveCoreWards.filter((w) => showEnemyWards || w.isAlly);
    }
    const observerControlWards = observerWards.filter((w) => w.wardType === 'CONTROL_WARD');
    return allActiveCoreWards.filter((w) => {
      if (w.team === observerTeam) return true;
      return observerControlWards.some(
        (cw) => distance2D({ x: cw.x, y: cw.y }, { x: w.x, y: w.y }) <= CONTROL_WARD_REVEAL_RADIUS
      );
    });
  }, [allActiveCoreWards, observerTeam, observerWards, showEnemyWards]);

  const recentlyDestroyedWards = useMemo(
    () =>
      dataset.wards.filter((w) => {
        if (w.category !== 'core' || !w.destroyedEarly) return false;
        if (observerTeam && w.team !== observerTeam) return false;
        if (!observerTeam && !showEnemyWards && !w.isAlly) return false;
        return currentTimeSec >= w.endSec && currentTimeSec <= w.endSec + 12;
      }),
    [dataset.wards, currentTimeSec, showEnemyWards, observerTeam]
  );

  const resolvedParticipants: ResolvedParticipantEntry[] = useMemo(
    () =>
      dataset.participants.map((p) => ({
        ...p,
        isAlly: p.team === perspectiveSide,
        state: resolveParticipantStateAt(dataset, p.participantId, currentTimeSec),
      })),
    [dataset, currentTimeSec, perspectiveSide]
  );

  const aliveObserverChampions = useMemo(() => {
    if (!observerTeam) return [];
    return resolvedParticipants.filter(
      (p) => p.team === observerTeam && p.state.isAlive && p.state.pos !== null
    );
  }, [resolvedParticipants, observerTeam]);

  const aliveChampions: AliveChampionRenderItem[] = useMemo(() => {
    if (!showChampions) return [];
    return resolvedParticipants.flatMap((p) => {
      const worldPos = p.state.pos;
      if (!p.state.isAlive || !worldPos) return [];
      const proj = projectToSvg1000(worldPos.x, worldPos.y);
      const trailPoints = showChampionTrails
        ? sampleParticipantTrail(dataset, p.participantId, currentTimeSec, 24).map((pt) =>
            projectToSvg1000(pt.x, pt.y)
          )
        : [];

      let isVisibleToObserver = true;
      let spottedByWard = false;
      if (observerTeam && p.team !== observerTeam) {
        const seenByWard = observerWards.some(
          (w) => distance2D({ x: w.x, y: w.y }, worldPos) <= WARD_VISION_RADIUS
        );
        const seenByChamp = aliveObserverChampions.some(
          (obs) => obs.state.pos && distance2D(obs.state.pos, worldPos) <= CHAMPION_VISION_RADIUS
        );
        isVisibleToObserver = seenByWard || seenByChamp;
        spottedByWard = seenByWard;
      }

      const hasPortrait = isRealChampionSlug(p.championName);
      return [
        {
          ...p,
          ...proj,
          trailPoints,
          isVisibleToObserver,
          spottedByWard,
          hasPortrait,
          portraitUrl: hasPortrait
            ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${normalizeChampionDdragonKey(p.championName)}.png`
            : null,
        },
      ];
    });
  }, [
    showChampions,
    resolvedParticipants,
    showChampionTrails,
    dataset,
    currentTimeSec,
    observerTeam,
    observerWards,
    aliveObserverChampions,
    ddragonVersion,
  ]);

  const currentlyDeadChampions = useMemo(
    () => resolvedParticipants.filter((p) => p.state.isDead),
    [resolvedParticipants]
  );

  const visibleAllyDeaths = useMemo(
    () =>
      dataset.deaths.filter((d) => {
        if (!d.isAllyDeath) return false;
        if (activeRewindDeath?.id === d.id) return true;
        return currentTimeSec >= d.timestampSec && currentTimeSec <= d.timestampSec + 30;
      }),
    [dataset.deaths, currentTimeSec, activeRewindDeath]
  );

  const visibleStoryChapters = useMemo(() => {
    if (!storyChapters || storyChapters.length === 0) return [];
    return storyChapters.filter(
      (ch) =>
        activeChapter?.beat.id === ch.beat.id ||
        (currentTimeSec >= ch.causeWindowStartSec && currentTimeSec <= ch.windowEndSec)
    );
  }, [storyChapters, currentTimeSec, activeChapter]);

  const activeObjectives = useMemo(
    () =>
      dataset.objectives.filter(
        (o) => currentTimeSec >= o.setupStartSec - 15 && currentTimeSec <= o.timestampSec + 30
      ),
    [dataset.objectives, currentTimeSec]
  );

  return {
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
  };
}
