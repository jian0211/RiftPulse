import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DeathHeatmap } from './DeathHeatmap';
import { RoleScorecardTable } from './RoleScorecardTable';
import { api, ApiError } from '../lib/api';
import {
  computeLatestMatchReport,
  formatSecToMinSec,
  formatSigned,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import { evaluatePlayerRoleScorecard } from '../lib/roleBenchmarks';
import {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  EnemyPlayerSlot,
  MatchDeepReview,
  MatchFeedbackPoint,
  MatchLaneMatchupTip,
  MatchPlayerDeepReview,
  MetricKey,
  PlayerAggregate,
  ROLE_LABELS,
  RoleDutyCheck,
  RosterMember,
} from '../types/analytics';

interface MemberLatestMatchTabProps {
  player: PlayerAggregate;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  ddragonVersion?: string;
  onAddPersonalMission: (payload: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    targetScope: string;
    targetName: string;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
  onInspectMatch: (matchId: string) => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const MemberLatestMatchTab: React.FC<MemberLatestMatchTabProps> = ({
  player,
  matches,
  roster,
  actions,
  ddragonVersion = '16.2.1',
  onAddPersonalMission,
  onInspectMatch,
}) => {
  const [matchIdx, setMatchIdx] = useState(0);
  const [addingMission, setAddingMission] = useState(false);
  const [pinningPointKey, setPinningPointKey] = useState<string | null>(null);
  const [pinningDutyKey, setPinningDutyKey] = useState<string | null>(null);
  const [liveDdragon, setLiveDdragon] = useState(ddragonVersion);
  const [enemyLineup, setEnemyLineup] = useState<EnemyPlayerSlot[]>([]);
  const [laneTip, setLaneTip] = useState<MatchLaneMatchupTip | null>(null);
  const [loadingTip, setLoadingTip] = useState(false);
  const [deepReview, setDeepReview] = useState<MatchDeepReview | null>(null);
  const [loadingDeepReview, setLoadingDeepReview] = useState(false);
  const [deepReviewError, setDeepReviewError] = useState<string | null>(null);

  const memberMatches = useMemo(
    () =>
      [...matches]
        .filter((m) => m.players.some((p) => p.memberKey === player.memberKey))
        .sort((a, b) => b.gameCreation - a.gameCreation),
    [matches, player.memberKey]
  );

  useEffect(() => {
    setMatchIdx(0);
  }, [player.memberKey]);

  useEffect(() => {
    if (ddragonVersion) setLiveDdragon(ddragonVersion);
  }, [ddragonVersion]);

  const safeIdx = Math.min(matchIdx, Math.max(0, memberMatches.length - 1));
  const activeMatch = memberMatches[safeIdx] || null;
  const myPlayer = useMemo(
    () =>
      activeMatch?.players.find((p) => p.memberKey === player.memberKey) || null,
    [activeMatch, player.memberKey]
  );

  const matchReport = useMemo(() => {
    if (!activeMatch) return null;
    return computeLatestMatchReport(activeMatch, roster);
  }, [activeMatch, roster]);

  const myCoaching = useMemo(() => {
    if (!matchReport || !myPlayer) return null;
    return (
      matchReport.playerCoachings.find(
        (pc) => pc.memberKey === player.memberKey || pc.role === myPlayer.role
      ) || null
    );
  }, [matchReport, myPlayer, player.memberKey]);

  const myLaneRow = useMemo(() => {
    if (!matchReport || !myPlayer) return null;
    return matchReport.laneRows.find((r) => r.role === myPlayer.role) || null;
  }, [matchReport, myPlayer]);

  // Fetch enemy lineup & cached 1:1 lane matchup tip for this match
  useEffect(() => {
    if (!activeMatch || !myPlayer) {
      setEnemyLineup([]);
      setLaneTip(null);
      return;
    }
    let cancelled = false;
    setEnemyLineup(activeMatch.enemies || []);
    setLaneTip(null);
    api
      .getMatchCompAnalysis(activeMatch.matchId)
      .then((res) => {
        if (cancelled) return;
        if (res.ddragonVersion) setLiveDdragon(res.ddragonVersion);
        if (res.enemies?.length) setEnemyLineup(res.enemies);
        const foundTip =
          res.analysis?.laneMatchupTips.find((t) => t.role === myPlayer.role) ||
          null;
        setLaneTip(foundTip);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, [activeMatch?.matchId, myPlayer?.role]);

  // Fetch or auto-generate per-match AI deep review (shared cache with LatestMatchView)
  useEffect(() => {
    if (!activeMatch) {
      setDeepReview(null);
      setDeepReviewError(null);
      setLoadingDeepReview(false);
      return;
    }
    let cancelled = false;
    setDeepReview(null);
    setDeepReviewError(null);
    setLoadingDeepReview(true);

    api
      .getMatchDeepReview(activeMatch.matchId)
      .then((res) => {
        if (cancelled) return;
        if (res.review) {
          setDeepReview(res.review);
          setLoadingDeepReview(false);
          return;
        }
        return api.generateMatchDeepReview(activeMatch.matchId, false).then((gen) => {
          if (cancelled) return;
          setDeepReview(gen.review);
          setLoadingDeepReview(false);
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadingDeepReview(false);
        setDeepReviewError(
          err instanceof ApiError
            ? err.message
            : '타임라인 심층 피드백을 불러오지 못했습니다.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [activeMatch?.matchId]);

  const handleRegenerateDeepReview = async () => {
    if (!activeMatch || loadingDeepReview) return;
    setLoadingDeepReview(true);
    setDeepReviewError(null);
    try {
      const gen = await api.generateMatchDeepReview(activeMatch.matchId, true);
      setDeepReview(gen.review);
    } catch (err) {
      setDeepReviewError(
        err instanceof ApiError
          ? err.message
          : '심층 복기를 다시 생성하지 못했습니다.'
      );
    } finally {
      setLoadingDeepReview(false);
    }
  };

  const handleGenerateLaneTip = async () => {
    if (!activeMatch || !myPlayer || loadingTip) return;
    setLoadingTip(true);
    try {
      const res = await api.generateMatchCompAnalysis(activeMatch.matchId, false);
      if (res.ddragonVersion) setLiveDdragon(res.ddragonVersion);
      if (res.enemies?.length) setEnemyLineup(res.enemies);
      const foundTip =
        res.analysis?.laneMatchupTips.find((t) => t.role === myPlayer.role) ||
        null;
      setLaneTip(foundTip);
    } finally {
      setLoadingTip(false);
    }
  };

  if (!activeMatch || !myPlayer || !matchReport) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-sm text-slate-400">
        {player.displayName}님의 최근 경기 기록이 아직 없습니다.
      </div>
    );
  }

  const opponentSlot =
    enemyLineup.find((e) => e.role === myPlayer.role) || null;
  const myDeaths = activeMatch.deathEvents.filter(
    (d) => d.victimMemberKey === player.memberKey || d.victimRole === myPlayer.role
  );

  const myDeepReview: MatchPlayerDeepReview | null =
    deepReview?.playerReviews.find(
      (pr) =>
        (pr.memberKey && pr.memberKey === player.memberKey) ||
        pr.role === myPlayer.role
    ) || null;

  const missionTitle = `[최근 1경기 · ${myPlayer.championName}] ${myCoaching?.mustFix.slice(0, 62) || '핵심 습관 교정'}`;
  const isMissionPinned = actions.some(
    (a) =>
      a.targetScope === player.memberKey &&
      a.title.trim() === missionTitle.trim()
  );

  const handlePinFromMatch = async () => {
    if (!myCoaching || isMissionPinned || addingMission) return;
    setAddingMission(true);
    try {
      await onAddPersonalMission({
        metricKey: 'fatal_deaths',
        difficulty: 'easy',
        targetScope: player.memberKey,
        targetName: player.displayName,
        title: missionTitle,
        currentValue: `${formatKstDateTime(activeMatch.gameCreation)} · ${myPlayer.kills}/${myPlayer.deaths}/${myPlayer.assists}`,
        goalValue: '다음 3경기 연속 개선 실행',
        howToExecute: myCoaching.mustFix,
      });
    } finally {
      setAddingMission(false);
    }
  };

  const getPointMissionTitle = (pt: MatchFeedbackPoint) =>
    `[${myPlayer.championName} · ${pt.topic}] ${pt.actionRule.slice(0, 52)}`;

  const isPointPinned = (pt: MatchFeedbackPoint) => {
    const title = getPointMissionTitle(pt).trim();
    return actions.some(
      (a) => a.targetScope === player.memberKey && a.title.trim() === title
    );
  };

  const handlePinPoint = async (pt: MatchFeedbackPoint, pointKey: string) => {
    if (isPointPinned(pt) || pinningPointKey) return;
    setPinningPointKey(pointKey);
    try {
      await onAddPersonalMission({
        metricKey: 'fatal_deaths',
        difficulty: 'easy',
        targetScope: player.memberKey,
        targetName: player.displayName,
        title: getPointMissionTitle(pt),
        currentValue: `${formatKstDateTime(activeMatch.gameCreation)} · ${pt.timestamp}`,
        goalValue: '다음 3경기 연속 행동 지침 실행',
        howToExecute: `${pt.observation} → ${pt.actionRule}`,
      });
    } finally {
      setPinningPointKey(null);
    }
  };

  const myRoleScorecard = evaluatePlayerRoleScorecard(
    myPlayer,
    opponentSlot,
    activeMatch.gameDurationSec
  );

  const getDutyMissionTitle = (duty: RoleDutyCheck) =>
    `[${ROLE_LABELS[myPlayer.role]} 필수기준 · ${duty.label}] ${duty.standardDisplay} 달성`;

  const isDutyPinned = (duty: RoleDutyCheck) => {
    const title = getDutyMissionTitle(duty).trim();
    return actions.some(
      (a) => a.targetScope === player.memberKey && a.title.trim() === title
    );
  };

  const handlePinDuty = async (duty: RoleDutyCheck) => {
    if (isDutyPinned(duty) || pinningDutyKey) return;
    setPinningDutyKey(duty.key);
    try {
      await onAddPersonalMission({
        metricKey: duty.key.includes('vision') || duty.key.includes('ward')
          ? 'vision_habits'
          : duty.key.includes('lane') || duty.key.includes('farm') || duty.key.includes('cspm')
            ? 'lane_diff_15'
            : duty.key.includes('dmg') || duty.key.includes('kp')
              ? 'gold_efficiency_kp'
              : 'fatal_deaths',
        difficulty: duty.status === 'fail' ? 'medium' : 'easy',
        targetScope: player.memberKey,
        targetName: player.displayName,
        title: getDutyMissionTitle(duty),
        currentValue: `내 수치 ${duty.myDisplay}${duty.enemyDisplay ? ` (상대 ${duty.enemyDisplay})` : ''}`,
        goalValue: `${duty.standardDisplay} 충족 및 상대 맞라이너 우위`,
        howToExecute: duty.coachingHint,
      });
    } finally {
      setPinningDutyKey(null);
    }
  };

  const matchEffRatio = myPlayer.effectiveDamageRatio ?? 0;
  const matchCspm = myPlayer.cspm ?? 0;
  const matchObjDmg = myPlayer.damageDealtToObjectives ?? 0;
  const matchTurretDmg = myPlayer.damageDealtToTurrets ?? 0;
  const matchCc = myPlayer.timeCCingOthers ?? 0;
  const matchSurv = myPlayer.teamfightSurvivalRate ?? 0;

  const comparisons = [
    {
      label: '15분 맞라이너 골드',
      current: `${formatSigned(myPlayer.goldDiff15)}G`,
      avg: `평균 ${formatSigned(player.avgGoldDiff15)}G`,
      better: myPlayer.goldDiff15 >= player.avgGoldDiff15,
      sub: `CS ${formatSigned(myPlayer.csDiff15)} · XP ${formatSigned(myPlayer.xpDiff15)}`,
    },
    {
      label: '유효 딜 비중',
      current: `${matchEffRatio}%`,
      avg: `평균 ${player.avgEffectiveDamageRatio}%`,
      better: matchEffRatio >= player.avgEffectiveDamageRatio,
      sub: `딜/골드 효율 ${myPlayer.damagePerGoldRatio}x`,
    },
    {
      label: '가치 데스 · 고립사',
      current: `가치 ${myPlayer.valueDeaths ?? 0}/${myPlayer.totalDeaths}`,
      avg: `평균 고립 ${player.avgIsolatedDeaths}회`,
      better: myPlayer.isolatedDeaths <= player.avgIsolatedDeaths && myPlayer.preObjectiveDeaths === 0,
      sub: `고립사 ${myPlayer.isolatedDeaths} · 오브젝트전 ${myPlayer.preObjectiveDeaths}`,
    },
    {
      label: '분당 CS · 성장 템포',
      current: `${matchCspm} CSPM`,
      avg: `평균 ${player.avgCspm} CSPM`,
      better: matchCspm >= player.avgCspm,
      sub: `귀환 지연 ${myPlayer.goldHoardMinutes}분 · 1코어 ${formatSecToMinSec(myPlayer.firstCoreSec)}`,
    },
    {
      label: '오브젝트 · 포탑 기여',
      current: `${Math.round((matchObjDmg + matchTurretDmg) / 1000)}k`,
      avg: `평균 ${Math.round((player.avgObjectiveDamage + player.avgTurretDamage) / 1000)}k`,
      better: matchObjDmg + matchTurretDmg >= player.avgObjectiveDamage + player.avgTurretDamage,
      sub: `오브젝트 ${Math.round(matchObjDmg / 1000)}k · 포탑 ${Math.round(matchTurretDmg / 1000)}k · 방패 ${myPlayer.turretPlates}`,
    },
    {
      label: '교전 제어 · 한타 생존',
      current: `${matchSurv}%`,
      avg: `평균 ${player.avgTeamfightSurvivalRate}%`,
      better: matchSurv >= player.avgTeamfightSurvivalRate,
      sub: `CC ${matchCc}초 · KP ${myPlayer.killParticipation}%`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Personal Latest Match Header + Champion vs Opponent + 1-Line Coaching */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <ChampionAvatar
                championName={myPlayer.championName}
                ddragonVersion={liveDdragon}
                size="lg"
                tone="ally"
              />
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                  <span
                    className={`font-bold ${
                      activeMatch.win ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {activeMatch.win ? 'VICTORY · 승리' : 'DEFEAT · 패배'}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-[#E6C577] font-semibold">
                    {ROLE_LABELS[myPlayer.role]}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">
                    {formatKstDateTime(activeMatch.gameCreation)}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">
                    {Math.floor(activeMatch.gameDurationSec / 60)}분
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <h3 className="text-lg font-bold text-slate-50">
                    {myPlayer.championName}
                  </h3>
                  <span className="font-mono tabular-nums text-sm font-semibold text-slate-200">
                    {myPlayer.kills} / {myPlayer.deaths} / {myPlayer.assists}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    KP {myPlayer.killParticipation}%
                  </span>
                  {myLaneRow && (
                    <span
                      className={`text-xs font-semibold ${
                        myLaneRow.sideStatus === 'strong'
                          ? 'text-emerald-400'
                          : myLaneRow.sideStatus === 'weak'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                      }`}
                    >
                      · {myLaneRow.sideLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {opponentSlot && (
              <div className="flex items-center gap-2.5 pl-4 border-l border-[#1E293B]">
                <span className="text-[11px] font-mono font-bold text-slate-500">VS</span>
                <ChampionAvatar
                  championName={opponentSlot.championName}
                  ddragonVersion={liveDdragon}
                  size="md"
                  tone="enemy"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-200">
                    {opponentSlot.championName}
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-slate-500">
                    상대 {opponentSlot.kills}/{opponentSlot.deaths}/{opponentSlot.assists}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Match Switcher */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => setMatchIdx((i) => Math.max(0, i - 1))}
              aria-label="더 최신 출전 경기"
              className="p-1.5 rounded-md bg-[#0D141F] border border-[#1E293B] text-slate-300 hover:bg-[#192436] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={safeIdx}
              onChange={(e) => setMatchIdx(Number(e.target.value))}
              aria-label="개인 출전 경기 선택"
              className="px-2.5 py-1.5 text-xs font-mono bg-[#0D141F] border border-[#1E293B] rounded-md text-slate-100 focus:outline-none focus:border-[#C89B3C]"
            >
              {memberMatches.slice(0, 15).map((m, idx) => {
                const mp = m.players.find((p) => p.memberKey === player.memberKey);
                return (
                  <option key={m.matchId} value={idx}>
                    #{idx + 1} · {formatKstDateTime(m.gameCreation)} · {m.win ? '승' : '패'} ·{' '}
                    {mp?.championName || '-'} ({mp ? `${mp.kills}/${mp.deaths}/${mp.assists}` : ''})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              disabled={safeIdx >= memberMatches.length - 1}
              onClick={() => setMatchIdx((i) => Math.min(memberMatches.length - 1, i + 1))}
              aria-label="이전 출전 경기"
              className="p-1.5 rounded-md bg-[#0D141F] border border-[#1E293B] text-slate-300 hover:bg-[#192436] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onInspectMatch(activeMatch.matchId)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-[#0D141F] hover:bg-[#192436] border border-[#1E293B] text-slate-300 hover:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <span>팀 전체 리포트</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Did Well & Must Fix (2-3 Timestamped Concrete Points + Per-Item 1-Click Mission Pin) */}
        <div className="p-5 sm:px-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-[#E6C577]">
                  <Sparkles className="w-3.5 h-3.5" />
                  이 판 타임라인 정밀 피드백
                </span>
                {myDeepReview?.summaryHeadline && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-200 font-medium">
                      {myDeepReview.summaryHeadline}
                    </span>
                  </>
                )}
              </div>
              {deepReviewError && (
                <p className="text-[11px] text-rose-400 mt-1">{deepReviewError}</p>
              )}
            </div>
            <button
              type="button"
              disabled={loadingDeepReview}
              onClick={handleRegenerateDeepReview}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#0D141F] hover:bg-[#192436] border border-[#1E293B] text-slate-300 hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loadingDeepReview ? 'animate-spin' : ''}`} />
              <span>{loadingDeepReview ? '타임라인 분석 중...' : 'AI 심층 복기 새로고침'}</span>
            </button>
          </div>

          {(myDeepReview || myCoaching) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Did Well Column */}
              <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1E293B]/80">
                  <p className="text-xs font-semibold text-emerald-400">
                    이 판에서 잘한 점 · 유지할 습관
                  </p>
                  {myDeepReview && myDeepReview.didWellPoints.length > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {myDeepReview.didWellPoints.length}가지 근거
                    </span>
                  )}
                </div>

                {myDeepReview && myDeepReview.didWellPoints.length > 0 ? (
                  <div className="divide-y divide-[#1E293B]/70">
                    {myDeepReview.didWellPoints.map((pt, idx) => (
                      <div
                        key={`dw-${idx}`}
                        className={idx === 0 ? 'pb-3 space-y-1' : 'py-3 last:pb-0 space-y-1'}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-mono tabular-nums font-semibold text-emerald-400">
                            {pt.timestamp}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-200">{pt.topic}</span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {pt.observation}
                        </p>
                        <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                          유지 지침: {pt.actionRule}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : loadingDeepReview ? (
                  <div className="space-y-2.5 animate-pulse py-1">
                    <div className="h-3 w-36 bg-[#1E293B] rounded" />
                    <div className="h-3 w-full bg-[#1E293B]/70 rounded" />
                    <div className="h-3 w-4/5 bg-[#1E293B]/50 rounded" />
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    {myCoaching?.didWell}
                  </p>
                )}
              </div>

              {/* Must Fix Column */}
              <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1E293B]/80">
                  <p className="text-xs font-semibold text-rose-400">
                    다음 판 바로 고칠 점 · 행동 지침
                  </p>
                  {myDeepReview && myDeepReview.mustFixPoints.length > 0 ? (
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {myDeepReview.mustFixPoints.length}가지 처방
                    </span>
                  ) : (
                    myCoaching && (
                      <button
                        type="button"
                        disabled={isMissionPinned || addingMission}
                        onClick={handlePinFromMatch}
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isMissionPinned
                            ? 'text-emerald-400 cursor-default'
                            : 'text-[#E6C577] hover:text-amber-200'
                        }`}
                      >
                        {isMissionPinned ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>내 미션 등록됨</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>{addingMission ? '등록 중...' : '내 미션에 추가'}</span>
                          </>
                        )}
                      </button>
                    )
                  )}
                </div>

                {myDeepReview && myDeepReview.mustFixPoints.length > 0 ? (
                  <div className="divide-y divide-[#1E293B]/70">
                    {myDeepReview.mustFixPoints.map((pt, idx) => {
                      const ptKey = `${activeMatch.matchId}-${idx}`;
                      const pinned = isPointPinned(pt);
                      const pinning = pinningPointKey === ptKey;
                      return (
                        <div
                          key={ptKey}
                          className={idx === 0 ? 'pb-3 space-y-1.5' : 'py-3 last:pb-0 space-y-1.5'}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-mono tabular-nums font-semibold text-amber-300">
                                {pt.timestamp}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-200">{pt.topic}</span>
                            </div>
                            <button
                              type="button"
                              disabled={pinned || Boolean(pinningPointKey)}
                              onClick={() => handlePinPoint(pt, ptKey)}
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                pinned
                                  ? 'text-emerald-400 cursor-default'
                                  : 'text-[#E6C577] hover:text-amber-200 disabled:opacity-50'
                              }`}
                            >
                              {pinned ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>미션 등록됨</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>{pinning ? '등록 중...' : '내 미션에 추가'}</span>
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {pt.observation}
                          </p>
                          <p className="text-[11px] text-[#E6C577] leading-relaxed">
                            행동 지침: {pt.actionRule}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : loadingDeepReview ? (
                  <div className="space-y-2.5 animate-pulse py-1">
                    <div className="h-3 w-40 bg-[#1E293B] rounded" />
                    <div className="h-3 w-full bg-[#1E293B]/70 rounded" />
                    <div className="h-3 w-4/5 bg-[#1E293B]/50 rounded" />
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    {myCoaching?.mustFix}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 1:1 Early Matchup AI Tip (if available or on-demand button) */}
          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 leading-relaxed">
              <span className="inline-flex items-center gap-1 font-semibold text-[#E6C577] shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
                맞라이너 초반 1:1 상성 팁
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              {laneTip ? (
                <>
                  <span
                    className={`font-semibold ${
                      laneTip.advantage === 'ally'
                        ? 'text-emerald-400'
                        : laneTip.advantage === 'enemy'
                          ? 'text-rose-400'
                          : 'text-slate-300'
                    }`}
                  >
                    {laneTip.advantageLabel}
                  </span>
                  <span className="text-slate-200">{laneTip.earlyTip}</span>
                </>
              ) : (
                <span className="text-slate-400">
                  이 경기의 AI 조합 분석을 불러오면 {myPlayer.championName} vs{' '}
                  {opponentSlot?.championName || '상대'} 초반 운영 팁이 표시됩니다.
                </span>
              )}
            </div>
            {!laneTip && (
              <button
                type="button"
                disabled={loadingTip}
                onClick={handleGenerateLaneTip}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded bg-[#192436] hover:bg-[#22324B] border border-[#2C3E57] text-[#E6C577] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${loadingTip ? 'animate-spin' : ''}`} />
                <span>{loadingTip ? '분석 중...' : '1:1 상성 팁 분석'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 1.5. Role Essential KPI Scorecard (Standard Benchmark + vs Same-Role Enemy) */}
      <RoleScorecardTable
        scorecard={myRoleScorecard}
        mode="expanded"
        onPinDuty={handlePinDuty}
        isDutyPinned={isDutyPinned}
        pinningDutyKey={pinningDutyKey}
      />

      {/* 2. This Match vs My Personal Average (6-Metric Comparison Grid) */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#1E293B]">
          <h3 className="text-sm font-semibold text-slate-100">
            이 판 내 지표 vs 내 평소 평균 ({player.games}경기 기준)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            평소 내 경기력 대비 이 판에서 특히 잘 나온 지표(초록)와 흔들린 지표(주황)를 바로 확인합니다.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[#1E293B]">
          {comparisons.map((c) => (
            <div key={c.label} className="bg-[#111926] p-4 sm:px-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">{c.label}</span>
                <span className="font-mono tabular-nums text-slate-500">{c.avg}</span>
              </div>
              <p
                className={`font-mono tabular-nums text-base font-bold ${
                  c.better ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {c.current}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-400">{c.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Personal Death Minimap & Trade Quality Breakdown for This Match */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-rose-400 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                이 판 나의 데스 위치 &amp; 데스별 교환 복기
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                총 {myDeaths.length}회 데스 · 가치 데스 {myPlayer.valueDeaths ?? 0}회 · 고립사{' '}
                {myPlayer.isolatedDeaths}회 · 오브젝트 직전 {myPlayer.preObjectiveDeaths}회
              </p>
            </div>
          </div>
        </div>

        {myDeaths.length === 0 ? (
          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-6 text-center text-xs text-emerald-400 font-medium">
            이 경기에서 0데스로 완벽하게 생존했습니다!
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-6">
              <DeathHeatmap events={myDeaths} />
            </div>
            <div className="xl:col-span-6 divide-y divide-[#1E293B] border border-[#1E293B] rounded-md bg-[#0D141F]">
              {myDeaths
                .sort((a, b) => a.timestampSec - b.timestampSec)
                .map((d) => {
                  const qualityColor =
                    d.deathQuality === 'value'
                      ? 'text-emerald-400'
                      : d.deathQuality === 'costly'
                        ? 'text-rose-400'
                        : 'text-slate-300';
                  const qualityLabel =
                    d.deathQuality === 'value'
                      ? '가치 데스'
                      : d.deathQuality === 'costly'
                        ? '아쉬운 데스'
                        : '교환 데스';
                  return (
                    <div key={d.id} className="p-3.5 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          <span className="font-semibold text-amber-300">
                            {formatClock(d.timestampSec)}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="font-sans text-slate-200 font-medium">
                            {d.zoneLabel}
                          </span>
                          {d.killerChampion && (
                            <>
                              <span className="text-slate-600">·</span>
                              <span className="font-sans text-slate-400 text-[11px]">
                                ← 상대 {d.killerChampion}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          {typeof d.unspentGoldAtDeath === 'number' &&
                            d.unspentGoldAtDeath >= 1000 && (
                              <span className="font-mono tabular-nums text-amber-300">
                                미귀환 {d.unspentGoldAtDeath.toLocaleString()}G
                              </span>
                            )}
                          {d.isIsolated && <span className="text-rose-400">고립사</span>}
                          {d.nearObjective && (
                            <span className="text-amber-300">오브젝트 직전</span>
                          )}
                          <span className={qualityColor}>{qualityLabel}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {d.tradeSummary || '교전 중 데스'}
                      </p>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
