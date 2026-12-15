import { ArrowRight, RefreshCw, Sparkles } from 'lucide-react';
import type React from 'react';

export interface OverviewAiCoachAnchorProps {
  isAiBacked: boolean;
  aiReportMatchCount: number | null;
  growthDirectionTag: string;
  bannerTitle: string;
  bannerSummary: string;
  generatingAiReport: boolean;
  onGoToCoach: () => void;
  onRefreshAiReport: () => Promise<void>;
}

export const OverviewAiCoachAnchor: React.FC<OverviewAiCoachAnchorProps> = ({
  isAiBacked,
  aiReportMatchCount,
  growthDirectionTag,
  bannerTitle,
  bannerSummary,
  generatingAiReport,
  onGoToCoach,
  onRefreshAiReport,
}) => {
  return (
    <aside className="xl:col-span-4 rp-anchor p-5 sm:p-6 flex flex-col justify-between gap-5">
      <div className="space-y-4">
        {/* Top Status Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#84CC16] shrink-0" />
            <span className="font-mono text-[11px] font-bold tracking-wide text-[#84CC16] uppercase">
              {isAiBacked && aiReportMatchCount !== null
                ? `AI COACH · ${aiReportMatchCount}경기`
                : 'AI COACH · BRIEFING'}
            </span>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#A3B8A9]">
            5분 브리핑
          </span>
        </div>

        {/* Growth Axis Pill */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B2F22] border border-[#2A4534] text-xs text-[#D9F99D] font-medium max-w-full">
          <Sparkles className="w-3.5 h-3.5 text-[#84CC16] shrink-0" />
          <span className="truncate">교정축: {growthDirectionTag}</span>
        </div>

        {/* Headline & Summary */}
        <div className="space-y-2.5">
          <h2 className="text-lg sm:text-xl font-bold text-[#F7FAF7] leading-snug tracking-tight">
            {bannerTitle}
          </h2>
          <p className="text-xs text-[#A3B8A9] leading-relaxed">{bannerSummary}</p>
        </div>
      </div>

      {/* Anchor CTAs */}
      <div className="space-y-2 pt-2 border-t border-[#2A4534]">
        <button
          type="button"
          onClick={onGoToCoach}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors cursor-pointer"
        >
          <span>AI 감독 전체 리포트 보기</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={generatingAiReport}
          onClick={onRefreshAiReport}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#1B2F22] hover:bg-[#243D2D] text-[#F7FAF7] border border-[#2A4534] transition-colors cursor-pointer disabled:opacity-60"
        >
          {generatingAiReport ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#84CC16]" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#84CC16]" />
          )}
          <span>{generatingAiReport ? 'AI 브리핑 생성 중...' : 'AI 브리핑 최신 갱신'}</span>
        </button>
      </div>
    </aside>
  );
};
