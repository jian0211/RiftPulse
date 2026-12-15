import { ArrowRight, Target } from 'lucide-react';
import type React from 'react';
import type { KpiCrossDiagnosisReport } from '../../../entities/kpi-diagnosis/index.ts';

export interface OverviewKpiSummaryStripProps {
  kpiSnapshot: KpiCrossDiagnosisReport;
  onGoToPrinciples: () => void;
  onGoToKpiDiagnosis: () => void;
}

export const OverviewKpiSummaryStrip: React.FC<OverviewKpiSummaryStripProps> = ({
  kpiSnapshot,
  onGoToPrinciples,
  onGoToKpiDiagnosis,
}) => {
  if (kpiSnapshot.matchCount <= 0) return null;

  const individualScore =
    kpiSnapshot.individualThreeLayer?.totalScore ?? kpiSnapshot.individualSummary.scorePct;
  const topActionTitle = kpiSnapshot.topActions[0]?.title || '핵심 KPI 기준 충족 유지';

  return (
    <section className="rp-card px-5 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
        {/* Two non-blended 100pt KPI scores */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#132118] text-[#84CC16] flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" />
            </div>
            <div className="font-mono tabular-nums">
              <p className="text-[11px] font-sans font-semibold text-[#5A665C]">팀 운영 KPI</p>
              <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                {kpiSnapshot.teamScore100.totalScore}
                <span className="text-xs font-semibold text-[#5A665C] ml-0.5">점</span>{' '}
                <span className="text-xs font-bold text-[#3F6212]">
                  ({kpiSnapshot.teamScore100.grade})
                </span>
              </p>
            </div>
          </div>

          <span className="text-[#C8D0BF] font-mono text-sm" aria-hidden="true">
            ×
          </span>

          <div className="font-mono tabular-nums">
            <p className="text-[11px] font-sans font-semibold text-[#5A665C]">개인 토탈 (3계층)</p>
            <p className="text-lg font-extrabold text-[#121A14] leading-tight">
              {individualScore}
              <span className="text-xs font-semibold text-[#5A665C] ml-0.5">점</span>
              {kpiSnapshot.individualThreeLayer && (
                <span className="text-xs font-bold text-[#3F6212] ml-1">
                  ({kpiSnapshot.individualThreeLayer.grade})
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Divider & 1-line Cross-Diagnosis Verdict + Top #1 Action */}
        <div className="sm:pl-4 sm:border-l sm:border-[#E1E5DC] min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#3F6212]">
              {kpiSnapshot.crossDiagnosis.patternTag}
            </span>
            <span className="text-[#C8D0BF]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#5A665C]">
              팀 충족 {kpiSnapshot.teamSummary.pass}/5 · 개인 충족{' '}
              {kpiSnapshot.individualSummary.pass}/5
            </span>
          </div>
          <p className="text-xs text-[#2B372E] truncate">
            최우선 개선: <strong className="text-[#121A14]">{topActionTitle}</strong>
          </p>
        </div>
      </div>

      {/* Direct Links */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onGoToPrinciples}
          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F8F5] hover:bg-[#ECFCCB] text-[#5A665C] hover:text-[#121A14] border border-[#E1E5DC] transition-colors whitespace-nowrap cursor-pointer"
        >
          <span>승리 기준</span>
        </button>
        <button
          type="button"
          onClick={onGoToKpiDiagnosis}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] transition-colors whitespace-nowrap cursor-pointer"
        >
          <span>팀 KPI 차트 · 교차 진단</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};
