import { HelpCircle, Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import type { NavView } from '../../../shared/config/index.ts';
import { formatKstDateTime } from '../../../shared/lib/index.ts';
import { VIEW_DESCRIPTIONS } from './navConfig.ts';

export interface AppMobileHeaderProps {
  onOpenMobileMenu: () => void;
}

export function AppMobileHeader({ onOpenMobileMenu }: AppMobileHeaderProps) {
  return (
    <header className="lg:hidden h-14 border-b border-[#E1E5DC] bg-white/95 backdrop-blur-md sticky top-0 z-30 px-4 flex items-center gap-3">
      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="내비게이션 열기"
        className="p-2 -ml-2 rounded-lg text-[#5A665C] hover:text-[#121A14] hover:bg-[#F2F4F0]"
      >
        <Menu className="w-5 h-5" />
      </button>
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-[#132118] text-[#84CC16] flex items-center justify-center font-mono text-[10px] font-bold">
          RP
        </span>
        <span className="font-display text-sm font-extrabold tracking-tight text-[#121A14]">
          RiftPulse
        </span>
      </div>
    </header>
  );
}

export interface AppTopHeaderProps {
  activeView: NavView;
  viewTitle: string;
  latestMatchCreation: number | null;
  filteredMatchCount: number;
  headerActions?: ReactNode;
}

export function AppTopHeader({
  activeView,
  viewTitle,
  latestMatchCreation,
  filteredMatchCount,
  headerActions,
}: AppTopHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#121A14]">
          {viewTitle}
        </h1>
        <div className="group relative inline-flex items-center">
          <button
            type="button"
            aria-label="페이지 설명 보기"
            className="p-1.5 rounded-full text-[#5A665C] hover:text-[#4D7C0F] hover:bg-white transition-colors cursor-help focus:outline-none"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <div
            role="tooltip"
            className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 z-40 w-72 sm:w-80 rounded-2xl border border-[#2A4534] bg-[#132118] px-4 py-3 text-xs leading-relaxed text-[#F7FAF7] shadow-xl"
          >
            {VIEW_DESCRIPTIONS[activeView]}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {headerActions}
        {activeView !== 'roster' && latestMatchCreation !== null && (
          <div className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E1E5DC] text-xs font-mono tabular-nums text-[#5A665C]">
            <span className="w-2 h-2 rounded-full bg-[#84CC16]" />
            <span>최신 {formatKstDateTime(latestMatchCreation)}</span>
            <span className="text-[#C8D0BF]">·</span>
            <span className="font-semibold text-[#121A14]">{filteredMatchCount}경기</span>
          </div>
        )}
      </div>
    </div>
  );
}
