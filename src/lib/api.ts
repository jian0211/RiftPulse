import {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  RegionCode,
  RosterMember,
  TeamInfo,
} from '../types/analytics';

export interface WorkspaceBundle {
  team: TeamInfo;
  matches: AnalyzedMatch[];
  actions: ActionItem[];
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.error || `요청 처리 중 오류가 발생했습니다. (${res.status})`,
      data.code
    );
  }
  return data as T;
}

export const api = {
  getWorkspace: () => request<WorkspaceBundle>('/api/workspace', { method: 'GET' }),

  updateRoster: (payload: {
    name: string;
    region: RegionCode;
    roster: RosterMember[];
  }) =>
    request<WorkspaceBundle>('/api/team/roster', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  syncRiot: (
    payload: { roster?: RosterMember[]; matchCount?: number; batchLimit?: number } = {}
  ) =>
    request<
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
    }),

  getCoachState: () =>
    request<import('../types/analytics').AiCoachState>('/api/coach/state', {
      method: 'GET',
    }),

  generateCoachReport: () =>
    request<{ report: import('../types/analytics').AiCoachReport }>('/api/coach/report', {
      method: 'POST',
    }),

  askCoach: (question: string) =>
    request<{
      userMessage: import('../types/analytics').AiCoachChatMessage;
      coachMessage: import('../types/analytics').AiCoachChatMessage;
    }>('/api/coach/chat', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  clearCoachChat: () =>
    request<{ ok: boolean }>('/api/coach/chat', {
      method: 'DELETE',
    }),

  saveMatchNote: (matchId: string, note: string) =>
    request<{ ok: boolean; matchId: string; note: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/note`,
      {
        method: 'PUT',
        body: JSON.stringify({ note }),
      }
    ),

  getMatchCompAnalysis: (matchId: string) =>
    request<{
      matchId: string;
      enemies: import('../types/analytics').EnemyPlayerSlot[];
      analysis: import('../types/analytics').MatchCompEarlyAnalysis | null;
      ddragonVersion: string;
    }>(`/api/matches/${encodeURIComponent(matchId)}/comp-analysis`, {
      method: 'GET',
    }),

  generateMatchCompAnalysis: (matchId: string, force = false) =>
    request<{
      matchId: string;
      enemies: import('../types/analytics').EnemyPlayerSlot[];
      analysis: import('../types/analytics').MatchCompEarlyAnalysis;
      ddragonVersion: string;
    }>(`/api/matches/${encodeURIComponent(matchId)}/comp-analysis`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    }),

  reanalyzeMatch: (matchId: string) =>
    request<{ match: AnalyzedMatch }>(
      `/api/matches/${encodeURIComponent(matchId)}/reanalyze`,
      { method: 'POST' }
    ),

  getMatchDeepReview: (matchId: string) =>
    request<{
      matchId: string;
      review: import('../types/analytics').MatchDeepReview | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/deep-review`, {
      method: 'GET',
    }),

  generateMatchDeepReview: (matchId: string, force = false) =>
    request<{
      matchId: string;
      review: import('../types/analytics').MatchDeepReview;
      upgradedMatch: AnalyzedMatch | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/deep-review`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    }),

  createAction: (payload: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    targetScope: string;
    targetName: string;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) =>
    request<WorkspaceBundle>('/api/actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleAction: (actionId: string, status: 'open' | 'done') =>
    request<WorkspaceBundle>(`/api/actions/${encodeURIComponent(actionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteAction: (actionId: string) =>
    request<WorkspaceBundle>(`/api/actions/${encodeURIComponent(actionId)}`, {
      method: 'DELETE',
    }),
};

