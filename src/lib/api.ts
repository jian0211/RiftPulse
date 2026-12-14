import {
  ApiError,
  createReadOnlyModeError,
  fetchJson,
  loadStaticSnapshot,
  reloadStaticSnapshotCache,
} from '@riftpulse/web/shared/api';
import {
  ActionItem,
  AiCoachState,
  AnalyzedMatch,
  DifficultyLevel,
  MatchCompEarlyAnalysis,
  MatchDeepReview,
  MatchStoryFeedbackBundle,
  MetricKey,
  RegionCode,
  RosterMember,
  TeamInfo,
} from '../types/analytics';
import { DEFAULT_DDRAGON_VERSION } from './constants';

export const IS_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';

export interface WorkspaceBundle {
  team: TeamInfo;
  matches: AnalyzedMatch[];
  actions: ActionItem[];
}

export interface StaticSnapshot {
  generatedAt: string;
  ddragonVersion: string;
  workspace: WorkspaceBundle;
  coachState: AiCoachState;
  compAnalyses: Record<string, MatchCompEarlyAnalysis>;
  deepReviews: Record<string, MatchDeepReview>;
  storyFeedbacks?: Record<string, MatchStoryFeedbackBundle>;
}

export { ApiError };

function loadSnapshot(bustCache = false): Promise<StaticSnapshot> {
  return loadStaticSnapshot<StaticSnapshot>({ bustCache });
}

export function reloadStaticSnapshot(): Promise<StaticSnapshot> {
  return reloadStaticSnapshotCache<StaticSnapshot>();
}

function rejectReadOnly(actionLabel: string): never {
  throw createReadOnlyModeError(actionLabel);
}

function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  return fetchJson<T>(url, options);
}

export const api = {
  getWorkspace: async () => {
    if (IS_STATIC_MODE) {
      const snap = await loadSnapshot();
      return snap.workspace;
    }
    return request<WorkspaceBundle>('/api/workspace', { method: 'GET' });
  },

  updateRoster: async (payload: {
    name: string;
    region: RegionCode;
    roster: RosterMember[];
  }) => {
    if (IS_STATIC_MODE) rejectReadOnly('팀 로스터 수정');
    return request<WorkspaceBundle>('/api/team/roster', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  syncRiot: async (
    payload: {
      roster?: RosterMember[];
      matchCount?: number;
      batchLimit?: number;
      seasonId?: string;
    } = {}
  ) => {
    if (IS_STATIC_MODE) rejectReadOnly('Riot 전적 동기화');
    return request<
      WorkspaceBundle & {
        syncedCount: number;
        candidateCount?: number;
        skippedExistingCount?: number;
        remainingCandidates?: number;
        rateLimitedPartial?: boolean;
      }
    >('/api/riot/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getCoachState: async () => {
    if (IS_STATIC_MODE) {
      const snap = await loadSnapshot();
      return snap.coachState;
    }
    return request<AiCoachState>('/api/coach/state', {
      method: 'GET',
    });
  },

  generateCoachReport: async () => {
    if (IS_STATIC_MODE) rejectReadOnly('AI 감독 리포트 생성');
    return request<{ report: import('../types/analytics').AiCoachReport }>('/api/coach/report', {
      method: 'POST',
    });
  },

  askCoach: async (question: string) => {
    if (IS_STATIC_MODE) rejectReadOnly('AI 감독 질문');
    return request<{
      userMessage: import('../types/analytics').AiCoachChatMessage;
      coachMessage: import('../types/analytics').AiCoachChatMessage;
    }>('/api/coach/chat', {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
  },

  clearCoachChat: async () => {
    if (IS_STATIC_MODE) rejectReadOnly('대화 초기화');
    return request<{ ok: boolean }>('/api/coach/chat', {
      method: 'DELETE',
    });
  },

  saveMatchNote: async (matchId: string, note: string) => {
    if (IS_STATIC_MODE) rejectReadOnly('경기 메모 저장');
    return request<{ ok: boolean; matchId: string; note: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/note`,
      {
        method: 'PUT',
        body: JSON.stringify({ note }),
      }
    );
  },

  getMatchCompAnalysis: async (matchId: string) => {
    if (IS_STATIC_MODE) {
      const snap = await loadSnapshot();
      const match = snap.workspace.matches.find((m) => m.matchId === matchId);
      return {
        matchId,
        enemies: match?.enemies || [],
        bans: match?.bans || [],
        analysis: snap.compAnalyses[matchId] || null,
        ddragonVersion: snap.ddragonVersion || DEFAULT_DDRAGON_VERSION,
      };
    }
    return request<{
      matchId: string;
      enemies: import('../types/analytics').EnemyPlayerSlot[];
      bans?: import('../types/analytics').DraftBanSlot[];
      analysis: MatchCompEarlyAnalysis | null;
      ddragonVersion: string;
    }>(`/api/matches/${encodeURIComponent(matchId)}/comp-analysis`, {
      method: 'GET',
    });
  },

  generateMatchCompAnalysis: async (matchId: string, force = false) => {
    if (IS_STATIC_MODE) rejectReadOnly('조합 AI 분석 생성');
    return request<{
      matchId: string;
      enemies: import('../types/analytics').EnemyPlayerSlot[];
      bans?: import('../types/analytics').DraftBanSlot[];
      analysis: MatchCompEarlyAnalysis;
      ddragonVersion: string;
    }>(`/api/matches/${encodeURIComponent(matchId)}/comp-analysis`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  reanalyzeMatch: async (matchId: string) => {
    if (IS_STATIC_MODE) rejectReadOnly('경기 재분석');
    return request<{ match: AnalyzedMatch }>(
      `/api/matches/${encodeURIComponent(matchId)}/reanalyze`,
      { method: 'POST' }
    );
  },

  getMatchDeepReview: async (matchId: string) => {
    if (IS_STATIC_MODE) {
      const snap = await loadSnapshot();
      return {
        matchId,
        review: snap.deepReviews[matchId] || null,
      };
    }
    return request<{
      matchId: string;
      review: MatchDeepReview | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/deep-review`, {
      method: 'GET',
    });
  },

  generateMatchDeepReview: async (matchId: string, force = false) => {
    if (IS_STATIC_MODE) rejectReadOnly('심층 AI 리뷰 생성');
    return request<{
      matchId: string;
      review: MatchDeepReview;
      upgradedMatch: AnalyzedMatch | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/deep-review`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  getMatchStoryFeedback: async (matchId: string) => {
    if (IS_STATIC_MODE) {
      const snap = await loadSnapshot();
      return {
        matchId,
        feedback: snap.storyFeedbacks?.[matchId] || null,
      };
    }
    return request<{
      matchId: string;
      feedback: MatchStoryFeedbackBundle | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/story-feedback`, {
      method: 'GET',
    });
  },

  generateMatchStoryFeedback: async (matchId: string, force = false) => {
    if (IS_STATIC_MODE) rejectReadOnly('시간순 맵 AI 피드백 생성');
    return request<{
      matchId: string;
      feedback: MatchStoryFeedbackBundle;
      upgradedMatch: AnalyzedMatch | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/story-feedback`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  getMatchVisionTimeline: async (matchId: string) => {
    if (IS_STATIC_MODE) {
      return {
        matchId,
        available: false as const,
        cached: false,
        timeline: null as unknown,
        reason: '정적 미리보기 모드에서는 저장된 경기 요약 데이터로 복기합니다.',
      };
    }
    return request<{
      matchId: string;
      available: boolean;
      cached?: boolean;
      timeline: unknown | null;
      reason?: string;
    }>(`/api/matches/${encodeURIComponent(matchId)}/vision-timeline`, {
      method: 'GET',
    });
  },

  createAction: async (payload: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    targetScope: string;
    targetName: string;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => {
    if (IS_STATIC_MODE) rejectReadOnly('액션 아이템 추가');
    return request<WorkspaceBundle>('/api/actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleAction: async (actionId: string, status: 'open' | 'done') => {
    if (IS_STATIC_MODE) rejectReadOnly('액션 상태 변경');
    return request<WorkspaceBundle>(`/api/actions/${encodeURIComponent(actionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  deleteAction: async (actionId: string) => {
    if (IS_STATIC_MODE) rejectReadOnly('액션 아이템 삭제');
    return request<WorkspaceBundle>(`/api/actions/${encodeURIComponent(actionId)}`, {
      method: 'DELETE',
    });
  },
};

