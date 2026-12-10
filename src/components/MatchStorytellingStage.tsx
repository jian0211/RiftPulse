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
  ZoomIn,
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
  DeathDamageSource,
  DeathEvent,
  MapChampionSnapshot,
  MapMicroEvent,
  MapWardPin,
  MissedOpportunityEvent,
  ObjectiveVisionWindow,
  Role,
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
  isSpotlight: boolean;
  spotlightReason?: string;
  hasEstimatedPositions?: boolean;
  objective?: ObjectiveVisionWindow;
  death?: DeathEvent;
  wardPins: MapWardPin[];
  championSnapshots: MapChampionSnapshot[];
  microEvents: MapMicroEvent[];
  deathRecap?: DeathDamageSource[];
  highlightChampionName?: string | null;
  relatedMissed?: MissedOpportunityEvent | null;
  isNearThrowPoint?: boolean;
}

const DEFAULT_ROLE_COORDS: Record<Role, { x: number; y: number }> = {
  TOP: { x: 2600, y: 12100 },
  JUG: { x: 5200, y: 7400 },
  MID: { x: 7400, y: 7400 },
  ADC: { x: 12000, y: 2700 },
  SUP: { x: 11200, y: 3400 },
};

function estimateZoneCoord(zoneHint: string, role: Role): { x: number; y: number } {
  if (zoneHint.includes('탑')) return { x: 2600, y: 12200 };
  if (zoneHint.includes('바텀')) return { x: 12100, y: 2600 };
  if (zoneHint.includes('미드')) return { x: 7450, y: 7450 };
  if (zoneHint.includes('바론') || zoneHint.includes('전령') || zoneHint.includes('유충')) {
    return { x: 5050, y: 10350 };
  }
  if (zoneHint.includes('드래곤')) return { x: 9850, y: 4450 };
  if (zoneHint.includes('정글')) return { x: 4800, y: 6200 };
  if (zoneHint.includes('본진') || zoneHint.includes('기지')) return { x: 1800, y: 1800 };
  return DEFAULT_ROLE_COORDS[role];
}

function clampRift(v: number): number {
  return Math.max(450, Math.min(14450, Math.round(v)));
}

function buildFallbackSnapshots(
  match: AnalyzedMatch,
  beat: {
    kind: 'objective' | 'death';
    x: number;
    y: number;
    death?: DeathEvent;
    objective?: ObjectiveVisionWindow;
  }
): MapChampionSnapshot[] {
  const snaps: MapChampionSnapshot[] = [];

  if (beat.kind === 'objective' && beat.objective) {
    const nearNames = beat.objective.playerDetails?.allyNearNames || [];
    const farNotes = beat.objective.playerDetails?.allyFarNotes || [];
    let nearSlot = 0;

    match.players.forEach((p, idx) => {
      const farNote = farNotes.find(
        (n) => n.includes(p.displayName) || n.includes(p.championName)
      );
      const isNear =
        !farNote &&
        (nearNames.some((n) => n.includes(p.displayName) || n.includes(p.championName)) ||
          nearNames.length === 0);

      let px: number;
      let py: number;
      if (isNear) {
        const angle = (nearSlot / Math.max(1, match.players.length)) * Math.PI * 2 + 0.5;
        const radius = 950 + (nearSlot % 2) * 520;
        px = clampRift(beat.x + Math.cos(angle) * radius);
        py = clampRift(beat.y + Math.sin(angle) * radius);
        nearSlot += 1;
      } else {
        const est = estimateZoneCoord(farNote || '', p.role);
        px = clampRift(est.x + ((idx % 3) - 1) * 320);
        py = clampRift(est.y + ((idx % 2) - 0.5) * 320);
      }

      snaps.push({
        role: p.role,
        championName: p.championName,
        displayName: p.displayName,
        isAlly: true,
        x: px,
        y: py,
      });
    });

    const enemyNearCount = Math.min(
      (match.enemies || []).length,
      Math.max(1, beat.objective.enemyNearCount ?? 2)
    );
    (match.enemies || []).slice(0, enemyNearCount).forEach((e, idx) => {
      const angle = (idx / Math.max(1, enemyNearCount)) * Math.PI * 1.4 - 0.8;
      const radius = 1150 + (idx % 2) * 420;
      snaps.push({
        role: e.role,
        championName: e.championName,
        displayName: e.championName,
        isAlly: false,
        x: clampRift(beat.x + Math.cos(angle) * radius),
        y: clampRift(beat.y + Math.sin(angle) * radius),
      });
    });

    return snaps;
  }

  if (beat.kind === 'death' && beat.death) {
    const victim = beat.death;
    snaps.push({
      role: victim.victimRole,
      championName: victim.championName,
      displayName: victim.victimName,
      isAlly: true,
      x: victim.x,
      y: victim.y,
      currentGold: victim.unspentGoldAtDeath,
    });

    // Place remaining 4 allies so the full team picture is visible even without re-synced timeline frames
    let allyOffset = 0;
    match.players.forEach((p) => {
      if (p.role === victim.victimRole && p.championName === victim.championName) return;
      let px: number;
      let py: number;
      if (victim.isIsolated) {
        const base = DEFAULT_ROLE_COORDS[p.role];
        px = clampRift(base.x);
        py = clampRift(base.y);
      } else {
        const angle = (allyOffset / 4) * Math.PI * 2 + 0.9;
        const radius = allyOffset < 2 ? 1850 : 4800;
        px = clampRift(victim.x + Math.cos(angle) * radius);
        py = clampRift(victim.y + Math.sin(angle) * radius);
      }
      allyOffset += 1;
      snaps.push({
        role: p.role,
        championName: p.championName,
        displayName: p.displayName,
        isAlly: true,
        x: px,
        y: py,
      });
    });

    if (victim.killerChampion) {
      snaps.push({
        role: 'MID',
        championName: victim.killerChampion,
        displayName: victim.killerChampion,
        isAlly: false,
        x: clampRift(victim.x + 520),
        y: clampRift(victim.y + 380),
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
  const [subProgress, setSubProgress] = useState(0.5);
  const [microPlaying, setMicroPlaying] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [zoomMode, setZoomMode] = useState<'auto' | 'overview' | 'detail'>('auto');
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

  // Build up to 8 rich chronological beats with full situational telemetry + spotlight zoom detection
  const beats: RichStoryBeat[] = useMemo(() => {
    const raw: RichStoryBeat[] = [];
    const missedList = match.missedOpportunities || [];
    const throwMin = match.throwPoint?.minute ?? null;
    const goldTl = match.goldTimeline || [];

    const goldSwingAt = (minute: number) => {
      if (goldTl.length === 0) return 0;
      const atMin = (m: number) => {
        const found =
          goldTl.find((p) => p.minute === m) ||
          [...goldTl].reverse().find((p) => p.minute <= m) ||
          goldTl[0];
        return found?.teamGoldDiff ?? 0;
      };
      return atMin(minute) - atMin(Math.max(0, minute - 2));
    };

    const findNearMissed = (tsSec: number) =>
      missedList.find((m) => Math.abs(m.timestampSec - tsSec) <= 55) || null;

    (match.objectiveWindows || []).forEach((ow, idx) => {
      const coord = OBJECTIVE_COORDS[ow.objectiveType];
      const minute = Math.max(0, Math.round(ow.timestampSec / 60));
      const relatedMissed = findNearMissed(ow.timestampSec);
      const isNearThrowPoint = throwMin !== null && Math.abs(throwMin - minute) <= 1;
      const swing = Math.abs(goldSwingAt(minute));
      const isBaron = ow.objectiveType === 'BARON_NASHOR';
      const isHeavyFight =
        (ow.preKillsForUs ?? 0) +
          (ow.preKillsForEnemy ?? 0) +
          (ow.afterKillsForUs ?? 0) +
          (ow.afterKillsForEnemy ?? 0) >=
        2;
      const isSpotlight = Boolean(
        isBaron || isNearThrowPoint || relatedMissed || swing >= 1200 || isHeavyFight
      );
      const spotlightReason = isNearThrowPoint
        ? '흐름 반전 승부처'
        : isBaron
          ? '바론 핵심 교전'
          : relatedMissed
            ? '코칭 핵심 구간'
            : swing >= 1200
              ? '대규모 골드 스윙'
              : isHeavyFight
                ? '주요 한타 교전'
                : undefined;

      const hasRealSnaps = Boolean(ow.championSnapshots && ow.championSnapshots.length > 0);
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
        zoom: isSpotlight ? 2.55 : 1.65,
        isSpotlight,
        spotlightReason,
        hasEstimatedPositions: !hasRealSnaps,
        objective: ow,
        wardPins: ow.wardPins || [],
        championSnapshots: hasRealSnaps
          ? ow.championSnapshots!
          : buildFallbackSnapshots(match, {
              kind: 'objective',
              x: coord.x,
              y: coord.y,
              objective: ow,
            }),
        microEvents: ow.microEvents || [],
        highlightChampionName: null,
        relatedMissed,
        isNearThrowPoint,
      });
    });

    const keyDeaths = (match.deathEvents || [])
      .filter((d) => d.nearObjective || d.isIsolated)
      .slice(0, 6);

    keyDeaths.forEach((d) => {
      const tooClose = raw.some((b) => Math.abs(b.timestampSec - d.timestampSec) < 25);
      if (tooClose && raw.length >= 6) return;
      const minute = Math.max(0, Math.round(d.timestampSec / 60));
      const relatedMissed = findNearMissed(d.timestampSec);
      const isNearThrowPoint = throwMin !== null && Math.abs(throwMin - minute) <= 1;
      const isSpotlight = Boolean(
        d.nearObjective || isNearThrowPoint || (d.unspentGoldAtDeath || 0) >= 1200 || relatedMissed
      );
      const spotlightReason = d.nearObjective
        ? '오브젝트 직전 픽'
        : isNearThrowPoint
          ? '흐름 반전 데스'
          : (d.unspentGoldAtDeath || 0) >= 1200
            ? '미귀환 고립 손실'
            : relatedMissed
              ? '코칭 핵심 구간'
              : undefined;
      const hasRealSnaps = Boolean(d.championSnapshots && d.championSnapshots.length > 0);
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
        zoom: isSpotlight ? 2.65 : 1.75,
        isSpotlight,
        spotlightReason,
        hasEstimatedPositions: !hasRealSnaps,
        death: d,
        wardPins: d.wardPins || [],
        championSnapshots: hasRealSnaps
          ? d.championSnapshots!
          : buildFallbackSnapshots(match, { kind: 'death', x: d.x, y: d.y, death: d }),
        microEvents: d.microEvents || [],
        deathRecap: d.deathRecap,
        highlightChampionName: d.championName,
        relatedMissed,
        isNearThrowPoint,
      });
    });

    if (raw.length === 0 && (match.deathEvents || []).length > 0) {
      (match.deathEvents || []).slice(0, 5).forEach((d, idx) => {
        const minute = Math.max(0, Math.round(d.timestampSec / 60));
        const hasRealSnaps = Boolean(d.championSnapshots && d.championSnapshots.length > 0);
        const isSpotlight = idx === 0 || (d.unspentGoldAtDeath || 0) >= 1200;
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
          zoom: isSpotlight ? 2.5 : 1.65,
          isSpotlight,
          spotlightReason: isSpotlight ? '주요 교전 확대' : undefined,
          hasEstimatedPositions: !hasRealSnaps,
          death: d,
          wardPins: d.wardPins || [],
          championSnapshots: hasRealSnaps
            ? d.championSnapshots!
            : buildFallbackSnapshots(match, { kind: 'death', x: d.x, y: d.y, death: d }),
          microEvents: d.microEvents || [],
          deathRecap: d.deathRecap,
          highlightChampionName: d.championName,
          relatedMissed: findNearMissed(d.timestampSec),
          isNearThrowPoint: throwMin !== null && Math.abs(throwMin - minute) <= 1,
        });
      });
    }

    return raw.sort((a, b) => a.timestampSec - b.timestampSec).slice(0, 8);
  }, [match]);

  // Weighted scroll segments: Spotlight beats receive 1.7x scroll travel for smooth second-by-second scrubbing
  const beatScrollRanges = useMemo(() => {
    const weights = beats.map((b) => (b.isSpotlight ? 1.7 : 1.0));
    const totalWeight = Math.max(1, weights.reduce((s, w) => s + w, 0));
    let acc = 0;
    return weights.map((w) => {
      const start = acc / totalWeight;
      acc += w;
      const end = acc / totalWeight;
      return { start, end };
    });
  }, [beats]);

  // Reset on match switch
  useEffect(() => {
    setActiveIdx(0);
    setSubProgress(0.65);
    setPlaying(false);
    setZoomMode('auto');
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

  // Desktop section-level scroll pinning: scroll progress through outer track drives activeIdx + subProgress
  // Offset accounts for the sticky 4-tab bar above the pinned stage (lg:top-[74px])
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

  // Jump to beat (and sync desktop scroll track position so scrolling continues naturally)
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
      setZoomMode('auto');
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

  // Full 5-ally situational presence (near vs far) + nearby enemies for Right Panel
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
        }[],
        enemies: [] as { championName: string; label: string; isNear: boolean }[],
        nearAllyCount: 0,
      };
    }

    const allySnaps = activeBeat.championSnapshots.filter((s) => s.isAlly);
    const enemySnaps = activeBeat.championSnapshots.filter((s) => !s.isAlly);

    const allies = match.players.map((p) => {
      const snap = allySnaps.find(
        (s) => s.role === p.role || s.championName === p.championName
      );
      const distance = snap ? Math.round(Math.hypot(snap.x - activeBeat.x, snap.y - activeBeat.y)) : null;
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
      };
    });

    // Sort near allies first, then by closest distance
    allies.sort((a, b) => {
      if (a.isNear !== b.isNear) return a.isNear ? -1 : 1;
      return (a.distance ?? 99999) - (b.distance ?? 99999);
    });

    const enemies = enemySnaps
      .map((s) => ({
        championName: s.championName,
        label: s.displayName,
        dist: Math.hypot(s.x - activeBeat.x, s.y - activeBeat.y),
      }))
      .sort((a, b) => a.dist - b.dist)
      .filter((e, idx) => e.dist <= 5200 || idx < 2)
      .slice(0, 5)
      .map((e) => ({
        championName: e.championName,
        label: e.label,
        isNear: e.dist <= 4800,
      }));

    if (enemies.length === 0 && activeBeat.death?.killerChampion) {
      enemies.push({
        championName: activeBeat.death.killerChampion,
        label: `킬러 ${activeBeat.death.killerChampion}`,
        isNear: true,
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

  // Smooth ±30s micro-replay animation (60s window played over ~7.5s)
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

  // Stop ±30s replay when switching beat or match
  useEffect(() => {
    setMicroPlaying(false);
  }, [activeIdx, match.matchId]);

  // Exact ±30s micro-replay window around the focal moment (T-30s ~ T+30s)
  const microSpan = useMemo(() => {
    if (!activeBeat) return { startSec: 0, endSec: 0 };
    const startSec = Math.max(0, activeBeat.timestampSec - 30);
    const endSec = activeBeat.timestampSec + 30;
    return { startSec, endSec };
  }, [activeBeat]);

  const liveClockSec = useMemo(() => {
    if (!activeBeat) return 0;
    const span = Math.max(1, microSpan.endSec - microSpan.startSec);
    return Math.round(microSpan.startSec + subProgress * span);
  }, [activeBeat, microSpan, subProgress]);

  const relSec = activeBeat ? liveClockSec - activeBeat.timestampSec : 0;
  const microPhaseLabel =
    relSec < -10 ? '① 셋업 (-30~-10초)' : relSec <= 10 ? '② 교전 (-10~+10초)' : '③ 후속 (+10~+30초)';

  // Pre-fight Core Items & Average Level comparison (ally vs enemy)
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
    const allyWithItems = allySnaps
      .filter((s) => s.completedItemIds && s.completedItemIds.length > 0)
      .sort(
        (a, b) =>
          Math.hypot(a.x - activeBeat.x, a.y - activeBeat.y) -
          Math.hypot(b.x - activeBeat.x, b.y - activeBeat.y)
      )
      .slice(0, 3);
    const enemyWithItems = enemySnaps
      .filter((s) => s.completedItemIds && s.completedItemIds.length > 0)
      .sort(
        (a, b) =>
          Math.hypot(a.x - activeBeat.x, a.y - activeBeat.y) -
          Math.hypot(b.x - activeBeat.x, b.y - activeBeat.y)
      )
      .slice(0, 3);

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

  // AI Tactical Retro Verdict: clear, evidence-backed "what was regrettable / good" for immediate team retro
  const retroVerdict = useMemo(() => {
    if (!activeBeat) return null;
    const obj = activeBeat.objective;
    const dth = activeBeat.death;
    const farAllies = teamPresence.allies.filter((a) => !a.isNear);
    const farNames = farAllies
      .slice(0, 2)
      .map((a) => `${a.label}(${a.distance ? `${(a.distance / 1000).toFixed(1)}k` : '이탈'})`)
      .join(', ');

    if (obj) {
      const allyCnt = obj.allyNearCount ?? teamPresence.nearAllyCount;
      const enemyCnt = obj.enemyNearCount ?? teamPresence.enemies.length;
      const blindEntry =
        obj.setupPhase?.status === 'blind' ||
        (obj.allyWardsPlaced60s + obj.allyWardsCleared60s === 0 && obj.enemyWardsPlaced60s > 0);
      const unspentHolders = obj.playerDetails?.unspentGoldHolders || [];
      const hadPrePickLoss = (obj.preKillsForEnemy ?? 0) > (obj.preKillsForUs ?? 0);

      if (!obj.securedByUs) {
        if (hadPrePickLoss) {
          const preKillEv = activeBeat.microEvents.find(
            (e) => e.type === 'kill' && e.team === 'enemy' && e.timestampSec <= activeBeat.timestampSec
          );
          const regretTs = preKillEv?.timestampSec ?? Math.max(0, activeBeat.timestampSec - 18);
          return {
            tone: 'regret' as const,
            headline: '교전 직전 선픽 허용 → 수적 열세로 오브젝트 헌납',
            situationSummary: `${OBJ_LABELS[obj.objectiveType]} 직전 ${
              obj.preKillsForEnemy ?? 1
            }명이 먼저 잘리며 아군 ${allyCnt} vs 상대 ${enemyCnt} 구도가 열렸습니다.${
              farNames ? ` 당시 ${farNames}은(는) 거리가 멀어 합류가 불가능했습니다.` : ''
            }`,
            regretPoint: `오브젝트 ${Math.max(5, activeBeat.timestampSec - regretTs)}초 전 시야 체크·대치 과정에서 먼저 잘린 지점이 가장 아쉽습니다.`,
            regretTimestampSec: regretTs,
            nextTimeCall:
              activeBeat.relatedMissed?.recommendedVoiceCall ||
              '"오브젝트 30초 전 단독 얼굴 체크 금지, 서폿·정글 2인 동행 시야"',
          };
        }
        if (blindEntry) {
          const regretTs = Math.max(0, activeBeat.timestampSec - 22);
          return {
            tone: 'regret' as const,
            headline: '직전 30초 시야 공백 상태로 진입해 주도권 상실',
            situationSummary: `직전 시야가 아군 ${obj.allyWardsPlaced60s}설치·${obj.allyWardsCleared60s}제거 vs 상대 ${obj.enemyWardsPlaced60s}설치로 완전히 밀렸고, 상대 매복 각을 모른 채 진입했습니다.${
              unspentHolders.length > 0 ? ` (${unspentHolders[0]} 포함 미귀환)` : ''
            }`,
            regretPoint: 'T-22초 시점에 강가·입구 시야를 먼저 지우지 못한 채 몸으로 밀고 들어간 부분이 아쉽습니다.',
            regretTimestampSec: regretTs,
            nextTimeCall: '"오브젝트 40초 전 귀환 후 제어와드 2개 들고 먼저 강가 자리 잡기"',
          };
        }
        if (allyCnt < enemyCnt) {
          const regretTs = Math.max(0, activeBeat.timestampSec - 15);
          return {
            tone: 'regret' as const,
            headline: `합류 타이밍 불일치 (${allyCnt} vs ${enemyCnt}) 속 억지 대치`,
            situationSummary: `상대는 ${enemyCnt}명이 먼저 모인 반면 아군은 ${allyCnt}명만 합류했습니다.${
              farNames ? ` ${farNames}이(가) 사이드/원거리에 남아 화력이 분산됐습니다.` : ''
            }`,
            regretPoint: 'T-15초 시점에 인원 열세가 명확했는데 과감히 포기·반대편 교환으로 돌리지 못한 점이 아쉽습니다.',
            regretTimestampSec: regretTs,
            nextTimeCall: '"합류 1명 이상 늦으면 바로 포기 콜 → 반대편 포탑/정글 즉시 교환"',
          };
        }
        const regretTs = Math.max(0, activeBeat.timestampSec - 10);
        return {
          tone: 'regret' as const,
          headline:
            unspentHolders.length > 0
              ? '미귀환 골드 보유 상태로 정면 교전 패배'
              : '동수 교전이었으나 진입 각·포커싱에서 밀려 헌납',
          situationSummary: `아군 ${allyCnt} vs 상대 ${enemyCnt}로 인원은 맞췄으나${
            unspentHolders.length > 0
              ? ` ${unspentHolders.slice(0, 2).join(', ')} 상태로 아이템 화력이 부족했습니다.`
              : ` 2분 골드 변화 ${formatSigned(goldStats.swing)}G 손실로 이어졌습니다.`
          }`,
          regretPoint:
            unspentHolders.length > 0
              ? 'T-20초 전 귀환해 코어템을 뽑고 싸웠다면 충분히 뒤집을 수 있던 구도라 아쉽습니다.'
              : 'T-10초 진입 직전 포지션 정리와 선타깃 통일이 아쉬웠습니다.',
          regretTimestampSec: unspentHolders.length > 0 ? Math.max(0, activeBeat.timestampSec - 20) : regretTs,
          nextTimeCall:
            unspentHolders.length > 0
              ? '"1,100G 이상 보유 시 오브젝트 45초 전 강제 귀환 콜"'
              : '"진입 전 1순위 타깃 1명만 지정하고 동시에 포커싱"',
        };
      }

      // Secured by us -> Praise / Mixed retro point
      const overchased = obj.aftermathPhase?.rating === 'overchase_throw' || (obj.afterKillsForEnemy ?? 0) >= 2;
      if (overchased) {
        return {
          tone: 'mixed' as const,
          headline: '오브젝트는 확보했으나 직후 무리한 추격으로 손실',
          situationSummary: `${OBJ_LABELS[obj.objectiveType]} 확보까지 동선은 좋았지만, 확보 직후 킬 교환 ${
            obj.afterKillsForUs ?? 0
          }:${obj.afterKillsForEnemy ?? 0}로 이득을 일부 반납했습니다.`,
          regretPoint: 'T+8초 확보 직후 바로 빠지지 않고 추가 추격에 들어간 지점이 아쉽습니다.',
          regretTimestampSec: activeBeat.timestampSec + 8,
          nextTimeCall: '"오브젝트 먹자마자 즉시 전원 빠지기 → 정비 후 다음 턴"',
        };
      }
      return {
        tone: 'praise' as const,
        headline: '선시야 + 타이밍 합류로 이상적인 오브젝트 확보',
        situationSummary: `직전 시야(아군 ${obj.allyWardsPlaced60s}설치·${obj.allyWardsCleared60s}제거)와 ${allyCnt}인 합류가 깔끔하게 맞아떨어지며 ${OBJ_LABELS[obj.objectiveType]}을(를) 가져왔습니다.`,
        regretPoint: 'T-18초 셋업 동선이 매우 좋았습니다. 다음 판도 이 리듬을 기준점으로 삼으면 됩니다.',
        regretTimestampSec: Math.max(0, activeBeat.timestampSec - 18),
        nextTimeCall: '"방금처럼 30초 전 선시야 + 전원 합류 패턴 유지"',
      };
    }

    if (dth) {
      const highGold = (dth.unspentGoldAtDeath ?? 0) >= 1100;
      const regretTs = Math.max(0, activeBeat.timestampSec - 12);
      if (dth.nearObjective) {
        return {
          tone: 'regret' as const,
          headline: `오브젝트 직전 ${dth.victimName}(${dth.championName}) 선데스로 주도권 이탈`,
          situationSummary: `${dth.zoneLabel}에서 아군 합류(${teamPresence.nearAllyCount}/5)가 완성되기 전 ${
            dth.killerChampion ? `${dth.killerChampion}에게` : ''
          } 끊기며 다음 오브젝트 싸움이 불리해졌습니다.${
            highGold ? ` 특히 ${dth.unspentGoldAtDeath?.toLocaleString()}G를 쓰지 못한 채 사망했습니다.` : ''
          }`,
          regretPoint: `T-12초 시점에 아군(${farNames || '후속 인원'})과 거리 간격을 보지 않고 먼저 전진한 판단이 아쉽습니다.`,
          regretTimestampSec: regretTs,
          nextTimeCall: '"오브젝트 45초 전에는 절대 단독 전진 금지, 팀 합류선 뒤에서 대기"',
        };
      }
      return {
        tone: dth.deathQuality === 'value' ? ('praise' as const) : ('regret' as const),
        headline:
          dth.deathQuality === 'value'
            ? `${dth.victimName} 어그로 핑퐁으로 이득 교환`
            : highGold
              ? `${dth.victimName} ${dth.unspentGoldAtDeath?.toLocaleString()}G 미귀환 고립 데스`
              : `${dth.zoneLabel} 시야 없는 구간 고립 데스`,
        situationSummary: `${dth.victimName}(${dth.championName})이(가) ${dth.zoneLabel}에서 ${
          dth.tradeSummary || '고립 교전으로 사망했습니다.'
        }${farNames ? ` 당시 아군 ${farNames}은(는) 백업 거리가 닿지 않았습니다.` : ''}`,
        regretPoint:
          dth.deathQuality === 'value'
            ? '교환 자체는 이득이었습니다. 다만 다음엔 생존 탈출 각까지 챙기면 완벽합니다.'
            : highGold
              ? `T-15초 시점에 ${dth.unspentGoldAtDeath?.toLocaleString()}G로 바로 귀환하지 않고 한 웨이브 더 욕심낸 점이 아쉽습니다.`
              : 'T-12초 미니맵에서 상대 2명 이상이 사라진 타이밍에 라인을 멈추지 못한 점이 아쉽습니다.',
        regretTimestampSec: highGold ? Math.max(0, activeBeat.timestampSec - 15) : regretTs,
        nextTimeCall: highGold
          ? '"1,100G 이상 모이면 욕심내지 말고 즉시 귀환 콜"'
          : '"미니맵 상대 미아 2명 이상이면 사이드 즉시 정지 후 복귀"',
      };
    }

    return null;
  }, [activeBeat, teamPresence, goldStats]);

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
  const allyJoinCount = ow?.allyNearCount ?? 0;
  const enemyJoinCount = ow?.enemyNearCount ?? 0;
  const joinNumDiff = allyJoinCount - enemyJoinCount;
  const totalJoinCount = Math.max(1, allyJoinCount + enemyJoinCount);
  const allyJoinPct = Math.round((allyJoinCount / totalJoinCount) * 100);

  return (
    <div
      ref={trackRef}
      className="relative max-lg:!h-auto"
      style={{
        // Desktop scroll track height: pins the whole stage while scrolling through 1..N beats
        height: `${Math.max(240, beats.length * 44)}vh`,
      }}
    >
      {/* Full-Height 3-Column Pinned Stage (Large Unobstructed Square Map + Left/Right HUD Rails) */}
      <section className="lg:sticky lg:top-[74px] lg:h-[calc(100vh-90px)] lg:min-h-[600px] rounded-[24px] overflow-hidden border border-[#243B2D] bg-[#09120D] shadow-2xl relative flex flex-col">
        {/* TOP SLIM CONTROL BAR */}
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
                  {isSpotlightZoom ? formatClock(liveClockSec) : activeBeat.clock}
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

          {/* Right Playback & Zoom Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {!hasRealMapSnapshots && onMatchUpgraded && (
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#84CC16] hover:bg-[#A3E635] text-[#121A14] cursor-pointer transition-colors"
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
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  zoomMode === 'overview'
                    ? 'bg-white text-[#121A14]'
                    : 'text-[#D7E3D9] hover:text-white'
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                <span>1.0x 전체</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomMode((m) => (m === 'detail' ? 'auto' : 'detail'))}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  zoomMode === 'detail'
                    ? 'bg-[#84CC16] text-[#121A14]'
                    : 'text-[#D7E3D9] hover:text-white'
                }`}
              >
                <ZoomIn className="w-3 h-3" />
                <span>정밀 확대</span>
              </button>
            </div>
          </div>
        </header>

        {upgradeError && (
          <div className="shrink-0 mx-3.5 mt-2 px-3 py-1.5 rounded-xl bg-[#FFE4E6] text-[#BE123C] text-[11px] font-semibold border border-[#FECDD3]">
            {upgradeError}
          </div>
        )}

        {/* 3-COLUMN STAGE BODY: Left Telemetry Rail | Centered Compact Map | Right Briefing Rail */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_316px] xl:grid-cols-[256px_minmax(0,1fr)_336px] gap-3 p-3">
          {/* LEFT TELEMETRY RAIL (Map Layers + Vision/Status + Mini Gold Chart) */}
          <aside className="flex flex-col gap-2.5 lg:min-h-0 lg:overflow-y-auto pr-0.5">
            {/* Modal 1: Map Layers & Official Ward Legend */}
            <div className="rounded-2xl bg-white/95 border border-white/80 shadow-lg p-3 space-y-2">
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
                      className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        item.active
                          ? 'bg-[#132118] text-[#F7FAF7] border-[#2A4534] shadow-sm'
                          : 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC] hover:border-[#C8D0BF]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 truncate">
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

              {/* Compact Visual Legend with Official LoL Ward Icons */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#E1E5DC] text-[10px] text-[#5A665C]">
                <span className="inline-flex items-center gap-1">
                  <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/3340.png`}
                    alt="투명 와드"
                    className="w-3.5 h-3.5 rounded-full ring-1 ring-[#84CC16]"
                  />
                  투명와드
                </span>
                <span className="inline-flex items-center gap-1">
                  <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/2055.png`}
                    alt="제어 와드"
                    className="w-3.5 h-3.5 rounded-full ring-1 ring-[#F472B6]"
                  />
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

            {/* Modal 2: Pillar ② Numerical Advantage & Situational Gauge */}
            <div className="rounded-2xl bg-white/95 border border-white/80 shadow-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#121A14]">
                  {ow ? '② 오브젝트 합류 인원 우세' : '③ 리스크 · 사망 전황 스냅샷'}
                </span>
                {ow && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      joinNumDiff >= 0
                        ? 'bg-[#ECFCCB] text-[#3F6212]'
                        : 'bg-[#FFE4E6] text-[#BE123C]'
                    }`}
                  >
                    인원차 {joinNumDiff >= 0 ? `+${joinNumDiff}` : joinNumDiff}명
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
                  {/* Numerical Advantage Comparison Bar (Pillar ② Primary) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                      <span className="font-bold text-[#3F6212]">
                        아군 {allyJoinCount}명 합류
                      </span>
                      <span className="font-bold text-[#BE123C]">
                        상대 {enemyJoinCount}명 합류
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#FFE4E6] overflow-hidden flex">
                      <div
                        className="h-full bg-[#84CC16] transition-all duration-500"
                        style={{ width: `${Math.max(10, Math.min(90, allyJoinPct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Convergence & Kill Score */}
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">합류 판정</p>
                      <p
                        className={`font-mono text-[11px] font-extrabold tabular-nums ${
                          joinNumDiff >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                        }`}
                      >
                        {joinNumDiff > 0
                          ? `수적 우세 (+${joinNumDiff})`
                          : joinNumDiff === 0
                            ? '동수 구도 (0)'
                            : `수적 열세 (${joinNumDiff})`}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">직전 → 직후 킬</p>
                      <p className="font-mono text-[11px] font-extrabold text-[#121A14] tabular-nums">
                        {ow.preKillsForUs ?? 0}:{ow.preKillsForEnemy ?? 0} →{' '}
                        {ow.afterKillsForUs ?? 0}:{ow.afterKillsForEnemy ?? 0}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                death && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">데스 리스크 유형</p>
                      <p
                        className={`font-mono text-[11px] font-extrabold ${
                          death.nearObjective || death.isIsolated
                            ? 'text-[#BE123C]'
                            : 'text-[#121A14]'
                        }`}
                      >
                        {death.nearObjective
                          ? '오브젝트 직전'
                          : death.isIsolated
                            ? '단독 고립사'
                            : death.deathQuality === 'costly'
                              ? '손해 데스'
                              : '교전 교환'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-2 py-1.5">
                      <p className="text-[10px] text-[#5A665C]">주변 60초 와드</p>
                      <p className="font-mono text-[11px] font-extrabold text-[#121A14] tabular-nums">
                        {wardCount > 0 ? `${wardCount}개 감지` : '시야 없음'}
                      </p>
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Modal 3: Compact Team Gold Timeline Sparkline (Synced to Active Moment!) */}
            <div className="rounded-2xl bg-white/95 border border-white/80 shadow-lg p-3 space-y-1.5 mt-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#121A14]">
                  시간순 팀 골드 격차
                </span>
                <div className="flex items-center gap-1 font-mono text-[11px] tabular-nums">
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

              <div className="h-[112px] w-full">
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

          {/* CENTER PURE SQUARE MAP VIEWPORT (Fills maximum available square inside full-height stage) */}
          <div
            className="order-first lg:order-none flex items-center justify-center min-h-[340px] sm:min-h-[440px] aspect-square lg:aspect-auto lg:min-h-0 lg:min-w-0 lg:w-full lg:h-full"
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

          {/* RIGHT BRIEFING PANEL */}
          <aside className="rounded-2xl bg-white/95 border border-white/85 shadow-xl p-3.5 flex flex-col gap-2.5 lg:min-h-0 lg:overflow-hidden">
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

            {/* Full 5-Ally Presence Strip + Nearby Enemies */}
            {teamPresence.allies.length > 0 && (
              <div className="shrink-0 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-[#5A665C]">
                  <span>아군 전원 포지션 (합류 {teamPresence.nearAllyCount}/5)</span>
                  <span className="font-mono text-[#8A978C]">
                    근접 강조 · 원거리 흐림
                  </span>
                </div>
                <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-2.5 py-2 space-y-1.5">
                  <div className="grid grid-cols-5 gap-1">
                    {teamPresence.allies.map((a) => (
                      <div
                        key={`ally-all-${a.role}-${a.championName}`}
                        title={`${a.label} (${a.championName}) · ${
                          a.isNear ? '교전 반경 합류' : '원거리 위치'
                        }${a.distance !== null ? ` · 거리 ${(a.distance / 1000).toFixed(1)}k` : ''}`}
                        className={`flex flex-col items-center gap-0.5 transition-opacity ${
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
                              ? 'ring-2 ring-[#84CC16]'
                              : 'ring-1 ring-[#C8D0BF] grayscale-[40%]'
                          }
                        />
                        <span className="text-[9px] font-bold text-[#121A14] truncate max-w-[48px]">
                          {a.label}
                        </span>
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
                              : '원거리'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {teamPresence.enemies.length > 0 && (
                    <div className="flex items-center justify-between pt-1.5 border-t border-[#E1E5DC]">
                      <span className="font-mono text-[9px] font-bold text-[#BE123C]">
                        감지된 상대 ({teamPresence.enemies.length})
                      </span>
                      <div className="flex items-center -space-x-1">
                        {teamPresence.enemies.map((c, i) => (
                          <div key={`enemy-${c.championName}-${i}`} title={c.label}>
                            <ChampionAvatar
                              championName={c.championName}
                              ddragonVersion={ddragonVersion}
                              size="sm"
                              tone="enemy"
                              className="ring-1 ring-white !w-6 !h-6"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Horizontal 8-Moment Timeline Strip (with Spotlight Zoom indicator) */}
            <div className="shrink-0 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-[#5A665C]">
                <span>핵심 전환점 타임라인</span>
                <span className="font-mono">← / → 이동</span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 lg:grid-cols-4 gap-1">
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
                      title={b.isSpotlight ? `${b.title} (정밀 확대 순간)` : b.title}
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
                        {b.isSpotlight && (
                          <ZoomIn
                            className={`w-2.5 h-2.5 ${
                              isActive ? 'text-[#84CC16]' : 'text-[#4D7C0F]'
                            }`}
                          />
                        )}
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

            {/* Detailed Situational Feed Cards */}
            <div className="flex-1 lg:overflow-y-auto space-y-2 pr-0.5">
              {/* AI Tactical Retro Verdict Card (Immediate Team Retro) */}
              {retroVerdict && (
                <div
                  className={`rounded-xl border p-3 space-y-2 ${
                    retroVerdict.tone === 'regret'
                      ? 'bg-[#FFF1F2]/90 border-[#FECDD3]'
                      : retroVerdict.tone === 'mixed'
                        ? 'bg-[#FEFCE8]/90 border-[#FDE047]'
                        : 'bg-[#ECFCCB]/70 border-[#BEF264]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        retroVerdict.tone === 'regret'
                          ? 'bg-[#BE123C] text-white'
                          : retroVerdict.tone === 'mixed'
                            ? 'bg-[#A16207] text-white'
                            : 'bg-[#3F6212] text-white'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      {retroVerdict.tone === 'regret'
                        ? 'AI 회고 · 아쉬운 지점'
                        : retroVerdict.tone === 'mixed'
                          ? 'AI 회고 · 보완 포인트'
                          : 'AI 회고 · 잘한 전개'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomMode('detail');
                        setMicroPlaying(false);
                        const span = Math.max(1, microSpan.endSec - microSpan.startSec);
                        const p = Math.max(
                          0,
                          Math.min(1, (retroVerdict.regretTimestampSec - microSpan.startSec) / span)
                        );
                        setSubProgress(p);
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/90 hover:bg-white border border-black/10 text-[#121A14] cursor-pointer transition-colors tabular-nums"
                      title="해당 시점으로 ±30초 동선 바로 이동"
                    >
                      <ZoomIn className="w-2.5 h-2.5 text-[#4D7C0F]" />
                      <span>
                        {formatClock(retroVerdict.regretTimestampSec)} (
                        {retroVerdict.regretTimestampSec - activeBeat.timestampSec >= 0 ? '+' : ''}
                        {retroVerdict.regretTimestampSec - activeBeat.timestampSec}초) 보기
                      </span>
                    </button>
                  </div>

                  <p className="text-xs font-extrabold text-[#121A14] leading-snug">
                    {retroVerdict.headline}
                  </p>
                  <p className="text-[11px] text-[#374151] leading-relaxed">
                    {retroVerdict.situationSummary}
                  </p>
                  <div className="rounded-lg bg-white/85 border border-black/5 px-2.5 py-1.5 space-y-1">
                    <p className="text-[11px] font-bold text-[#121A14] leading-snug">
                      {retroVerdict.regretPoint}
                    </p>
                    <p className="text-[10px] font-semibold text-[#3F6212]">
                      다음 판 팀 콜: {retroVerdict.nextTimeCall}
                    </p>
                  </div>
                </div>
              )}

              {/* ±30s Precision Movement Replay Panel */}
              {isSpotlightZoom && (
                <div className="rounded-xl bg-[#ECFCCB]/50 border border-[#BEF264] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#3F6212]">
                        ±30초 정밀 동선
                      </span>
                      <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/90 border border-[#D9F99D] text-[#3F6212] truncate">
                        {microPhaseLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        if (!microPlaying && subProgress >= 0.98) setSubProgress(0);
                        setMicroPlaying((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] cursor-pointer shrink-0 transition-colors"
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

                  {/* Exact T-30s ~ T+30s Scrubber Bar (synced to scroll & playback) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[9px] font-mono text-[#4D7C0F] tabular-nums">
                      <span>-30초 ({formatClock(microSpan.startSec)})</span>
                      <span className="font-extrabold text-[#121A14]">
                        {formatClock(liveClockSec)} ({relSec >= 0 ? `+${relSec}` : relSec}초)
                      </span>
                      <span>+30초 ({formatClock(microSpan.endSec)})</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(subProgress * 100)}
                      onChange={(e) => {
                        setMicroPlaying(false);
                        setSubProgress(Number(e.target.value) / 100);
                      }}
                      aria-label="±30초 정밀 동선 시점 조절"
                      className="w-full h-1.5 accent-[#4D7C0F] cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums">
                    <div className="rounded-lg bg-white/85 border border-[#D9F99D] px-1.5 py-1">
                      <p className="text-[9px] text-[#5A665C]">2분 골드</p>
                      <p
                        className={`text-[11px] font-extrabold ${
                          goldStats.swing >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                        }`}
                      >
                        {formatSigned(goldStats.swing)}G
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/85 border border-[#D9F99D] px-1.5 py-1">
                      <p className="text-[9px] text-[#5A665C]">아군 와드</p>
                      <p className="text-[11px] font-extrabold text-[#121A14]">
                        투명{wardBreakdown.allyStealth}·제어{wardBreakdown.allyControl}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/85 border border-[#D9F99D] px-1.5 py-1">
                      <p className="text-[9px] text-[#5A665C]">상대/제거</p>
                      <p className="text-[11px] font-extrabold text-[#121A14]">
                        {wardBreakdown.enemyPlaced} / {wardBreakdown.cleared}
                      </p>
                    </div>
                  </div>

                  {/* Second-by-Second Micro-Event Feed (clickable to jump to that second) */}
                  {activeBeat.microEvents.length > 0 && (
                    <div className="rounded-lg bg-white/90 border border-[#D9F99D] p-2 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-bold text-[#3F6212]">
                        <span>초 단위 전개 로그 ({activeBeat.microEvents.length}건)</span>
                        <span className="font-mono text-[9px] text-[#5A665C]">클릭 시 시점 이동</span>
                      </div>
                      <div className="max-h-[108px] overflow-y-auto space-y-1 pr-0.5">
                        {activeBeat.microEvents.map((me, mIdx) => {
                          const reached = me.timestampSec <= liveClockSec;
                          const isCurrent =
                            reached &&
                            (mIdx === activeBeat.microEvents.length - 1 ||
                              activeBeat.microEvents[mIdx + 1].timestampSec > liveClockSec);
                          const span = Math.max(1, microSpan.endSec - microSpan.startSec);
                          const targetP = Math.max(
                            0,
                            Math.min(1, (me.timestampSec - microSpan.startSec) / span)
                          );
                          return (
                            <button
                              key={`${me.type}-${me.timestampSec}-${mIdx}`}
                              type="button"
                              onClick={() => setSubProgress(targetP)}
                              className={`w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded text-left text-[10px] transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#132118] text-[#F7FAF7] font-bold'
                                  : reached
                                    ? 'bg-[#F7F8F5] text-[#121A14]'
                                    : 'text-[#8A978C] opacity-65 hover:opacity-100'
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
                                className={`font-mono text-[9px] tabular-nums shrink-0 ${
                                  isCurrent ? 'text-[#84CC16]' : 'text-[#5A665C]'
                                }`}
                              >
                                {formatClock(me.timestampSec)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Pre-Fight Core Items & Level Comparison */}
                  {coreItemComparison && (
                    <div className="rounded-lg bg-white/90 border border-[#D9F99D] p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-bold text-[#121A14]">
                        <span>교전 직전 레벨 · 코어템</span>
                        {coreItemComparison.allyAvgLvl !== null &&
                          coreItemComparison.enemyAvgLvl !== null && (
                            <span className="font-mono text-[10px] tabular-nums">
                              <strong className="text-[#3F6212]">
                                Lv.{coreItemComparison.allyAvgLvl}
                              </strong>{' '}
                              vs{' '}
                              <strong className="text-[#BE123C]">
                                Lv.{coreItemComparison.enemyAvgLvl}
                              </strong>
                            </span>
                          )}
                      </div>
                      {(coreItemComparison.allyWithItems.length > 0 ||
                        coreItemComparison.enemyWithItems.length > 0) && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="space-y-1">
                            {coreItemComparison.allyWithItems.map((s) => (
                              <div
                                key={`ci-a-${s.role}`}
                                className="flex items-center gap-1 bg-[#F7F8F5] rounded px-1 py-0.5"
                              >
                                <ChampionAvatar
                                  championName={s.championName}
                                  ddragonVersion={ddragonVersion}
                                  size="sm"
                                  tone="ally"
                                  className="!w-4 !h-4 shrink-0"
                                />
                                <div className="flex items-center gap-0.5 overflow-hidden">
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
                            ))}
                          </div>
                          <div className="space-y-1">
                            {coreItemComparison.enemyWithItems.map((s) => (
                              <div
                                key={`ci-e-${s.role}`}
                                className="flex items-center gap-1 bg-[#FFF1F2]/60 rounded px-1 py-0.5"
                              >
                                <ChampionAvatar
                                  championName={s.championName}
                                  ddragonVersion={ddragonVersion}
                                  size="sm"
                                  tone="enemy"
                                  className="!w-4 !h-4 shrink-0"
                                />
                                <div className="flex items-center gap-0.5 overflow-hidden">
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
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Death / Kill Recap Breakdown (victimDamageReceived) */}
              {activeBeat.deathRecap && activeBeat.deathRecap.length > 0 && (() => {
                const totalDmg = Math.max(
                  1,
                  activeBeat.deathRecap.reduce((s, d) => s + d.totalDamage, 0)
                );
                return (
                  <div className="rounded-xl bg-[#132118] border border-[#2A4534] p-2.5 space-y-1.5 text-[#F7FAF7]">
                    <div className="flex items-center justify-between text-[11px] font-extrabold">
                      <span className="inline-flex items-center gap-1 text-[#FDA4AF]">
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
                                  <span className="text-[9px] text-[#A3B8A9] truncate max-w-[90px]">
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
                    <div className="flex items-center gap-2.5 pt-0.5 text-[9px] text-[#A3B8A9]">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FB7185]" />물리
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />마법
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F8FAFC]" />고정
                      </span>
                    </div>
                  </div>
                );
              })()}

              {ow ? (
                <>
                  {/* Card 1: Convergence & Wave Priority (Pillar ② Primary) */}
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#121A14]">
                        <Users className="w-3.5 h-3.5 text-[#4D7C0F]" />
                        합류 인원 · 웨이브 주도권
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                          joinNumDiff >= 0
                            ? 'bg-[#ECFCCB] text-[#3F6212]'
                            : 'bg-[#FFE4E6] text-[#BE123C]'
                        }`}
                      >
                        {allyJoinCount}v{enemyJoinCount} ({joinNumDiff >= 0 ? `+${joinNumDiff}` : joinNumDiff})
                      </span>
                    </div>
                    <p className="text-[11px] text-[#374151] leading-relaxed">
                      {ow.convergencePhase?.summary ||
                        `아군 ${allyJoinCount}명 vs 상대 ${enemyJoinCount}명 합류`}
                    </p>
                    {ow.playerDetails?.wavePushSummary && (
                      <p className="text-[10px] font-medium text-[#4D7C0F] bg-[#ECFCCB]/60 rounded-lg px-2 py-1">
                        웨이브: {ow.playerDetails.wavePushSummary}
                      </p>
                    )}
                    {ow.playerDetails?.allyFarNotes &&
                      ow.playerDetails.allyFarNotes.length > 0 && (
                        <p className="text-[10px] text-[#B45309] bg-[#FEF9C3]/70 rounded-lg px-2 py-1">
                          이탈/원거리: {ow.playerDetails.allyFarNotes.join(', ')}
                        </p>
                      )}
                  </div>

                  {/* Card 2: Map Vision Reference (Spatial Ward Pins — non-penalty) */}
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#121A14]">
                        <Eye className="w-3.5 h-3.5 text-[#4D7C0F]" />
                        시야 위치 참고 (맵 핀 연동)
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
                        `맵 와드 핀 ${wardCount}개 표시 중 (단순 개수보다 합류 인원 우세와 동선을 우선 확인하세요)`}
                    </p>
                    {ow.playerDetails && ow.playerDetails.wardContributors.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {ow.playerDetails.wardContributors.slice(0, 4).map((w) => (
                          <span
                            key={w}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#E1E5DC] text-[#3F6212]"
                          >
                            시야: {w}
                          </span>
                        ))}
                      </div>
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
                    </div>

                    {/* Vision & Coaching Advice Card for Death */}
                    <div className="rounded-xl bg-[#132118] border border-[#2A4534] p-3 space-y-1.5 text-[#F7FAF7]">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D9F99D]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#84CC16]" />
                        재발 방지 포인트
                      </span>
                      <p className="text-[11px] text-[#D7E3D9] leading-relaxed">
                        {death.nearObjective
                          ? '오브젝트 45초 전에는 단독 시야 체크를 피하고 서폿·정글이 함께 2인 이상으로 진입해 선합류 인원 우세를 확보하세요.'
                          : death.isIsolated
                            ? '아군과 거리가 벌어진 상태에서 사이드/정글 깊숙이 진입했습니다. 미니맵에서 상대 2명 이상 안 보이면 라인 정지 후 복귀하세요.'
                            : '교전 직전 합류 각도와 아군 포지션 체크를 미리 콜하면 손실 데스를 크게 줄일 수 있습니다.'}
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
