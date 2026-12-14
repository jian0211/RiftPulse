import { DomainError } from '@riftpulse/domain';
import { z } from 'zod';

function toTrimmedBoundedString(maxLen: number) {
  return z.unknown().transform((val) =>
    typeof val === 'string'
      ? val.trim().slice(0, maxLen)
      : String(val ?? '')
          .trim()
          .slice(0, maxLen)
  );
}

export const actionIdParamSchema = z.object({
  actionId: z.string().trim().min(1, '과제 ID가 올바르지 않습니다.').max(120),
});

export const matchIdParamSchema = z.object({
  matchId: z.string().trim().min(1, '경기 ID가 올바르지 않습니다.').max(64),
});

export const createActionBodySchema = z.object({
  title: z
    .string({ error: '과제 제목을 입력해 주세요.' })
    .transform((v) => v.trim().slice(0, 120))
    .refine((v) => v.length >= 2, '과제 제목을 입력해 주세요.'),
  metricKey: z
    .unknown()
    .optional()
    .transform((v) => (v ? String(v).slice(0, 40) : 'vision_habits')),
  difficulty: z
    .unknown()
    .optional()
    .transform((v): 'easy' | 'medium' | 'hard' =>
      v === 'easy' || v === 'medium' || v === 'hard' ? v : 'easy'
    ),
  targetScope: z
    .unknown()
    .optional()
    .transform((v) => String(v || 'TEAM')),
  targetName: z
    .unknown()
    .optional()
    .transform((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 50) : '')),
  currentValue: z
    .unknown()
    .optional()
    .transform((v) =>
      String(v || '-')
        .trim()
        .slice(0, 80)
    ),
  goalValue: z
    .unknown()
    .optional()
    .transform((v) =>
      String(v || '-')
        .trim()
        .slice(0, 80)
    ),
  howToExecute: toTrimmedBoundedString(300).optional().default(''),
});

export const toggleActionBodySchema = z.object({
  status: z
    .unknown()
    .optional()
    .transform((v): 'open' | 'done' => (v === 'done' ? 'done' : 'open')),
});

export const updateMatchNoteBodySchema = z.object({
  note: z
    .unknown()
    .optional()
    .transform((v) =>
      String(v ?? '')
        .trim()
        .slice(0, 1000)
    ),
});

export const forceRefreshBodySchema = z.object({
  force: z
    .unknown()
    .optional()
    .transform((v) => Boolean(v)),
});

export const coachChatBodySchema = z.object({
  question: z
    .string({ error: '감독님께 물어볼 질문을 입력해 주세요.' })
    .transform((v) => v.trim().slice(0, 1000))
    .refine((v) => v.length >= 2, '감독님께 물어볼 질문을 입력해 주세요.'),
});

export const syncRiotBodySchema = z.object({
  seasonId: z
    .unknown()
    .optional()
    .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)),
  roster: z.unknown().optional(),
  matchCount: z
    .unknown()
    .optional()
    .transform((v) => (v === undefined ? 20 : Number(v || 20)))
    .refine((n) => Number.isFinite(n), 'matchCount가 유효한 숫자가 아닙니다.'),
  batchLimit: z
    .unknown()
    .optional()
    .transform((v) => (v === undefined ? 25 : Number(v || 25)))
    .refine((n) => Number.isFinite(n), 'batchLimit가 유효한 숫자가 아닙니다.'),
});

export const enrichEnemiesBodySchema = z.object({
  limit: z
    .unknown()
    .optional()
    .transform((v) => (v === undefined ? 15 : Number(v)))
    .refine((n) => Number.isFinite(n), 'limit가 유효한 숫자가 아닙니다.'),
});

export const saveRosterBodySchema = z.object({
  name: z.unknown().optional(),
  region: z.unknown().optional(),
  roster: z.unknown().optional(),
});

export function parseRequestPayload<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
  fallbackMessage = '요청 입력값이 올바르지 않습니다.'
): z.output<TSchema> {
  const normalizedInput = input === undefined || input === null ? {} : input;
  const parsed = schema.safeParse(normalizedInput);
  if (!parsed.success) {
    const firstMessage = parsed.error.issues[0]?.message || fallbackMessage;
    throw new DomainError('INVALID_INPUT', firstMessage, {
      details: { issues: parsed.error.issues },
    });
  }
  return parsed.data;
}
