import { isDomainError } from '@riftpulse/domain';
import {
  getAllowedRiotRegionHost,
  validateRiotIdSegment,
  validateRiotMatchId,
} from '@riftpulse/server/adapters/riot';

const RIOT_FETCH_TIMEOUT_MS = 10_000;

export class RiotApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getAllowedRegionHost(region: string): string {
  try {
    return getAllowedRiotRegionHost(region);
  } catch (err) {
    if (isDomainError(err)) {
      throw new RiotApiError(400, 'INVALID_REGION', err.message);
    }
    throw err;
  }
}

export function validateRiotIdPart(value: string, maxLen: number): string {
  try {
    return validateRiotIdSegment(value, maxLen);
  } catch (err) {
    if (isDomainError(err)) {
      throw new RiotApiError(400, 'INVALID_RIOT_ID', err.message);
    }
    throw err;
  }
}

export function validateMatchId(matchId: string): string {
  try {
    return validateRiotMatchId(matchId);
  } catch (err) {
    if (isDomainError(err)) {
      throw new RiotApiError(400, 'INVALID_MATCH_ID', err.message);
    }
    throw err;
  }
}

export async function riotFetch<T>(url: string, apiKey: string, attempt = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        'X-Riot-Token': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(RIOT_FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    if (isTimeout && attempt < 1) {
      await sleep(1000);
      return riotFetch<T>(url, apiKey, attempt + 1);
    }
    throw new RiotApiError(
      504,
      'RIOT_TIMEOUT',
      'Riot API 응답이 지연되었습니다. 잠시 후 다시 시도해 주세요.'
    );
  }

  if (res.status === 401 || res.status === 403) {
    throw new RiotApiError(
      403,
      'RIOT_KEY_INVALID',
      'Riot API 키가 만료되었거나 유효하지 않습니다. (개발자 키는 24시간마다 갱신이 필요합니다.)'
    );
  }
  if (res.status === 429) {
    const retryAfterSec = Math.min(4, Math.max(1, Number(res.headers.get('Retry-After') || 2)));
    if (attempt < 2) {
      await sleep(retryAfterSec * 1000);
      return riotFetch<T>(url, apiKey, attempt + 1);
    }
    throw new RiotApiError(
      429,
      'RIOT_RATE_LIMIT',
      'Riot API 호출 한도에 도달했습니다. 1~2분 후 추가 누적 수집을 눌러 이어서 받아주세요.'
    );
  }
  if (res.status === 404) {
    throw new RiotApiError(
      404,
      'RIOT_NOT_FOUND',
      '요청한 Riot 계정 또는 경기를 찾을 수 없습니다. 닉네임과 태그(#KR1 등)를 확인해 주세요.'
    );
  }
  if (!res.ok) {
    throw new RiotApiError(
      502,
      'RIOT_UPSTREAM_ERROR',
      `Riot API 응답 오류가 발생했습니다. (HTTP ${res.status})`
    );
  }
  return (await res.json()) as T;
}
