import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Compass,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Target,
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
import { computeKpiCrossDiagnosis } from '../lib/kpiCrossDiagnosis';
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
  onGoToKpiDiagnosis: () => void;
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
  onGoToKpiDiagnosis,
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

  const kpiSnapshot = useMemo(
    () =>
      computeKpiCrossDiagnosis(matches, roster, {
        targetScope: 'TEAM',
        horizon,
      }),
    [matches, roster, horizon]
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

  // Strengths/weaknesses are shown only when the AI coach report provides them.
  // The rule-based fallback overlapped heavily with the 5-stage game-flow diagnosis.
  const activeStrengths = useMemo(() => {
    if (!aiTeam?.strengths || aiTeam.strengths.length === 0) return [];
    return aiTeam.strengths.map((s, idx) => ({
      key: `ai_team_str_${idx}`,
      category: s.category,
      title: s.title,
      evidence: s.evidence,
      coachingNote: s.detail,
      actionSteps: s.actionSteps,
      matchExamples: s.matchExamples,
    }));
  }, [aiTeam]);

  const activeWeaknesses = useMemo(() => {
    if (!aiTeam?.weaknesses || aiTeam.weaknesses.length === 0) return [];
    return aiTeam.weaknesses.map((w, idx) => ({
      key: `ai_team_weak_${idx}`,
      category: w.category,
      title: w.title,
      evidence: w.evidence,
      coachingNote: w.detail,
      actionSteps: w.actionSteps,
      matchExamples: w.matchExamples,
    }));
  }, [aiTeam]);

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

  const visibleStripMatches = briefing.recentMatches.slice(0, 5);
  const latestMatchId = visibleStripMatches[0]?.matchId || matches[0]?.matchId || '';

  // Micro-visualization helpers (4 Win Pillars)
  const winRingCircumference = 2 * Math.PI * 16;
  const winRingDash = Math.max(0, Math.min(100, briefing.winRate)) / 100 * winRingCircumference;
  const pillarThreePlusRate = briefing.fourPillarThreePlusRate ?? 0;

  return (
    <div className="space-y-6">
      {/* === L1: CONTROL TOWER ASYMMETRIC BENTO (8-col Light Pulse + 4-col Deep Forest AI Anchor) === */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left 8 Cols: Horizon Controls + 3 Pulse KPIs + Recent 5 Match Strip */}
        <div className="xl:col-span-8 rp-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          {/* Top Controls Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-bold tracking-wide px-2.5 py-1 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                TEAM TELEMETRY · DUAL-AXIS KPI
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

          {/* 3 Pulse KPIs: Win Rate & 4-Pillar Fulfillment + Strongest / Weakest Game-Flow Stage */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* KPI 01: Win Rate & 4-Pillar 3+ Fulfillment Rate */}
            <div className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span className="font-mono text-[11px] text-[#4D7C0F] mr-1.5">01</span>
                    {horizon === 'recent5' ? '최근 성적 · 4대 기둥' : '누적 성적 · 4대 기둥'}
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
                  기둥 3개↑{' '}
                  <strong className={pillarThreePlusRate >= 50 ? 'text-[#3F6212]' : 'text-[#BE123C]'}>
                    {pillarThreePlusRate}%
                  </strong>
                  {horizon === 'recent5' && briefing.totalFlexMatchCount > briefing.analyzedMatchCount
                    ? ` · 전체比 ${formatSigned(briefing.winRateDeltaFromAll, 1)}%p`
                    : ''}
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

            {/* KPI 02: Strongest Game-Flow Stage */}
            {flowDiagnosis.strongestStage && (
              <button
                type="button"
                onClick={() => setSelectedStageId(flowDiagnosis.strongestStage!.id)}
                className="text-left rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#BEF264] transition-colors cursor-pointer"
              >
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span
                      className={`font-mono text-[11px] mr-1.5 ${flowStatusAccentColor(
                        flowDiagnosis.strongestStage.status
                      )}`}
                    >
                      02
                    </span>
                    {flowDiagnosis.strongestStage.status === 'good'
                      ? '가장 잘하는 단계'
                      : flowDiagnosis.strongestStage.status === 'warn'
                        ? '상대적 안정 단계'
                        : '상대적 양호 단계 (전반 보완)'}
                  </p>
                  <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                    {flowDiagnosis.strongestStage.title}
                  </p>
                  <p
                    className={`text-xs font-mono tabular-nums font-bold ${flowStatusAccentColor(
                      flowDiagnosis.strongestStage.status
                    )}`}
                  >
                    {flowDiagnosis.strongestStage.primaryLabel}{' '}
                    {flowDiagnosis.strongestStage.primaryValue}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                  <span className="text-[#5A665C] truncate">
                    0{flowDiagnosis.strongestStage.order} · {flowDiagnosis.strongestStage.phaseLabel}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${flowStatusBadgeClass(
                      flowDiagnosis.strongestStage.status
                    )}`}
                  >
                    {flowDiagnosis.strongestStage.statusLabel}
                  </span>
                </div>
              </button>
            )}

            {/* KPI 03: Weakest Game-Flow Stage */}
            {flowDiagnosis.weakestStage && (
              <button
                type="button"
                onClick={() => setSelectedStageId(flowDiagnosis.weakestStage!.id)}
                className="text-left rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#FECDD3] transition-colors cursor-pointer"
              >
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#5A665C]">
                    <span
                      className={`font-mono text-[11px] mr-1.5 ${flowStatusAccentColor(
                        flowDiagnosis.weakestStage.status
                      )}`}
                    >
                      03
                    </span>
                    {flowDiagnosis.weakestStage.status === 'good'
                      ? '다음으로 다듬을 단계'
                      : '가장 보완이 필요한 단계'}
                  </p>
                  <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                    {flowDiagnosis.weakestStage.title}
                  </p>
                  <p
                    className={`text-xs font-mono tabular-nums font-bold ${flowStatusAccentColor(
                      flowDiagnosis.weakestStage.status
                    )}`}
                  >
                    {flowDiagnosis.weakestStage.primaryLabel}{' '}
                    {flowDiagnosis.weakestStage.primaryValue}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                  <span className="text-[#5A665C] truncate">
                    0{flowDiagnosis.weakestStage.order} · {flowDiagnosis.weakestStage.phaseLabel}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${flowStatusBadgeClass(
                      flowDiagnosis.weakestStage.status
                    )}`}
                  >
                    {flowDiagnosis.weakestStage.statusLabel}
                  </span>
                </div>
              </button>
            )}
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
                const pillarPass = m.fourPillarPassCount;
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
                      {pillarPass !== undefined ? (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${
                            pillarPass >= 3
                              ? 'bg-[#ECFCCB] text-[#3F6212]'
                              : pillarPass === 2
                                ? 'bg-[#FEF9C3] text-[#A16207]'
                                : 'bg-[#FFE4E6] text-[#BE123C]'
                          }`}
                        >
                          기둥 {pillarPass}/4
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono tabular-nums text-[#5A665C] whitespace-nowrap shrink-0">
                          {formatMinSec(m.gameDurationSec)}
                        </span>
                      )}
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

      {/* === L1.25: COMPACT 2-AXIS TEAM KPI SUMMARY STRIP (Links to Full KPI Cross-Diagnosis) === */}
      {kpiSnapshot.matchCount > 0 && (
        <section className="rp-card px-5 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
            {/* Two non-blended 100pt KPI scores */}
            <div className="flex items-center gap-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#132118] text-[#84CC16] flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <div className="font-mono tabular-nums">
                  <p className="text-[11px] font-sans font-semibold text-[#5A665C]">
                    팀 운영 KPI
                  </p>
                  <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                    {kpiSnapshot.teamScore100.totalScore}
                    <span className="text-xs font-semibold text-[#5A665C] ml-0.5">점</span>{' '}
                    <span className="text-xs font-bold text-[#3F6212]">
                      ({kpiSnapshot.teamScore100.grade})
                    </span>
                  </p>
                </div>
              </div>

              <span className="text-[#C8D0BF] font-mono text-sm" aria-hidden="true">
                ×
              </span>

              <div className="font-mono tabular-nums">
                <p className="text-[11px] font-sans font-semibold text-[#5A665C]">
                  개인 토탈 (3계층)
                </p>
                <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                  {kpiSnapshot.individualThreeLayer?.totalScore ??
                    kpiSnapshot.individualSummary.scorePct}
                  <span className="text-xs font-semibold text-[#5A665C] ml-0.5">점</span>
                  {kpiSnapshot.individualThreeLayer && (
                    <span className="text-xs font-bold text-[#3F6212] ml-1">
                      ({kpiSnapshot.individualThreeLayer.grade})
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Divider & 1-line Cross-Diagnosis Verdict + Top #1 Action */}
            <div className="sm:pl-4 sm:border-l sm:border-[#E1E5DC] min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-[#3F6212]">
                  {kpiSnapshot.crossDiagnosis.patternTag}
                </span>
                <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#5A665C]">
                  팀 충족 {kpiSnapshot.teamSummary.pass}/5 · 개인 충족{' '}
                  {kpiSnapshot.individualSummary.pass}/5
                </span>
              </div>
              <p className="text-xs text-[#2B372E] truncate">
                최우선 개선:{' '}
                <strong className="text-[#121A14]">
                  {kpiSnapshot.topActions[0]?.title || '핵심 KPI 기준 충족 유지'}
                </strong>
              </p>
            </div>
          </div>

          {/* Direct Links */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToPrinciples}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F8F5] hover:bg-[#ECFCCB] text-[#5A665C] hover:text-[#121A14] border border-[#E1E5DC] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>승리 기준</span>
            </button>
            <button
              type="button"
              onClick={onGoToKpiDiagnosis}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>팀 KPI 차트 · 교차 진단</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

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

      {/* === AI-ONLY: CORE STRENGTHS vs WEAKNESSES (fallback is covered by 5-stage flow diagnosis) === */}
      {(activeStrengths.length > 0 || activeWeaknesses.length > 0) && (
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
      )}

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
