import { DomainError } from '@riftpulse/domain';
import { z } from 'zod';
import {
  type ParsedRiotMatchDetailEnvelope,
  type ParsedRiotTimelineEnvelope,
  RIOT_REGION_HOSTS,
  regionCodeSchema,
  riotMatchDetailEnvelopeSchema,
  riotMatchIdSchema,
  riotTeamEntrySchema,
  riotTimelineEnvelopeSchema,
} from './riotSchemas.ts';

export interface ValidatedDraftBanSlot {
  championId: number;
  championName: string;
  pickTurn: number;
  teamId: 100 | 200;
}

const teamListSchema = z.array(riotTeamEntrySchema);

export function getAllowedRiotRegionHost(region: string): string {
  const parsed = regionCodeSchema.safeParse(region);
  if (!parsed.success) {
    throw new DomainError('INVALID_INPUT', '지원하지 않는 지역 코드입니다.', {
      details: { code: 'INVALID_REGION', region },
    });
  }
  return RIOT_REGION_HOSTS[parsed.data];
}

export function validateRiotIdSegment(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) {
    throw new DomainError('INVALID_INPUT', '올바른 Riot ID 형식이 아닙니다.', {
      details: { code: 'INVALID_RIOT_ID' },
    });
  }
  if (/[\r\n/\\?&#%]/.test(trimmed)) {
    throw new DomainError('INVALID_INPUT', 'Riot ID에 허용되지 않는 문자가 포함되어 있습니다.', {
      details: { code: 'INVALID_RIOT_ID' },
    });
  }
  return trimmed;
}

export function validateRiotMatchId(matchId: string): string {
  const parsed = riotMatchIdSchema.safeParse(matchId);
  if (!parsed.success) {
    throw new DomainError('INVALID_INPUT', '올바른 경기 ID 형식이 아닙니다.', {
      details: { code: 'INVALID_MATCH_ID', matchId },
    });
  }
  return parsed.data;
}

export function parseRiotMatchDetailEnvelope(detail: unknown): ParsedRiotMatchDetailEnvelope {
  const parsed = riotMatchDetailEnvelopeSchema.safeParse(detail);
  if (!parsed.success) {
    throw new DomainError(
      'INVALID_MATCH_DATA',
      'Riot Match-V5 경기 상세 응답 형식이 올바르지 않습니다.',
      {
        details: { issues: parsed.error.issues },
      }
    );
  }
  return parsed.data;
}

export function parseRiotTimelineEnvelope(timeline: unknown): ParsedRiotTimelineEnvelope {
  const parsed = riotTimelineEnvelopeSchema.safeParse(timeline);
  if (!parsed.success) {
    throw new DomainError(
      'INVALID_MATCH_DATA',
      'Riot Match-V5 타임라인 응답 형식이 올바르지 않습니다.',
      {
        details: { issues: parsed.error.issues },
      }
    );
  }
  return parsed.data;
}

const detailTeamsEnvelopeSchema = z
  .object({
    info: z
      .object({
        teams: teamListSchema.optional().default([]),
      })
      .loose(),
  })
  .loose();

function toValidatedBanSlot(
  ban: { championId?: number; pickTurn?: number },
  teamId: 100 | 200,
  championIdMap: ReadonlyMap<number, string>
): ValidatedDraftBanSlot | null {
  const championId = ban.championId ?? -1;
  if (!Number.isFinite(championId) || championId <= 0) return null;
  const pickTurn = ban.pickTurn !== undefined && Number.isFinite(ban.pickTurn) ? ban.pickTurn : 0;
  return {
    championId,
    championName: championIdMap.get(championId) || `Champ${championId}`,
    pickTurn,
    teamId,
  };
}

export function extractValidatedBansFromDetail(
  detail: unknown,
  championIdMap: ReadonlyMap<number, string>
): ValidatedDraftBanSlot[] {
  const parsedDetail = detailTeamsEnvelopeSchema.safeParse(detail);
  if (!parsedDetail.success) {
    return [];
  }

  const result: ValidatedDraftBanSlot[] = [];
  for (const team of parsedDetail.data.info.teams) {
    const teamId: 100 | 200 = team.teamId === 200 ? 200 : 100;
    for (const ban of team.bans) {
      const slot = toValidatedBanSlot(ban, teamId, championIdMap);
      if (slot) result.push(slot);
    }
  }
  return result.sort((a, b) => a.pickTurn - b.pickTurn);
}
