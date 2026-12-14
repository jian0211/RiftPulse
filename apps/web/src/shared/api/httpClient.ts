import { ApiError } from './apiError.ts';

interface JsonErrorBody {
  error?: string;
  code?: string;
}

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    const out: Record<string, string> = {};
    headers.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return headers;
}

function buildJsonHeaders(extra?: HeadersInit): Record<string, string> {
  const merged = normalizeHeaders(extra);
  const hasContentType = Object.keys(merged).some((k) => k.toLowerCase() === 'content-type');
  return hasContentType ? merged : { 'Content-Type': 'application/json', ...merged };
}

export async function fetchJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: buildJsonHeaders(options.headers),
  });

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as JsonErrorBody;
    throw new ApiError(
      response.status,
      errPayload.error || `요청 처리 중 오류가 발생했습니다. (${response.status})`,
      errPayload.code
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, '서버 응답 형식이 올바르지 않습니다.', 'INVALID_JSON');
  }
}
