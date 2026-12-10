import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Compass,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  computeTeamCoachingBriefing,
  formatSigned,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import {
  computeTeamGameFlowDiagnosis,
  GameFlowStageId,
  GameFlowStatus,
} from '../lib/gameFlowEvaluation';
import {
  AiCoachReport,
  AnalyzedMatch,
  RosterMember,
  TeamCoachingHorizon,
} from '../types/analytics';
import type { MatchTab } from './LatestMatchView';

interface OverviewViewProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  aiReport: AiCoachReport | null;
  generatingAiReport: boolean;
  onRefreshAiReport: () => Promise<void>;
  onInspectMatch: (matchId: string, tab?: MatchTab) => void;
  onSelectMember: (memberKey: string) => void;
  onGoToSync: () => void;
  onGoToCoach: () => void;
  onGoToTrends: () => void;
  onGoToPrinciples: () => void;
}

function formatShortDate(ts: number): string {
  return formatKstDateTime(ts);
}

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}분`;
}

function flowStatusBadgeClass(status: GameFlowStatus): string {
  if (status === 'good') return 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]';
  if (status === 'warn') return 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]';
  return 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';
}

function flowStatusAccentColor(status: GameFlowStatus): string {
  if (status === 'good') return 'text-[#3F6212]';
  if (status === 'warn') return 'text-[#A16207]';
  return 'text-[#BE123C]';
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  matches,
  roster,
  aiReport,
  generatingAiReport,
  onRefreshAiReport,
  onInspectMatch,
  onSelectMember,
  onGoToSync,
  onGoToCoach,
  onGoToTrends,
  onGoToPrinciples,
}) => {
  const [horizon, setHorizon] = useState<TeamCoachingHorizon>('recent5');
  const [expandedCardKeys, setExpandedCardKeys] = useState<Record<string, boolean>>({});
  const [selectedStageId, setSelectedStageId] = useState<GameFlowStageId | null>(null);
  const [recSource, setRecSource] = useState<'flow' | 'ai'>('flow');

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );
  const scopedMatches = useMemo(
    () => (horizon === 'recent5' ? sortedMatches.slice(0, 5) : sortedMatches),
    [sortedMatches, horizon]
  );

  const briefing = useMemo(
    () => computeTeamCoachingBriefing(matches, roster, horizon),
    [matches, roster, horizon]
  );

  const flowDiagnosis = useMemo(
    () => computeTeamGameFlowDiagnosis(scopedMatches, sortedMatches),
    [scopedMatches, sortedMatches]
  );

  const activeStage = useMemo(() => {
    if (flowDiagnosis.stages.length === 0) return null;
    if (selectedStageId) {
      const found = flowDiagnosis.stages.find((s) => s.id === selectedStageId);
      if (found) return found;
    }
    return flowDiagnosis.weakestStage || flowDiagnosis.stages[0];
  }, [flowDiagnosis, selectedStageId]);

  const aiTeam = aiReport?.teamBriefing || null;
  const isAiBacked = Boolean(aiTeam?.bannerTitle);
  const activeBannerTitle = aiTeam?.bannerTitle || briefing.bannerTitle;
  const activeBannerSummary = aiTeam?.bannerSummary || briefing.bannerSummary;
  const activeGrowthDirectionTag =
    aiTeam?.growthDirectionTag || briefing.growthDirectionTag;

  const activeStrengths = useMemo(() => {
    if (aiTeam?.strengths && aiTeam.strengths.length > 0) {
      return aiTeam.strengths.map((s, idx) => ({
        key: `ai_team_str_${idx}`,
        category: s.category,
        title: s.title,
        evidence: s.evidence,
        coachingNote: s.detail,
        actionSteps: s.actionSteps,
        matchExamples: s.matchExamples,
      }));
    }
    return briefing.strengths.map((s) => ({
      ...s,
      actionSteps: undefined as string[] | undefined,
      matchExamples: undefined as string[] | undefined,
    }));
  }, [aiTeam, briefing.strengths]);

  const activeWeaknesses = useMemo(() => {
    if (aiTeam?.weaknesses && aiTeam.weaknesses.length > 0) {
      return aiTeam.weaknesses.map((w, idx) => ({
        key: `ai_team_weak_${idx}`,
        category: w.category,
        title: w.title,
        evidence: w.evidence,
        coachingNote: w.detail,
        actionSteps: w.actionSteps,
        matchExamples: w.matchExamples,
      }));
    }
    return briefing.growthPoints.map((g) => ({
      ...g,
      actionSteps: undefined as string[] | undefined,
      matchExamples: undefined as string[] | undefined,
    }));
  }, [aiTeam, briefing.growthPoints]);

  const aiVoiceRecommendations = useMemo(() => {
    if (!aiTeam?.voiceCallPromises || aiTeam.voiceCallPromises.length === 0) {
      return [];
    }
    return aiTeam.voiceCallPromises.map((v, idx) => ({
      key: `ai_rec_${idx}`,
      timingTag: v.timingTag,
      title: v.title,
      currentVsGoal: `목표 ${v.goalValue}`,
      voiceScript: v.voiceScript,
      whyNow: v.whyNow,
    }));
  }, [aiTeam]);

  const toggleCardDetail = (key: string) => {
    setExpandedCardKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (briefing.analyzedMatchCount === 0) {
    return (
      <div className="rp-card p-10 text-center space-y-5 max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-2xl bg-[#ECFCCB] text-[#4D7C0F] flex items-center justify-center mx-auto">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#121A14]">
            저장된 자유랭크 5:5 경기가 아직 없습니다
          </h2>
          <p className="text-sm text-[#5A665C] leading-relaxed">
            6명 중 3인 이상 함께한 자유랭크 5:5 경기를 동기화하면 핵심 브리핑이 생성됩니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToSync}
            className="px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Riot API 경기 동기화
          </button>
        </div>
      </div>
    );
  }

  const { asymmetry } = briefing;
  const visibleStripMatches = briefing.recentMatches.slice(0, 5);
  const latestMatchId = visibleStripMatches[0]?.matchId || matches[0]?.matchId || '';

  // Micro-visualization helpers
  const winRingCircumference = 2 * Math.PI * 16;
  const winRingDash = Math.max(0, Math.min(100, briefing.winRate)) / 100 * winRingCircumference;
  const goldBarPct = Math.max(
    10,
    Math.min(100, Math.round(((briefing.avgGoldDiff15 + 2500) / 5000) * 100))
  );
  const visionBarPct = Math.max(4, Math.min(100, briefing.objectiveVisionRate));
  const effDmgPct = Math.max(4, Math.min(100, briefing.teamEffectiveDmgRatio));

  return (
    <div className="space-y-6">
      {/* === L1: CONTROL TOWER ASYMMETRIC BENTO (8-col Light Pulse + 4-col Deep Forest AI Anchor) === */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left 8 Cols: Horizon Controls + 4 Tactile Bento KPIs + Recent 5 Match Strip */}
        <div className="xl:col-span-8 rp-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          {/* Top Controls Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-bold tracking-wide px-2.5 py-1 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                TEAM TELEMETRY
              </span>
              <span className="text-xs font-mono tabular-nums text-[#5A665C]">
                {horizon === 'recent5'
                  ? `최근 ${briefing.analyzedMatchCount}경기 기준`
                  : `누적 ${briefing.analyzedMatchCount}경기 기준`}
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-full bg-[#F2F4F0] border border-[#E1E5DC]">
              <button
                type="button"
                onClick={() => setHorizon('recent5')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  horizon === 'recent5'
                    ? 'bg-[#132118] text-[#F7FAF7] shadow-xs'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                최근 5경기
              </button>
              <button
                type="button"
                onClick={() => setHorizon('all')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  horizon === 'all'
                    ? 'bg-[#132118] text-[#F7FAF7] shadow-xs'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                전체 ({briefing.totalFlexMatchCount}판)
              </button>
            </div>
          </div>

          {/* 4 Tactile Bento Pulse KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* KPI 01: Win Rate with Radial Ring */}
            <div className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span className="font-mono text-[11px] text-[#4D7C0F] mr-1.5">01</span>
                    {horizon === 'recent5' ? '최근 팀 성적' : '누적 팀 성적'}
                  </p>
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-2xl sm:text-[28px] font-extrabold text-[#121A14] font-mono tabular-nums tracking-tight leading-none">
                      {briefing.winRate}%
                    </span>
                    <span className="text-xs font-mono font-semibold tabular-nums text-[#5A665C]">
                      {briefing.wins}승 {briefing.losses}패
                    </span>
                  </div>
                </div>
                <svg width="42" height="42" viewBox="0 0 42 42" className="shrink-0">
                  <circle
                    cx="21"
                    cy="21"
                    r="16"
                    fill="none"
                    stroke="#E1E5DC"
                    strokeWidth="4.5"
                  />
                  <circle
                    cx="21"
                    cy="21"
                    r="16"
                    fill="none"
                    stroke={briefing.winRate >= 50 ? '#84CC16' : '#E11D48'}
                    strokeWidth="4.5"
                    strokeDasharray={`${winRingDash} ${winRingCircumference}`}
                    strokeLinecap="round"
                    transform="rotate(-90 21 21)"
                  />
                </svg>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                <span className="text-[#5A665C] font-mono tabular-nums truncate">
                  {horizon === 'recent5' && briefing.totalFlexMatchCount > briefing.analyzedMatchCount
                    ? `전체 대비 ${formatSigned(briefing.winRateDeltaFromAll, 1)}%p`
                    : '자유랭크 5:5'}
                </span>
                <button
                  type="button"
                  onClick={onGoToTrends}
                  className="inline-flex items-center gap-1 text-[#4D7C0F] hover:text-[#365314] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>트렌드</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* KPI 02: 15m Gold Diff + Hatched Bar */}
            <div className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span className="font-mono text-[11px] text-[#4D7C0F] mr-1.5">02</span>
                    15분 골드 · 라인 편차
                  </p>
                  <span className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                    편차 {asymmetry.avgLaneSpread15}G
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-2xl sm:text-[28px] font-extrabold font-mono tabular-nums tracking-tight leading-none ${
                      briefing.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#CA8A04]'
                    }`}
                  >
                    {formatSigned(briefing.avgGoldDiff15)}G
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden rp-hatch-bar border border-[#E1E5DC]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${goldBarPct}%`,
                      backgroundColor: briefing.avgGoldDiff15 >= 0 ? '#84CC16' : '#CA8A04',
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                <span className="text-[#5A665C] font-mono tabular-nums truncate">
                  비대칭 {asymmetry.asymmetricMatchCount}/{asymmetry.totalAnalyzedCount}경기
                </span>
                {latestMatchId && (
                  <button
                    type="button"
                    onClick={() => onInspectMatch(latestMatchId, 'flow')}
                    className="inline-flex items-center gap-1 text-[#4D7C0F] hover:text-[#365314] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>경기 흐름</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* KPI 03: Objective 60s Vision + Hatched Bar */}
            <div className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span className="font-mono text-[11px] text-[#4D7C0F] mr-1.5">03</span>
                    오브젝트 60초 전 시야
                  </p>
                  <span className="text-xs font-mono font-semibold tabular-nums text-[#121A14]">
                    확보 {briefing.objectiveSecureRate}%
                  </span>
                </div>
                <span
                  className={`block text-2xl sm:text-[28px] font-extrabold font-mono tabular-nums tracking-tight leading-none ${
                    briefing.objectiveVisionRate >= 60 ? 'text-[#3F6212]' : 'text-[#CA8A04]'
                  }`}
                >
                  {briefing.objectiveVisionRate}%
                </span>
                <div className="h-2.5 w-full rounded-full overflow-hidden rp-hatch-bar border border-[#E1E5DC]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${visionBarPct}%`,
                      backgroundColor: briefing.objectiveVisionRate >= 60 ? '#84CC16' : '#CA8A04',
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                <span className="text-[#5A665C] truncate">1분 전 선시야 선점</span>
                <button
                  type="button"
                  onClick={onGoToPrinciples}
                  className="inline-flex items-center gap-1 text-[#4D7C0F] hover:text-[#365314] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>분석 기준</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* KPI 04: Effective Damage & Value Death */}
            <div className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span className="font-mono text-[11px] text-[#4D7C0F] mr-1.5">04</span>
                    유효 딜 · 가치 데스
                  </p>
                  <span className="text-xs font-mono font-semibold tabular-nums text-[#4D7C0F]">
                    가치 {briefing.teamValueDeathRate}%
                  </span>
                </div>
                <span className="block text-2xl sm:text-[28px] font-extrabold text-[#121A14] font-mono tabular-nums tracking-tight leading-none">
                  {briefing.teamEffectiveDmgRatio}%
                </span>
                <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#E9EDE6] flex">
                  <div
                    className="h-full bg-[#132118] rounded-l-full"
                    style={{ width: `${effDmgPct}%` }}
                  />
                  <div
                    className="h-full bg-[#84CC16]"
                    style={{ width: `${Math.max(4, Math.min(100 - effDmgPct, 28))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                <span className="text-[#5A665C] truncate">킬·오브젝트 전환</span>
                {latestMatchId && (
                  <button
                    type="button"
                    onClick={() => onInspectMatch(latestMatchId, 'roles')}
                    className="inline-flex items-center gap-1 text-[#4D7C0F] hover:text-[#365314] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>라인별 성적</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Compact Recent 5 Match Strip */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#5A665C]">
                최근 {visibleStripMatches.length}경기 스냅샷
              </p>
              {latestMatchId && (
                <button
                  type="button"
                  onClick={() => onInspectMatch(latestMatchId, 'flow')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer"
                >
                  <span>전체 리플레이</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {visibleStripMatches.map((m) => {
                const dateLabel = formatShortDate(m.gameCreation).split(' ')[0] || '';
                return (
                  <button
                    key={m.matchId}
                    type="button"
                    title={`${formatShortDate(m.gameCreation)} · ${m.oneLineSummary}`}
                    onClick={() => onInspectMatch(m.matchId, 'flow')}
                    className="text-left bg-[#F7F8F5] hover:bg-white border border-[#E1E5DC] hover:border-[#84CC16] rounded-2xl px-3 py-2.5 transition-all space-y-2 cursor-pointer group hover:shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 font-mono tabular-nums">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            m.win
                              ? 'bg-[#ECFCCB] text-[#3F6212]'
                              : 'bg-[#FFE4E6] text-[#BE123C]'
                          }`}
                        >
                          {m.win ? '승' : '패'}
                        </span>
                        <span className="text-[#5A665C] text-[11px] whitespace-nowrap">
                          {dateLabel}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[#5A665C] whitespace-nowrap shrink-0">
                        {formatMinSec(m.gameDurationSec)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                      <span
                        className={`whitespace-nowrap ${
                          m.goldDiff15 >= 0
                            ? 'text-[#3F6212] font-bold'
                            : 'text-[#CA8A04] font-bold'
                        }`}
                      >
                        15m {formatSigned(m.goldDiff15)}G
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#98A68F] group-hover:text-[#121A14] transition-colors shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6-Member Quick-Jump Pill Strip */}
          <div className="pt-3 border-t border-[#E1E5DC] space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A665C]">
              <Users className="w-3.5 h-3.5 text-[#4D7C0F]" />
              <span>개인 성장 페이지 바로가기</span>
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {roster.map((m) => (
                <button
                  key={m.memberKey}
                  type="button"
                  onClick={() => onSelectMember(m.memberKey)}
                  className="inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] hover:border-[#BEF264] text-xs text-[#121A14] font-medium transition-colors cursor-pointer min-w-0"
                >
                  <span className="truncate">{m.displayName}</span>
                  <ArrowRight className="w-3 h-3 text-[#5A665C] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: HIGH-CONTRAST DEEP FOREST INK AI COACH ANCHOR CARD */}
        <aside className="xl:col-span-4 rp-anchor p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            {/* Top Status Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#84CC16] shrink-0" />
                <span className="font-mono text-[11px] font-bold tracking-wide text-[#84CC16] uppercase">
                  {isAiBacked && aiReport
                    ? `AI COACH · ${aiReport.matchCount}경기`
                    : 'AI COACH · BRIEFING'}
                </span>
              </div>
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#A3B8A9]">
                5분 브리핑
              </span>
            </div>

            {/* Growth Axis Pill */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B2F22] border border-[#2A4534] text-xs text-[#D9F99D] font-medium max-w-full">
              <Sparkles className="w-3.5 h-3.5 text-[#84CC16] shrink-0" />
              <span className="truncate">교정축: {activeGrowthDirectionTag}</span>
            </div>

            {/* Headline & Summary */}
            <div className="space-y-2.5">
              <h2 className="text-lg sm:text-xl font-bold text-[#F7FAF7] leading-snug tracking-tight">
                {activeBannerTitle}
              </h2>
              <p className="text-xs text-[#A3B8A9] leading-relaxed">
                {activeBannerSummary}
              </p>
            </div>

            {/* Quick Summary Sub-Metrics inside Anchor */}
            <div className="grid grid-cols-2 gap-2.5 rp-anchor-sub p-3">
              <div>
                <p className="text-[11px] text-[#A3B8A9]">핵심 강점</p>
                <p className="font-mono text-sm font-bold text-[#84CC16] tabular-nums mt-0.5">
                  {activeStrengths.length}개 확인
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#A3B8A9]">최우선 약점</p>
                <p className="font-mono text-sm font-bold text-[#FDE047] tabular-nums mt-0.5">
                  {activeWeaknesses.length}개 교정
                </p>
              </div>
            </div>
          </div>

          {/* Anchor CTAs */}
          <div className="space-y-2 pt-2 border-t border-[#2A4534]">
            <button
              type="button"
              onClick={onGoToCoach}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors cursor-pointer"
            >
              <span>AI 감독 전체 리포트 보기</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={generatingAiReport}
              onClick={onRefreshAiReport}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#1B2F22] hover:bg-[#243D2D] text-[#F7FAF7] border border-[#2A4534] transition-colors cursor-pointer disabled:opacity-60"
            >
              {generatingAiReport ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#84CC16]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#84CC16]" />
              )}
              <span>{generatingAiReport ? 'AI 브리핑 생성 중...' : 'AI 브리핑 최신 갱신'}</span>
            </button>
          </div>
        </aside>
      </section>

      {/* === L1.5: 5-STAGE LOL GAME FLOW DIAGNOSIS === */}
      {flowDiagnosis.stages.length > 0 && (
        <section className="rp-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#E1E5DC]">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#ECFCCB] text-[#4D7C0F] flex items-center justify-center shrink-0 mt-0.5">
                <Layers className="w-4 h-4" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#121A14]">
                    경기 흐름별 우리 팀 진단
                  </h3>
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F2F4F0] text-[#5A665C] border border-[#E1E5DC]">
                    {horizon === 'recent5'
                      ? `최근 ${flowDiagnosis.analyzedCount}경기`
                      : `전체 ${flowDiagnosis.analyzedCount}경기`}
                  </span>
                </div>
                <p className="text-xs text-[#5A665C] leading-relaxed">
                  {flowDiagnosis.headline}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums">
                <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                  잘함 {flowDiagnosis.goodCount}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3] text-[#A16207]">
                  보통 {flowDiagnosis.warnCount}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C]">
                  보완 {flowDiagnosis.weakCount}
                </span>
              </div>
              <button
                type="button"
                onClick={onGoToPrinciples}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer whitespace-nowrap"
              >
                <span>평가 기준</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 5 Sequential Stage Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {flowDiagnosis.stages.map((stage) => {
              const isSelected = activeStage?.id === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setSelectedStageId(stage.id)}
                  className={`text-left rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#132118] ring-2 ring-[#84CC16]/35 shadow-sm'
                      : 'bg-[#F7F8F5] border-[#E1E5DC] hover:bg-white hover:border-[#C8D0BF]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-[#5A665C]">
                        0{stage.order} · {stage.phaseLabel}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap shrink-0 ${flowStatusBadgeClass(
                          stage.status
                        )}`}
                      >
                        {stage.status === 'good' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : stage.status === 'warn' ? (
                          <CircleDot className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {stage.statusLabel}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#121A14] leading-snug">
                      {stage.title}
                    </h4>
                  </div>

                  <div className="pt-2 border-t border-[#E1E5DC] space-y-0.5">
                    <p className="text-[11px] text-[#5A665C] truncate">
                      {stage.primaryLabel}
                    </p>
                    <p
                      className={`text-lg font-extrabold font-mono tabular-nums tracking-tight leading-tight ${flowStatusAccentColor(
                        stage.status
                      )}`}
                    >
                      {stage.primaryValue}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-[#748276] truncate">
                      기준 {stage.targetLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Stage Detail Breakdown */}
          {activeStage && (
            <div className="rp-card-subtle p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#3F6212]">
                      0{activeStage.order}단계 상세
                    </span>
                    <span className="text-sm font-bold text-[#121A14]">
                      {activeStage.title} ({activeStage.phaseLabel})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${flowStatusBadgeClass(
                        activeStage.status
                      )}`}
                    >
                      {activeStage.statusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#2B372E] leading-relaxed">
                    {activeStage.summary}
                  </p>
                </div>

                {latestMatchId && (
                  <button
                    type="button"
                    onClick={() => onInspectMatch(latestMatchId, activeStage.replayTab)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-[#ECFCCB] border border-[#E1E5DC] hover:border-[#BEF264] text-xs font-semibold text-[#121A14] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>최근 경기에서 확인</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#4D7C0F]" />
                  </button>
                )}
              </div>

              {/* Sub-Metrics Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {activeStage.subMetrics.map((sub) => (
                  <div
                    key={sub.label}
                    className="bg-white rounded-xl border border-[#E1E5DC] px-3.5 py-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-medium text-[#5A665C] truncate">
                        {sub.label}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          sub.met ? 'bg-[#84CC16]' : 'bg-[#E11D48]'
                        }`}
                        title={sub.met ? '기준 충족' : '보완 필요'}
                      />
                    </div>
                    <p className="text-sm font-extrabold font-mono tabular-nums text-[#121A14]">
                      {sub.value}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-[#748276]">
                      목표 {sub.target}
                    </p>
                  </div>
                ))}
              </div>

              {/* Win vs Loss Evidence Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#E1E5DC] text-xs">
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span className="text-[#5A665C]">
                    승리 판 평균{' '}
                    <strong className="text-[#3F6212]">{activeStage.winAvgDisplay}</strong>
                  </span>
                  <span className="text-[#5A665C]">
                    패배 판 평균{' '}
                    <strong className="text-[#BE123C]">{activeStage.lossAvgDisplay}</strong>
                  </span>
                </div>
                {activeStage.metWinRate !== null && activeStage.missWinRate !== null && (
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-bold">
                      기준 충족 시 승률 {activeStage.metWinRate}% ({activeStage.metSample})
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] font-bold">
                      미달 시 {activeStage.missWinRate}% ({activeStage.missSample})
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* === L1 + L2/L3: CORE STRENGTHS vs WEAKNESSES (Editorial Bento) === */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Strengths */}
        <div className="rp-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E1E5DC]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#ECFCCB] text-[#4D7C0F] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#121A14]">
                  핵심 강점 ({activeStrengths.length})
                </h3>
                <p className="text-[11px] text-[#5A665C]">승리 공식으로 굳혀야 할 우리 팀 강점</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToCoach}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A665C] hover:text-[#4D7C0F] cursor-pointer"
            >
              <span>AI 감독실</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {activeStrengths.map((item) => {
              const isOpen = Boolean(expandedCardKeys[item.key]);
              return (
                <div
                  key={item.key}
                  className="rp-card-subtle p-4 space-y-2.5 transition-colors hover:border-[#C8D0BF]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-semibold text-[11px]">
                          {item.category}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
                          {item.evidence}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#121A14] leading-snug">
                        {item.title}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCardDetail(item.key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5A665C] hover:text-[#121A14] bg-white border border-[#E1E5DC] rounded-full shrink-0 cursor-pointer"
                    >
                      <span>{isOpen ? '접기' : '상세'}</span>
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="pt-2.5 border-t border-[#E1E5DC] space-y-2">
                      <p className="text-xs text-[#2B372E] leading-relaxed">
                        {item.coachingNote}
                      </p>
                      {item.matchExamples && item.matchExamples.length > 0 && (
                        <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                          <span className="font-sans font-semibold text-[#4D7C0F] mr-1.5">
                            사례
                          </span>
                          {item.matchExamples.join(' · ')}
                        </p>
                      )}
                      {item.actionSteps && item.actionSteps.length > 0 && (
                        <ul className="space-y-1.5 text-xs text-[#2B372E]">
                          {item.actionSteps.map((step, sIdx) => (
                            <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                              <span className="font-mono tabular-nums text-[11px] font-bold text-[#4D7C0F] shrink-0 mt-0.5">
                                0{sIdx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Weaknesses */}
        <div className="rp-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E1E5DC]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FFE4E6] text-[#E11D48] flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#121A14]">
                  최우선 교정 약점 ({activeWeaknesses.length})
                </h3>
                <p className="text-[11px] text-[#5A665C]">승률을 가장 크게 깎아먹는 반복 패턴</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToCoach}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A665C] hover:text-[#E11D48] cursor-pointer"
            >
              <span>AI 감독실</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {activeWeaknesses.map((item) => {
              const isOpen = Boolean(expandedCardKeys[item.key]);
              return (
                <div
                  key={item.key}
                  className="rp-card-subtle p-4 space-y-2.5 transition-colors hover:border-[#C8D0BF]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] font-semibold text-[11px]">
                          {item.category}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
                          {item.evidence}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#121A14] leading-snug">
                        {item.title}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCardDetail(item.key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5A665C] hover:text-[#121A14] bg-white border border-[#E1E5DC] rounded-full shrink-0 cursor-pointer"
                    >
                      <span>{isOpen ? '접기' : '상세'}</span>
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="pt-2.5 border-t border-[#E1E5DC] space-y-2">
                      <p className="text-xs text-[#2B372E] leading-relaxed">
                        {item.coachingNote}
                      </p>
                      {item.matchExamples && item.matchExamples.length > 0 && (
                        <p className="text-[11px] font-mono tabular-nums text-[#B45309]">
                          <span className="font-sans font-semibold text-[#5A665C] mr-1.5">
                            사례
                          </span>
                          {item.matchExamples.join(' · ')}
                        </p>
                      )}
                      {item.actionSteps && item.actionSteps.length > 0 && (
                        <ul className="space-y-1.5 text-xs text-[#2B372E]">
                          {item.actionSteps.map((step, sIdx) => (
                            <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                              <span className="font-mono tabular-nums text-[11px] font-bold text-[#E11D48] shrink-0 mt-0.5">
                                0{sIdx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === L2: GAME-FLOW GROUNDED NEXT-GAME RECOMMENDATIONS (NO CHECKLIST) === */}
      <section className="rp-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E1E5DC]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#132118] text-[#84CC16] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#121A14]">
                경기 흐름 기반 다음 판 추천 가이드
              </h3>
              <p className="text-[11px] text-[#5A665C]">
                위 5단계 진단에서 보완 우선순위가 높은 구간을 기준으로 바로 실행할 보이스 콜과 행동을 추천합니다
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {aiVoiceRecommendations.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-full bg-[#F2F4F0] border border-[#E1E5DC]">
                <button
                  type="button"
                  onClick={() => setRecSource('flow')}
                  className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    recSource === 'flow'
                      ? 'bg-[#132118] text-[#F7FAF7]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  5단계 흐름 추천
                </button>
                <button
                  type="button"
                  onClick={() => setRecSource('ai')}
                  className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    recSource === 'ai'
                      ? 'bg-[#132118] text-[#F7FAF7]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  AI 감독 제안
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onGoToCoach}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A665C] hover:text-[#4D7C0F] cursor-pointer whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI 감독실</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recSource === 'ai' && aiVoiceRecommendations.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            {aiVoiceRecommendations.map((rec, idx) => (
              <div
                key={rec.key}
                className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-mono font-bold text-[#3F6212] bg-[#ECFCCB] px-2 py-0.5 rounded-full text-[11px]">
                      0{idx + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3] text-[#A16207] font-semibold text-[11px]">
                      {rec.timingTag}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#E1E5DC] text-[#5A665C] font-mono text-[11px]">
                      {rec.currentVsGoal}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-[#121A14] leading-snug">
                    {rec.title}
                  </h4>

                  <div className="bg-white border border-[#E1E5DC] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#121A14] leading-relaxed">
                    “{rec.voiceScript}”
                  </div>
                </div>

                <p className="text-[11px] text-[#5A665C] leading-relaxed pt-2 border-t border-[#E1E5DC]">
                  {rec.whyNow}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            {flowDiagnosis.recommendations.map((rec, idx) => (
              <div
                key={rec.key}
                className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-mono font-bold text-[#3F6212] bg-[#ECFCCB] px-2 py-0.5 rounded-full text-[11px]">
                      TOP {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedStageId(rec.stageId)}
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-bold cursor-pointer ${flowStatusBadgeClass(
                        rec.stageStatus
                      )}`}
                    >
                      0{rec.stageOrder} {rec.stageTitle} · {rec.stageStatusLabel}
                    </button>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#E1E5DC] text-[#5A665C] text-[11px] font-medium">
                      {rec.timingTag}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-[#121A14] leading-snug">
                      {rec.title}
                    </h4>
                    <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                      {rec.currentVsGoal}
                    </p>
                  </div>

                  <div className="bg-white border border-[#E1E5DC] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#121A14] leading-relaxed">
                    “{rec.voiceScript}”
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#E1E5DC] space-y-2">
                  <p className="text-[11px] text-[#5A665C] leading-relaxed">
                    {rec.whyNow}
                  </p>
                  <ul className="space-y-1 text-xs text-[#2B372E]">
                    {rec.actionSteps.map((step, sIdx) => (
                      <li key={sIdx} className="flex items-start gap-1.5 leading-relaxed">
                        <span className="font-mono text-[10px] font-bold text-[#4D7C0F] shrink-0 mt-0.5">
                          0{sIdx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
