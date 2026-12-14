import { isDomainError } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import {
  coachChatBodySchema,
  createActionBodySchema,
  parseRequestPayload,
  syncRiotBodySchema,
  toggleActionBodySchema,
  toHttpStatusFromError,
} from './index.ts';

describe('adapters/http Zod 요청 경계 검증', () => {
  it('유효한 과제 등록 페이로드이면 기본값을 보완해 정규화된 결과를 반환한다', () => {
    // Given
    const body = {
      title: '  오브젝트 45초 전 선합류  ',
      difficulty: 'invalid-diff',
      targetScope: 'kim',
    };

    // When
    const parsed = parseRequestPayload(createActionBodySchema, body);

    // Then
    expect(parsed.title).toBe('오브젝트 45초 전 선합류');
    expect(parsed.difficulty).toBe('easy');
    expect(parsed.metricKey).toBe('vision_habits');
    expect(parsed.targetScope).toBe('kim');
  });

  it('과제 제목 또는 코치 질문이 2자 미만이면 INVALID_INPUT DomainError를 던지고 HTTP 400으로 매핑된다', () => {
    // Given
    const shortTitleBody = { title: 'a' };
    const emptyChatBody = { question: ' ' };

    // When
    let titleErr: unknown = null;
    try {
      parseRequestPayload(createActionBodySchema, shortTitleBody);
    } catch (error) {
      titleErr = error;
    }

    let chatErr: unknown = null;
    try {
      parseRequestPayload(coachChatBodySchema, emptyChatBody);
    } catch (error) {
      chatErr = error;
    }

    // Then
    expect(isDomainError(titleErr)).toBe(true);
    expect(toHttpStatusFromError(titleErr)).toBe(400);
    expect(isDomainError(chatErr)).toBe(true);
    expect(toHttpStatusFromError(chatErr)).toBe(400);
  });

  it('syncRiotBodySchema에 숫자가 아닌 matchCount가 오면 INVALID_INPUT을 던지고 toggleActionBodySchema는 done/open을 정규화한다', () => {
    // Given
    const badSync = { matchCount: 'not-a-number' };

    // When
    let caught: unknown = null;
    try {
      parseRequestPayload(syncRiotBodySchema, badSync);
    } catch (error) {
      caught = error;
    }
    const doneToggle = parseRequestPayload(toggleActionBodySchema, { status: 'done' });
    const otherToggle = parseRequestPayload(toggleActionBodySchema, { status: 'anything' });

    // Then
    expect(isDomainError(caught)).toBe(true);
    expect(doneToggle.status).toBe('done');
    expect(otherToggle.status).toBe('open');
  });
});
