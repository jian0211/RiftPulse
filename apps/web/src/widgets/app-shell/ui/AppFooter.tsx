import type { NavView } from '../../../shared/config/index.ts';
import { formatKstDateTime } from '../../../shared/lib/index.ts';

export interface AppFooterProps {
  teamName: string;
  activeView: NavView;
  viewTitle: string;
  latestMatchCreation: number | null;
  lastSyncedAt: string | null;
  filteredMatchCount: number;
}

export function AppFooter({
  teamName,
  activeView,
  viewTitle,
  latestMatchCreation,
  lastSyncedAt,
  filteredMatchCount,
}: AppFooterProps) {
  return (
    <footer className="border-t border-[#E1E5DC] px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A665C]">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[#5A665C] font-medium truncate max-w-[140px] sm:max-w-none">
          {teamName}
        </span>
        <span className="text-[#C8D0BF]" aria-hidden="true">
          /
        </span>
        <span className="text-[#121A14] font-semibold truncate">{viewTitle}</span>
      </div>

      {activeView !== 'roster' && (
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#5A665C] font-mono tabular-nums">
          {latestMatchCreation !== null && (
            <span>최신 경기 {formatKstDateTime(latestMatchCreation)}</span>
          )}
          {lastSyncedAt && (
            <>
              <span className="text-[#C8D0BF]" aria-hidden="true">
                ·
              </span>
              <span>동기화 {formatKstDateTime(lastSyncedAt)}</span>
            </>
          )}
          <span className="text-[#C8D0BF]" aria-hidden="true">
            ·
          </span>
          <span>총 {filteredMatchCount}경기</span>
        </div>
      )}
    </footer>
  );
}

export interface AppToastProps {
  message: string | null;
}

export function AppToast({ message }: AppToastProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-50 bg-[#132118] border border-[#2A4534] text-[#F7FAF7] text-xs font-medium px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5"
    >
      <span className="w-2 h-2 rounded-full bg-[#84CC16] shrink-0" />
      <span>{message}</span>
    </div>
  );
}
