import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SetStateAction, useState } from 'react';
import {
  ApiError,
  api,
  queryKeys,
  reloadStaticSnapshot,
  type WorkspaceBundle,
} from '../shared/api/index.ts';
import { buildShareableHashUrl, buildViewPath, type NavView } from '../shared/config/index.ts';
import type {
  AiCoachRecommendedAction,
  AiCoachReport,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  RegionCode,
  RosterMember,
} from '../shared/model/index.ts';

function copyTextFallback(text: string): void {
  const el = document.createElement('textarea');
  el.value = text;
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  try {
    document.execCommand('copy');
  } finally {
    document.body.removeChild(el);
  }
}

function buildSyncResultMessage(res: {
  syncedCount: number;
  skippedExistingCount?: number;
  remainingCandidates?: number;
}): string {
  const skipped = res.skippedExistingCount || 0;
  const remaining = res.remainingCandidates || 0;
  const remainNote =
    remaining > 0 ? ` (미수집 후보 ${remaining}판 남음 · 한 번 더 누르면 이어서 수집)` : '';
  if (res.syncedCount > 0) {
    const skippedText = skipped > 0 ? ` (기존 ${skipped}판 유지)` : '';
    return `자유랭크 5:5(2인+) 신규 경기 ${res.syncedCount}판을 분석·저장했습니다.${skippedText}${remainNote}`;
  }
  if (skipped > 0) {
    return `최근 자유랭크 5:5 ${skipped}판은 이미 최신 상태로 저장되어 있습니다.${remainNote}`;
  }
  return '최근 자유랭크 전적에서 2인 이상 함께한 경기가 발견되지 않았습니다.';
}

function formatApiError(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function shouldRedirectOnSyncError(activeView: NavView): boolean {
  return activeView !== 'roster' && activeView !== 'trends';
}

export function useWorkspaceActions(params: {
  workspace: WorkspaceBundle | null;
  activeView: NavView;
  syncing: boolean;
  setSyncing: (val: boolean) => void;
  setMatchIdState: (val: string | null) => void;
  setWorkspaceCache: (next: WorkspaceBundle) => void;
  updateCoachReport: (next: SetStateAction<AiCoachReport | null>) => void;
  navigateToTeamView: (view: Exclude<NavView, 'individual'>, matchId?: string | null) => void;
  showToast: (msg: string) => void;
}) {
  const {
    workspace,
    activeView,
    syncing,
    setSyncing,
    setMatchIdState,
    setWorkspaceCache,
    updateCoachReport,
    navigateToTeamView,
    showToast,
  } = params;

  const queryClient = useQueryClient();
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [generatingCoachReport, setGeneratingCoachReport] = useState(false);

  const createActionMutation = useMutation({
    mutationFn: api.createAction,
    onSuccess: setWorkspaceCache,
  });
  const toggleActionMutation = useMutation({
    mutationFn: ({ actionId, nextStatus }: { actionId: string; nextStatus: 'open' | 'done' }) =>
      api.toggleAction(actionId, nextStatus),
    onSuccess: setWorkspaceCache,
  });
  const deleteActionMutation = useMutation({
    mutationFn: api.deleteAction,
    onSuccess: setWorkspaceCache,
  });
  const saveRosterMutation = useMutation({
    mutationFn: api.updateRoster,
    onSuccess: setWorkspaceCache,
  });
  const syncRiotMutation = useMutation({
    mutationFn: api.syncRiot,
    onSuccess: (res) => {
      setWorkspaceCache({ team: res.team, matches: res.matches, actions: res.actions });
    },
  });
  const saveMatchNoteMutation = useMutation({
    mutationFn: ({ matchId, note }: { matchId: string; note: string }) =>
      api.saveMatchNote(matchId, note),
    onSuccess: (_res, { matchId, note }) => {
      queryClient.setQueryData<WorkspaceBundle | undefined>(queryKeys.workspace, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          matches: prev.matches.map((m) => (m.matchId === matchId ? { ...m, note } : m)),
        };
      });
    },
  });

  const handleAddTeamPromise = async (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => {
    try {
      await createActionMutation.mutateAsync({
        ...promise,
        targetScope: 'TEAM',
        targetName: '팀 전체',
      });
      showToast('팀 공유 체크리스트에 보이스 콜 약속을 추가했습니다.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '약속 추가에 실패했습니다.');
    }
  };

  const handleAddPersonalMission = async (payload: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    targetScope: string;
    targetName: string;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => {
    try {
      await createActionMutation.mutateAsync(payload);
      showToast(`${payload.targetName}님의 개인 성장 미션을 등록했습니다.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '미션 등록에 실패했습니다.');
    }
  };

  const handleCopyMemberLink = (memberKey: string) => {
    const member = workspace?.team.roster.find((m) => m.memberKey === memberKey);
    const hashPath = buildViewPath({ view: 'individual', memberKey });
    const shareUrl = buildShareableHashUrl(
      window.location.origin,
      window.location.pathname,
      hashPath
    );
    const finish = () =>
      showToast(`${member?.displayName || memberKey}님의 개인 페이지 링크를 복사했습니다.`);

    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(finish)
        .catch(() => {
          copyTextFallback(shareUrl);
          finish();
        });
      return;
    }
    copyTextFallback(shareUrl);
    finish();
  };

  const handleToggleAction = async (actionId: string, nextStatus: 'open' | 'done') => {
    await toggleActionMutation.mutateAsync({ actionId, nextStatus });
  };

  const handleDeleteAction = async (actionId: string) => {
    await deleteActionMutation.mutateAsync(actionId);
  };

  const handleSaveRoster = async (payload: {
    name: string;
    region: RegionCode;
    roster: RosterMember[];
  }) => {
    await saveRosterMutation.mutateAsync(payload);
    showToast('6인 멤버 설정을 저장했습니다.');
  };

  const handleRefreshCoachReport = async () => {
    if (generatingCoachReport) return;
    setGeneratingCoachReport(true);
    try {
      const res = await api.generateCoachReport();
      updateCoachReport(res.report);
      showToast(`AI 수석 감독 코칭(${res.report.matchCount}경기 기준)을 최신화했습니다.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'AI 코칭 생성 중 오류가 발생했습니다.');
    } finally {
      setGeneratingCoachReport(false);
    }
  };

  const handleAddCoachAction = async (act: AiCoachRecommendedAction) => {
    try {
      const matchedMember = workspace?.team.roster.find(
        (m) =>
          m.memberKey === act.targetScope ||
          m.displayName === act.targetName ||
          m.gameName === act.targetName
      );
      await createActionMutation.mutateAsync({
        metricKey: 'early_skirmish_join',
        difficulty: act.difficulty,
        targetScope: matchedMember ? matchedMember.memberKey : 'TEAM',
        targetName: matchedMember ? matchedMember.displayName : act.targetName || '팀 전체',
        title: act.title,
        currentValue: 'AI 감독 처방',
        goalValue: act.goalValue,
        howToExecute: act.howToExecute,
      });
      showToast('AI 감독 처방 과제를 체크리스트에 등록했습니다.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '과제 등록에 실패했습니다.');
    }
  };

  const handleSyncRiot = async (
    roster?: RosterMember[],
    matchCount = 20,
    batchLimit = 25,
    seasonId?: string
  ) => {
    if (syncing || !workspace) return;
    setSyncing(true);
    setSyncError(null);
    setSyncSuccessMsg(null);
    try {
      const res = await syncRiotMutation.mutateAsync({
        roster: roster || workspace.team.roster,
        matchCount,
        batchLimit,
        seasonId,
      });
      const firstMatchId = res.syncedCount > 0 ? res.matches[0]?.matchId : undefined;
      if (firstMatchId) setMatchIdState(firstMatchId);
      const msg = buildSyncResultMessage(res);
      setSyncSuccessMsg(msg);
      showToast(msg);
    } catch (err) {
      setSyncError(formatApiError(err, 'Riot API 동기화 중 오류가 발생했습니다.'));
      if (shouldRedirectOnSyncError(activeView)) navigateToTeamView('roster');
    } finally {
      setSyncing(false);
    }
  };

  const handleReloadSnapshot = async () => {
    setSyncing(true);
    try {
      const snap = await reloadStaticSnapshot();
      setWorkspaceCache(snap.workspace);
      queryClient.setQueryData(queryKeys.coachState, snap.coachState ?? null);
      showToast('최신 스냅샷 데이터를 다시 불러왔습니다.');
    } catch {
      showToast('스냅샷을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveMatchNote = async (matchId: string, note: string) => {
    await saveMatchNoteMutation.mutateAsync({ matchId, note });
    showToast('경기 회고 메모를 저장했습니다.');
  };

  const handleMatchUpgraded = (upgraded: AnalyzedMatch) => {
    queryClient.setQueryData<WorkspaceBundle | undefined>(queryKeys.workspace, (prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        matches: prev.matches.map((m) => (m.matchId === upgraded.matchId ? upgraded : m)),
      };
    });
  };

  return {
    syncRiotAsync: syncRiotMutation.mutateAsync,
    syncError,
    syncSuccessMsg,
    generatingCoachReport,
    handleAddTeamPromise,
    handleAddPersonalMission,
    handleCopyMemberLink,
    handleToggleAction,
    handleDeleteAction,
    handleSaveRoster,
    handleRefreshCoachReport,
    handleAddCoachAction,
    handleSyncRiot,
    handleReloadSnapshot,
    handleSaveMatchNote,
    handleMatchUpgraded,
  };
}
