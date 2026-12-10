import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Compass,
  Flame,
  MessageSquare,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  computeTeamCoachingBriefing,
  DIFFICULTY_LABELS,
  formatSigned,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import {
  ActionItem,
  AiCoachReport,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  ROLE_LABELS,
  RosterMember,
  TeamCoachingHorizon,
  TeamVoiceCallPromise,
} from '../types/analytics';

interface OverviewViewProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  aiReport: AiCoachReport | null;
  generatingAiReport: boolean;
  onRefreshAiReport: () => Promise<void>;
  onAddTeamPromise: (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
  onCreateCustomAction: (payload: {
    title: string;
    targetScope: string;
    targetName: string;
    difficulty: DifficultyLevel;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
  onToggleAction: (actionId: string, nextStatus: 'open' | 'done') => Promise<void>;
  onDeleteAction: (actionId: string) => Promise<void>;
  onInspectMatch: (matchId: string) => void;
  onGoToSync: () => void;
  onGoToCoach: () => void;
}

type DetailTab = 'asymmetry' | 'gameState' | 'phases' | 'winLoss';

function formatShortDate(ts: number): string {
  return formatKstDateTime(ts);
}

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}분`;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  matches,
  roster,
  actions,
  aiReport,
  generatingAiReport,
  onRefreshAiReport,
  onAddTeamPromise,
  onCreateCustomAction,
  onToggleAction,
  onDeleteAction,
  onInspectMatch,
  onGoToSync,
  onGoToCoach,
}) => {
  const [horizon, setHorizon] = useState<TeamCoachingHorizon>('recent5');
  const [detailTab, setDetailTab] = useState<DetailTab>('asymmetry');
  const [pinningKey, setPinningKey] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDifficulty, setCustomDifficulty] = useState<DifficultyLevel>('easy');
  const [customGoal, setCustomGoal] = useState('');
  const [customHow, setCustomHow] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const briefing = useMemo(
    () => computeTeamCoachingBriefing(matches, roster, horizon),
    [matches, roster, horizon]
  );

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

  const activeVoicePromises: TeamVoiceCallPromise[] = useMemo(() => {
    if (aiTeam?.voiceCallPromises && aiTeam.voiceCallPromises.length > 0) {
      return aiTeam.voiceCallPromises.map((v, idx) => ({
        key: `ai_voice_${idx}`,
        timingTag: v.timingTag,
        title: v.title,
        voiceScript: v.voiceScript,
        whyNow: v.whyNow,
        currentValue: `AI 감독 진단 (${aiReport?.matchCount || briefing.analyzedMatchCount}경기)`,
        goalValue: v.goalValue,
        metricKey: idx === 0 ? 'objective_vision_60s' : 'lead_conversion_throw',
        difficulty: v.difficulty,
      }));
    }
    return briefing.voiceCallPromises;
  }, [aiTeam, aiReport?.matchCount, briefing.analyzedMatchCount, briefing.voiceCallPromises]);

  const teamActions = useMemo(
    () => actions.filter((a) => a.targetScope === 'TEAM'),
    [actions]
  );
  const completedTeamCount = teamActions.filter((a) => a.status === 'done').length;
  const pinnedTeamTitles = useMemo(
    () => new Set(teamActions.map((a) => a.title.trim())),
    [teamActions]
  );

  const handlePinVoicePromise = async (promise: TeamVoiceCallPromise) => {
    setPinningKey(promise.key);
    try {
      await onAddTeamPromise({
        metricKey: promise.metricKey,
        difficulty: promise.difficulty,
        title: promise.title,
        currentValue: promise.currentValue,
        goalValue: promise.goalValue,
        howToExecute: `${promise.timingTag} · ${promise.voiceScript}`,
      });
    } finally {
      setPinningKey(null);
    }
  };

  const handleSubmitCustomTeamPromise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    setSavingCustom(true);
    try {
      await onCreateCustomAction({
        title: customTitle.trim(),
        targetScope: 'TEAM',
        targetName: '팀 전체',
        difficulty: customDifficulty,
        goalValue: customGoal.trim() || '다음 3경기 연속 실행',
        howToExecute:
          customHow.trim() || '픽창 및 경기 시작 전 팀 보이스로 함께 확인 후 실행',
      });
      setCustomTitle('');
      setCustomGoal('');
      setCustomHow('');
      setShowCustomForm(false);
    } finally {
      setSavingCustom(false);
    }
  };

  if (briefing.analyzedMatchCount === 0) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center space-y-5 max-w-2xl mx-auto mt-8">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-100">
            저장된 자유랭크 5:5 경기가 아직 없습니다
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            6명 중 3인 이상 함께한 실제 자유랭크 5:5 경기를 Riot API에서 동기화하면 5분 팀 핵심 브리핑과 최근 1경기 집중 리포트가 바로 생성됩니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToSync}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#3B82F6] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Riot API 경기 동기화
          </button>
        </div>
      </div>
    );
  }

  const { asymmetry, gameState, phases, voiceCallPromises, winLossAnalysis } = briefing;
  const visibleStripMatches = briefing.recentMatches.slice(0, 5);

  const DETAIL_TABS: Array<{ id: DetailTab; label: string }> = [
    { id: 'asymmetry', label: '강·약사이드 운영' },
    { id: 'gameState', label: '유리/불리 구도 코칭' },
    { id: 'phases', label: '시간대별 호흡 (초·중·후반)' },
    { id: 'winLoss', label: '승/패 팀 공통 패턴' },
  ];

  return (
    <div className="space-y-6">
      {/* === TOP 5-MINUTE CORE BRIEFING (Always visible, scannable in ~5 mins) === */}

      {/* 1. Hero Briefing + Horizon Switcher + 4 Pulse KPIs + Recent 5 Match Strip */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 max-w-4xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-[#3B82F6] font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                {isAiBacked && aiReport
                  ? `AI 수석 감독 5분 브리핑 (${aiReport.matchCount}경기 분석)`
                  : '5분 팀 핵심 브리핑'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {horizon === 'recent5'
                  ? `지표 기준: 최근 ${briefing.analyzedMatchCount}경기`
                  : `지표 기준: 누적 ${briefing.analyzedMatchCount}경기`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">최우선 교정축: {activeGrowthDirectionTag}</span>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-slate-50 leading-snug tracking-tight">
              {activeBannerTitle}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {activeBannerSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
            <div className="flex items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md">
              <button
                type="button"
                onClick={() => setHorizon('recent5')}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  horizon === 'recent5'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                최근 5경기
              </button>
              <button
                type="button"
                onClick={() => setHorizon('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  horizon === 'all'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                전체 ({briefing.totalFlexMatchCount}판)
              </button>
            </div>
            <button
              type="button"
              disabled={generatingAiReport}
              onClick={onRefreshAiReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#0B111A] hover:bg-[#192436] text-slate-200 border border-[#243245] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {generatingAiReport ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#E6C577]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#E6C577]" />
              )}
              <span>{generatingAiReport ? 'AI 분석 중...' : 'AI 브리핑 갱신'}</span>
            </button>
            <button
              type="button"
              onClick={onGoToCoach}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#0D141F] hover:bg-[#192436] text-[#E6C577] border border-[#2C3E57] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI 감독실</span>
            </button>
          </div>
        </div>

        {/* 4 Flat Team Pulse Indicators */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md px-4 py-3 space-y-1">
            <p className="text-[11px] font-medium text-slate-400">
              {horizon === 'recent5' ? '최근 팀 성적' : '누적 팀 성적'}
            </p>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-slate-50 font-mono tabular-nums">
                {briefing.winRate}%
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                {briefing.wins}승 {briefing.losses}패
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              {horizon === 'recent5' && briefing.totalFlexMatchCount > briefing.analyzedMatchCount
                ? `전체(${briefing.overallWinRate}%) 대비 ${formatSigned(briefing.winRateDeltaFromAll, 1)}%p`
                : `자유랭크 5:5 기준`}
            </p>
          </div>

          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md px-4 py-3 space-y-1">
            <p className="text-[11px] font-medium text-slate-400">15분 팀 골드 · 라인 편차</p>
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`text-xl font-bold font-mono tabular-nums ${
                  briefing.avgGoldDiff15 >= 0 ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {formatSigned(briefing.avgGoldDiff15)}G
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                편차 {asymmetry.avgLaneSpread15}G
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              비대칭 {asymmetry.asymmetricMatchCount}/{asymmetry.totalAnalyzedCount}경기
            </p>
          </div>

          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md px-4 py-3 space-y-1">
            <p className="text-[11px] font-medium text-slate-400">오브젝트 60초 전 시야 · 확보</p>
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`text-xl font-bold font-mono tabular-nums ${
                  briefing.objectiveVisionRate >= 60 ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {briefing.objectiveVisionRate}%
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                확보 {briefing.objectiveSecureRate}%
              </span>
            </div>
            <p className="text-[11px] text-slate-500">1분 전 선시야 선점률</p>
          </div>

          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md px-4 py-3 space-y-1">
            <p className="text-[11px] font-medium text-slate-400">킬 직결 유효 딜 · 가치 데스</p>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-slate-50 font-mono tabular-nums">
                {briefing.teamEffectiveDmgRatio}%
              </span>
              <span className="text-xs font-mono tabular-nums text-emerald-400">
                가치데스 {briefing.teamValueDeathRate}%
              </span>
            </div>
            <p className="text-[11px] text-slate-500">실제 킬·오브젝트 전환 비중</p>
          </div>
        </div>

        {/* Clickable Recent 5 Match Strip */}
        <div className="pt-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">
              최근 5경기 스냅샷 (클릭하면 해당 1경기 집중 리포트로 이동)
            </p>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              최신 {visibleStripMatches.length}경기
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {visibleStripMatches.map((m, idx) => (
              <button
                key={m.matchId}
                type="button"
                onClick={() => onInspectMatch(m.matchId)}
                className="text-left bg-[#0D141F] hover:bg-[#152033] border border-[#1E293B] hover:border-[#334155] rounded-md p-3 transition-colors space-y-1.5 cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                    <span
                      className={`font-bold ${
                        m.win ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.win ? '승리' : '패배'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400">
                      #{idx + 1} ({formatShortDate(m.gameCreation)})
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-200 transition-colors shrink-0" />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span
                    className={
                      m.goldDiff15 >= 0 ? 'text-emerald-400' : 'text-amber-300'
                    }
                  >
                    15분 {formatSigned(m.goldDiff15)}G
                  </span>
                  <span className="text-slate-500">{formatMinSec(m.gameDurationSec)}</span>
                </div>

                <p className="text-[11px] text-slate-400 truncate">
                  {m.strongRole && m.weakRole
                    ? `강 ${ROLE_LABELS[m.strongRole]} ${formatSigned(m.strongGold15)} · 약 ${ROLE_LABELS[m.weakRole]} ${formatSigned(m.weakGold15)}`
                    : m.compTag}
                </p>
                <p className="text-[11px] text-slate-300 line-clamp-1">
                  {m.oneLineSummary}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Team Strengths (잘한 점) vs Clear Must-Fix Weaknesses (반드시 고칠 점) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  팀이 유지해야 할 핵심 강점
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  데이터로 입증된 우리 팀의 확실한 무기
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
              강점 {activeStrengths.length}
            </span>
          </div>

          <div className="space-y-3">
            {activeStrengths.map((item) => (
              <div
                key={item.key}
                className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-400">
                    {item.category}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {item.evidence}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-100 leading-snug">
                  {item.title}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {item.coachingNote}
                </p>
                {item.matchExamples && item.matchExamples.length > 0 && (
                  <p className="text-[11px] font-mono tabular-nums text-slate-400">
                    <span className="font-sans text-slate-500 mr-1.5">실제 사례:</span>
                    {item.matchExamples.join(' · ')}
                  </p>
                )}
                {item.actionSteps && item.actionSteps.length > 0 && (
                  <ul className="pt-2 border-t border-[#1E293B]/70 space-y-1 text-xs text-slate-300">
                    {item.actionSteps.map((step, sIdx) => (
                      <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                        <span className="font-mono tabular-nums text-[11px] text-emerald-400 shrink-0 mt-0.5">
                          0{sIdx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-rose-400 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  반드시 고쳐야 할 팀 핵심 약점
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  다음 판 승률을 가장 직접적으로 깎고 있는 운영 구멍
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-rose-400 whitespace-nowrap shrink-0">
              교정 {activeWeaknesses.length}
            </span>
          </div>

          <div className="space-y-3">
            {activeWeaknesses.map((item) => (
              <div
                key={item.key}
                className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-rose-400">
                    {item.category}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {item.evidence}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-100 leading-snug">
                  {item.title}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {item.coachingNote}
                </p>
                {item.matchExamples && item.matchExamples.length > 0 && (
                  <p className="text-[11px] font-mono tabular-nums text-amber-300/90">
                    <span className="font-sans text-slate-500 mr-1.5">발생 사례:</span>
                    {item.matchExamples.join(' · ')}
                  </p>
                )}
                {item.actionSteps && item.actionSteps.length > 0 && (
                  <ul className="pt-2 border-t border-[#1E293B]/70 space-y-1 text-xs text-slate-200">
                    {item.actionSteps.map((step, sIdx) => (
                      <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                        <span className="font-mono tabular-nums text-[11px] text-rose-400 shrink-0 mt-0.5">
                          0{sIdx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Next-Game 3 Voice-Call Promises + Live Shared Team Checklist */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#3B82F6] shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  다음 판 인게임 팀 보이스 콜 약속 3가지
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  큐 시작 전 딱 3마디만 맞추고 들어가면 승률이 가장 빠르게 달라지는 약속
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
              원클릭 체크리스트 연동
            </span>
          </div>

          <div className="space-y-3">
            {activeVoicePromises.map((promise, idx) => {
              const isPinned = pinnedTeamTitles.has(promise.title.trim());
              return (
                <div
                  key={promise.key}
                  className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono font-bold text-[#3B82F6]">
                          약속 0{idx + 1}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-amber-300 font-medium">
                          {promise.timingTag}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">
                          {DIFFICULTY_LABELS[promise.difficulty]}
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-100 leading-snug">
                        {promise.title}
                      </h4>
                    </div>

                    <button
                      type="button"
                      disabled={isPinned || pinningKey === promise.key}
                      onClick={() => handlePinVoicePromise(promise)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isPinned
                          ? 'bg-[#192436] text-emerald-400 border border-[#1E293B] cursor-default'
                          : 'bg-[#2563EB] hover:bg-[#3B82F6] text-white'
                      }`}
                    >
                      {isPinned
                        ? '체크리스트 등록됨'
                        : pinningKey === promise.key
                          ? '등록 중...'
                          : '체크리스트에 추가'}
                    </button>
                  </div>

                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3.5 py-2.5 text-xs font-medium text-slate-100 leading-relaxed">
                    {promise.voiceScript}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-400">{promise.whyNow}</span>
                    <span className="font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      현재 {promise.currentValue} →{' '}
                      <strong className="text-emerald-400 font-semibold">
                        {promise.goalValue}
                      </strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Shared Team Checklist */}
        <div className="xl:col-span-5 bg-[#111926] border border-[#1E293B] rounded-lg p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                팀 공유 약속 체크리스트
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                완료 {completedTeamCount} / {teamActions.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#334155] hover:border-slate-400 text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>직접 추가</span>
            </button>
          </div>

          {showCustomForm && (
            <form
              onSubmit={handleSubmitCustomTeamPromise}
              className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 space-y-2.5"
            >
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="예: 첫 유충 40초 전 미드·탑 라인 먼저 밀기"
                className="w-full px-3 py-2 text-xs bg-[#0B111A] border border-[#334155] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={customDifficulty}
                  onChange={(e) => setCustomDifficulty(e.target.value as DifficultyLevel)}
                  className="px-2.5 py-1.5 text-xs bg-[#0B111A] border border-[#334155] rounded-md text-slate-200 focus:outline-none focus:border-[#3B82F6]"
                >
                  <option value="easy">1단계 · 바로 실행</option>
                  <option value="medium">2단계 · 습관 교정</option>
                  <option value="hard">3단계 · 팀 운영</option>
                </select>
                <input
                  type="text"
                  value={customGoal}
                  onChange={(e) => setCustomGoal(e.target.value)}
                  placeholder="목표 (예: 3경기 연속)"
                  className="px-2.5 py-1.5 text-xs bg-[#0B111A] border border-[#334155] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
                />
              </div>
              <input
                type="text"
                value={customHow}
                onChange={(e) => setCustomHow(e.target.value)}
                placeholder="인게임 보이스 콜 문구 또는 실행 방법"
                className="w-full px-3 py-1.5 text-xs bg-[#0B111A] border border-[#334155] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={savingCustom}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#3B82F6] text-white cursor-pointer disabled:opacity-50"
                >
                  {savingCustom ? '저장 중...' : '약속 저장'}
                </button>
              </div>
            </form>
          )}

          {teamActions.length === 0 ? (
            <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-6 text-center space-y-1.5 my-auto">
              <p className="text-xs font-medium text-slate-300">
                아직 등록된 팀 약속이 없습니다
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                왼쪽 보이스 콜 약속에서 &apos;체크리스트에 추가&apos;를 눌러 다음 판 팀 목표로 고정해 보세요.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-[380px] pr-0.5">
              {teamActions.map((act) => {
                const done = act.status === 'done';
                return (
                  <div
                    key={act.id}
                    className={`bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 flex items-start gap-3 ${
                      done ? 'opacity-65' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleAction(act.id, done ? 'open' : 'done')}
                      aria-label={done ? '미완료로 변경' : '완료 표시'}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        done
                          ? 'bg-emerald-500 border-emerald-500 text-[#0B111A]'
                          : 'border-slate-500 hover:border-[#3B82F6]'
                      }`}
                    >
                      {done && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <p
                        className={`text-xs font-semibold leading-snug ${
                          done ? 'line-through text-slate-400' : 'text-slate-100'
                        }`}
                      >
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {act.howToExecute}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        목표 {act.goalValue} · {DIFFICULTY_LABELS[act.difficulty]}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteAction(act.id)}
                      aria-label="삭제"
                      className="p-1 text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* === BOTTOM DEEP-DIVE SWITCHABLE TABS (Compressed for 5-Min Reading) === */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1E293B] bg-[#0D141F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              세부 팀 운영 분석 (필요한 관점만 선택해 열람)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              상단 5분 핵심 브리핑 이후 깊게 보고 싶은 운영 항목만 탭으로 확인하세요.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md overflow-x-auto">
            {DETAIL_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDetailTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  detailTab === t.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5">
          {/* Tab 1: Asymmetry (Strong-Side vs Weak-Side) */}
          {detailTab === 'asymmetry' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#3B82F6] shrink-0" />
                      <span className="text-xs font-semibold text-slate-200">
                        약사이드 버티기 &amp; 연쇄 손실 방어
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#3B82F6] font-semibold">
                      안정도 {asymmetry.weakSideResilienceScore}/100
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#1E293B] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#3B82F6]"
                      style={{ width: `${asymmetry.weakSideResilienceScore}%` }}
                    />
                  </div>
                  <p className="text-sm font-semibold text-slate-100 leading-snug">
                    {asymmetry.weakSideHeadline}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {asymmetry.weakSideCoaching}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400">
                    <span>열세 라인 표본 {asymmetry.weakSideMatchCount}판</span>
                    <span>·</span>
                    <span>약사이드 고립 데스 {asymmetry.weakSideAvgIsolatedDeaths}회/판</span>
                    <span>·</span>
                    <span>가치 데스 {asymmetry.weakSideValueDeathRate}%</span>
                  </div>
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2 text-xs text-slate-200">
                    <span className="text-[11px] text-[#3B82F6] font-semibold mr-2">추천 팀 콜</span>
                    {asymmetry.weakSideVoiceCue}
                  </div>
                </div>

                <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-slate-200">
                        강사이드 우위 → 오브젝트 스노우볼 전환
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-emerald-400 font-semibold">
                      전환력 {asymmetry.strongSideConversionScore}/100
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#1E293B] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${asymmetry.strongSideConversionScore}%` }}
                    />
                  </div>
                  <p className="text-sm font-semibold text-slate-100 leading-snug">
                    {asymmetry.strongSideHeadline}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {asymmetry.strongSideCoaching}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400">
                    <span>우세 라인 표본 {asymmetry.strongSideMatchCount}판</span>
                    <span>·</span>
                    <span>60초 전 시야 {asymmetry.strongSideObjVisionRate}%</span>
                    <span>·</span>
                    <span>오브젝트 확보 {asymmetry.strongSideObjSecureRate}%</span>
                  </div>
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2 text-xs text-slate-200">
                    <span className="text-[11px] text-emerald-400 font-semibold mr-2">추천 팀 콜</span>
                    {asymmetry.strongSideVoiceCue}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-400">
                  경기별 15분 강사이드 vs 약사이드 격차
                </p>
                {asymmetry.matchSnapshots.slice(0, 5).map((snap, i) => {
                  const strongBarPct = Math.min(100, Math.max(8, Math.round((Math.max(0, snap.strongGold15) / 2200) * 100)));
                  const weakBarPct = Math.min(100, Math.max(8, Math.round((Math.abs(Math.min(0, snap.weakGold15)) / 2200) * 100)));
                  return (
                    <button
                      key={snap.matchId}
                      type="button"
                      onClick={() => onInspectMatch(snap.matchId)}
                      className="w-full text-left bg-[#0D141F] hover:bg-[#141E2E] border border-[#1E293B] rounded-md px-3.5 py-2.5 transition-colors cursor-pointer"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-2.5 text-xs">
                        <div className="md:col-span-3 flex items-center gap-2 font-mono tabular-nums">
                          <span className={`font-semibold ${snap.win ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {snap.win ? '승' : '패'}
                          </span>
                          <span className="text-slate-400">
                            #{i + 1} · {formatShortDate(snap.gameCreation)}
                          </span>
                          {snap.isAsymmetric && <span className="text-[11px] text-amber-300">비대칭</span>}
                        </div>
                        <div className="md:col-span-6 grid grid-cols-2 gap-3 items-center">
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-[11px] font-mono tabular-nums text-amber-300 whitespace-nowrap">
                              {snap.weakRole ? ROLE_LABELS[snap.weakRole] : '-'} {formatSigned(snap.weakGold15)}G
                            </span>
                            <div className="w-24 h-2 bg-[#1E293B] rounded-sm flex justify-end overflow-hidden shrink-0">
                              <div className="h-full bg-amber-500/80" style={{ width: `${weakBarPct}%` }} />
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-[#1E293B] rounded-sm overflow-hidden shrink-0">
                              <div className="h-full bg-emerald-500/85" style={{ width: `${strongBarPct}%` }} />
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                              {snap.strongRole ? ROLE_LABELS[snap.strongRole] : '-'} {formatSigned(snap.strongGold15)}G
                            </span>
                          </div>
                        </div>
                        <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                          <span>편차 {snap.laneSpread15}G</span>
                          <span>·</span>
                          <span>오브젝트 {snap.objectiveSecureRate}%</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 2: Ahead vs Behind Game-State Coaching */}
          {detailTab === 'gameState' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#1E293B]">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-400">
                      초반 유리·동등 구도 (15분 ≥ 0G)
                    </p>
                    <h4 className="text-sm font-semibold text-slate-100 mt-1">
                      유리한 판 굳히기 코칭
                    </h4>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p className="text-base font-bold text-slate-50">
                      {gameState.aheadCount > 0 ? `${gameState.aheadWinRate}%` : '-'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {gameState.aheadCount}판 중 {gameState.aheadWins}승
                    </p>
                  </div>
                </div>
                <p className="text-sm font-semibold text-slate-100">{gameState.aheadHeadline}</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2">
                    <p className="text-[11px] text-slate-500">오브젝트 확보</p>
                    <p className="font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                      {gameState.aheadCount > 0 ? `${gameState.aheadObjSecureRate}%` : '-'}
                    </p>
                  </div>
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2">
                    <p className="text-[11px] text-slate-500">오브젝트 직전 데스</p>
                    <p className="font-mono tabular-nums font-semibold text-amber-300 mt-0.5">
                      {gameState.aheadCount > 0 ? `${gameState.aheadAvgPreObjDeaths}회` : '-'}
                    </p>
                  </div>
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2">
                    <p className="text-[11px] text-slate-500">역전 분기점</p>
                    <p className={`font-mono tabular-nums font-semibold mt-0.5 ${gameState.aheadThrowCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {gameState.aheadThrowCount}회
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-xs leading-relaxed text-slate-300">
                  <p><span className="text-emerald-400 font-semibold mr-1.5">강점</span>{gameState.aheadStrength}</p>
                  <p><span className="text-rose-400 font-semibold mr-1.5">보완점</span>{gameState.aheadGrowthPoint}</p>
                </div>
                <div className="bg-[#111926] border border-[#1E293B] rounded px-3.5 py-2.5 text-xs text-slate-200">
                  {gameState.aheadPlaybook}
                </div>
              </div>

              <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#1E293B]">
                  <div>
                    <p className="text-[11px] font-semibold text-[#3B82F6]">
                      초반 불리·강팀 상대 구도 (15분 &lt; 0G)
                    </p>
                    <h4 className="text-sm font-semibold text-slate-100 mt-1">
                      불리한 판 버티기 &amp; 역전 코칭
                    </h4>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p className="text-base font-bold text-slate-50">
                      {gameState.behindCount > 0 ? `${gameState.behindWinRate}%` : '-'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {gameState.behindCount}판 중 {gameState.behindWins}승
                    </p>
                  </div>
                </div>
                <p className="text-sm font-semibold text-slate-100">{gameState.behindHeadline}</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2">
                    <p className="text-[11px] text-slate-500">15→25분 회복</p>
                    <p className={`font-mono tabular-nums font-semibold mt-0.5 ${gameState.behindAvgGoldSwing15to25 >= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {gameState.behindCount > 0 ? `${formatSigned(gameState.behindAvgGoldSwing15to25)}G` : '-'}
                    </p>
                  </div>
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2">
                    <p className="text-[11px] text-slate-500">유효 딜 · 가치 데스</p>
                    <p className="font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                      {gameState.behindEffectiveDmgRatio}% / {gameState.behindValueDeathRate}%
                    </p>
                  </div>
                  <div className="bg-[#111926] border border-[#1E293B] rounded px-3 py-2">
                    <p className="text-[11px] text-slate-500">불리 시 고립 데스</p>
                    <p className="font-mono tabular-nums font-semibold text-amber-300 mt-0.5">
                      {gameState.behindCount > 0 ? `${gameState.behindAvgIsolatedDeaths}회` : '-'}
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-xs leading-relaxed text-slate-300">
                  <p><span className="text-emerald-400 font-semibold mr-1.5">강점</span>{gameState.behindStrength}</p>
                  <p><span className="text-rose-400 font-semibold mr-1.5">보완점</span>{gameState.behindGrowthPoint}</p>
                </div>
                <div className="bg-[#111926] border border-[#1E293B] rounded px-3.5 py-2.5 text-xs text-slate-200">
                  {gameState.behindPlaybook}
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Phase-by-Phase (Early / Mid / Late) */}
          {detailTab === 'phases' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {phases.map((phase) => {
                const aiPhase = aiTeam?.phaseFeedback?.find(
                  (pf) => pf.phaseKey === phase.phaseKey
                );
                const statusColor =
                  phase.status === 'strength'
                    ? 'text-emerald-400'
                    : phase.status === 'growth'
                      ? 'text-amber-300'
                      : 'text-[#3B82F6]';
                return (
                  <div
                    key={phase.phaseKey}
                    className="bg-[#0D141F] border border-[#1E293B] rounded-md p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1E293B]">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-100">{phase.phaseLabel}</span>
                          <span className="text-xs font-mono tabular-nums text-slate-500">{phase.timeWindow}</span>
                        </div>
                        <span className={`text-[11px] font-semibold ${statusColor}`}>
                          {phase.statusLabel}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-100">{phase.headline}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {phase.metrics.map((m) => (
                          <div key={m.label} className="bg-[#111926] border border-[#1E293B] rounded px-2.5 py-2">
                            <p className="text-[10px] text-slate-500 truncate">{m.label}</p>
                            <p className="text-xs font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                              {m.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {aiPhase &&
                    (aiPhase.didWellPoints.length > 0 || aiPhase.mustFixPoints.length > 0) ? (
                      <div className="space-y-3 pt-3 border-t border-[#1E293B] text-xs leading-relaxed">
                        {aiPhase.didWellPoints.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold text-emerald-400">
                              잘한 점 · 유지 지침
                            </p>
                            {aiPhase.didWellPoints.map((pt, i) => (
                              <div key={i} className="space-y-0.5">
                                <p className="text-[11px] text-slate-400">
                                  <span className="font-mono tabular-nums text-emerald-400">
                                    {pt.timestamp}
                                  </span>{' '}
                                  <span className="text-slate-600">·</span>{' '}
                                  <span className="text-slate-300 font-medium">{pt.topic}</span>
                                </p>
                                <p className="text-slate-200">{pt.observation}</p>
                                {pt.actionRule && (
                                  <p className="text-[11px] text-slate-400">→ {pt.actionRule}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {aiPhase.mustFixPoints.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-[#1E293B]/70">
                            <p className="text-[11px] font-semibold text-amber-300">
                              고칠 점 · 행동 지침
                            </p>
                            {aiPhase.mustFixPoints.map((pt, i) => (
                              <div key={i} className="space-y-0.5">
                                <p className="text-[11px] text-slate-400">
                                  <span className="font-mono tabular-nums text-amber-300">
                                    {pt.timestamp}
                                  </span>{' '}
                                  <span className="text-slate-600">·</span>{' '}
                                  <span className="text-slate-300 font-medium">{pt.topic}</span>
                                </p>
                                <p className="text-slate-200">{pt.observation}</p>
                                {pt.actionRule && (
                                  <p className="text-[11px] text-slate-400">→ {pt.actionRule}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2 pt-2 border-t border-[#1E293B] text-xs leading-relaxed">
                        <p className="text-slate-300">
                          <span className="text-emerald-400 font-semibold mr-1.5">잘한 점</span>
                          {phase.didWell}
                        </p>
                        <p className="text-slate-300">
                          <span className="text-amber-300 font-semibold mr-1.5">고칠 점</span>
                          {phase.growthPoint}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab 4: Win vs Loss Team Common Patterns */}
          {detailTab === 'winLoss' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-emerald-400">
                    승리 경기 공통 특징 ({winLossAnalysis.winCount}승)
                  </p>
                  {winLossAnalysis.winCommonPatterns.length === 0 ? (
                    <p className="text-xs text-slate-500">승리 표본이 쌓이면 공통 패턴이 표시됩니다.</p>
                  ) : (
                    winLossAnalysis.winCommonPatterns.slice(0, 3).map((p) => (
                      <div key={p.key} className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-emerald-400 font-medium">{p.category}</span>
                          <span className="font-mono tabular-nums text-slate-400">{p.frequencyLabel}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-100">{p.headline}</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{p.detail}</p>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-rose-400">
                    패배 경기 공통 원인 ({winLossAnalysis.lossCount}패)
                  </p>
                  {winLossAnalysis.lossCommonPatterns.length === 0 ? (
                    <p className="text-xs text-slate-500">패배 표본이 쌓이면 공통 원인이 표시됩니다.</p>
                  ) : (
                    winLossAnalysis.lossCommonPatterns.slice(0, 3).map((p) => (
                      <div key={p.key} className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-rose-400 font-medium">{p.category}</span>
                          <span className="font-mono tabular-nums text-slate-400">{p.frequencyLabel}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-100">{p.headline}</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{p.detail}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {winLossAnalysis.metricComparisons.length > 0 && (
                <div className="overflow-x-auto border border-[#1E293B] rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#1E293B] bg-[#0D141F] text-slate-400">
                        <th className="py-2.5 px-4 font-medium">팀 핵심 지표</th>
                        <th className="py-2.5 px-4 font-medium text-right">승리 평균</th>
                        <th className="py-2.5 px-4 font-medium text-right">패배 평균</th>
                        <th className="py-2.5 px-4 font-medium">격차 해석</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]">
                      {winLossAnalysis.metricComparisons.map((row) => (
                        <tr key={row.label} className="hover:bg-[#141E2E]">
                          <td className="py-2.5 px-4 font-medium text-slate-200">{row.label}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                            {row.winValue}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-300">
                            {row.lossValue}
                          </td>
                          <td className="py-2.5 px-4 text-slate-400">{row.deltaNote}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
