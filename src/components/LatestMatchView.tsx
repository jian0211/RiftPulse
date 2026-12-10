import React, { useEffect, useMemo, useState } from 'react';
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
  Plus,
  Save,
  ShieldCheck,
  Swords,
  Users,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DeathHeatmap } from './DeathHeatmap';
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
      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      border: 'border-emerald-500/25',
      value: 'text-emerald-300',
    };
  }
  if (status === 'warn') {
    return {
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      border: 'border-amber-500/25',
      value: 'text-amber-200',
    };
  }
  return {
    badge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    border: 'border-rose-500/25',
    value: 'text-rose-300',
  };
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

  if (!match || !fourPillars) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-200">
          아직 분석할 자유랭크 경기가 없습니다.
        </p>
        <p className="text-xs text-slate-400">
          Riot 동기화를 진행하면 최근 경기부터 4대 기둥 + 2계층 역할 분석이 자동으로 표시됩니다.
        </p>
        <button
          type="button"
          onClick={onGoToSync}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] text-[#0B111A] cursor-pointer"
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
    { id: 'draft', step: '①', label: '밴픽 · 조합', icon: Swords },
    { id: 'flow', step: '②', label: '시간순 흐름', icon: Clock },
    { id: 'roles', step: '③', label: '포지션 성적표', icon: ShieldCheck },
    { id: 'stats', step: '④', label: '히트맵 · 통계', icon: MapIcon },
  ];

  return (
    <div className="space-y-5">
      {/* Match Selector Bar */}
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={selectedIndex >= sortedMatches.length - 1}
            onClick={() =>
              sortedMatches[selectedIndex + 1] &&
              onSelectMatch(sortedMatches[selectedIndex + 1].matchId)
            }
            className="p-1.5 rounded bg-[#0D141F] border border-[#1E293B] text-slate-300 hover:text-slate-100 disabled:opacity-40 cursor-pointer"
            aria-label="이전 경기"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <select
            value={match.matchId}
            onChange={(e) => onSelectMatch(e.target.value)}
            className="bg-[#0D141F] border border-[#283548] rounded-md px-3 py-1.5 text-xs text-slate-100 font-mono"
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
            className="p-1.5 rounded bg-[#0D141F] border border-[#1E293B] text-slate-300 hover:text-slate-100 disabled:opacity-40 cursor-pointer"
            aria-label="다음 경기"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-slate-400 font-mono tabular-nums">
          {formatKstDateTime(match.gameCreation)} · {durationMin}분 {durationSec}초 · 팀 KDA{' '}
          <strong className="text-slate-200">
            {totalKills}/{totalDeaths}/{totalAssists}
          </strong>
        </div>
      </div>

      {/* HERO SUMMARY (5-Second Briefing) */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 text-xs font-bold rounded ${
                  match.win
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}
              >
                {match.win ? 'VICTORY · 승리' : 'DEFEAT · 패배'}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-[#0D141F] border border-[#283548] text-[#E6C577]">
                4대 기둥 {fourPillars.passCount}/4 충족
              </span>
              {compIdentity && (
                <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-[#192436] text-sky-300">
                  {compIdentity.ourComp.primaryStyle}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-50 leading-snug">
              {fourPillars.verdict}
            </h2>
            <p className="text-xs text-slate-400">{fourPillars.subVerdict}</p>
          </div>

          {/* 5v5 Compact Champion Strip */}
          <div className="flex items-center gap-2 bg-[#0D141F] border border-[#1E293B] rounded-md px-3 py-2 shrink-0">
            <div className="flex items-center gap-1">
              {ROLES.map((r) => {
                const p = match.players.find((pl) => pl.role === r);
                return p ? (
                  <ChampionAvatar
                    key={`ally-${r}`}
                    championName={p.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                  />
                ) : null;
              })}
            </div>
            <span className="text-[10px] font-mono font-bold text-slate-500 px-1">VS</span>
            <div className="flex items-center gap-1">
              {ROLES.map((r) => {
                const e = (match.enemies || []).find((en) => en.role === r);
                return e ? (
                  <ChampionAvatar
                    key={`enemy-${r}`}
                    championName={e.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                  />
                ) : null;
              })}
            </div>
          </div>
        </div>

        {/* 4-Pillar Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {fourPillars.pillars.map((p) => {
            const st = pillarStatusStyle(p.status);
            return (
              <div
                key={p.id}
                className={`bg-[#0D141F] border ${st.border} rounded-md p-3.5 space-y-2`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    {p.order}. {p.title}{' '}
                    <span className="text-[10px] font-normal text-slate-500">
                      ({p.phaseLabel})
                    </span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${st.badge}`}
                  >
                    {p.statusLabel}
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">{p.primaryMetricLabel}</p>
                  <p className={`text-base font-mono font-bold tabular-nums ${st.value}`}>
                    {p.primaryValueDisplay}
                  </p>
                </div>
                <div className="pt-1.5 border-t border-[#1E293B] space-y-0.5 text-[11px]">
                  <p className="text-slate-300 font-mono tabular-nums">{p.secondaryDetail}</p>
                  <p className="text-slate-500 font-mono">목표 {p.targetDisplay}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4-STEP ANALYSIS TAB NAVIGATION */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#111926] border border-[#1E293B] rounded-lg p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-[#192436] text-[#E6C577] border border-[#C89B3C]/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#0D141F]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {tab.step} {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DRAFT & COMP */}
      {activeTab === 'draft' && compIdentity && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#E6C577]">우리 팀 조합 성향</span>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[#192436] text-sky-300">
                  {compIdentity.ourComp.primaryStyle}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {compIdentity.ourComp.tags.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 text-[11px] rounded bg-[#0D141F] border border-[#283548] text-slate-300"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed bg-[#0D141F] border border-[#1E293B] rounded-md p-3">
                <strong className="text-[#E6C577]">승리 플랜: </strong>
                {compIdentity.ourComp.winPlanHint}
              </p>
            </section>

            <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-rose-300">상대 팀 조합 성향</span>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[#192436] text-rose-300">
                  {compIdentity.enemyComp?.primaryStyle || '상대 정보 없음'}
                </span>
              </div>
              {compIdentity.enemyComp ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {compIdentity.enemyComp.tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 text-[11px] rounded bg-[#0D141F] border border-[#283548] text-slate-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed bg-[#0D141F] border border-[#1E293B] rounded-md p-3">
                    <strong className="text-slate-200">상대 핵심 경계: </strong>
                    {compIdentity.enemyComp.winPlanHint}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-500">상대 챔피언 상세 데이터가 없습니다.</p>
              )}
            </section>
          </div>

          {/* 5v5 Lane Matchup & Archetype Table */}
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E293B] flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">
                포지션별 5:5 매치업 & 세부 아키타입
              </h3>
              <span className="text-[11px] text-slate-500">
                15분 골드차(GD@15) · CS차(CSD@15) 기준
              </span>
            </div>
            <div className="divide-y divide-[#1E293B]">
              {roleScorecards.map(({ player, enemy, scorecard }) => {
                const enemyArch = enemy
                  ? resolveChampionArchetype(enemy.championName, enemy.role)
                  : null;
                return (
                  <div
                    key={player.role}
                    className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 items-center gap-3 hover:bg-[#0D141F]/60"
                  >
                    <div className="md:col-span-4 flex items-center gap-3">
                      <span className="w-10 text-[11px] font-mono font-bold text-slate-400">
                        {ROLE_LABELS[player.role]}
                      </span>
                      <ChampionAvatar
                        championName={player.championName}
                        ddragonVersion={ddragonVersion}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-100 truncate">
                          {player.displayName}{' '}
                          <span className="text-slate-400 font-normal">
                            ({player.championName})
                          </span>
                        </p>
                        {scorecard.archetype && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 text-[10px] rounded bg-sky-500/10 border border-sky-500/30 text-sky-300">
                            {scorecard.archetype.shortTag}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-4 flex items-center justify-center gap-4 text-xs font-mono tabular-nums">
                      <span
                        className={
                          player.goldDiff15 >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'
                        }
                      >
                        GD@15 {formatSigned(player.goldDiff15)}G
                      </span>
                      <span className="text-slate-600">|</span>
                      <span
                        className={
                          player.csDiff15 >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        CS@15 {formatSigned(player.csDiff15)}
                      </span>
                    </div>

                    <div className="md:col-span-4 flex items-center md:justify-end gap-3">
                      {enemy ? (
                        <>
                          <div className="min-w-0 md:text-right">
                            <p className="text-xs font-semibold text-slate-200 truncate">
                              {enemy.championName}{' '}
                              <span className="text-[11px] font-mono text-slate-400">
                                ({enemy.kills}/{enemy.deaths}/{enemy.assists})
                              </span>
                            </p>
                            {enemyArch && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 text-[10px] rounded bg-rose-500/10 border border-rose-500/30 text-rose-300">
                                {enemyArch.shortTag}
                              </span>
                            )}
                          </div>
                          <ChampionAvatar
                            championName={enemy.championName}
                            ddragonVersion={ddragonVersion}
                            size="md"
                          />
                        </>
                      ) : (
                        <span className="text-xs text-slate-500">상대 정보 없음</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CHRONOLOGICAL GAME FLOW */}
      {activeTab === 'flow' && (
        <div className="space-y-5">
          {/* Team Gold Timeline Chart */}
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  시간순 팀 골드 격차 흐름
                </h3>
                <p className="text-xs text-slate-400">
                  0선 위는 우리 팀 우세, 아래는 열세 · 15분 체크포인트 기준선 표시
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                15분 골드차{' '}
                <strong
                  className={
                    (match.goldDiff15 || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis
                    dataKey="minute"
                    tickFormatter={(v) => `${v}분`}
                    stroke="#64748B"
                    fontSize={11}
                  />
                  <YAxis
                    tickFormatter={(v) => `${v > 0 ? '+' : ''}${Math.round(v / 1000)}k`}
                    stroke="#64748B"
                    fontSize={11}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D141F',
                      borderColor: '#283548',
                      fontSize: '12px',
                    }}
                    labelFormatter={(v) => `${v}분`}
                    formatter={(val) => {
                      const n = Number(val ?? 0);
                      return [
                        `${n >= 0 ? '+' : ''}${Math.round(n).toLocaleString()}G`,
                        '팀 골드차',
                      ];
                    }}
                  />
                  <ReferenceLine y={0} stroke="#475569" strokeDasharray="4 4" />
                  <ReferenceLine x={15} stroke="#C89B3C" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="teamGoldDiff"
                    stroke="#C89B3C"
                    fill="#C89B3C"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 3-Phase Chronological Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {phaseBreakdown.map((ph) => (
              <div
                key={ph.phase}
                className="bg-[#111926] border border-[#1E293B] rounded-lg p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-100">{ph.phase}</span>
                  <span className="text-[11px] font-mono text-slate-500">{ph.window}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center bg-[#0D141F] border border-[#1E293B] rounded-md p-2 font-mono tabular-nums">
                  <div>
                    <p className="text-[10px] text-slate-500">골드 변화</p>
                    <p
                      className={`text-xs font-bold ${
                        ph.goldDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatSigned(Math.round(ph.goldDelta / 100) / 10, 1)}k
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">팀 데스</p>
                    <p className="text-xs font-bold text-slate-200">
                      {ph.deaths}회
                      {ph.isolated > 0 && (
                        <span className="text-[10px] text-rose-400"> (고립{ph.isolated})</span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">오브젝트</p>
                    <p className="text-xs font-bold text-[#E6C577]">
                      {ph.objsSecured}/{ph.objsTotal}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{ph.summary}</p>
              </div>
            ))}
          </div>

          {/* Objective Windows Timeline */}
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-100">
                주요 오브젝트 교전 타임라인 ({match.objectiveWindows.length}건)
              </h3>
              <div className="flex items-center gap-1 bg-[#0D141F] border border-[#1E293B] rounded p-0.5 text-[11px]">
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
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      objFilter === k
                        ? 'bg-[#192436] text-slate-100 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredObjectives.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                해당 조건의 오브젝트 기록이 없습니다.
              </div>
            ) : (
              <div className="divide-y divide-[#1E293B]">
                {filteredObjectives.map((ow, idx) => {
                  const numDiff = (ow.allyNearCount || 0) - (ow.enemyNearCount || 0);
                  return (
                    <div
                      key={`${ow.objectiveType}-${ow.timestampSec}-${idx}`}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-slate-300 w-12">
                          {formatClock(ow.timestampSec)}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold rounded ${
                            ow.securedByUs
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {ow.securedByUs ? '확보' : '헌납'}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-slate-100">
                            {OBJ_LABELS[ow.objectiveType]}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {ow.outcomeLabel || (ow.securedByUs ? '오브젝트 확보 성공' : '오브젝트 내줌')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-500" />
                          합류 아군 {ow.allyNearCount} vs 상대 {ow.enemyNearCount}{' '}
                          <strong
                            className={
                              numDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            ({numDiff >= 0 ? '+' : ''}
                            {numDiff})
                          </strong>
                        </span>
                        <span className="text-slate-600">|</span>
                        <span>
                          직전 킬교환 {ow.preKillsForUs}:{ow.preKillsForEnemy}
                        </span>
                        <span className="text-slate-600">|</span>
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
          <div className="bg-[#0D141F] border border-[#1E293B] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                <strong className="text-slate-200">2계층 역할 평가</strong>: 포지션 공통 기본 의무{' '}
                <strong className="text-[#E6C577]">60점</strong> + 챔피언 세부 아키타입{' '}
                <strong className="text-sky-300">40점</strong> (기본 의무 2개 이상 미달 시 최고 등급 B 제한)
              </span>
            </div>
          </div>

          {roleScorecards.map(({ player, scorecard }) => (
            <div
              key={player.role}
              className="bg-[#111926] border border-[#1E293B] rounded-lg p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ChampionAvatar
                    championName={player.championName}
                    ddragonVersion={ddragonVersion}
                    size="md"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#E6C577]">
                        {ROLE_LABELS[player.role]}
                      </span>
                      <span className="text-sm font-bold text-slate-100">
                        {player.displayName}
                      </span>
                      <span className="text-xs text-slate-400">({player.championName})</span>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
                      KDA{' '}
                      <strong className="text-slate-200">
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#0D141F] hover:bg-[#192436] border border-[#283548] text-slate-300 hover:text-slate-100 cursor-pointer"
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
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-100">
              이 경기 데스 히트맵 (고립사 · 오브젝트 직전 데스 위치)
            </h3>
            <DeathHeatmap events={match.deathEvents || []} roster={roster} />
          </section>

          {/* Compact Team Stat Comparison Table */}
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E293B] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#E6C577]" />
              <h3 className="text-sm font-bold text-slate-100">멤버별 핵심 전투 · 운영 통계</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] bg-[#0D141F] text-[11px] text-slate-500">
                    <th className="py-2.5 px-4">멤버 · 챔피언</th>
                    <th className="py-2.5 px-3 text-right">K/D/A</th>
                    <th className="py-2.5 px-3 text-right">GD@15</th>
                    <th className="py-2.5 px-3 text-right">유효 딜</th>
                    <th className="py-2.5 px-3 text-right">한타 생존</th>
                    <th className="py-2.5 px-3 text-right">손해 데스</th>
                    <th className="py-2.5 px-3 text-right">포탑 딜</th>
                    <th className="py-2.5 px-4 text-right">오브젝트 딜</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/70 font-mono tabular-nums">
                  {match.players.map((p) => (
                    <tr key={p.role} className="hover:bg-[#0D141F]/60">
                      <td className="py-2.5 px-4 font-sans">
                        <span className="text-[11px] font-mono text-slate-500 mr-2">
                          {ROLE_LABELS[p.role]}
                        </span>
                        <span className="font-semibold text-slate-100">{p.displayName}</span>{' '}
                        <span className="text-slate-400 text-[11px]">({p.championName})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {p.kills}/{p.deaths}/{p.assists}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          p.goldDiff15 >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSigned(p.goldDiff15)}G
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {p.effectiveDamageRatio ?? 48}%
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {p.teamfightSurvivalRate ?? 55}%
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          (p.costlyDeaths ?? 0) <= 2 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {p.costlyDeaths ?? 0}회
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-300">
                        {((p.damageDealtToTurrets || 0) / 1000).toFixed(1)}k
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {((p.damageDealtToObjectives || 0) / 1000).toFixed(1)}k
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Next Match Promise */}
          {legacyReport && (
            <section className="bg-[#111926] border border-[#C89B3C]/30 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#E6C577]">
                  다음 경기 팀 약속 추천 · {legacyReport.nextGamePromise.timingTag}
                </p>
                <p className="text-sm font-bold text-slate-100">
                  {legacyReport.nextGamePromise.title}
                </p>
                <p className="text-xs text-slate-400">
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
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
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                팀 경기 회고 메모
              </h3>
              <p className="text-[11px] text-slate-400">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#192436] hover:bg-[#23324A] text-[#E6C577] border border-[#2A3A52] cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingNote ? '저장 중...' : '메모 저장'}</span>
            </button>
          </div>
          <textarea
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="예: 바론 60초 전 전원 귀환 콜 잊지 않기 / 6분 유충 합류 매우 좋았음"
            className="w-full px-3 py-2 text-xs bg-[#0B111A] border border-[#1E293B] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#C89B3C]"
          />
        </section>
      )}
    </div>
  );
};
