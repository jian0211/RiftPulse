import { ArrowRight, Users } from 'lucide-react';
import type React from 'react';
import type { MatchTab } from '../../../shared/config/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import type { RosterMember, TeamMatchSnapshot } from '../../../shared/model/index.ts';
import { formatMinSec, formatShortDate } from './overviewHelpers.ts';

export interface OverviewRecentMatchStripProps {
  visibleStripMatches: TeamMatchSnapshot[];
  latestMatchId: string;
  roster: RosterMember[];
  onInspectMatch: (matchId: string, tab?: MatchTab) => void;
  onSelectMember: (memberKey: string) => void;
}

function getPillarBadgeClass(pillarPass: number): string {
  if (pillarPass >= 3) return 'bg-[#ECFCCB] text-[#3F6212]';
  if (pillarPass === 2) return 'bg-[#FEF9C3] text-[#A16207]';
  return 'bg-[#FFE4E6] text-[#BE123C]';
}

export const OverviewRecentMatchStrip: React.FC<OverviewRecentMatchStripProps> = ({
  visibleStripMatches,
  latestMatchId,
  roster,
  onInspectMatch,
  onSelectMember,
}) => {
  return (
    <>
      {/* Compact Recent 5 Match Strip */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#5A665C]">
            최근 {visibleStripMatches.length}경기 스냅샷
          </p>
          {latestMatchId && (
            <button
              type="button"
              onClick={() => onInspectMatch(latestMatchId, 'roles')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer"
            >
              <span>전체 리플레이</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {visibleStripMatches.map((m) => {
            const dateLabel = formatShortDate(m.gameCreation).split(' ')[0] ?? '';
            const pillarPass = m.fourPillarPassCount;
            return (
              <button
                key={m.matchId}
                type="button"
                title={`${formatShortDate(m.gameCreation)} · ${m.oneLineSummary}`}
                onClick={() => onInspectMatch(m.matchId, 'roles')}
                className="text-left bg-[#F7F8F5] hover:bg-white border border-[#E1E5DC] hover:border-[#84CC16] rounded-2xl px-3 py-2.5 transition-all space-y-2 cursor-pointer group hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 font-mono tabular-nums">
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${
                        m.win ? 'bg-[#ECFCCB] text-[#3F6212]' : 'bg-[#FFE4E6] text-[#BE123C]'
                      }`}
                    >
                      {m.win ? '승' : '패'}
                    </span>
                    <span className="text-[#5A665C] text-[11px] whitespace-nowrap">
                      {dateLabel}
                    </span>
                  </div>
                  {pillarPass !== undefined ? (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${getPillarBadgeClass(
                        pillarPass
                      )}`}
                    >
                      기둥 {pillarPass}/4
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono tabular-nums text-[#5A665C] whitespace-nowrap shrink-0">
                      {formatMinSec(m.gameDurationSec)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                  <span
                    className={`whitespace-nowrap ${
                      m.goldDiff15 >= 0 ? 'text-[#3F6212] font-bold' : 'text-[#CA8A04] font-bold'
                    }`}
                  >
                    15m {formatSigned(m.goldDiff15)}G
                  </span>
                  <ArrowRight className="w-3 h-3 text-[#98A68F] group-hover:text-[#121A14] transition-colors shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6-Member Quick-Jump Pill Strip */}
      <div className="pt-3 border-t border-[#E1E5DC] space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A665C]">
          <Users className="w-3.5 h-3.5 text-[#4D7C0F]" />
          <span>개인 성장 페이지 바로가기</span>
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {roster.map((m) => (
            <button
              key={m.memberKey}
              type="button"
              onClick={() => onSelectMember(m.memberKey)}
              className="inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] hover:border-[#BEF264] text-xs text-[#121A14] font-medium transition-colors cursor-pointer min-w-0"
            >
              <span className="truncate">{m.displayName}</span>
              <ArrowRight className="w-3 h-3 text-[#5A665C] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
