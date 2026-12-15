import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  computeKpiCrossDiagnosis,
  type KpiHorizon,
  type TopActionItem,
} from '../../../entities/kpi-diagnosis/index.ts';
import type { PlayerMatchMetrics, Role } from '../../../shared/model/index.ts';
import { DualAxisSummaryCard } from './DualAxisSummaryCard.tsx';
import { KpiActionItemsSection } from './KpiActionItemsSection.tsx';
import { KpiDiagnosisHeader, type LocalHorizon } from './KpiDiagnosisHeader.tsx';
import {
  buildCompetencyRadarData,
  buildContribBarData,
  buildIndividualLayerRadar,
  buildScatterData,
  type KpiCrossDiagnosisPanelProps,
  makeKpiBarData,
} from './kpiPanelTypes.ts';
import { PersonalDualAxisSection } from './PersonalDualAxisSection.tsx';
import { TeamCrossChartsSection } from './TeamCrossChartsSection.tsx';

function hasMemberKey(
  player: PlayerMatchMetrics
): player is PlayerMatchMetrics & { memberKey: string } {
  return typeof player.memberKey === 'string' && player.memberKey.length > 0;
}

function resolveSectionHeading(
  mode: 'overview' | 'individual' | 'match',
  targetLabel: string
): string {
  if (mode === 'overview') return '팀 운영 KPI · 6인 교차 진단 (결론 우선)';
  if (mode === 'individual') return `${targetLabel} 개인 토탈 KPI × 본인 팀 기여 KPI`;
  return '단판 KPI 정밀 복기 (팀 운영 × 개인 수행)';
}

function resolveEffectiveHorizon(
  mode: 'overview' | 'individual' | 'match',
  externalHorizon: 'recent5' | 'all' | undefined,
  localHorizon: LocalHorizon
): KpiHorizon {
  if (mode === 'match') return 'single';
  if (mode === 'overview' && externalHorizon) return externalHorizon;
  return localHorizon;
}

function resolveSelectedMatch(
  mode: 'overview' | 'individual' | 'match',
  matches: KpiCrossDiagnosisPanelProps['matches'],
  matchId: string | undefined
) {
  if (mode !== 'match' || matches.length === 0) return null;
  const matched = matchId ? matches.find((m) => m.matchId === matchId) : undefined;
  return matched ?? matches[0] ?? null;
}

function resolveEffectiveMatchScope(
  mode: 'overview' | 'individual' | 'match',
  matchFocusScope: string,
  matchParticipants: Array<PlayerMatchMetrics & { memberKey: string }>
): string {
  if (mode !== 'match' || matchFocusScope === 'TEAM') return matchFocusScope;
  return matchParticipants.some((p) => p.memberKey === matchFocusScope) ? matchFocusScope : 'TEAM';
}

function resolveTargetScope(
  mode: 'overview' | 'individual' | 'match',
  memberKey: string | undefined,
  roster: KpiCrossDiagnosisPanelProps['roster'],
  effectiveMatchFocusScope: string
): string {
  if (mode === 'individual') return memberKey || roster[0]?.memberKey || 'TEAM';
  if (mode === 'match') return effectiveMatchFocusScope;
  return 'TEAM';
}

export const KpiCrossDiagnosisPanel: React.FC<KpiCrossDiagnosisPanelProps> = ({
  mode,
  matches,
  roster,
  memberKey,
  matchId,
  externalHorizon,
  actionSidePanel,
  existingActionTitles,
  onSelectMember,
  onGoToPrinciples,
  onAddAction,
}) => {
  const [localHorizon, setLocalHorizon] = useState<LocalHorizon>('all');
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [matchFocusScope, setMatchFocusScope] = useState<string>('TEAM');
  const [showDetailTable, setShowDetailTable] = useState(false);
  const [addedActionKeys, setAddedActionKeys] = useState<Record<string, boolean>>({});

  const isIndividual = mode === 'individual';

  const selectedMatch = useMemo(
    () => resolveSelectedMatch(mode, matches, matchId),
    [mode, matches, matchId]
  );

  const matchParticipants = useMemo(
    () => (selectedMatch ? selectedMatch.players.filter(hasMemberKey) : []),
    [selectedMatch]
  );

  useEffect(() => {
    void memberKey;
    setRoleFilter('ALL');
  }, [memberKey]);

  useEffect(() => {
    void matchId;
    if (mode !== 'match') return;
    setMatchFocusScope((prev) => resolveEffectiveMatchScope(mode, prev, matchParticipants));
  }, [mode, matchId, matchParticipants]);

  const effectiveMatchFocusScope = resolveEffectiveMatchScope(
    mode,
    matchFocusScope,
    matchParticipants
  );

  const effectiveTargetScope = resolveTargetScope(
    mode,
    memberKey,
    roster,
    effectiveMatchFocusScope
  );

  const effectiveHorizon = resolveEffectiveHorizon(mode, externalHorizon, localHorizon);

  const report = useMemo(
    () =>
      computeKpiCrossDiagnosis(matches, roster, {
        targetScope: effectiveTargetScope,
        horizon: effectiveHorizon,
        selectedMatchId: mode === 'match' ? selectedMatch?.matchId || matchId || null : null,
        roleFilter: isIndividual ? roleFilter : 'ALL',
      }),
    [
      matches,
      roster,
      effectiveTargetScope,
      effectiveHorizon,
      mode,
      selectedMatch?.matchId,
      matchId,
      isIndividual,
      roleFilter,
    ]
  );

  const totalMemberGames = useMemo(
    () => report.availableRoles.reduce((sum, r) => sum + r.games, 0),
    [report.availableRoles]
  );

  const radarData = useMemo(
    () => buildCompetencyRadarData(report.competencies),
    [report.competencies]
  );

  const individualLayerRadar = useMemo(
    () => buildIndividualLayerRadar(report.individualThreeLayer),
    [report.individualThreeLayer]
  );

  const scatterData = useMemo(
    () =>
      buildScatterData(
        isIndividual,
        report.crossDiagnosis.memberMatrix,
        mode,
        effectiveTargetScope
      ),
    [isIndividual, report.crossDiagnosis.memberMatrix, mode, effectiveTargetScope]
  );

  const indBarData = useMemo(() => makeKpiBarData(report.individualKpis), [report.individualKpis]);

  const teamBarData = useMemo(
    () => (isIndividual ? [] : makeKpiBarData(report.teamKpis)),
    [isIndividual, report.teamKpis]
  );

  const contribBarData = useMemo(
    () => buildContribBarData(report.personalTeamContribution),
    [report.personalTeamContribution]
  );

  const threeLayer = report.individualThreeLayer;
  const contrib = report.personalTeamContribution;
  const dualVerdict = report.dualAxisVerdict;

  const showPersonalDualAxis =
    (isIndividual || (mode === 'match' && effectiveMatchFocusScope !== 'TEAM')) &&
    Boolean(threeLayer && contrib && dualVerdict);

  const activeActions = showPersonalDualAxis ? report.personalDualTopActions : report.topActions;

  const activeDataGaps = isIndividual
    ? report.dataGapSuggestions.filter((g) => g.id === 'gap_unassisted_tp_wave')
    : report.dataGapSuggestions;

  const handleRegisterAction = async (item: TopActionItem) => {
    if (!onAddAction) return;
    const key = `${mode}:${report.targetScope}:${report.selectedMatchId || report.horizon}:${item.title}`;
    await onAddAction({
      metricKey: item.metricKey,
      difficulty: item.difficulty,
      targetScope: report.targetScope,
      targetName: report.targetLabel,
      title: item.title,
      currentValue: item.currentValue,
      goalValue: item.goalValue,
      howToExecute: `[상황] ${item.situation} / [개선 행동] ${item.action}`,
    });
    setAddedActionKeys((prev) => ({ ...prev, [key]: true }));
  };

  const handleClickScatterMember = (clickedKey: string) => {
    if (mode === 'match') {
      setMatchFocusScope(clickedKey);
    } else if (onSelectMember) {
      onSelectMember(clickedKey);
    }
  };

  if (report.matchCount === 0) {
    return (
      <section className="rp-card p-6 text-center space-y-2">
        <p className="text-sm font-bold text-[#121A14]">
          KPI 진단에 사용할 경기 데이터가 아직 없습니다.
        </p>
        <p className="text-xs text-[#5A665C]">
          경기가 집계되면 종합 점수·상태 판정과 세부 KPI 차트가 자동으로 표시됩니다.
        </p>
      </section>
    );
  }

  return (
    <section className="rp-card p-5 sm:p-6 space-y-6">
      <KpiDiagnosisHeader
        mode={mode}
        sectionHeading={resolveSectionHeading(mode, report.targetLabel)}
        targetLabel={report.targetLabel}
        targetRole={report.targetRole}
        roleFilter={report.roleFilter}
        availableRoles={report.availableRoles}
        totalMemberGames={totalMemberGames}
        horizonLabel={report.horizonLabel}
        matchCount={report.matchCount}
        wins={report.wins}
        losses={report.losses}
        localHorizon={localHorizon}
        onChangeLocalHorizon={setLocalHorizon}
        matchParticipants={matchParticipants}
        effectiveMatchFocusScope={effectiveMatchFocusScope}
        onChangeMatchFocusScope={setMatchFocusScope}
        onChangeRoleFilter={setRoleFilter}
        onGoToPrinciples={onGoToPrinciples}
      />

      <DualAxisSummaryCard
        showPersonalDualAxis={showPersonalDualAxis}
        threeLayer={threeLayer}
        contrib={contrib}
        dualVerdict={dualVerdict}
        report={report}
      />

      {showPersonalDualAxis && threeLayer && contrib ? (
        <PersonalDualAxisSection
          targetLabel={report.targetLabel}
          threeLayer={threeLayer}
          contrib={contrib}
          individualLayerRadar={individualLayerRadar}
          contribBarData={contribBarData}
          showDetailTable={showDetailTable}
          onToggleDetailTable={() => setShowDetailTable((v) => !v)}
        />
      ) : (
        <TeamCrossChartsSection
          report={report}
          threeLayer={threeLayer}
          radarData={radarData}
          scatterData={scatterData}
          teamBarData={teamBarData}
          indBarData={indBarData}
          showDetailTable={showDetailTable}
          onToggleDetailTable={() => setShowDetailTable((v) => !v)}
          onClickScatterMember={handleClickScatterMember}
        />
      )}

      <KpiActionItemsSection
        mode={mode}
        targetScope={report.targetScope}
        selectedMatchId={report.selectedMatchId}
        horizon={report.horizon}
        activeActions={activeActions}
        activeDataGaps={activeDataGaps}
        actionSidePanel={actionSidePanel}
        addedActionKeys={addedActionKeys}
        existingActionTitles={existingActionTitles}
        hasSelectMemberHandler={Boolean(onSelectMember)}
        onRegisterAction={onAddAction ? handleRegisterAction : undefined}
      />
    </section>
  );
};
