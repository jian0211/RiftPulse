import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Map as MapIcon,
  Pause,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Swords,
  Users,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DeathHeatmap } from './DeathHeatmap';
import {
  OBJECTIVE_COORDS,
  RiftCameraMap,
  RiftFocusTarget,
  RiftRoutePoint,
} from './RiftCameraMap';
import { RoleScorecardTable } from './RoleScorecardTable';
import {
  computeLatestMatchReport,
  formatSigned,
} from '../lib/analyticsEngine';
import {
  analyzeTeamCompIdentity,
  resolveChampionArchetype,
} from '../lib/championArchetypes';
import { formatKstDateTime } from '../lib/dateFormat';
import { evaluatePlayerRoleScorecard } from '../lib/roleBenchmarks';
import { evaluateMatchFourPillars, PillarStatus } from '../lib/winPillars';
import {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  ROLE_LABELS,
  ROLES,
  RosterMember,
} from '../types/analytics';

interface LatestMatchViewProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  ddragonVersion?: string;
  selectedMatchId: string | null;
  initialTab?: MatchTab;
  onSelectMatch: (matchId: string) => void;
  onSelectMember: (memberKey: string) => void;
  onAddTeamPromise: (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
  onSaveNote?: (matchId: string, note: string) => Promise<void>;
  onMatchUpgraded?: (match: AnalyzedMatch) => void;
  onGoToSync: () => void;
}

export type MatchTab = 'draft' | 'flow' | 'roles' | 'stats';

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

function pillarStatusStyle(status: PillarStatus): {
  badge: string;
  border: string;
  value: string;
} {
  if (status === 'pass') {
    return {
      badge: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
      border: 'border-[#D9F99D]',
      value: 'text-[#3F6212]',
    };
  }
  if (status === 'warn') {
    return {
      badge: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
      border: 'border-[#FDE68A]',
      value: 'text-[#B45309]',
    };
  }
  return {
    badge: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    border: 'border-[#FECDD3]',
    value: 'text-[#BE123C]',
  };
}

interface StoryBeat {
  id: string;
  timestampSec: number;
  clock: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: 'lime' | 'warn' | 'danger';
  x: number;
  y: number;
  zoom: number;
  detailLine: string;
}

export const LatestMatchView: React.FC<LatestMatchViewProps> = ({
  matches,
  roster,
  actions,
  ddragonVersion = '16.2.1',
  selectedMatchId,
  initialTab = 'flow',
  onSelectMatch,
  onSelectMember,
  onAddTeamPromise,
  onSaveNote,
  onGoToSync,
}) => {
  const [activeTab, setActiveTab] = useState<MatchTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [objFilter, setObjFilter] = useState<'all' | 'success' | 'fail'>('all');
  const [pinning, setPinning] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Scrollytelling map replay state
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(0);
  const [overviewZoom, setOverviewZoom] = useState<boolean>(false);
  const [playingStory, setPlayingStory] = useState<boolean>(false);
  const beatRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );

  const selectedIndex = useMemo(() => {
    if (!selectedMatchId) return 0;
    const idx = sortedMatches.findIndex((m) => m.matchId === selectedMatchId);
    return idx >= 0 ? idx : 0;
  }, [sortedMatches, selectedMatchId]);

  const match = sortedMatches[selectedIndex] || null;

  useEffect(() => {
    setNoteDraft(match?.note || '');
    setActiveBeatIdx(0);
    setOverviewZoom(false);
    setPlayingStory(false);
  }, [match?.matchId, match?.note]);

  const fourPillars = useMemo(
    () => (match ? evaluateMatchFourPillars(match) : null),
    [match]
  );

  const legacyReport = useMemo(
    () => (match ? computeLatestMatchReport(match, roster) : null),
    [match, roster]
  );

  const roleScorecards = useMemo(() => {
    if (!match) return [];
    const enemyByRole = new Map((match.enemies || []).map((e) => [e.role, e]));
    return ROLES.map((role) => {
      const player = match.players.find((p) => p.role === role);
      if (!player) return null;
      return {
        player,
        enemy: enemyByRole.get(role) || null,
        scorecard: evaluatePlayerRoleScorecard(
          player,
          enemyByRole.get(role),
          match.gameDurationSec
        ),
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);
  }, [match]);

  const compIdentity = useMemo(() => {
    if (!match) return null;
    const ourComp = analyzeTeamCompIdentity(
      match.players.map((p) => ({ championName: p.championName, role: p.role }))
    );
    const enemyComp =
      match.enemies && match.enemies.length > 0
        ? analyzeTeamCompIdentity(
            match.enemies.map((e) => ({ championName: e.championName, role: e.role }))
          )
        : null;
    return { ourComp, enemyComp };
  }, [match]);

  const phaseBreakdown = useMemo(() => {
    if (!match) return [];
    const gt = match.goldTimeline || [];
    const goldAt = (min: number) => {
      const exact = gt.find((pt) => pt.minute === min);
      if (exact) return exact.teamGoldDiff;
      const before = [...gt].reverse().find((pt) => pt.minute <= min);
      return before ? before.teamGoldDiff : 0;
    };
    const finalGold = gt.length > 0 ? gt[gt.length - 1].teamGoldDiff : match.goldDiff15 || 0;
    const deaths = match.deathEvents || [];
    const objs = match.objectiveWindows || [];

    const earlyDeaths = deaths.filter((d) => d.timestampSec <= 840);
    const midDeaths = deaths.filter((d) => d.timestampSec > 840 && d.timestampSec <= 1500);
    const lateDeaths = deaths.filter((d) => d.timestampSec > 1500);

    const earlyObjs = objs.filter((o) => o.timestampSec <= 840);
    const midObjs = objs.filter((o) => o.timestampSec > 840 && o.timestampSec <= 1500);
    const lateObjs = objs.filter((o) => o.timestampSec > 1500);

    const gd14 = goldAt(14);
    const gd25 = goldAt(25);

    return [
      {
        phase: '초반 · 라인전',
        window: '0 ~ 14분',
        goldDelta: gd14,
        deaths: earlyDeaths.length,
        isolated: earlyDeaths.filter((d) => d.isIsolated).length,
        objsTotal: earlyObjs.length,
        objsSecured: earlyObjs.filter((o) => o.securedByUs).length,
        summary:
          gd14 >= 1000
            ? '초반 라인전과 소규모 교전에서 확실한 주도권을 잡았습니다.'
            : gd14 >= -500
              ? '초반을 큰 손실 없이 비등하게 넘겼습니다.'
              : '초반 데스 누적으로 14분 시점 골드 열세를 안고 중반에 진입했습니다.',
      },
      {
        phase: '중반 · 오브젝트 교전',
        window: '14 ~ 25분',
        goldDelta: gd25 - gd14,
        deaths: midDeaths.length,
        isolated: midDeaths.filter((d) => d.isIsolated).length,
        objsTotal: midObjs.length,
        objsSecured: midObjs.filter((o) => o.securedByUs).length,
        summary:
          gd25 - gd14 >= 1500
            ? '중반 오브젝트 싸움에서 격차를 크게 벌리며 주도권을 굳혔습니다.'
            : gd25 - gd14 <= -1500
              ? '중반 구간에서 급격히 골드가 뒤집혔습니다. 오브젝트 직전 데스와 합류 순서를 점검하세요.'
              : '중반 교전이 팽팽하게 전개되었습니다.',
      },
      {
        phase: '후반 · 바론 & 마무리',
        window: '25분 ~ 종료',
        goldDelta: finalGold - gd25,
        deaths: lateDeaths.length,
        isolated: lateDeaths.filter((d) => d.isIsolated).length,
        objsTotal: lateObjs.length,
        objsSecured: lateObjs.filter((o) => o.securedByUs).length,
        summary:
          match.gameDurationSec <= 1500
            ? '25분 이전에 경기가 종료되었습니다.'
            : finalGold - gd25 >= 1500
              ? '후반 한타와 바론·포탑 마무리로 승부를 결정지었습니다.'
              : finalGold - gd25 <= -1500
                ? '후반 결정적 한타·고립 데스로 흐름을 내주었습니다.'
                : '막판까지 치열한 공방 끝에 승부가 갈렸습니다.',
      },
    ];
  }, [match]);

  // Build chronological scrollytelling beats combining real objective windows & key death events
  const storyBeats: StoryBeat[] = useMemo(() => {
    if (!match) return [];
    const beats: StoryBeat[] = [];

    (match.objectiveWindows || []).forEach((ow, idx) => {
      const coord = OBJECTIVE_COORDS[ow.objectiveType];
      const numDiff = (ow.allyNearCount || 0) - (ow.enemyNearCount || 0);
      beats.push({
        id: `obj-${ow.objectiveType}-${ow.timestampSec}-${idx}`,
        timestampSec: ow.timestampSec,
        clock: formatClock(ow.timestampSec),
        title: `${OBJ_LABELS[ow.objectiveType]} ${ow.securedByUs ? '확보' : '헌납'}`,
        subtitle:
          ow.outcomeLabel ||
          `아군 ${ow.allyNearCount ?? 0}명 vs 상대 ${ow.enemyNearCount ?? 0}명 합류`,
        badge: ow.securedByUs ? '오브젝트 확보' : '오브젝트 헌납',
        tone: ow.securedByUs ? 'lime' : 'danger',
        x: coord.x,
        y: coord.y,
        zoom: 2.25,
        detailLine: `합류차 ${numDiff >= 0 ? '+' : ''}${numDiff}명 · 직전 킬 ${ow.preKillsForUs ?? 0}:${ow.preKillsForEnemy ?? 0} · 직후 킬 ${ow.afterKillsForUs ?? 0}:${ow.afterKillsForEnemy ?? 0}`,
      });
    });

    const keyDeaths = (match.deathEvents || [])
      .filter((d) => d.nearObjective || d.isIsolated)
      .slice(0, 6);

    keyDeaths.forEach((d) => {
      const tooCloseToExisting = beats.some(
        (b) => Math.abs(b.timestampSec - d.timestampSec) < 25
      );
      if (tooCloseToExisting && beats.length >= 6) return;
      beats.push({
        id: `death-${d.id}`,
        timestampSec: d.timestampSec,
        clock: formatClock(d.timestampSec),
        title: `${d.victimName}(${d.championName}) ${d.nearObjective ? '오브젝트 직전 데스' : '고립 데스'}`,
        subtitle: `${d.zoneLabel} · ${d.tradeSummary || (d.isIsolated ? '아군 이탈 고립 상황' : '주요 교전 이탈')}`,
        badge: d.nearObjective ? '직전 데스' : '고립 주의',
        tone: d.nearObjective ? 'danger' : 'warn',
        x: d.x,
        y: d.y,
        zoom: 2.4,
        detailLine: `${ROLE_LABELS[d.victimRole]} · ${d.zoneLabel}${d.unspentGoldAtDeath ? ` · 미사용 골드 ${d.unspentGoldAtDeath.toLocaleString()}G` : ''}`,
      });
    });

    if (beats.length === 0 && (match.deathEvents || []).length > 0) {
      (match.deathEvents || []).slice(0, 5).forEach((d) => {
        beats.push({
          id: `death-${d.id}`,
          timestampSec: d.timestampSec,
          clock: formatClock(d.timestampSec),
          title: `${d.victimName}(${d.championName}) 교전 데스`,
          subtitle: `${d.zoneLabel} · ${d.tradeSummary || '교전 발생'}`,
          badge: d.deathQuality === 'value' ? '가치 데스' : '교전',
          tone: d.deathQuality === 'value' ? 'lime' : 'warn',
          x: d.x,
          y: d.y,
          zoom: 2.2,
          detailLine: `${ROLE_LABELS[d.victimRole]} · ${d.zoneLabel}`,
        });
      });
    }

    return beats.sort((a, b) => a.timestampSec - b.timestampSec).slice(0, 8);
  }, [match]);

  // Scrollytelling IntersectionObserver: smoothly pans & zooms camera as user scrolls through story beats
  useEffect(() => {
    if (activeTab !== 'flow' || storyBeats.length === 0 || playingStory) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          const idxAttr = visible[0].target.getAttribute('data-beat-idx');
          if (idxAttr !== null) {
            const parsed = Number(idxAttr);
            if (!Number.isNaN(parsed)) {
              setActiveBeatIdx(parsed);
            }
          }
        }
      },
      {
        rootMargin: '-32% 0px -45% 0px',
        threshold: [0.25, 0.6],
      }
    );

    beatRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [activeTab, storyBeats, playingStory]);

  // Auto-play timer for Control Tower walkthrough
  useEffect(() => {
    if (!playingStory || storyBeats.length <= 1) return;
    const timer = window.setInterval(() => {
      setOverviewZoom(false);
      setActiveBeatIdx((prev) => {
        const next = prev + 1;
        if (next >= storyBeats.length) {
          setPlayingStory(false);
          return prev;
        }
        return next;
      });
    }, 2200);
    return () => window.clearInterval(timer);
  }, [playingStory, storyBeats.length]);

  const routePoints: RiftRoutePoint[] = useMemo(
    () =>
      storyBeats.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        clock: b.clock,
        label: b.title,
        tone: b.tone,
      })),
    [storyBeats]
  );

  const activeBeat = storyBeats[activeBeatIdx] || null;
  const storyFocusTarget: RiftFocusTarget | null = useMemo(() => {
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

  if (!match || !fourPillars) {
    return (
      <div className="rp-card p-10 text-center space-y-4">
        <p className="text-sm font-bold text-[#121A14]">
          아직 분석할 자유랭크 경기가 없습니다.
        </p>
        <p className="text-xs text-[#5A665C]">
          Riot 동기화를 진행하면 최근 경기부터 4대 기둥 + 2계층 역할 분석이 자동으로 표시됩니다.
        </p>
        <button
          type="button"
          onClick={onGoToSync}
          className="px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] text-[#F7FAF7] cursor-pointer"
        >
          동기화 화면으로 이동
        </button>
      </div>
    );
  }

  const totalKills = match.players.reduce((s, p) => s + p.kills, 0);
  const totalDeaths = match.players.reduce((s, p) => s + p.deaths, 0);
  const totalAssists = match.players.reduce((s, p) => s + p.assists, 0);
  const durationMin = Math.floor(match.gameDurationSec / 60);
  const durationSec = match.gameDurationSec % 60;

  const filteredObjectives = (match.objectiveWindows || []).filter((o) => {
    if (objFilter === 'success') return o.securedByUs;
    if (objFilter === 'fail') return !o.securedByUs;
    return true;
  });

  const promisePinned = legacyReport
    ? actions.some(
        (a) => a.status === 'open' && a.title === legacyReport.nextGamePromise.title
      )
    : false;

  const TABS: Array<{
    id: MatchTab;
    step: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'draft', step: '01', label: '밴픽 · 조합', icon: Swords },
    { id: 'flow', step: '02', label: '시간순 맵 스토리텔링', icon: Clock },
    { id: 'roles', step: '03', label: '포지션 성적표', icon: ShieldCheck },
    { id: 'stats', step: '04', label: '히트맵 · 통계', icon: MapIcon },
  ];

  return (
    <div className="space-y-5">
      {/* Match Selector Bar */}
      <div className="rp-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={selectedIndex >= sortedMatches.length - 1}
            onClick={() =>
              sortedMatches[selectedIndex + 1] &&
              onSelectMatch(sortedMatches[selectedIndex + 1].matchId)
            }
            className="p-2 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C] hover:text-[#121A14] hover:border-[#C8D0BF] disabled:opacity-40 cursor-pointer"
            aria-label="이전 경기"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <select
            value={match.matchId}
            onChange={(e) => onSelectMatch(e.target.value)}
            className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-full px-4 py-1.5 text-xs text-[#121A14] font-mono font-semibold focus:outline-none focus:border-[#4D7C0F]"
          >
            {sortedMatches.map((m, i) => (
              <option key={m.matchId} value={m.matchId}>
                #{i + 1} · {m.win ? '승리' : '패배'} · {formatKstDateTime(m.gameCreation)} (
                {Math.floor(m.gameDurationSec / 60)}분)
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={selectedIndex <= 0}
            onClick={() =>
              sortedMatches[selectedIndex - 1] &&
              onSelectMatch(sortedMatches[selectedIndex - 1].matchId)
            }
            className="p-2 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C] hover:text-[#121A14] hover:border-[#C8D0BF] disabled:opacity-40 cursor-pointer"
            aria-label="다음 경기"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-[#5A665C] font-mono tabular-nums">
          {formatKstDateTime(match.gameCreation)} · {durationMin}분 {durationSec}초 · 팀 KDA{' '}
          <strong className="text-[#121A14]">
            {totalKills}/{totalDeaths}/{totalAssists}
          </strong>
        </div>
      </div>

      {/* HERO SUMMARY (5-Second Briefing) */}
      <section className="rp-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-0.5 text-xs font-extrabold rounded-full border ${
                  match.win
                    ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                    : 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]'
                }`}
              >
                {match.win ? 'VICTORY · 승리' : 'DEFEAT · 패배'}
              </span>
              <span className="px-3 py-0.5 text-xs font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                4대 기둥 {fourPillars.passCount}/4 충족
              </span>
              {compIdentity && (
                <span className="px-3 py-0.5 text-xs font-semibold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                  {compIdentity.ourComp.primaryStyle}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#121A14] leading-snug tracking-tight">
              {fourPillars.verdict}
            </h2>
            <p className="text-xs text-[#5A665C]">{fourPillars.subVerdict}</p>
          </div>

          {/* 5v5 Compact Champion Strip */}
          <div className="flex items-center gap-2 bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3.5 py-2.5 shrink-0">
            <div className="flex items-center gap-1">
              {ROLES.map((r) => {
                const p = match.players.find((pl) => pl.role === r);
                return p ? (
                  <ChampionAvatar
                    key={`ally-${r}`}
                    championName={p.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone="ally"
                  />
                ) : null;
              })}
            </div>
            <span className="text-[11px] font-mono font-bold text-[#8A978C] px-1">VS</span>
            <div className="flex items-center gap-1">
              {ROLES.map((r) => {
                const e = (match.enemies || []).find((en) => en.role === r);
                return e ? (
                  <ChampionAvatar
                    key={`enemy-${r}`}
                    championName={e.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone="enemy"
                  />
                ) : null;
              })}
            </div>
          </div>
        </div>

        {/* 4-Pillar Status Bento Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {fourPillars.pillars.map((p) => {
            const st = pillarStatusStyle(p.status);
            return (
              <div
                key={p.id}
                className={`bg-[#F7F8F5] border ${st.border} rounded-2xl p-4 space-y-2.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#121A14]">
                    <span className="font-mono text-[#4D7C0F] mr-1">0{p.order}</span>
                    {p.title}{' '}
                    <span className="text-[11px] font-normal text-[#5A665C]">
                      ({p.phaseLabel})
                    </span>
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${st.badge}`}
                  >
                    {p.statusLabel}
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-[#5A665C]">{p.primaryMetricLabel}</p>
                  <p className={`text-xl font-mono font-extrabold tabular-nums mt-0.5 ${st.value}`}>
                    {p.primaryValueDisplay}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#E1E5DC] space-y-0.5 text-[11px]">
                  <p className="text-[#121A14] font-mono font-medium tabular-nums">
                    {p.secondaryDetail}
                  </p>
                  <p className="text-[#5A665C] font-mono">목표 {p.targetDisplay}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4-STEP ANALYSIS TAB NAVIGATION */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white border border-[#E1E5DC] rounded-full p-1.5 shadow-xs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
                active
                  ? 'bg-[#132118] text-[#F7FAF7] shadow-sm'
                  : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#84CC16]' : ''}`} />
              <span>
                <span className={`font-mono mr-1 ${active ? 'text-[#84CC16]' : 'text-[#8A978C]'}`}>
                  {tab.step}
                </span>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DRAFT & COMP */}
      {activeTab === 'draft' && compIdentity && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rp-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#3F6212]">우리 팀 조합 성향</span>
                <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#ECFCCB] text-[#3F6212]">
                  {compIdentity.ourComp.primaryStyle}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {compIdentity.ourComp.tags.map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <p className="text-xs text-[#2B372E] leading-relaxed bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5">
                <strong className="text-[#3F6212]">승리 플랜: </strong>
                {compIdentity.ourComp.winPlanHint}
              </p>
            </section>

            <section className="rp-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#BE123C]">상대 팀 조합 성향</span>
                <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#FFE4E6] text-[#BE123C]">
                  {compIdentity.enemyComp?.primaryStyle || '상대 정보 없음'}
                </span>
              </div>
              {compIdentity.enemyComp ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {compIdentity.enemyComp.tags.map((t) => (
                      <span
                        key={t}
                        className="px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-[#2B372E] leading-relaxed bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5">
                    <strong className="text-[#BE123C]">상대 핵심 경계: </strong>
                    {compIdentity.enemyComp.winPlanHint}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#5A665C]">상대 챔피언 상세 데이터가 없습니다.</p>
              )}
            </section>
          </div>

          {/* 5v5 Lane Matchup & Archetype Table */}
          <section className="rp-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#121A14]">
                포지션별 5:5 매치업 &amp; 세부 아키타입
              </h3>
              <span className="text-xs font-mono text-[#5A665C]">
                15분 골드차(GD@15) · CS차(CSD@15) 기준
              </span>
            </div>
            <div className="divide-y divide-[#E1E5DC]">
              {roleScorecards.map(({ player, enemy, scorecard }) => {
                const enemyArch = enemy
                  ? resolveChampionArchetype(enemy.championName, enemy.role)
                  : null;
                return (
                  <div
                    key={player.role}
                    className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 items-center gap-3 hover:bg-[#F7F8F5] transition-colors"
                  >
                    <div className="md:col-span-4 flex items-center gap-3">
                      <span className="w-10 text-xs font-mono font-bold text-[#4D7C0F]">
                        {ROLE_LABELS[player.role]}
                      </span>
                      <ChampionAvatar
                        championName={player.championName}
                        ddragonVersion={ddragonVersion}
                        size="md"
                        tone="ally"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#121A14] truncate">
                          {player.displayName}{' '}
                          <span className="text-[#5A665C] font-normal">
                            ({player.championName})
                          </span>
                        </p>
                        {scorecard.archetype && (
                          <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#ECFCCB] text-[#3F6212]">
                            {scorecard.archetype.shortTag}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-4 flex items-center justify-center gap-4 text-xs font-mono tabular-nums">
                      <span
                        className={
                          player.goldDiff15 >= 0
                            ? 'text-[#3F6212] font-bold'
                            : 'text-[#BE123C] font-bold'
                        }
                      >
                        GD@15 {formatSigned(player.goldDiff15)}G
                      </span>
                      <span className="text-[#C8D0BF]">|</span>
                      <span
                        className={
                          player.csDiff15 >= 0 ? 'text-[#3F6212] font-semibold' : 'text-[#BE123C] font-semibold'
                        }
                      >
                        CS@15 {formatSigned(player.csDiff15)}
                      </span>
                    </div>

                    <div className="md:col-span-4 flex items-center md:justify-end gap-3">
                      {enemy ? (
                        <>
                          <div className="min-w-0 md:text-right">
                            <p className="text-xs font-bold text-[#121A14] truncate">
                              {enemy.championName}{' '}
                              <span className="text-[11px] font-mono text-[#5A665C]">
                                ({enemy.kills}/{enemy.deaths}/{enemy.assists})
                              </span>
                            </p>
                            {enemyArch && (
                              <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#FFE4E6] text-[#BE123C]">
                                {enemyArch.shortTag}
                              </span>
                            )}
                          </div>
                          <ChampionAvatar
                            championName={enemy.championName}
                            ddragonVersion={ddragonVersion}
                            size="md"
                            tone="enemy"
                          />
                        </>
                      ) : (
                        <span className="text-xs text-[#8A978C]">상대 정보 없음</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CHRONOLOGICAL MAP STORYTELLING & GAME FLOW */}
      {activeTab === 'flow' && (
        <div className="space-y-5">
          {/* Control Tower Real-Map Pan & Zoom Scrollytelling Stage */}
          {storyBeats.length > 0 && (
            <section className="rp-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                      SCROLLYTELLING REPLAY
                    </span>
                    <span className="text-xs font-mono text-[#5A665C]">
                      실사 소환사의 협곡 자동 줌·이동
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#121A14]">
                    경기 전환점 시간순 맵 스토리텔링 ({storyBeats.length}개 핵심 순간)
                  </h3>
                  <p className="text-xs text-[#5A665C]">
                    오른쪽 타임라인 카드를 스크롤하거나 클릭하면 공식 롤 맵 카메라가 해당 교전 구역으로 자동 확대·이동하며 전술 동선을 그립니다.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!playingStory && activeBeatIdx >= storyBeats.length - 1) {
                        setActiveBeatIdx(0);
                      }
                      setOverviewZoom(false);
                      setPlayingStory((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] cursor-pointer transition-colors"
                  >
                    {playingStory ? (
                      <>
                        <Pause className="w-3.5 h-3.5 text-[#84CC16]" />
                        <span>일시정지</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-[#84CC16]" />
                        <span>시간순 자동 재생</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverviewZoom((v) => !v)}
                    className="px-3 py-2 rounded-full text-xs font-semibold bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer transition-colors"
                  >
                    {overviewZoom ? '교전 구역 확대' : '1.0x 전체 맵'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Sticky Real Summoner's Rift Optical Viewport */}
                <div className="lg:col-span-7 lg:sticky lg:top-6">
                  <RiftCameraMap
                    ddragonVersion={ddragonVersion}
                    focusTarget={storyFocusTarget}
                    deathEvents={match.deathEvents || []}
                    objectiveWindows={match.objectiveWindows || []}
                    routePoints={routePoints}
                    activeRouteIndex={activeBeatIdx}
                    defaultShowHeatmap={false}
                    defaultShowRoute={true}
                    onSelectRoutePoint={(idx) => {
                      setPlayingStory(false);
                      setOverviewZoom(false);
                      setActiveBeatIdx(idx);
                    }}
                  />
                </div>

                {/* Scrollable Story Beats Timeline */}
                <div className="lg:col-span-5 space-y-2.5">
                  {storyBeats.map((beat, idx) => {
                    const isActive = idx === activeBeatIdx;
                    const badgeClass =
                      beat.tone === 'lime'
                        ? 'bg-[#ECFCCB] text-[#3F6212]'
                        : beat.tone === 'warn'
                          ? 'bg-[#FEF9C3] text-[#A16207]'
                          : 'bg-[#FFE4E6] text-[#BE123C]';
                    return (
                      <button
                        key={beat.id}
                        ref={(el) => {
                          beatRefs.current[idx] = el;
                        }}
                        data-beat-idx={idx}
                        type="button"
                        onClick={() => {
                          setPlayingStory(false);
                          setOverviewZoom(false);
                          setActiveBeatIdx(idx);
                        }}
                        className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                          isActive
                            ? 'bg-[#132118] border-[#2A4534] text-[#F7FAF7] shadow-lg'
                            : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF] text-[#121A14]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold shrink-0 ${
                                isActive
                                  ? 'bg-[#84CC16] text-[#121A14]'
                                  : 'bg-white border border-[#E1E5DC] text-[#5A665C]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                isActive ? 'text-[#84CC16]' : 'text-[#4D7C0F]'
                              }`}
                            >
                              {beat.clock}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isActive ? 'bg-[#1B2F22] text-[#D9F99D] border border-[#2A4534]' : badgeClass
                            }`}
                          >
                            {beat.badge}
                          </span>
                        </div>

                        <p
                          className={`text-sm font-bold leading-snug ${
                            isActive ? 'text-[#F7FAF7]' : 'text-[#121A14]'
                          }`}
                        >
                          {beat.title}
                        </p>
                        <p
                          className={`text-xs leading-relaxed ${
                            isActive ? 'text-[#A3B8A9]' : 'text-[#5A665C]'
                          }`}
                        >
                          {beat.subtitle}
                        </p>
                        <p
                          className={`text-[11px] font-mono tabular-nums pt-1 border-t ${
                            isActive
                              ? 'border-[#2A4534] text-[#D9F99D]'
                              : 'border-[#E1E5DC] text-[#5A665C]'
                          }`}
                        >
                          {beat.detailLine}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Team Gold Timeline Chart */}
          <section className="rp-card p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#121A14]">
                  시간순 팀 골드 격차 흐름
                </h3>
                <p className="text-xs text-[#5A665C]">
                  0선 위는 우리 팀 우세, 아래는 열세 · 15분 체크포인트 기준선 표시
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums px-3 py-1 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C]">
                15분 골드차{' '}
                <strong
                  className={
                    (match.goldDiff15 || 0) >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                  }
                >
                  {formatSigned(match.goldDiff15 || 0)}G
                </strong>
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={match.goldTimeline || []}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E1E5DC" />
                  <XAxis
                    dataKey="minute"
                    tickFormatter={(v) => `${v}분`}
                    stroke="#8A978C"
                    fontSize={11}
                  />
                  <YAxis
                    tickFormatter={(v) => `${v > 0 ? '+' : ''}${Math.round(v / 1000)}k`}
                    stroke="#8A978C"
                    fontSize={11}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#132118',
                      borderColor: '#2A4534',
                      borderRadius: '14px',
                      color: '#F7FAF7',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#84CC16', fontWeight: 700 }}
                    labelStyle={{ color: '#A3B8A9' }}
                    labelFormatter={(v) => `${v}분`}
                    formatter={(val) => {
                      const n = Number(val ?? 0);
                      return [
                        `${n >= 0 ? '+' : ''}${Math.round(n).toLocaleString()}G`,
                        '팀 골드차',
                      ];
                    }}
                  />
                  <ReferenceLine y={0} stroke="#98A68F" strokeDasharray="4 4" />
                  <ReferenceLine x={15} stroke="#4D7C0F" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="teamGoldDiff"
                    stroke="#4D7C0F"
                    fill="#84CC16"
                    fillOpacity={0.22}
                    strokeWidth={2.4}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 3-Phase Chronological Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {phaseBreakdown.map((ph, idx) => (
              <div
                key={ph.phase}
                className="rp-card p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#121A14]">
                    <span className="font-mono text-[#4D7C0F] mr-1.5">0{idx + 1}</span>
                    {ph.phase}
                  </span>
                  <span className="text-[11px] font-mono text-[#5A665C]">{ph.window}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-2.5 font-mono tabular-nums">
                  <div>
                    <p className="text-[10px] text-[#5A665C]">골드 변화</p>
                    <p
                      className={`text-xs font-extrabold mt-0.5 ${
                        ph.goldDelta >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                      }`}
                    >
                      {formatSigned(Math.round(ph.goldDelta / 100) / 10, 1)}k
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#5A665C]">팀 데스</p>
                    <p className="text-xs font-extrabold text-[#121A14] mt-0.5">
                      {ph.deaths}회
                      {ph.isolated > 0 && (
                        <span className="text-[10px] text-[#BE123C]"> (고립{ph.isolated})</span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#5A665C]">오브젝트</p>
                    <p className="text-xs font-extrabold text-[#4D7C0F] mt-0.5">
                      {ph.objsSecured}/{ph.objsTotal}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#5A665C] leading-relaxed">{ph.summary}</p>
              </div>
            ))}
          </div>

          {/* Objective Windows Timeline */}
          <section className="rp-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#121A14]">
                주요 오브젝트 교전 타임라인 ({match.objectiveWindows.length}건)
              </h3>
              <div className="flex items-center gap-1 bg-[#F2F4F0] border border-[#E1E5DC] rounded-full p-1 text-xs">
                {(
                  [
                    ['all', '전체'],
                    ['success', '확보'],
                    ['fail', '헌납'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setObjFilter(k)}
                    className={`px-3 py-1 rounded-full cursor-pointer transition-all ${
                      objFilter === k
                        ? 'bg-[#132118] text-[#F7FAF7] font-bold'
                        : 'text-[#5A665C] hover:text-[#121A14] font-medium'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredObjectives.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#5A665C]">
                해당 조건의 오브젝트 기록이 없습니다.
              </div>
            ) : (
              <div className="divide-y divide-[#E1E5DC]">
                {filteredObjectives.map((ow, idx) => {
                  const numDiff = (ow.allyNearCount || 0) - (ow.enemyNearCount || 0);
                  return (
                    <div
                      key={`${ow.objectiveType}-${ow.timestampSec}-${idx}`}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F8F5] transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-[#121A14] w-12">
                          {formatClock(ow.timestampSec)}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${
                            ow.securedByUs
                              ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                              : 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]'
                          }`}
                        >
                          {ow.securedByUs ? '확보' : '헌납'}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#121A14]">
                            {OBJ_LABELS[ow.objectiveType]}
                          </p>
                          <p className="text-[11px] text-[#5A665C]">
                            {ow.outcomeLabel || (ow.securedByUs ? '오브젝트 확보 성공' : '오브젝트 내줌')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[#5A665C]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[#8A978C]" />
                          합류 아군 {ow.allyNearCount} vs 상대 {ow.enemyNearCount}{' '}
                          <strong
                            className={
                              numDiff >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                            }
                          >
                            ({numDiff >= 0 ? '+' : ''}
                            {numDiff})
                          </strong>
                        </span>
                        <span className="text-[#C8D0BF]">|</span>
                        <span>
                          직전 킬교환 {ow.preKillsForUs}:{ow.preKillsForEnemy}
                        </span>
                        <span className="text-[#C8D0BF]">|</span>
                        <span>
                          직후 킬교환 {ow.afterKillsForUs}:{ow.afterKillsForEnemy}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: 2-LAYER ROLE SCORECARDS */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="rp-anchor px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A3B8A9]">
            <div className="flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-[#84CC16] shrink-0" />
              <span>
                <strong className="text-[#F7FAF7]">2계층 역할 평가</strong>: 포지션 공통 기본 의무{' '}
                <strong className="text-[#84CC16]">60점</strong> + 챔피언 세부 아키타입{' '}
                <strong className="text-[#D9F99D]">40점</strong> (기본 의무 2개 이상 미달 시 최고 등급 B 제한)
              </span>
            </div>
          </div>

          {roleScorecards.map(({ player, scorecard }) => (
            <div
              key={player.role}
              className="rp-card p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ChampionAvatar
                    championName={player.championName}
                    ddragonVersion={ddragonVersion}
                    size="md"
                    tone="ally"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                        {ROLE_LABELS[player.role]}
                      </span>
                      <span className="text-sm font-extrabold text-[#121A14]">
                        {player.displayName}
                      </span>
                      <span className="text-xs text-[#5A665C]">({player.championName})</span>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-[#5A665C] mt-1">
                      KDA{' '}
                      <strong className="text-[#121A14]">
                        {player.kills}/{player.deaths}/{player.assists}
                      </strong>{' '}
                      · KP {player.killParticipation}% · 딜 비중 {player.damageShare.toFixed(1)}% ·
                      한타 생존 {player.teamfightSurvivalRate ?? 55}%
                    </p>
                  </div>
                </div>

                {player.memberKey && (
                  <button
                    type="button"
                    onClick={() => onSelectMember(player.memberKey!)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer transition-colors"
                  >
                    <span>개인 페이지</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <RoleScorecardTable scorecard={scorecard} mode="compact" />
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: DEATH HEATMAP & DEEP STATS */}
      {activeTab === 'stats' && (
        <div className="space-y-5">
          <section className="rp-card p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#121A14]">
                이 경기 실사 데스 히트맵 (고립사 · 오브젝트 직전 데스 위치)
              </h3>
              <p className="text-xs text-[#5A665C] mt-0.5">
                공식 소환사의 협곡 좌표계 위에 매핑된 데스 위치입니다. 마커를 클릭하면 해당 구역으로 확대됩니다.
              </p>
            </div>
            <DeathHeatmap
              events={match.deathEvents || []}
              roster={roster}
              ddragonVersion={ddragonVersion}
            />
          </section>

          {/* Compact Team Stat Comparison Table */}
          <section className="rp-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E1E5DC] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#4D7C0F]" />
              <h3 className="text-sm font-bold text-[#121A14]">멤버별 핵심 전투 · 운영 통계</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
                    <th className="py-2.5 px-4 font-semibold">멤버 · 챔피언</th>
                    <th className="py-2.5 px-3 font-semibold text-right">K/D/A</th>
                    <th className="py-2.5 px-3 font-semibold text-right">GD@15</th>
                    <th className="py-2.5 px-3 font-semibold text-right">유효 딜</th>
                    <th className="py-2.5 px-3 font-semibold text-right">한타 생존</th>
                    <th className="py-2.5 px-3 font-semibold text-right">손해 데스</th>
                    <th className="py-2.5 px-3 font-semibold text-right">포탑 딜</th>
                    <th className="py-2.5 px-4 font-semibold text-right">오브젝트 딜</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5DC] font-mono tabular-nums">
                  {match.players.map((p) => (
                    <tr key={p.role} className="hover:bg-[#F7F8F5] transition-colors">
                      <td className="py-3 px-4 font-sans">
                        <span className="text-[11px] font-mono font-bold text-[#4D7C0F] mr-2">
                          {ROLE_LABELS[p.role]}
                        </span>
                        <span className="font-bold text-[#121A14]">{p.displayName}</span>{' '}
                        <span className="text-[#5A665C] text-[11px]">({p.championName})</span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-[#121A14]">
                        {p.kills}/{p.deaths}/{p.assists}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold ${
                          p.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                        }`}
                      >
                        {formatSigned(p.goldDiff15)}G
                      </td>
                      <td className="py-3 px-3 text-right text-[#121A14]">
                        {p.effectiveDamageRatio ?? 48}%
                      </td>
                      <td className="py-3 px-3 text-right text-[#121A14]">
                        {p.teamfightSurvivalRate ?? 55}%
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold ${
                          (p.costlyDeaths ?? 0) <= 2 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                        }`}
                      >
                        {p.costlyDeaths ?? 0}회
                      </td>
                      <td className="py-3 px-3 text-right text-[#5A665C]">
                        {((p.damageDealtToTurrets || 0) / 1000).toFixed(1)}k
                      </td>
                      <td className="py-3 px-4 text-right text-[#5A665C]">
                        {((p.damageDealtToObjectives || 0) / 1000).toFixed(1)}k
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Next Match Promise (Deep Forest Ink Anchor) */}
          {legacyReport && (
            <section className="rp-anchor p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-mono font-bold text-[#84CC16]">
                  다음 경기 팀 약속 추천 · {legacyReport.nextGamePromise.timingTag}
                </p>
                <p className="text-sm font-bold text-[#F7FAF7]">
                  {legacyReport.nextGamePromise.title}
                </p>
                <p className="text-xs text-[#A3B8A9]">
                  {legacyReport.nextGamePromise.voiceScript}
                </p>
              </div>
              <button
                type="button"
                disabled={promisePinned || pinning}
                onClick={async () => {
                  setPinning(true);
                  try {
                    const p = legacyReport.nextGamePromise;
                    await onAddTeamPromise({
                      metricKey: p.metricKey,
                      difficulty: p.difficulty,
                      title: p.title,
                      currentValue: p.currentValue,
                      goalValue: p.goalValue,
                      howToExecute: p.voiceScript,
                    });
                  } finally {
                    setPinning(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {promisePinned ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>미션 등록됨</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>{pinning ? '등록 중' : '팀 미션 등록'}</span>
                  </>
                )}
              </button>
            </section>
          )}
        </div>
      )}

      {/* Team Match Reflection Note */}
      {onSaveNote && match && (
        <section className="rp-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#121A14]">
                팀 경기 회고 메모
              </h3>
              <p className="text-xs text-[#5A665C]">
                이 경기에서 팀원들과 나눈 피드백이나 다음 판 기억할 점을 간단히 기록해 두세요.
              </p>
            </div>
            <button
              type="button"
              disabled={savingNote}
              onClick={async () => {
                setSavingNote(true);
                try {
                  await onSaveNote(match.matchId, noteDraft);
                } finally {
                  setSavingNote(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Save className="w-3.5 h-3.5 text-[#84CC16]" />
              <span>{savingNote ? '저장 중...' : '메모 저장'}</span>
            </button>
          </div>
          <textarea
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="예: 바론 60초 전 전원 귀환 콜 잊지 않기 / 6분 유충 합류 매우 좋았음"
            className="w-full px-3.5 py-2.5 text-xs bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
          />
        </section>
      )}
    </div>
  );
};
