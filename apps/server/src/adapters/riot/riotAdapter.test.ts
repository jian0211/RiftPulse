import { isDomainError } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import {
  extractValidatedBansFromDetail,
  getAllowedRiotRegionHost,
  parseRiotMatchDetailEnvelope,
  parseRiotTimelineEnvelope,
  validateRiotIdSegment,
  validateRiotMatchId,
} from './index.ts';

describe('adapters/riot SSRF 방어 · ID 검증 · Match-V5 엔벨로프 어댑터', () => {
  it('허용된 지역 코드만 Riot API 호스트로 매핑하고 프로토타입 오염이나 임의 호스트는 차단한다', () => {
    // Given
    const invalidRegions = ['evil.com/', '__proto__', 'cn', ''];

    // When
    const krHost = getAllowedRiotRegionHost('kr');
    const naHost = getAllowedRiotRegionHost('na');
    const errors = invalidRegions.map((region) => {
      try {
        getAllowedRiotRegionHost(region);
        return null;
      } catch (err) {
        return err;
      }
    });

    // Then
    expect(krHost).toBe('asia.api.riotgames.com');
    expect(naHost).toBe('americas.api.riotgames.com');
    expect(errors.every((e) => isDomainError(e) && e.code === 'INVALID_INPUT')).toBe(true);
  });

  it('Riot ID와 Match ID에서 경로 탐색·쿼리 주입 문자를 거부한다', () => {
    // Given
    const badIds = ['../admin', 'foo?bar=1', 'tag#1', ''];
    const badMatches = ['KR_123/../../secret', 'kr_123', ''];

    // When & Then
    expect(validateRiotIdSegment('우유할배', 24)).toBe('우유할배');
    expect(validateRiotMatchId('KR_7123456789')).toBe('KR_7123456789');

    for (const id of badIds) {
      let err: unknown = null;
      try {
        validateRiotIdSegment(id, 24);
      } catch (e) {
        err = e;
      }
      expect(isDomainError(err) && err.code === 'INVALID_INPUT').toBe(true);
    }

    for (const matchId of badMatches) {
      let err: unknown = null;
      try {
        validateRiotMatchId(matchId);
      } catch (e) {
        err = e;
      }
      expect(isDomainError(err) && err.code === 'INVALID_INPUT').toBe(true);
    }
  });

  it('유효한 Match-V5 상세/타임라인 엔벨로프 파싱 및 밴 목록 정렬을 수행하고 손상 페이로드는 INVALID_MATCH_DATA를 던진다', () => {
    // Given
    const champMap = new Map<number, string>([
      [103, 'Ahri'],
      [234, 'Viego'],
    ]);
    const validDetail = {
      metadata: { matchId: 'KR_7123456789' },
      info: {
        queueId: 440,
        participants: [],
        teams: [
          {
            teamId: 100,
            bans: [
              { championId: 234, pickTurn: 3 },
              { championId: -1, pickTurn: 1 },
            ],
          },
          { teamId: 200, bans: [{ championId: 103, pickTurn: 2 }] },
        ],
      },
    };
    const validTimeline = { info: { frames: [] } };

    // When
    const parsedDetail = parseRiotMatchDetailEnvelope(validDetail);
    const parsedTimeline = parseRiotTimelineEnvelope(validTimeline);
    const bans = extractValidatedBansFromDetail(validDetail, champMap);

    let brokenErr: unknown = null;
    try {
      parseRiotMatchDetailEnvelope({ info: {} });
    } catch (e) {
      brokenErr = e;
    }

    // Then
    expect(parsedDetail.metadata.matchId).toBe('KR_7123456789');
    expect(parsedTimeline.info.frames).toEqual([]);
    expect(bans).toEqual([
      { championId: 103, championName: 'Ahri', pickTurn: 2, teamId: 200 },
      { championId: 234, championName: 'Viego', pickTurn: 3, teamId: 100 },
    ]);
    expect(isDomainError(brokenErr) && brokenErr.code === 'INVALID_MATCH_DATA').toBe(true);
  });
});
