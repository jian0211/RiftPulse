import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { computeTeamAnalytics } from '../entities/team-report/index.ts';
import { ApiError, api, queryKeys, type WorkspaceBundle } from '../shared/api/index.ts';
import {
  buildViewPath,
  type MatchTab,
  type NavView,
  parseLocationToViewState,
  resolveLegacyQueryRedirect,
} from '../shared/config/index.ts';
import { filterMatchesByQueue } from '../shared/lib/index.ts';
import type { AiCoachReport, AiCoachState } from '../shared/model/index.ts';
import { findMemberByUrlParam } from '../widgets/app-shell/index.ts';
import { useWorkspaceActions } from './useWorkspaceActions.ts';

export function useWorkspaceApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const parsedRoute = useMemo(
    () => parseLocationToViewState(location.pathname, location.search),
    [location.pathname, location.search]
  );
  const activeView = parsedRoute.view;

  const workspaceQuery = useQuery({
    queryKey: queryKeys.workspace,
    queryFn: api.getWorkspace,
  });
  const coachStateQuery = useQuery({
    queryKey: queryKeys.coachState,
    queryFn: async () => api.getCoachState().catch(() => null),
  });

  const workspace = workspaceQuery.data ?? null;
  const loading = workspaceQuery.isPending;
  const loadError = workspaceQuery.error
    ? workspaceQuery.error instanceof ApiError
      ? workspaceQuery.error.message
      : '팀 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
    : null;

  const [trendsSubTab, setTrendsSubTab] = useState<'trends' | 'kpi' | 'coach'>('trends');
  const [replayInitialTab, setReplayInitialTab] = useState<MatchTab>('roles');
  const [replaySeekSec, setReplaySeekSec] = useState<number | null>(null);
  const [memberKeyState, setMemberKeyState] = useState<string>('');
  const [matchIdState, setMatchIdState] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const coachReport = coachStateQuery.data?.latestReport ?? null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const setWorkspaceCache = useCallback(
    (next: WorkspaceBundle) => {
      queryClient.setQueryData(queryKeys.workspace, next);
    },
    [queryClient]
  );

  const updateCoachReport = useCallback(
    (next: SetStateAction<AiCoachReport | null>) => {
      queryClient.setQueryData<AiCoachState | null>(queryKeys.coachState, (prev) => {
        const prevReport = prev?.latestReport ?? null;
        const latestReport = typeof next === 'function' ? next(prevReport) : next;
        if (prev) return { ...prev, latestReport };
        return { latestReport, messages: [], storedMatchCount: 0, geminiConfigured: false };
      });
    },
    [queryClient]
  );

  useEffect(() => {
    const legacyTarget = resolveLegacyQueryRedirect(window.location.search);
    if (legacyTarget) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
      navigate(legacyTarget, { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (parsedRoute.view === 'replay' && parsedRoute.seekSec !== null) {
      setReplayInitialTab('roles');
      setReplaySeekSec(parsedRoute.seekSec);
      return;
    }
    setReplaySeekSec(null);
  }, [parsedRoute.view, parsedRoute.seekSec]);

  const selectedMemberKey = useMemo(() => {
    if (!workspace) return memberKeyState;
    if (activeView === 'individual' && parsedRoute.memberParam) {
      const matched = findMemberByUrlParam(workspace.team.roster, parsedRoute.memberParam);
      if (matched) return matched.memberKey;
    }
    return memberKeyState || workspace.team.roster[0]?.memberKey || '';
  }, [workspace, activeView, parsedRoute.memberParam, memberKeyState]);

  const filteredMatches = useMemo(() => {
    if (!workspace) return [];
    return filterMatchesByQueue(workspace.matches, 'flex').slice(0, 100);
  }, [workspace]);

  const selectedMatchId = useMemo(() => {
    if (!workspace) return matchIdState;
    if (activeView === 'replay' && parsedRoute.matchId) return parsedRoute.matchId;
    return matchIdState || filteredMatches[0]?.matchId || null;
  }, [workspace, activeView, parsedRoute.matchId, matchIdState, filteredMatches]);

  const summary = useMemo(() => {
    if (!workspace) return computeTeamAnalytics([], []);
    return computeTeamAnalytics(filteredMatches, workspace.team.roster);
  }, [filteredMatches, workspace]);

  const navigateToMember = useCallback(
    (memberKey: string) => {
      setMemberKeyState(memberKey);
      navigate(buildViewPath({ view: 'individual', memberKey }));
    },
    [navigate]
  );

  const navigateToTeamView = useCallback(
    (view: Exclude<NavView, 'individual'>, matchIdOverride?: string | null) => {
      navigate(
        buildViewPath({
          view,
          matchId: view === 'replay' ? (matchIdOverride ?? selectedMatchId) : undefined,
        })
      );
    },
    [navigate, selectedMatchId]
  );

  const actions = useWorkspaceActions({
    workspace,
    activeView,
    syncing,
    setSyncing,
    setMatchIdState,
    setWorkspaceCache,
    updateCoachReport,
    navigateToTeamView,
    showToast,
  });

  const autoSyncAttemptedRef = useRef(false);
  const { syncRiotAsync } = actions;
  useEffect(() => {
    if (!workspace || autoSyncAttemptedRef.current) return;
    autoSyncAttemptedRef.current = true;
    const lastSyncMs = workspace.team.lastSyncedAt ? Date.parse(workspace.team.lastSyncedAt) : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs > 2 * 60 * 1000;
    if (!workspace.team.riotKeyConfigured || !isStale) return;

    setSyncing(true);
    syncRiotAsync({ roster: workspace.team.roster, matchCount: 15, batchLimit: 10 })
      .then((res) => {
        if (res.syncedCount > 0 && res.matches[0]?.matchId) {
          setMatchIdState(res.matches[0].matchId);
          showToast(`방금 끝난 최신 경기 ${res.syncedCount}판을 자동으로 반영했습니다.`);
        }
      })
      .catch(() => {})
      .finally(() => setSyncing(false));
  }, [workspace, syncRiotAsync, showToast]);

  return {
    activeView,
    workspace,
    workspaceQuery,
    loading,
    loadError,
    summary,
    filteredMatches,
    selectedMemberKey,
    selectedMatchId,
    trendsSubTab,
    setTrendsSubTab,
    replayInitialTab,
    setReplayInitialTab,
    replaySeekSec,
    setReplaySeekSec,
    setMatchIdState,
    syncing,
    toast,
    coachReport,
    updateCoachReport,
    navigate,
    navigateToMember,
    navigateToTeamView,
    ...actions,
  };
}
