import { isDomainError } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import { validateStaticSnapshot } from './index.ts';

function makeValidSnapshot() {
  return {
    generatedAt: '2026-12-14T00:00:00.000Z',
    ddragonVersion: '16.2.1',
    workspace: {
      team: {
        id: 'fixed-squad',
        name: 'RiftPulse Squad',
        region: 'kr' as const,
        roster: [
          {
            memberKey: 'kim',
            displayName: '김탑솔',
            gameName: 'KimTop',
            tagLine: 'KR1',
          },
        ],
        lastSyncedAt: null,
        riotKeyConfigured: false as const,
        ddragonVersion: '16.2.1',
      },
      matches: [],
      actions: [],
    },
    coachState: {
      latestReport: null,
      messages: [],
      storedMatchCount: 0,
      geminiConfigured: false as const,
    },
    compAnalyses: {},
    deepReviews: {},
    storyFeedbacks: {},
  };
}

describe('adapters/snapshot 공개 스냅샷 Zod · 프라이버시 검증', () => {
  it('puuid와 API 키 플래그가 제거된 정상 스냅샷은 통과한다', () => {
    // Given
    const snapshot = makeValidSnapshot();

    // When
    const validated = validateStaticSnapshot(snapshot);

    // Then
    expect(validated).toEqual(snapshot);
  });

  it('로스터에 puuid가 남았거나 riotKeyConfigured가 true이면 INVALID_INPUT DomainError를 던진다', () => {
    // Given
    const leakedPuuid = makeValidSnapshot();
    (leakedPuuid.workspace.team.roster[0] as Record<string, unknown>).puuid = 'secret-puuid';

    const leakedKeyFlag = makeValidSnapshot();
    (leakedKeyFlag.workspace.team as Record<string, unknown>).riotKeyConfigured = true;

    // When
    let puuidErr: unknown = null;
    try {
      validateStaticSnapshot(leakedPuuid);
    } catch (error) {
      puuidErr = error;
    }

    let keyErr: unknown = null;
    try {
      validateStaticSnapshot(leakedKeyFlag);
    } catch (error) {
      keyErr = error;
    }

    // Then
    expect(isDomainError(puuidErr) && puuidErr.code === 'INVALID_INPUT').toBe(true);
    expect(isDomainError(keyErr) && keyErr.code === 'INVALID_INPUT').toBe(true);
  });
});
