export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function createReadOnlyModeError(actionLabel: string): ApiError {
  return new ApiError(
    400,
    `GitHub Pages 읽기 전용 미리보기에서는 '${actionLabel}' 기능을 사용할 수 없습니다. 로컬 서버에서 실행해 주세요.`,
    'STATIC_MODE'
  );
}
