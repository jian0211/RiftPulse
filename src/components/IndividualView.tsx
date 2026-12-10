import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  CheckSquare,
  ChevronRight,
  Link2,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { DeathHeatmap } from './DeathHeatmap';
import { MemberLatestMatchTab } from './MemberLatestMatchTab';
import { CumulativeRoleMasteryCard } from './RoleScorecardTable';
import {
  computeMemberGrowthProfile,
  DIFFICULTY_LABELS,
  formatSecToMinSec,
  formatSigned,
  OBJECTIVE_LABELS,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import { computeMemberRoleMastery } from '../lib/roleBenchmarks';
import {
  ActionItem,
  AiCoachReport,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  Role,
  ROLE_LABELS,
  RosterMember,
  TeamAggregateSummary,
} from '../types/analytics';

interface IndividualViewProps {
  summary: TeamAggregateSummary;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  ddragonVersion?: string;
  selectedMemberKey: string;
  aiReport: AiCoachReport | null;
  generatingAiReport: boolean;
  onRefreshAiReport: () => Promise<void>;
  onSelectMember: (memberKey: string) => void;
  onCopyMemberLink: (memberKey: string) => void;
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
  onToggleAction: (actionId: string, nextStatus: 'open' | 'done') => Promise<void>;
  onDeleteAction: (actionId: string) => Promise<void>;
  onInspectMatch: (matchId: string) => void;
  onSwitchToAllFlex?: () => void;
}

export const IndividualView: React.FC<IndividualViewProps> = ({
  summary,
  matches,
  roster,
  actions,
  ddragonVersion,
  selectedMemberKey,
  aiReport,
  generatingAiReport,
  onRefreshAiReport,
  onSelectMember,
  onCopyMemberLink,
  onAddPersonalMission,
  onToggleAction,
  onDeleteAction,
  onInspectMatch,
  onSwitchToAllFlex,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'latest'>('overview');
  const [selectedMasteryRole, setSelectedMasteryRole] = useState<Role | undefined>(undefined);
  const [linkCopied, setLinkCopied] = useState(false);
  const [addingMissionKey, setAddingMissionKey] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customGoal, setCustomGoal] = useState('');
  const [customHow, setCustomHow] = useState('');
  const [customDifficulty, setCustomDifficulty] = useState<DifficultyLevel>('easy');
  const [submittingCustom, setSubmittingCustom] = useState(false);

  const effectiveKey = summary.memberAggregates[selectedMemberKey]
    ? selectedMemberKey
    : summary.memberOrder[0] || '';
  const player = summary.memberAggregates[effectiveKey];

  useEffect(() => {
    setSelectedMasteryRole(undefined);
  }, [effectiveKey]);

  const growthProfile = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberGrowthProfile(effectiveKey, summary, matches);
  }, [effectiveKey, player, summary, matches]);

  const roleMastery = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberRoleMastery(matches, effectiveKey, selectedMasteryRole);
  }, [effectiveKey, player, matches, selectedMasteryRole]);

  const aiPrescription = useMemo(() => {
    if (!aiReport || !player) return null;
    return (
      aiReport.playerPrescriptions.find(
        (p) =>
          (p.memberKey && p.memberKey === player.memberKey) ||
          p.memberName.trim() === player.displayName.trim() ||
          p.memberName.trim() === player.gameName.trim()
      ) || null
    );
  }, [aiReport, player]);

  const resolvedStrengths = useMemo(() => {
    if (aiPrescription?.strengths && aiPrescription.strengths.length > 0) {
      return aiPrescription.strengths.map((s, idx) => ({
        key: `ai_str_${idx}`,
        category: s.category,
        title: s.title,
        evidence: s.evidence,
        potentialMessage: s.detail,
        actionSteps: s.actionSteps,
        matchExamples: s.matchExamples,
      }));
    }
    return (growthProfile?.strengths || []).map((s) => ({
      ...s,
      actionSteps: undefined as string[] | undefined,
      matchExamples: undefined as string[] | undefined,
    }));
  }, [aiPrescription, growthProfile]);

  const resolvedImprovements = useMemo(() => {
    if (aiPrescription?.criticalFixes && aiPrescription.criticalFixes.length > 0) {
      return aiPrescription.criticalFixes.map((f, idx) => ({
        key: `ai_fix_${idx}`,
        category: f.category,
        title: f.title,
        evidence: f.evidence,
        potentialMessage: f.detail,
        actionSteps: f.actionSteps,
        matchExamples: f.matchExamples,
        nextStepAction: {
          metricKey: 'fatal_deaths' as MetricKey,
          difficulty: f.difficulty,
          title: f.title,
          currentValue: f.evidence,
          goalValue: f.goalValue,
          howToExecute: f.howToExecute,
        },
      }));
    }
    return (growthProfile?.growthOpportunities || []).map((g) => ({
      ...g,
      actionSteps: undefined as string[] | undefined,
      matchExamples: undefined as string[] | undefined,
    }));
  }, [aiPrescription, growthProfile]);

  const activeBannerTitle =
    aiPrescription?.bannerHeadline || growthProfile?.analysisBannerTitle || '';
  const activeBannerSummary =
    aiPrescription?.bannerSummary || growthProfile?.analysisBannerSummary || '';
  const activePlaystyleTitle =
    aiPrescription?.playstyleTitle || growthProfile?.playstyleTitle || '';
  const activeTopImprovement =
    aiPrescription?.criticalFixes?.[0]?.title ||
    aiPrescription?.criticalFix ||
    growthProfile?.topImprovementTitle ||
    '';
  const activeWinFormula =
    aiPrescription?.winFormula || growthProfile?.winFormula || '';
  const activeReboundCue =
    aiPrescription?.reboundCue || growthProfile?.reboundCue || '';
  const isAiBacked = Boolean(aiPrescription?.bannerHeadline);

  const personalActions = useMemo(() => {
    return actions.filter((a) => a.targetScope === effectiveKey);
  }, [actions, effectiveKey]);

  const personalActionTitles = useMemo(
    () => new Set(personalActions.map((a) => a.title.trim())),
    [personalActions]
  );

  const memberDeathEvents = useMemo(() => {
    if (!effectiveKey) return [];
    return matches.flatMap((m) =>
      m.deathEvents.filter((d) => d.victimMemberKey === effectiveKey)
    );
  }, [matches, effectiveKey]);

  const playerFatalDeaths = useMemo(() => {
    if (!effectiveKey) return [];
    return matches
      .flatMap((m) =>
        m.deathEvents
          .filter(
            (d) =>
              d.victimMemberKey === effectiveKey &&
              (d.isIsolated || d.nearObjective)
          )
          .map((d) => ({ ...d, matchId: m.matchId, win: m.win }))
      )
      .slice(0, 8);
  }, [matches, effectiveKey]);

  const efficiencyCompare = useMemo(() => {
    return summary.memberOrder
      .map((mk) => summary.memberAggregates[mk])
      .filter((p) => Boolean(p && p.games > 0))
      .map((p) => ({
        name: p.displayName,
        goldShare: p.avgGoldShare,
        damageShare: p.avgDamageShare,
        tankShare: p.avgTankShare,
        kp: p.avgKp,
        isCurrent: p.memberKey === effectiveKey,
      }));
  }, [summary.memberOrder, summary.memberAggregates, effectiveKey]);

  const handleCopyClick = () => {
    if (!effectiveKey) return;
    onCopyMemberLink(effectiveKey);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2200);
  };

  const handleAddRecommendedMission = async (
    key: string,
    nextStep: NonNullable<
      NonNullable<ReturnType<typeof computeMemberGrowthProfile>>['growthOpportunities'][number]['nextStepAction']
    >
  ) => {
    if (!player) return;
    setAddingMissionKey(key);
    try {
      await onAddPersonalMission({
        metricKey: nextStep.metricKey,
        difficulty: nextStep.difficulty,
        targetScope: player.memberKey,
        targetName: player.displayName,
        title: nextStep.title,
        currentValue: nextStep.currentValue,
        goalValue: nextStep.goalValue,
        howToExecute: nextStep.howToExecute,
      });
    } finally {
      setAddingMissionKey(null);
    }
  };

  const handleSubmitCustomMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!player || customTitle.trim().length < 2) return;
    setSubmittingCustom(true);
    try {
      await onAddPersonalMission({
        metricKey: 'vision_habits',
        difficulty: customDifficulty,
        targetScope: player.memberKey,
        targetName: player.displayName,
        title: customTitle.trim(),
        currentValue: '개인 직접 설정',
        goalValue: customGoal.trim() || '다음 5판 연속 달성',
        howToExecute:
          customHow.trim() || '경기 시작 전 체크하고 리플레이에서 달성 여부를 확인합니다.',
      });
      setCustomTitle('');
      setCustomGoal('');
      setCustomHow('');
      setShowCustomForm(false);
    } finally {
      setSubmittingCustom(false);
    }
  };

  if (summary.totalMatches === 0 || !player) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-sm text-slate-400">
        분석된 자유랭크 경기가 없어 개인 리포트를 표시할 수 없습니다. 우측 상단 ‘Riot 동기화’ 버튼으로 실제 자유랭크 경기를 먼저 불러와 주세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mobile / Tablet Quick Member Switcher (Desktop uses dedicated left sidebar links) */}
      <div className="lg:hidden flex items-center gap-1 p-1 bg-[#111926] border border-[#1E293B] rounded-md overflow-x-auto">
        {summary.memberOrder.map((mk) => {
          const m = summary.memberAggregates[mk];
          if (!m) return null;
          return (
            <button
              key={mk}
              type="button"
              onClick={() => onSelectMember(mk)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                effectiveKey === mk
                  ? 'bg-[#C89B3C] text-[#0B111A] font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {m.displayName}
            </button>
          );
        })}
      </div>

      {/* 1. #1 First-Impression Data Analysis Banner + Personal Growth Hero */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        {/* Top Highlighted Data Analysis Result Title */}
        {growthProfile && (
          <div className="p-5 sm:p-6 bg-[#131D2D] border-b border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 min-w-0 max-w-4xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#E6C577] font-semibold">
                  {player.displayName}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {player.gameName}#{player.tagLine}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-300">{player.roleSummary}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-emerald-400 font-medium">
                  {activePlaystyleTitle}
                </span>
                {isAiBacked && aiReport && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-sky-400 font-medium">
                      <Sparkles className="w-3 h-3" />
                      AI 감독 진단 ({aiReport.matchCount}경기 · 등급 {aiPrescription?.grade})
                    </span>
                  </>
                )}
              </div>

              <h2 className="text-lg sm:text-xl font-display font-bold text-slate-50 tracking-tight leading-snug text-balance">
                {activeBannerTitle}
              </h2>

              <p className="text-sm text-slate-300 leading-relaxed">
                {activeBannerSummary}
              </p>

              {activeTopImprovement && (
                <div className="pt-1.5 flex flex-wrap items-baseline gap-2 text-xs">
                  <span className="font-semibold text-rose-400 whitespace-nowrap shrink-0">
                    #1 최우선 개선 과제
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-200 font-medium">
                    {activeTopImprovement}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={generatingAiReport}
                onClick={onRefreshAiReport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#0B111A] hover:bg-[#192436] text-[#E6C577] border border-[#2C3E57] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {generatingAiReport ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {generatingAiReport
                    ? 'AI 분석 중...'
                    : isAiBacked
                      ? 'AI 코칭 갱신'
                      : 'AI 맞춤 진단 생성'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#0B111A] hover:bg-[#192436] text-slate-200 border border-[#243245] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {linkCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">개인 링크 복사됨</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>개인 페이지 링크 복사</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Fallback header when player has 0 matches in filter */}
        {!growthProfile && (
          <div className="p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-[#C89B3C] font-medium">
                {player.gameName}#{player.tagLine} · {player.roleSummary}
              </p>
              <h2 className="text-xl font-display font-bold text-slate-50">
                {player.displayName}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#0B111A] hover:bg-[#192436] text-slate-200 border border-[#243245] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>{linkCopied ? '개인 링크 복사됨' : '개인 페이지 링크 복사'}</span>
            </button>
          </div>
        )}

        {/* 4-Column Personal KPI Strip */}
        {player.games > 0 && growthProfile && (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1E293B]">
            <div className="p-4 sm:px-6">
              <p className="text-[11px] text-slate-400">자유랭크 전적</p>
              <p className="font-mono text-base font-semibold tabular-nums mt-1 text-slate-50">
                {player.winRate}%{' '}
                <span className="text-xs font-normal text-slate-400">
                  ({player.wins}승 {player.games - player.wins}패)
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] text-slate-400">평균 KDA · 킬 관여율</p>
              <p className="font-mono text-base font-semibold tabular-nums mt-1 text-[#E6C577]">
                {player.avgKda}{' '}
                <span className="text-xs font-normal text-slate-400">
                  · KP {player.avgKp}%
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] text-slate-400">의미 있는 데스 비중</p>
              <p className="font-mono text-base font-semibold tabular-nums mt-1 text-emerald-400">
                {growthProfile.meaningfulImpact.valueDeathRate}%{' '}
                <span className="text-xs font-normal text-slate-400">
                  (경기당 {growthProfile.meaningfulImpact.avgValueDeaths}회)
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] text-slate-400">킬 직결 유효 딜 비중</p>
              <p className="font-mono text-base font-semibold tabular-nums mt-1 text-sky-400">
                {growthProfile.meaningfulImpact.effectiveDamageRatio}%{' '}
                <span className="text-xs font-normal text-slate-400">
                  · 효율 {player.avgDamagePerGold}x
                </span>
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Personal Page Sub-Tab Switcher */}
      {player.games > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B]"
          role="tablist"
          aria-label="개인 분석 보기 전환"
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'overview'
                  ? 'border-[#C89B3C] text-[#E6C577]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              누적 성장 진단 ({player.games}경기)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'latest'}
              onClick={() => setActiveTab('latest')}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'latest'
                  ? 'border-[#C89B3C] text-[#E6C577]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              최근 1경기 개인 피드백
            </button>
          </div>
          <p className="text-[11px] text-slate-500 pb-2 hidden sm:block">
            {activeTab === 'overview'
              ? '전체 누적 데이터 기반 강점 · 보완점 · 성장 미션 관리'
              : '방금 뛴 경기 1:1 맞라이너 상성 · 평균 대비 지표 · 개인 데스 복기'}
          </p>
        </div>
      )}

      {activeTab === 'latest' && player.games > 0 ? (
        <MemberLatestMatchTab
          player={player}
          matches={matches}
          roster={roster}
          actions={actions}
          ddragonVersion={ddragonVersion}
          onAddPersonalMission={onAddPersonalMission}
          onInspectMatch={onInspectMatch}
        />
      ) : (
        <>
      {/* 1.25. Cumulative Role Essential KPI Mastery Card */}
      {player.games > 0 && roleMastery && (
        <CumulativeRoleMasteryCard
          mastery={roleMastery}
          selectedRole={roleMastery.role}
          onSelectRole={(role) => setSelectedMasteryRole(role)}
        />
      )}

      {/* 1.5. Meaningful Impact Breakdown (Beyond Raw KDA & Raw Damage) */}
      {player.games > 0 && growthProfile && (
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-baseline justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs text-[#C89B3C] font-medium">
                단순 수치 너머의 진짜 기여도 분석
              </p>
              <h3 className="text-base font-semibold text-slate-100">
                의미 있는 데스(희생·교환) &amp; 킬 직결 유효 딜 추정
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              타임라인 25초 교환·오브젝트 결과 &amp; 킬 직결 피해량 기준 추정
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#1E293B]">
            {/* Left: Value Deaths vs Costly Deaths */}
            <div className="p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-emerald-400">
                  의미 있는 데스 (팀 이득 교환 · 어그로 희생)
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-emerald-400">
                  전체 데스 중 {growthProfile.meaningfulImpact.valueDeathRate}%
                </span>
              </div>

              <p className="text-sm font-semibold text-slate-100">
                {growthProfile.meaningfulImpact.valueDeathTitle}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {growthProfile.meaningfulImpact.valueDeathSummary}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-400">
                <span>
                  가치 있는 데스{' '}
                  <strong className="text-emerald-400">
                    {growthProfile.meaningfulImpact.avgValueDeaths}회
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  아쉬운 데스{' '}
                  <strong className="text-amber-300">
                    {growthProfile.meaningfulImpact.avgCostlyDeaths}회
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  총 평균 데스{' '}
                  <strong className="text-slate-200">
                    {growthProfile.meaningfulImpact.avgTotalDeaths}회
                  </strong>
                </span>
              </div>
            </div>

            {/* Right: Effective Kill-Conversion Damage */}
            <div className="p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-sky-400">
                  킬 직결 유효 딜 (허수 딜 제외한 결정력 추정)
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-sky-400">
                  약 {growthProfile.meaningfulImpact.effectiveDamageRatio}%
                </span>
              </div>

              <p className="text-sm font-semibold text-slate-100">
                {growthProfile.meaningfulImpact.effectiveDamageTitle}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {growthProfile.meaningfulImpact.effectiveDamageSummary}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-400">
                <span>
                  딜/골드 효율{' '}
                  <strong className="text-[#E6C577]">
                    {player.avgDamagePerGold}x
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  팀 딜 비중{' '}
                  <strong className="text-slate-200">{player.avgDamageShare}%</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  피해 흡수{' '}
                  <strong className="text-slate-200">{player.avgTankShare}%</strong>
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 1.75. 4 Core Practical Match Metrics Board (Objectives · Combat Control · Growth Tempo · Laning 1v1) */}
      {player.games > 0 && growthProfile && growthProfile.coreMetrics.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-[#C89B3C] font-medium">
                실전 4대 핵심 지표 보드 ·{' '}
                {player.primaryRole ? ROLE_LABELS[player.primaryRole] : '올라운드'} 포지션 기준
              </p>
              <h3 className="text-base font-semibold text-slate-100">
                오브젝트·포탑 · 교전 제어 · 성장 템포 · 라인전 1:1 임팩트
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Riot Match-V5 &amp; 타임라인 정밀 집계 기준
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {growthProfile.coreMetrics.map((card) => {
              const verdictColor =
                card.verdict === 'strong'
                  ? 'text-emerald-400'
                  : card.verdict === 'weak'
                    ? 'text-rose-400'
                    : 'text-slate-300';

              return (
                <div
                  key={card.key}
                  className="bg-[#111926] border border-[#1E293B] rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200">
                        {card.title}
                      </span>
                      <span className={`font-medium whitespace-nowrap shrink-0 ${verdictColor}`}>
                        {card.verdictLabel}
                      </span>
                    </div>

                    <div>
                      <p className="text-[11px] text-slate-400">{card.primaryLabel}</p>
                      <p className="font-mono text-lg font-bold tabular-nums text-slate-50 mt-0.5">
                        {card.primaryValue}
                      </p>
                    </div>

                    <div className="divide-y divide-[#1E293B] border-t border-[#1E293B] text-xs">
                      {card.subMetrics.map((sub) => (
                        <div
                          key={sub.label}
                          className="py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="text-slate-400">{sub.label}</span>
                          <span className="font-mono tabular-nums text-slate-200 font-medium">
                            {sub.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t border-[#1E293B]">
                    {card.commentary}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {player.games === 0 || !growthProfile ? (
        <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center space-y-4">
          <p className="text-sm text-slate-300">
            현재 선택한 필터에{' '}
            <strong className="text-slate-100">{player.displayName}</strong>님의 출전
            경기가 없습니다.
          </p>
          <p className="text-xs text-slate-500">
            자유랭크 3인+ 전체 필터로 전환하거나 Riot 동기화로 최신 경기를 불러오면 개인
            성장 리포트가 바로 생성됩니다.
          </p>
          {onSwitchToAllFlex && (
            <button
              type="button"
              onClick={onSwitchToAllFlex}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors cursor-pointer"
            >
              자유랭크 5:5 전체 (3인+)로 전환하기
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 2. 5-Axis Radar Profile (5 cols) + Strengths & Growth Potential Coaching (7 cols) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left: 5-Axis Radar Chart + Core Champions */}
            <section className="xl:col-span-5 bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    5대 능력치 프로필 · 팀 평균 대비
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">
                    {player.displayName} 성장 레이더
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-[#C89B3C]" />
                    본인
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-[#3B82F6]" />
                    팀 평균
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart
                    cx="50%"
                    cy="50%"
                    outerRadius="74%"
                    data={growthProfile.radarAxes}
                  >
                    <PolarGrid stroke="#243245" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#CBD5E1', fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                      angle={90}
                      domain={[0, 100]}
                      tick={false}
                      axisLine={false}
                    />
                    <Radar
                      name="팀 평균"
                      dataKey="teamAvgScore"
                      stroke="#3B82F6"
                      fill="#3B82F6"
                      fillOpacity={0.12}
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />
                    <Radar
                      name={player.displayName}
                      dataKey="playerScore"
                      stroke="#C89B3C"
                      fill="#C89B3C"
                      fillOpacity={0.28}
                      strokeWidth={2}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B111A',
                        borderColor: '#2C3A4E',
                        fontSize: '12px',
                        borderRadius: '6px',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Transparent Axis Evidence List */}
              <div className="divide-y divide-[#1E293B] border-t border-[#1E293B] text-xs">
                {growthProfile.radarAxes.map((ax) => {
                  const diff = ax.playerScore - ax.teamAvgScore;
                  return (
                    <div
                      key={ax.axis}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-slate-200 font-medium">{ax.axis}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                          {ax.rawLabel}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="text-slate-100 font-semibold">
                          {ax.playerScore}
                        </span>
                        <span
                          className={`block text-[11px] ${
                            diff >= 0 ? 'text-emerald-400' : 'text-sky-400'
                          }`}
                        >
                          팀평균 {diff >= 0 ? `+${diff}` : diff}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Champion Pool Summary */}
              {player.champions.length > 0 && (
                <div className="pt-3 border-t border-[#1E293B] space-y-2.5">
                  <p className="text-xs font-semibold text-slate-200">
                    최근 주력 챔피언 풀
                  </p>
                  <div className="divide-y divide-[#1E293B]">
                    {player.champions.slice(0, 4).map((ch) => (
                      <div
                        key={ch.championName}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-100">
                            {ch.championName}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono tabular-nums ml-2">
                            {ch.games}경기 · KDA {ch.kda}
                          </span>
                        </div>
                        <span
                          className={`font-mono tabular-nums font-medium ${
                            ch.winRate >= 50 ? 'text-emerald-400' : 'text-slate-300'
                          }`}
                        >
                          승률 {ch.winRate}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Right: Strengths & Growth Potential Coaching Cards */}
            <div className="xl:col-span-7 space-y-6">
              {/* Strengths */}
              <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                <div className="p-5 sm:px-6 border-b border-[#1E293B] space-y-1">
                  <p className="text-xs text-emerald-400 font-medium">
                    {isAiBacked ? 'AI 감독 진단 · 이미 빛나는 강점' : '이미 빛나는 강점 · 장점'}
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">
                    {player.displayName}님이 팀에 만들어주는 핵심 무기
                  </h3>
                </div>
                <div className="divide-y divide-[#1E293B]">
                  {resolvedStrengths.map((item, idx) => (
                    <div key={item.key} className="p-5 sm:px-6 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-slate-500 tabular-nums">
                          0{idx + 1}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-emerald-400 font-medium">
                          {item.category}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-400 font-mono tabular-nums">
                          {item.evidence}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-100">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {item.potentialMessage}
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
              </section>

              {/* Personal Data-Driven Improvement Priorities */}
              <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                <div className="p-5 sm:px-6 border-b border-[#1E293B] space-y-1">
                  <p className="text-xs text-rose-400 font-medium">
                    {isAiBacked
                      ? 'AI 감독 직설 처방 · 개인 맞춤 개선 과제'
                      : '개인 데이터 기반 핵심 개선 과제 (포지션 · 승패 격차 맞춤)'}
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">
                    {player.displayName}님 기록에서 가장 먼저 고쳐야 할 점
                  </h3>
                </div>
                <div className="divide-y divide-[#1E293B]">
                  {resolvedImprovements.map((item, idx) => {
                    const alreadyAdded =
                      item.nextStepAction &&
                      personalActionTitles.has(item.nextStepAction.title.trim());
                    return (
                      <div key={item.key} className="p-5 sm:px-6 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-rose-400 font-semibold tabular-nums">
                              개선 0{idx + 1}
                            </span>
                            <span className="text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-amber-300 font-medium">
                              {item.category}
                            </span>
                          </div>
                          {item.nextStepAction && (
                            <button
                              type="button"
                              disabled={
                                Boolean(alreadyAdded) || addingMissionKey === item.key
                              }
                              onClick={() =>
                                handleAddRecommendedMission(item.key, item.nextStepAction!)
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                                alreadyAdded
                                  ? 'border-emerald-900/60 bg-emerald-950/30 text-emerald-400 cursor-default'
                                  : 'border-[#2C3E57] bg-[#0B111A] hover:bg-[#192436] text-[#E6C577] cursor-pointer'
                              }`}
                            >
                              {alreadyAdded ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>내 미션 등록됨</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>
                                    {addingMissionKey === item.key
                                      ? '등록 중...'
                                      : '내 성장 미션에 추가'}
                                  </span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <p className="text-sm font-semibold text-slate-100">
                          {item.title}
                        </p>
                        <p className="text-xs font-mono text-slate-400 tabular-nums">
                          {item.evidence}
                        </p>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {item.potentialMessage}
                        </p>
                        {item.matchExamples && item.matchExamples.length > 0 && (
                          <p className="text-[11px] font-mono tabular-nums text-amber-300/90">
                            <span className="font-sans text-slate-500 mr-1.5">발생 사례:</span>
                            {item.matchExamples.join(' · ')}
                          </p>
                        )}
                        {item.actionSteps && item.actionSteps.length > 0 && (
                          <ul className="pt-2 border-t border-[#1E293B]/70 space-y-1.5 text-xs text-slate-200">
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
                    );
                  })}
                </div>
              </section>
            </div>
          </div>

          {/* 3. Personal Win vs Loss Comparison (7 cols) + Personal Growth Missions (5 cols) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Personal Win vs Loss */}
            <section className="xl:col-span-7 bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
              <div className="p-5 sm:px-6 border-b border-[#1E293B] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 승패 패턴 비교
                  </p>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    승리 {growthProfile.winCount}경기 · 패배 {growthProfile.lossCount}경기
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-100">
                  {player.displayName}님의 승리 공식 vs 패배 판 반등 포인트
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#1E293B] bg-[#0E1520] border-b border-[#1E293B]">
                <div className="p-4 sm:px-6 space-y-1">
                  <p className="text-xs font-medium text-emerald-400">
                    내가 이길 때 나오는 승리 공식
                  </p>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeWinFormula}
                  </p>
                </div>
                <div className="p-4 sm:px-6 space-y-1">
                  <p className="text-xs font-medium text-[#E6C577]">
                    패배 판을 승리로 바꿀 성장 열쇠
                  </p>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeReboundCue}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#1E293B] text-slate-400">
                      <th className="py-2.5 px-5 font-medium">핵심 지표</th>
                      <th className="py-2.5 px-3 font-medium text-right">승리 평균</th>
                      <th className="py-2.5 px-3 font-medium text-right">패배 평균</th>
                      <th className="py-2.5 px-5 font-medium">성장 해석</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]">
                    {growthProfile.winLossRows.map((row) => (
                      <tr key={row.label} className="hover:bg-[#141E2E]">
                        <td className="py-3 px-5 font-medium text-slate-200 whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                          {row.winValue}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                          {row.lossValue}
                        </td>
                        <td className="py-3 px-5 text-slate-400 leading-snug">
                          {row.insight}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Personal Growth Mission Checklist */}
            <section className="xl:col-span-5 bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
              <div className="p-5 sm:px-6 border-b border-[#1E293B] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 성장 체크리스트
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">
                    {player.displayName}님의 다음 판 성장 미션
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#0B111A] hover:bg-[#192436] text-slate-200 border border-[#243245] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>목표 추가</span>
                </button>
              </div>

              {showCustomForm && (
                <form
                  onSubmit={handleSubmitCustomMission}
                  className="p-5 sm:px-6 bg-[#0E1520] border-b border-[#1E293B] space-y-3"
                >
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      성장 미션 제목
                    </label>
                    <input
                      type="text"
                      required
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="예: 첫 용 1분 전 제어와드 1개 챙기기"
                      className="w-full px-3 py-1.5 text-xs bg-[#0B111A] border border-[#243245] rounded text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#C89B3C]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        달성 목표 수치
                      </label>
                      <input
                        type="text"
                        value={customGoal}
                        onChange={(e) => setCustomGoal(e.target.value)}
                        placeholder="예: 경기당 3개 이상"
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0B111A] border border-[#243245] rounded text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#C89B3C]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        실행 난이도
                      </label>
                      <select
                        value={customDifficulty}
                        onChange={(e) =>
                          setCustomDifficulty(e.target.value as DifficultyLevel)
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0B111A] border border-[#243245] rounded text-slate-100 focus:outline-none focus:border-[#C89B3C]"
                      >
                        <option value="easy">1단계 · 바로 실행</option>
                        <option value="medium">2단계 · 습관 교정</option>
                        <option value="hard">3단계 · 팀 운영</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      구체적 실행 방법
                    </label>
                    <input
                      type="text"
                      value={customHow}
                      onChange={(e) => setCustomHow(e.target.value)}
                      placeholder="예: 귀환할 때마다 75G 확인하고 바로 구매"
                      className="w-full px-3 py-1.5 text-xs bg-[#0B111A] border border-[#243245] rounded text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#C89B3C]"
                    />
                  </div>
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
                      disabled={submittingCustom}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] cursor-pointer disabled:opacity-60"
                    >
                      {submittingCustom ? '저장 중...' : '미션 저장'}
                    </button>
                  </div>
                </form>
              )}

              {personalActions.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-slate-300">
                    아직 등록된 개인 성장 미션이 없습니다.
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    위 <strong className="text-slate-300">성장 잠재력 포인트</strong>에서
                    &apos;내 성장 미션에 추가&apos;를 누르거나 직접 목표를 등록해 보세요.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#1E293B]">
                  {personalActions.map((act) => {
                    const isDone = act.status === 'done';
                    return (
                      <div
                        key={act.id}
                        className={`p-4 sm:px-6 flex items-start justify-between gap-3 ${
                          isDone ? 'opacity-60' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onToggleAction(act.id, isDone ? 'open' : 'done')
                          }
                          aria-label={isDone ? '진행 중으로 변경' : '완료 표시'}
                          className="mt-0.5 text-slate-400 hover:text-[#C89B3C] shrink-0 cursor-pointer"
                        >
                          {isDone ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0 space-y-1">
                          <p
                            className={`text-xs font-semibold ${
                              isDone ? 'line-through text-slate-400' : 'text-slate-100'
                            }`}
                          >
                            {act.title}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {DIFFICULTY_LABELS[act.difficulty]} · 현재 {act.currentValue}{' '}
                            → 목표 {act.goalValue}
                          </p>
                          {act.howToExecute && (
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {act.howToExecute}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteAction(act.id)}
                          aria-label="미션 삭제"
                          className="p-1 text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* 4. Personal Death Heatmap (5 cols) + Recent Match Log (7 cols) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Personal Death Heatmap */}
            <section className="xl:col-span-5 bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <p className="text-xs text-[#C89B3C] font-medium">
                  개인 전용 데스 히트맵
                </p>
                <h3 className="text-base font-semibold text-slate-100">
                  {player.displayName}님의 포지셔닝 &amp; 생존 개선 지도
                </h3>
              </div>

              <DeathHeatmap
                events={memberDeathEvents}
                lockedMemberKey={effectiveKey}
              />

              {growthProfile.topDeathZones.length > 0 && (
                <div className="border-t border-[#1E293B] pt-4 space-y-3">
                  <p className="text-xs font-semibold text-slate-200">
                    안전 동선만 다듬으면 바로 생존율이 오를 구역
                  </p>
                  <div className="space-y-2.5">
                    {growthProfile.topDeathZones.map((z) => (
                      <div key={z.zoneLabel} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-amber-300">
                            {z.zoneLabel}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            최근 {z.count}회 기록
                          </span>
                        </div>
                        <p className="text-slate-400 leading-relaxed">{z.tip}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Personal Recent Match Log */}
            <section className="xl:col-span-7 bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
              <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 최근 경기 기록 로그
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">
                    최근 {growthProfile.recentLogs.length}경기 상세 기록 (클릭 시 경기
                    타임라인 이동)
                  </h3>
                </div>
              </div>

              <div className="divide-y divide-[#1E293B]">
                {growthProfile.recentLogs.map((log) => {
                  const dateStr = formatKstDateTime(log.gameCreation);
                  return (
                    <button
                      key={log.matchId}
                      type="button"
                      onClick={() => onInspectMatch(log.matchId)}
                      className="w-full text-left p-4 sm:px-6 hover:bg-[#141E2E] transition-colors cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              log.win ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {log.win ? '승리' : '패배'}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-[#C89B3C]">
                            {ROLE_LABELS[log.role]}
                          </span>
                          <span className="font-semibold text-slate-100">
                            {log.championName}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {dateStr} ({formatSecToMinSec(log.gameDurationSec)})
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                          <span className="text-slate-200">
                            {log.kills}/{log.deaths}/{log.assists}
                          </span>
                          <span
                            className={
                              log.goldDiff15 >= 0 ? 'text-emerald-400' : 'text-amber-300'
                            }
                          >
                            15분 {formatSigned(log.goldDiff15)}G
                          </span>
                          <span className="text-slate-400">
                            와드 {log.controlWardsBought}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#C89B3C] transition-colors" />
                        </div>
                      </div>

                      <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                        {log.growthNote}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* 5. Integrated 5 Core Personal Detail Charts */}
          <div className="pt-2 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1E293B] pb-3">
              <h3 className="text-base font-semibold text-slate-100">
                {player.displayName}님의 5대 개인 지표 상세 추이
              </h3>
              <p className="text-xs text-slate-400">
                경기별 포지션 자동 감지 기준 · 최근 자유랭크 추이
              </p>
            </div>

            {/* Row A: 10m/15m Laning Diff + Control Wards & Vision */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 지표 01 · 초반 라인전
                  </p>
                  <h4 className="text-sm font-semibold text-slate-100">
                    10분 · 15분 맞라이너 격차 (CS · 골드 · XP · 방패)
                  </h4>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-[#1E293B] py-4">
                  <div>
                    <p className="text-[11px] text-slate-400">CS 격차 (10/15분)</p>
                    <p className="font-mono text-sm font-semibold tabular-nums mt-1 text-slate-100">
                      {formatSigned(player.avgCsDiff10, 1)} /{' '}
                      <span
                        className={
                          player.avgCsDiff15 >= 0 ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        {formatSigned(player.avgCsDiff15, 1)}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">골드 격차 (10/15분)</p>
                    <p className="font-mono text-sm font-semibold tabular-nums mt-1 text-slate-100">
                      {formatSigned(player.avgGoldDiff10)} /{' '}
                      <span
                        className={
                          player.avgGoldDiff15 >= 0 ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        {formatSigned(player.avgGoldDiff15)}G
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">경험치 격차 (15분)</p>
                    <p
                      className={`font-mono text-sm font-semibold tabular-nums mt-1 ${
                        player.avgXpDiff15 >= 0 ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {formatSigned(player.avgXpDiff15)} XP
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">평균 포탑 방패</p>
                    <p className="font-mono text-sm font-semibold tabular-nums mt-1 text-slate-100">
                      {player.avgTurretPlates}개
                    </p>
                  </div>
                </div>

                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={player.matchHistory}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: '#1E293B' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B111A',
                          borderColor: '#2C3A4E',
                          fontSize: '12px',
                          borderRadius: '6px',
                        }}
                        formatter={(val: unknown) => [
                          `${formatSigned(Number(val))}G`,
                          '15분 골드 격차',
                        ]}
                        labelFormatter={(label, payload) => {
                          const row = payload?.[0]?.payload as
                            | { role?: keyof typeof ROLE_LABELS; championName?: string }
                            | undefined;
                          if (row?.role && row?.championName) {
                            return `${label} · ${ROLE_LABELS[row.role]} (${row.championName})`;
                          }
                          return String(label);
                        }}
                      />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Bar dataKey="goldDiff15" radius={[3, 3, 0, 0]} maxBarSize={34}>
                        {player.matchHistory.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={entry.goldDiff15 >= 0 ? '#16A34A' : '#DC2626'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 지표 02 · 시야 습관
                  </p>
                  <h4 className="text-sm font-semibold text-slate-100">
                    제어와드 구매와 시야 점수 (VSPM · 장신구 전환)
                  </h4>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-[#1E293B] py-4">
                  <div>
                    <p className="text-[11px] text-slate-400">
                      제어와드 (권장 {player.expectedControlWards})
                    </p>
                    <p
                      className={`font-mono text-sm font-semibold tabular-nums mt-1 ${
                        player.avgControlWards >= player.expectedControlWards
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {player.avgControlWards}개
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">분당 시야점수</p>
                    <p className="font-mono text-sm font-semibold tabular-nums mt-1 text-slate-100">
                      {player.avgVspm}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">평균 와드 제거</p>
                    <p className="font-mono text-sm font-semibold tabular-nums mt-1 text-slate-100">
                      {player.avgWardsCleared}개
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">렌즈/망원 전환</p>
                    <p className="font-mono text-sm font-semibold tabular-nums mt-1 text-slate-100">
                      {player.avgTrinketSwapSec
                        ? formatSecToMinSec(player.avgTrinketSwapSec)
                        : '미전환'}
                    </p>
                  </div>
                </div>

                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={player.matchHistory}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: '#1E293B' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B111A',
                          borderColor: '#2C3A4E',
                          fontSize: '12px',
                          borderRadius: '6px',
                        }}
                        formatter={(val: unknown) => [`${val}개`, '제어와드 구매']}
                      />
                      <Bar
                        dataKey="controlWards"
                        fill="#C89B3C"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={34}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>

            {/* Row B: Fatal Deaths + 1st Core & Gold Hoarding */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 지표 03 · 생존 관리
                  </p>
                  <h4 className="text-sm font-semibold text-slate-100">
                    고립사 &amp; 오브젝트 45초 전 주요 데스 타임스탬프
                  </h4>
                </div>

                <div className="grid grid-cols-3 gap-3 border-y border-[#1E293B] py-4">
                  <div>
                    <p className="text-[11px] text-slate-400">경기당 고립사</p>
                    <p
                      className={`font-mono text-base font-semibold tabular-nums mt-1 ${
                        player.avgIsolatedDeaths >= 1.5
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {player.avgIsolatedDeaths}회
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">고립사 비중</p>
                    <p className="font-mono text-base font-semibold tabular-nums mt-1 text-slate-100">
                      {player.isolatedDeathRate}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">오브젝트 45초 전</p>
                    <p
                      className={`font-mono text-base font-semibold tabular-nums mt-1 ${
                        player.avgPreObjectiveDeaths >= 0.7
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {player.avgPreObjectiveDeaths}회 / 경기
                    </p>
                  </div>
                </div>

                {playerFatalDeaths.length === 0 ? (
                  <p className="text-xs text-emerald-300/90 py-3">
                    최근 경기에서 고립사나 오브젝트 직전 치명적 데스 없이 매우 안정적인
                    생존력을 유지하고 있습니다.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1E293B] border-t border-[#1E293B]">
                    {playerFatalDeaths.map((ev) => (
                      <div
                        key={ev.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-slate-300 tabular-nums mr-2">
                            {formatSecToMinSec(ev.timestampSec)}
                          </span>
                          <span className="text-slate-100 font-medium">
                            {ev.zoneLabel}
                          </span>
                          <span className="text-slate-500 ml-2">
                            ({ROLE_LABELS[ev.victimRole]} · {ev.championName})
                          </span>
                        </div>
                        <span
                          className={`text-[11px] whitespace-nowrap shrink-0 ${
                            ev.nearObjective ? 'text-rose-400' : 'text-amber-300'
                          }`}
                        >
                          {ev.nearObjective && ev.objectiveType
                            ? `${OBJECTIVE_LABELS[ev.objectiveType]} 직전`
                            : '단독 고립사'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 지표 04 · 귀환 및 템포 관리
                  </p>
                  <h4 className="text-sm font-semibold text-slate-100">
                    1코어 완성 타이밍 &amp; 골드 묵히기 (1,300G+ 귀환 지연)
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-4 border-y border-[#1E293B] py-4">
                  <div>
                    <p className="text-[11px] text-slate-400">평균 1코어 완성 시간</p>
                    <p className="font-mono text-lg font-semibold tabular-nums mt-1 text-slate-100">
                      {formatSecToMinSec(player.avgFirstCoreSec)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      전설 아이템 최초 구매 기준
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      평균 골드 묵히기 (1,300G+)
                    </p>
                    <p
                      className={`font-mono text-lg font-semibold tabular-nums mt-1 ${
                        player.avgGoldHoardMinutes >= 3
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {player.avgGoldHoardMinutes}분 / 경기
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      권장 기준 · 1.5분 이하
                    </p>
                  </div>
                </div>

                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={player.matchHistory}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: '#1E293B' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B111A',
                          borderColor: '#2C3A4E',
                          fontSize: '12px',
                          borderRadius: '6px',
                        }}
                        formatter={(val: unknown) => [`${val}분`, '1,300G+ 귀환 지연']}
                      />
                      <Bar
                        dataKey="goldHoardMinutes"
                        fill="#3B82F6"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={34}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>

            {/* Row C: 6-Member Resource Conversion Efficiency */}
            <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">
                    개인 지표 05 · 리소스 전환 효율 (팀 6인 비교)
                  </p>
                  <h4 className="text-sm font-semibold text-slate-100">
                    골드 점유율 대비 딜 · 탱킹 효율 및 킬 관여율 (KP%)
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                  <span className="text-slate-400">
                    골드 비중 <strong className="text-slate-100">{player.avgGoldShare}%</strong>
                  </span>
                  <span className="text-slate-400">
                    딜 비중 <strong className="text-sky-400">{player.avgDamageShare}%</strong>
                  </span>
                  <span className="text-slate-400">
                    피해 흡수 <strong className="text-slate-200">{player.avgTankShare}%</strong>
                  </span>
                  <span className="text-slate-400">
                    효율 <strong className="text-[#E6C577]">{player.avgDamagePerGold}x</strong>
                  </span>
                  <span className="text-slate-400">
                    KP <strong className="text-emerald-400">{player.avgKp}%</strong>
                  </span>
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={efficiencyCompare}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#CBD5E1', fontSize: 11 }}
                      axisLine={{ stroke: '#1E293B' }}
                      tickLine={false}
                    />
                    <YAxis
                      unit="%"
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B111A',
                        borderColor: '#2C3A4E',
                        fontSize: '12px',
                        borderRadius: '6px',
                      }}
                    />
                    <Bar
                      dataKey="goldShare"
                      name="골드 비중(%)"
                      fill="#475569"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="damageShare"
                      name="딜 비중(%)"
                      fill="#3B82F6"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="tankShare"
                      name="피해 흡수(%)"
                      fill="#C89B3C"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
};
