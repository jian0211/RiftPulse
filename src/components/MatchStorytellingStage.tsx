import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  FileSearch,
  Flame,
  HelpCircle,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Route,
  ShieldCheck,
  Sparkles,
  Swords,
  Target,
  Users,
  ZoomIn,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import {
  RiftCameraMap,
  RiftFocusTarget,
  RiftRoutePoint,
} from './RiftCameraMap';
import { api, IS_STATIC_MODE } from '../lib/api';
import { formatSigned } from '../lib/analyticsEngine';
import {
  buildStoryBeatFactSheet,
  buildStoryBeats,
  formatStoryClock,
  type RichStoryBeat,
} from '../lib/storyBeats';
import {
  AnalyzedMatch,
  MapChampionSnapshot,
  MatchStoryFeedbackBundle,
  Role,
  ROLE_LABELS,
  StoryMomentEvidenceItem,
} from '../types/analytics';

export type { RichStoryBeat };

interface MatchStorytellingStageProps {
  match: AnalyzedMatch;
  ddragonVersion?: string;
  onMatchUpgraded?: (match: AnalyzedMatch) => void;
}

const EVIDENCE_CATEGORY_LABELS: Record<
  StoryMomentEvidenceItem['category'],
  { label: string; className: string }
> = {
  trigger: { label: '발발', className: 'bg-[#FFE4E6] text-[#BE123C]' },
  objective: { label: '오브젝트', className: 'bg-[#FEF9C3] text-[#A16207]' },
  vision: { label: '시야', className: 'bg-[#E0F2FE] text-[#0369A1]' },
  combat: { label: '전투력', className: 'bg-[#F3E8FF] text-[#7E22CE]' },
  positioning: { label: '포지션', className: 'bg-[#ECFCCB] text-[#3F6212]' },
};

export const MatchStorytellingStage: React.FC<MatchStorytellingStageProps> = ({
  match,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  onMatchUpgraded,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [subProgress, setSubProgress] = useState(0.5);
  const [microPlaying, setMicroPlaying] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [zoomMode, setZoomMode] = useState<'auto' | 'overview' | 'detail'>('auto');
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  // Batch AI Storytelling Feedback state (Option B: all moments at once, cached in DB)
  const [storyFeedback, setStoryFeedback] = useState<MatchStoryFeedbackBundle | null>(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const [generatingFeedback, setGeneratingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Layer toggles
  const [showChampions, setShowChampions] = useState(true);
  const [showWards, setShowWards] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showRoute, setShowRoute] = useState(false);
  const [tacticalDim, setTacticalDim] = useState(true);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef(false);

  // Shared chronological beats (1:1 identical IDs with backend AI feedback generator)
  const beats: RichStoryBeat[] = useMemo(() => buildStoryBeats(match), [match]);

  // Weighted scroll segments
  const beatScrollRanges = useMemo(() => {
    const weights = beats.map((b) => (b.isSpotlight ? 1.5 : 1.0));
    const totalWeight = Math.max(1, weights.reduce((s, w) => s + w, 0));
    let acc = 0;
    return weights.map((w) => {
      const start = acc / totalWeight;
      acc += w;
      const end = acc / totalWeight;
      return { start, end };
    });
  }, [beats]);

  // Reset and load cached batch story feedback when match changes
  useEffect(() => {
    let cancelled = false;
    setActiveIdx(0);
    setSubProgress(0.65);
    setPlaying(false);
    setMicroPlaying(false);
    setZoomMode('auto');
    setUpgradeError(null);
    setFeedbackError(null);
    setStoryFeedback(null);
    setLoadingFeedback(true);

    api
      .getMatchStoryFeedback(match.matchId)
      .then((res) => {
        if (!cancelled) {
          setStoryFeedback(res.feedback || null);
        }
      })
      .catch(() => {
        // Ignore initial cache lookup error
      })
      .finally(() => {
        if (!cancelled) setLoadingFeedback(false);
      });

    return () => {
      cancelled = true;
    };
  }, [match.matchId]);

  const hasRealMapSnapshots = useMemo(
    () =>
      beats.some(
        (b) =>
          (b.objective?.championSnapshots && b.objective.championSnapshots.length > 0) ||
          (b.death?.championSnapshots && b.death.championSnapshots.length > 0)
      ),
    [beats]
  );

  // Desktop section-level scroll pinning
  const STICKY_STAGE_TOP = 74;

  useEffect(() => {
    if (beats.length <= 1) return;
    const onScroll = () => {
      if (isProgrammaticScrollRef.current || playing) return;
      if (window.innerWidth < 1024) return;
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const scrollableDistance = rect.height - (window.innerHeight - STICKY_STAGE_TOP);
      if (scrollableDistance <= 40) return;
      const scrolled = STICKY_STAGE_TOP - rect.top;
      if (scrolled < -100 || scrolled > scrollableDistance + 100) return;
      const progress = Math.max(0, Math.min(0.9999, scrolled / scrollableDistance));
      let idx = beatScrollRanges.findIndex((r) => progress >= r.start && progress < r.end);
      if (idx < 0) idx = beats.length - 1;
      const seg = beatScrollRanges[idx];
      const localP = seg
        ? Math.max(0, Math.min(1, (progress - seg.start) / Math.max(0.0001, seg.end - seg.start)))
        : 0.65;
      setActiveIdx((prev) => (prev === idx ? prev : idx));
      setSubProgress(localP);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [beats.length, beatScrollRanges, playing]);

  const jumpToBeat = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(beats.length - 1, idx));
      setPlaying(false);
      setZoomMode('auto');
      setActiveIdx(clamped);
      setSubProgress(0.65);

      if (window.innerWidth >= 1024 && trackRef.current && beats.length > 1) {
        const rect = trackRef.current.getBoundingClientRect();
        const trackTopAbs = window.scrollY + rect.top;
        const scrollableDistance = rect.height - (window.innerHeight - STICKY_STAGE_TOP);
        const seg = beatScrollRanges[clamped];
        if (scrollableDistance > 40 && seg) {
          const targetProgress = seg.start + (seg.end - seg.start) * 0.65;
          const targetY = trackTopAbs - STICKY_STAGE_TOP + targetProgress * scrollableDistance;
          isProgrammaticScrollRef.current = true;
          window.scrollTo({ top: targetY, behavior: 'smooth' });
          window.setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 550);
        }
      }
    },
    [beats.length, beatScrollRanges]
  );

  // Keyboard arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        jumpToBeat(activeIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        jumpToBeat(activeIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIdx, jumpToBeat]);

  // Auto-play timer
  useEffect(() => {
    if (!playing || beats.length <= 1) return;
    const timer = window.setInterval(() => {
      setZoomMode('auto');
      setActiveIdx((prev) => {
        const next = prev + 1;
        if (next >= beats.length) {
          setPlaying(false);
          return prev;
        }
        return next;
      });
    }, 2800);
    return () => window.clearInterval(timer);
  }, [playing, beats.length]);

  const handleUpgradeSnapshots = async () => {
    if (upgrading) return;
    setUpgrading(true);
    setUpgradeError(null);
    try {
      const res = await api.reanalyzeMatch(match.matchId);
      if (res?.match && onMatchUpgraded) {
        onMatchUpgraded(res.match);
      }
    } catch (err) {
      setUpgradeError(
        err instanceof Error ? err.message : '타임라인 재분석에 실패했습니다.'
      );
    } finally {
      setUpgrading(false);
    }
  };

  const handleGenerateStoryFeedback = async (force = false) => {
    if (generatingFeedback || IS_STATIC_MODE) return;
    setGeneratingFeedback(true);
    setFeedbackError(null);
    try {
      const res = await api.generateMatchStoryFeedback(match.matchId, force);
      if (res?.feedback) {
        setStoryFeedback(res.feedback);
      }
      if (res?.upgradedMatch && onMatchUpgraded) {
        onMatchUpgraded(res.upgradedMatch);
      }
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'AI 스토리텔링 피드백 생성에 실패했습니다.'
      );
    } finally {
      setGeneratingFeedback(false);
    }
  };

  const activeBeat = beats[activeIdx] || null;

  // Match AI feedback for the currently active beat
  const activeAiFeedback = useMemo(() => {
    if (!storyFeedback || !activeBeat) return null;
    return (
      storyFeedback.moments.find((m) => m.beatId === activeBeat.id) ||
      storyFeedback.moments[activeIdx] ||
      null
    );
  }, [storyFeedback, activeBeat, activeIdx]);

  // 100% observable factual evidence sheet (non-speculative)
  const factSheet = useMemo(() => {
    if (!activeBeat) return null;
    return buildStoryBeatFactSheet(match, activeBeat);
  }, [match, activeBeat]);

  const routePoints: RiftRoutePoint[] = useMemo(
    () =>
      beats.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        clock: b.clock,
        label: b.title,
        tone: b.tone,
      })),
    [beats]
  );

  const effectiveZoom = useMemo(() => {
    if (!activeBeat) return 1;
    if (zoomMode === 'overview') return 1;
    if (zoomMode === 'detail') return 2.7;
    return activeBeat.zoom;
  }, [activeBeat, zoomMode]);

  const isSpotlightZoom = Boolean(
    activeBeat && (zoomMode === 'detail' || (zoomMode === 'auto' && activeBeat.isSpotlight))
  );

  const focusTarget: RiftFocusTarget | null = useMemo(() => {
    if (!activeBeat) return null;
    return {
      x: activeBeat.x,
      y: activeBeat.y,
      zoom: effectiveZoom,
      clock: activeBeat.clock,
      title: activeBeat.title,
      subtitle: activeBeat.subtitle,
      badge: activeBeat.badge,
      tone: activeBeat.tone,
    };
  }, [activeBeat, effectiveZoom]);

  // Gold diff at current beat minute + 2-min swing
  const goldStats = useMemo(() => {
    const tl = match.goldTimeline || [];
    if (!activeBeat || tl.length === 0) return { current: 0, swing: 0, minute: 0 };
    const atMin = (m: number) => {
      const found =
        tl.find((p) => p.minute === m) ||
        [...tl].reverse().find((p) => p.minute <= m) ||
        tl[0];
      return found?.teamGoldDiff ?? 0;
    };
    const current = atMin(activeBeat.minute);
    const prev = atMin(Math.max(0, activeBeat.minute - 2));
    return { current, swing: current - prev, minute: activeBeat.minute };
  }, [match.goldTimeline, activeBeat]);

  // Full 5-ally situational presence (near vs far) + nearby enemies
  const teamPresence = useMemo(() => {
    if (!activeBeat) {
      return {
        allies: [] as {
          championName: string;
          label: string;
          role: Role;
          isNear: boolean;
          distance: number | null;
          currentGold?: number;
          level?: number;
        }[],
        enemies: [] as { championName: string; label: string; isNear: boolean; level?: number }[],
        nearAllyCount: 0,
      };
    }

    const allySnaps = activeBeat.championSnapshots.filter((s) => s.isAlly);
    const enemySnaps = activeBeat.championSnapshots.filter((s) => !s.isAlly);

    const allies = match.players.map((p) => {
      const snap = allySnaps.find(
        (s) => s.role === p.role || s.championName === p.championName
      );
      const distance = snap
        ? Math.round(Math.hypot(snap.x - activeBeat.x, snap.y - activeBeat.y))
        : null;
      const isNear =
        distance !== null
          ? distance <= 4800 || p.championName === activeBeat.highlightChampionName
          : false;
      return {
        championName: p.championName,
        label: p.displayName,
        role: p.role,
        isNear,
        distance,
        currentGold: snap?.currentGold,
        level: snap?.level,
      };
    });

    allies.sort((a, b) => {
      if (a.isNear !== b.isNear) return a.isNear ? -1 : 1;
      return (a.distance ?? 99999) - (b.distance ?? 99999);
    });

    const enemies = enemySnaps
      .map((s) => ({
        championName: s.championName,
        label: s.displayName,
        dist: Math.hypot(s.x - activeBeat.x, s.y - activeBeat.y),
        level: s.level,
      }))
      .sort((a, b) => a.dist - b.dist)
      .filter((e, idx) => e.dist <= 5200 || idx < 2)
      .slice(0, 5)
      .map((e) => ({
        championName: e.championName,
        label: e.label,
        isNear: e.dist <= 4800,
        level: e.level,
      }));

    if (enemies.length === 0 && activeBeat.death?.killerChampion) {
      enemies.push({
        championName: activeBeat.death.killerChampion,
        label: `킬러 ${activeBeat.death.killerChampion}`,
        isNear: true,
        level: undefined,
      });
    }

    return {
      allies,
      enemies,
      nearAllyCount: allies.filter((a) => a.isNear).length,
    };
  }, [activeBeat, match.players]);

  const wardBreakdown = useMemo(() => {
    const pins = activeBeat?.wardPins || [];
    let allyStealth = 0;
    let allyControl = 0;
    let enemyPlaced = 0;
    let cleared = 0;
    pins.forEach((wp) => {
      if (wp.action === 'cleared') {
        cleared += 1;
        return;
      }
      const isCtrl = wp.wardType === 'CONTROL_WARD' || wp.wardType === 'VISION_WARD';
      if (wp.team === 'ally') {
        if (isCtrl) allyControl += 1;
        else allyStealth += 1;
      } else {
        enemyPlaced += 1;
      }
    });
    return { allyStealth, allyControl, enemyPlaced, cleared, total: pins.length };
  }, [activeBeat]);

  // Smooth ±30s micro-replay animation
  useEffect(() => {
    if (!microPlaying) return;
    const timer = window.setInterval(() => {
      setSubProgress((prev) => {
        const next = prev + 0.008;
        if (next >= 1) {
          setMicroPlaying(false);
          return 1;
        }
        return next;
      });
    }, 60);
    return () => window.clearInterval(timer);
  }, [microPlaying]);

  useEffect(() => {
    setMicroPlaying(false);
  }, [activeIdx, match.matchId]);

  const microSpan = useMemo(() => {
    if (!activeBeat) return { startSec: 0, endSec: 0 };
    const startSec = Math.max(0, activeBeat.timestampSec - 30);
    const endSec = activeBeat.timestampSec + 30;
    return { startSec, endSec };
  }, [activeBeat]);

  const jumpToMicroSec = useCallback(
    (targetSec: number) => {
      setZoomMode('detail');
      setMicroPlaying(false);
      const span = Math.max(1, microSpan.endSec - microSpan.startSec);
      const p = Math.max(0, Math.min(1, (targetSec - microSpan.startSec) / span));
      setSubProgress(p);
    },
    [microSpan]
  );

  const liveClockSec = useMemo(() => {
    if (!activeBeat) return 0;
    const span = Math.max(1, microSpan.endSec - microSpan.startSec);
    return Math.round(microSpan.startSec + subProgress * span);
  }, [activeBeat, microSpan, subProgress]);

  const relSec = activeBeat ? liveClockSec - activeBeat.timestampSec : 0;
  const microPhaseLabel =
    relSec < -10
      ? '① 셋업 (-30~-10초)'
      : relSec <= 10
        ? '② 교전 (-10~+10초)'
        : '③ 후속 (+10~+30초)';

  // Pre-fight Core Items & Average Level comparison
  const coreItemComparison = useMemo(() => {
    if (!activeBeat) return null;
    const snaps = activeBeat.championSnapshots || [];
    const allySnaps = snaps.filter((s) => s.isAlly);
    const enemySnaps = snaps.filter((s) => !s.isAlly);
    const avgLvl = (arr: MapChampionSnapshot[]) => {
      const lvls = arr.map((s) => s.level).filter((v): v is number => typeof v === 'number');
      if (lvls.length === 0) return null;
      return Number((lvls.reduce((a, b) => a + b, 0) / lvls.length).toFixed(1));
    };
    const allyAvgLvl = avgLvl(allySnaps);
    const enemyAvgLvl = avgLvl(enemySnaps);
    const allySorted = [...allySnaps].sort(
      (a, b) =>
        Math.hypot(a.x - activeBeat.x, a.y - activeBeat.y) -
        Math.hypot(b.x - activeBeat.x, b.y - activeBeat.y)
    );
    const enemySorted = [...enemySnaps].sort(
      (a, b) =>
        Math.hypot(a.x - activeBeat.x, a.y - activeBeat.y) -
        Math.hypot(b.x - activeBeat.x, b.y - activeBeat.y)
    );
    const allyWithItems = allySorted
      .filter((s) => (s.completedItemIds && s.completedItemIds.length > 0) || (s.currentGold ?? 0) >= 1100)
      .slice(0, 5);
    const enemyWithItems = enemySorted
      .filter((s) => s.completedItemIds && s.completedItemIds.length > 0)
      .slice(0, 5);

    if (
      allyAvgLvl === null &&
      enemyAvgLvl === null &&
      allyWithItems.length === 0 &&
      enemyWithItems.length === 0
    ) {
      return null;
    }
    return { allyAvgLvl, enemyAvgLvl, allyWithItems, enemyWithItems };
  }, [activeBeat]);

  if (!activeBeat || beats.length === 0) return null;

  const ow = activeBeat.objective;
  const death = activeBeat.death;

  const toneBadgeClass =
    activeBeat.tone === 'lime'
      ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
      : activeBeat.tone === 'warn'
        ? 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]'
        : 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';

  const wardCount = activeBeat.wardPins.length;
  const allyJoinCount = ow?.allyNearCount ?? teamPresence.nearAllyCount;
  const enemyJoinCount = ow?.enemyNearCount ?? teamPresence.enemies.length;
  const joinNumDiff = allyJoinCount - enemyJoinCount;

  return (
    <div
      ref={trackRef}
      className="relative max-lg:!h-auto"
      style={{
        height: `${Math.max(220, beats.length * 40)}vh`,
      }}
    >
      {/* Full-Height 50:50 2-Column Pinned Stage (Left: Map + Controls | Right: Deep Evidence & AI Feedback) */}
      <section className="lg:sticky lg:top-[74px] lg:h-[calc(100vh-90px)] lg:min-h-[620px] rounded-[24px] overflow-hidden border border-[#243B2D] bg-[#09120D] shadow-2xl relative flex flex-col">
        {/* TOP CONTROL BAR */}
        <header className="shrink-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#1B2F22] bg-[#0D1A12]/95 backdrop-blur-md">
          {/* Left Title & Spotlight Zoom Pill */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#84CC16] animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-bold tracking-wider text-[#84CC16]">
                  MOMENT {String(activeIdx + 1).padStart(2, '0')} /{' '}
                  {String(beats.length).padStart(2, '0')}
                </span>
                <span className="font-mono text-[10px] font-bold text-[#F7FAF7] tabular-nums px-1.5 py-0.5 rounded bg-[#1B2F22] border border-[#2A4534]">
                  {isSpotlightZoom ? formatStoryClock(liveClockSec) : activeBeat.clock}
                </span>
                {isSpotlightZoom ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#84CC16]/18 text-[#BEF264] border border-[#84CC16]/45">
                    <ZoomIn className="w-2.5 h-2.5" />
                    <span>
                      {activeBeat.spotlightReason || '정밀 확대'} · {effectiveZoom.toFixed(1)}x
                    </span>
                  </span>
                ) : (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1B2F22] border border-[#2A4534] text-[#A3B8A9] tabular-nums">
                    {effectiveZoom.toFixed(1)}x
                  </span>
                )}
                {activeBeat.hasEstimatedPositions && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#1B2F22] border border-[#2A4534] text-[#A3B8A9]">
                    추정 포지션
                  </span>
                )}
              </div>
              <p className="text-xs font-extrabold text-[#F7FAF7] truncate max-w-[260px] sm:max-w-[420px]">
                {activeBeat.title}
              </p>
            </div>
          </div>

          {/* Right Playback, AI Batch Generate & Zoom Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {!IS_STATIC_MODE && (
              <button
                type="button"
                onClick={() => handleGenerateStoryFeedback(Boolean(storyFeedback))}
                disabled={generatingFeedback}
                title="무료 경량 Gemini 모델로 전체 전환점의 교전 발발·오브젝트 판단·시야 타이밍 피드백을 한 번에 생성합니다"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-[#84CC16] hover:bg-[#A3E635] text-[#121A14] shadow-sm cursor-pointer transition-colors disabled:opacity-60"
              >
                {generatingFeedback ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {generatingFeedback
                    ? `${beats.length}개 장면 AI 분석 중...`
                    : storyFeedback
                      ? 'AI 피드백 다시 생성'
                      : `전체 ${beats.length}개 장면 AI 피드백 생성`}
                </span>
              </button>
            )}

            {!hasRealMapSnapshots && onMatchUpgraded && !IS_STATIC_MODE && (
              <button
                type="button"
                onClick={handleUpgradeSnapshots}
                disabled={upgrading}
                title="Riot 타임라인에서 실제 와드 좌표와 10명 챔피언 위치를 불러옵니다"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ECFCCB] hover:bg-[#D9F99D] text-[#3F6212] border border-[#BEF264] shadow-sm cursor-pointer transition-colors disabled:opacity-60"
              >
                {upgrading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                <span>{upgrading ? '좌표 동기화 중...' : '실제 좌표 동기화'}</span>
              </button>
            )}

            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#111E16] border border-[#2A4534]">
              <button
                type="button"
                onClick={() => jumpToBeat(activeIdx - 1)}
                disabled={activeIdx <= 0}
                aria-label="이전 순간"
                className="p-1.5 rounded-full text-[#D9F99D] hover:bg-[#1B2F22] disabled:opacity-30 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!playing && activeIdx >= beats.length - 1) setActiveIdx(0);
                  setZoomMode('auto');
                  setPlaying((v) => !v);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1B2F22] hover:bg-[#243B2D] text-[#D9F99D] cursor-pointer transition-colors"
              >
                {playing ? (
                  <>
                    <Pause className="w-3 h-3" />
                    <span>일시정지</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>자동 재생</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => jumpToBeat(activeIdx + 1)}
                disabled={activeIdx >= beats.length - 1}
                aria-label="다음 순간"
                className="p-1.5 rounded-full text-[#D9F99D] hover:bg-[#1B2F22] disabled:opacity-30 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#111E16] border border-[#2A4534]">
              <button
                type="button"
                onClick={() => setZoomMode((m) => (m === 'overview' ? 'auto' : 'overview'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  zoomMode === 'overview'
                    ? 'bg-white text-[#121A14]'
                    : 'text-[#D7E3D9] hover:text-white'
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                <span>1.0x</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomMode((m) => (m === 'detail' ? 'auto' : 'detail'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  zoomMode === 'detail'
                    ? 'bg-[#84CC16] text-[#121A14]'
                    : 'text-[#D7E3D9] hover:text-white'
                }`}
              >
                <ZoomIn className="w-3 h-3" />
                <span>확대</span>
              </button>
            </div>
          </div>
        </header>

        {(upgradeError || feedbackError) && (
          <div className="shrink-0 mx-3.5 mt-2 px-3 py-1.5 rounded-xl bg-[#FFE4E6] text-[#BE123C] text-[11px] font-semibold border border-[#FECDD3]">
            {feedbackError || upgradeError}
          </div>
        )}

        {/* 50:50 2-COLUMN BODY: Left Map Stage | Right Information & Tactical Feedback Hub */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3 p-3">
          {/* LEFT 50%: MAP + COMPACT LAYER BAR + MINI GOLD TIMELINE */}
          <div className="flex flex-col gap-2 min-h-0">
            {/* Compact Map Overlay Layer Toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#111E16] border border-[#243B2D]">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  {
                    label: '챔피언',
                    active: showChampions,
                    onClick: () => setShowChampions((v) => !v),
                    icon: Users,
                    badge:
                      activeBeat.championSnapshots.length > 0
                        ? `${activeBeat.championSnapshots.length}`
                        : undefined,
                  },
                  {
                    label: '와드',
                    active: showWards,
                    onClick: () => setShowWards((v) => !v),
                    icon: Eye,
                    badge: wardCount > 0 ? `${wardCount}` : undefined,
                  },
                  {
                    label: '히트맵',
                    active: showHeatmap,
                    onClick: () => setShowHeatmap((v) => !v),
                    icon: Flame,
                  },
                  {
                    label: '전환선',
                    active: showRoute,
                    onClick: () => setShowRoute((v) => !v),
                    icon: Route,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                        item.active
                          ? 'bg-[#1B2F22] text-[#F7FAF7] border-[#4D7C0F]'
                          : 'bg-[#0D1811] text-[#8A978C] border-[#1E3326] hover:text-[#D7E3D9]'
                      }`}
                    >
                      <Icon
                        className={`w-3 h-3 shrink-0 ${
                          item.active ? 'text-[#84CC16]' : 'text-[#5A665C]'
                        }`}
                      />
                      <span>{item.label}</span>
                      {item.badge && (
                        <span className="font-mono text-[9px] text-[#84CC16]">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-[10px] text-[#A3B8A9]">
                <span className="inline-flex items-center gap-1">
                  <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/3340.png`}
                    alt="투명 와드"
                    className="w-3.5 h-3.5 rounded-full ring-1 ring-[#84CC16]"
                  />
                  투명
                </span>
                <span className="inline-flex items-center gap-1">
                  <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/2055.png`}
                    alt="제어 와드"
                    className="w-3.5 h-3.5 rounded-full ring-1 ring-[#F472B6]"
                  />
                  제어
                </span>
                <button
                  type="button"
                  onClick={() => setTacticalDim((v) => !v)}
                  className="font-mono text-[10px] font-bold text-[#BEF264] hover:underline cursor-pointer"
                >
                  {tacticalDim ? '원본맵' : '전술대비'}
                </button>
              </div>
            </div>

            {/* Square Map Viewport */}
            <div
              className="flex-1 min-h-[320px] sm:min-h-[400px] lg:min-h-0 flex items-center justify-center"
              style={{ containerType: 'size' }}
            >
              <div className="relative w-[min(100cqw,100cqh)] h-[min(100cqw,100cqh)]">
                <RiftCameraMap
                  stageMode
                  spotlightMode={isSpotlightZoom}
                  movementProgress={isSpotlightZoom ? subProgress : 0.65}
                  microEvents={activeBeat.microEvents}
                  liveClockSec={isSpotlightZoom ? liveClockSec : null}
                  ddragonVersion={ddragonVersion}
                  focusTarget={focusTarget}
                  deathEvents={match.deathEvents || []}
                  objectiveWindows={match.objectiveWindows || []}
                  routePoints={routePoints}
                  activeRouteIndex={activeIdx}
                  wardPins={activeBeat.wardPins}
                  championSnapshots={activeBeat.championSnapshots}
                  highlightChampionName={activeBeat.highlightChampionName}
                  showChampionsOverride={showChampions}
                  showWardsOverride={showWards}
                  showHeatmapOverride={showHeatmap}
                  showRouteOverride={showRoute}
                  tacticalDimOverride={tacticalDim}
                  onSelectRoutePoint={(idx) => jumpToBeat(idx)}
                />
              </div>
            </div>

            {/* Bottom Compact Gold Timeline Bar */}
            <div className="shrink-0 rounded-2xl bg-[#111E16] border border-[#243B2D] px-3 py-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold text-[#F7FAF7]">
                    시간순 팀 골드 격차
                  </span>
                  <span className="font-mono text-[10px] text-[#8A978C]">
                    {activeBeat.minute}분 기준
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                  <span
                    className={`font-extrabold ${
                      goldStats.current >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                    }`}
                  >
                    {formatSigned(goldStats.current)}G
                  </span>
                  {goldStats.swing !== 0 && (
                    <span className="text-[10px] text-[#A3B8A9]">
                      (2분 {formatSigned(Math.round(goldStats.swing / 100) / 10, 1)}k)
                    </span>
                  )}
                </div>
              </div>
              <div className="h-[68px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={match.goldTimeline || []}
                    margin={{ top: 4, right: 6, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="minute"
                      tickFormatter={(v) => `${v}m`}
                      stroke="#6B7F71"
                      fontSize={9}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => `${v > 0 ? '+' : ''}${Math.round(v / 1000)}k`}
                      stroke="#6B7F71"
                      fontSize={9}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#132118',
                        borderColor: '#2A4534',
                        borderRadius: '10px',
                        color: '#F7FAF7',
                        fontSize: '11px',
                        padding: '4px 8px',
                      }}
                      itemStyle={{ color: '#84CC16', fontWeight: 700 }}
                      labelFormatter={(v) => `${v}분`}
                      formatter={(val) => {
                        const n = Number(val ?? 0);
                        return [`${n >= 0 ? '+' : ''}${Math.round(n).toLocaleString()}G`, '골드차'];
                      }}
                    />
                    <ReferenceLine y={0} stroke="#2A4534" strokeDasharray="3 3" />
                    <ReferenceLine
                      x={goldStats.minute}
                      stroke={activeBeat.tone === 'danger' ? '#FB7185' : '#84CC16'}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="teamGoldDiff"
                      stroke="#84CC16"
                      fill="#84CC16"
                      fillOpacity={0.22}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* RIGHT 50%: INFORMATION HUB (Timeline Strip + Presence + Evidence-Based AI Feedback + Micro Replay) */}
          <aside className="rounded-2xl bg-white/95 border border-white/85 shadow-xl p-4 flex flex-col gap-3 lg:min-h-0 lg:overflow-hidden">
            {/* Fixed Top: Timeline Selector Strip + Moment Header */}
            <div className="shrink-0 space-y-2.5 border-b border-[#E1E5DC] pb-2.5">
              {/* 8-Moment Horizontal Timeline Strip */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-[#5A665C]">
                  <span className="inline-flex items-center gap-1.5">
                    <span>핵심 전환점 타임라인 ({beats.length}개)</span>
                    {storyFeedback && (
                      <span className="font-mono text-[9px] px-1.5 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]">
                        AI 완료 · {storyFeedback.modelUsed}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[#8A978C]">← / → 이동</span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
                  {beats.map((b, idx) => {
                    const isActive = idx === activeIdx;
                    const aiM =
                      storyFeedback?.moments.find((m) => m.beatId === b.id) ||
                      storyFeedback?.moments[idx];
                    const dotColor = aiM
                      ? aiM.verdictTone === 'good'
                        ? 'bg-[#84CC16]'
                        : aiM.verdictTone === 'mixed'
                          ? 'bg-[#FACC15]'
                          : 'bg-[#FB7185]'
                      : b.tone === 'lime'
                        ? 'bg-[#84CC16]'
                        : b.tone === 'warn'
                          ? 'bg-[#FACC15]'
                          : 'bg-[#FB7185]';
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => jumpToBeat(idx)}
                        title={b.title}
                        className={`relative flex flex-col items-center justify-center py-1 px-1 rounded-xl border transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#132118] border-[#2A4534] text-[#F7FAF7] shadow-md scale-[1.02]'
                            : 'bg-[#F7F8F5] border-[#E1E5DC] text-[#5A665C] hover:border-[#C8D0BF]'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                          <span className="font-mono text-[10px] font-extrabold">
                            0{idx + 1}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-[9px] tabular-nums ${
                            isActive ? 'text-[#A3B8A9]' : 'text-[#8A978C]'
                          }`}
                        >
                          {b.clock}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Moment Title & Key Badges */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${toneBadgeClass}`}
                    >
                      {activeBeat.badge}
                    </span>
                    <span className="font-mono text-[11px] font-extrabold text-[#4D7C0F] tabular-nums">
                      {activeBeat.clock}
                    </span>
                    {ow && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          joinNumDiff >= 0
                            ? 'bg-[#ECFCCB] text-[#3F6212]'
                            : 'bg-[#FFE4E6] text-[#BE123C]'
                        }`}
                      >
                        합류 {allyJoinCount}v{enemyJoinCount} ({joinNumDiff >= 0 ? `+${joinNumDiff}` : joinNumDiff})
                      </span>
                    )}
                    {death && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F7F8F5] text-[#121A14] border border-[#E1E5DC]">
                        {death.zoneLabel}
                      </span>
                    )}
                  </div>
                  <h3 className="text-[15px] font-extrabold text-[#121A14] leading-snug">
                    {activeBeat.title}
                  </h3>
                  <p className="text-[11px] text-[#5A665C] leading-snug">
                    {activeBeat.subtitle}
                  </p>
                </div>

                {/* Compact Ally 5-player Presence Strip */}
                {teamPresence.allies.length > 0 && (
                  <div className="flex items-center gap-1.5 bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-2 py-1.5 shrink-0">
                    {teamPresence.allies.map((a) => (
                      <div
                        key={`ally-top-${a.role}-${a.championName}`}
                        title={`${a.label} (${a.championName}) · ${
                          a.isNear ? '교전 반경 합류' : '원거리 위치'
                        }${a.distance !== null ? ` · 거리 ${(a.distance / 1000).toFixed(1)}k` : ''}${
                          a.currentGold && a.currentGold >= 1000
                            ? ` · 미사용 ${a.currentGold.toLocaleString()}G`
                            : ''
                        }`}
                        className={`flex flex-col items-center gap-0.5 ${
                          a.isNear ? 'opacity-100' : 'opacity-45'
                        }`}
                      >
                        <ChampionAvatar
                          championName={a.championName}
                          ddragonVersion={ddragonVersion}
                          size="sm"
                          tone="ally"
                          className={
                            a.isNear
                              ? 'ring-2 ring-[#84CC16] !w-7 !h-7'
                              : 'ring-1 ring-[#C8D0BF] grayscale-[40%] !w-7 !h-7'
                          }
                        />
                        <span
                          className={`font-mono text-[8px] font-bold px-1 rounded ${
                            a.isNear
                              ? 'bg-[#ECFCCB] text-[#3F6212]'
                              : 'bg-white text-[#8A978C]'
                          }`}
                        >
                          {a.isNear
                            ? '합류'
                            : a.distance !== null
                              ? `${(a.distance / 1000).toFixed(1)}k`
                              : '이탈'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Scrollable Detail Hub */}
            <div className="flex-1 lg:overflow-y-auto space-y-3 pr-1">
              {/* Overall Match Flow Summary (once AI feedback is generated) */}
              {storyFeedback?.overallFlowSummary && (
                <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2 text-[11px] text-[#374151] leading-relaxed">
                  <span className="font-extrabold text-[#3F6212] mr-1.5">경기 전체 흐름:</span>
                  {storyFeedback.overallFlowSummary}
                </div>
              )}

              {/* MAIN FEEDBACK SECTION: Evidence-Grounded AI Feedback OR 100% Observable Fact Sheet */}
              {activeAiFeedback ? (
                <div
                  className={`rounded-2xl border p-3.5 space-y-3 ${
                    activeAiFeedback.verdictTone === 'regret'
                      ? 'bg-[#FFF1F2]/75 border-[#FECDD3]'
                      : activeAiFeedback.verdictTone === 'mixed'
                        ? 'bg-[#FEFCE8]/85 border-[#FDE047]'
                        : 'bg-[#ECFCCB]/60 border-[#BEF264]'
                  }`}
                >
                  {/* Verdict Header + Turning Point Jump */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                          activeAiFeedback.verdictTone === 'regret'
                            ? 'bg-[#BE123C] text-white'
                            : activeAiFeedback.verdictTone === 'mixed'
                              ? 'bg-[#A16207] text-white'
                              : 'bg-[#3F6212] text-white'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        {activeAiFeedback.verdictBadge}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToMicroSec(activeAiFeedback.turningPointSec)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2.5 py-1 rounded-full bg-white hover:bg-[#132118] hover:text-[#84CC16] border border-black/10 text-[#121A14] cursor-pointer transition-colors tabular-nums shadow-xs"
                      title="가장 결정적인 분기 시점으로 맵 동선 바로 이동"
                    >
                      <ZoomIn className="w-3 h-3 text-[#4D7C0F]" />
                      <span>
                        분기 시점 {activeAiFeedback.turningPointClock} 보기
                      </span>
                    </button>
                  </div>

                  {/* Headline */}
                  <p className="text-[13px] font-extrabold text-[#121A14] leading-snug">
                    {activeAiFeedback.headline}
                  </p>

                  {/* 3 Core Tactical Verdicts (Trigger / Objective Call / Vision Timing) */}
                  <div className="grid grid-cols-1 gap-2">
                    <div className="rounded-xl bg-white/90 border border-black/8 p-2.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#BE123C]">
                        <Swords className="w-3.5 h-3.5 shrink-0" />
                        <span>1. 교전 발발 근거 — 왜 이 싸움이 열렸나</span>
                      </div>
                      <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                        {activeAiFeedback.fightTriggerAnalysis}
                      </p>
                    </div>

                    <div className="rounded-xl bg-white/90 border border-black/8 p-2.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#A16207]">
                        <Target className="w-3.5 h-3.5 shrink-0" />
                        <span>2. 오브젝트 · 교전 판단 — 치는 게 / 싸우는 게 맞았나</span>
                      </div>
                      <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                        {activeAiFeedback.objectiveCallVerdict}
                      </p>
                    </div>

                    <div className="rounded-xl bg-white/90 border border-black/8 p-2.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#0369A1]">
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>3. 시야 장악 타이밍 — 잡을 시간이 있었는데 놓쳤나</span>
                      </div>
                      <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                        {activeAiFeedback.visionTimingVerdict}
                      </p>
                    </div>
                  </div>

                  {/* Cited Raw Evidence List (Clickable Timestamps) */}
                  {activeAiFeedback.evidenceList.length > 0 && (
                    <div className="rounded-xl bg-white/90 border border-black/8 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-extrabold text-[#374151]">
                        <span className="inline-flex items-center gap-1">
                          <FileSearch className="w-3.5 h-3.5 text-[#4D7C0F]" />
                          판단에 사용한 타임라인 근거 ({activeAiFeedback.evidenceList.length}건)
                        </span>
                        <span className="font-mono text-[9px] text-[#8A978C]">
                          시각 클릭 시 맵 이동
                        </span>
                      </div>
                      <div className="space-y-1">
                        {activeAiFeedback.evidenceList.map((ev, eIdx) => {
                          const cat =
                            EVIDENCE_CATEGORY_LABELS[ev.category] ||
                            EVIDENCE_CATEGORY_LABELS.trigger;
                          return (
                            <div
                              key={`${ev.timestamp}-${eIdx}`}
                              className="flex items-start gap-1.5 text-[11px] text-[#1F2937] leading-snug"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (typeof ev.timestampSec === 'number') {
                                    jumpToMicroSec(ev.timestampSec);
                                  }
                                }}
                                className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#132118] text-[#84CC16] hover:bg-[#1B2F22] shrink-0 cursor-pointer tabular-nums"
                              >
                                {ev.timestamp}
                              </button>
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${cat.className}`}
                              >
                                {cat.label}
                              </span>
                              <span className="flex-1">{ev.fact}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Better Alternative & Next Time Call */}
                  <div className="rounded-xl bg-[#132118] text-[#F7FAF7] p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#D9F99D]">
                      <Compass className="w-3.5 h-3.5 text-[#84CC16]" />
                      <span>분기점 대안 판단 & 다음 판 콜</span>
                    </div>
                    <p className="text-[11.5px] text-[#E5EFE7] leading-relaxed">
                      {activeAiFeedback.betterAlternative}
                    </p>
                    {activeAiFeedback.nextTimeCall && (
                      <p className="text-[11px] font-bold text-[#BEF264] bg-[#1B2F22] border border-[#2A4534] rounded-lg px-2.5 py-1.5">
                        추천 콜: {activeAiFeedback.nextTimeCall}
                      </p>
                    )}
                  </div>

                  {/* Team Retro Questions (Unobservable Variables: Spells / Ults / Voice Comms) */}
                  {activeAiFeedback.retroQuestions.length > 0 && (
                    <div className="rounded-xl bg-white/85 border border-dashed border-[#94A3B8] p-2.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-[#475569]">
                        <HelpCircle className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>API에 없는 변수 — 팀 회고 체크 질문 (스펠·궁·보이스 콜)</span>
                      </div>
                      <ul className="space-y-0.5 pl-4 list-disc text-[11px] text-[#334155] leading-relaxed">
                        {activeAiFeedback.retroQuestions.map((q, qIdx) => (
                          <li key={`rq-${qIdx}`}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                /* BEFORE AI GENERATION: 100% Observable Factual Evidence Sheet + Batch Generate CTA */
                factSheet && (
                  <div className="rounded-2xl bg-[#F7F8F5] border border-[#DCE3D5] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <FileSearch className="w-4 h-4 text-[#4D7C0F]" />
                        <span className="text-xs font-extrabold text-[#121A14]">
                          관측된 타임라인 팩트 근거
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E1E5DC] text-[#5A665C]">
                          추측 배제 · 원본 데이터
                        </span>
                      </div>
                      {!IS_STATIC_MODE && (
                        <button
                          type="button"
                          onClick={() => handleGenerateStoryFeedback(false)}
                          disabled={generatingFeedback || loadingFeedback}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] cursor-pointer transition-colors disabled:opacity-60"
                        >
                          {generatingFeedback || loadingFeedback ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>
                            {loadingFeedback
                              ? '캐시 확인 중...'
                              : generatingFeedback
                                ? 'AI 분석 중...'
                                : `전체 ${beats.length}개 장면 AI 피드백 생성 (무료)`}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <div className="rounded-xl bg-white border border-[#E1E5DC] p-2.5 space-y-0.5">
                        <p className="text-[10px] font-extrabold text-[#BE123C]">
                          1. 교전 발발 팩트
                        </p>
                        <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                          {factSheet.triggerFact}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#E1E5DC] p-2.5 space-y-0.5">
                        <p className="text-[10px] font-extrabold text-[#A16207]">
                          2. 오브젝트 · 합류 · 웨이브 팩트
                        </p>
                        <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                          {factSheet.objectiveCallFact}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#E1E5DC] p-2.5 space-y-0.5">
                        <p className="text-[10px] font-extrabold text-[#0369A1]">
                          3. 시야 장악 · 서폿/정글 거리 팩트
                        </p>
                        <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                          {factSheet.visionTimingFact}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#E1E5DC] p-2.5 space-y-0.5">
                        <p className="text-[10px] font-extrabold text-[#7E22CE]">
                          4. 교전 직전 전투력 비교
                        </p>
                        <p className="text-[11.5px] text-[#1F2937] leading-relaxed">
                          {factSheet.combatPowerFact}
                        </p>
                      </div>
                    </div>

                    <p className="text-[10px] text-[#64748B] leading-snug">
                      {factSheet.unobservableNote}
                    </p>
                  </div>
                )
              )}

              {/* ±30s Precision Movement Replay & Second-by-Second Micro Log */}
              <div className="rounded-2xl bg-[#ECFCCB]/45 border border-[#BEF264] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-extrabold text-[#3F6212]">
                      ±30초 정밀 동선 & 초 단위 전개 로그
                    </span>
                    <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/90 border border-[#D9F99D] text-[#3F6212] truncate">
                      {microPhaseLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setZoomMode('detail');
                      if (!microPlaying && subProgress >= 0.98) setSubProgress(0);
                      setMicroPlaying((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] cursor-pointer shrink-0 transition-colors"
                  >
                    {microPlaying ? (
                      <>
                        <Pause className="w-2.5 h-2.5" />
                        <span>일시정지</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-2.5 h-2.5" />
                        <span>±30초 재생</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Scrubber */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#4D7C0F] tabular-nums">
                    <span>-30초 ({formatStoryClock(microSpan.startSec)})</span>
                    <span className="font-extrabold text-[#121A14]">
                      {formatStoryClock(liveClockSec)} ({relSec >= 0 ? `+${relSec}` : relSec}초)
                    </span>
                    <span>+30초 ({formatStoryClock(microSpan.endSec)})</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(subProgress * 100)}
                    onChange={(e) => {
                      setZoomMode('detail');
                      setMicroPlaying(false);
                      setSubProgress(Number(e.target.value) / 100);
                    }}
                    aria-label="±30초 정밀 동선 시점 조절"
                    className="w-full h-1.5 accent-[#4D7C0F] cursor-pointer"
                  />
                </div>

                {/* Compact Telemetry Chips */}
                <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums">
                  <div className="rounded-xl bg-white/90 border border-[#D9F99D] px-2 py-1.5">
                    <p className="text-[9px] text-[#5A665C]">2분 골드 변화</p>
                    <p
                      className={`text-[11px] font-extrabold ${
                        goldStats.swing >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                      }`}
                    >
                      {formatSigned(goldStats.swing)}G
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/90 border border-[#D9F99D] px-2 py-1.5">
                    <p className="text-[9px] text-[#5A665C]">아군 와드(60초)</p>
                    <p className="text-[11px] font-extrabold text-[#121A14]">
                      투명{wardBreakdown.allyStealth}·제어{wardBreakdown.allyControl}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/90 border border-[#D9F99D] px-2 py-1.5">
                    <p className="text-[9px] text-[#5A665C]">상대 설치 / 제거</p>
                    <p className="text-[11px] font-extrabold text-[#121A14]">
                      {wardBreakdown.enemyPlaced} / {wardBreakdown.cleared}
                    </p>
                  </div>
                </div>

                {/* Second-by-Second Micro-Event Feed */}
                {activeBeat.microEvents.length > 0 && (
                  <div className="rounded-xl bg-white/95 border border-[#D9F99D] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#3F6212]">
                      <span>초 단위 전개 로그 ({activeBeat.microEvents.length}건)</span>
                      <span className="font-mono text-[9px] text-[#5A665C]">
                        클릭 시 맵 시점 이동
                      </span>
                    </div>
                    <div className="max-h-[140px] overflow-y-auto space-y-1 pr-0.5">
                      {activeBeat.microEvents.map((me, mIdx) => {
                        const reached = me.timestampSec <= liveClockSec;
                        const isCurrent =
                          reached &&
                          (mIdx === activeBeat.microEvents.length - 1 ||
                            activeBeat.microEvents[mIdx + 1].timestampSec > liveClockSec);
                        return (
                          <button
                            key={`${me.type}-${me.timestampSec}-${mIdx}`}
                            type="button"
                            onClick={() => jumpToMicroSec(me.timestampSec)}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-left text-[11px] transition-colors cursor-pointer ${
                              isCurrent
                                ? 'bg-[#132118] text-[#F7FAF7] font-bold'
                                : reached
                                  ? 'bg-[#F7F8F5] text-[#121A14] hover:bg-[#ECFCCB]/60'
                                  : 'text-[#8A978C] opacity-70 hover:opacity-100'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  me.team === 'ally' ? 'bg-[#84CC16]' : 'bg-[#FB7185]'
                                }`}
                              />
                              <span className="truncate">{me.label}</span>
                            </span>
                            <span
                              className={`font-mono text-[10px] tabular-nums shrink-0 ${
                                isCurrent ? 'text-[#84CC16]' : 'text-[#5A665C]'
                              }`}
                            >
                              {formatStoryClock(me.timestampSec)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Pre-Fight Core Items, Level & Unspent Gold Comparison */}
              {coreItemComparison && (
                <div className="rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#121A14]">
                    <span>교전 직전 레벨 · 코어템 · 미사용 골드</span>
                    {coreItemComparison.allyAvgLvl !== null &&
                      coreItemComparison.enemyAvgLvl !== null && (
                        <span className="font-mono text-[11px] tabular-nums">
                          <strong className="text-[#3F6212]">
                            아군 Lv.{coreItemComparison.allyAvgLvl}
                          </strong>{' '}
                          vs{' '}
                          <strong className="text-[#BE123C]">
                            상대 Lv.{coreItemComparison.enemyAvgLvl}
                          </strong>
                        </span>
                      )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-[#3F6212]">아군 주요 인원</p>
                      {coreItemComparison.allyWithItems.map((s) => (
                        <div
                          key={`ci-a-${s.role}`}
                          className="flex items-center justify-between gap-1.5 bg-white border border-[#E1E5DC] rounded-lg px-2 py-1"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ChampionAvatar
                              championName={s.championName}
                              ddragonVersion={ddragonVersion}
                              size="sm"
                              tone="ally"
                              className="!w-5 !h-5 shrink-0"
                            />
                            <span className="text-[10px] font-bold text-[#121A14] truncate">
                              {s.displayName}
                            </span>
                            {typeof s.level === 'number' && (
                              <span className="font-mono text-[9px] text-[#5A665C]">
                                Lv.{s.level}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {(s.currentGold ?? 0) >= 1100 && (
                              <span className="font-mono text-[9px] font-bold px-1 py-0.5 rounded bg-[#FEF9C3] text-[#A16207]">
                                {s.currentGold?.toLocaleString()}G
                              </span>
                            )}
                            <div className="flex items-center gap-0.5">
                              {(s.completedItemIds || []).slice(0, 4).map((itemId, ii) => (
                                <img
                                  key={`${s.role}-item-${itemId}-${ii}`}
                                  src={`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${itemId}.png`}
                                  alt={`item-${itemId}`}
                                  className="w-4 h-4 rounded-sm border border-[#E1E5DC]"
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-[#BE123C]">상대 주요 인원</p>
                      {coreItemComparison.enemyWithItems.map((s) => (
                        <div
                          key={`ci-e-${s.role}`}
                          className="flex items-center justify-between gap-1.5 bg-[#FFF1F2]/70 border border-[#FECDD3] rounded-lg px-2 py-1"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ChampionAvatar
                              championName={s.championName}
                              ddragonVersion={ddragonVersion}
                              size="sm"
                              tone="enemy"
                              className="!w-5 !h-5 shrink-0"
                            />
                            <span className="text-[10px] font-bold text-[#121A14] truncate">
                              {s.championName}
                            </span>
                            {typeof s.level === 'number' && (
                              <span className="font-mono text-[9px] text-[#5A665C]">
                                Lv.{s.level}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {(s.completedItemIds || []).slice(0, 4).map((itemId, ii) => (
                              <img
                                key={`${s.role}-eitem-${itemId}-${ii}`}
                                src={`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${itemId}.png`}
                                alt={`item-${itemId}`}
                                className="w-4 h-4 rounded-sm border border-[#FECDD3]"
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Death / Kill Recap Breakdown */}
              {activeBeat.deathRecap && activeBeat.deathRecap.length > 0 && (() => {
                const totalDmg = Math.max(
                  1,
                  activeBeat.deathRecap.reduce((s, d) => s + d.totalDamage, 0)
                );
                return (
                  <div className="rounded-2xl bg-[#132118] border border-[#2A4534] p-3 space-y-2 text-[#F7FAF7]">
                    <div className="flex items-center justify-between text-[11px] font-extrabold">
                      <span className="inline-flex items-center gap-1.5 text-[#FDA4AF]">
                        <Swords className="w-3.5 h-3.5 text-[#FB7185]" />
                        데스 킬 리캡 (피해 분해)
                      </span>
                      <span className="font-mono text-[10px] text-[#A3B8A9] tabular-nums">
                        총 {totalDmg.toLocaleString()} 피해
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {activeBeat.deathRecap.map((src, rIdx) => {
                        const pct = Math.round((src.totalDamage / totalDmg) * 100);
                        const pPct = (src.physicalDamage / Math.max(1, src.totalDamage)) * 100;
                        const mPct = (src.magicDamage / Math.max(1, src.totalDamage)) * 100;
                        const tPct = (src.trueDamage / Math.max(1, src.totalDamage)) * 100;
                        return (
                          <div key={`recap-${src.attackerChampion}-${rIdx}`} className="space-y-0.5">
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <ChampionAvatar
                                  championName={src.attackerChampion}
                                  ddragonVersion={ddragonVersion}
                                  size="sm"
                                  tone="enemy"
                                  className="!w-4 !h-4 shrink-0"
                                />
                                <span className="font-bold text-[#F7FAF7] truncate">
                                  {src.attackerChampion}
                                </span>
                                {src.spellName && (
                                  <span className="text-[9px] text-[#A3B8A9] truncate max-w-[120px]">
                                    ({src.spellName})
                                  </span>
                                )}
                              </span>
                              <span className="font-mono tabular-nums text-[#F7FAF7] shrink-0">
                                {src.totalDamage.toLocaleString()}{' '}
                                <span className="text-[#A3B8A9]">({pct}%)</span>
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#1B2F22] overflow-hidden flex">
                              {pPct > 0 && (
                                <div
                                  className="h-full bg-[#FB7185]"
                                  style={{ width: `${pPct}%` }}
                                  title={`물리 ${src.physicalDamage}`}
                                />
                              )}
                              {mPct > 0 && (
                                <div
                                  className="h-full bg-[#38BDF8]"
                                  style={{ width: `${mPct}%` }}
                                  title={`마법 ${src.magicDamage}`}
                                />
                              )}
                              {tPct > 0 && (
                                <div
                                  className="h-full bg-[#F8FAFC]"
                                  style={{ width: `${tPct}%` }}
                                  title={`고정 ${src.trueDamage}`}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Objective Phase Details / Death Context + Related Missed Opportunity */}
              {ow && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-2.5 space-y-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#121A14]">
                      <CheckCircle2 className="w-3 h-3 text-[#4D7C0F]" />
                      교전 결과 · 킬 교환
                    </span>
                    <p className="text-[11px] text-[#374151] leading-relaxed">
                      {ow.executionPhase?.summary || ow.outcomeLabel}
                    </p>
                    <p className="font-mono text-[10px] text-[#5A665C]">
                      직전 {ow.preKillsForUs ?? 0}:{ow.preKillsForEnemy ?? 0} → 직후{' '}
                      {ow.afterKillsForUs ?? 0}:{ow.afterKillsForEnemy ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-2.5 space-y-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#121A14]">
                      <ShieldCheck className="w-3 h-3 text-[#4D7C0F]" />
                      후속 전개 · 웨이브
                    </span>
                    <p className="text-[11px] text-[#374151] leading-relaxed">
                      {ow.aftermathPhase?.summary ||
                        ow.playerDetails?.wavePushSummary ||
                        '후속 특이사항 없음'}
                    </p>
                  </div>
                </div>
              )}

              {death && (
                <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold text-[#121A14]">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-[#BE123C]" />
                      데스 기록 요약
                    </span>
                    <span className="font-mono text-[#5A665C]">
                      {ROLE_LABELS[death.victimRole]}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#374151]">
                    교환 판정: <strong>{death.tradeSummary || '교전 발생'}</strong>
                    {(death.unspentGoldAtDeath ?? 0) > 0 && (
                      <> · 사망 시 미사용 골드 {death.unspentGoldAtDeath?.toLocaleString()}G</>
                    )}
                  </p>
                </div>
              )}

              {activeBeat.relatedMissed && (
                <div className="rounded-xl bg-[#FEF9C3]/80 border border-[#FDE047] p-2.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#A16207]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>연관 코칭 감지: {activeBeat.relatedMissed.typeLabel}</span>
                  </div>
                  <p className="text-[11px] text-[#713F12] leading-relaxed">
                    {activeBeat.relatedMissed.situationEvidence}
                  </p>
                </div>
              )}

              {activeBeat.isNearThrowPoint && match.throwPoint && (
                <div className="rounded-xl bg-[#FFE4E6]/80 border border-[#FECDD3] p-2.5 text-[11px] text-[#9F1239] font-medium">
                  <strong className="font-extrabold">
                    흐름 반전 지점 ({match.throwPoint.minute}분):
                  </strong>{' '}
                  {match.throwPoint.summary}
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
};
