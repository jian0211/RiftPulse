import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  computeKpiCrossDiagnosis,
  evaluateMemberThreeLayerForMatches,
} from '../../../entities/kpi-diagnosis/index.ts';
import { computeMemberProfileDeepDive } from '../../../entities/member-profile/index.ts';
import {
  computeMemberGrowthProfile,
  computeTeamAnalytics,
} from '../../../entities/team-report/index.ts';
import {
  countMatchesBySeason,
  filterMatchesBySeason,
  getSeasonDefinition,
  type SeasonFilterId,
} from '../../../shared/lib/index.ts';
import type { Role } from '../../../shared/model/index.ts';
import {
  filterMemberLogs,
  findAiPrescription,
  type IndividualPageProps,
  type ProfileSubTab,
  type RecommendedMissionAction,
  resolveActiveNarrative,
  resolveImprovements,
  resolveStrengths,
} from './individualTypes.ts';
import { MemberChampionPoolSection } from './MemberChampionPoolSection.tsx';
import { MemberCoachingSection } from './MemberCoachingSection.tsx';
import { MemberHeaderBanner } from './MemberHeaderBanner.tsx';
import { MemberKpiSummaryStrip } from './MemberKpiSummaryStrip.tsx';
import { MemberMatchHistorySection } from './MemberMatchHistorySection.tsx';
import { MemberMatchupsSection } from './MemberMatchupsSection.tsx';
import { MemberRoleAndSynergyColumn } from './MemberRoleAndSynergyColumn.tsx';
import { MemberSeasonAndSwitcherBar } from './MemberSeasonAndSwitcherBar.tsx';
import { MemberSubTabBar } from './MemberSubTabBar.tsx';

export type { IndividualPageProps };

export const IndividualPage: React.FC<IndividualPageProps> = ({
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
  onInspectMatch,
  onGoToPrinciples,
}) => {
  const [seasonFilter, setSeasonFilter] = useState<SeasonFilterId>('2026');
  const [activeTab, setActiveTab] = useState<ProfileSubTab>('profile');
  const [showAllChamps, setShowAllChamps] = useState(false);

  // Match Log Filters
  const [logRoleFilter, setLogRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [logChampFilter, setLogChampFilter] = useState<string>('ALL');
  const [logResultFilter, setLogResultFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');

  // Personal UI state
  const [linkCopied, setLinkCopied] = useState(false);
  const [addingMissionKey, setAddingMissionKey] = useState<string | null>(null);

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
    setShowAllChamps(false);
    setLogRoleFilter('ALL');
    setLogChampFilter('ALL');
    setLogResultFilter('ALL');
  }, [effectiveKey, effectiveSeason]);

  const growthProfile = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberGrowthProfile(effectiveKey, scopedSummary, seasonMatches);
  }, [effectiveKey, player, scopedSummary, seasonMatches]);

  const deepDive = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeMemberProfileDeepDive(effectiveKey, seasonMatches, scopedSummary, roster, {
      evaluateThreeLayer: evaluateMemberThreeLayerForMatches,
    });
  }, [effectiveKey, player, seasonMatches, scopedSummary, roster]);

  const memberKpiPreview = useMemo(() => {
    if (!effectiveKey || !player || player.games === 0) return null;
    return computeKpiCrossDiagnosis(seasonMatches, roster, {
      targetScope: effectiveKey,
      horizon: 'all',
    });
  }, [effectiveKey, player, seasonMatches, roster]);

  const aiPrescription = useMemo(() => findAiPrescription(aiReport, player), [aiReport, player]);

  const resolvedStrengths = useMemo(
    () => resolveStrengths(aiPrescription, growthProfile),
    [aiPrescription, growthProfile]
  );

  const resolvedImprovements = useMemo(
    () => resolveImprovements(aiPrescription, growthProfile),
    [aiPrescription, growthProfile]
  );

  const narrative = useMemo(
    () => resolveActiveNarrative(aiPrescription, growthProfile),
    [aiPrescription, growthProfile]
  );

  const personalActions = useMemo(
    () => actions.filter((a) => a.targetScope === effectiveKey),
    [actions, effectiveKey]
  );

  const personalActionTitles = useMemo(
    () => new Set(personalActions.map((a) => a.title.trim())),
    [personalActions]
  );

  const filteredLogs = useMemo(
    () => filterMemberLogs(deepDive?.enrichedLogs, logRoleFilter, logChampFilter, logResultFilter),
    [deepDive, logRoleFilter, logChampFilter, logResultFilter]
  );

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

  const handleResetFilters = () => {
    setLogRoleFilter('ALL');
    setLogChampFilter('ALL');
    setLogResultFilter('ALL');
  };

  const handleCopyClick = () => {
    if (!effectiveKey) return;
    onCopyMemberLink(effectiveKey);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2200);
  };

  const handleAddRecommendedMission = async (key: string, nextStep: RecommendedMissionAction) => {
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

  if (summary.totalMatches === 0 || !player) {
    return (
      <div className="rp-card p-10 text-center text-sm text-[#5A665C]">
        분석된 자유랭크 경기가 없어 개인 리포트를 표시할 수 없습니다. 설정 탭에서 ‘시즌 자랭
        동기화’로 팀 자유랭크 경기를 먼저 불러와 주세요.
      </div>
    );
  }

  const displayedGrade =
    memberKpiPreview?.individualThreeLayer?.grade ||
    deepDive?.overallGrade ||
    (aiPrescription?.grade ? aiPrescription.grade.replace('+', '') : '-');

  return (
    <div className="space-y-6">
      <MemberSeasonAndSwitcherBar
        summary={summary}
        effectiveKey={effectiveKey}
        effectiveSeason={effectiveSeason}
        seasonCounts={seasonCounts}
        seasonDef={seasonDef}
        onSelectMember={onSelectMember}
        onSelectSeason={setSeasonFilter}
      />

      <MemberHeaderBanner
        player={player}
        seasonDef={seasonDef}
        ddragonVersion={ddragonVersion}
        displayedGrade={displayedGrade}
        deepDive={deepDive}
        growthProfile={growthProfile}
        narrative={narrative}
        aiReport={aiReport}
        generatingAiReport={generatingAiReport}
        linkCopied={linkCopied}
        onRefreshAiReport={onRefreshAiReport}
        onCopyLink={handleCopyClick}
        onInspectMatch={onInspectMatch}
      />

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
          <MemberSubTabBar
            activeTab={activeTab}
            matchLogCount={deepDive.enrichedLogs.length}
            poolStyleLabel={deepDive.poolStyleLabel}
            totalGames={deepDive.totalGames}
            uniqueChampionCount={deepDive.uniqueChampionCount}
            onSelectTab={setActiveTab}
          />

          {activeTab === 'profile' && (
            <div className="space-y-6">
              <MemberKpiSummaryStrip
                memberKpiPreview={memberKpiPreview}
                onOpenCoaching={() => setActiveTab('coaching')}
              />

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <MemberRoleAndSynergyColumn
                  player={player}
                  deepDive={deepDive}
                  onJumpToRoleLogs={jumpToRoleLogs}
                  onSelectMember={onSelectMember}
                />

                <div className="xl:col-span-7 space-y-6">
                  <MemberChampionPoolSection
                    player={player}
                    deepDive={deepDive}
                    ddragonVersion={ddragonVersion}
                    showAllChamps={showAllChamps}
                    onToggleShowAllChamps={() => setShowAllChamps((prev) => !prev)}
                    onJumpToChampLogs={jumpToChampLogs}
                  />

                  <MemberMatchupsSection deepDive={deepDive} ddragonVersion={ddragonVersion} />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'coaching' && (
            <MemberCoachingSection
              player={player}
              effectiveKey={effectiveKey}
              seasonMatches={seasonMatches}
              roster={roster}
              growthProfile={growthProfile}
              narrative={narrative}
              resolvedStrengths={resolvedStrengths}
              resolvedImprovements={resolvedImprovements}
              personalActionTitles={personalActionTitles}
              addingMissionKey={addingMissionKey}
              onSelectMember={onSelectMember}
              onGoToPrinciples={onGoToPrinciples}
              onAddPersonalMission={onAddPersonalMission}
              onAddRecommendedMission={handleAddRecommendedMission}
            />
          )}

          {activeTab === 'matches' && (
            <MemberMatchHistorySection
              deepDive={deepDive}
              filteredLogs={filteredLogs}
              ddragonVersion={ddragonVersion}
              logRoleFilter={logRoleFilter}
              logChampFilter={logChampFilter}
              logResultFilter={logResultFilter}
              onChangeRoleFilter={setLogRoleFilter}
              onChangeChampFilter={setLogChampFilter}
              onChangeResultFilter={setLogResultFilter}
              onResetFilters={handleResetFilters}
              onInspectMatch={onInspectMatch}
            />
          )}
        </>
      )}
    </div>
  );
};
