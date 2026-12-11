import React, { useMemo, useState } from 'react';
import { Eye, Layers, RotateCcw } from 'lucide-react';
import { DEFAULT_DDRAGON_VERSION } from '../../lib/constants';
import {
  formatClock,
  resolveParticipantStateAt,
  sampleParticipantTrail,
} from '../../lib/vision/visionAnalyzer';
import type { PlaybackZone, StoryChapterBinding } from '../../lib/vision/storyVisionBridge';
import type {
  VisionAnalysisDataset,
  VisionDeathEvent,
  VisionIntentId,
  VisionPerspectiveMode,
  VisionSide,
} from '../../lib/vision/visionTypes';
import {
  distance2D,
  getIntentZonesForSide,
  PIT_CENTERS,
  projectToSvg1000,
  VISION_INTENT_GUIDES,
} from '../../lib/vision/visionZones';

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
  /** Vision perspective: 'both' (spectator), 'ally' (our team fog-of-war), 'enemy' (enemy team fog-of-war) */
  visionPerspective?: VisionPerspectiveMode;
  onChangeVisionPerspective?: (mode: VisionPerspectiveMode) => void;
  /** Optional unified Replay Story Player overlays & controls */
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

const ROLE_SHORT: Record<string, string> = {
  TOP: 'T',
  JUG: 'J',
  MID: 'M',
  ADC: 'A',
  SUP: 'S',
};

const CHAMPION_VISION_RADIUS = 1350;
const WARD_VISION_RADIUS = 1050;
const CONTROL_WARD_REVEAL_RADIUS = 950;

function polygonCentroid(pts: Array<{ sx: number; sy: number }>): { cx: number; cy: number } {
  const n = Math.max(1, pts.length);
  const sum = pts.reduce((acc, p) => ({ x: acc.x + p.sx, y: acc.y + p.sy }), { x: 0, y: 0 });
  return { cx: sum.x / n, cy: sum.y / n };
}

function isRealChampionSlug(name: string): boolean {
  if (!name) return false;
  if (name.includes('_')) return false;
  return /^[A-Za-z][A-Za-z0-9']+$/.test(name);
}

function normalizeChampionDdragonKey(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9]/g, '');
  if (cleaned === 'FiddleSticks') return 'Fiddlesticks';
  if (cleaned === 'Wukong') return 'MonkeyKing';
  return cleaned;
}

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

  // Determine active observer side for polygons & fog-of-war
  const enemySide: VisionSide = perspectiveSide === 'BLUE' ? 'RED' : 'BLUE';
  const effectiveZoneSide: VisionSide =
    visionPerspective === 'enemy' ? enemySide : perspectiveSide;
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
    VISION_INTENT_GUIDES.forEach((g) => map.set(g.id, g));
    return map;
  }, []);

  // Mathematically exact Spotlight Zoom using transform-origin: 0 0
  const zoomStyle = useMemo(() => {
    if (!zoomToFocus || !activeChapter) {
      return { transform: 'translate(0%, 0%) scale(1)' };
    }
    const target = projectToSvg1000(activeChapter.beat.x, activeChapter.beat.y);
    const scale = 1.95;
    const halfSpan = 500 / scale;
    const cx = Math.max(halfSpan, Math.min(1000 - halfSpan, target.sx));
    const cy = Math.max(halfSpan, Math.min(1000 - halfSpan, target.sy));
    const vx = cx - halfSpan;
    const vy = cy - halfSpan;
    const txPct = (-vx / 10) * scale;
    const tyPct = (-vy / 10) * scale;
    return {
      transform: `translate(${txPct.toFixed(3)}%, ${tyPct.toFixed(3)}%) scale(${scale})`,
    };
  }, [zoomToFocus, activeChapter]);

  // All active core wards at currentTimeSec (before observer filter)
  const allActiveCoreWards = useMemo(
    () =>
      dataset.wards.filter(
        (w) => w.category === 'core' && w.placedSec <= currentTimeSec && currentTimeSec < w.endSec
      ),
    [dataset.wards, currentTimeSec]
  );

  // Wards belonging to the observer team (for fog-of-war vision checks)
  const observerWards = useMemo(() => {
    if (!observerTeam) return allActiveCoreWards;
    return allActiveCoreWards.filter((w) => w.team === observerTeam);
  }, [allActiveCoreWards, observerTeam]);

  // Visible active wards according to visionPerspective & showEnemyWards
  const activeWards = useMemo(() => {
    if (!observerTeam) {
      return allActiveCoreWards.filter((w) => showEnemyWards || w.isAlly);
    }
    // In single-team vision mode: show observer's own wards + opposing wards revealed by observer's Control Ward
    const observerControlWards = observerWards.filter((w) => w.wardType === 'CONTROL_WARD');
    return allActiveCoreWards.filter((w) => {
      if (w.team === observerTeam) return true;
      return observerControlWards.some(
        (cw) => distance2D({ x: cw.x, y: cw.y }, { x: w.x, y: w.y }) <= CONTROL_WARD_REVEAL_RADIUS
      );
    });
  }, [allActiveCoreWards, observerTeam, observerWards, showEnemyWards]);

  // Early-destroyed wards visible briefly (12s) right after destruction, then disappear cleanly
  const recentlyDestroyedWards = useMemo(() => {
    return dataset.wards.filter((w) => {
      if (w.category !== 'core' || !w.destroyedEarly) return false;
      if (observerTeam && w.team !== observerTeam) return false;
      if (!observerTeam && !showEnemyWards && !w.isAlly) return false;
      return currentTimeSec >= w.endSec && currentTimeSec <= w.endSec + 12;
    });
  }, [dataset.wards, currentTimeSec, showEnemyWards, observerTeam]);

  // Resolve alive & dead states for all 10 champions using event-anchored tracks + respawn intervals
  const resolvedParticipants = useMemo(() => {
    return dataset.participants.map((p) => {
      const state = resolveParticipantStateAt(dataset, p.participantId, currentTimeSec);
      const isAlly = p.team === perspectiveSide;
      return {
        ...p,
        isAlly,
        state,
      };
    });
  }, [dataset, currentTimeSec, perspectiveSide]);

  // Living observer champions (for fog-of-war detection)
  const aliveObserverChampions = useMemo(() => {
    if (!observerTeam) return [];
    return resolvedParticipants.filter(
      (p) => p.team === observerTeam && p.state.isAlive && p.state.pos !== null
    );
  }, [resolvedParticipants, observerTeam]);

  // Alive champions with projected coords, trails, and Fog-of-War spotting status
  const aliveChampions = useMemo(() => {
    if (!showChampions) return [];
    return resolvedParticipants
      .filter((p) => p.state.isAlive && p.state.pos !== null)
      .map((p) => {
        const worldPos = p.state.pos!;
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

        return {
          ...p,
          ...proj,
          trailPoints,
          isVisibleToObserver,
          spottedByWard,
          hasPortrait: isRealChampionSlug(p.championName),
          portraitUrl: isRealChampionSlug(p.championName)
            ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${normalizeChampionDdragonKey(p.championName)}.png`
            : null,
        };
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

  // Currently dead champions (hidden from alive layer; shown cleanly in respawn status strip)
  const currentlyDeadChampions = useMemo(
    () => resolvedParticipants.filter((p) => p.state.isDead),
    [resolvedParticipants]
  );

  // Time-gated ally death markers: appear ONLY when the death actually happens (0..30s) or when selected in T-30s rewind
  const visibleAllyDeaths = useMemo(
    () =>
      dataset.deaths.filter((d) => {
        if (!d.isAllyDeath) return false;
        if (activeRewindDeath?.id === d.id) return true;
        return currentTimeSec >= d.timestampSec && currentTimeSec <= d.timestampSec + 30;
      }),
    [dataset.deaths, currentTimeSec, activeRewindDeath]
  );

  // Time-gated story chapter pins: show ONLY chapters currently inside their active temporal window
  const visibleStoryChapters = useMemo(() => {
    if (!storyChapters || storyChapters.length === 0) return [];
    return storyChapters.filter(
      (ch) =>
        activeChapter?.beat.id === ch.beat.id ||
        (currentTimeSec >= ch.causeWindowStartSec && currentTimeSec <= ch.windowEndSec)
    );
  }, [storyChapters, currentTimeSec, activeChapter]);

  // Active objective markers near current time (±75s)
  const activeObjectives = useMemo(
    () =>
      dataset.objectives.filter(
        (o) => currentTimeSec >= o.setupStartSec - 15 && currentTimeSec <= o.timestampSec + 30
      ),
    [dataset.objectives, currentTimeSec]
  );

  const baronPt = projectToSvg1000(PIT_CENTERS.BARON_NASHOR.x, PIT_CENTERS.BARON_NASHOR.y);
  const dragonPt = projectToSvg1000(PIT_CENTERS.DRAGON.x, PIT_CENTERS.DRAGON.y);

  const officialBgUrl = officialImgFallback
    ? FALLBACK_LOCAL_MAP
    : `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/map/map11.png`;

  const hoveredWard = hoveredWardId
    ? [...activeWards, ...recentlyDestroyedWards].find((w) => w.id === hoveredWardId) || null
    : null;

  const isAfterPhaseShift = currentTimeSec >= dataset.phaseShift.timestampSec;

  const perspectiveBadgeText =
    visionPerspective === 'ally'
      ? `우리팀(${perspectiveSide}) 시야 기준`
      : visionPerspective === 'enemy'
        ? `상대팀(${enemySide}) 시야 기준`
        : '양 팀 전체 시야';

  return (
    <div className="flex flex-col h-full bg-[#132118] border border-[#263D2E] rounded-2xl overflow-hidden">
      {/* Minimap Top Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#263D2E] flex flex-wrap items-center justify-between gap-2 bg-[#101C14]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-bold text-[#F2F7F3] whitespace-nowrap">
            소환사의 협곡 공식 맵
          </span>
          <span className="text-xs text-[#7D9484] font-mono tabular-nums whitespace-nowrap">
            {formatClock(currentTimeSec)} · {perspectiveBadgeText}
          </span>
        </div>

        {hideTopControls ? (
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span
              className={
                isAfterPhaseShift ? 'text-[#84CC16] font-bold' : 'text-[#9EB3A4] font-semibold'
              }
            >
              {phaseLabelOverride ||
                (isAfterPhaseShift ? '⚡ 15분+ 의도 시야 단계' : '초반 점 시야 단계')}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {onChangeVisionPerspective ? (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
                role="group"
                aria-label="시야 기준 선택"
              >
                {(
                  [
                    { id: 'both', label: '전체' },
                    { id: 'ally', label: '우리팀 시야' },
                    { id: 'enemy', label: '상대팀 시야' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeVisionPerspective(opt.id)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      visionPerspective === opt.id
                        ? opt.id === 'enemy'
                          ? 'bg-[#BE123C]/40 text-[#FDA4AF] border border-[#FB7185]/45'
                          : 'bg-[#84CC16] text-[#0B140E] border border-[#84CC16] font-bold'
                        : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : !hideSideToggle ? (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
                role="group"
                aria-label="기준 진영 선택"
              >
                <button
                  type="button"
                  onClick={() => onToggleSide('BLUE')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    perspectiveSide === 'BLUE'
                      ? 'bg-[#1D4ED8]/35 text-[#93C5FD] border border-[#3B82F6]/45'
                      : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
                  }`}
                >
                  BLUE 기준
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSide('RED')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    perspectiveSide === 'RED'
                      ? 'bg-[#BE123C]/35 text-[#FDA4AF] border border-[#FB7185]/45'
                      : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
                  }`}
                >
                  RED 기준
                </button>
              </div>
            ) : null}

            {visionPerspective === 'both' && (
              <button
                type="button"
                onClick={() => setInternalShowEnemyWards((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showEnemyWards
                    ? 'bg-[#1A2B20] text-[#F2F7F3] border-[#355541]'
                    : 'bg-[#0E1812] text-[#7D9484] border-[#223629]'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>적 와드</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setInternalShowChampions((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showChampions
                  ? 'bg-[#1A2B20] text-[#F2F7F3] border-[#355541]'
                  : 'bg-[#0E1812] text-[#7D9484] border-[#223629]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>챔피언</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Square Official Summoner's Rift Tactical Stage */}
      <div className="relative flex-1 p-3 sm:p-3.5 flex items-center justify-center bg-[#0B140E]">
        <div className="relative w-full max-w-[590px] aspect-square rounded-xl overflow-hidden border border-[#263D2E] bg-[#0B140E] select-none">
          {/* Exact-Center Zoomable Viewport (origin-top-left guarantees 1:1 coordinate lock) */}
          <div
            className="relative w-full h-full transition-transform duration-500 ease-out origin-top-left"
            style={zoomStyle}
          >
            {/* Fixed Official Summoner's Rift Map Texture (1:1 parity with Riot -120..14870 / -120..14980) */}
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

            {/* 1000x1000 Normalized Summoner's Rift Tactical SVG Overlay */}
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
                    <clipPath key={`clip-${c.participantId}`} id={`vs-champ-clip-${c.participantId}`}>
                      <circle cx={c.sx} cy={c.sy} r={c.isAlly ? 15.5 : 14} />
                    </clipPath>
                  ) : null
                )}
              </defs>

              {/* Layer 1: Subtle Pit Labels (matches official map pit geometry) */}
              <g pointerEvents="none" opacity="0.8">
                <text
                  x={baronPt.sx}
                  y={baronPt.sy + 4}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="800"
                  fill="#E9D5FF"
                  stroke="#0B140E"
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  BARON
                </text>
                <text
                  x={dragonPt.sx}
                  y={dragonPt.sy + 4}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="800"
                  fill="#FDE68A"
                  stroke="#0B140E"
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  DRAGON
                </text>
              </g>

              {/* Layer 2: Target Zone Polygon Overlays (Mirrored to effectiveZoneSide) */}
              {zones.map((zone) => {
                const meta = intentMetaMap.get(zone.intent);
                const projected = zone.points.map((pt) => projectToSvg1000(pt.x, pt.y));
                const pointsAttr = projected.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');
                const { cx, cy } = polygonCentroid(projected);

                return (
                  <g key={zone.id} className="transition-opacity duration-200" pointerEvents="none">
                    <polygon
                      points={pointsAttr}
                      fill={meta?.fillRgba || 'rgba(132,204,22,0.18)'}
                      stroke={meta?.strokeHex || '#84CC16'}
                      strokeWidth="2.6"
                      strokeDasharray={
                        zone.intent === 'preview' ? '9 5' : zone.intent === 'darkness' ? '4 4' : undefined
                      }
                    />
                    <rect
                      x={cx - 64}
                      y={cy - 13}
                      width="128"
                      height="24"
                      rx="6"
                      fill="#0B140E"
                      fillOpacity="0.88"
                      stroke={meta?.strokeHex || '#84CC16'}
                      strokeOpacity="0.72"
                      strokeWidth="1.2"
                    />
                    <text
                      x={cx}
                      y={cy + 4}
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight="700"
                      fill={meta?.strokeHex || '#D9F99D'}
                    >
                      {zone.shortLabel}
                    </text>
                  </g>
                );
              })}

              {/* Layer 2.5: Observer Champion Vision Aura (in Single-Team Vision Mode) */}
              {observerTeam &&
                aliveChampions
                  .filter((c) => c.team === observerTeam)
                  .map((c) => (
                    <circle
                      key={`vision-aura-${c.participantId}`}
                      cx={c.sx}
                      cy={c.sy}
                      r="88"
                      fill={
                        visionPerspective === 'enemy'
                          ? 'url(#vs-champ-vision-enemy)'
                          : 'url(#vs-champ-vision-ally)'
                      }
                      pointerEvents="none"
                    />
                  ))}

              {/* Layer 3: Active Story Chapter Pin (strictly time-gated to its active window) */}
              {visibleStoryChapters.length > 0 && (
                <g>
                  {visibleStoryChapters.map((ch) => {
                    const pt = projectToSvg1000(ch.beat.x, ch.beat.y);
                    const isActive = activeChapter?.beat.id === ch.beat.id;
                    const strokeColor =
                      ch.beat.tone === 'lime'
                        ? '#84CC16'
                        : ch.beat.tone === 'warn'
                          ? '#F59E0B'
                          : '#FB7185';
                    return (
                      <g
                        key={`ch-pin-${ch.beat.id}`}
                        onClick={() => onSelectChapter?.(ch)}
                        className="cursor-pointer"
                        opacity={isActive ? 1 : 0.48}
                      >
                        <title>{`#${ch.index + 1} ${ch.beat.clock} ${ch.beat.title}`}</title>
                        {isActive && (
                          <circle
                            cx={pt.sx}
                            cy={pt.sy}
                            r="34"
                            fill={strokeColor}
                            fillOpacity="0.16"
                            stroke={strokeColor}
                            strokeWidth="2.4"
                            strokeDasharray="6 5"
                          />
                        )}
                        <circle
                          cx={pt.sx}
                          cy={pt.sy}
                          r={isActive ? 16 : 12}
                          fill="#0B140E"
                          stroke={strokeColor}
                          strokeWidth={isActive ? 2.8 : 1.8}
                        />
                        <text
                          x={pt.sx}
                          y={pt.sy + 4.5}
                          textAnchor="middle"
                          fontSize={isActive ? 12.5 : 10.5}
                          fontWeight="800"
                          fontFamily="monospace"
                          fill={strokeColor}
                        >
                          {String(ch.index + 1).padStart(2, '0')}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Layer 4: Active Objective Skirmish Pulses */}
              {activeObjectives.map((obj) => {
                const pt = projectToSvg1000(obj.x, obj.y);
                const isSetup = currentTimeSec < obj.timestampSec;
                const ringColor = obj.hasPreviewCoverage ? '#84CC16' : '#F59E0B';
                return (
                  <g key={obj.id} pointerEvents="none">
                    <circle
                      cx={pt.sx}
                      cy={pt.sy}
                      r={isSetup ? 58 : 48}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="2.5"
                      strokeDasharray={isSetup ? '8 6' : undefined}
                      opacity="0.88"
                    />
                    <rect
                      x={pt.sx - 68}
                      y={pt.sy - 68}
                      width="136"
                      height="24"
                      rx="6"
                      fill="#0B140E"
                      fillOpacity="0.92"
                      stroke={ringColor}
                      strokeWidth="1.4"
                    />
                    <text
                      x={pt.sx}
                      y={pt.sy - 51}
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight="700"
                      fill={ringColor}
                    >
                      {isSetup
                        ? `${obj.label} T-${Math.max(0, Math.round(obj.timestampSec - currentTimeSec))}s`
                        : `${obj.label} ${obj.securedByAlly ? '확보' : '헌납'}`}
                    </text>
                  </g>
                );
              })}

              {/* Layer 5: Active Wards with Circular Remaining Uptime Progress Ring */}
              {activeWards.map((w) => {
                const pt = projectToSvg1000(w.x, w.y);
                const isControl = w.wardType === 'CONTROL_WARD';
                const strokeColor = w.isAlly
                  ? isControl
                    ? '#C084FC'
                    : '#84CC16'
                  : isControl
                    ? '#F472B6'
                    : '#FB7185';
                const visionGrad = w.isAlly
                  ? isControl
                    ? 'url(#vs-ward-control)'
                    : 'url(#vs-ward-ally)'
                  : 'url(#vs-ward-enemy)';

                const ageSec = Math.max(0, currentTimeSec - w.placedSec);
                const isJustPlaced = ageSec <= 5;
                const remainingRatio = isControl
                  ? 1
                  : Math.max(
                      0.05,
                      Math.min(1, (w.endSec - currentTimeSec) / Math.max(1, w.maxDurationSec))
                    );
                const ringR = 16.5;
                const circumference = 2 * Math.PI * ringR;
                const dashOffset = circumference * (1 - remainingRatio);
                const hasAntiPattern = w.antiPatterns.length > 0;
                const visionRadiusSvg = observerTeam ? (isControl ? 74 : 70) : isControl ? 66 : 58;

                return (
                  <g
                    key={w.id}
                    onMouseEnter={() => setHoveredWardId(w.id)}
                    onMouseLeave={() => setHoveredWardId(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.sx}
                      cy={pt.sy}
                      r={visionRadiusSvg}
                      fill={visionGrad}
                      pointerEvents="none"
                    />
                    {isJustPlaced && (
                      <circle
                        cx={pt.sx}
                        cy={pt.sy}
                        r={26 + ageSec * 4.5}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2.4"
                        strokeOpacity={Math.max(0.15, 0.9 - ageSec * 0.16)}
                        pointerEvents="none"
                      />
                    )}
                    <circle cx={pt.sx} cy={pt.sy} r={ringR + 2} fill="#0B140E" stroke="#263D2E" strokeWidth="1.5" />
                    <circle cx={pt.sx} cy={pt.sy} r={ringR} fill="none" stroke="#24382B" strokeWidth="3.5" />
                    <circle
                      cx={pt.sx}
                      cy={pt.sy}
                      r={ringR}
                      fill="none"
                      stroke={hasAntiPattern ? '#FB7185' : strokeColor}
                      strokeWidth="3.8"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      transform={`rotate(-90 ${pt.sx} ${pt.sy})`}
                    />
                    <circle cx={pt.sx} cy={pt.sy} r="8" fill={strokeColor} fillOpacity="0.22" />
                    <text
                      x={pt.sx}
                      y={pt.sy + 5}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="800"
                      fontFamily="monospace"
                      fill={strokeColor}
                    >
                      {isControl ? 'C' : 'W'}
                    </text>
                    {hasAntiPattern && (
                      <circle
                        cx={pt.sx + 13}
                        cy={pt.sy - 13}
                        r="6"
                        fill="#E11D48"
                        stroke="#0B140E"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                );
              })}

              {/* Layer 6: Recently Destroyed Early Wards */}
              {recentlyDestroyedWards.map((w) => {
                const pt = projectToSvg1000(w.x, w.y);
                const badgeText = `파괴됨 (유지 ${w.uptimeSec}초)`;
                const badgeWidth = 148;
                const badgeX = Math.max(10, Math.min(1000 - badgeWidth - 10, pt.sx - badgeWidth / 2));
                const badgeY = pt.sy > 88 ? pt.sy - 48 : pt.sy + 24;

                return (
                  <g
                    key={`destroyed-${w.id}`}
                    onMouseEnter={() => setHoveredWardId(w.id)}
                    onMouseLeave={() => setHoveredWardId(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.sx}
                      cy={pt.sy}
                      r="30"
                      fill="#F43F5E"
                      fillOpacity="0.24"
                      className="rp-pulse-ring"
                    />
                    <circle
                      cx={pt.sx}
                      cy={pt.sy}
                      r="15"
                      fill="#2A0E17"
                      stroke="#FB7185"
                      strokeWidth="2.4"
                      strokeDasharray="4 3"
                    />
                    <line x1={pt.sx - 6} y1={pt.sy - 6} x2={pt.sx + 6} y2={pt.sy + 6} stroke="#FDA4AF" strokeWidth="2.6" />
                    <line x1={pt.sx + 6} y1={pt.sy - 6} x2={pt.sx - 6} y2={pt.sy + 6} stroke="#FDA4AF" strokeWidth="2.6" />
                    <rect
                      x={badgeX}
                      y={badgeY}
                      width={badgeWidth}
                      height="24"
                      rx="6"
                      fill="#2D0C17"
                      stroke="#FB7185"
                      strokeWidth="1.4"
                    />
                    <text
                      x={badgeX + badgeWidth / 2}
                      y={badgeY + 16}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="700"
                      fontFamily="monospace"
                      fill="#FFE4E6"
                    >
                      {badgeText}
                    </text>
                  </g>
                );
              })}

              {/* Layer 6.5: Alive Champion Movement Trails (never crosses death/respawn) */}
              {showChampionTrails &&
                aliveChampions.map((c) => {
                  if (c.trailPoints.length < 2) return null;
                  if (!c.isVisibleToObserver) return null;
                  const pts = c.trailPoints.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');
                  return (
                    <polyline
                      key={`trail-${c.participantId}`}
                      points={pts}
                      fill="none"
                      stroke={c.isAlly ? '#84CC16' : '#FB7185'}
                      strokeOpacity={c.isAlly ? 0.65 : 0.5}
                      strokeWidth={c.isAlly ? 3.2 : 2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="5 5"
                      pointerEvents="none"
                    />
                  );
                })}

              {/* Layer 7: Alive Champions ONLY (Dead champions are hidden until Fountain respawn!) */}
              {aliveChampions.map((c) => {
                const fogHidden = !c.isVisibleToObserver;
                return (
                  <g
                    key={`champ-${c.participantId}`}
                    pointerEvents="none"
                    opacity={fogHidden ? 0.22 : 1}
                  >
                    {/* Spotted-by-ward pulse highlight in single-team Fog-of-War mode */}
                    {observerTeam && c.team !== observerTeam && c.spottedByWard && (
                      <circle
                        cx={c.sx}
                        cy={c.sy}
                        r="23"
                        fill="none"
                        stroke="#FACC15"
                        strokeWidth="2.2"
                        strokeDasharray="4 3"
                      />
                    )}
                    <circle
                      cx={c.sx}
                      cy={c.sy}
                      r={c.isAlly ? 16.5 : 15}
                      fill={c.isAlly ? '#13261A' : '#26121A'}
                      stroke={fogHidden ? '#64748B' : c.isAlly ? '#84CC16' : '#FB7185'}
                      strokeWidth={c.isAlly ? 2.8 : 2.3}
                      strokeDasharray={fogHidden ? '4 3' : undefined}
                    />
                    {c.hasPortrait && c.portraitUrl ? (
                      <image
                        href={c.portraitUrl}
                        x={c.sx - (c.isAlly ? 15.5 : 14)}
                        y={c.sy - (c.isAlly ? 15.5 : 14)}
                        width={c.isAlly ? 31 : 28}
                        height={c.isAlly ? 31 : 28}
                        clipPath={`url(#vs-champ-clip-${c.participantId})`}
                        preserveAspectRatio="xMidYMid slice"
                      />
                    ) : (
                      <text
                        x={c.sx}
                        y={c.sy + 5}
                        textAnchor="middle"
                        fontSize="13.5"
                        fontWeight="800"
                        fontFamily="monospace"
                        fill={c.isAlly ? '#ECFCCB' : '#FFE4E6'}
                      >
                        {ROLE_SHORT[c.role] || '?'}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Layer 8: T-30s Rewind Overlay */}
              {activeRewindDeath && (
                <g pointerEvents="none">
                  {activeRewindDeath.rewind.victimCoordAtRewind &&
                    activeRewindDeath.rewind.nearestAllyCoord && (() => {
                      const vPt = projectToSvg1000(
                        activeRewindDeath.rewind.victimCoordAtRewind.x,
                        activeRewindDeath.rewind.victimCoordAtRewind.y
                      );
                      const aPt = projectToSvg1000(
                        activeRewindDeath.rewind.nearestAllyCoord.x,
                        activeRewindDeath.rewind.nearestAllyCoord.y
                      );
                      const midX = (vPt.sx + aPt.sx) / 2;
                      const midY = (vPt.sy + aPt.sy) / 2;
                      return (
                        <g>
                          <line
                            x1={vPt.sx}
                            y1={vPt.sy}
                            x2={aPt.sx}
                            y2={aPt.sy}
                            stroke="#FBBF24"
                            strokeWidth="2.8"
                            strokeDasharray="8 6"
                          />
                          <rect
                            x={midX - 58}
                            y={midY - 12}
                            width="116"
                            height="24"
                            rx="6"
                            fill="#1C1917"
                            stroke="#FBBF24"
                            strokeWidth="1.4"
                          />
                          <text
                            x={midX}
                            y={midY + 4}
                            textAnchor="middle"
                            fontSize="13"
                            fontWeight="700"
                            fontFamily="monospace"
                            fill="#FEF08A"
                          >
                            거리 {activeRewindDeath.rewind.nearestAllyDistance?.toLocaleString()}
                          </text>
                        </g>
                      );
                    })()}

                  {(() => {
                    const dPt = projectToSvg1000(activeRewindDeath.x, activeRewindDeath.y);
                    return (
                      <g>
                        <circle
                          cx={dPt.sx}
                          cy={dPt.sy}
                          r="34"
                          fill="#FB7185"
                          fillOpacity="0.16"
                          stroke="#FB7185"
                          strokeWidth="2.5"
                          strokeDasharray="6 5"
                        />
                        <text
                          x={dPt.sx}
                          y={dPt.sy - 40}
                          textAnchor="middle"
                          fontSize="13.5"
                          fontWeight="700"
                          fill="#FDA4AF"
                          stroke="#0B140E"
                          strokeWidth="3"
                          paintOrder="stroke"
                        >
                          30초 뒤 데스 지점 ({formatClock(activeRewindDeath.timestampSec)})
                        </text>
                      </g>
                    );
                  })()}
                </g>
              )}

              {/* Layer 9: Time-Gated Clickable Ally Death Markers (0..30s after occurrence, then disappears) */}
              {visibleAllyDeaths.map((d) => {
                const pt = projectToSvg1000(d.x, d.y);
                const isSelected = activeRewindDeath?.id === d.id;
                const elapsed = Math.max(0, currentTimeSec - d.timestampSec);
                const fadeOut = elapsed > 22 ? Math.max(0.25, 1 - (elapsed - 22) / 9) : 0.96;
                const opacity = isSelected ? 1 : fadeOut;

                return (
                  <g
                    key={d.id}
                    opacity={opacity}
                    onClick={() => onClickDeath(d)}
                    className="cursor-pointer"
                  >
                    <title>{`${formatClock(d.timestampSec)} ${d.victimLabel} 데스 — 클릭 시 30초 전(${formatClock(d.rewind.rewindSec)}) 스냅샷으로 역추적`}</title>
                    <circle
                      cx={pt.sx}
                      cy={pt.sy}
                      r={isSelected ? 22 : 14.5}
                      fill="#3F0D1D"
                      fillOpacity="0.92"
                      stroke={isSelected ? '#FFFFFF' : '#FB7185'}
                      strokeWidth={isSelected ? 3 : 2.1}
                    />
                    <line
                      x1={pt.sx - 5.5}
                      y1={pt.sy - 5.5}
                      x2={pt.sx + 5.5}
                      y2={pt.sy + 5.5}
                      stroke="#FFE4E6"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <line
                      x1={pt.sx + 5.5}
                      y1={pt.sy - 5.5}
                      x2={pt.sx - 5.5}
                      y2={pt.sy + 5.5}
                      stroke="#FFE4E6"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Live Cause-Window Overlay Banner (T-30s ~ T-5s) */}
          {playbackZone === 'cause_window' && activeChapter && !hoveredWard && (
            <div className="absolute top-3 left-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#271C0B]/92 border border-[#F59E0B]/55 text-xs text-[#FEF3C7] flex items-center justify-between gap-2 pointer-events-none">
              <span className="truncate font-bold">
                원인 구간 · {activeChapter.beat.title} {secondsUntilChapterEvent ?? 30}초 전 시야 체크
              </span>
              <span className="font-mono text-[11px] text-[#FCD34D] shrink-0">
                {activeChapter.recommendedIntentLabel}
              </span>
            </div>
          )}

          {/* Active Rewind Quick Clear Control */}
          {activeRewindDeath && playbackZone !== 'cause_window' && !hoveredWard && (
            <div className="absolute top-3 left-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#271019]/92 border border-[#FB7185]/50 text-xs text-[#FFE4E6] flex items-center justify-between gap-2">
              <span className="truncate font-semibold">
                T-30s 역추적 중 · {formatClock(activeRewindDeath.rewind.rewindSec)} 상태 (데스:{' '}
                {formatClock(activeRewindDeath.timestampSec)})
              </span>
              <button
                type="button"
                onClick={onClearRewind}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#3F1624] hover:bg-[#571D31] text-[11px] font-semibold text-[#FFE4E6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>해제</span>
              </button>
            </div>
          )}

          {/* Currently Dead / Respawning Strip (shows hidden dead champions + remaining respawn timer) */}
          {currentlyDeadChampions.length > 0 && !hoveredWard && (
            <div className="absolute bottom-3 left-3 right-3 z-20 px-3 py-1.5 rounded-xl bg-[#0B140E]/90 border border-[#3F1D28] text-[11px] text-[#FDA4AF] flex flex-wrap items-center gap-x-3 gap-y-1 pointer-events-none">
              <span className="font-bold text-[#FFE4E6]">사망(부활 대기):</span>
              {currentlyDeadChampions.map((d) => (
                <span key={`dead-tag-${d.participantId}`} className="font-mono tabular-nums">
                  <span className={d.isAlly ? 'text-[#BEF264]' : 'text-[#FDA4AF]'}>
                    {d.isAlly ? '아군' : '적'} {ROLE_SHORT[d.role]}({d.championName})
                  </span>{' '}
                  {d.state.remainingRespawnSec}초
                </span>
              ))}
            </div>
          )}

          {/* Hover Ward Telemetry Strip */}
          {hoveredWard && (
            <div className="absolute bottom-3 left-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#0B140E]/92 border border-[#2C4736] text-xs text-[#E4EFE7] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="font-semibold">
                {hoveredWard.isAlly ? '아군' : '적군'} {hoveredWard.wardLabel} · {hoveredWard.actorLabel}
                {hoveredWard.positionEstimated && (
                  <span className="ml-1.5 text-[10px] font-normal text-[#8EA495]">
                    (설치자 동선 추정)
                  </span>
                )}
              </div>
              <div className="font-mono tabular-nums text-[11px] text-[#9EB3A4]">
                {hoveredWard.zoneLabel} ·{' '}
                {hoveredWard.destroyedEarly && currentTimeSec >= hoveredWard.endSec
                  ? `조기 파괴됨 (유지 ${hoveredWard.uptimeSec}초)`
                  : hoveredWard.wardType === 'CONTROL_WARD'
                    ? `설치 후 ${Math.max(0, Math.round(currentTimeSec - hoveredWard.placedSec))}초 경과 (파괴·교체 전까지 유지)`
                    : `잔여 ${Math.max(0, Math.round(hoveredWard.endSec - currentTimeSec))}초 / 총 ${hoveredWard.uptimeSec}초`}
              </div>
            </div>
          )}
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
