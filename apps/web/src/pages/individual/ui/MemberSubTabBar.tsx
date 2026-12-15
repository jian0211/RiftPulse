import { Activity, Clock, Swords } from 'lucide-react';
import type React from 'react';
import type { ProfileSubTab } from './individualTypes.ts';

interface MemberSubTabBarProps {
  activeTab: ProfileSubTab;
  matchLogCount: number;
  poolStyleLabel: string;
  totalGames: number;
  uniqueChampionCount: number;
  onSelectTab: (tab: ProfileSubTab) => void;
}

export const MemberSubTabBar: React.FC<MemberSubTabBarProps> = ({
  activeTab,
  matchLogCount,
  poolStyleLabel,
  totalGames,
  uniqueChampionCount,
  onSelectTab,
}) => {
  const subTabs = [
    { id: 'profile' as const, label: '프로필 · 챔프 · 상성', icon: Swords },
    { id: 'coaching' as const, label: '정밀 분석 · 코칭', icon: Activity },
    { id: 'matches' as const, label: `경기 로그 (${matchLogCount})`, icon: Clock },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex items-center gap-1 bg-white border border-[#E1E5DC] p-1 rounded-full shadow-xs">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                active
                  ? 'bg-[#132118] text-[#84CC16]'
                  : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <span className="px-3 py-1 rounded-full bg-white border border-[#E1E5DC] text-xs text-[#5A665C] font-medium">
        {poolStyleLabel} ·{' '}
        <span className="font-mono font-bold text-[#121A14]">
          {totalGames}경기 {uniqueChampionCount}챔프
        </span>
      </span>
    </div>
  );
};
