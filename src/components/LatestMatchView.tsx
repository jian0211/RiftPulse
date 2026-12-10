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
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Flame,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DeathHeatmap } from './DeathHeatmap';
import { RoleScorecardTable } from './RoleScorecardTable';
import { api, ApiError } from '../lib/api';
import {
  computeLatestMatchReport,
  DIFFICULTY_LABELS,
  formatSigned,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import { evaluatePlayerRoleScorecard } from '../lib/roleBenchmarks';
import {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  EnemyPlayerSlot,
  MatchCompEarlyAnalysis,
  MatchDeepReview,
  MatchObjectiveDeepReview,
  MatchPlayerDeepReview,
  MetricKey,
  PlayerRoleScorecard,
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
  onMatchUpgraded?: (match: AnalyzedMatch) => void;
  onGoToSync: () => void;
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

function formatDateTime(ts: number): string {
  return formatKstDateTime(ts);
}

export const LatestMatchView: React.FC<LatestMatchViewProps> = ({
  matches,
  roster,
  actions,
  ddragonVersion = '16.2.1',
  selectedMatchId,
  onSelectMatch,
  onSelectMember,
  onAddTeamPromise,
  onMatchUpgraded,
  onGoToSync,
}) => {
  const [pinning, setPinning] = useState(false);
  const [liveDdragonVersion, setLiveDdragonVersion] = useState(ddragonVersion);
  const [enemyLineup, setEnemyLineup] = useState<EnemyPlayerSlot[]>([]);
  const [compAnalysis, setCompAnalysis] = useState<MatchCompEarlyAnalysis | null>(null);
  const [loadingComp, setLoadingComp] = useState(false);
  const [compError, setCompError] = useState<string | null>(null);
  const [objFilter, setObjFilter] = useState<'all' | 'success' | 'fail'>('all');
  const [reanalyzingObj, setReanalyzingObj] = useState(false);
  const [deepReview, setDeepReview] = useState<MatchDeepReview | null>(null);
  const [loadingDeepReview, setLoadingDeepReview] = useState(false);
  const [deepReviewError, setDeepReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (ddragonVersion) setLiveDdragonVersion(ddragonVersion);
  }, [ddragonVersion]);

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );

  const currentIdx = useMemo(() => {
    if (!selectedMatchId) return 0;
    const idx = sortedMatches.findIndex((m) => m.matchId === selectedMatchId);
    return idx >= 0 ? idx : 0;
  }, [sortedMatches, selectedMatchId]);

  const currentMatch = sortedMatches[currentIdx] || null;
  const activeMatchId = currentMatch?.matchId || null;

  useEffect(() => {
    if (!activeMatchId) {
      setEnemyLineup([]);
      setCompAnalysis(null);
      setCompError(null);
      setLoadingComp(false);
      return;
    }

    let cancelled = false;
    setEnemyLineup(currentMatch?.enemies || []);
    setCompAnalysis(null);
    setCompError(null);
    setLoadingComp(true);

    (async () => {
      try {
        const res = await api.getMatchCompAnalysis(activeMatchId);
        if (cancelled) return;
        if (res.ddragonVersion) setLiveDdragonVersion(res.ddragonVersion);
        setEnemyLineup(res.enemies || []);
        if (res.analysis) {
          setCompAnalysis(res.analysis);
          setLoadingComp(false);
          return;
        }
        if ((res.enemies || []).length > 0) {
          const gen = await api.generateMatchCompAnalysis(activeMatchId, false);
          if (cancelled) return;
          if (gen.ddragonVersion) setLiveDdragonVersion(gen.ddragonVersion);
          setEnemyLineup(gen.enemies || res.enemies || []);
          setCompAnalysis(gen.analysis);
        } else {
          setCompError('상대 팀 5챔피언 정보를 불러오지 못했습니다. Riot API 키 상태를 확인해 주세요.');
        }
      } catch (err) {
        if (cancelled) return;
        setCompError(
          err instanceof ApiError
            ? err.message
            : '조합 및 초반 운영 AI 분석을 불러오지 못했습니다.'
        );
      } finally {
        if (!cancelled) setLoadingComp(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeMatchId]);

  // Auto-upgrade legacy stored match once to populate 4-phase situational objective breakdown
  const hasObjectivePhases =
    !currentMatch ||
    currentMatch.objectiveWindows.length === 0 ||
    Boolean(currentMatch.objectiveWindows[0]?.setupPhase);

  useEffect(() => {
    if (!activeMatchId || hasObjectivePhases) return;
    let cancelled = false;
    setReanalyzingObj(true);
    api
      .reanalyzeMatch(activeMatchId)
      .then((res) => {
        if (cancelled) return;
        if (res.match) {
          onMatchUpgraded?.(res.match);
          if (res.match.enemies?.length) {
            setEnemyLineup(res.match.enemies);
          }
        }
      })
      .catch(() => {
        // Non-fatal fallback: keep basic objective data visible
      })
      .finally(() => {
        if (!cancelled) setReanalyzingObj(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeMatchId, hasObjectivePhases]);

  const handleRegenerateComp = async () => {
    if (!activeMatchId || loadingComp) return;
    setLoadingComp(true);
    setCompError(null);
    try {
      const gen = await api.generateMatchCompAnalysis(activeMatchId, true);
      if (gen.ddragonVersion) setLiveDdragonVersion(gen.ddragonVersion);
      if (gen.enemies?.length) setEnemyLineup(gen.enemies);
      setCompAnalysis(gen.analysis);
    } catch (err) {
      setCompError(
        err instanceof ApiError
          ? err.message
          : '조합 및 초반 운영 AI 분석 생성에 실패했습니다.'
      );
    } finally {
      setLoadingComp(false);
    }
  };

  // Load cached per-match deep AI review (or auto-generate once for the selected match)
  useEffect(() => {
    if (!activeMatchId) {
      setDeepReview(null);
      setDeepReviewError(null);
      setLoadingDeepReview(false);
      return;
    }

    let cancelled = false;
    setDeepReview(null);
    setDeepReviewError(null);
    setLoadingDeepReview(true);

    (async () => {
      try {
        const res = await api.getMatchDeepReview(activeMatchId);
        if (cancelled) return;
        if (res.review) {
          setDeepReview(res.review);
          setLoadingDeepReview(false);
          return;
        }
        const gen = await api.generateMatchDeepReview(activeMatchId, false);
        if (cancelled) return;
        setDeepReview(gen.review);
        if (gen.upgradedMatch) {
          onMatchUpgraded?.(gen.upgradedMatch);
        }
      } catch (err) {
        if (cancelled) return;
        setDeepReviewError(
          err instanceof ApiError
            ? err.message
            : '타임라인 기반 AI 심층 복기를 생성하지 못했습니다.'
        );
      } finally {
        if (!cancelled) setLoadingDeepReview(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeMatchId]);

  const handleRegenerateDeepReview = async () => {
    if (!activeMatchId || loadingDeepReview) return;
    setLoadingDeepReview(true);
    setDeepReviewError(null);
    try {
      const gen = await api.generateMatchDeepReview(activeMatchId, true);
      setDeepReview(gen.review);
      if (gen.upgradedMatch) {
        onMatchUpgraded?.(gen.upgradedMatch);
      }
    } catch (err) {
      setDeepReviewError(
        err instanceof ApiError
          ? err.message
          : '타임라인 기반 AI 심층 복기 재생성에 실패했습니다.'
      );
    } finally {
      setLoadingDeepReview(false);
    }
  };

  const deepReviewByRole = useMemo(() => {
    const map = new Map<string, MatchPlayerDeepReview>();
    (deepReview?.playerReviews || []).forEach((pr) => {
      map.set(pr.role, pr);
    });
    return map;
  }, [deepReview]);

  const roleScorecardByRole = useMemo(() => {
    const map = new Map<string, PlayerRoleScorecard>();
    if (!currentMatch) return map;
    const activeEnemies =
      enemyLineup.length >= 5 ? enemyLineup : currentMatch.enemies || [];
    const oppByRole = new Map<string, EnemyPlayerSlot>();
    activeEnemies.forEach((e) => oppByRole.set(e.role, e));
    currentMatch.players.forEach((p) => {
      map.set(
        p.role,
        evaluatePlayerRoleScorecard(p, oppByRole.get(p.role), currentMatch.gameDurationSec)
      );
    });
    return map;
  }, [currentMatch, enemyLineup]);

  const objectiveReviewByIdx = useMemo(() => {
    const map = new Map<number, MatchObjectiveDeepReview>();
    (deepReview?.objectiveReviews || []).forEach((or) => {
      map.set(or.objectiveIndex, or);
    });
    return map;
  }, [deepReview]);

  const report = useMemo(() => {
    if (!currentMatch) return null;
    return computeLatestMatchReport(currentMatch, roster);
  }, [currentMatch, roster]);

  const pinnedTeamTitles = useMemo(
    () =>
      new Set(
        actions.filter((a) => a.targetScope === 'TEAM').map((a) => a.title.trim())
      ),
    [actions]
  );

  if (!currentMatch || !report) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center space-y-4 max-w-2xl mx-auto mt-8">
        <h2 className="text-lg font-semibold text-slate-100">
          확인할 최근 자유랭크 경기가 아직 없습니다
        </h2>
        <p className="text-sm text-slate-400">
          Riot API 동기화를 실행하면 가장 최근에 끝난 자유랭크 5:5 한 판의 핵심 원인과 5인 1줄 코칭이 바로 생성됩니다.
        </p>
        <button
          type="button"
          onClick={onGoToSync}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#3B82F6] text-white cursor-pointer"
        >
          Riot API 경기 동기화
        </button>
      </div>
    );
  }

  const isPromisePinned = pinnedTeamTitles.has(report.nextGamePromise.title.trim());

  const handlePinPromise = async () => {
    setPinning(true);
    try {
      await onAddTeamPromise({
        metricKey: report.nextGamePromise.metricKey,
        difficulty: report.nextGamePromise.difficulty,
        title: report.nextGamePromise.title,
        currentValue: report.nextGamePromise.currentValue,
        goalValue: report.nextGamePromise.goalValue,
        howToExecute: `${report.nextGamePromise.timingTag} · ${report.nextGamePromise.voiceScript}`,
      });
    } finally {
      setPinning(false);
    }
  };

  const durationMin = Math.floor(currentMatch.gameDurationSec / 60);
  const durationSecRem = currentMatch.gameDurationSec % 60;

  return (
    <div className="space-y-6">
      {/* 1. Single-Match Selector & 3-Line Root Cause Summary */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#1E293B]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
              <span
                className={`font-bold ${
                  currentMatch.win ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {currentMatch.win ? 'VICTORY · 승리' : 'DEFEAT · 패배'}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-300">
                {currentIdx === 0 ? '가장 최근 경기' : `최근 #${currentIdx + 1} 경기`}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">{formatDateTime(currentMatch.gameCreation)}</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">
                {durationMin}분 {String(durationSecRem).padStart(2, '0')}초
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">
                팀원 {currentMatch.matchedRosterCount}인 큐 · {currentMatch.compTag}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-50 leading-snug">
              {report.verdictHeadline}
            </h2>
          </div>

          {/* Single-Match Switcher */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => onSelectMatch(sortedMatches[currentIdx - 1].matchId)}
              aria-label="더 최신 경기"
              className="p-2 rounded-md bg-[#0D141F] border border-[#1E293B] text-slate-300 hover:bg-[#192436] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={currentMatch.matchId}
              onChange={(e) => onSelectMatch(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-[#0D141F] border border-[#1E293B] rounded-md text-slate-100 focus:outline-none focus:border-[#3B82F6]"
            >
              {sortedMatches.slice(0, 20).map((m, i) => (
                <option key={m.matchId} value={m.matchId}>
                  #{i + 1} · {formatDateTime(m.gameCreation)} · {m.win ? '승리' : '패배'} (15분{' '}
                  {formatSigned(m.goldDiff15)}G)
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={currentIdx >= sortedMatches.length - 1}
              onClick={() => onSelectMatch(sortedMatches[currentIdx + 1].matchId)}
              aria-label="이전 경기"
              className="p-2 rounded-md bg-[#0D141F] border border-[#1E293B] text-slate-300 hover:bg-[#192436] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3-Line Win/Loss Root Cause Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {report.rootCauseLines.map((line, i) => (
            <div
              key={i}
              className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 text-xs text-slate-200 leading-relaxed"
            >
              {line}
            </div>
          ))}
        </div>
      </section>

      {/* 1.5. 5v5 Champion Portrait Matchup Board & AI Early-Game Composition Strategy */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#E6C577]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                AI 감독 5:5 조합 · 초반(1~14분) 운영 설계
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-400 font-mono tabular-nums">
                {currentMatch.ourTeamId === 100 ? '블루 진영' : '레드 진영'}
              </span>
              {compAnalysis?.createdAt && (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-500 font-mono tabular-nums">
                    분석 시각 {formatDateTime(Date.parse(compAnalysis.createdAt))}
                  </span>
                </>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-50 leading-snug">
              {compAnalysis
                ? compAnalysis.headline
                : loadingComp
                  ? '10챔피언 조합 상성과 초반 정글·라인전 설계를 분석하는 중...'
                  : '우리 팀 5명 vs 상대 팀 5명 조합 대진표 & 초반 운영 해법'}
            </h3>
          </div>

          <button
            type="button"
            disabled={loadingComp}
            onClick={handleRegenerateComp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#192436] hover:bg-[#22324B] border border-[#2C3E57] text-[#E6C577] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingComp ? 'animate-spin' : ''}`} />
            <span>{loadingComp ? '조합 분석 중...' : '조합 분석 다시 생성'}</span>
          </button>
        </div>

        {/* 5v5 Portrait Matchup Board + 1:1 Lane Early Tips */}
        <div className="divide-y divide-[#1E293B]">
          {ROLES.map((role) => {
            const ally = currentMatch.players.find((p) => p.role === role);
            const enemy = enemyLineup.find((e) => e.role === role);
            const laneTip = compAnalysis?.laneMatchupTips.find((t) => t.role === role);
            const advColor =
              laneTip?.advantage === 'ally'
                ? 'text-emerald-400'
                : laneTip?.advantage === 'enemy'
                  ? 'text-rose-400'
                  : 'text-slate-300';

            return (
              <div
                key={role}
                className="px-5 py-3.5 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center hover:bg-[#141E2E]/60 transition-colors"
              >
                {/* Ally vs Enemy Champion Portraits & 15m Gold Diff */}
                <div className="lg:col-span-6 grid grid-cols-11 items-center gap-2">
                  {/* Ally side */}
                  <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[11px] font-semibold text-slate-500 w-7 shrink-0">
                      {ROLE_LABELS[role]}
                    </span>
                    <ChampionAvatar
                      championName={ally?.championName || '?'}
                      ddragonVersion={liveDdragonVersion}
                      size="md"
                      tone="ally"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        {ally?.memberKey ? (
                          <button
                            type="button"
                            onClick={() => onSelectMember(ally.memberKey!)}
                            className="text-xs font-semibold text-slate-100 hover:text-[#E6C577] truncate cursor-pointer"
                          >
                            {ally.displayName}
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-slate-200 truncate">
                            {ally?.displayName || '-'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                        {ally?.championName || '-'} · {ally ? `${ally.kills}/${ally.deaths}/${ally.assists}` : '-'}
                      </p>
                    </div>
                  </div>

                  {/* Center VS + 15m Diff */}
                  <div className="col-span-1 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-mono font-bold text-slate-500">VS</span>
                    {ally && (
                      <span
                        className={`text-[10px] font-mono tabular-nums font-semibold ${
                          ally.goldDiff15 >= 300
                            ? 'text-emerald-400'
                            : ally.goldDiff15 <= -300
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatSigned(ally.goldDiff15)}
                      </span>
                    )}
                  </div>

                  {/* Enemy side */}
                  <div className="col-span-5 flex items-center justify-end gap-2.5 min-w-0 text-right">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-200 truncate">
                        {enemy?.championName || (loadingComp ? '조회 중...' : '미수집')}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                        {enemy ? `${enemy.kills}/${enemy.deaths}/${enemy.assists}` : '상대 라이너'}
                      </p>
                    </div>
                    <ChampionAvatar
                      championName={enemy?.championName || '?'}
                      ddragonVersion={liveDdragonVersion}
                      size="md"
                      tone="enemy"
                    />
                  </div>
                </div>

                {/* AI 1:1 Early Matchup Tip */}
                <div className="lg:col-span-6 bg-[#0D141F] border border-[#1E293B] rounded-md px-3.5 py-2.5 text-xs leading-relaxed">
                  {laneTip ? (
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
                      <span className={`font-semibold whitespace-nowrap shrink-0 ${advColor}`}>
                        {laneTip.advantageLabel}
                      </span>
                      <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-200">{laneTip.earlyTip}</span>
                    </div>
                  ) : loadingComp ? (
                    <div className="h-4 w-3/4 bg-[#192436] rounded animate-pulse" />
                  ) : (
                    <span className="text-slate-500">
                      조합 분석을 실행하면 이 라인의 1~14분 1:1 상성 팁이 표시됩니다.
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* AI Early-Game Strategic Pillars (Comp Plan / Jungle & Side Plan / First Objective & Watchouts) */}
        <div className="p-5 sm:px-6 border-t border-[#1E293B] bg-[#0D141F]/60">
          {compError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-rose-950/30 border border-rose-900/50 rounded-md px-4 py-3 text-xs text-rose-300">
              <span>{compError}</span>
              <button
                type="button"
                onClick={handleRegenerateComp}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-[#192436] hover:bg-[#22324B] text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                다시 분석 시도
              </button>
            </div>
          ) : loadingComp && !compAnalysis ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="bg-[#111926] border border-[#1E293B] rounded-md p-4 space-y-2.5 animate-pulse"
                >
                  <div className="h-3.5 w-1/2 bg-[#1E293B] rounded" />
                  <div className="h-3 w-full bg-[#192436] rounded" />
                  <div className="h-3 w-5/6 bg-[#192436] rounded" />
                  <div className="h-3 w-4/5 bg-[#192436] rounded" />
                </div>
              ))}
            </div>
          ) : compAnalysis ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Pillar 1: 5v5 Comp Concept & Early Win Condition */}
              <div className="bg-[#111926] border border-[#1E293B] rounded-md p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 pb-2 border-b border-[#1E293B]">
                  <Swords className="w-3.5 h-3.5 text-[#E6C577] shrink-0" />
                  <span>조합 콘셉트 &amp; 초반 승리 플랜</span>
                </div>
                <div className="space-y-2.5 text-xs leading-relaxed">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-400 mb-0.5">우리 팀 조합</p>
                    <p className="text-slate-200">{compAnalysis.allyCompIdentity}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-rose-400 mb-0.5">상대 팀 조합</p>
                    <p className="text-slate-300">{compAnalysis.enemyCompIdentity}</p>
                  </div>
                  <div className="pt-2 border-t border-[#1E293B]">
                    <p className="text-[11px] font-semibold text-[#E6C577] mb-0.5">1~14분 핵심 승리 플랜</p>
                    <p className="text-slate-200">{compAnalysis.earlyWinCondition}</p>
                  </div>
                  <div className="pt-2 border-t border-[#1E293B]">
                    <p className="text-[11px] font-semibold text-sky-400 mb-0.5">실제 15분 흐름 대조</p>
                    <p className="text-slate-300">{compAnalysis.actualVsPlanReview}</p>
                  </div>
                </div>
              </div>

              {/* Pillar 2: Jungle Pathing & Strong/Weak Side Design */}
              <div className="bg-[#111926] border border-[#1E293B] rounded-md p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 pb-2 border-b border-[#1E293B]">
                  <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>초반 정글 동선 &amp; 강·약사이드 설계</span>
                </div>
                <div className="space-y-2.5 text-xs leading-relaxed">
                  <div>
                    <p className="text-[11px] font-semibold text-sky-400 mb-0.5">추천 정글 첫 동선</p>
                    <p className="text-slate-200">{compAnalysis.junglePathingPlan}</p>
                  </div>
                  <div className="pt-2 border-t border-[#1E293B]">
                    <p className="text-[11px] font-semibold text-emerald-400 mb-0.5">강사이드 집중 공략</p>
                    <p className="text-slate-200">{compAnalysis.strongSideTarget}</p>
                  </div>
                  <div className="pt-2 border-t border-[#1E293B]">
                    <p className="text-[11px] font-semibold text-amber-300 mb-0.5">약사이드 버티기 가이드</p>
                    <p className="text-slate-300">{compAnalysis.weakSideSurvivalPlan}</p>
                  </div>
                </div>
              </div>

              {/* Pillar 3: First Voidgrub / First Dragon Priority & Early Watchouts */}
              <div className="bg-[#111926] border border-[#1E293B] rounded-md p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 pb-2 border-b border-[#1E293B]">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>첫 유충·첫 용 주도권 &amp; 경계 포인트</span>
                </div>
                <div className="space-y-2.5 text-xs leading-relaxed">
                  <div>
                    <p className="text-[11px] font-semibold text-[#E6C577] mb-0.5">첫 용(5분) vs 첫 유충(6분) 설계</p>
                    <p className="text-slate-200">{compAnalysis.firstObjectivePlan}</p>
                  </div>
                  <div className="pt-2 border-t border-[#1E293B] space-y-1.5">
                    <p className="text-[11px] font-semibold text-rose-400">1~14분 초반 핵심 경계 포인트</p>
                    <ul className="space-y-1.5 text-slate-300">
                      {compAnalysis.earlyDangerWatchouts.map((warn, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-[11px] text-rose-400 shrink-0">
                            0{i + 1}.
                          </span>
                          <span>{warn}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. Gold Turning-Point Timeline + 5-Lane 15m Strong/Weak-Side Board */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Gold Diff Timeline with Peak & Turning Point */}
        <section className="xl:col-span-6 bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                골드 역전 · 분기점 타임라인
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">{report.turningPointLabel}</p>
            </div>
            <div className="text-right font-mono tabular-nums text-[11px] text-slate-400">
              <p>
                15분{' '}
                <strong
                  className={
                    currentMatch.goldDiff15 >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }
                >
                  {formatSigned(currentMatch.goldDiff15)}G
                </strong>
              </p>
              <p>
                최대 리드 +{report.peakLeadGold.toLocaleString()}G ({report.peakLeadMinute}분)
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={currentMatch.goldTimeline}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="latestGoldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={currentMatch.win ? '#10B981' : '#3B82F6'}
                      stopOpacity={0.35}
                    />
                    <stop
                      offset="95%"
                      stopColor={currentMatch.win ? '#10B981' : '#3B82F6'}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                <XAxis
                  dataKey="minute"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${v}m`}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${v >= 0 ? '+' : ''}${Math.round(v / 1000)}k`}
                  width={44}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="4 4" />
                {report.turningPointMinute !== null && (
                  <ReferenceLine
                    x={report.turningPointMinute}
                    stroke={currentMatch.throwPoint ? '#F43F5E' : '#F59E0B'}
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    label={{
                      value: currentMatch.throwPoint
                        ? `분기점 ${report.turningPointMinute}m`
                        : `스윙 ${report.turningPointMinute}m`,
                      fill: currentMatch.throwPoint ? '#FB7185' : '#FCD34D',
                      fontSize: 10,
                      position: 'top',
                    }}
                  />
                )}
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B111A',
                    borderColor: '#2C3E57',
                    fontSize: '12px',
                    borderRadius: '6px',
                  }}
                  formatter={(val: unknown) => [
                    `${formatSigned(Number(val))}G`,
                    '팀 골드 격차',
                  ]}
                  labelFormatter={(l) => `${l}분`}
                />
                <Area
                  type="monotone"
                  dataKey="teamGoldDiff"
                  stroke={currentMatch.win ? '#10B981' : '#3B82F6'}
                  strokeWidth={2}
                  fill="url(#latestGoldGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Right: 5-Lane 15m Matchup & Strong/Weak-Side Judgment */}
        <section className="xl:col-span-6 bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="p-5 border-b border-[#1E293B] space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-100">
              라인별 맞라이너 15분 격차 &amp; 강·약사이드 판정
            </h3>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Flame className="w-3.5 h-3.5" />
                {report.strongSideSummary}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 text-amber-300">
                <ShieldAlert className="w-3.5 h-3.5" />
                {report.weakSideSummary}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] bg-[#0D141F] text-slate-400">
                  <th className="py-2.5 px-4 font-medium">라인 · 멤버</th>
                  <th className="py-2.5 px-3 font-medium text-right">15분 골드</th>
                  <th className="py-2.5 px-3 font-medium text-right">15분 CS</th>
                  <th className="py-2.5 px-3 font-medium text-right">15분 XP</th>
                  <th className="py-2.5 px-3 font-medium text-right">솔킬/방패</th>
                  <th className="py-2.5 px-4 font-medium text-right">구도 판정</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {report.laneRows.map((row) => (
                  <tr key={row.role} className="hover:bg-[#141E2E]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500 w-7">
                          {ROLE_LABELS[row.role]}
                        </span>
                        <div>
                          {row.memberKey ? (
                            <button
                              type="button"
                              onClick={() => onSelectMember(row.memberKey!)}
                              className="font-semibold text-slate-100 hover:text-[#E6C577] transition-colors cursor-pointer"
                            >
                              {row.displayName}
                            </button>
                          ) : (
                            <span className="font-semibold text-slate-300">{row.displayName}</span>
                          )}
                          <span className="text-[11px] text-slate-500 ml-1.5">
                            {row.championName}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        row.goldDiff15 >= 300
                          ? 'text-emerald-400'
                          : row.goldDiff15 <= -300
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {formatSigned(row.goldDiff15)}G
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {formatSigned(row.csDiff15)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {formatSigned(row.xpDiff15)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {row.soloKills} / {row.turretPlates}
                      {row.firstBloodInvolved ? ' · FB' : ''}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          row.sideStatus === 'strong'
                            ? 'text-emerald-400'
                            : row.sideStatus === 'weak'
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {row.sideLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 3. 5-Player Honest 1-Line Did Well + 1-Line Must Fix Coaching */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-100">
              아군 5인 타임라인 심층 코칭 (잘한 점 · 다음 판 고칠 점)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {deepReview?.matchHeadline
                ? deepReview.matchHeadline
                : '실제 경기 타임라인(시야·라인 선푸시·귀환·데스 시각)을 근거로 선수별 핵심 2~3가지를 세분화합니다'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRegenerateDeepReview}
              disabled={loadingDeepReview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#2C3A4E] bg-[#0D141F] text-slate-200 hover:border-[#C89B3C]/60 hover:text-[#E6C577] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDeepReview ? 'animate-spin' : ''}`} />
              <span>{loadingDeepReview ? '타임라인 복기 중...' : 'AI 심층 복기 새로고침'}</span>
            </button>
          </div>
        </div>

        {deepReviewError && (
          <div className="px-5 py-3 bg-rose-950/20 border-b border-rose-500/20 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-300">
            <span>{deepReviewError} (기본 수치 요약으로 표시 중)</span>
            <button
              type="button"
              onClick={handleRegenerateDeepReview}
              className="text-xs font-semibold text-[#E6C577] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              다시 시도
            </button>
          </div>
        )}

        <div className="divide-y divide-[#1E293B]">
          {report.playerCoachings.map((pc) => {
            const deepPlayer = deepReviewByRole.get(pc.role);
            const roleScorecard = roleScorecardByRole.get(pc.role);
            const didWellList = deepPlayer?.didWellPoints || [];
            const mustFixList = deepPlayer?.mustFixPoints || [];

            return (
              <div
                key={`${pc.role}-${pc.displayName}`}
                className="p-4 sm:p-5 space-y-3.5"
              >
                {/* Player Header & Compact Telemetry */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ChampionAvatar
                      championName={pc.championName}
                      ddragonVersion={liveDdragonVersion}
                      size="md"
                      tone="ally"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono text-[#E6C577] shrink-0">
                          {ROLE_LABELS[pc.role]}
                        </span>
                        {pc.memberKey ? (
                          <button
                            type="button"
                            onClick={() => onSelectMember(pc.memberKey!)}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-100 hover:text-[#E6C577] cursor-pointer"
                          >
                            <span>{pc.displayName}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          </button>
                        ) : (
                          <span className="text-sm font-semibold text-slate-200">
                            {pc.displayName}
                          </span>
                        )}
                        <span className="text-xs text-slate-400">({pc.championName})</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-200">
                          {pc.kills}/{pc.deaths}/{pc.assists}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-400">
                        <span>15분 {formatSigned(pc.goldDiff15)}G</span>
                        <span aria-hidden="true">·</span>
                        <span>CSPM {pc.cspm || '-'}</span>
                        <span aria-hidden="true">·</span>
                        <span>유효딜 {pc.effectiveDamageRatio}%</span>
                        <span aria-hidden="true">·</span>
                        <span>가치데스 {pc.valueDeaths}/{pc.totalDeaths}</span>
                        <span aria-hidden="true">·</span>
                        <span>오브젝트 {Math.round(pc.damageDealtToObjectives / 1000)}k</span>
                        <span aria-hidden="true">·</span>
                        <span>포탑 {Math.round(pc.damageDealtToTurrets / 1000)}k</span>
                        <span aria-hidden="true">·</span>
                        <span>CC {pc.timeCCingOthers}s</span>
                      </div>
                    </div>
                  </div>

                  {deepPlayer?.summaryHeadline && (
                    <p className="text-xs font-medium text-[#E6C577] max-w-xl">
                      {deepPlayer.summaryHeadline}
                    </p>
                  )}
                </div>

                {/* Role Essential KPI Scorecard (Standard + vs Same-Role Enemy) */}
                {roleScorecard && (
                  <RoleScorecardTable scorecard={roleScorecard} mode="compact" />
                )}

                {/* 2-Column Granular Did Well & Must Fix Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-2 border border-[#1E293B] rounded-md bg-[#0D141F] divide-y lg:divide-y-0 lg:divide-x divide-[#1E293B]">
                  {/* Left: Did Well (2-3 timestamped items) */}
                  <div className="p-3.5 sm:p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-emerald-400">
                        잘한 점 · 유지할 습관
                      </span>
                      {didWellList.length > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {didWellList.length}건
                        </span>
                      )}
                    </div>

                    {didWellList.length > 0 ? (
                      <div className="divide-y divide-[#1E293B]/70">
                        {didWellList.map((pt, i) => (
                          <div
                            key={`${pc.role}-good-${i}`}
                            className={`${i > 0 ? 'pt-2.5 mt-2.5' : ''} space-y-1`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-mono tabular-nums font-semibold text-emerald-400">
                                {pt.timestamp}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="font-medium text-slate-300">{pt.topic}</span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {pt.observation}
                            </p>
                            {pt.actionRule && (
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                <span className="text-emerald-400/90 font-medium mr-1">
                                  유지 지침:
                                </span>
                                {pt.actionRule}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : loadingDeepReview ? (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-300 leading-relaxed">{pc.didWell}</p>
                        <div className="h-3 w-3/4 bg-[#192436] rounded animate-pulse" />
                      </div>
                    ) : (
                      <p className="text-xs text-slate-200 leading-relaxed">{pc.didWell}</p>
                    )}
                  </div>

                  {/* Right: Must Fix (2-3 timestamped items) */}
                  <div className="p-3.5 sm:p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-rose-400">
                        고칠 점 · 다음 판 행동 지침
                      </span>
                      {mustFixList.length > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {mustFixList.length}건
                        </span>
                      )}
                    </div>

                    {mustFixList.length > 0 ? (
                      <div className="divide-y divide-[#1E293B]/70">
                        {mustFixList.map((pt, i) => (
                          <div
                            key={`${pc.role}-fix-${i}`}
                            className={`${i > 0 ? 'pt-2.5 mt-2.5' : ''} space-y-1`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-mono tabular-nums font-semibold text-amber-300">
                                {pt.timestamp}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="font-medium text-slate-300">{pt.topic}</span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {pt.observation}
                            </p>
                            {pt.actionRule && (
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                <span className="text-rose-400/90 font-medium mr-1">
                                  행동 지침:
                                </span>
                                {pt.actionRule}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : loadingDeepReview ? (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-300 leading-relaxed">{pc.mustFix}</p>
                        <div className="h-3 w-2/3 bg-[#192436] rounded animate-pulse" />
                      </div>
                    ) : (
                      <p className="text-xs text-slate-200 leading-relaxed">{pc.mustFix}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3.5. Situational 4-Phase Objective Review (Success Formulas & Failure Causes + Player Details + AI Verdict) */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#E6C577]">
                오브젝트 상황 4단계 정밀 복기
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-400 font-mono tabular-nums">
                확보 {currentMatch.objectiveWindows.filter((o) => o.securedByUs).length}건 / 상실{' '}
                {currentMatch.objectiveWindows.filter((o) => !o.securedByUs).length}건
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-100">
              시야·웨이브 선푸시 → 합류·미귀환 정비 → 확보·결판 원인 → 직후 마무리 전환
            </h3>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md shrink-0">
            {(
              [
                ['all', `전체 (${currentMatch.objectiveWindows.length})`],
                [
                  'success',
                  `성공 (${currentMatch.objectiveWindows.filter((o) => o.securedByUs).length})`,
                ],
                [
                  'fail',
                  `상실 (${currentMatch.objectiveWindows.filter((o) => !o.securedByUs).length})`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setObjFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap cursor-pointer transition-colors ${
                  objFilter === key
                    ? 'bg-[#192436] text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {reanalyzingObj && !hasObjectivePhases ? (
          <div className="p-6 text-xs text-slate-400 flex items-center gap-2.5">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C89B3C]" />
            <span>이 경기의 오브젝트 전후 타임라인을 4단계 상황으로 정밀 분해하는 중...</span>
          </div>
        ) : currentMatch.objectiveWindows.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            이 경기에서 기록된 주요 오브젝트(유충·용·전령·바론)가 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-[#1E293B]">
            {currentMatch.objectiveWindows
              .map((obj, origIdx) => ({ obj, origIdx }))
              .filter(({ obj }) =>
                objFilter === 'all'
                  ? true
                  : objFilter === 'success'
                    ? obj.securedByUs
                    : !obj.securedByUs
              )
              .map(({ obj, origIdx }) => {
                const objReview = objectiveReviewByIdx.get(origIdx);
                const pd = obj.playerDetails;
                const objTitle =
                  obj.objectiveType === 'VOID_GRUB' && (obj.monsterCount || 1) > 1
                    ? `${OBJ_LABELS[obj.objectiveType]} (${obj.allySecuredCount ?? 0}/${obj.monsterCount})`
                    : OBJ_LABELS[obj.objectiveType];

                const setupColor =
                  obj.setupPhase?.status === 'advantage'
                    ? 'text-emerald-400'
                    : obj.setupPhase?.status === 'blind'
                      ? 'text-rose-400'
                      : 'text-slate-300';
                const convColor =
                  obj.convergencePhase?.status === 'advantage'
                    ? 'text-emerald-400'
                    : obj.convergencePhase?.status === 'disadvantage'
                      ? 'text-rose-400'
                      : 'text-slate-300';
                const aftermathColor =
                  obj.aftermathPhase?.rating === 'snowball' ||
                  obj.aftermathPhase?.rating === 'clean_reset'
                    ? 'text-emerald-400'
                    : obj.aftermathPhase?.rating === 'overchase_throw' ||
                        obj.aftermathPhase?.rating === 'wipe_collapse'
                      ? 'text-rose-400'
                      : 'text-sky-300';

                return (
                  <div
                    key={`${obj.objectiveType}-${obj.timestampSec}-${origIdx}`}
                    className="p-5 sm:px-6 space-y-3.5 hover:bg-[#141E2E]/40 transition-colors"
                  >
                    {/* Unboxed Situational Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums font-semibold text-amber-300">
                          {formatClock(obj.timestampSec)}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-100">{objTitle}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span
                          className={`font-bold ${
                            obj.securedByUs ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {obj.securedByUs ? '확보 성공' : '상실'}
                        </span>
                        {obj.outcomeLabel && (
                          <>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span
                              className={`font-semibold ${
                                obj.securedByUs ? 'text-[#E6C577]' : 'text-rose-300'
                              }`}
                            >
                              {obj.outcomeLabel}
                            </span>
                          </>
                        )}
                      </div>

                      {typeof obj.allyNearCount === 'number' &&
                        typeof obj.enemyNearCount === 'number' && (
                          <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-slate-400">
                            <span>
                              합류{' '}
                              <strong className="text-slate-100">
                                아군 {obj.allyNearCount}명 vs 상대 {obj.enemyNearCount}명
                              </strong>
                            </span>
                            {obj.aftermathLabel && (
                              <>
                                <span className="text-slate-600" aria-hidden="true">·</span>
                                <span className={`font-sans font-semibold ${aftermathColor}`}>
                                  {obj.aftermathLabel}
                                </span>
                              </>
                            )}
                          </div>
                        )}
                    </div>

                    {/* 4-Phase Horizontal Situational Stepper */}
                    {obj.setupPhase &&
                    obj.convergencePhase &&
                    obj.executionPhase &&
                    obj.aftermathPhase ? (
                      <div className="border border-[#1E293B] rounded-md bg-[#0D141F] overflow-hidden">
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#1E293B]">
                          <div className="p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono text-slate-500">01 시야 · 웨이브</span>
                              <span className={`font-semibold ${setupColor}`}>
                                {obj.setupPhase.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {objReview?.setupNote || obj.setupPhase.summary}
                            </p>
                            {pd && (
                              <div className="pt-1.5 border-t border-[#1E293B]/60 space-y-1 text-[11px] text-slate-400">
                                <p>
                                  <span className="text-slate-500">와드:</span>{' '}
                                  {pd.wardContributors.length > 0
                                    ? pd.wardContributors.join(', ')
                                    : '둥지 반경 설치 없음'}
                                </p>
                                <p>
                                  <span className="text-slate-500">웨이브:</span>{' '}
                                  {pd.wavePushSummary}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono text-slate-500">02 합류 · 정비</span>
                              <span className={`font-semibold ${convColor}`}>
                                {obj.convergencePhase.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {objReview?.convergenceNote || obj.convergencePhase.summary}
                            </p>
                            {pd &&
                              (pd.allyFarNotes.length > 0 ||
                                pd.unspentGoldHolders.length > 0 ||
                                pd.prePickActors.length > 0) && (
                                <div className="pt-1.5 border-t border-[#1E293B]/60 space-y-1 text-[11px] text-slate-400">
                                  {pd.allyFarNotes.length > 0 && (
                                    <p>
                                      <span className="text-slate-500">미합류:</span>{' '}
                                      {pd.allyFarNotes.slice(0, 2).join(', ')}
                                    </p>
                                  )}
                                  {pd.unspentGoldHolders.length > 0 && (
                                    <p className="text-amber-300/90">
                                      <span className="text-slate-500">미귀환:</span>{' '}
                                      {pd.unspentGoldHolders.slice(0, 2).join(', ')}
                                    </p>
                                  )}
                                  {pd.prePickActors.length > 0 && (
                                    <p className="text-slate-300">
                                      <span className="text-slate-500">직전:</span>{' '}
                                      {pd.prePickActors[0]}
                                    </p>
                                  )}
                                </div>
                              )}
                          </div>

                          <div className="p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono text-slate-500">03 확보 · 결판</span>
                              <span
                                className={`font-semibold ${
                                  obj.securedByUs ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {obj.executionPhase.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {objReview?.executionNote || obj.executionPhase.summary}
                            </p>
                          </div>

                          <div className="p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono text-slate-500">04 직후 마무리</span>
                              <span className={`font-semibold ${aftermathColor}`}>
                                {obj.aftermathPhase.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {objReview?.aftermathNote || obj.aftermathPhase.summary}
                            </p>
                            {pd && pd.aftermathActors.length > 0 && (
                              <div className="pt-1.5 border-t border-[#1E293B]/60 text-[11px] text-slate-400">
                                <span className="text-slate-500">직후:</span>{' '}
                                {pd.aftermathActors.slice(0, 2).join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* AI Tactical Verdict & Next-Game Voice Call */}
                        {objReview && (
                          <div className="px-4 py-3 border-t border-[#1E293B] bg-[#0B111A]/60 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 text-xs">
                            <p className="text-slate-200 leading-relaxed">
                              <span className="text-[#C89B3C] font-semibold mr-2">
                                핵심 원인
                              </span>
                              {objReview.tacticalVerdict}
                            </p>
                            <p className="text-[#E6C577] leading-relaxed lg:text-right shrink-0">
                              <span className="text-slate-500 font-medium mr-1.5">
                                다음 판 콜:
                              </span>
                              {objReview.nextTimeCall}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 font-mono tabular-nums">
                        사전 아군 와드 {obj.allyWardsPlaced60s}설치 · {obj.allyWardsCleared60s}제거 (상대{' '}
                        {obj.enemyWardsPlaced60s}설치)
                      </p>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </section>

      {/* 4. Single-Match Death Heatmap + Next-Game 1 Must-Fix Team Promise */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-rose-400 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  이 경기 아군 데스 위치 미니맵
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  총 {currentMatch.deathEvents.length}회 데스 · 가치 데스 vs 고립·오브젝트 전 치명 데스 확인
                </p>
              </div>
            </div>
          </div>
          <DeathHeatmap events={currentMatch.deathEvents} />
        </section>

        <section className="xl:col-span-6 bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#3B82F6] shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  다음 판 딱 1가지만 바로 고친다면
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  방금 끝난 이 경기에서 가장 영향이 컸던 팀 개선 약속 1가지
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-amber-300 whitespace-nowrap shrink-0">
              {report.nextGamePromise.timingTag}
            </span>
          </div>

          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-5 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-mono text-slate-400">
                {DIFFICULTY_LABELS[report.nextGamePromise.difficulty]} · 현재{' '}
                {report.nextGamePromise.currentValue} → 목표{' '}
                <strong className="text-emerald-400">
                  {report.nextGamePromise.goalValue}
                </strong>
              </p>
              <h4 className="text-base font-bold text-slate-50 leading-snug">
                {report.nextGamePromise.title}
              </h4>
            </div>

            <div className="bg-[#111926] border border-[#1E293B] rounded px-4 py-3 text-sm font-medium text-slate-100 leading-relaxed">
              {report.nextGamePromise.voiceScript}
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {report.nextGamePromise.whyNow}
            </p>

            <div className="pt-2 flex items-center justify-end">
              <button
                type="button"
                disabled={isPromisePinned || pinning}
                onClick={handlePinPromise}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isPromisePinned
                    ? 'bg-[#192436] text-emerald-400 border border-[#1E293B] cursor-default'
                    : 'bg-[#2563EB] hover:bg-[#3B82F6] text-white'
                }`}
              >
                {isPromisePinned ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>팀 체크리스트에 등록됨</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>{pinning ? '등록 중...' : '팀 체크리스트에 바로 등록'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
