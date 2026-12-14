export type DomainErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_MATCH_DATA'
  | 'NOT_FOUND'
  | 'READ_ONLY_MODE'
  | 'EXTERNAL_SERVICE_ERROR'
  | 'RATE_LIMITED';

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    code: DomainErrorCode,
    message: string,
    options?: {
      details?: Readonly<Record<string, unknown>>;
      cause?: unknown;
    }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'DomainError';
    this.code = code;
    this.details = options?.details;
  }
}

export function isDomainError(value: unknown): value is DomainError {
  return value instanceof DomainError;
}
