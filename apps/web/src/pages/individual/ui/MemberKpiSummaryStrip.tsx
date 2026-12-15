import { ChevronRight, Target } from 'lucide-react';
import type React from 'react';
import type { KpiCrossDiagnosisReport } from '../../../entities/kpi-diagnosis/index.ts';

interface MemberKpiSummaryStripProps {
  memberKpiPreview: KpiCrossDiagnosisReport | null;
  onOpenCoaching: () => void;
}

function verdictTextClass(patternId: string): string {
  if (patternId === 'ideal_sync') return 'text-[#3F6212]';
  if (patternId === 'both_low') return 'text-[#BE123C]';
  return 'text-[#B45309]';
}

export const MemberKpiSummaryStrip: React.FC<MemberKpiSummaryStripProps> = ({
  memberKpiPreview,
  onOpenCoaching,
}) => {
  if (
    !memberKpiPreview ||
    memberKpiPreview.matchCount <= 0 ||
    !memberKpiPreview.individualThreeLayer ||
    !memberKpiPreview.personalTeamContribution
  ) {
    return null;
  }

  const topActionTitle =
    memberKpiPreview.personalDualTopActions[0]?.title ||
    memberKpiPreview.individualTopActions[0]?.title ||
    '개인 토탈 · 팀 기여 KPI 기준 충족 유지';

  return (
    <div className="rp-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#5A665C]">
          <span className="font-bold text-[#4D7C0F]">2축 개인 KPI 요약</span>
          <span aria-hidden="true">·</span>
          <span className="font-extrabold text-[#121A14]">
            개인 토탈 {memberKpiPreview.individualThreeLayer.totalScore}점 (
            {memberKpiPreview.individualThreeLayer.grade})
          </span>
          <span aria-hidden="true">×</span>
          <span className="font-extrabold text-[#121A14]">
            본인 팀 기여 {memberKpiPreview.personalTeamContribution.totalScore}점 (
            {memberKpiPreview.personalTeamContribution.grade})
          </span>
          {memberKpiPreview.dualAxisVerdict && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={`font-sans font-bold ${verdictTextClass(memberKpiPreview.dualAxisVerdict.patternId)}`}
              >
                {memberKpiPreview.dualAxisVerdict.tag}
              </span>
            </>
          )}
        </div>
        <p className="text-xs text-[#2B372E]">
          최우선 개선 행동: <strong className="text-[#121A14]">{topActionTitle}</strong>
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenCoaching}
        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Target className="w-3.5 h-3.5" />
        <span>2축 KPI 진단 · 개선안 보기</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
