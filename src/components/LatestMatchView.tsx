import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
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
  ShieldCheck,
  Swords,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DeathHeatmap } from './DeathHeatmap';
import { DraftStoryBoard } from './DraftStoryBoard';
import { MatchStorytellingStage } from './MatchStorytellingStage';
import { RoleScorecardTable } from './RoleScorecardTable';
import {
  computeLatestMatchReport,
  formatSigned,
} from '../lib/analyticsEngine';
import { analyzeTeamCompIdentity } from '../lib/championArchetypes';
import { formatKstDateTime } from '../lib/dateFormat';
import { evaluatePlayerRoleScorecard } from '../lib/roleBenchmarks';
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
  onSelectMatch,
  onSelectMember,
  onAddTeamPromise,
  onSaveNote,
  onMatchUpgraded,
  onGoToSync,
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

      {/* TAB 2: CHRONOLOGICAL MAP STORYTELLING & GAME FLOW */}
      {activeTab === 'flow' && (
        <MatchStorytellingStage
          match={match}
          ddragonVersion={ddragonVersion}
          onMatchUpgraded={onMatchUpgraded}
        />
      )}

      {/* TAB 3: 2-LAYER ROLE SCORECARDS & 2×2 DIAGNOSTIC QUADRANT */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="rp-anchor px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A3B8A9]">
            <div className="flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-[#84CC16] shrink-0" />
              <span>
                <strong className="text-[#F7FAF7]">2계층 역할 평가 × 2×2 진단</strong>: 기본 의무{' '}
                <strong className="text-[#84CC16]">60점</strong> + 아키타입 특화{' '}
                <strong className="text-[#D9F99D]">40점</strong> (기본 의무 2개↑ 미달 시 B 상한) · 팀 4대 기둥{' '}
                <strong className="text-[#F7FAF7] font-mono">{fourPillars?.passCount ?? 0}/4</strong>와 교차 진단
              </span>
            </div>
          </div>

          {/* 5-Player 2x2 Diagnostic Quadrant Summary Strip */}
          {fourPillars && roleScorecards.length > 0 && (
            <div className="rp-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                    2×2 DIAGNOSTIC QUADRANT · 팀 기둥 × 개인 2계층
                  </p>
                  <p className="text-xs text-[#5A665C] mt-0.5">
                    팀 4대 기둥 충족({fourPillars.passCount >= 3 ? '충족' : '미달'})과 개인 2계층 성적(A 이상 · Guardrail 미발동)을 교차해 원인을 분리합니다.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {roleScorecards.map(({ player, scorecard }) => {
                  const q = evaluateDiagnosticQuadrant(fourPillars, scorecard);
                  return (
                    <div
                      key={`q_${player.role}`}
                      className="rp-card-subtle p-3 space-y-1.5"
                      title={`${q.title} (${q.badge}) — ${q.nextAction}`}
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[11px]">
                        <span className="font-mono font-bold text-[#4D7C0F]">
                          {ROLE_LABELS[player.role]}
                        </span>
                        <span className="font-mono font-extrabold text-[#121A14] tabular-nums">
                          {scorecard.grade} ({scorecard.totalScore})
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#121A14] truncate">
                        {player.displayName}
                      </p>
                      <span
                        className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${q.pillClass}`}
                      >
                        {q.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {roleScorecards.map(({ player, scorecard }) => {
            const q = fourPillars ? evaluateDiagnosticQuadrant(fourPillars, scorecard) : null;
            return (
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
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                          {ROLE_LABELS[player.role]}
                        </span>
                        <span className="text-sm font-extrabold text-[#121A14]">
                          {player.displayName}
                        </span>
                        <span className="text-xs text-[#5A665C]">({player.championName})</span>
                        {q && (
                          <span
                            title={`${q.summary} · ${q.nextAction}`}
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${q.pillClass}`}
                          >
                            {q.shortLabel} · {q.badge}
                          </span>
                        )}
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

                {q && (
                  <p className="text-[11px] text-[#5A665C] bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-3 py-2 leading-relaxed">
                    <strong className={q.toneClass}>{q.title}:</strong> {q.nextAction}
                  </p>
                )}

                <RoleScorecardTable scorecard={scorecard} mode="compact" />

                {/* Riot Match-V5 Advanced Micro / Laning / Vision Challenge Signals */}
                {(typeof player.skillshotsHit === 'number' ||
                  typeof player.skillshotsDodged === 'number' ||
                  typeof player.visionScoreAdvantageLaneOpponent === 'number' ||
                  (player.outnumberedKills ?? 0) > 0 ||
                  (player.turretPlatesTaken ?? 0) > 0 ||
                  typeof player.wardTakedownsBefore20M === 'number') && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E1E5DC] text-[11px] font-mono tabular-nums">
                    <span className="text-[10px] font-sans font-bold text-[#5A665C] mr-1">
                      Riot 세부 지표
                    </span>
                    {(typeof player.skillshotsHit === 'number' ||
                      typeof player.skillshotsDodged === 'number') && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                        스킬샷 적중{' '}
                        <strong className="text-[#3F6212]">{player.skillshotsHit ?? 0}</strong> · 회피{' '}
                        <strong className="text-[#0369A1]">{player.skillshotsDodged ?? 0}</strong>
                      </span>
                    )}
                    {typeof player.visionScoreAdvantageLaneOpponent === 'number' && (
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          player.visionScoreAdvantageLaneOpponent >= 0
                            ? 'bg-[#ECFCCB]/70 border-[#BEF264] text-[#3F6212]'
                            : 'bg-[#FFE4E6]/70 border-[#FECDD3] text-[#BE123C]'
                        }`}
                      >
                        맞라이너 시야{' '}
                        <strong>
                          {player.visionScoreAdvantageLaneOpponent >= 0 ? '+' : ''}
                          {player.visionScoreAdvantageLaneOpponent}%
                        </strong>
                      </span>
                    )}
                    {(player.turretPlatesTaken ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3]/75 border border-[#FDE047] text-[#A16207]">
                        포탑 채굴 <strong>{player.turretPlatesTaken}칸</strong>
                      </span>
                    )}
                    {typeof player.wardTakedownsBefore20M === 'number' && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                        20분 전 와드 제거 <strong>{player.wardTakedownsBefore20M}개</strong>
                      </span>
                    )}
                    {(player.outnumberedKills ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16] font-bold">
                        수적 열세 킬 {player.outnumberedKills}회
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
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
                    <th className="py-2.5 px-3 font-semibold text-right">스킬샷(적/회)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">시야 우위</th>
                    <th className="py-2.5 px-3 font-semibold text-right">포탑 채굴</th>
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
                      <td className="py-3 px-3 text-right text-[#121A14]">
                        {typeof p.skillshotsHit === 'number' || typeof p.skillshotsDodged === 'number'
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
                        {typeof p.turretPlatesTaken === 'number' ? `${p.turretPlatesTaken}칸` : '-'}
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

    </div>
  );
};
