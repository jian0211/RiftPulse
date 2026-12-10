import React, { useEffect, useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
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
import { CumulativeRoleMasteryCard } from './RoleScorecardTable';
import {
  computeMemberGrowthProfile,
  DIFFICULTY_LABELS,
  formatSecToMinSec,
  formatSigned,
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
}

export const IndividualView: React.FC<IndividualViewProps> = ({
  summary,
  matches,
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
}) => {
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
      <div className="rp-card p-10 text-center text-sm text-[#5A665C]">
        분석된 자유랭크 경기가 없어 개인 리포트를 표시할 수 없습니다. 좌측 하단 ‘Riot 동기화’ 버튼으로 실제 자유랭크 경기를 먼저 불러와 주세요.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mobile / Tablet Quick Member Switcher */}
      <div className="lg:hidden flex items-center gap-1 p-1 bg-white border border-[#E1E5DC] rounded-full overflow-x-auto">
        {summary.memberOrder.map((mk) => {
          const m = summary.memberAggregates[mk];
          if (!m) return null;
          return (
            <button
              key={mk}
              type="button"
              onClick={() => onSelectMember(mk)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                effectiveKey === mk
                  ? 'bg-[#132118] text-[#84CC16]'
                  : 'text-[#5A665C] hover:text-[#121A14]'
              }`}
            >
              {m.displayName}
            </button>
          );
        })}
      </div>

      {/* 1. First-Impression Personal Growth Hero (Deep Forest Ink Anchor + White KPI Strip) */}
      <section className="rp-card overflow-hidden">
        {growthProfile ? (
          <div className="p-5 sm:p-6 bg-[#132118] text-[#F7FAF7] border-b border-[#2A4534] flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2.5 min-w-0 max-w-4xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-[#84CC16] text-[#121A14] font-extrabold">
                  {player.displayName}
                </span>
                <span className="font-mono text-[#A3B8A9] tabular-nums">
                  {player.gameName}#{player.tagLine}
                </span>
                <span className="text-[#5A665C]" aria-hidden="true">·</span>
                <span className="text-[#D9F99D] font-medium">{player.roleSummary}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#84CC16] font-bold">
                  {activePlaystyleTitle}
                </span>
                {isAiBacked && aiReport && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#FDE047] font-semibold">
                    <Sparkles className="w-3 h-3" />
                    AI 감독 진단 ({aiReport.matchCount}경기 · 등급 {aiPrescription?.grade})
                  </span>
                )}
              </div>

              <h2 className="text-lg sm:text-xl font-display font-extrabold text-[#F7FAF7] tracking-tight leading-snug">
                {activeBannerTitle}
              </h2>

              <p className="text-sm text-[#A3B8A9] leading-relaxed">
                {activeBannerSummary}
              </p>

              {activeTopImprovement && (
                <div className="pt-1 flex flex-wrap items-baseline gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-[#E11D48]/20 text-[#FDA4AF] font-bold whitespace-nowrap shrink-0">
                    #1 최우선 개선 과제
                  </span>
                  <span className="text-[#F7FAF7] font-semibold">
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[#1B2F22] hover:bg-[#243D2D] text-[#F7FAF7] border border-[#2A4534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {linkCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#84CC16]" />
                    <span className="text-[#D9F99D]">개인 링크 복사됨</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#84CC16]" />
                    <span>개인 페이지 링크 복사</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-[#4D7C0F] font-mono font-bold">
                {player.gameName}#{player.tagLine} · {player.roleSummary}
              </p>
              <h2 className="text-xl font-display font-extrabold text-[#121A14]">
                {player.displayName}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] text-[#121A14] border border-[#E1E5DC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-[#4D7C0F]" />
              <span>{linkCopied ? '개인 링크 복사됨' : '개인 페이지 링크 복사'}</span>
            </button>
          </div>
        )}

        {/* 4-Column Personal KPI Strip */}
        {player.games > 0 && growthProfile && (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E1E5DC] bg-white">
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">자유랭크 전적</p>
              <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#121A14]">
                {player.winRate}%{' '}
                <span className="text-xs font-medium text-[#5A665C]">
                  ({player.wins}승 {player.games - player.wins}패)
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">평균 KDA · 킬 관여율</p>
              <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#3F6212]">
                {player.avgKda}{' '}
                <span className="text-xs font-medium text-[#5A665C]">
                  · KP {player.avgKp}%
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">의미 있는 데스 비중</p>
              <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#3F6212]">
                {growthProfile.meaningfulImpact.valueDeathRate}%{' '}
                <span className="text-xs font-medium text-[#5A665C]">
                  (경기당 {growthProfile.meaningfulImpact.avgValueDeaths}회)
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">킬 직결 유효 딜 비중</p>
              <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#121A14]">
                {growthProfile.meaningfulImpact.effectiveDamageRatio}%{' '}
                <span className="text-xs font-medium text-[#5A665C]">
                  · 효율 {player.avgDamagePerGold}x
                </span>
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 1.25. Cumulative Role Essential KPI Mastery Card */}
      {player.games > 0 && roleMastery && (
        <CumulativeRoleMasteryCard
          mastery={roleMastery}
          selectedRole={roleMastery.role}
          onSelectRole={(role) => setSelectedMasteryRole(role)}
        />
      )}

      {player.games === 0 || !growthProfile ? (
        <div className="rp-card p-10 text-center space-y-3">
          <p className="text-sm text-[#121A14] font-medium">
            저장된 자유랭크 5:5 (3인+) 경기에{' '}
            <strong className="font-extrabold">{player.displayName}</strong>님의 출전 경기가 없습니다.
          </p>
          <p className="text-xs text-[#5A665C]">
            Riot 동기화로 최신 경기를 불러오면 개인 성장 리포트가 바로 생성됩니다.
          </p>
        </div>
      ) : (
        <>
          {/* 2. 5-Axis Radar Profile + Strengths & Improvements */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left: 5-Axis Radar Chart + Core Champions */}
            <section className="xl:col-span-5 rp-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                    5-AXIS PROFILE · 팀 평균 대비
                  </p>
                  <h3 className="text-base font-extrabold text-[#121A14]">
                    {player.displayName} 성장 레이더
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-[#5A665C]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#84CC16]" />
                    본인
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#132118]" />
                    팀 평균
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="74%" data={growthProfile.radarAxes}>
                    <PolarGrid stroke="#E1E5DC" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#5A665C', fontSize: 11, fontWeight: 600 }}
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
                      stroke="#132118"
                      fill="#132118"
                      fillOpacity={0.1}
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                    />
                    <Radar
                      name={player.displayName}
                      dataKey="playerScore"
                      stroke="#4D7C0F"
                      fill="#84CC16"
                      fillOpacity={0.34}
                      strokeWidth={2.2}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#132118',
                        borderColor: '#2A4534',
                        fontSize: '12px',
                        borderRadius: '14px',
                        color: '#F7FAF7',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Transparent Axis Evidence List */}
              <div className="divide-y divide-[#E1E5DC] border-t border-[#E1E5DC] text-xs">
                {growthProfile.radarAxes.map((ax) => {
                  const diff = ax.playerScore - ax.teamAvgScore;
                  return (
                    <div
                      key={ax.axis}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[#121A14] font-bold">{ax.axis}</p>
                        <p className="text-[11px] text-[#5A665C] font-mono tabular-nums truncate">
                          {ax.rawLabel}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="text-[#121A14] font-extrabold">{ax.playerScore}</span>
                        <span
                          className={`block text-[11px] font-bold ${
                            diff >= 0 ? 'text-[#3F6212]' : 'text-[#B45309]'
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
                <div className="pt-3 border-t border-[#E1E5DC] space-y-2.5">
                  <p className="text-xs font-extrabold text-[#121A14]">최근 주력 챔피언 풀</p>
                  <div className="divide-y divide-[#E1E5DC]">
                    {player.champions.slice(0, 4).map((ch) => (
                      <div
                        key={ch.championName}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-[#121A14]">{ch.championName}</span>
                          <span className="text-[11px] text-[#5A665C] font-mono tabular-nums ml-2">
                            {ch.games}경기 · KDA {ch.kda}
                          </span>
                        </div>
                        <span
                          className={`font-mono tabular-nums font-bold ${
                            ch.winRate >= 50 ? 'text-[#3F6212]' : 'text-[#5A665C]'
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

            {/* Right: Strengths & Improvements */}
            <div className="xl:col-span-7 space-y-6">
              {/* Strengths */}
              <section className="rp-card overflow-hidden">
                <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1 bg-[#ECFCCB]/30">
                  <p className="text-xs text-[#3F6212] font-bold">
                    {isAiBacked ? 'AI 감독 진단 · 이미 빛나는 강점' : '이미 빛나는 강점 · 장점'}
                  </p>
                  <h3 className="text-base font-extrabold text-[#121A14]">
                    {player.displayName}님이 팀에 만들어주는 핵심 무기
                  </h3>
                </div>
                <div className="divide-y divide-[#E1E5DC]">
                  {resolvedStrengths.map((item, idx) => (
                    <div key={item.key} className="p-5 sm:px-6 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16] font-mono font-bold text-[11px]">
                          0{idx + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-bold text-[11px]">
                          {item.category}
                        </span>
                        <span className="text-[#5A665C] font-mono tabular-nums text-[11px]">
                          {item.evidence}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#121A14]">{item.title}</p>
                      <p className="text-xs text-[#2B372E] leading-relaxed">
                        {item.potentialMessage}
                      </p>
                      {item.matchExamples && item.matchExamples.length > 0 && (
                        <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                          <span className="font-sans font-bold text-[#3F6212] mr-1.5">실제 사례:</span>
                          {item.matchExamples.join(' · ')}
                        </p>
                      )}
                      {item.actionSteps && item.actionSteps.length > 0 && (
                        <ul className="pt-2 border-t border-[#E1E5DC] space-y-1 text-xs text-[#2B372E]">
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
                  ))}
                </div>
              </section>

              {/* Personal Improvements */}
              <section className="rp-card overflow-hidden">
                <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1 bg-[#FFE4E6]/35">
                  <p className="text-xs text-[#BE123C] font-bold">
                    {isAiBacked
                      ? 'AI 감독 직설 처방 · 개인 맞춤 개선 과제'
                      : '개인 데이터 기반 핵심 개선 과제 (포지션 · 승패 격차 맞춤)'}
                  </p>
                  <h3 className="text-base font-extrabold text-[#121A14]">
                    {player.displayName}님 기록에서 가장 먼저 고쳐야 할 점
                  </h3>
                </div>
                <div className="divide-y divide-[#E1E5DC]">
                  {resolvedImprovements.map((item, idx) => {
                    const alreadyAdded =
                      item.nextStepAction &&
                      personalActionTitles.has(item.nextStepAction.title.trim());
                    return (
                      <div key={item.key} className="p-5 sm:px-6 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] font-mono font-bold text-[11px]">
                              개선 0{idx + 1}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3] text-[#A16207] font-bold text-[11px]">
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
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                                alreadyAdded
                                  ? 'bg-[#ECFCCB] border border-[#BEF264] text-[#3F6212] cursor-default'
                                  : 'bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] cursor-pointer'
                              }`}
                            >
                              {alreadyAdded ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>내 미션 등록됨</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3 text-[#84CC16]" />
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

                        <p className="text-sm font-bold text-[#121A14]">{item.title}</p>
                        <p className="text-xs font-mono text-[#5A665C] tabular-nums">
                          {item.evidence}
                        </p>
                        <p className="text-xs text-[#2B372E] leading-relaxed">
                          {item.potentialMessage}
                        </p>
                        {item.matchExamples && item.matchExamples.length > 0 && (
                          <p className="text-[11px] font-mono tabular-nums text-[#B45309]">
                            <span className="font-sans font-bold text-[#5A665C] mr-1.5">
                              발생 사례:
                            </span>
                            {item.matchExamples.join(' · ')}
                          </p>
                        )}
                        {item.actionSteps && item.actionSteps.length > 0 && (
                          <ul className="pt-2 border-t border-[#E1E5DC] space-y-1.5 text-xs text-[#2B372E]">
                            {item.actionSteps.map((step, sIdx) => (
                              <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                                <span className="font-mono tabular-nums text-[11px] font-bold text-[#BE123C] shrink-0 mt-0.5">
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

          {/* 3. Personal Win vs Loss Comparison + Personal Growth Missions */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-7 rp-card overflow-hidden">
              <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                    WIN / LOSS DELTA
                  </p>
                  <span className="text-xs font-mono tabular-nums text-[#5A665C]">
                    승리 {growthProfile.winCount}경기 · 패배 {growthProfile.lossCount}경기
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-[#121A14]">
                  {player.displayName}님의 승리 공식 vs 패배 판 반등 포인트
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E1E5DC] bg-[#F7F8F5] border-b border-[#E1E5DC]">
                <div className="p-4 sm:px-6 space-y-1">
                  <p className="text-xs font-bold text-[#3F6212]">
                    내가 이길 때 나오는 승리 공식
                  </p>
                  <p className="text-xs text-[#121A14] leading-relaxed">{activeWinFormula}</p>
                </div>
                <div className="p-4 sm:px-6 space-y-1">
                  <p className="text-xs font-bold text-[#B45309]">
                    패배 판을 승리로 바꿀 성장 열쇠
                  </p>
                  <p className="text-xs text-[#121A14] leading-relaxed">{activeReboundCue}</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E1E5DC] bg-[#FAFBF9] text-[#5A665C]">
                      <th className="py-2.5 px-5 font-semibold">핵심 지표</th>
                      <th className="py-2.5 px-3 font-semibold text-right">승리 평균</th>
                      <th className="py-2.5 px-3 font-semibold text-right">패배 평균</th>
                      <th className="py-2.5 px-5 font-semibold">성장 해석</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E5DC]">
                    {growthProfile.winLossRows.map((row) => (
                      <tr key={row.label} className="hover:bg-[#F7F8F5]">
                        <td className="py-3 px-5 font-bold text-[#121A14] whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#3F6212] whitespace-nowrap">
                          {row.winValue}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5A665C] whitespace-nowrap">
                          {row.lossValue}
                        </td>
                        <td className="py-3 px-5 text-[#2B372E] leading-snug">{row.insight}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Personal Growth Mission Checklist */}
            <section className="xl:col-span-5 rp-card overflow-hidden">
              <div className="p-5 sm:px-6 border-b border-[#E1E5DC] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                    PERSONAL CHECKLIST
                  </p>
                  <h3 className="text-base font-extrabold text-[#121A14]">
                    {player.displayName}님의 다음 판 성장 미션
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] text-[#121A14] border border-[#E1E5DC] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#4D7C0F]" />
                  <span>목표 추가</span>
                </button>
              </div>

              {showCustomForm && (
                <form
                  onSubmit={handleSubmitCustomMission}
                  className="p-5 sm:px-6 bg-[#F7F8F5] border-b border-[#E1E5DC] space-y-3"
                >
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5A665C]">
                      성장 미션 제목
                    </label>
                    <input
                      type="text"
                      required
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="예: 첫 용 1분 전 제어와드 1개 챙기기"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#5A665C]">
                        달성 목표 수치
                      </label>
                      <input
                        type="text"
                        value={customGoal}
                        onChange={(e) => setCustomGoal(e.target.value)}
                        placeholder="예: 경기당 3개 이상"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#5A665C]">
                        실행 난이도
                      </label>
                      <select
                        value={customDifficulty}
                        onChange={(e) =>
                          setCustomDifficulty(e.target.value as DifficultyLevel)
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F]"
                      >
                        <option value="easy">1단계 · 바로 실행</option>
                        <option value="medium">2단계 · 습관 교정</option>
                        <option value="hard">3단계 · 팀 운영</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5A665C]">
                      구체적 실행 방법
                    </label>
                    <input
                      type="text"
                      value={customHow}
                      onChange={(e) => setCustomHow(e.target.value)}
                      placeholder="예: 귀환할 때마다 75G 확인하고 바로 구매"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(false)}
                      className="px-3 py-1.5 text-xs font-medium text-[#5A665C] hover:text-[#121A14] cursor-pointer"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      disabled={submittingCustom}
                      className="px-4 py-1.5 text-xs font-bold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] cursor-pointer disabled:opacity-60"
                    >
                      {submittingCustom ? '저장 중...' : '미션 저장'}
                    </button>
                  </div>
                </form>
              )}

              {personalActions.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs font-bold text-[#121A14]">
                    아직 등록된 개인 성장 미션이 없습니다.
                  </p>
                  <p className="text-xs text-[#5A665C] leading-relaxed">
                    위 개선 과제에서 &apos;내 성장 미션에 추가&apos;를 누르거나 직접 목표를 등록해 보세요.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E1E5DC]">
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
                          className="mt-0.5 text-[#5A665C] hover:text-[#4D7C0F] shrink-0 cursor-pointer"
                        >
                          {isDone ? (
                            <CheckSquare className="w-4 h-4 text-[#4D7C0F]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0 space-y-1">
                          <p
                            className={`text-xs font-bold ${
                              isDone ? 'line-through text-[#5A665C]' : 'text-[#121A14]'
                            }`}
                          >
                            {act.title}
                          </p>
                          <p className="text-[11px] font-mono text-[#5A665C] tabular-nums">
                            {DIFFICULTY_LABELS[act.difficulty]} · 현재 {act.currentValue} → 목표{' '}
                            {act.goalValue}
                          </p>
                          {act.howToExecute && (
                            <p className="text-xs text-[#5A665C] leading-relaxed">
                              {act.howToExecute}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteAction(act.id)}
                          aria-label="미션 삭제"
                          className="p-1 text-[#8A978C] hover:text-[#E11D48] shrink-0 cursor-pointer"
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

          {/* 4. Personal Death Heatmap + Recent Match Log */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-5 rp-card p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                  PERSONAL HEATMAP
                </p>
                <h3 className="text-base font-extrabold text-[#121A14]">
                  {player.displayName}님의 포지셔닝 &amp; 생존 개선 지도
                </h3>
              </div>

              <DeathHeatmap
                events={memberDeathEvents}
                ddragonVersion={ddragonVersion}
                lockedMemberKey={effectiveKey}
              />

              {growthProfile.topDeathZones.length > 0 && (
                <div className="border-t border-[#E1E5DC] pt-4 space-y-3">
                  <p className="text-xs font-bold text-[#121A14]">
                    안전 동선만 다듬으면 바로 생존율이 오를 구역
                  </p>
                  <div className="space-y-2.5">
                    {growthProfile.topDeathZones.map((z) => (
                      <div key={z.zoneLabel} className="rp-card-subtle p-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#B45309]">{z.zoneLabel}</span>
                          <span className="font-mono text-[11px] text-[#5A665C] tabular-nums">
                            최근 {z.count}회 기록
                          </span>
                        </div>
                        <p className="text-[#2B372E] leading-relaxed">{z.tip}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Personal Recent Match Log */}
            <section className="xl:col-span-7 rp-card overflow-hidden">
              <div className="p-5 sm:px-6 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                    RECENT MATCH LOG
                  </p>
                  <h3 className="text-base font-extrabold text-[#121A14]">
                    최근 {growthProfile.recentLogs.length}경기 상세 기록 (클릭 시 경기 타임라인 이동)
                  </h3>
                </div>
              </div>

              <div className="divide-y divide-[#E1E5DC]">
                {growthProfile.recentLogs.map((log) => {
                  const dateStr = formatKstDateTime(log.gameCreation);
                  return (
                    <button
                      key={log.matchId}
                      type="button"
                      onClick={() => onInspectMatch(log.matchId)}
                      className="w-full text-left p-4 sm:px-6 hover:bg-[#F7F8F5] transition-colors cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                              log.win
                                ? 'bg-[#ECFCCB] text-[#3F6212]'
                                : 'bg-[#FFE4E6] text-[#BE123C]'
                            }`}
                          >
                            {log.win ? '승리' : '패배'}
                          </span>
                          <span className="font-mono font-bold text-[#4D7C0F]">
                            {ROLE_LABELS[log.role]}
                          </span>
                          <span className="font-extrabold text-[#121A14]">
                            {log.championName}
                          </span>
                          <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                          <span className="font-mono text-[#5A665C] tabular-nums">
                            {dateStr} ({formatSecToMinSec(log.gameDurationSec)})
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                          <span className="font-bold text-[#121A14]">
                            {log.kills}/{log.deaths}/{log.assists}
                          </span>
                          <span
                            className={
                              log.goldDiff15 >= 0
                                ? 'text-[#3F6212] font-bold'
                                : 'text-[#B45309] font-bold'
                            }
                          >
                            15분 {formatSigned(log.goldDiff15)}G
                          </span>
                          <span className="text-[#5A665C]">와드 {log.controlWardsBought}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#8A978C] group-hover:text-[#121A14] transition-colors" />
                        </div>
                      </div>

                      <p className="mt-1.5 text-xs text-[#5A665C] leading-relaxed">
                        {log.growthNote}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
