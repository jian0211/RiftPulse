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
  Activity,
  AlertTriangle,
  Award,
  Calendar,
  Check,
  CheckSquare,
  ChevronRight,
  Clock,
  Filter,
  Flame,
  Link2,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Square,
  Swords,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { DeathHeatmap } from './DeathHeatmap';
import { CumulativeRoleMasteryCard } from './RoleScorecardTable';
import {
  computeMemberGrowthProfile,
  computeTeamAnalytics,
  DIFFICULTY_LABELS,
  formatSecToMinSec,
  formatSigned,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import { computeMemberProfileDeepDive } from '../lib/memberProfileAnalytics';
import { computeMemberRoleMastery } from '../lib/roleBenchmarks';
import { DIAGNOSTIC_QUADRANTS_META } from '../lib/winPillars';
import {
  countMatchesBySeason,
  filterMatchesBySeason,
  formatMatchPatch,
  getSeasonDefinition,
  SEASON_DEFINITIONS,
  SeasonFilterId,
} from '../lib/seasons';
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

type ProfileSubTab = 'profile' | 'coaching' | 'matches';

function gradeBadgeLightClass(grade: string): string {
  if (grade.startsWith('S')) {
    return 'bg-[#132118] text-[#84CC16] border-[#132118]';
  }
  if (grade.startsWith('A')) {
    return 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]';
  }
  if (grade.startsWith('B')) {
    return 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]';
  }
  return 'bg-[#FFE4E6] text-[#BE123C] border-[#FDA4AF]';
}

function gradeBadgeAnchorClass(grade: string): string {
  if (grade.startsWith('S')) {
    return 'bg-[#84CC16] text-[#121A14] border-[#BEF264]';
  }
  if (grade.startsWith('A')) {
    return 'bg-[#ECFCCB] text-[#3F6212] border-[#84CC16]';
  }
  if (grade.startsWith('B')) {
    return 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]';
  }
  return 'bg-[#FFE4E6] text-[#BE123C] border-[#FDA4AF]';
}

function winRateTextClass(wr: number): string {
  if (wr >= 60) return 'text-[#3F6212]';
  if (wr >= 50) return 'text-[#4D7C0F]';
  if (wr >= 40) return 'text-[#5A665C]';
  return 'text-[#E11D48]';
}

function winRateBarClass(wr: number): string {
  if (wr >= 60) return 'bg-[#4D7C0F]';
  if (wr >= 50) return 'bg-[#84CC16]';
  if (wr >= 40) return 'bg-[#94A397]';
  return 'bg-[#E11D48]';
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
}) => {
  const [seasonFilter, setSeasonFilter] = useState<SeasonFilterId>('2026');
  const [activeTab, setActiveTab] = useState<ProfileSubTab>('profile');
  const [selectedMasteryRole, setSelectedMasteryRole] = useState<Role | undefined>(undefined);
  const [showAllChamps, setShowAllChamps] = useState(false);

  // Match Log Filters
  const [logRoleFilter, setLogRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [logChampFilter, setLogChampFilter] = useState<string>('ALL');
  const [logResultFilter, setLogResultFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');

  // Personal Mission UI state
  const [linkCopied, setLinkCopied] = useState(false);
  const [addingMissionKey, setAddingMissionKey] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customGoal, setCustomGoal] = useState('');
  const [customHow, setCustomHow] = useState('');
  const [customDifficulty, setCustomDifficulty] = useState<DifficultyLevel>('easy');
  const [submittingCustom, setSubmittingCustom] = useState(false);

  const seasonCounts = useMemo(() => countMatchesBySeason(matches), [matches]);

  const effectiveSeason: SeasonFilterId =
    seasonFilter !== 'all' && seasonCounts[seasonFilter] === 0 && matches.length > 0
      ? 'all'
      : seasonFilter;

  const seasonDef = getSeasonDefinition(effectiveSeason);

  const seasonMatches = useMemo(
    () => filterMatchesBySeason(matches, effectiveSeason),
    [matches, effectiveSeason]
  );

  const scopedSummary = useMemo(() => {
    if (effectiveSeason === 'all' || seasonMatches.length === matches.length) {
      return summary;
    }
    return computeTeamAnalytics(seasonMatches, roster);
  }, [effectiveSeason, seasonMatches, matches.length, summary, roster]);

  const effectiveKey = scopedSummary.memberAggregates[selectedMemberKey]
    ? selectedMemberKey
    : scopedSummary.memberOrder[0] || summary.memberOrder[0] || '';
  const player = scopedSummary.memberAggregates[effectiveKey];

  useEffect(() => {
    setSelectedMasteryRole(undefined);
    setShowAllChamps(false);
    setLogRoleFilter('ALL');
    setLogChampFilter('ALL');
    setLogResultFilter('ALL');
  }, [effectiveKey, effectiveSeason]);

  const growthProfile = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberGrowthProfile(effectiveKey, scopedSummary, seasonMatches);
  }, [effectiveKey, player, scopedSummary, seasonMatches]);

  const roleMastery = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberRoleMastery(seasonMatches, effectiveKey, selectedMasteryRole);
  }, [effectiveKey, player, seasonMatches, selectedMasteryRole]);

  const deepDive = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberProfileDeepDive(effectiveKey, seasonMatches, scopedSummary, roster);
  }, [effectiveKey, player, seasonMatches, scopedSummary, roster]);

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
    return seasonMatches.flatMap((m) =>
      m.deathEvents.filter((d) => d.victimMemberKey === effectiveKey)
    );
  }, [seasonMatches, effectiveKey]);

  const filteredLogs = useMemo(() => {
    if (!deepDive) return [];
    return deepDive.enrichedLogs.filter((log) => {
      if (logRoleFilter !== 'ALL' && log.role !== logRoleFilter) return false;
      if (logChampFilter !== 'ALL' && log.championName !== logChampFilter) return false;
      if (logResultFilter === 'WIN' && !log.win) return false;
      if (logResultFilter === 'LOSS' && log.win) return false;
      return true;
    });
  }, [deepDive, logRoleFilter, logChampFilter, logResultFilter]);

  const jumpToChampLogs = (championName: string) => {
    setLogRoleFilter('ALL');
    setLogChampFilter(championName);
    setLogResultFilter('ALL');
    setActiveTab('matches');
  };

  const jumpToRoleLogs = (role: Role) => {
    setLogRoleFilter(role);
    setLogChampFilter('ALL');
    setLogResultFilter('ALL');
    setActiveTab('matches');
  };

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
        분석된 자유랭크 경기가 없어 개인 리포트를 표시할 수 없습니다. 설정 탭에서 ‘시즌 자랭 동기화’로 팀 자유랭크 경기를 먼저 불러와 주세요.
      </div>
    );
  }

  const displayedGrade = aiPrescription?.grade || deepDive?.overallGrade || '-';
  const displayedChampions = deepDive
    ? showAllChamps
      ? deepDive.championPool
      : deepDive.championPool.slice(0, 7)
    : [];

  return (
    <div className="space-y-6">
      {/* Mobile / Tablet Quick Member Switcher */}
      <div className="lg:hidden flex items-center gap-1.5 p-1.5 bg-white border border-[#E1E5DC] rounded-full overflow-x-auto">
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

      {/* Season Filter Strip (Team Ranked Flex 5v5 Only) */}
      <div className="rp-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#4D7C0F] mr-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>팀 자랭 시즌</span>
          </span>
          {SEASON_DEFINITIONS.map((s) => {
            const count = seasonCounts[s.id];
            const active = effectiveSeason === s.id;
            const disabled = count === 0 && s.id !== 'all';
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                onClick={() => setSeasonFilter(s.id)}
                className={`px-3 py-1.5 text-xs rounded-full transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#132118] text-[#84CC16] font-extrabold cursor-pointer'
                    : disabled
                      ? 'text-[#A0ACA2] bg-[#F7F8F5] border border-[#E1E5DC]/60 cursor-not-allowed'
                      : 'text-[#5A665C] bg-[#F7F8F5] hover:bg-[#ECFCCB]/70 hover:text-[#121A14] border border-[#E1E5DC] font-semibold cursor-pointer'
                }`}
              >
                <span>{s.shortLabel}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#D9F99D]' : 'text-[#8A978C]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-[#5A665C] font-mono font-semibold tabular-nums">
          자유랭크 5:5 (3인+) · {seasonDef.periodLabel}
        </span>
      </div>

      {/* 1. Player Profile Hero Card (Deep Forest Ink Anchor + White KPI Strip) */}
      <section className="rp-card overflow-hidden">
        <div className="p-5 sm:p-6 bg-[#132118] text-[#F7FAF7] border-b border-[#2A4534] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            {/* Avatar + Identity */}
            <div className="flex items-start gap-4 min-w-0 flex-1">
              <div className="relative shrink-0">
                {deepDive?.mostPlayedChampion ? (
                  <ChampionAvatar
                    championName={deepDive.mostPlayedChampion}
                    ddragonVersion={ddragonVersion}
                    size="lg"
                    className="!w-16 !h-16 !rounded-2xl !border-2 !border-[#84CC16]/80 !bg-[#1B2F22] shadow-lg shadow-black/40"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-[#1B2F22] border border-[#2A4534] flex items-center justify-center font-display text-lg font-extrabold text-[#84CC16]">
                    {player.displayName.slice(0, 2)}
                  </div>
                )}
                {player.games > 0 && (
                  <span
                    title={`누적 역할 수행 평균 ${deepDive?.avgRoleScore ?? '-'}점`}
                    className={`absolute -bottom-2 -right-2 px-2 py-0.5 text-[11px] font-mono font-extrabold rounded-full border shadow-md ${gradeBadgeAnchorClass(displayedGrade)}`}
                  >
                    {displayedGrade}
                  </span>
                )}
              </div>

              <div className="min-w-0 space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <h2 className="text-xl sm:text-2xl font-display font-extrabold text-[#F7FAF7] tracking-tight leading-none">
                    {player.displayName}
                  </h2>
                  <span className="font-mono text-xs text-[#A3B8A9] tabular-nums">
                    {player.gameName}#{player.tagLine}
                  </span>
                  {player.roleSummary && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#D9F99D] font-semibold">
                      {player.roleSummary}
                    </span>
                  )}
                  {activePlaystyleTitle && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#84CC16] text-[#121A14] font-extrabold">
                      {activePlaystyleTitle}
                    </span>
                  )}
                  {isAiBacked && aiReport && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#FDE047] font-semibold">
                      <Sparkles className="w-3 h-3" />
                      AI 감독 ({aiReport.matchCount}경기)
                    </span>
                  )}
                </div>

                {activeBannerTitle && (
                  <p className="text-sm sm:text-base font-bold text-[#F7FAF7] leading-snug">
                    {activeBannerTitle}
                  </p>
                )}

                {activeTopImprovement && (
                  <div className="flex flex-wrap items-baseline gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-[#E11D48]/25 text-[#FDA4AF] font-bold shrink-0">
                      #1 최우선 과제
                    </span>
                    <span className="text-[#D5E3D8] font-medium">{activeTopImprovement}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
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
                      : 'AI 맞춤 진단'}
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
                    <span className="text-[#D9F99D]">복사됨</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#84CC16]" />
                    <span>프로필 링크</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Porofessor-style Trait Badges + Recent 10-Game Form Strip */}
          {deepDive && (
            <div className="pt-3.5 border-t border-[#2A4534] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              {/* Trait Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {deepDive.traits.map((tag) => {
                  const style =
                    tag.tone === 'award'
                      ? 'bg-[#84CC16]/20 border-[#84CC16]/55 text-[#D9F99D]'
                      : tag.tone === 'strength'
                        ? 'bg-[#1B2F22] border-[#2A4534] text-[#84CC16]'
                        : tag.tone === 'caution'
                          ? 'bg-[#E11D48]/20 border-[#FB7185]/45 text-[#FDA4AF]'
                          : 'bg-[#1B2F22] border-[#2A4534] text-[#C5D6C9]';
                  return (
                    <span
                      key={tag.key}
                      title={tag.detail}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-full border ${style}`}
                    >
                      {tag.tone === 'award' && <Award className="w-3 h-3 shrink-0" />}
                      {tag.tone === 'caution' && <AlertTriangle className="w-3 h-3 shrink-0" />}
                      <span>{tag.label}</span>
                    </span>
                  );
                })}
              </div>

              {/* Recent 10-Game Form + Streak + Consistency */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <div
                  className="flex items-center gap-1"
                  title="최근 경기 폼 (왼쪽이 최신 · 클릭 시 리플레이 이동)"
                >
                  {deepDive.recentForm.games.map((g) => (
                    <button
                      key={g.matchId}
                      type="button"
                      onClick={() => onInspectMatch(g.matchId)}
                      title={`${g.win ? '승리' : '패배'} · ${ROLE_LABELS[g.role]} ${g.championName} (${g.kills}/${g.deaths}/${g.assists}) · 역할 ${g.roleScore}점(${g.roleGrade})`}
                      className={`w-6 h-6 rounded-lg text-[10px] font-mono font-extrabold border transition-transform hover:scale-110 cursor-pointer ${
                        g.win
                          ? 'bg-[#84CC16]/25 border-[#84CC16]/60 text-[#D9F99D]'
                          : 'bg-[#E11D48]/20 border-[#FB7185]/45 text-[#FDA4AF]'
                      }`}
                    >
                      {g.win ? 'W' : 'L'}
                    </button>
                  ))}
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    deepDive.recentForm.streakTone === 'win'
                      ? 'bg-[#84CC16]/20 border-[#84CC16]/50 text-[#D9F99D]'
                      : deepDive.recentForm.streakTone === 'loss'
                        ? 'bg-[#E11D48]/20 border-[#FB7185]/45 text-[#FDA4AF]'
                        : 'bg-[#1B2F22] border-[#2A4534] text-[#C5D6C9]'
                  }`}
                >
                  {deepDive.recentForm.streakLabel}
                </span>
                <span
                  title={`경기별 역할 점수 표준편차 ±${deepDive.recentForm.scoreStdDev}점`}
                  className="text-[11px] font-mono text-[#A3B8A9] tabular-nums"
                >
                  일관성 <strong className="text-[#F7FAF7]">{deepDive.recentForm.consistencyScore}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 4-Column White KPI Strip */}
        {player.games > 0 && growthProfile && deepDive && (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E1E5DC] bg-white">
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">
                {seasonDef.shortLabel} 자랭 승률
              </p>
              <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#121A14]">
                <span className={winRateTextClass(player.winRate)}>{player.winRate}%</span>{' '}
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
                  ({player.avgKills}/{player.avgDeaths}/{player.avgAssists} · KP {player.avgKp}%)
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">15분 맞라인 격차</p>
              <p
                className={`font-mono text-lg font-extrabold tabular-nums mt-1 ${
                  player.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                }`}
              >
                {formatSigned(player.avgGoldDiff15)}G{' '}
                <span className="text-xs font-medium text-[#5A665C]">
                  · CS {formatSigned(player.avgCsDiff15, 1)}
                </span>
              </p>
            </div>
            <div className="p-4 sm:px-6">
              <p className="text-[11px] font-semibold text-[#5A665C]">
                역할 수행 점수 · 킬 직결 유효 딜
              </p>
              <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#121A14]">
                {deepDive.avgRoleScore}점{' '}
                <span className="text-xs font-medium text-[#5A665C]">
                  ({deepDive.overallGrade}) · 유효 딜{' '}
                  {growthProfile.meaningfulImpact.effectiveDamageRatio}%
                </span>
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Empty state if member has 0 matches in selected season */}
      {player.games === 0 || !growthProfile || !deepDive ? (
        <div className="rp-card p-10 text-center space-y-3">
          <p className="text-sm text-[#121A14] font-semibold">
            선택한 <strong className="text-[#4D7C0F]">{seasonDef.label}</strong> 기간에{' '}
            <strong>{player.displayName}</strong>님의 팀 자유랭크 출전 기록이 없습니다.
          </p>
          <p className="text-xs text-[#5A665C]">
            다른 시즌 필터를 선택하거나 설정 탭에서 시즌 자유랭크 동기화를 실행해 주세요.
          </p>
        </div>
      ) : (
        <>
          {/* 2. Pill Sub-Tab Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 bg-white border border-[#E1E5DC] p-1 rounded-full shadow-xs">
              {(
                [
                  { id: 'profile', label: '프로필 · 챔프 · 상성', icon: Swords },
                  { id: 'coaching', label: '정밀 분석 · 코칭', icon: Activity },
                  {
                    id: 'matches',
                    label: `경기 로그 (${deepDive.enrichedLogs.length})`,
                    icon: Clock,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#132118] text-[#84CC16]'
                        : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <span className="px-3 py-1 rounded-full bg-white border border-[#E1E5DC] text-xs text-[#5A665C] font-medium">
              {deepDive.poolStyleLabel} ·{' '}
              <span className="font-mono font-bold text-[#121A14]">
                {deepDive.totalGames}경기 {deepDive.uniqueChampionCount}챔프
              </span>
            </span>
          </div>

          {/* ================================================================= */}
          {/* TAB 1: PROFILE · CHAMPIONS · MATCHUPS · DUO CHEMISTRY             */}
          {/* ================================================================= */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN (5 cols): Roles + Duo Chemistry + Side/Duration Splits */}
              <div className="xl:col-span-5 space-y-6">
                {/* 1) Role Breakdown */}
                <section className="rp-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E1E5DC] flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                        ROLE BREAKDOWN
                      </p>
                      <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
                        포지션별 승률 · 라인전 · 역할 점수
                      </h3>
                    </div>
                    <span className="text-[11px] text-[#5A665C]">클릭 시 경기 필터</span>
                  </div>

                  <div className="divide-y divide-[#E1E5DC]">
                    {deepDive.roleBreakdown.map((rb) => (
                      <button
                        key={rb.role}
                        type="button"
                        onClick={() => jumpToRoleLogs(rb.role)}
                        className="w-full text-left px-5 py-3.5 hover:bg-[#F7F8F5] transition-colors space-y-2 cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-2.5 py-0.5 text-[11px] font-mono font-extrabold rounded-full bg-[#132118] text-[#84CC16]">
                              {rb.label}
                            </span>
                            <span className="text-xs font-mono font-semibold text-[#121A14] tabular-nums">
                              {rb.games}경기 ({rb.pickRate}%)
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-mono font-extrabold rounded-full border ${gradeBadgeLightClass(rb.roleGrade)}`}
                            >
                              {rb.avgRoleScore} · {rb.roleGrade}
                            </span>
                          </div>
                          <div className="text-right font-mono tabular-nums text-xs shrink-0">
                            <span className={`font-extrabold ${winRateTextClass(rb.winRate)}`}>
                              {rb.winRate}%
                            </span>
                            <span className="text-[#5A665C] ml-1.5">
                              {rb.wins}승 {rb.losses}패
                            </span>
                          </div>
                        </div>

                        <div className="h-2 w-full bg-[#EDF1E8] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${winRateBarClass(rb.winRate)}`}
                            style={{ width: `${Math.max(8, rb.winRate)}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#5A665C]">
                          <div className="flex items-center gap-2.5">
                            <span>KDA {rb.avgKda}</span>
                            <span
                              className={`font-bold ${
                                rb.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                              }`}
                            >
                              15분 {formatSigned(rb.avgGoldDiff15)}G
                            </span>
                            <span>KP {rb.avgKp}%</span>
                          </div>
                          {rb.topChampions.length > 0 && (
                            <span className="font-sans text-[#5A665C] truncate max-w-[140px]">
                              주력: {rb.topChampions.join(', ')}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* 2) Teammate Duo Chemistry */}
                <section className="rp-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E1E5DC] flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-[#4D7C0F] inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>SQUAD CHEMISTRY</span>
                      </p>
                      <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
                        우리 팀원별 함께 출전 승률
                      </h3>
                    </div>
                    <span className="text-[11px] text-[#5A665C] font-mono font-semibold">
                      본인 평균 {player.winRate}%
                    </span>
                  </div>

                  {deepDive.teammateSynergies.length === 0 ? (
                    <div className="p-5 text-xs text-[#5A665C] text-center">
                      함께 출전한 팀원 기록이 없습니다.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E1E5DC]">
                      {deepDive.teammateSynergies.map((syn, idx) => (
                        <button
                          key={syn.memberKey}
                          type="button"
                          onClick={() => onSelectMember(syn.memberKey)}
                          className="w-full text-left px-5 py-3 hover:bg-[#F7F8F5] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-[#121A14] group-hover:text-[#4D7C0F] transition-colors">
                                {syn.displayName}
                              </span>
                              {idx === 0 && syn.games >= 3 && syn.winRate >= 50 && (
                                <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-full bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]">
                                  베스트 파트너
                                </span>
                              )}
                              <span className="text-[10px] font-mono text-[#5A665C]">
                                {syn.topRolesPair}
                              </span>
                            </div>
                            <p className="text-[11px] font-mono text-[#5A665C] tabular-nums">
                              {syn.games}경기 ({syn.wins}승 {syn.losses}패) · 합산 KP {syn.avgCombinedKp}%
                            </p>
                          </div>

                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className={`text-sm font-extrabold ${winRateTextClass(syn.winRate)}`}>
                              {syn.winRate}%
                            </div>
                            <div
                              className={`text-[10px] font-bold ${
                                syn.deltaFromOwnWinRate >= 0
                                  ? 'text-[#3F6212]'
                                  : 'text-[#E11D48]'
                              }`}
                            >
                              평균 대비 {formatSigned(syn.deltaFromOwnWinRate)}%p
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* 3) Side (Blue/Red), Game Duration & Comp Splits */}
                <section className="rp-card p-5 space-y-4">
                  <div>
                    <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                      MATCH CONDITIONS
                    </p>
                    <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
                      진영 · 시간대 · 팀 조합별 승률
                    </h3>
                  </div>

                  {/* Blue vs Red */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {deepDive.conditionSplits.sides.map((side) => (
                      <div
                        key={side.key}
                        className={`p-3.5 rounded-2xl border ${
                          side.key === 'blue'
                            ? 'bg-sky-50/80 border-sky-200'
                            : 'bg-rose-50/70 border-rose-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span
                            className={`font-extrabold ${
                              side.key === 'blue' ? 'text-sky-700' : 'text-rose-700'
                            }`}
                          >
                            {side.label}
                          </span>
                          <span className="font-mono text-[#5A665C] tabular-nums">
                            {side.games}판
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                          <span
                            className={`text-base font-extrabold ${
                              side.games > 0 ? winRateTextClass(side.winRate) : 'text-[#8A978C]'
                            }`}
                          >
                            {side.games > 0 ? `${side.winRate}%` : '-'}
                          </span>
                          <span className="text-[11px] text-[#5A665C]">
                            {side.wins}승 {side.games - side.wins}패
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Game Length */}
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-bold text-[#5A665C]">경기 시간대별 승률</p>
                    <div className="grid grid-cols-3 gap-2">
                      {deepDive.conditionSplits.durations.map((dur) => (
                        <div
                          key={dur.key}
                          className="rp-card-subtle p-3 text-center space-y-1"
                        >
                          <p className="text-[11px] font-bold text-[#121A14]">{dur.label}</p>
                          <p className="text-[10px] text-[#5A665C]">{dur.sublabel}</p>
                          <p
                            className={`font-mono text-sm font-extrabold tabular-nums ${
                              dur.games > 0 ? winRateTextClass(dur.winRate) : 'text-[#8A978C]'
                            }`}
                          >
                            {dur.games > 0 ? `${dur.winRate}%` : '—'}
                          </p>
                          <p className="font-mono text-[10px] text-[#5A665C] tabular-nums">
                            {dur.wins}승 {dur.games - dur.wins}패
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Team Comp Tag Splits */}
                  {deepDive.conditionSplits.comps.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[#E1E5DC]">
                      <p className="text-[11px] font-bold text-[#5A665C]">팀 조합 스타일별 승률</p>
                      <div className="space-y-1.5">
                        {deepDive.conditionSplits.comps.slice(0, 4).map((comp) => (
                          <div
                            key={comp.key}
                            className="flex items-center justify-between text-xs py-1"
                          >
                            <span className="text-[#121A14] font-medium truncate pr-2">
                              {comp.label}
                            </span>
                            <span className="font-mono tabular-nums shrink-0">
                              <span className={`font-extrabold ${winRateTextClass(comp.winRate)}`}>
                                {comp.winRate}%
                              </span>
                              <span className="text-[#5A665C] ml-1.5 text-[11px]">
                                ({comp.wins}승 {comp.games - comp.wins}패)
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* RIGHT COLUMN (7 cols): Champion Pool + Archetype Mastery + Matchup/Weakness */}
              <div className="xl:col-span-7 space-y-6">
                {/* 1) Champion Pool Table with Portraits */}
                <section className="rp-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                        CHAMPION POOL · {deepDive.uniqueChampionCount}종
                      </p>
                      <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
                        {player.displayName}님의 모스트 챔피언 성적
                      </h3>
                    </div>
                    <span className="text-[11px] text-[#5A665C]">
                      챔피언 클릭 시 경기 로그 이동
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
                          <th className="py-2.5 px-4 font-bold">챔피언</th>
                          <th className="py-2.5 px-3 font-bold text-right">승률 · 전적</th>
                          <th className="py-2.5 px-3 font-bold text-right">KDA</th>
                          <th className="py-2.5 px-3 font-bold text-right">15분 골드차</th>
                          <th className="py-2.5 px-3 font-bold text-right">CS/분 · 딜%</th>
                          <th className="py-2.5 px-4 font-bold text-right">역할 점수</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E1E5DC]">
                        {displayedChampions.map((ch) => (
                          <tr
                            key={ch.championName}
                            onClick={() => jumpToChampLogs(ch.championName)}
                            className="hover:bg-[#F7F8F5] transition-colors cursor-pointer group"
                          >
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <ChampionAvatar
                                  championName={ch.championName}
                                  ddragonVersion={ddragonVersion}
                                  size="sm"
                                  tone="neutral"
                                />
                                <div className="min-w-0">
                                  <p className="font-extrabold text-[#121A14] group-hover:text-[#4D7C0F] transition-colors truncate">
                                    {ch.championName}
                                  </p>
                                  <p className="text-[10px] text-[#5A665C] flex items-center gap-1">
                                    <span className="font-mono font-bold text-[#4D7C0F]">
                                      {ROLE_LABELS[ch.primaryRole]}
                                    </span>
                                    <span>·</span>
                                    <span>{ch.archetypeTag}</span>
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              <div className={`font-extrabold ${winRateTextClass(ch.winRate)}`}>
                                {ch.winRate}%
                              </div>
                              <div className="text-[10px] text-[#5A665C]">
                                {ch.wins}승 {ch.losses}패 ({ch.games}판)
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              <div className="font-bold text-[#121A14]">{ch.kda}:1</div>
                              <div className="text-[10px] text-[#5A665C]">
                                {ch.avgKills}/{ch.avgDeaths}/{ch.avgAssists}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              <div
                                className={`font-bold ${
                                  ch.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                                }`}
                              >
                                {formatSigned(ch.avgGoldDiff15)}G
                              </div>
                              <div className="text-[10px] text-[#5A665C]">
                                CS {formatSigned(ch.avgCsDiff15, 1)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-[#121A14]">{ch.avgCspm}/m</div>
                              <div className="text-[10px] text-[#5A665C]">
                                딜 {ch.avgDamageShare}% · KP {ch.avgKp}%
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 text-[11px] font-extrabold rounded-full border ${gradeBadgeLightClass(ch.roleGrade)}`}
                              >
                                {ch.avgRoleScore} ({ch.roleGrade})
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {deepDive.championPool.length > 7 && (
                    <div className="px-5 py-3 border-t border-[#E1E5DC] bg-[#F7F8F5] text-center">
                      <button
                        type="button"
                        onClick={() => setShowAllChamps((prev) => !prev)}
                        className="text-xs font-bold text-[#4D7C0F] hover:text-[#3F6212] cursor-pointer"
                      >
                        {showAllChamps
                          ? '상위 7개만 접기'
                          : `전체 ${deepDive.championPool.length}개 챔피언 모두 보기`}
                      </button>
                    </div>
                  )}

                  {/* My Champion Archetype Strip */}
                  {deepDive.myArchetypes.length > 0 && (
                    <div className="px-5 py-4 border-t border-[#E1E5DC] bg-[#F7F8F5] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#121A14]">
                          내가 다루는 챔피언 스타일(아키타입)별 성적
                        </p>
                        <span className="text-[11px] text-[#5A665C]">{deepDive.poolStyleHint}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {deepDive.myArchetypes.slice(0, 6).map((arch) => (
                          <div
                            key={arch.archetypeId}
                            className="p-3 rounded-2xl bg-white border border-[#E1E5DC] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1 text-xs">
                              <span className="font-bold text-[#121A14] truncate">
                                {ROLE_LABELS[arch.role]} · {arch.shortTag}
                              </span>
                              <span
                                className={`font-mono font-extrabold tabular-nums ${winRateTextClass(arch.winRate)}`}
                              >
                                {arch.winRate}%
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono text-[#5A665C] tabular-nums">
                              <span>
                                {arch.wins}승 {arch.losses}패 · KDA {arch.avgKda}
                              </span>
                              <span
                                className={`font-bold ${
                                  arch.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                                }`}
                              >
                                {formatSigned(arch.avgGoldDiff15)}G
                              </span>
                            </div>
                            <p className="text-[10px] text-[#5A665C] truncate">
                              {arch.champions.join(', ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* 2) Opponent Matchup & Weakness Analysis ("이런 챔프에 약하다") */}
                <section className="rp-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2 bg-[#FFE4E6]/25">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-[#E11D48] inline-flex items-center gap-1">
                        <Target className="w-3 h-3" />
                        <span>MATCHUP &amp; WEAKNESS</span>
                      </p>
                      <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
                        어떤 상대 유형·챔피언에게 약하고 강한가?
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-[#5A665C] tabular-nums">
                      맞라인 대조 {deepDive.matchupAnalysis.comparedGames}경기 기준
                    </span>
                  </div>

                  {deepDive.matchupAnalysis.comparedGames === 0 ? (
                    <div className="p-6 text-xs text-[#5A665C] text-center">
                      상대 맞라이너 데이터가 없어 상성 분석을 표시할 수 없습니다.
                    </div>
                  ) : (
                    <div className="p-5 space-y-5">
                      {/* Summary Callout: Weakest vs Strongest Enemy Archetype */}
                      {(deepDive.matchupAnalysis.weakestArchetype ||
                        deepDive.matchupAnalysis.strongestArchetype) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {deepDive.matchupAnalysis.weakestArchetype && (
                            <div className="p-4 rounded-2xl bg-[#FFE4E6]/45 border border-[#FDA4AF]/70 space-y-1">
                              <p className="text-[11px] font-extrabold text-[#BE123C]">
                                가장 까다로운 상대 유형
                              </p>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-sm font-extrabold text-[#121A14]">
                                  vs {deepDive.matchupAnalysis.weakestArchetype.label}
                                </span>
                                <span className="font-mono text-xs font-extrabold text-[#E11D48] tabular-nums">
                                  승률 {deepDive.matchupAnalysis.weakestArchetype.winRate}% (
                                  {deepDive.matchupAnalysis.weakestArchetype.wins}승{' '}
                                  {deepDive.matchupAnalysis.weakestArchetype.losses}패)
                                </span>
                              </div>
                              <p className="text-[11px] text-[#5A665C] font-mono tabular-nums">
                                15분 평균{' '}
                                {formatSigned(
                                  deepDive.matchupAnalysis.weakestArchetype.avgGoldDiff15
                                )}
                                G · 대표:{' '}
                                {deepDive.matchupAnalysis.weakestArchetype.sampleEnemies.join(', ')}
                              </p>
                            </div>
                          )}

                          {deepDive.matchupAnalysis.strongestArchetype && (
                            <div className="p-4 rounded-2xl bg-[#ECFCCB]/60 border border-[#BEF264] space-y-1">
                              <p className="text-[11px] font-extrabold text-[#3F6212]">
                                가장 자신 있는 상대 유형
                              </p>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-sm font-extrabold text-[#121A14]">
                                  vs {deepDive.matchupAnalysis.strongestArchetype.label}
                                </span>
                                <span className="font-mono text-xs font-extrabold text-[#3F6212] tabular-nums">
                                  승률 {deepDive.matchupAnalysis.strongestArchetype.winRate}% (
                                  {deepDive.matchupAnalysis.strongestArchetype.wins}승{' '}
                                  {deepDive.matchupAnalysis.strongestArchetype.losses}패)
                                </span>
                              </div>
                              <p className="text-[11px] text-[#5A665C] font-mono tabular-nums">
                                15분 평균{' '}
                                {formatSigned(
                                  deepDive.matchupAnalysis.strongestArchetype.avgGoldDiff15
                                )}
                                G · 대표:{' '}
                                {deepDive.matchupAnalysis.strongestArchetype.sampleEnemies.join(
                                  ', '
                                )}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Enemy Archetype Matchup Bars */}
                      {deepDive.matchupAnalysis.vsEnemyArchetypes.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-extrabold text-[#121A14]">
                            상대 맞라이너 유형(아키타입)별 상성
                          </p>
                          <div className="space-y-2">
                            {deepDive.matchupAnalysis.vsEnemyArchetypes.slice(0, 6).map((ea) => (
                              <div
                                key={ea.archetypeId}
                                className="rp-card-subtle p-3 space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-bold text-[#121A14]">
                                      vs {ea.label}
                                    </span>
                                    <span className="text-[11px] text-[#5A665C] truncate">
                                      ({ea.sampleEnemies.join(', ')})
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2.5 font-mono tabular-nums shrink-0">
                                    <span
                                      className={`font-bold ${
                                        ea.avgGoldDiff15 >= 0
                                          ? 'text-[#3F6212]'
                                          : 'text-[#E11D48]'
                                      }`}
                                    >
                                      15분 {formatSigned(ea.avgGoldDiff15)}G
                                    </span>
                                    <span className={`font-extrabold ${winRateTextClass(ea.winRate)}`}>
                                      {ea.winRate}%
                                    </span>
                                    <span className="text-[11px] text-[#5A665C]">
                                      {ea.wins}승 {ea.losses}패
                                    </span>
                                  </div>
                                </div>
                                <div className="h-1.5 w-full bg-[#E6EBE0] rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${winRateBarClass(ea.winRate)}`}
                                    style={{ width: `${Math.max(6, ea.winRate)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Hardest vs Best Specific Enemy Champions */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E1E5DC]">
                        {/* Hardest Matchups */}
                        <div className="space-y-2.5">
                          <p className="text-xs font-extrabold text-[#E11D48] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>주의해야 할 맞라이너 (약세 TOP 4)</span>
                          </p>
                          {deepDive.matchupAnalysis.hardestMatchups.length === 0 ? (
                            <p className="text-xs text-[#5A665C] py-2">
                              뚜렷한 열세 맞라이너 기록이 없습니다.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {deepDive.matchupAnalysis.hardestMatchups.map((m) => (
                                <div
                                  key={m.championName}
                                  className="p-2.5 rounded-2xl bg-[#FFE4E6]/25 border border-[#FDA4AF]/60 flex items-center justify-between gap-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <ChampionAvatar
                                      championName={m.championName}
                                      ddragonVersion={ddragonVersion}
                                      size="sm"
                                      tone="enemy"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-extrabold text-[#121A14] truncate">
                                        {m.championName}
                                      </p>
                                      <p className="text-[10px] text-[#5A665C] truncate">
                                        {ROLE_LABELS[m.role]} · {m.archetypeTag}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div className="text-xs font-extrabold text-[#E11D48]">
                                      {m.wins}승 {m.losses}패 ({m.winRate}%)
                                    </div>
                                    <div
                                      className={`text-[10px] font-bold ${
                                        m.avgGoldDiff15 >= 0
                                          ? 'text-[#5A665C]'
                                          : 'text-[#BE123C]'
                                      }`}
                                    >
                                      15분 {formatSigned(m.avgGoldDiff15)}G
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Best Matchups */}
                        <div className="space-y-2.5">
                          <p className="text-xs font-extrabold text-[#3F6212] flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5" />
                            <span>자신 있는 맞라이너 (우세 TOP 4)</span>
                          </p>
                          {deepDive.matchupAnalysis.bestMatchups.length === 0 ? (
                            <p className="text-xs text-[#5A665C] py-2">
                              충분한 우세 맞라이너 표본이 아직 쌓이지 않았습니다.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {deepDive.matchupAnalysis.bestMatchups.map((m) => (
                                <div
                                  key={m.championName}
                                  className="p-2.5 rounded-2xl bg-[#ECFCCB]/40 border border-[#BEF264] flex items-center justify-between gap-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <ChampionAvatar
                                      championName={m.championName}
                                      ddragonVersion={ddragonVersion}
                                      size="sm"
                                      tone="ally"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-extrabold text-[#121A14] truncate">
                                        {m.championName}
                                      </p>
                                      <p className="text-[10px] text-[#5A665C] truncate">
                                        {ROLE_LABELS[m.role]} · {m.archetypeTag}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div className="text-xs font-extrabold text-[#3F6212]">
                                      {m.wins}승 {m.losses}패 ({m.winRate}%)
                                    </div>
                                    <div
                                      className={`text-[10px] font-bold ${
                                        m.avgGoldDiff15 >= 0
                                          ? 'text-[#4D7C0F]'
                                          : 'text-[#5A665C]'
                                      }`}
                                    >
                                      15분 {formatSigned(m.avgGoldDiff15)}G
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Enemy Team-Wide Threat Champions (2+ losses against) */}
                      {deepDive.matchupAnalysis.enemyTeamThreats.length > 0 && (
                        <div className="pt-3 border-t border-[#E1E5DC] space-y-2">
                          <p className="text-[11px] font-extrabold text-[#121A14] flex items-center gap-1.5">
                            <Flame className="w-3.5 h-3.5 text-[#CA8A04]" />
                            <span>적 팀에 나오면 승률이 낮았던 요주의 챔피언 (라인 무관 · 2패+)</span>
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {deepDive.matchupAnalysis.enemyTeamThreats.map((th) => (
                              <div
                                key={th.championName}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-xs"
                              >
                                <ChampionAvatar
                                  championName={th.championName}
                                  ddragonVersion={ddragonVersion}
                                  size="sm"
                                  tone="enemy"
                                  className="!w-6 !h-6 !rounded-full"
                                />
                                <span className="font-bold text-[#121A14]">{th.championName}</span>
                                <span className="font-mono text-[11px] font-bold text-[#E11D48] tabular-nums">
                                  {th.wins}승 {th.losses}패 ({th.winRate}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: DEEP ANALYTICS · COACHING · MISSIONS · HEATMAP             */}
          {/* ================================================================= */}
          {activeTab === 'coaching' && (
            <div className="space-y-6">
              {activeBannerSummary && (
                <div className="rp-card px-5 py-4 text-xs text-[#121A14] leading-relaxed bg-[#ECFCCB]/35 border-[#BEF264]">
                  <span className="font-extrabold text-[#3F6212] mr-2">코칭 총평</span>
                  {activeBannerSummary}
                </div>
              )}

              {/* Cumulative Role Essential KPI Mastery Card */}
              {roleMastery && (
                <CumulativeRoleMasteryCard
                  mastery={roleMastery}
                  selectedRole={roleMastery.role}
                  onSelectRole={(role) => setSelectedMasteryRole(role)}
                />
              )}

              {/* 5-Axis Radar (5 cols) + 4 Core Real-Match Metric Cards (7 cols) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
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

                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart
                        cx="50%"
                        cy="50%"
                        outerRadius="74%"
                        data={growthProfile.radarAxes}
                      >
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

                  <div className="divide-y divide-[#E1E5DC] border-t border-[#E1E5DC] text-xs">
                    {growthProfile.radarAxes.map((ax) => {
                      const diff = ax.playerScore - ax.teamAvgScore;
                      return (
                        <div
                          key={ax.axis}
                          className="py-2 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[#121A14] font-bold">{ax.axis}</p>
                            <p className="text-[11px] text-[#5A665C] font-mono tabular-nums truncate">
                              {ax.rawLabel}
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <span className="text-[#121A14] font-extrabold">
                              {ax.playerScore}
                            </span>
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
                </section>

                {/* 4 Core Real-Match Metric Cards */}
                <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {growthProfile.coreMetrics.map((card) => {
                    const verdictStyle =
                      card.verdict === 'strong'
                        ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                        : card.verdict === 'weak'
                          ? 'bg-[#FFE4E6] text-[#BE123C] border-[#FDA4AF]'
                          : 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]';
                    return (
                      <section
                        key={card.key}
                        className="rp-card p-5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-extrabold text-[#121A14]">
                              {card.title}
                            </h4>
                            <span
                              className={`px-2.5 py-0.5 text-[10px] font-extrabold rounded-full border ${verdictStyle}`}
                            >
                              {card.verdictLabel}
                            </span>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-[#5A665C]">
                              {card.primaryLabel}
                            </p>
                            <p className="font-mono text-2xl font-extrabold text-[#121A14] tabular-nums mt-0.5">
                              {card.primaryValue}
                            </p>
                          </div>
                          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#E1E5DC]">
                            {card.subMetrics.map((sm) => (
                              <div key={sm.label}>
                                <p className="text-[10px] text-[#5A665C]">{sm.label}</p>
                                <p className="font-mono text-xs font-bold text-[#121A14] tabular-nums mt-0.5">
                                  {sm.value}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                        <p className="text-[11px] text-[#5A665C] leading-relaxed pt-2 border-t border-[#E1E5DC]">
                          {card.commentary}
                        </p>
                      </section>
                    );
                  })}
                </div>
              </div>

              {/* 2×2 Diagnostic Quadrant Distribution (Team 4 Pillars × Individual 2-Layer) */}
              {deepDive && deepDive.quadrantDistribution.totalGames > 0 && (
                <section className="rp-card p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
                        2×2 DIAGNOSTIC QUADRANT · {deepDive.quadrantDistribution.totalGames}경기
                      </span>
                      <h3 className="text-base font-extrabold text-[#121A14]">
                        {player.displayName}님의 2×2 복기 진단 분포 (팀 4대 기둥 × 개인 2계층)
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold border ${deepDive.quadrantDistribution.dominantQuadrant.pillClass}`}
                      >
                        주된 패턴: {deepDive.quadrantDistribution.dominantQuadrant.shortLabel}
                      </span>
                      {deepDive.quadrantDistribution.guardrailCapCount > 0 && (
                        <span className="px-2.5 py-1 rounded-full font-bold bg-[#FEF9C3] border border-[#FDE047] text-[#A16207]">
                          ⚠ Guardrail(B 상한) {deepDive.quadrantDistribution.guardrailCapCount}회
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {DIAGNOSTIC_QUADRANTS_META.map((meta) => {
                      const count = deepDive.quadrantDistribution.counts[meta.id] ?? 0;
                      const rate = deepDive.quadrantDistribution.rates[meta.id] ?? 0;
                      const isDominant =
                        deepDive.quadrantDistribution.dominantQuadrant.id === meta.id && count > 0;
                      return (
                        <div
                          key={meta.id}
                          className={`rounded-2xl p-3.5 border transition-colors space-y-1.5 ${
                            isDominant
                              ? meta.activeClass
                              : 'bg-[#F7F8F5] border-[#E1E5DC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-extrabold ${meta.toneClass}`}>
                              {meta.shortLabel}
                            </span>
                            <span className="font-mono text-sm font-extrabold text-[#121A14] tabular-nums">
                              {count}판 ({rate}%)
                            </span>
                          </div>
                          <p className="text-[10px] font-mono text-[#5A665C]">{meta.badge}</p>
                          <p className="text-[11px] text-[#5A665C] leading-relaxed">
                            {meta.summary}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-[#5A665C] bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-3.5 py-2.5 leading-relaxed">
                    <strong className={deepDive.quadrantDistribution.dominantQuadrant.toneClass}>
                      {deepDive.quadrantDistribution.dominantQuadrant.title}:
                    </strong>{' '}
                    {deepDive.quadrantDistribution.dominantQuadrant.nextAction}
                  </p>
                </section>
              )}

              {/* Strengths & Improvements (7 cols) + Personal Missions (5 cols) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-7 space-y-6">
                  {/* Strengths */}
                  <section className="rp-card overflow-hidden">
                    <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1 bg-[#ECFCCB]/35">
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
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[#8A978C] tabular-nums">
                              0{idx + 1}
                            </span>
                            <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                            <span className="text-[#3F6212] font-bold">{item.category}</span>
                            <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                            <span className="text-[#5A665C] font-mono tabular-nums">
                              {item.evidence}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-[#121A14]">{item.title}</p>
                          <p className="text-xs text-[#5A665C] leading-relaxed">
                            {item.potentialMessage}
                          </p>
                          {item.matchExamples && item.matchExamples.length > 0 && (
                            <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                              <span className="font-sans font-semibold text-[#121A14] mr-1.5">
                                실제 사례:
                              </span>
                              {item.matchExamples.join(' · ')}
                            </p>
                          )}
                          {item.actionSteps && item.actionSteps.length > 0 && (
                            <ul className="pt-2 border-t border-[#E1E5DC] space-y-1 text-xs text-[#121A14]">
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

                  {/* Improvements */}
                  <section className="rp-card overflow-hidden">
                    <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1 bg-[#FFE4E6]/30">
                      <p className="text-xs text-[#E11D48] font-bold">
                        {isAiBacked
                          ? 'AI 감독 직설 처방 · 개인 맞춤 개선 과제'
                          : '개인 데이터 기반 핵심 개선 과제'}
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
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono text-[#E11D48] font-extrabold tabular-nums">
                                  개선 0{idx + 1}
                                </span>
                                <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                                <span className="text-[#B45309] font-bold">{item.category}</span>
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
                                  className={`inline-flex items-center gap-1 px-3 py-1 text-[11px] font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                                    alreadyAdded
                                      ? 'border-[#BEF264] bg-[#ECFCCB] text-[#3F6212] cursor-default'
                                      : 'border-[#132118] bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] cursor-pointer'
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

                            <p className="text-sm font-extrabold text-[#121A14]">{item.title}</p>
                            <p className="text-xs font-mono text-[#5A665C] tabular-nums">
                              {item.evidence}
                            </p>
                            <p className="text-xs text-[#5A665C] leading-relaxed">
                              {item.potentialMessage}
                            </p>
                            {item.matchExamples && item.matchExamples.length > 0 && (
                              <p className="text-[11px] font-mono tabular-nums text-[#B45309]">
                                <span className="font-sans font-semibold text-[#5A665C] mr-1.5">
                                  발생 사례:
                                </span>
                                {item.matchExamples.join(' · ')}
                              </p>
                            )}
                            {item.actionSteps && item.actionSteps.length > 0 && (
                              <ul className="pt-2 border-t border-[#E1E5DC] space-y-1.5 text-xs text-[#121A14]">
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
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Right: Personal Growth Mission Checklist */}
                <section className="xl:col-span-5 rp-card overflow-hidden">
                  <div className="p-5 sm:px-6 border-b border-[#E1E5DC] flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                        PERSONAL MISSIONS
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
                        <label className="block text-[11px] font-bold text-[#121A14]">
                          성장 미션 제목
                        </label>
                        <input
                          type="text"
                          required
                          value={customTitle}
                          onChange={(e) => setCustomTitle(e.target.value)}
                          placeholder="예: 오브젝트 45초 전 라인 선푸시 후 선합류하기"
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-[#121A14]">
                            달성 목표 수치
                          </label>
                          <input
                            type="text"
                            value={customGoal}
                            onChange={(e) => setCustomGoal(e.target.value)}
                            placeholder="예: 오브젝트 직전 데스 0~1회 · 한타 생존 60%+"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-[#121A14]">
                            실행 난이도
                          </label>
                          <select
                            value={customDifficulty}
                            onChange={(e) =>
                              setCustomDifficulty(e.target.value as DifficultyLevel)
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F]"
                          >
                            <option value="easy">1단계 · 바로 실행</option>
                            <option value="medium">2단계 · 습관 교정</option>
                            <option value="hard">3단계 · 팀 운영</option>
                          </select>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-[#121A14]">
                          구체적 실행 방법
                        </label>
                        <input
                          type="text"
                          value={customHow}
                          onChange={(e) => setCustomHow(e.target.value)}
                          placeholder="예: 용/전령 45초 전 강가 시야 없는 단독 진입 금지 · 팀과 함께 합류"
                          className="w-full px-3 py-1.5 text-xs bg-white border border-[#E1E5DC] rounded-xl text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowCustomForm(false)}
                          className="px-3 py-1.5 text-xs font-semibold text-[#5A665C] hover:text-[#121A14] cursor-pointer"
                        >
                          취소
                        </button>
                        <button
                          type="submit"
                          disabled={submittingCustom}
                          className="px-4 py-1.5 text-xs font-extrabold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] cursor-pointer disabled:opacity-60"
                        >
                          {submittingCustom ? '저장 중...' : '미션 저장'}
                        </button>
                      </div>
                    </form>
                  )}

                  {personalActions.length === 0 ? (
                    <div className="p-6 text-center space-y-2">
                      <p className="text-xs font-semibold text-[#121A14]">
                        아직 등록된 개인 성장 미션이 없습니다.
                      </p>
                      <p className="text-[11px] text-[#5A665C] leading-relaxed">
                        좌측 개선 과제에서 &apos;내 성장 미션에 추가&apos;를 누르거나 직접 목표를 등록해 보세요.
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
                              isDone ? 'opacity-55' : ''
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
                                <p className="text-[11px] text-[#5A665C] leading-relaxed">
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

              {/* Personal Win vs Loss Table (7 cols) + Personal Death Heatmap (5 cols) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <section className="xl:col-span-7 rp-card overflow-hidden">
                  <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                        WIN VS LOSS PATTERN
                      </p>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[#5A665C]">
                        승리 {growthProfile.winCount}경기 · 패배 {growthProfile.lossCount}경기
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#121A14]">
                      {player.displayName}님의 승리 공식 vs 패배 판 반등 포인트
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E1E5DC] bg-[#F7F8F5] border-b border-[#E1E5DC]">
                    <div className="p-4 sm:px-6 space-y-1">
                      <p className="text-xs font-extrabold text-[#3F6212]">
                        내가 이길 때 나오는 승리 공식
                      </p>
                      <p className="text-xs text-[#121A14] leading-relaxed">{activeWinFormula}</p>
                    </div>
                    <div className="p-4 sm:px-6 space-y-1">
                      <p className="text-xs font-extrabold text-[#B45309]">
                        패배 판을 승리로 바꿀 성장 열쇠
                      </p>
                      <p className="text-xs text-[#121A14] leading-relaxed">{activeReboundCue}</p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E1E5DC] text-[#5A665C]">
                          <th className="py-2.5 px-5 font-bold">핵심 지표</th>
                          <th className="py-2.5 px-3 font-bold text-right">승리 평균</th>
                          <th className="py-2.5 px-3 font-bold text-right">패배 평균</th>
                          <th className="py-2.5 px-5 font-bold">성장 해석</th>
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
                            <td className="py-3 px-5 text-[#5A665C] leading-snug">
                              {row.insight}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Personal Death Heatmap */}
                <section className="xl:col-span-5 rp-card p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                      DEATH HEATMAP
                    </p>
                    <h3 className="text-base font-extrabold text-[#121A14]">
                      {player.displayName}님의 포지셔닝 &amp; 생존 개선 지도
                    </h3>
                  </div>

                  <DeathHeatmap events={memberDeathEvents} lockedMemberKey={effectiveKey} />

                  {growthProfile.topDeathZones.length > 0 && (
                    <div className="border-t border-[#E1E5DC] pt-4 space-y-3">
                      <p className="text-xs font-extrabold text-[#121A14]">
                        안전 동선만 다듬으면 바로 생존율이 오를 구역
                      </p>
                      <div className="space-y-2.5">
                        {growthProfile.topDeathZones.map((z) => (
                          <div key={z.zoneLabel} className="space-y-1 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#B45309]">{z.zoneLabel}</span>
                              <span className="font-mono text-[11px] text-[#5A665C] tabular-nums">
                                최근 {z.count}회 기록
                              </span>
                            </div>
                            <p className="text-[#5A665C] leading-relaxed">{z.tip}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: ENRICHED MATCH LOGS WITH FILTERS & OPPONENT PORTRAITS      */}
          {/* ================================================================= */}
          {activeTab === 'matches' && (
            <section className="rp-card overflow-hidden">
              {/* Filter Bar */}
              <div className="p-4 sm:px-6 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-3 bg-[#F7F8F5]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#121A14] mr-1">
                    <Filter className="w-3.5 h-3.5 text-[#4D7C0F]" />
                    <span>필터</span>
                  </span>

                  {/* Role Filter Pills */}
                  <div className="flex items-center gap-1 bg-white border border-[#E1E5DC] p-0.5 rounded-full">
                    <button
                      type="button"
                      onClick={() => setLogRoleFilter('ALL')}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-full cursor-pointer ${
                        logRoleFilter === 'ALL'
                          ? 'bg-[#132118] text-[#84CC16]'
                          : 'text-[#5A665C] hover:text-[#121A14]'
                      }`}
                    >
                      전체
                    </button>
                    {deepDive.roleBreakdown.map((rb) => (
                      <button
                        key={rb.role}
                        type="button"
                        onClick={() => setLogRoleFilter(rb.role)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-full cursor-pointer ${
                          logRoleFilter === rb.role
                            ? 'bg-[#132118] text-[#84CC16]'
                            : 'text-[#5A665C] hover:text-[#121A14]'
                        }`}
                      >
                        {rb.label}
                      </button>
                    ))}
                  </div>

                  {/* Champion Filter */}
                  <select
                    value={logChampFilter}
                    onChange={(e) => setLogChampFilter(e.target.value)}
                    aria-label="챔피언 필터"
                    className="px-3 py-1.5 text-xs bg-white border border-[#E1E5DC] rounded-full text-[#121A14] font-semibold focus:outline-none focus:border-[#4D7C0F]"
                  >
                    <option value="ALL">모든 챔피언 ({deepDive.championPool.length})</option>
                    {deepDive.championPool.map((c) => (
                      <option key={c.championName} value={c.championName}>
                        {c.championName} ({c.games}판 · {c.winRate}%)
                      </option>
                    ))}
                  </select>

                  {/* Result Filter */}
                  <div className="flex items-center gap-1 bg-white border border-[#E1E5DC] p-0.5 rounded-full">
                    {(
                      [
                        { id: 'ALL', label: '전체' },
                        { id: 'WIN', label: '승리' },
                        { id: 'LOSS', label: '패배' },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setLogResultFilter(r.id)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-full cursor-pointer ${
                          logResultFilter === r.id
                            ? 'bg-[#132118] text-[#84CC16]'
                            : 'text-[#5A665C] hover:text-[#121A14]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  {(logRoleFilter !== 'ALL' ||
                    logChampFilter !== 'ALL' ||
                    logResultFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogRoleFilter('ALL');
                        setLogChampFilter('ALL');
                        setLogResultFilter('ALL');
                      }}
                      className="text-[11px] font-bold text-[#4D7C0F] hover:text-[#3F6212] underline cursor-pointer ml-1"
                    >
                      초기화
                    </button>
                  )}
                </div>

                <span className="text-xs font-mono font-semibold text-[#5A665C] tabular-nums">
                  {filteredLogs.length} / {deepDive.enrichedLogs.length}경기 표시 · 클릭 시 리플레이 이동
                </span>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5A665C]">
                  선택한 필터 조건에 해당하는 경기가 없습니다.
                </div>
              ) : (
                <div className="divide-y divide-[#E1E5DC]">
                  {filteredLogs.map((log) => {
                    const dateStr = formatKstDateTime(log.gameCreation);
                    const patch = formatMatchPatch(log.gameVersion);
                    return (
                      <button
                        key={log.matchId}
                        type="button"
                        onClick={() => onInspectMatch(log.matchId)}
                        className="w-full text-left hover:bg-[#F7F8F5] transition-colors cursor-pointer group flex items-stretch"
                      >
                        {/* Left Win/Loss Color Strip */}
                        <div
                          className={`w-1.5 shrink-0 ${
                            log.win ? 'bg-[#84CC16]' : 'bg-[#E11D48]'
                          }`}
                        />

                        <div className="flex-1 p-4 sm:px-5 space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            {/* Left: Portraits (Me vs Enemy) + Meta */}
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex items-center gap-1.5 shrink-0">
                                <ChampionAvatar
                                  championName={log.championName}
                                  ddragonVersion={ddragonVersion}
                                  size="md"
                                  tone={log.win ? 'ally' : 'neutral'}
                                />
                                {log.enemyChampionName && (
                                  <>
                                    <span className="text-[10px] font-mono font-bold text-[#8A978C]">
                                      vs
                                    </span>
                                    <ChampionAvatar
                                      championName={log.enemyChampionName}
                                      ddragonVersion={ddragonVersion}
                                      size="sm"
                                      tone="enemy"
                                    />
                                  </>
                                )}
                              </div>

                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  <span
                                    className={`font-extrabold ${
                                      log.win ? 'text-[#3F6212]' : 'text-[#E11D48]'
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
                                  {log.enemyChampionName && (
                                    <span className="text-[11px] text-[#5A665C]">
                                      vs {log.enemyChampionName}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C]">
                                    {log.archetypeTag}
                                  </span>
                                  {log.quadrantShortLabel && (
                                    <span
                                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                                        log.quadrantPillClass ||
                                        'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]'
                                      }`}
                                    >
                                      {log.quadrantShortLabel}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#5A665C] tabular-nums">
                                  <span>{dateStr}</span>
                                  <span>·</span>
                                  <span>{formatSecToMinSec(log.gameDurationSec)}</span>
                                  <span>·</span>
                                  <span
                                    className={`font-bold ${
                                      log.ourTeamId === 100 ? 'text-sky-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {log.ourTeamId === 100 ? '블루' : '레드'}
                                  </span>
                                  {log.fourPillarPassCount !== undefined && (
                                    <>
                                      <span>·</span>
                                      <span
                                        className={`font-bold ${
                                          log.fourPillarPassCount >= 3
                                            ? 'text-[#3F6212]'
                                            : log.fourPillarPassCount === 2
                                              ? 'text-[#A16207]'
                                              : 'text-[#BE123C]'
                                        }`}
                                      >
                                        팀 기둥 {log.fourPillarPassCount}/4
                                      </span>
                                    </>
                                  )}
                                  {patch && (
                                    <>
                                      <span>·</span>
                                      <span>v{patch}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Right: Key Stats + Role Grade */}
                            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-mono tabular-nums shrink-0">
                              <div className="text-right">
                                <div className="font-extrabold text-[#121A14]">
                                  {log.kills}/{log.deaths}/{log.assists}
                                </div>
                                <div className="text-[10px] text-[#5A665C]">
                                  KDA {log.kda} · KP {log.killParticipation}%
                                </div>
                              </div>

                              <div className="text-right">
                                <div
                                  className={`font-extrabold ${
                                    log.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                                  }`}
                                >
                                  15분 {formatSigned(log.goldDiff15)}G
                                </div>
                                <div className="text-[10px] text-[#5A665C]">
                                  CS {log.cspm}/m · 딜 {log.damageShare}%
                                </div>
                              </div>

                              <div className="hidden sm:block text-right">
                                <div className="font-semibold text-[#121A14]">
                                  생존 {log.teamfightSurvivalRate ?? 55}%
                                </div>
                                <div className="text-[10px] text-[#5A665C]">
                                  VSPM {(log.vspm ?? 0).toFixed(2)}
                                </div>
                              </div>

                              <span
                                className={`px-2.5 py-1 text-[11px] font-extrabold rounded-full border ${gradeBadgeLightClass(log.roleGrade)}`}
                              >
                                {log.roleScore} · {log.roleGrade}
                                {log.gradeCapped ? ' (상한)' : ''}
                              </span>

                              <ChevronRight className="w-4 h-4 text-[#8A978C] group-hover:text-[#4D7C0F] transition-colors" />
                            </div>
                          </div>

                          <p className="text-[11px] text-[#5A665C] leading-relaxed">
                            {log.growthNote}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};
