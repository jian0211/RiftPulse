import { ChevronDown, ChevronUp, Target } from 'lucide-react';
import type React from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type {
  IndividualThreeLayerScore,
  KpiCrossDiagnosisReport,
} from '../../../entities/kpi-diagnosis/index.ts';
import { TeamDetailTable } from './KpiDetailTables.tsx';
import { KpiHorizontalBarSection } from './KpiHorizontalBarSection.tsx';
import {
  type BarDatum,
  COMP_SHORT_LABELS,
  type CompetencyRadarDatum,
  isCompetencyRadarDatum,
  type ScatterPoint,
  statusMeta,
} from './kpiPanelTypes.ts';
import { MemberQuadrantScatter } from './MemberQuadrantScatter.tsx';

export interface TeamCrossChartsSectionProps {
  report: KpiCrossDiagnosisReport;
  threeLayer: IndividualThreeLayerScore | null | undefined;
  radarData: CompetencyRadarDatum[];
  scatterData: ScatterPoint[];
  teamBarData: BarDatum[];
  indBarData: BarDatum[];
  showDetailTable: boolean;
  onToggleDetailTable: () => void;
  onClickScatterMember: (memberKey: string) => void;
}

export const TeamCrossChartsSection: React.FC<TeamCrossChartsSectionProps> = ({
  report,
  threeLayer,
  radarData,
  scatterData,
  teamBarData,
  indBarData,
  showDetailTable,
  onToggleDetailTable,
  onClickScatterMember,
}) => (
  <div className="space-y-5">
    {/* Overview/Match Row 1: 5-Competency Radar + 4-Quadrant Scatter */}
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      <div className="xl:col-span-5 bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-4 flex flex-col justify-between gap-3">
        <div>
          <h4 className="text-sm font-extrabold text-[#121A14]">핵심 5대 역량 밸런스</h4>
          <p className="text-[11px] text-[#5A665C]">
            점선(75%)이 기준선 · 안쪽으로 패인 축이 최우선 보완 역량입니다
          </p>
        </div>

        <div className="h-[245px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
              <PolarGrid stroke="#DDE3D7" />
              <PolarAngleAxis
                dataKey="axis"
                tick={{ fill: '#121A14', fontSize: 11, fontWeight: 700 }}
              />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar
                name="기준선 (75%)"
                dataKey="baseline"
                stroke="#98A68F"
                strokeDasharray="4 4"
                fill="#98A68F"
                fillOpacity={0.07}
                strokeWidth={1.5}
              />
              <Radar
                name={report.targetLabel}
                dataKey="actual"
                stroke="#4D7C0F"
                fill="#84CC16"
                fillOpacity={0.35}
                strokeWidth={2.4}
              />
              <Tooltip
                content={({ active, payload }) => {
                  const first = payload?.[0];
                  if (!active || !first || !isCompetencyRadarDatum(first.payload)) {
                    return null;
                  }
                  const d = first.payload;
                  return (
                    <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3 py-2 text-xs text-[#F7FAF7] shadow-xl">
                      <div className="font-bold text-[#84CC16]">{d.fullTitle}</div>
                      <div className="font-mono tabular-nums mt-0.5">
                        달성도 {d.actual}% · {d.statusLabel}
                      </div>
                    </div>
                  );
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-[#E1E5DC] text-center font-mono tabular-nums">
          {report.competencies.map((c) => {
            const st = statusMeta(c.status);
            return (
              <div key={c.id} className="space-y-0.5">
                <div className="text-[10px] text-[#5A665C] truncate">{COMP_SHORT_LABELS[c.id]}</div>
                <div className={`text-xs font-extrabold ${st.text}`}>{c.scorePct}%</div>
              </div>
            );
          })}
        </div>
      </div>

      <MemberQuadrantScatter
        scatterData={scatterData}
        patternTag={report.crossDiagnosis.patternTag}
        gapSummary={report.crossDiagnosis.gapSummary}
        onClickMember={onClickScatterMember}
      />
    </div>

    {/* Overview/Match Row 2: Team KPI 5 + Individual KPI 5 Bar Charts */}
    <div className="space-y-4 pt-4 border-t border-[#E1E5DC]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-[#4D7C0F]" />
          <h4 className="text-sm sm:text-base font-extrabold text-[#121A14]">
            2단계. 팀 운영 KPI 5종 × 개인 KPI 5종 Baseline 달성 그래프
          </h4>
        </div>
        <button
          type="button"
          onClick={onToggleDetailTable}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer"
        >
          <span>{showDetailTable ? '승·패 상세표 접기' : '승·패 상세표 보기'}</span>
          {showDetailTable ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <KpiHorizontalBarSection
          title="팀 운영 KPI 5종 (운영 호흡 · 이득 전환)"
          scoreRightLabel={`${report.teamScore100.totalScore}점 (${report.teamScore100.grade})`}
          summarySub={`충족 ${report.teamSummary.pass} · 주의 ${report.teamSummary.warn} · 미달 ${report.teamSummary.fail}`}
          data={teamBarData}
        />
        <KpiHorizontalBarSection
          title={`개인 토탈 KPI 3계층 (${report.targetLabel})`}
          scoreRightLabel={
            threeLayer
              ? `${threeLayer.totalScore}점 (${threeLayer.grade})`
              : `${report.individualSummary.scorePct}점`
          }
          summarySub={`충족 ${report.individualSummary.pass} · 주의 ${report.individualSummary.warn} · 미달 ${report.individualSummary.fail}`}
          data={indBarData}
        />
      </div>

      {showDetailTable && (
        <TeamDetailTable teamKpis={report.teamKpis} individualKpis={report.individualKpis} />
      )}
    </div>
  </div>
);
