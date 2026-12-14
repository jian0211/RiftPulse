import { describe, expect, it } from 'vitest';
import { DomainError, isDomainError } from './domainError.ts';

describe('DomainError', () => {
  it('에러 코드와 메시지를 전달하면 표준 DomainError 인스턴스를 생성한다', () => {
    // Given
    const details = { matchId: 'KR_12345' };

    // When
    const error = new DomainError('INVALID_MATCH_DATA', '매치 데이터가 올바르지 않습니다.', {
      details,
    });

    // Then
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('DomainError');
    expect(error.code).toBe('INVALID_MATCH_DATA');
    expect(error.message).toBe('매치 데이터가 올바르지 않습니다.');
    expect(error.details).toEqual({ matchId: 'KR_12345' });
    expect(isDomainError(error)).toBe(true);
  });

  it('일반 Error 객체에 대해 isDomainError는 false를 반환한다', () => {
    // Given
    const regularError = new Error('일반 오류');

    // When
    const result = isDomainError(regularError);

    // Then
    expect(result).toBe(false);
  });
});
