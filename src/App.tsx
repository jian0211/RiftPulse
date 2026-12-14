import React, {
  lazy,
  type SetStateAction,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { queryKeys } from '@riftpulse/web/shared/api';
import {
  buildShareableHashUrl,
  buildViewPath,
  type NavView,
  parseLocationToViewState,
  resolveLegacyQueryRedirect,
} from '@riftpulse/web/shared/config';
import {
  BookOpen,
  Crosshair,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import type { MatchTab } from './components/LatestMatchView';

const AnalysisPrinciplesView = lazy(() =>
  import('./components/AnalysisPrinciplesView').then((m) => ({
    default: m.AnalysisPrinciplesView,
  }))
);
const IndividualView = lazy(() =>
  import('./components/IndividualView').then((m) => ({ default: m.IndividualView }))
);
const LatestMatchView = lazy(() =>
  import('./components/LatestMatchView').then((m) => ({ default: m.LatestMatchView }))
);
const OverviewView = lazy(() =>
  import('./components/OverviewView').then((m) => ({ default: m.OverviewView }))
);
const TeamRosterView = lazy(() =>
  import('./components/TeamRosterView').then((m) => ({ default: m.TeamRosterView }))
);
const TrendsAndCoachView = lazy(() =>
  import('./components/TrendsAndCoachView').then((m) => ({ default: m.TrendsAndCoachView }))
);

import {
  api,
  ApiError,
  IS_STATIC_MODE,
  reloadStaticSnapshot,
  WorkspaceBundle,
} from './lib/api';
import {
  computeTeamAnalytics,
  filterMatchesByQueue,
} from './lib/analyticsEngine';
import { formatKstDateTime } from './lib/dateFormat';
import {
  AiCoachRecommendedAction,
  AiCoachReport,
  type AiCoachState,
  DifficultyLevel,
  MetricKey,
  RegionCode,
  ROLE_LABELS,
  RosterMember,
} from './types/analytics';

const GITHUB_REPO = import.meta.env.VITE_GITHUB_REPO || 'jian0211/RiftPulse';
const GITHUB_SYNC_WORKFLOW_URL = `https://github.com/${GITHUB_REPO}/actions/workflows/sync-riot.yml`;

const TEAM_NAV_ITEMS: Array<{
  id: Exclude<NavView, 'individual' | 'roster'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: '홈 대시보드', icon: LayoutDashboard },
  { id: 'replay', label: '경기 리플레이', icon: Crosshair },
  { id: 'trends', label: '전체 트렌드 · AI 감독', icon: TrendingUp },
  { id: 'principles', label: '승리 기준 · 분석 원칙', icon: BookOpen },
];

const VIEW_TITLES: Record<NavView, string> = {
  overview: '홈 대시보드 (5분 브리핑)',
  replay: '경기 리플레이 · 통합 시야 복기',
  trends: '전체 트렌드 · AI 감독실',
  principles: '우리 팀 승리 기준 · 분석 원칙',
  individual: '개인 성장 페이지',
  roster: '설정 · 6인 멤버 & Riot 동기화',
};

const VIEW_DESCRIPTIONS: Record<NavView, string> = {
  overview:
    '팀 운영 KPI 5종(100점) × 개인 토탈 KPI 3계층(100점) 70점 4사분면 교차 진단과 AI 감독 5분 브리핑을 한눈에 확인합니다.',
  replay:
    '개별 경기의 밴픽, 00:00→종료 연속 타임라인 스토리, 15분+ 3대 시야 의도, 3계층(40+30+30) 포지션 성적표 및 2축 KPI를 한 화면에서 복기합니다.',
  trends:
    '누적 경기의 성장 추이와 조합·듀오 시너지를 살피고 단일 평가 기준서 기반 AI 감독과 1:1 전술 코칭을 진행합니다.',
  principles:
    'RiftPulse 전 페이지(홈 대시보드·개인 성장·경기 리플레이·AI 코치)의 단일 기준인 개인 토탈 KPI 3계층(40+30+30), 팀 운영·본인 팀 기여 5종(100점), 70점 4사분면, S~D 5단계 등급, 노이즈 필터 3종을 정의합니다.',
  individual:
    '선택한 멤버의 개인 토탈 KPI 3계층(100점 · S~D) × 본인 팀 기여 KPI 5종(100점) 2축 교차 진단, 챔프·상성 분석과 개인 미션을 확인합니다.',
  roster:
    '고정 6인 로스터 계정 정보를 관리하고 Riot Match-V5 API에서 자유랭크 5:5 (2인+) 경기를 동기화합니다.',
};

function findMemberByUrlParam(
  roster: RosterMember[],
  rawParam: string | null
): RosterMember | undefined {
  if (!rawParam) return undefined;
  const target = rawParam.trim();
  if (!target) return undefined;
  return roster.find(
    (m) =>
      m.memberKey === target ||
      m.displayName === target ||
      m.gameName === target
  );
}

export default function App() {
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
  const [replayInitialTab, setReplayInitialTab] = useState<MatchTab>('flow');
  const [replaySeekSec, setReplaySeekSec] = useState<number | null>(null);
  const [memberKeyState, setMemberKeyState] = useState<string>('');
  const [matchIdState, setMatchIdState] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [generatingCoachReport, setGeneratingCoachReport] = useState(false);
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
      setWorkspaceCache({
        team: res.team,
        matches: res.matches,
        actions: res.actions,
      });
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

  useEffect(() => {
    const legacyTarget = resolveLegacyQueryRedirect(window.location.search);
    if (legacyTarget) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
      navigate(legacyTarget, { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (parsedRoute.view === 'replay' && parsedRoute.seekSec !== null) {
      setReplayInitialTab('flow');
      setReplaySeekSec(parsedRoute.seekSec);
      return;
    }
    setReplaySeekSec(null);
  }, [parsedRoute.view, parsedRoute.seekSec]);

  const autoSyncAttemptedRef = useRef(false);
  const { mutateAsync: syncRiotAsync } = syncRiotMutation;
  useEffect(() => {
    if (!workspace || autoSyncAttemptedRef.current) return;
    autoSyncAttemptedRef.current = true;
    const lastSyncMs = workspace.team.lastSyncedAt
      ? Date.parse(workspace.team.lastSyncedAt)
      : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs > 2 * 60 * 1000;
    if (!workspace.team.riotKeyConfigured || !isStale) return;

    setSyncing(true);
    syncRiotAsync({
      roster: workspace.team.roster,
      matchCount: 15,
      batchLimit: 10,
    })
      .then((res) => {
        if (res.syncedCount > 0 && res.matches[0]?.matchId) {
          setMatchIdState(res.matches[0].matchId);
          showToast(`방금 끝난 최신 경기 ${res.syncedCount}판을 자동으로 반영했습니다.`);
        }
      })
      .catch(() => {
        // Silent fail on background auto-sync; user can trigger manual Riot 동기화 anytime
      })
      .finally(() => {
        setSyncing(false);
      });
  }, [workspace, syncRiotAsync, showToast]);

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
    if (activeView === 'replay' && parsedRoute.matchId) {
      return parsedRoute.matchId;
    }
    return matchIdState || filteredMatches[0]?.matchId || null;
  }, [workspace, activeView, parsedRoute.matchId, matchIdState, filteredMatches]);

  const navigateToMember = useCallback(
    (memberKey: string) => {
      setMemberKeyState(memberKey);
      setMobileMenuOpen(false);
      navigate(buildViewPath({ view: 'individual', memberKey }));
    },
    [navigate]
  );

  const navigateToTeamView = useCallback(
    (view: Exclude<NavView, 'individual'>, matchIdOverride?: string | null) => {
      setMobileMenuOpen(false);
      navigate(
        buildViewPath({
          view,
          matchId: view === 'replay' ? (matchIdOverride ?? selectedMatchId) : undefined,
        })
      );
    },
    [navigate, selectedMatchId]
  );

  const summary = useMemo(() => {
    if (!workspace) {
      return computeTeamAnalytics([], []);
    }
    return computeTeamAnalytics(filteredMatches, workspace.team.roster);
  }, [filteredMatches, workspace]);

  if (loading && !workspace) {
    return (
      <div className="min-h-screen bg-[#F2F4F0] text-[#121A14] flex items-center justify-center p-6">
        <div className="rp-card px-6 py-5 text-xs text-[#5A665C] flex items-center gap-3">
          <RefreshCw className="w-4 h-4 animate-spin text-[#4D7C0F]" />
          <span className="font-medium">6인 고정팀 대시보드 데이터를 불러오는 중...</span>
        </div>
      </div>
    );
  }

  if (loadError || !workspace) {
    return (
      <div className="min-h-screen bg-[#F2F4F0] text-[#121A14] flex items-center justify-center p-6">
        <div className="rp-card p-7 max-w-md w-full space-y-4 text-center">
          <p className="text-sm font-semibold text-[#E11D48]">
            {loadError || '데이터를 불러오지 못했습니다.'}
          </p>
          <button
            type="button"
            onClick={() => workspaceQuery.refetch()}
            className="px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] text-[#F7FAF7] hover:bg-[#1B2F22] transition-colors cursor-pointer"
          >
            다시 시도
          </button>
        </div>
      </div>
    );
  }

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
        metricKey: promise.metricKey,
        difficulty: promise.difficulty,
        targetScope: 'TEAM',
        targetName: '팀 전체',
        title: promise.title,
        currentValue: promise.currentValue,
        goalValue: promise.goalValue,
        howToExecute: promise.howToExecute,
      });
      showToast('팀 공유 체크리스트에 보이스 콜 약속을 추가했습니다.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '약속 추가에 실패했습니다.');
    }
  };

  const handleCreateCustomAction = async (payload: {
    title: string;
    targetScope: string;
    targetName: string;
    difficulty: DifficultyLevel;
    goalValue: string;
    howToExecute: string;
  }) => {
    await createActionMutation.mutateAsync({
      metricKey: 'vision_habits',
      difficulty: payload.difficulty,
      targetScope: payload.targetScope,
      targetName: payload.targetName,
      title: payload.title,
      currentValue: '팀 직접 설정',
      goalValue: payload.goalValue,
      howToExecute: payload.howToExecute,
    });
    showToast('새 개선 과제를 등록했습니다.');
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
    const member = workspace.team.roster.find((m) => m.memberKey === memberKey);
    const hashPath = buildViewPath({ view: 'individual', memberKey });
    const shareUrl = buildShareableHashUrl(
      window.location.origin,
      window.location.pathname,
      hashPath
    );
    const finish = () =>
      showToast(
        `${member?.displayName || memberKey}님의 개인 페이지 링크를 복사했습니다.`
      );

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(finish)
        .catch(() => {
          const el = document.createElement('textarea');
          el.value = shareUrl;
          el.style.position = 'fixed';
          el.style.opacity = '0';
          document.body.appendChild(el);
          el.select();
          try {
            document.execCommand('copy');
          } finally {
            document.body.removeChild(el);
          }
          finish();
        });
    } else {
      const el = document.createElement('textarea');
      el.value = shareUrl;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(el);
      }
      finish();
    }
  };

  const handleToggleAction = async (
    actionId: string,
    nextStatus: 'open' | 'done'
  ) => {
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
      showToast(
        err instanceof ApiError
          ? err.message
          : 'AI 코칭 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setGeneratingCoachReport(false);
    }
  };

  const handleAddCoachAction = async (act: AiCoachRecommendedAction) => {
    try {
      const matchedMember = workspace.team.roster.find(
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
    if (syncing) return;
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
      if (res.syncedCount > 0 && res.matches[0]?.matchId) {
        setMatchIdState(res.matches[0].matchId);
      }
      const skipped = res.skippedExistingCount || 0;
      const remaining = res.remainingCandidates || 0;
      const remainNote =
        remaining > 0
          ? ` (미수집 후보 ${remaining}판 남음 · 한 번 더 누르면 이어서 수집)`
          : '';
      const msg =
        res.syncedCount > 0
          ? `자유랭크 5:5(2인+) 신규 경기 ${res.syncedCount}판을 분석·저장했습니다.${skipped > 0 ? ` (기존 ${skipped}판 유지)` : ''}${remainNote}`
          : skipped > 0
            ? `최근 자유랭크 5:5 ${skipped}판은 이미 최신 상태로 저장되어 있습니다.${remainNote}`
            : '최근 자유랭크 전적에서 2인 이상 함께한 경기가 발견되지 않았습니다.';
      setSyncSuccessMsg(msg);
      showToast(msg);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Riot API 동기화 중 오류가 발생했습니다.';
      setSyncError(message);
      if (activeView !== 'roster' && activeView !== 'trends') {
        navigateToTeamView('roster');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleAccumulateMatches = async () => {
    await handleSyncRiot(workspace.team.roster, 100, 25);
  };

  const handleSaveMatchNote = async (matchId: string, note: string) => {
    await saveMatchNoteMutation.mutateAsync({ matchId, note });
    showToast('경기 회고 메모를 저장했습니다.');
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white text-[#121A14]">
      {/* Brand Header */}
      <div className="h-14 px-5 border-b border-[#E1E5DC] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#132118] text-[#84CC16] flex items-center justify-center font-mono text-xs font-extrabold tracking-tight shrink-0">
            RP
          </div>
          <div className="min-w-0">
            <span className="block font-display text-sm font-extrabold tracking-tight text-[#121A14] leading-none whitespace-nowrap">
              RiftPulse
            </span>
            <span className="block font-mono text-[10px] font-semibold text-[#4D7C0F] tracking-wider mt-0.5">
              CONTROL TOWER
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="메뉴 닫기"
          className="lg:hidden p-1.5 rounded-lg text-[#5A665C] hover:text-[#121A14] hover:bg-[#F2F4F0]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Fixed 6-Member Squad Info */}
      <div className="px-3.5 pt-3 pb-2 shrink-0">
        <div className="px-3 py-2 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#121A14] truncate">
            {workspace.team.name}
          </p>
          <p className="text-[11px] text-[#4D7C0F] font-mono font-semibold tabular-nums shrink-0">
            {workspace.team.roster.length}인 · {workspace.team.region.toUpperCase()}
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-1.5 space-y-3.5 overflow-y-auto">
        <div className="space-y-0.5">
          <p className="px-3 pb-1 text-[11px] font-semibold text-[#5A665C] tracking-wide">
            팀 분석
          </p>
          {TEAM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTeamView(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-2xl transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#132118] text-[#F7FAF7] shadow-sm'
                    : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#84CC16]' : 'text-[#5A665C]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Direct 6-Member Personal Growth Pages */}
        <div className="space-y-0.5 pt-2.5 border-t border-[#E1E5DC]">
          <p className="px-3 pb-1 text-[11px] font-semibold text-[#5A665C] tracking-wide">
            멤버별 개인 페이지
          </p>
          {workspace.team.roster.map((m) => {
            const active =
              activeView === 'individual' && selectedMemberKey === m.memberKey;
            const agg = summary.memberAggregates[m.memberKey];
            const roleTag = agg?.primaryRole ? ROLE_LABELS[agg.primaryRole] : '-';
            return (
              <button
                key={m.memberKey}
                type="button"
                onClick={() => navigateToMember(m.memberKey)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs rounded-xl transition-all cursor-pointer ${
                  active
                    ? 'bg-[#ECFCCB] text-[#365314] font-bold border border-[#BEF264]'
                    : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5] font-medium border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <UserCheck
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-[#4D7C0F]' : 'opacity-70'
                    }`}
                  />
                  <span className="truncate">{m.displayName}</span>
                </span>
                <span
                  className={`text-[11px] font-mono tabular-nums shrink-0 ${
                    active ? 'text-[#3F6212]' : 'text-[#8A978C]'
                  }`}
                >
                  {roleTag}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom Compact Summary + Actions + Settings */}
      <div className="p-3 border-t border-[#E1E5DC] space-y-2 bg-[#FAFBF9] shrink-0">
        <div className="px-2 text-[11px] text-[#5A665C] space-y-1">
          <p className="flex items-center justify-between font-mono tabular-nums">
            <span>저장된 경기</span>
            <span className="font-bold text-[#121A14]">{workspace.matches.length}판</span>
          </p>
          <p className="flex items-center justify-between font-mono tabular-nums">
            <span>진행 중 미션</span>
            <span className="font-bold text-[#4D7C0F]">
              {workspace.actions.filter((a) => a.status === 'open').length}건
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {IS_STATIC_MODE ? (
            <>
              <button
                type="button"
                disabled={syncing}
                onClick={async () => {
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
                }}
                title="GitHub Pages에 반영된 최신 스냅샷 데이터를 다시 불러옵니다."
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-[#F2F4F0] border border-[#E1E5DC] text-[#121A14] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>새로고침</span>
              </button>
              <a
                href={GITHUB_SYNC_WORKFLOW_URL}
                target="_blank"
                rel="noopener noreferrer"
                title="GitHub Actions에서 Riot API 최신 경기 동기화를 수동 실행합니다 (Run workflow)."
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap"
              >
                <span>Riot 동기화</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </>
          ) : (
            <button
              type="button"
              disabled={syncing}
              onClick={() => handleSyncRiot()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? '동기화 중' : 'Riot 동기화'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigateToTeamView('roster')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            activeView === 'roster'
              ? 'bg-[#132118] text-[#F7FAF7]'
              : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F2F4F0]'
          }`}
        >
          <Settings
            className={`w-4 h-4 shrink-0 ${
              activeView === 'roster' ? 'text-[#84CC16]' : ''
            }`}
          />
          <span>설정 (멤버 · 동기화)</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F2F4F0] text-[#121A14] flex">
      {/* Desktop Fixed Sidebar (252px) */}
      <aside className="hidden lg:block w-[252px] shrink-0 border-r border-[#E1E5DC] bg-white sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#132118]/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-white border-r border-[#E1E5DC] h-full z-10 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile-only Drawer Trigger Bar */}
        <header className="lg:hidden h-14 border-b border-[#E1E5DC] bg-white/95 backdrop-blur-md sticky top-0 z-30 px-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="내비게이션 열기"
            className="p-2 -ml-2 rounded-lg text-[#5A665C] hover:text-[#121A14] hover:bg-[#F2F4F0]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#132118] text-[#84CC16] flex items-center justify-center font-mono text-[10px] font-bold">
              RP
            </span>
            <span className="font-display text-sm font-extrabold tracking-tight text-[#121A14]">
              RiftPulse
            </span>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-3 sm:p-5 lg:px-5 lg:py-5 xl:px-6 max-w-[1680px] w-full">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#121A14]">
                {activeView === 'individual'
                  ? `${
                      workspace.team.roster.find(
                        (m) => m.memberKey === selectedMemberKey
                      )?.displayName || '멤버'
                    } 개인 성장 페이지`
                  : VIEW_TITLES[activeView]}
              </h1>
              <div className="group relative inline-flex items-center">
                <button
                  type="button"
                  aria-label="페이지 설명 보기"
                  className="p-1.5 rounded-full text-[#5A665C] hover:text-[#4D7C0F] hover:bg-white transition-colors cursor-help focus:outline-none"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 z-40 w-72 sm:w-80 rounded-2xl border border-[#2A4534] bg-[#132118] px-4 py-3 text-xs leading-relaxed text-[#F7FAF7] shadow-xl"
                >
                  {VIEW_DESCRIPTIONS[activeView]}
                </div>
              </div>
            </div>

            {activeView !== 'roster' && filteredMatches[0] && (
              <div className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E1E5DC] text-xs font-mono tabular-nums text-[#5A665C]">
                <span className="w-2 h-2 rounded-full bg-[#84CC16]" />
                <span>최신 {formatKstDateTime(filteredMatches[0].gameCreation)}</span>
                <span className="text-[#C8D0BF]">·</span>
                <span className="font-semibold text-[#121A14]">{filteredMatches.length}경기</span>
              </div>
            )}
          </div>

          <Suspense
            fallback={
              <div className="rp-card py-20 text-center text-xs font-medium text-[#5A665C]">
                화면을 불러오는 중...
              </div>
            }
          >
            {activeView === 'overview' && (
              <OverviewView
                matches={filteredMatches}
                roster={workspace.team.roster}
                aiReport={coachReport}
                generatingAiReport={generatingCoachReport}
                onRefreshAiReport={handleRefreshCoachReport}
                onInspectMatch={(matchId, tab = 'flow') => {
                  setMatchIdState(matchId);
                  setReplayInitialTab(tab);
                  setReplaySeekSec(null);
                  navigateToTeamView('replay', matchId);
                }}
                onSelectMember={(mk) => navigateToMember(mk)}
                onGoToSync={() => navigateToTeamView('roster')}
                onGoToCoach={() => {
                  setTrendsSubTab('coach');
                  navigateToTeamView('trends');
                }}
                onGoToTrends={() => {
                  setTrendsSubTab('trends');
                  navigateToTeamView('trends');
                }}
                onGoToKpiDiagnosis={() => {
                  setTrendsSubTab('kpi');
                  navigateToTeamView('trends');
                }}
                onGoToPrinciples={() => navigateToTeamView('principles')}
              />
            )}

            {activeView === 'replay' && (
              <LatestMatchView
                matches={filteredMatches}
                roster={workspace.team.roster}
                actions={workspace.actions}
                ddragonVersion={workspace.team.ddragonVersion}
                selectedMatchId={selectedMatchId}
                initialTab={replayInitialTab}
                initialSeekSec={replaySeekSec}
                onSelectMatch={(nextMatchId) => {
                  setReplaySeekSec(null);
                  setMatchIdState(nextMatchId);
                  navigate(buildViewPath({ view: 'replay', matchId: nextMatchId }), {
                    replace: true,
                  });
                }}
                onSelectMember={(mk) => navigateToMember(mk)}
                onAddTeamPromise={handleAddTeamPromise}
                onSaveNote={handleSaveMatchNote}
                onMatchUpgraded={(upgraded) => {
                  queryClient.setQueryData<WorkspaceBundle | undefined>(
                    queryKeys.workspace,
                    (prev) => {
                      if (!prev) return prev;
                      return {
                        ...prev,
                        matches: prev.matches.map((m) =>
                          m.matchId === upgraded.matchId ? upgraded : m
                        ),
                      };
                    }
                  );
                }}
                onGoToSync={() => navigateToTeamView('roster')}
                onGoToPrinciples={() => navigateToTeamView('principles')}
              />
            )}

            {activeView === 'trends' && (
              <TrendsAndCoachView
                summary={summary}
                matches={filteredMatches}
                roster={workspace.team.roster}
                actions={workspace.actions}
                syncing={syncing}
                syncError={syncError}
                externalReport={coachReport}
                initialSubTab={trendsSubTab}
                onReportUpdated={updateCoachReport}
                onAccumulateMatches={handleAccumulateMatches}
                onAddCoachAction={handleAddCoachAction}
                onSelectMember={(mk) => navigateToMember(mk)}
                onGoToPrinciples={() => navigateToTeamView('principles')}
                onAddAction={IS_STATIC_MODE ? undefined : handleAddPersonalMission}
              />
            )}

            {activeView === 'principles' && (
              <AnalysisPrinciplesView
                matches={filteredMatches}
                onGoToLatestMatch={() => navigateToTeamView('replay')}
                onGoToOverview={() => navigateToTeamView('overview')}
              />
            )}

            {activeView === 'individual' && (
              <IndividualView
                summary={summary}
                matches={filteredMatches}
                roster={workspace.team.roster}
                actions={workspace.actions}
                ddragonVersion={workspace.team.ddragonVersion}
                selectedMemberKey={selectedMemberKey}
                aiReport={coachReport}
                generatingAiReport={generatingCoachReport}
                onRefreshAiReport={handleRefreshCoachReport}
                onSelectMember={(mk) => navigateToMember(mk)}
                onCopyMemberLink={handleCopyMemberLink}
                onAddPersonalMission={handleAddPersonalMission}
                onToggleAction={handleToggleAction}
                onDeleteAction={handleDeleteAction}
                onInspectMatch={(matchId) => {
                  setMatchIdState(matchId);
                  setReplaySeekSec(null);
                  navigateToTeamView('replay', matchId);
                }}
                onGoToPrinciples={() => navigateToTeamView('principles')}
              />
            )}

            {activeView === 'roster' && (
              <TeamRosterView
                team={workspace.team}
                summary={summary}
                onSaveRoster={handleSaveRoster}
                onSyncRiot={handleSyncRiot}
                syncing={syncing}
                syncError={syncError}
                syncSuccessMsg={syncSuccessMsg}
              />
            )}
          </Suspense>
        </main>

        {/* Bottom Breadcrumb & Match Status Footer */}
        <footer className="border-t border-[#E1E5DC] px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A665C]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#5A665C] font-medium truncate max-w-[140px] sm:max-w-none">
              {workspace.team.name}
            </span>
            <span className="text-[#C8D0BF]" aria-hidden="true">/</span>
            <span className="text-[#121A14] font-semibold truncate">
              {activeView === 'individual'
                ? `${
                    workspace.team.roster.find(
                      (m) => m.memberKey === selectedMemberKey
                    )?.displayName || '멤버'
                  } 개인 성장 페이지`
                : VIEW_TITLES[activeView]}
            </span>
          </div>

          {activeView !== 'roster' && (
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#5A665C] font-mono tabular-nums">
              {filteredMatches[0] && (
                <span>
                  최신 경기 {formatKstDateTime(filteredMatches[0].gameCreation)}
                </span>
              )}
              {workspace.team.lastSyncedAt && (
                <>
                  <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                  <span>
                    동기화 {formatKstDateTime(workspace.team.lastSyncedAt)}
                  </span>
                </>
              )}
              <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
              <span>총 {filteredMatches.length}경기</span>
            </div>
          )}
        </footer>
      </div>

      {/* High-Contrast Deep Forest Ink Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#132118] border border-[#2A4534] text-[#F7FAF7] text-xs font-medium px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5"
        >
          <span className="w-2 h-2 rounded-full bg-[#84CC16] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
