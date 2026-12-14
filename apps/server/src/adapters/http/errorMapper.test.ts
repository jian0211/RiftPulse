import { DomainError } from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import { toHttpStatusFromError } from './errorMapper.ts';

describe('toHttpStatusFromError', () => {
  it('READ_ONLY_MODE 도메인 에러이면 HTTP 403을 반환한다', () => {
    // Given
    const error = new DomainError('READ_ONLY_MODE', '읽기 전용 모드입니다.');

    // When
    const status = toHttpStatusFromError(error);

    // Then
    expect(status).toBe(403);
  });

  it('NOT_FOUND 도메인 에러이면 HTTP 404를 반환한다', () => {
    // Given
    const error = new DomainError('NOT_FOUND', '대상을 찾을 수 없습니다.');

    // When
    const status = toHttpStatusFromError(error);

    // Then
    expect(status).toBe(404);
  });

  it('DomainError가 아닌 일반 오류이면 HTTP 500을 반환한다', () => {
    // Given
    const error = new Error('unexpected');

    // When
    const status = toHttpStatusFromError(error);

    // Then
    expect(status).toBe(500);
  });
});
