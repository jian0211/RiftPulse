import { Clock, ShieldCheck, Swords, Target } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import type { MatchTab } from '../../../shared/config/index.ts';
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
import { DraftStoryBoard } from './DraftStoryBoard.tsx';
import { MatchStorytellingStage } from './MatchStorytellingStage.tsx';
import { ReplayHeroSummary } from './ReplayHeroSummary.tsx';
import { type ReplayRoleScorecardItem, ReplayRolesTab } from './ReplayRolesTab.tsx';

export interface ReplayPageProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  ddragonVersion?: string;
  selectedMatchId: string | null;
  initialTab?: MatchTab;
  initialSeekSec?: number | null;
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
  onGoToPrinciples?: () => void;
}

const TABS: ReadonlyArray<{
  id: MatchTab;
  step: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'draft', step: '01', label: '밴픽 · 조합', icon: Swords },
  { id: 'flow', step: '02', label: '시간순 스토리 · 시야 타임라인', icon: Clock },
  { id: 'roles', step: '03', label: '포지션 성적표 · 통계', icon: ShieldCheck },
  { id: 'kpi', step: '04', label: 'KPI 교차 진단', icon: Target },
];

export const ReplayPage: React.FC<ReplayPageProps> = ({
  matches,
  roster,
  actions,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  selectedMatchId,
  initialTab = 'flow',
  initialSeekSec = null,
  onSelectMatch,
  onSelectMember,
  onAddTeamPromise,
  onMatchUpgraded,
  onGoToSync,
  onGoToPrinciples,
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
    <div className="space-y-5">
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

      {/* 4-STEP ANALYSIS TAB NAVIGATION */}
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
                  <span
                    className={`font-mono mr-1 ${active ? 'text-[#84CC16]' : 'text-[#8A978C]'}`}
                  >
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
      {activeTab === 'draft' && <DraftStoryBoard match={match} ddragonVersion={ddragonVersion} />}

      {/* TAB 2: CHRONOLOGICAL MAP STORYTELLING & INTEGRATED VISION INTELLIGENCE */}
      {activeTab === 'flow' && (
        <MatchStorytellingStage
          match={match}
          roster={roster}
          ddragonVersion={ddragonVersion}
          initialSeekSec={initialSeekSec}
          onMatchUpgraded={onMatchUpgraded}
          onAddTeamPromise={onAddTeamPromise}
        />
      )}

      {/* TAB 3: 1:1 ROLE MATCHUP SCORECARDS & UNIFIED STATS */}
      {activeTab === 'roles' && (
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
      )}

      {/* TAB 4: SINGLE-MATCH KPI CROSS-DIAGNOSIS CHARTS */}
      {activeTab === 'kpi' && (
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
      )}
    </div>
  );
};
