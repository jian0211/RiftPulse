import { GoogleGenAI } from '@google/genai';
import { getCoachModels, getGeminiApiKey } from '../../config/env.ts';

export class CoachAgentError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new CoachAgentError(
      503,
      'GEMINI_KEY_MISSING',
      '서버에 GEMINI_API_KEY가 설정되어 있지 않습니다. .env 또는 Secrets 패널에서 키를 확인해 주세요.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function handleGeminiError(err: unknown): never {
  if (err instanceof CoachAgentError) throw err;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    throw new CoachAgentError(
      403,
      'GEMINI_KEY_INVALID',
      'Gemini API 키가 유효하지 않거나 권한이 없습니다. API 키 설정을 확인해 주세요.'
    );
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    throw new CoachAgentError(
      429,
      'GEMINI_RATE_LIMIT',
      'Gemini API 호출 한도에 도달했습니다. 잠시 후 다시 시도하거나 결제 키를 확인해 주세요.'
    );
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    throw new CoachAgentError(
      503,
      'GEMINI_OVERLOADED',
      '현재 Gemini AI 서버에 일시적으로 요청이 몰려 있습니다. 10~20초 후 다시 버튼을 눌러 시도해 주세요.'
    );
  }
  throw new CoachAgentError(
    502,
    'GEMINI_UPSTREAM_ERROR',
    `AI 감독 분석 요청 중 오류가 발생했습니다: ${msg.slice(0, 180)}`
  );
}

export async function generateWithRetryMeta<T>(
  fn: (model: string) => Promise<T>,
  modelsOverride?: readonly string[]
): Promise<{ result: T; modelUsed: string }> {
  const models =
    modelsOverride && modelsOverride.length > 0 ? modelsOverride : getCoachModels();
  let lastErr: unknown;
  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const result = await fn(model);
        return { result, modelUsed: model };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isModelUnavailable =
          msg.includes('404') ||
          msg.includes('NOT_FOUND') ||
          msg.includes('not found') ||
          msg.includes('is not supported');
        const isRateLimit = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('DEADLINE_EXCEEDED');

        if (isModelUnavailable || isRateLimit) {
          // Immediately try next model in fallback chain if available
          if (mIdx < models.length - 1) {
            break;
          }
          throw err;
        }
        if (!isTransient) {
          throw err;
        }
        const isLastTryOverall =
          mIdx === models.length - 1 && attempt === maxAttempts - 1;
        if (isLastTryOverall) {
          throw err;
        }
        await new Promise((res) => setTimeout(res, 1200 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export async function generateWithRetry<T>(
  fn: (model: string) => Promise<T>,
  modelsOverride?: readonly string[]
): Promise<T> {
  const { result } = await generateWithRetryMeta(fn, modelsOverride);
  return result;
}
