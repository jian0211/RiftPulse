import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  createReadOnlyModeError,
  fetchJson,
  loadStaticSnapshot,
  queryKeys,
  reloadStaticSnapshotCache,
} from './index.ts';

const originalFetch = globalThis.fetch;

describe('shared/api 클라이언트 · 스냅샷 캐시 · 쿼리 키', () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('fetchJson은 200 JSON 응답을 반환하고, 잘못된 JSON이면 INVALID_JSON ApiError를 던지며, Content-Type 대소문자 헤더를 보존한다', async () => {
    // Given
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response('<html>fallback</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        })
      );
    globalThis.fetch = fetchMock;

    // When
    const success = await fetchJson<{ ok: boolean }>('/api/status', {
      headers: { 'content-type': 'application/custom+json' },
    });
    let invalidJsonErr: unknown = null;
    try {
      await fetchJson('/api/status');
    } catch (err) {
      invalidJsonErr = err;
    }

    // Then
    expect(success).toEqual({ ok: true });
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      'content-type': 'application/custom+json',
    });
    expect(invalidJsonErr).toBeInstanceOf(ApiError);
    if (invalidJsonErr instanceof ApiError) {
      expect(invalidJsonErr.code).toBe('INVALID_JSON');
    }
  });

  it('HTTP 오류 응답이면 서버 메시지/코드를, 메시지 누락 시 기본 오류 문구를 담은 ApiError를 던진다', async () => {
    // Given
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: '요청 한도 초과', code: 'RATE_LIMITED' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(new Response('not-json', { status: 502 }));
    globalThis.fetch = fetchMock;

    // When
    let err429: unknown = null;
    try {
      await fetchJson('/api/riot/sync', { method: 'POST' });
    } catch (error) {
      err429 = error;
    }

    let err502: unknown = null;
    try {
      await fetchJson('/api/workspace');
    } catch (error) {
      err502 = error;
    }

    // Then
    expect(err429).toBeInstanceOf(ApiError);
    if (err429 instanceof ApiError) {
      expect(err429.status).toBe(429);
      expect(err429.code).toBe('RATE_LIMITED');
      expect(err429.message).toBe('요청 한도 초과');
    }
    expect(err502).toBeInstanceOf(ApiError);
    if (err502 instanceof ApiError) {
      expect(err502.status).toBe(502);
      expect(err502.message).toContain('502');
    }
  });

  it('정적 모드 오류 팩토리는 STATIC_MODE 코드와 HTTP 400 ApiError를 생성한다', () => {
    // Given
    const label = '팀 로스터 수정';

    // When
    const err = createReadOnlyModeError(label);

    // Then
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.code).toBe('STATIC_MODE');
    expect(err.message).toContain(label);
  });

  it('스냅샷 클라이언트는 네트워크 거부나 HTTP 오류 후 캐시를 초기화해 재시도를 허용하고 성공 결과를 캐시한다', async () => {
    // Given
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ version: 1 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ version: 2 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    globalThis.fetch = fetchMock;

    // When
    await expect(loadStaticSnapshot({ baseUrl: '/RetryTest/', bustCache: true })).rejects.toThrow(
      'network down'
    );
    await expect(loadStaticSnapshot({ baseUrl: '/RetryTest/' })).rejects.toMatchObject({
      status: 404,
      code: 'SNAPSHOT_LOAD_FAILED',
    });
    const firstSuccess = await loadStaticSnapshot<{ version: number }>({ baseUrl: '/RetryTest/' });
    const cachedSuccess = await loadStaticSnapshot<{ version: number }>({ baseUrl: '/RetryTest/' });
    const reloaded = await reloadStaticSnapshotCache<{ version: number }>('/RetryTest/');

    // Then
    expect(firstSuccess.version).toBe(1);
    expect(cachedSuccess.version).toBe(1);
    expect(reloaded.version).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[3]?.[0])).toContain('/RetryTest/snapshot.json?t=');
  });

  it('TanStack Query 키 팩토리는 경기별·도메인별 고유 튜플을 반환한다', () => {
    // Given
    const matchId = 'KR_12345';

    // When
    const keys = {
      workspace: queryKeys.workspace,
      coachState: queryKeys.coachState,
      matchComp: queryKeys.matchComp(matchId),
      matchDeepReview: queryKeys.matchDeepReview(matchId),
      matchStoryFeedback: queryKeys.matchStoryFeedback(matchId),
      matchVisionTimeline: queryKeys.matchVisionTimeline(matchId),
    };

    // Then
    expect(keys.workspace).toEqual(['workspace']);
    expect(keys.coachState).toEqual(['coachState']);
    expect(keys.matchComp).toEqual(['match', 'KR_12345', 'compAnalysis']);
    expect(keys.matchDeepReview).toEqual(['match', 'KR_12345', 'deepReview']);
    expect(keys.matchStoryFeedback).toEqual(['match', 'KR_12345', 'storyFeedback']);
    expect(keys.matchVisionTimeline).toEqual(['match', 'KR_12345', 'visionTimeline']);
  });
});
