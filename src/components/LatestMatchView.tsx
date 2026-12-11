import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Plus,
  ShieldCheck,
  Swords,
  Target,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DraftStoryBoard } from './DraftStoryBoard';
import { KpiCrossDiagnosisPanel } from './KpiCrossDiagnosisPanel';
import { MatchStorytellingStage } from './MatchStorytellingStage';
import { RoleMatchupCard } from './RoleMatchupCard';
import {
  computeLatestMatchReport,
  formatSigned,
} from '../lib/analyticsEngine';
import { analyzeTeamCompIdentity } from '../lib/championArchetypes';
import { formatKstDateTime } from '../lib/dateFormat';
import { evaluatePlayerRoleScorecard } from '../lib/roleBenchmarks';
import {
  computeKpiCrossDiagnosis,
  evaluateMemberThreeLayerForMatches,
} from '../lib/kpiCrossDiagnosis';
import {
  evaluateDiagnosticQuadrant,
  evaluateMatchFourPillars,
  PillarStatus,
} from '../lib/winPillars';
import {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  Role,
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
  initialSeekSec?: number | null;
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
  onGoToPrinciples?: () => void;
}

export type MatchTab = 'draft' | 'flow' | 'roles' | 'kpi';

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

export const LatestMatchView: React.FC<LatestMatchViewProps> = ({
  matches,
  roster,
  actions,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  selectedMatchId,
  initialTab = 'flow',
  initialSeekSec = null,
  onSelectMatch,
  onSelectMember,
  onAddTeamPromise,
  onSaveNote,
  onMatchUpgraded,
  onGoToSync,
  onGoToPrinciples,
}) => {
  const [activeTab, setActiveTab] = useState<MatchTab>(initialTab);
  const tabAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleTabChange = (tabId: MatchTab) => {
    setActiveTab(tabId);
    if (tabAnchorRef.current) {
      const top = tabAnchorRef.current.getBoundingClientRect().top;
      const mobileOffset = window.innerWidth < 1024 ? 56 : 0;
      if (top < mobileOffset) {
        window.scrollTo({
          top: window.scrollY + top - mobileOffset,
          behavior: 'smooth',
        });
      }
    }
  };

  const [pinning, setPinning] = useState(false);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<Role | 'ALL'>('ALL');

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

  const fourPillars = useMemo(
    () => (match ? evaluateMatchFourPillars(match) : null),
    [match]
  );

  const legacyReport = useMemo(
    () => (match ? computeLatestMatchReport(match, roster) : null),
    [match, roster]
  );

  const matchKpiReport = useMemo(
    () =>
      match
        ? computeKpiCrossDiagnosis([match], roster, {
            targetScope: 'TEAM',
            horizon: 'single',
            selectedMatchId: match.matchId,
          })
        : null,
    [match, roster]
  );

  const roleScorecards = useMemo(() => {
    if (!match) return [];
    const enemyByRole = new Map((match.enemies || []).map((e) => [e.role, e]));
    return ROLES.map((role) => {
      const player = match.players.find((p) => p.role === role);
      if (!player) return null;
      const scorecard = evaluatePlayerRoleScorecard(
        player,
        enemyByRole.get(role),
        match.gameDurationSec
      );
      const threeLayer = evaluateMemberThreeLayerForMatches(
        [match],
        player.memberKey || null,
        player.role
      );
      return {
        player,
        enemy: enemyByRole.get(role) || null,
        scorecard,
        threeLayer,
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
    { id: 'flow', step: '02', label: '시간순 스토리 · 시야 타임라인', icon: Clock },
    { id: 'roles', step: '03', label: '포지션 성적표 · 통계', icon: ShieldCheck },
    { id: 'kpi', step: '04', label: 'KPI 교차 진단', icon: Target },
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
              {matchKpiReport && (
                <span className="px-3 py-0.5 text-xs font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                  팀 운영 KPI {matchKpiReport.teamScore100.totalScore}점 ({matchKpiReport.teamScore100.grade})
                </span>
              )}
              <span className="px-3 py-0.5 text-xs font-mono font-bold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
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

      {/* 4-STEP ANALYSIS TAB NAVIGATION (Sticky with subtle breathing room) */}
      <div ref={tabAnchorRef} className="!mt-2 h-0" aria-hidden="true" />
      <div className="!mt-0 sticky top-14 lg:top-0 z-30 -mx-2 px-2 pt-3 pb-2 bg-[#F2F4F0]/90 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-1.5 bg-white/95 border border-[#E1E5DC] rounded-3xl sm:rounded-full p-1.5 shadow-sm">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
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
      </div>

      {/* TAB 1: DRAFT & COMP */}
      {activeTab === 'draft' && (
        <DraftStoryBoard match={match} ddragonVersion={ddragonVersion} />
      )}

      {/* TAB 2: CHRONOLOGICAL MAP STORYTELLING & INTEGRATED VISION INTELLIGENCE */}
      {activeTab === 'flow' && (
        <MatchStorytellingStage
          match={match}
          roster={roster}
          ddragonVersion={ddragonVersion}
          initialSeekSec={initialSeekSec}
          onMatchUpgraded={onMatchUpgraded}
          onAddTeamPromise={onAddTeamPromise}
        />
      )}

      {/* TAB 3: 1:1 ROLE MATCHUP SCORECARDS & UNIFIED STATS */}
      {activeTab === 'roles' && (
        <div className="space-y-5">
          {/* 5-Lane Head-to-Head Matchup Scoreboard (TOP ~ SUP) */}
          {roleScorecards.length > 0 && (
            <section className="rp-card p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#4D7C0F] shrink-0" />
                    <h3 className="text-sm font-extrabold text-[#121A14]">
                      5포지션 맞라이너 1:1 성적 전광판
                    </h3>
                  </div>
                  <p className="text-xs text-[#5A665C] mt-0.5">
                    포지션 카드를 클릭하면 해당 라인의 맞라이너 비교만 집중해서 볼 수 있습니다. (개인 토탈 3계층: 공통 40 + 역할 30 + 성향 30 · S~D 5단계)
                  </p>
                </div>
                {selectedRoleFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedRoleFilter('ALL')}
                    className="px-3 py-1 rounded-full text-xs font-bold bg-[#132118] text-[#84CC16] hover:bg-[#1B2F22] cursor-pointer transition-colors"
                  >
                    전체 5포지션 보기
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {roleScorecards.map(({ player, enemy, scorecard, threeLayer }) => {
                  const displayScore = threeLayer?.totalScore ?? scorecard.totalScore;
                  const displayGrade = threeLayer?.grade ?? scorecard.grade;
                  const isSelected = selectedRoleFilter === player.role;
                  const lead = scorecard.enemyWinCount - scorecard.enemyLoseCount;
                  const leadBadge = !scorecard.hasEnemyComparison
                    ? { text: '표준 평가', cls: 'bg-white text-[#5A665C] border-[#E1E5DC]' }
                    : lead > 0
                      ? {
                          text: `우세 ${scorecard.enemyWinCount}:${scorecard.enemyLoseCount}`,
                          cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
                        }
                      : lead < 0
                        ? {
                            text: `열세 ${scorecard.enemyWinCount}:${scorecard.enemyLoseCount}`,
                            cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
                          }
                        : {
                            text: `호각 ${scorecard.enemyWinCount}:${scorecard.enemyLoseCount}`,
                            cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
                          };

                  return (
                    <button
                      key={`board_${player.role}`}
                      type="button"
                      onClick={() =>
                        setSelectedRoleFilter((prev) =>
                          prev === player.role ? 'ALL' : player.role
                        )
                      }
                      className={`text-left rounded-2xl p-3 border transition-all cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-[#132118] border-[#4D7C0F] text-[#F7FAF7] shadow-md ring-2 ring-[#84CC16]/40'
                          : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#84CC16] text-[#121A14]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span
                          className={`font-mono font-extrabold ${
                            isSelected ? 'text-[#84CC16]' : 'text-[#4D7C0F]'
                          }`}
                        >
                          {ROLE_LABELS[player.role]}
                        </span>
                        <span
                          className={`font-mono font-extrabold tabular-nums ${
                            isSelected ? 'text-[#F7FAF7]' : 'text-[#121A14]'
                          }`}
                        >
                          {displayGrade} ({displayScore})
                        </span>
                      </div>

                      {/* Ally VS Enemy Avatars */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ChampionAvatar
                            championName={player.championName}
                            ddragonVersion={ddragonVersion}
                            size="sm"
                            tone="ally"
                            className="!w-7 !h-7 shrink-0"
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-[11px] font-bold truncate ${
                                isSelected ? 'text-[#F7FAF7]' : 'text-[#121A14]'
                              }`}
                            >
                              {player.displayName}
                            </p>
                            <p
                              className={`font-mono text-[10px] tabular-nums ${
                                isSelected ? 'text-[#A3B8A9]' : 'text-[#5A665C]'
                              }`}
                            >
                              {player.kills}/{player.deaths}/{player.assists}
                            </p>
                          </div>
                        </div>
                        {enemy && (
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-mono text-[9px] text-[#8A978C]">vs</span>
                            <ChampionAvatar
                              championName={enemy.championName}
                              ddragonVersion={ddragonVersion}
                              size="sm"
                              tone="enemy"
                              className="!w-6 !h-6 shrink-0"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-black/10">
                        <span
                          className={`font-mono text-[10px] font-bold tabular-nums ${
                            player.goldDiff15 >= 0
                              ? isSelected
                                ? 'text-[#84CC16]'
                                : 'text-[#3F6212]'
                              : isSelected
                                ? 'text-[#FDA4AF]'
                                : 'text-[#BE123C]'
                          }`}
                        >
                          15m {formatSigned(player.goldDiff15)}G
                        </span>
                        <span
                          className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border ${leadBadge.cls}`}
                        >
                          {leadBadge.text}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Detailed 1:1 Role Matchup Scorecards */}
          <div className="space-y-4">
            {roleScorecards
              .filter((item) =>
                selectedRoleFilter === 'ALL' ? true : item.player.role === selectedRoleFilter
              )
              .map(({ player, enemy, scorecard, threeLayer }) => {
                const q = fourPillars
                  ? evaluateDiagnosticQuadrant(fourPillars, {
                      ...scorecard,
                      totalScore: threeLayer?.totalScore ?? scorecard.totalScore,
                      grade: threeLayer?.grade ?? scorecard.grade,
                    })
                  : null;
                return (
                  <RoleMatchupCard
                    key={player.role}
                    player={player}
                    enemy={enemy}
                    scorecard={scorecard}
                    threeLayer={threeLayer}
                    quadrant={q}
                    gameDurationSec={match.gameDurationSec}
                    ddragonVersion={ddragonVersion}
                    onSelectMember={onSelectMember}
                  />
                );
              })}
          </div>

          {/* Unified Team Core Combat & Macro Stats Comparison Table */}
          <section className="rp-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#4D7C0F]" />
                <h3 className="text-sm font-extrabold text-[#121A14]">
                  전체 멤버 핵심 전투 · 운영 통계 한눈에 보기
                </h3>
              </div>
              <span className="text-[11px] text-[#5A665C]">
                아군 5명과 상대 맞라이너 KDA · 라인전 · 생존 · 시야 지표 통합
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
                    <th className="py-2.5 px-4 font-semibold">멤버 · 챔피언</th>
                    <th className="py-2.5 px-3 font-semibold text-right">K/D/A (상대)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">15분 골드차</th>
                    <th className="py-2.5 px-3 font-semibold text-right">분당 딜</th>
                    <th className="py-2.5 px-3 font-semibold text-right">한타 생존</th>
                    <th className="py-2.5 px-3 font-semibold text-right">손해 데스</th>
                    <th className="py-2.5 px-3 font-semibold text-right">스킬샷(적/회)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">맞라이너 시야</th>
                    <th className="py-2.5 px-3 font-semibold text-right">포탑 피해</th>
                    <th className="py-2.5 px-4 font-semibold text-right">오브젝트 딜</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5DC] font-mono tabular-nums">
                  {roleScorecards.map(({ player: p, enemy }) => {
                    const durMin = Math.max(1, match.gameDurationSec / 60);
                    const myDpm =
                      typeof p.totalChampionDamage === 'number'
                        ? Math.round(p.totalChampionDamage / durMin)
                        : null;
                    const enDpm =
                      typeof enemy?.dpm === 'number'
                        ? Math.round(enemy.dpm)
                        : typeof enemy?.damageToChampions === 'number'
                          ? Math.round(enemy.damageToChampions / durMin)
                          : null;
                    return (
                      <tr key={p.role} className="hover:bg-[#F7F8F5] transition-colors">
                        <td className="py-3 px-4 font-sans">
                          <span className="text-[11px] font-mono font-bold text-[#4D7C0F] mr-2">
                            {ROLE_LABELS[p.role]}
                          </span>
                          <span className="font-bold text-[#121A14]">{p.displayName}</span>{' '}
                          <span className="text-[#5A665C] text-[11px]">
                            ({p.championName}
                            {enemy ? ` vs ${enemy.championName}` : ''})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-[#121A14] whitespace-nowrap">
                          {p.kills}/{p.deaths}/{p.assists}
                          {enemy && (
                            <span className="text-[10px] text-[#BE123C] ml-1">
                              ({enemy.kills}/{enemy.deaths}/{enemy.assists})
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-bold ${
                            p.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                          }`}
                        >
                          {formatSigned(p.goldDiff15)}G
                        </td>
                        <td className="py-3 px-3 text-right text-[#121A14] whitespace-nowrap">
                          <span className="font-bold">{myDpm !== null ? myDpm : '-'}</span>
                          {myDpm !== null && enDpm !== null && (
                            <span
                              className={`text-[10px] ml-1 ${
                                myDpm >= enDpm ? 'text-[#3F6212]' : 'text-[#BE123C]'
                              }`}
                            >
                              ({formatSigned(myDpm - enDpm)})
                            </span>
                          )}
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
                        <td className="py-3 px-3 text-right text-[#121A14]">
                          {typeof p.skillshotsHit === 'number' ||
                          typeof p.skillshotsDodged === 'number'
                            ? `${p.skillshotsHit ?? 0}/${p.skillshotsDodged ?? 0}`
                            : '-'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-bold ${
                            typeof p.visionScoreAdvantageLaneOpponent !== 'number'
                              ? 'text-[#8A978C]'
                              : p.visionScoreAdvantageLaneOpponent >= 0
                                ? 'text-[#3F6212]'
                                : 'text-[#BE123C]'
                          }`}
                        >
                          {typeof p.visionScoreAdvantageLaneOpponent === 'number'
                            ? `${p.visionScoreAdvantageLaneOpponent >= 0 ? '+' : ''}${p.visionScoreAdvantageLaneOpponent}%`
                            : '-'}
                        </td>
                        <td className="py-3 px-3 text-right text-[#5A665C]">
                          {((p.damageDealtToTurrets || 0) / 1000).toFixed(1)}k
                        </td>
                        <td className="py-3 px-4 text-right text-[#5A665C]">
                          {((p.damageDealtToObjectives || 0) / 1000).toFixed(1)}k
                        </td>
                      </tr>
                    );
                  })}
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

      {/* TAB 4: SINGLE-MATCH KPI CROSS-DIAGNOSIS CHARTS */}
      {activeTab === 'kpi' && (
        <KpiCrossDiagnosisPanel
          mode="match"
          matches={matches}
          roster={roster}
          matchId={match.matchId}
          onSelectMember={onSelectMember}
          onGoToPrinciples={onGoToPrinciples}
          onAddAction={async (payload) => {
            await onAddTeamPromise({
              metricKey: payload.metricKey,
              difficulty: payload.difficulty,
              title: payload.title,
              currentValue: payload.currentValue,
              goalValue: payload.goalValue,
              howToExecute: payload.howToExecute,
            });
          }}
        />
      )}
    </div>
  );
};
