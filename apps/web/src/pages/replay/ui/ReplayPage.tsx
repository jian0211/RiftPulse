import type React from 'react';
import { useMemo } from 'react';
import {
  analyzeTeamCompIdentity,
  getChampionArchetypeInfo,
} from '../../../entities/champion-archetype/index.ts';
import {
  computeKpiCrossDiagnosis,
  evaluateMemberThreeLayerForMatches,
} from '../../../entities/kpi-diagnosis/index.ts';
import { evaluatePlayerRoleScorecard } from '../../../entities/role-scorecard/index.ts';
import { computeLatestMatchReport } from '../../../entities/team-report/index.ts';
import { evaluateMatchFourPillars } from '../../../entities/win-pillar/index.ts';
import { DEFAULT_DDRAGON_VERSION } from '../../../shared/lib/index.ts';
import {
  type ActionItem,
  type AnalyzedMatch,
  type DifficultyLevel,
  type MetricKey,
  ROLES,
  type RosterMember,
} from '../../../shared/model/index.ts';
import { KpiCrossDiagnosisPanel } from '../../../widgets/kpi-diagnosis-panel/index.ts';
import { ReplayHeroSummary } from './ReplayHeroSummary.tsx';
import { type ReplayRoleScorecardItem, ReplayRolesTab } from './ReplayRolesTab.tsx';
import { ReplayVisionScoreSection } from './ReplayVisionScoreSection.tsx';

export interface ReplayPageProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  ddragonVersion?: string;
  selectedMatchId: string | null;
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
  onGoToSync: () => void;
  onGoToPrinciples?: () => void;
}

export const ReplayPage: React.FC<ReplayPageProps> = ({
  matches,
  roster,
  actions,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  selectedMatchId,
  onSelectMatch,
  onSelectMember,
  onAddTeamPromise,
  onGoToSync,
  onGoToPrinciples,
}) => {
  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );

  const selectedIndex = useMemo(() => {
    if (!selectedMatchId) return 0;
    const idx = sortedMatches.findIndex((m) => m.matchId === selectedMatchId);
    return Math.max(idx, 0);
  }, [sortedMatches, selectedMatchId]);

  const match = sortedMatches[selectedIndex] ?? null;

  const fourPillars = useMemo(() => (match ? evaluateMatchFourPillars(match) : null), [match]);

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

  const roleScorecards: ReplayRoleScorecardItem[] = useMemo(() => {
    if (!match) return [];
    const enemyByRole = new Map((match.enemies || []).map((e) => [e.role, e]));
    return ROLES.flatMap((role) => {
      const player = match.players.find((p) => p.role === role);
      if (!player) return [];
      const enemy = enemyByRole.get(role) ?? null;
      const scorecard = evaluatePlayerRoleScorecard(
        player,
        enemy ?? undefined,
        match.gameDurationSec,
        getChampionArchetypeInfo
      );
      const threeLayer = evaluateMemberThreeLayerForMatches(
        [match],
        player.memberKey || null,
        player.role
      );
      return [{ player, enemy, scorecard, threeLayer }];
    });
  }, [match]);

  const ourComp = useMemo(
    () =>
      match
        ? analyzeTeamCompIdentity(
            match.players.map((p) => ({ championName: p.championName, role: p.role }))
          )
        : null,
    [match]
  );

  if (!match || !fourPillars) {
    return (
      <div className="rp-card p-10 text-center space-y-4">
        <p className="text-sm font-bold text-[#121A14]">아직 분석할 자유랭크 경기가 없습니다.</p>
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

  return (
    <div className="space-y-6">
      <ReplayHeroSummary
        match={match}
        sortedMatches={sortedMatches}
        selectedIndex={selectedIndex}
        fourPillars={fourPillars}
        matchKpiReport={matchKpiReport}
        ourComp={ourComp}
        ddragonVersion={ddragonVersion}
        onSelectMatch={onSelectMatch}
      />

      <ReplayVisionScoreSection
        rows={roleScorecards}
        gameDurationSec={match.gameDurationSec}
        ddragonVersion={ddragonVersion}
      />

      <ReplayRolesTab
        roleScorecards={roleScorecards}
        fourPillars={fourPillars}
        legacyReport={legacyReport}
        actions={actions}
        gameDurationSec={match.gameDurationSec}
        ddragonVersion={ddragonVersion}
        onSelectMember={onSelectMember}
        onAddTeamPromise={onAddTeamPromise}
      />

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
    </div>
  );
};
