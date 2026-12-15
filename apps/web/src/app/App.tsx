import { lazy, Suspense } from 'react';
import { IS_STATIC_MODE } from '../shared/api/index.ts';
import { buildViewPath } from '../shared/config/index.ts';
import {
  AppErrorScreen,
  AppLoadingScreen,
  AppShell,
  AppViewFallback,
  getGithubSyncWorkflowUrl,
} from '../widgets/app-shell/index.ts';
import { useWorkspaceApp } from './useWorkspaceApp.ts';

const OverviewPage = lazy(() =>
  import('../pages/overview/index.ts').then((m) => ({ default: m.OverviewPage }))
);
const ReplayPage = lazy(() =>
  import('../pages/replay/index.ts').then((m) => ({ default: m.ReplayPage }))
);
const TrendsAndCoachPage = lazy(() =>
  import('../pages/trends/index.ts').then((m) => ({ default: m.TrendsAndCoachPage }))
);
const AnalysisPrinciplesPage = lazy(() =>
  import('../pages/principles/index.ts').then((m) => ({ default: m.AnalysisPrinciplesPage }))
);
const IndividualPage = lazy(() =>
  import('../pages/individual/index.ts').then((m) => ({ default: m.IndividualPage }))
);
const TeamRosterPage = lazy(() =>
  import('../pages/roster/index.ts').then((m) => ({ default: m.TeamRosterPage }))
);

const GITHUB_SYNC_WORKFLOW_URL = getGithubSyncWorkflowUrl(import.meta.env.VITE_GITHUB_REPO);

export function App() {
  const app = useWorkspaceApp();

  if (app.loading && !app.workspace) {
    return <AppLoadingScreen />;
  }

  if (app.loadError || !app.workspace) {
    return (
      <AppErrorScreen
        message={app.loadError || '데이터를 불러오지 못했습니다.'}
        onRetry={() => void app.workspaceQuery.refetch()}
      />
    );
  }

  const { workspace, activeView, filteredMatches, summary } = app;
  const openActionCount = workspace.actions.filter((a) => a.status === 'open').length;
  const latestMatchCreation = filteredMatches[0]?.gameCreation ?? null;

  return (
    <AppShell
      teamName={workspace.team.name}
      teamRegion={workspace.team.region}
      roster={workspace.team.roster}
      memberAggregates={summary.memberAggregates}
      activeView={activeView}
      selectedMemberKey={app.selectedMemberKey}
      totalMatchCount={workspace.matches.length}
      filteredMatchCount={filteredMatches.length}
      openActionCount={openActionCount}
      latestMatchCreation={latestMatchCreation}
      lastSyncedAt={workspace.team.lastSyncedAt}
      isStaticMode={IS_STATIC_MODE}
      syncing={app.syncing}
      toast={app.toast}
      githubSyncWorkflowUrl={GITHUB_SYNC_WORKFLOW_URL}
      onSelectTeamView={(view) => app.navigateToTeamView(view)}
      onSelectMember={app.navigateToMember}
      onSyncRiot={() => void app.handleSyncRiot()}
      onReloadSnapshot={() => void app.handleReloadSnapshot()}
    >
      <Suspense fallback={<AppViewFallback />}>
        {activeView === 'overview' && (
          <OverviewPage
            matches={filteredMatches}
            roster={workspace.team.roster}
            aiReport={app.coachReport}
            generatingAiReport={app.generatingCoachReport}
            onRefreshAiReport={app.handleRefreshCoachReport}
            onInspectMatch={(matchId, tab = 'flow') => {
              app.setMatchIdState(matchId);
              app.setReplayInitialTab(tab);
              app.setReplaySeekSec(null);
              app.navigateToTeamView('replay', matchId);
            }}
            onSelectMember={app.navigateToMember}
            onGoToSync={() => app.navigateToTeamView('roster')}
            onGoToCoach={() => {
              app.setTrendsSubTab('coach');
              app.navigateToTeamView('trends');
            }}
            onGoToTrends={() => {
              app.setTrendsSubTab('trends');
              app.navigateToTeamView('trends');
            }}
            onGoToKpiDiagnosis={() => {
              app.setTrendsSubTab('kpi');
              app.navigateToTeamView('trends');
            }}
            onGoToPrinciples={() => app.navigateToTeamView('principles')}
          />
        )}

        {activeView === 'replay' && (
          <ReplayPage
            matches={filteredMatches}
            roster={workspace.team.roster}
            actions={workspace.actions}
            ddragonVersion={workspace.team.ddragonVersion}
            selectedMatchId={app.selectedMatchId}
            initialTab={app.replayInitialTab}
            initialSeekSec={app.replaySeekSec}
            onSelectMatch={(nextMatchId) => {
              app.setReplaySeekSec(null);
              app.setMatchIdState(nextMatchId);
              app.navigate(buildViewPath({ view: 'replay', matchId: nextMatchId }), {
                replace: true,
              });
            }}
            onSelectMember={app.navigateToMember}
            onAddTeamPromise={app.handleAddTeamPromise}
            onSaveNote={app.handleSaveMatchNote}
            onMatchUpgraded={app.handleMatchUpgraded}
            onGoToSync={() => app.navigateToTeamView('roster')}
            onGoToPrinciples={() => app.navigateToTeamView('principles')}
          />
        )}

        {activeView === 'trends' && (
          <TrendsAndCoachPage
            summary={summary}
            matches={filteredMatches}
            roster={workspace.team.roster}
            actions={workspace.actions}
            syncing={app.syncing}
            syncError={app.syncError}
            externalReport={app.coachReport}
            initialSubTab={app.trendsSubTab}
            onReportUpdated={app.updateCoachReport}
            onAccumulateMatches={() => app.handleSyncRiot(workspace.team.roster, 100, 25)}
            onAddCoachAction={app.handleAddCoachAction}
            onSelectMember={app.navigateToMember}
            onGoToPrinciples={() => app.navigateToTeamView('principles')}
            onAddAction={IS_STATIC_MODE ? undefined : app.handleAddPersonalMission}
          />
        )}

        {activeView === 'principles' && (
          <AnalysisPrinciplesPage
            matches={filteredMatches}
            onGoToLatestMatch={() => app.navigateToTeamView('replay')}
            onGoToOverview={() => app.navigateToTeamView('overview')}
          />
        )}

        {activeView === 'individual' && (
          <IndividualPage
            summary={summary}
            matches={filteredMatches}
            roster={workspace.team.roster}
            actions={workspace.actions}
            ddragonVersion={workspace.team.ddragonVersion}
            selectedMemberKey={app.selectedMemberKey}
            aiReport={app.coachReport}
            generatingAiReport={app.generatingCoachReport}
            onRefreshAiReport={app.handleRefreshCoachReport}
            onSelectMember={app.navigateToMember}
            onCopyMemberLink={app.handleCopyMemberLink}
            onAddPersonalMission={app.handleAddPersonalMission}
            onToggleAction={app.handleToggleAction}
            onDeleteAction={app.handleDeleteAction}
            onInspectMatch={(matchId) => {
              app.setMatchIdState(matchId);
              app.setReplaySeekSec(null);
              app.navigateToTeamView('replay', matchId);
            }}
            onGoToPrinciples={() => app.navigateToTeamView('principles')}
          />
        )}

        {activeView === 'roster' && (
          <TeamRosterPage
            team={workspace.team}
            summary={summary}
            onSaveRoster={app.handleSaveRoster}
            onSyncRiot={app.handleSyncRiot}
            syncing={app.syncing}
            syncError={app.syncError}
            syncSuccessMsg={app.syncSuccessMsg}
          />
        )}
      </Suspense>
    </AppShell>
  );
}
