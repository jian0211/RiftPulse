import { isDomainError } from '@riftpulse/domain';

export function toHttpStatusFromError(error: unknown): number {
  if (!isDomainError(error)) {
    return 500;
  }
  switch (error.code) {
    case 'INVALID_INPUT':
    case 'INVALID_MATCH_DATA':
      return 400;
    case 'READ_ONLY_MODE':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'RATE_LIMITED':
      return 429;
    case 'EXTERNAL_SERVICE_ERROR':
      return 502;
    default: {
      const exhaustive: never = error.code;
      throw new Error(`Unhandled DomainErrorCode: ${String(exhaustive)}`);
    }
  }
}
