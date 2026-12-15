import { RefreshCw } from 'lucide-react';

export interface AppLoadingScreenProps {
  message?: string;
}

export function AppLoadingScreen({
  message = '6인 고정팀 대시보드 데이터를 불러오는 중...',
}: AppLoadingScreenProps) {
  return (
    <div className="min-h-screen bg-[#F2F4F0] text-[#121A14] flex items-center justify-center p-6">
      <div className="rp-card px-6 py-5 text-xs text-[#5A665C] flex items-center gap-3">
        <RefreshCw className="w-4 h-4 animate-spin text-[#4D7C0F]" />
        <span className="font-medium">{message}</span>
      </div>
    </div>
  );
}

export interface AppErrorScreenProps {
  message?: string | null;
  onRetry: () => void;
}

export function AppErrorScreen({ message, onRetry }: AppErrorScreenProps) {
  return (
    <div className="min-h-screen bg-[#F2F4F0] text-[#121A14] flex items-center justify-center p-6">
      <div className="rp-card p-7 max-w-md w-full space-y-4 text-center">
        <p className="text-sm font-semibold text-[#E11D48]">
          {message || '데이터를 불러오지 못했습니다.'}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] text-[#F7FAF7] hover:bg-[#1B2F22] transition-colors cursor-pointer"
        >
          다시 시도
        </button>
      </div>
    </div>
  );
}

export interface AppViewFallbackProps {
  message?: string;
}

export function AppViewFallback({ message = '화면을 불러오는 중...' }: AppViewFallbackProps) {
  return (
    <div className="rp-card py-20 text-center text-xs font-medium text-[#5A665C]">{message}</div>
  );
}
