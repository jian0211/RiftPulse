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
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Flame,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Route,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import {
  OBJECTIVE_COORDS,
  RiftCameraMap,
  RiftFocusTarget,
  RiftRoutePoint,
} from './RiftCameraMap';
import { api } from '../lib/api';
import { formatSigned } from '../lib/analyticsEngine';
import {
  AnalyzedMatch,
  DeathEvent,
  MapChampionSnapshot,
  MapWardPin,
  MissedOpportunityEvent,
  ObjectiveVisionWindow,
  ROLE_LABELS,
} from '../types/analytics';

interface MatchStorytellingStageProps {
  match: AnalyzedMatch;
  ddragonVersion?: string;
  onMatchUpgraded?: (match: AnalyzedMatch) => void;
}

const OBJ_LABELS: Record<'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR', string> = {
  VOID_GRUB: '공허 유충',
  DRAGON: '드래곤',
  RIFT_HERALD: '협곡의 전령',
  BARON_NASHOR: '바론 내셔',
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface RichStoryBeat {
  id: string;
  kind: 'objective' | 'death';
  timestampSec: number;
  minute: number;
  clock: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: 'lime' | 'warn' | 'danger';
  x: number;
  y: number;
  zoom: number;
  objective?: ObjectiveVisionWindow;
  death?: DeathEvent;
  wardPins: MapWardPin[];
  championSnapshots: MapChampionSnapshot[];
  highlightChampionName?: string | null;
  relatedMissed?: MissedOpportunityEvent | null;
  isNearThrowPoint?: boolean;
}

function buildFallbackSnapshots(
  match: AnalyzedMatch,
  beat: { kind: 'objective' | 'death'; x: number; y: number; death?: DeathEvent }
): MapChampionSnapshot[] {
  if (beat.kind === 'death' && beat.death) {
    const snaps: MapChampionSnapshot[] = [
      {
        role: beat.death.victimRole,
        championName: beat.death.championName,
        displayName: beat.death.victimName,
        isAlly: true,
        x: beat.death.x,
        y: beat.death.y,
        currentGold: beat.death.unspentGoldAtDeath,
      },
    ];
    if (beat.death.killerChampion) {
      snaps.push({
        role: 'MID',
        championName: beat.death.killerChampion,
        displayName: beat.death.killerChampion,
        isAlly: false,
        x: Math.min(14600, beat.death.x + 520),
        y: Math.min(14600, beat.death.y + 380),
      });
    }
    return snaps;
  }
  return [];
}

export const MatchStorytellingStage: React.FC<MatchStorytellingStageProps> = ({
  match,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  onMatchUpgraded,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [overviewZoom, setOverviewZoom] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  // Layer toggles (Route line is OFF by default so map stays clean & readable)
  const [showChampions, setShowChampions] = useState(true);
  const [showWards, setShowWards] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showRoute, setShowRoute] = useState(false);
  const [tacticalDim, setTacticalDim] = useState(true);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef(false);

  // Build up to 8 rich chronological beats with full situational telemetry
  const beats: RichStoryBeat[] = useMemo(() => {
    const raw: RichStoryBeat[] = [];
    const missedList = match.missedOpportunities || [];
    const throwMin = match.throwPoint?.minute ?? null;

    const findNearMissed = (tsSec: number) =>
      missedList.find((m) => Math.abs(m.timestampSec - tsSec) <= 55) || null;

    (match.objectiveWindows || []).forEach((ow, idx) => {
      const coord = OBJECTIVE_COORDS[ow.objectiveType];
      const minute = Math.max(0, Math.round(ow.timestampSec / 60));
      raw.push({
        id: `obj-${ow.objectiveType}-${ow.timestampSec}-${idx}`,
        kind: 'objective',
        timestampSec: ow.timestampSec,
        minute,
        clock: formatClock(ow.timestampSec),
        title: `${OBJ_LABELS[ow.objectiveType]} ${ow.securedByUs ? '확보' : '헌납'}`,
        subtitle:
          ow.outcomeLabel ||
          `아군 ${ow.allyNearCount ?? 0}명 vs 상대 ${ow.enemyNearCount ?? 0}명 합류`,
        badge: ow.securedByUs ? '오브젝트 확보' : '오브젝트 헌납',
        tone: ow.securedByUs ? 'lime' : 'danger',
        x: coord.x,
        y: coord.y,
        zoom: 2.1,
        objective: ow,
        wardPins: ow.wardPins || [],
        championSnapshots: ow.championSnapshots || [],
        highlightChampionName: null,
        relatedMissed: findNearMissed(ow.timestampSec),
        isNearThrowPoint: throwMin !== null && Math.abs(throwMin - minute) <= 1,
      });
    });

    const keyDeaths = (match.deathEvents || [])
      .filter((d) => d.nearObjective || d.isIsolated)
      .slice(0, 6);

    keyDeaths.forEach((d) => {
      const tooClose = raw.some((b) => Math.abs(b.timestampSec - d.timestampSec) < 25);
      if (tooClose && raw.length >= 6) return;
      const minute = Math.max(0, Math.round(d.timestampSec / 60));
      raw.push({
        id: `death-${d.id}`,
        kind: 'death',
        timestampSec: d.timestampSec,
        minute,
        clock: formatClock(d.timestampSec),
        title: `${d.victimName}(${d.championName}) ${
          d.nearObjective ? '오브젝트 직전 데스' : '고립 데스'
        }`,
        subtitle: `${d.zoneLabel} · ${
          d.tradeSummary || (d.isIsolated ? '아군 이탈 고립 상황' : '주요 교전 이탈')
        }`,
        badge: d.nearObjective ? '직전 데스' : '고립 주의',
        tone: d.nearObjective ? 'danger' : 'warn',
        x: d.x,
        y: d.y,
        zoom: 2.25,
        death: d,
        wardPins: d.wardPins || [],
        championSnapshots:
          d.championSnapshots && d.championSnapshots.length > 0
            ? d.championSnapshots
            : buildFallbackSnapshots(match, { kind: 'death', x: d.x, y: d.y, death: d }),
        highlightChampionName: d.championName,
        relatedMissed: findNearMissed(d.timestampSec),
        isNearThrowPoint: throwMin !== null && Math.abs(throwMin - minute) <= 1,
      });
    });

    if (raw.length === 0 && (match.deathEvents || []).length > 0) {
      (match.deathEvents || []).slice(0, 5).forEach((d) => {
        const minute = Math.max(0, Math.round(d.timestampSec / 60));
        raw.push({
          id: `death-${d.id}`,
          kind: 'death',
          timestampSec: d.timestampSec,
          minute,
          clock: formatClock(d.timestampSec),
          title: `${d.victimName}(${d.championName}) 교전 데스`,
          subtitle: `${d.zoneLabel} · ${d.tradeSummary || '교전 발생'}`,
          badge: d.deathQuality === 'value' ? '가치 데스' : '교전',
          tone: d.deathQuality === 'value' ? 'lime' : 'warn',
          x: d.x,
          y: d.y,
          zoom: 2.1,
          death: d,
          wardPins: d.wardPins || [],
          championSnapshots:
            d.championSnapshots && d.championSnapshots.length > 0
              ? d.championSnapshots
              : buildFallbackSnapshots(match, { kind: 'death', x: d.x, y: d.y, death: d }),
          highlightChampionName: d.championName,
          relatedMissed: findNearMissed(d.timestampSec),
          isNearThrowPoint: throwMin !== null && Math.abs(throwMin - minute) <= 1,
        });
      });
    }

    return raw.sort((a, b) => a.timestampSec - b.timestampSec).slice(0, 8);
  }, [match]);

  // Reset on match switch
  useEffect(() => {
    setActiveIdx(0);
    setPlaying(false);
    setOverviewZoom(false);
    setUpgradeError(null);
  }, [match.matchId]);

  // Does this match already have full 10-champion snapshots from backend?
  const hasRealMapSnapshots = useMemo(
    () =>
      beats.some(
        (b) =>
          (b.objective?.championSnapshots && b.objective.championSnapshots.length > 0) ||
          (b.death?.championSnapshots && b.death.championSnapshots.length > 0)
      ),
    [beats]
  );

  // Desktop section-level scroll pinning: scroll progress through outer track drives activeIdx
  useEffect(() => {
    if (beats.length <= 1) return;
    const onScroll = () => {
      if (isProgrammaticScrollRef.current || playing) return;
      if (window.innerWidth < 1024) return;
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const scrollableDistance = rect.height - window.innerHeight;
      if (scrollableDistance <= 40) return;
      const scrolled = -rect.top;
      if (scrolled < -100 || scrolled > scrollableDistance + 100) return;
      const progress = Math.max(0, Math.min(0.9999, scrolled / scrollableDistance));
      const idx = Math.min(beats.length - 1, Math.floor(progress * beats.length));
      setActiveIdx((prev) => (prev === idx ? prev : idx));
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [beats.length, playing]);

  // Jump to beat (and sync desktop scroll track position so scrolling continues naturally)
  const jumpToBeat = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(beats.length - 1, idx));
      setPlaying(false);
      setOverviewZoom(false);
      setActiveIdx(clamped);

      if (window.innerWidth >= 1024 && trackRef.current && beats.length > 1) {
        const rect = trackRef.current.getBoundingClientRect();
        const trackTopAbs = window.scrollY + rect.top;
        const scrollableDistance = rect.height - window.innerHeight;
        if (scrollableDistance > 40) {
          const targetY =
            trackTopAbs + ((clamped + 0.35) / beats.length) * scrollableDistance;
          isProgrammaticScrollRef.current = true;
          window.scrollTo({ top: targetY, behavior: 'smooth' });
          window.setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 550);
        }
      }
    },
    [beats.length]
  );

  // Keyboard arrow navigation when stage is in view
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
      setOverviewZoom(false);
      setActiveIdx((prev) => {
        const next = prev + 1;
        if (next >= beats.length) {
          setPlaying(false);
          return prev;
        }
        return next;
      });
    }, 2600);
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

  const activeBeat = beats[activeIdx] || null;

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

  const focusTarget: RiftFocusTarget | null = useMemo(() => {
    if (!activeBeat) return null;
    return {
      x: activeBeat.x,
      y: activeBeat.y,
      zoom: overviewZoom ? 1 : activeBeat.zoom,
      clock: activeBeat.clock,
      title: activeBeat.title,
      subtitle: activeBeat.subtitle,
      badge: activeBeat.badge,
      tone: activeBeat.tone,
    };
  }, [activeBeat, overviewZoom]);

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

  // Involved champions strip for Right Panel ("Members" area)
  const involvedChampions = useMemo(() => {
    if (!activeBeat) return { allies: [] as { championName: string; label: string }[], enemies: [] as { championName: string; label: string }[] };
    const allies: { championName: string; label: string }[] = [];
    const enemies: { championName: string; label: string }[] = [];

    if (activeBeat.championSnapshots.length > 0) {
      // Pick champions within 4800 units of the focal point first
      const near = activeBeat.championSnapshots
        .map((s) => ({
          s,
          d: Math.hypot(s.x - activeBeat.x, s.y - activeBeat.y),
        }))
        .sort((a, b) => a.d - b.d);

      near.forEach(({ s, d }) => {
        if (d > 5000 && s.championName !== activeBeat.highlightChampionName) return;
        const item = { championName: s.championName, label: s.displayName };
        if (s.isAlly) allies.push(item);
        else enemies.push(item);
      });
    }

    // Fallback using objective playerDetails or death victim/killer
    if (allies.length === 0 && activeBeat.death) {
      allies.push({
        championName: activeBeat.death.championName,
        label: activeBeat.death.victimName,
      });
      if (activeBeat.death.killerChampion) {
        enemies.push({
          championName: activeBeat.death.killerChampion,
          label: `킬러 ${activeBeat.death.killerChampion}`,
        });
      }
    } else if (allies.length === 0 && activeBeat.objective?.playerDetails) {
      const nearNames = activeBeat.objective.playerDetails.allyNearNames || [];
      match.players.forEach((p) => {
        if (nearNames.some((n) => n.includes(p.displayName) || n.includes(p.championName))) {
          allies.push({ championName: p.championName, label: p.displayName });
        }
      });
      if (allies.length === 0) {
        match.players.slice(0, 5).forEach((p) => {
          allies.push({ championName: p.championName, label: p.displayName });
        });
      }
    }

    return { allies: allies.slice(0, 5), enemies: enemies.slice(0, 5) };
  }, [activeBeat, match.players]);

  if (!activeBeat || beats.length === 0) return null;

  const ow = activeBeat.objective;
  const death = activeBeat.death;

  const toneBadgeClass =
    activeBeat.tone === 'lime'
      ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
      : activeBeat.tone === 'warn'
        ? 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]'
        : 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';

  const setupBadgeClass =
    ow?.setupPhase?.status === 'advantage'
      ? 'bg-[#ECFCCB] text-[#3F6212]'
      : ow?.setupPhase?.status === 'blind'
        ? 'bg-[#FFE4E6] text-[#BE123C]'
        : 'bg-[#FEF9C3] text-[#A16207]';

  const wardCount = activeBeat.wardPins.length;
  const totalVisionBar = ow
    ? Math.max(1, ow.allyWardsPlaced60s + ow.allyWardsCleared60s + ow.enemyWardsPlaced60s)
    : 1;
  const allyVisionPct = ow
    ? Math.round(((ow.allyWardsPlaced60s + ow.allyWardsCleared60s) / totalVisionBar) * 100)
    : 50;

  return (
    <div
      ref={trackRef}
      className="relative max-lg:!h-auto"
      style={{
        // Desktop scroll track height: pins the whole stage while scrolling through 1..N beats
        height: `${Math.max(240, beats.length * 44)}vh`,
      }}
    >
      {/* Full-Section Pinned Stage */}
      <section className="lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:min-h-[650px] lg:max-h-[840px] rounded-[28px] overflow-hidden border border-[#243B2D] bg-[#09120D] shadow-2xl relative flex flex-col">
        {/* BACKGROUND / CENTER HERO: Full-Bleed Real Summoner's Rift Map */}
        <div className="relative flex-1 min-h-[420px] lg:min-h-0 lg:absolute lg:inset-0">
          <RiftCameraMap
            stageMode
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

          {/* Subtle vignette gradients at edges so floating frosted cards pop cleanly */}
          <div className="pointer-events-none hidden lg:block absolute inset-y-0 left-0 w-72 bg-gradient-to-r from-[#09120D]/60 via-[#09120D]/20 to-transparent" />
          <div className="pointer-events-none hidden lg:block absolute inset-y-0 right-0 w-80 bg-gradient-to-l from-[#09120D]/65 via-[#09120D]/20 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#09120D]/75 to-transparent" />
        </div>

        {/* TOP FLOATING CONTROL BAR (Over Map Top) */}
        <header className="relative lg:absolute lg:top-3.5 lg:inset-x-4 z-20 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 lg:px-0 lg:py-0 pointer-events-none">
          {/* Left Title Pill */}
          <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#111E16]/88 backdrop-blur-xl border border-[#2A4534] shadow-lg">
            <span className="w-2 h-2 rounded-full bg-[#84CC16] animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider text-[#84CC16]">
                  MOMENT {String(activeIdx + 1).padStart(2, '0')} /{' '}
                  {String(beats.length).padStart(2, '0')}
                </span>
                <span className="font-mono text-[11px] font-bold text-[#F7FAF7] tabular-nums px-1.5 py-0.5 rounded bg-[#1B2F22] border border-[#2A4534]">
                  {activeBeat.clock}
                </span>
              </div>
              <p className="text-xs font-extrabold text-[#F7FAF7] truncate max-w-[230px] sm:max-w-[320px]">
                {activeBeat.title}
              </p>
            </div>
          </div>

          {/* Center/Right Playback & Upgrade Pills */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {!hasRealMapSnapshots && onMatchUpgraded && (
              <button
                type="button"
                onClick={handleUpgradeSnapshots}
                disabled={upgrading}
                title="Riot 타임라인에서 실제 와드 좌표와 10명 챔피언 위치를 불러옵니다"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#ECFCCB] hover:bg-[#D9F99D] text-[#3F6212] border border-[#BEF264] shadow-md cursor-pointer transition-colors disabled:opacity-60"
              >
                {upgrading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{upgrading ? '좌표 동기화 중...' : '와드·챔프 위치 불러오기'}</span>
              </button>
            )}

            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#111E16]/88 backdrop-blur-xl border border-[#2A4534] shadow-lg">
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
                  setOverviewZoom(false);
                  setPlaying((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#84CC16] hover:bg-[#A3E635] text-[#121A14] cursor-pointer transition-colors"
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

            <button
              type="button"
              onClick={() => setOverviewZoom((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/92 hover:bg-white text-[#121A14] border border-white/70 shadow-lg cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3 h-3 text-[#4D7C0F]" />
              <span>{overviewZoom ? '교전 확대' : '1.0x 전체 맵'}</span>
            </button>
          </div>
        </header>

        {upgradeError && (
          <div className="relative lg:absolute lg:top-16 lg:left-1/2 lg:-translate-x-1/2 z-30 mx-4 lg:mx-0 px-3 py-1.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[11px] font-semibold border border-[#FECDD3] shadow">
            {upgradeError}
          </div>
        )}

        {/* FLOATING SIDE HUD MODALS (Desktop: Float over left & right of big map; Mobile: Clean grid below map) */}
        <div className="relative z-10 flex-1 grid grid-cols-1 md:grid-cols-2 lg:block gap-3 p-3.5 lg:p-0 pointer-events-none">
          {/* LEFT FLOATING MODAL STACK (Map Layers + Vision/Status + Mini Gold Chart) */}
          <aside className="pointer-events-auto lg:absolute lg:left-4 lg:top-[76px] lg:bottom-4 lg:w-[272px] xl:w-[292px] flex flex-col gap-2.5 lg:overflow-y-auto pr-0.5">
            {/* Modal 1: Map Layers & Legend (Reference's Cameras Control Card) */}
            <div className="rounded-2xl bg-white/92 backdrop-blur-xl border border-white/80 shadow-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#121A14] tracking-tight">
                  맵 오버레이 레이어
                </span>
                <span className="font-mono text-[10px] text-[#5A665C]">
                  스크롤로 전환
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {
                    label: '챔피언 위치',
                    active: showChampions,
                    onClick: () => setShowChampions((v) => !v),
                    icon: Users,
                    badge:
                      activeBeat.championSnapshots.length > 0
                        ? `${activeBeat.championSnapshots.length}`
                        : undefined,
                  },
                  {
                    label: '실제 와드',
                    active: showWards,
                    onClick: () => setShowWards((v) => !v),
                    icon: Eye,
                    badge: wardCount > 0 ? `${wardCount}` : undefined,
                  },
                  {
                    label: '데스 히트맵',
                    active: showHeatmap,
                    onClick: () => setShowHeatmap((v) => !v),
                    icon: Flame,
                  },
                  {
                    label: '전환점 선',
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
                      className={`flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        item.active
                          ? 'bg-[#132118] text-[#F7FAF7] border-[#2A4534] shadow-sm'
                          : 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC] hover:border-[#C8D0BF]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Icon
                          className={`w-3 h-3 shrink-0 ${
                            item.active ? 'text-[#84CC16]' : 'text-[#8A978C]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span
                          className={`font-mono text-[10px] px-1 rounded ${
                            item.active
                              ? 'bg-[#1B2F22] text-[#84CC16]'
                              : 'bg-white text-[#5A665C]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Compact Visual Legend */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#E1E5DC] text-[10px] text-[#5A665C]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#84CC16]" />
                  아군·와드
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#FB7185]" />
                  상대·와드
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rotate-45 bg-[#F472B6] inline-block" />
                  제어와드
                </span>
                <button
                  type="button"
                  onClick={() => setTacticalDim((v) => !v)}
                  className="font-mono text-[10px] font-bold text-[#4D7C0F] hover:underline cursor-pointer"
                >
                  {tacticalDim ? '원본맵' : '전술대비'}
                </button>
              </div>
            </div>

            {/* Modal 2: 60s Vision & Situational Gauge (Reference's Locks/Battery Card) */}
            <div className="rounded-2xl bg-white/92 backdrop-blur-xl border border-white/80 shadow-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#121A14]">
                  {ow ? '직전 60초 시야 · 합류' : '사망 시점 전황 스냅샷'}
                </span>
                {ow?.setupPhase && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${setupBadgeClass}`}
                  >
                    {ow.setupPhase.label}
                  </span>
                )}
                {death && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F7F8F5] text-[#121A14] border border-[#E1E5DC]">
                    {death.zoneLabel}
                  </span>
                )}
              </div>

              {ow ? (
                <>
                  {/* Vision Comparison Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="font-bold text-[#3F6212]">
                        아군 {ow.allyWardsPlaced60s}설치 · {ow.allyWardsCleared60s}제거
                      </span>
                      <span className="font-bold text-[#BE123C]">
                        상대 {ow.enemyWardsPlaced60s}설치
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#FFE4E6] overflow-hidden flex">
                      <div
                        className="h-full bg-[#84CC16] transition-all duration-500"
                        style={{ width: `${Math.max(8, Math.min(92, allyVisionPct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Numbers & Kill Score */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2.5 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">합류 인원</p>
                      <p className="font-mono text-xs font-extrabold text-[#121A14] tabular-nums">
                        아군 {ow.allyNearCount ?? 0} vs 상대 {ow.enemyNearCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2.5 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">직전 → 직후 킬</p>
                      <p className="font-mono text-xs font-extrabold text-[#121A14] tabular-nums">
                        {ow.preKillsForUs ?? 0}:{ow.preKillsForEnemy ?? 0} →{' '}
                        {ow.afterKillsForUs ?? 0}:{ow.afterKillsForEnemy ?? 0}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                death && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2.5 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">사망 시 미사용 골드</p>
                      <p
                        className={`font-mono text-xs font-extrabold tabular-nums ${
                          (death.unspentGoldAtDeath || 0) >= 1300
                            ? 'text-[#BE123C]'
                            : 'text-[#121A14]'
                        }`}
                      >
                        {death.unspentGoldAtDeath
                          ? `${death.unspentGoldAtDeath.toLocaleString()}G`
                          : '정보 없음'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2.5 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">주변 60초 와드</p>
                      <p className="font-mono text-xs font-extrabold text-[#121A14] tabular-nums">
                        {wardCount > 0 ? `${wardCount}개 감지` : '시야 없음'}
                      </p>
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Modal 3: Compact Team Gold Timeline Sparkline (Synced to Active Moment!) */}
            <div className="rounded-2xl bg-white/92 backdrop-blur-xl border border-white/80 shadow-xl p-3.5 space-y-1.5 mt-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#121A14]">
                  시간순 팀 골드 격차
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                  <span
                    className={`font-extrabold ${
                      goldStats.current >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                    }`}
                  >
                    {formatSigned(goldStats.current)}G
                  </span>
                  {goldStats.swing !== 0 && (
                    <span className="text-[10px] text-[#5A665C]">
                      ({formatSigned(Math.round(goldStats.swing / 100) / 10, 1)}k)
                    </span>
                  )}
                </div>
              </div>

              <div className="h-[104px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={match.goldTimeline || []}
                    margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="minute"
                      tickFormatter={(v) => `${v}m`}
                      stroke="#8A978C"
                      fontSize={9}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => `${v > 0 ? '+' : ''}${Math.round(v / 1000)}k`}
                      stroke="#8A978C"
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
                    <ReferenceLine y={0} stroke="#CBD5E1" strokeDasharray="3 3" />
                    <ReferenceLine
                      x={goldStats.minute}
                      stroke={activeBeat.tone === 'danger' ? '#E11D48' : '#4D7C0F'}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="teamGoldDiff"
                      stroke="#4D7C0F"
                      fill="#84CC16"
                      fillOpacity={0.22}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </aside>

          {/* RIGHT FLOATING BRIEFING PANEL (Reference's Smart Home Right Side Panel) */}
          <aside className="pointer-events-auto lg:absolute lg:right-4 lg:top-[76px] lg:bottom-4 lg:w-[320px] xl:w-[356px] rounded-2xl bg-white/95 backdrop-blur-xl border border-white/85 shadow-2xl p-4 flex flex-col gap-3 lg:overflow-hidden">
            {/* Title & Verdict */}
            <div className="space-y-1 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${toneBadgeClass}`}
                >
                  {activeBeat.badge}
                </span>
                <span className="font-mono text-[11px] font-bold text-[#4D7C0F] tabular-nums">
                  {activeBeat.clock}
                </span>
              </div>
              <h3 className="text-sm font-extrabold text-[#121A14] leading-snug">
                {activeBeat.title}
              </h3>
              <p className="text-[11px] text-[#5A665C] leading-relaxed">
                {activeBeat.subtitle}
              </p>
            </div>

            {/* Involved Champions Strip (Reference's "Member" Avatars) */}
            {(involvedChampions.allies.length > 0 || involvedChampions.enemies.length > 0) && (
              <div className="shrink-0 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-[#5A665C]">
                  <span>교전 반경 관여 챔피언</span>
                  <span className="font-mono">
                    아군 {involvedChampions.allies.length} · 상대 {involvedChampions.enemies.length}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-2.5 py-2">
                  <div className="flex items-center -space-x-1.5">
                    {involvedChampions.allies.map((c, i) => (
                      <div key={`ally-${c.championName}-${i}`} title={c.label}>
                        <ChampionAvatar
                          championName={c.championName}
                          ddragonVersion={ddragonVersion}
                          size="sm"
                          tone="ally"
                          className="ring-2 ring-white"
                        />
                      </div>
                    ))}
                  </div>
                  {involvedChampions.enemies.length > 0 && (
                    <>
                      <span className="font-mono text-[10px] font-bold text-[#8A978C]">VS</span>
                      <div className="flex items-center -space-x-1.5">
                        {involvedChampions.enemies.map((c, i) => (
                          <div key={`enemy-${c.championName}-${i}`} title={c.label}>
                            <ChampionAvatar
                              championName={c.championName}
                              ddragonVersion={ddragonVersion}
                              size="sm"
                              tone="enemy"
                              className="ring-2 ring-white"
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Horizontal 8-Moment Timeline Strip (Reference's 11 12 13 [14] 15 16 17 Date Strip) */}
            <div className="shrink-0 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-[#5A665C]">
                <span>핵심 전환점 타임라인</span>
                <span className="font-mono">← / → 키보드 이동</span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 lg:grid-cols-4 gap-1.5">
                {beats.map((b, idx) => {
                  const isActive = idx === activeIdx;
                  const dotColor =
                    b.tone === 'lime'
                      ? 'bg-[#84CC16]'
                      : b.tone === 'warn'
                        ? 'bg-[#FACC15]'
                        : 'bg-[#FB7185]';
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => jumpToBeat(idx)}
                      className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border transition-all cursor-pointer ${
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
                        className={`font-mono text-[9px] tabular-nums mt-0.5 ${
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

            {/* Detailed Situational Feed Cards (Reference's Activity Feed) */}
            <div className="flex-1 lg:overflow-y-auto space-y-2 pr-0.5">
              {ow ? (
                <>
                  {/* Card 1: Vision & Wave Setup */}
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#121A14]">
                        <Eye className="w-3.5 h-3.5 text-[#4D7C0F]" />
                        시야 · 웨이브 세팅
                      </span>
                      {ow.setupPhase && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${setupBadgeClass}`}
                        >
                          {ow.setupPhase.label}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#374151] leading-relaxed">
                      {ow.setupPhase?.summary ||
                        `아군 와드 ${ow.allyWardsPlaced60s}설치 · ${ow.allyWardsCleared60s}제거 vs 상대 ${ow.enemyWardsPlaced60s}설치`}
                    </p>
                    {ow.playerDetails?.wavePushSummary && (
                      <p className="text-[10px] font-medium text-[#4D7C0F] bg-[#ECFCCB]/60 rounded-lg px-2 py-1">
                        웨이브: {ow.playerDetails.wavePushSummary}
                      </p>
                    )}
                    {ow.playerDetails && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {ow.playerDetails.wardContributors.slice(0, 3).map((w) => (
                          <span
                            key={w}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#E1E5DC] text-[#3F6212]"
                          >
                            시야: {w}
                          </span>
                        ))}
                        {ow.playerDetails.zeroWardAllies.slice(0, 2).map((z) => (
                          <span
                            key={z}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#FFE4E6]/70 text-[#BE123C]"
                          >
                            미기여: {z}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card 2: Convergence & Positioning */}
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#121A14]">
                        <Users className="w-3.5 h-3.5 text-[#4D7C0F]" />
                        합류 · 포지셔닝
                      </span>
                      {ow.convergencePhase && (
                        <span className="text-[10px] font-bold text-[#5A665C]">
                          {ow.convergencePhase.label}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#374151] leading-relaxed">
                      {ow.convergencePhase?.summary ||
                        `아군 ${ow.allyNearCount ?? 0}명 vs 상대 ${ow.enemyNearCount ?? 0}명 합류`}
                    </p>
                    {ow.playerDetails?.allyFarNotes &&
                      ow.playerDetails.allyFarNotes.length > 0 && (
                        <p className="text-[10px] text-[#B45309] bg-[#FEF9C3]/70 rounded-lg px-2 py-1">
                          이탈/원거리: {ow.playerDetails.allyFarNotes.join(', ')}
                        </p>
                      )}
                    {ow.playerDetails?.unspentGoldHolders &&
                      ow.playerDetails.unspentGoldHolders.length > 0 && (
                        <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#BE123C] bg-[#FFE4E6]/70 rounded-lg px-2 py-1 w-full">
                          <Coins className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            미사용 골드: {ow.playerDetails.unspentGoldHolders.join(', ')}
                          </span>
                        </p>
                      )}
                  </div>

                  {/* Card 3: Execution & Aftermath */}
                  <div className="rounded-xl bg-[#132118] border border-[#2A4534] p-3 space-y-1.5 text-[#F7FAF7]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D9F99D]">
                        <Swords className="w-3.5 h-3.5 text-[#84CC16]" />
                        교전 결과 · 후속 전개
                      </span>
                      {ow.aftermathPhase && (
                        <span className="text-[10px] font-mono font-bold text-[#84CC16]">
                          {ow.aftermathPhase.label}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#D7E3D9] leading-relaxed">
                      {ow.executionPhase?.summary || ow.outcomeLabel}
                    </p>
                    {ow.aftermathPhase?.summary && (
                      <p className="text-[11px] text-[#A3B8A9] leading-relaxed border-t border-[#2A4534] pt-1.5">
                        {ow.aftermathPhase.summary}
                      </p>
                    )}
                    {ow.playerDetails?.prePickActors &&
                      ow.playerDetails.prePickActors.length > 0 && (
                        <p className="text-[10px] font-mono text-[#D9F99D]">
                          직전 픽: {ow.playerDetails.prePickActors.join(' · ')}
                        </p>
                      )}
                  </div>
                </>
              ) : (
                death && (
                  <>
                    {/* Death Moment Detail Card */}
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#121A14]">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#BE123C]" />
                          교전 · 데스 상황 분석
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#5A665C]">
                          {ROLE_LABELS[death.victimRole]}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#374151] leading-relaxed">
                        <strong>{death.victimName}</strong>({death.championName})이(가){' '}
                        <strong>{death.zoneLabel}</strong>에서{' '}
                        {death.killerChampion ? (
                          <>
                            상대 <strong>{death.killerChampion}</strong>에게 처치되었습니다.
                          </>
                        ) : (
                          '처치되었습니다.'
                        )}
                      </p>
                      <p className="text-[11px] font-semibold text-[#121A14] bg-white border border-[#E1E5DC] rounded-lg px-2.5 py-1.5">
                        교환 판정: {death.tradeSummary || '교전 발생'}
                      </p>
                      {death.unspentGoldAtDeath && death.unspentGoldAtDeath >= 900 && (
                        <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#BE123C] bg-[#FFE4E6]/70 rounded-lg px-2 py-1 w-full">
                          <Coins className="w-3 h-3 shrink-0" />
                          귀환 타이밍 놓침: 미사용 골드 {death.unspentGoldAtDeath.toLocaleString()}G 보유 중 사망
                        </p>
                      )}
                    </div>

                    {/* Vision & Coaching Advice Card for Death */}
                    <div className="rounded-xl bg-[#132118] border border-[#2A4534] p-3 space-y-1.5 text-[#F7FAF7]">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D9F99D]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#84CC16]" />
                        재발 방지 포인트
                      </span>
                      <p className="text-[11px] text-[#D7E3D9] leading-relaxed">
                        {death.nearObjective
                          ? '오브젝트 45초 전에는 단독 시야 체크를 피하고 서폿·정글이 함께 2인 이상으로 진입해 와드를 선점하세요.'
                          : death.isIsolated
                            ? '아군과 거리가 벌어진 상태에서 사이드/정글 깊숙이 진입했습니다. 미니맵에서 상대 2명 이상 안 보이면 라인 정지 후 복귀하세요.'
                            : '교전 직전 합류 각도와 미사용 골드 귀환 타이밍을 미리 콜하면 손실 데스를 크게 줄일 수 있습니다.'}
                      </p>
                    </div>
                  </>
                )
              )}

              {/* Optional Connected Missed Opportunity / Throw Point Callout */}
              {activeBeat.relatedMissed && (
                <div className="rounded-xl bg-[#FEF9C3]/80 border border-[#FDE047] p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#A16207]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>연관 코칭 콜: {activeBeat.relatedMissed.typeLabel}</span>
                  </div>
                  <p className="text-[11px] text-[#713F12] leading-relaxed">
                    {activeBeat.relatedMissed.situationEvidence}
                  </p>
                  <p className="text-[10px] font-bold text-[#121A14] bg-white/80 rounded-lg px-2 py-1">
                    추천 콜: &ldquo;{activeBeat.relatedMissed.recommendedVoiceCall}&rdquo;
                  </p>
                </div>
              )}

              {activeBeat.isNearThrowPoint && match.throwPoint && (
                <div className="rounded-xl bg-[#FFE4E6]/80 border border-[#FECDD3] p-2.5 text-[11px] text-[#9F1239] font-medium">
                  <strong className="font-extrabold">흐름 반전 지점 ({match.throwPoint.minute}분):</strong>{' '}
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
