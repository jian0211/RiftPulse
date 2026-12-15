import { ShieldAlert } from 'lucide-react';
import type React from 'react';
import type {
  DualAxisDiagnosis,
  IndividualThreeLayerScore,
  KpiCrossDiagnosisReport,
  KpiStatus,
  PersonalTeamContributionScore,
} from '../../../entities/kpi-diagnosis/index.ts';

export interface DualAxisSummaryCardProps {
  showPersonalDualAxis: boolean;
  threeLayer: IndividualThreeLayerScore | null | undefined;
  contrib: PersonalTeamContributionScore | null | undefined;
  dualVerdict: DualAxisDiagnosis | null | undefined;
  report: KpiCrossDiagnosisReport;
}

function phaseStatusColor(status: KpiStatus): string {
  if (status === 'pass') return 'text-[#84CC16]';
  if (status === 'warn') return 'text-[#FDE047]';
  return 'text-[#FB7185]';
}

export const DualAxisSummaryCard: React.FC<DualAxisSummaryCardProps> = ({
  showPersonalDualAxis,
  threeLayer,
  contrib,
  dualVerdict,
  report,
}) => {
  if (showPersonalDualAxis && threeLayer && contrib && dualVerdict) {
    return (
      <div className="rp-anchor p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pb-4 border-b border-[#2A4534]">
          {/* Two Side-by-Side 100pt Score Cards (Never Merged!) */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3 font-mono tabular-nums">
            <div className="rp-anchor-sub p-3.5 space-y-1">
              <span className="text-[10px] text-[#A3B8A9] block">축 A · 개인 토탈 KPI</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#84CC16] leading-none">
                  {threeLayer.totalScore}
                </span>
                <span className="text-xs text-[#A3B8A9]">/ 100</span>
                <span className="ml-auto text-sm font-extrabold text-[#D9F99D]">
                  {threeLayer.grade}
                </span>
              </div>
              <div className="text-[11px] text-[#D9E5DC]">
                공통 {threeLayer.commonScore} · 역할 {threeLayer.roleScore} · 성향{' '}
                {threeLayer.archetypeScore}
              </div>
            </div>

            <div className="rp-anchor-sub p-3.5 space-y-1">
              <span className="text-[10px] text-[#A3B8A9] block">축 B · 본인 팀 기여 KPI</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#F7FAF7] leading-none">
                  {contrib.totalScore}
                </span>
                <span className="text-xs text-[#A3B8A9]">/ 100</span>
                <span className="ml-auto text-sm font-extrabold text-[#A3B8A9]">
                  {contrib.grade}
                </span>
              </div>
              <div className="text-[11px] text-[#A3B8A9]">
                충족 {contrib.pass} · 주의 {contrib.warn} · 미달 {contrib.fail}
              </div>
            </div>
          </div>

          {/* Dual-Axis Verdict Text */}
          <div className="lg:col-span-7 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
              <span className="font-bold text-[#84CC16]">1단계 결론 · {dualVerdict.tag}</span>
              <span className="text-[#5A665C]">·</span>
              <span className="text-[#D9F99D]">
                개인 {dualVerdict.individualStatusLabel} · 팀 기여{' '}
                {dualVerdict.contributionStatusLabel} (격차 {dualVerdict.gapDelta >= 0 ? '+' : ''}
                {dualVerdict.gapDelta}점)
              </span>
            </div>
            <h4 className="text-sm sm:text-base font-extrabold text-[#F7FAF7] leading-snug">
              {dualVerdict.headline}
            </h4>
            <p className="text-xs text-[#D9E5DC] leading-relaxed">{dualVerdict.summary}</p>
            {threeLayer.gradeCapped && threeLayer.capReason && (
              <div className="inline-flex items-center gap-1.5 text-[11px] text-[#FDE047] pt-1">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>{threeLayer.capReason}</span>
              </div>
            )}
          </div>
        </div>

        {threeLayer.primaryArchetypes.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-[#A3B8A9]">
            <span className="text-[#84CC16] font-bold">주요 챔프 성향:</span>
            {threeLayer.primaryArchetypes.map((a) => (
              <span key={a.archetypeId}>
                <strong className="text-[#F7FAF7]">{a.label}</strong> {a.games}판 (성향{' '}
                {a.avgScorePct}%)
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rp-anchor p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-3.5 border-b border-[#2A4534]">
        <div className="space-y-1 max-w-3xl">
          <div className="text-xs font-mono text-[#84CC16] font-bold">
            1단계 결론 · {report.crossDiagnosis.patternTag}
          </div>
          <h4 className="text-sm sm:text-base font-extrabold text-[#F7FAF7]">
            {report.crossDiagnosis.headline}
          </h4>
        </div>
        <div className="flex items-center gap-4 font-mono tabular-nums text-xs shrink-0">
          <div>
            <span className="text-[#A3B8A9] block text-[10px]">팀 운영 KPI</span>
            <span className="text-xl font-extrabold text-[#84CC16]">
              {report.teamScore100.totalScore}점
            </span>
            <span className="ml-1.5 text-xs font-bold text-[#D9F99D]">
              {report.teamScore100.grade} · {report.teamScore100.statusLabel}
            </span>
          </div>
          <div className="h-8 w-px bg-[#2A4534]" aria-hidden="true" />
          <div>
            <span className="text-[#A3B8A9] block text-[10px]">개인 토탈 평균</span>
            <span className="text-xl font-extrabold text-[#F7FAF7]">
              {threeLayer ? threeLayer.totalScore : report.individualSummary.scorePct}점
            </span>
            {threeLayer && (
              <span className="ml-1.5 text-xs font-bold text-[#A3B8A9]">{threeLayer.grade}</span>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-1.5 text-xs text-[#D9E5DC] leading-relaxed">
        {report.crossDiagnosis.detailParagraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {report.crossDiagnosis.phaseBreakdowns.map((phase) => (
          <div key={phase.phaseKey} className="rp-anchor-sub p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-[#A3B8A9]">{phase.timeWindow}</span>
              <span className={`font-bold ${phaseStatusColor(phase.status)}`}>
                {phase.statusLabel}
              </span>
            </div>
            <div className="text-xs font-bold text-[#F7FAF7]">{phase.phaseLabel}</div>
            <div className="text-[11px] font-mono text-[#D9F99D] tabular-nums">
              {phase.evidence}
            </div>
            <p className="text-[11px] text-[#A3B8A9] leading-relaxed">{phase.diagnosis}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
