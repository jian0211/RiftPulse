import { z } from 'zod';

export const RIOT_REGION_HOSTS = {
  kr: 'asia.api.riotgames.com',
  na: 'americas.api.riotgames.com',
  eu: 'europe.api.riotgames.com',
  sea: 'sea.api.riotgames.com',
} as const;

export const regionCodeSchema = z.enum(['kr', 'na', 'eu', 'sea']);

export const riotMatchIdSchema = z
  .string()
  .regex(/^[A-Z0-9]+_[0-9]+$/, '올바른 경기 ID 형식이 아닙니다.');

export const riotBanEntrySchema = z
  .object({
    championId: z.coerce.number().optional(),
    pickTurn: z.coerce.number().optional(),
  })
  .loose();

export const riotTeamEntrySchema = z
  .object({
    teamId: z.coerce.number().optional(),
    bans: z.array(riotBanEntrySchema).optional().default([]),
  })
  .loose();

export const riotMatchDetailEnvelopeSchema = z
  .object({
    metadata: z
      .object({
        matchId: z.string().min(1),
      })
      .loose(),
    info: z
      .object({
        queueId: z.coerce.number(),
        participants: z.array(z.record(z.string(), z.unknown())),
        teams: z.array(riotTeamEntrySchema).optional().default([]),
      })
      .loose(),
  })
  .loose();

export const riotTimelineEnvelopeSchema = z
  .object({
    info: z
      .object({
        frames: z.array(z.record(z.string(), z.unknown())).default([]),
      })
      .loose(),
  })
  .loose();

export type ParsedRiotMatchDetailEnvelope = z.output<typeof riotMatchDetailEnvelopeSchema>;
export type ParsedRiotTimelineEnvelope = z.output<typeof riotTimelineEnvelopeSchema>;
