import { HelpCircle } from 'lucide-react';
import type React from 'react';
import { getKpiMetricExplanation } from '../../../shared/lib/index.ts';

export interface KpiRowTooltipProps {
  id: string;
  label: string;
  shortLabel: string;
  baseline: string;
  fallbackNote?: string;
}

export const KpiRowTooltip: React.FC<KpiRowTooltipProps> = ({
  id,
  label,
  shortLabel,
  baseline,
  fallbackNote,
}) => {
  const info = getKpiMetricExplanation({ id, label, shortLabel, fallbackNote });
  return (
    <span className="group/tip relative inline-flex items-center ml-0.5">
      <button
        type="button"
        aria-label={`${shortLabel} 항목 설명 보기`}
        onClick={(e) => e.currentTarget.focus()}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#8C998E] hover:text-[#4D7C0F] hover:bg-[#F1F5EC] focus:text-[#4D7C0F] focus:bg-[#F1F5EC] transition-colors cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-[#84CC16]"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      <div
        role="tooltip"
        className="pointer-events-none invisible opacity-0 group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute right-0 bottom-full mb-2 z-50 w-64 sm:w-72 rounded-xl border border-[#2A4534] bg-[#132118] px-3.5 py-3 text-left font-sans font-normal whitespace-normal text-[11px] leading-relaxed text-[#F7FAF7] shadow-xl space-y-1.5"
      >
        <div className="font-bold text-xs text-[#84CC16]">{info.title}</div>
        <p className="text-[#EEF4EF]">{info.what}</p>
        <p className="text-[#A3B8A9] pt-1 border-t border-[#243B2C]">
          <span className="font-semibold text-[#D9F99D]">왜 중요한가 · </span>
          {info.why}
        </p>
        <div className="text-[10px] font-mono text-[#8FA896] pt-0.5">기준: {baseline}</div>
        <span
          aria-hidden="true"
          className="absolute right-2 -bottom-1 w-2 h-2 rotate-45 bg-[#132118] border-r border-b border-[#2A4534]"
        />
      </div>
    </span>
  );
};
