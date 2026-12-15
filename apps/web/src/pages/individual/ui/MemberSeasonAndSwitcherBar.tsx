import { Calendar } from 'lucide-react';
import type React from 'react';
import {
  SEASON_DEFINITIONS,
  type SeasonDefinition,
  type SeasonFilterId,
} from '../../../shared/lib/index.ts';
import type { TeamAggregateSummary } from '../../../shared/model/index.ts';

interface MemberSeasonAndSwitcherBarProps {
  summary: TeamAggregateSummary;
  effectiveKey: string;
  effectiveSeason: SeasonFilterId;
  seasonCounts: Record<SeasonFilterId, number>;
  seasonDef: SeasonDefinition;
  onSelectMember: (memberKey: string) => void;
  onSelectSeason: (season: SeasonFilterId) => void;
}

export const MemberSeasonAndSwitcherBar: React.FC<MemberSeasonAndSwitcherBarProps> = ({
  summary,
  effectiveKey,
  effectiveSeason,
  seasonCounts,
  seasonDef,
  onSelectMember,
  onSelectSeason,
}) => {
  return (
    <>
      {/* Mobile / Tablet Quick Member Switcher */}
      <div className="lg:hidden flex items-center gap-1.5 p-1.5 bg-white border border-[#E1E5DC] rounded-full overflow-x-auto">
        {summary.memberOrder.map((mk) => {
          const m = summary.memberAggregates[mk];
          if (!m) return null;
          return (
            <button
              key={mk}
              type="button"
              onClick={() => onSelectMember(mk)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                effectiveKey === mk
                  ? 'bg-[#132118] text-[#84CC16]'
                  : 'text-[#5A665C] hover:text-[#121A14]'
              }`}
            >
              {m.displayName}
            </button>
          );
        })}
      </div>

      {/* Season Filter Strip (Team Ranked Flex 5v5 Only) */}
      <div className="rp-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#4D7C0F] mr-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>팀 자랭 시즌</span>
          </span>
          {SEASON_DEFINITIONS.map((s) => {
            const count = seasonCounts[s.id];
            const active = effectiveSeason === s.id;
            const disabled = count === 0 && s.id !== 'all';
            const buttonStyle = active
              ? 'bg-[#132118] text-[#84CC16] font-extrabold cursor-pointer'
              : disabled
                ? 'text-[#A0ACA2] bg-[#F7F8F5] border border-[#E1E5DC]/60 cursor-not-allowed'
                : 'text-[#5A665C] bg-[#F7F8F5] hover:bg-[#ECFCCB]/70 hover:text-[#121A14] border border-[#E1E5DC] font-semibold cursor-pointer';
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSeason(s.id)}
                className={`px-3 py-1.5 text-xs rounded-full transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${buttonStyle}`}
              >
                <span>{s.shortLabel}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#D9F99D]' : 'text-[#8A978C]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-[#5A665C] font-mono font-semibold tabular-nums">
          자유랭크 5:5 (2인+) · {seasonDef.periodLabel}
        </span>
      </div>
    </>
  );
};
