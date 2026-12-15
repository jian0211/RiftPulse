import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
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
  PersonalTeamContributionScore,
} from '../../../entities/kpi-diagnosis/index.ts';
import { PersonalDetailTable } from './KpiDetailTables.tsx';
import { KpiHorizontalBarSection } from './KpiHorizontalBarSection.tsx';
import { KpiRowTooltip } from './KpiRowTooltip.tsx';
import {
  type BarDatum,
  type IndividualLayerRadarDatum,
  isIndividualLayerRadarDatum,
  statusMeta,
} from './kpiPanelTypes.ts';

export interface PersonalDualAxisSectionProps {
  targetLabel: string;
  threeLayer: IndividualThreeLayerScore;
  contrib: PersonalTeamContributionScore;
  individualLayerRadar: IndividualLayerRadarDatum[];
  contribBarData: BarDatum[];
  showDetailTable: boolean;
  onToggleDetailTable: () => void;
}

export const PersonalDualAxisSection: React.FC<PersonalDualAxisSectionProps> = ({
  targetLabel,
  threeLayer,
  contrib,
  individualLayerRadar,
  contribBarData,
  showDetailTable,
  onToggleDetailTable,
}) => {
  const layerGroups = [
    { tag: 'L1 공통', tagTone: 'text-[#121A14]', rows: threeLayer.commonMetrics },
    { tag: 'L2 역할', tagTone: 'text-[#3F6212]', rows: threeLayer.roleMetrics },
    { tag: 'L3 성향', tagTone: 'text-[#0369A1]', rows: threeLayer.archetypeMetrics },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#4D7C0F]" />
          <h4 className="text-sm sm:text-base font-extrabold text-[#121A14]">
            2단계. 근거 지표 — 개인 토탈 3계층(100) × 본인 팀 기여 5종(100)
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Axis A: Personal 3-Layer Breakdown + 6-Axis Radar (6 cols) */}
        <div className="xl:col-span-6 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="space-y-0.5">
              <h4 className="text-xs sm:text-sm font-extrabold text-[#121A14]">
                축 A · 개인 토탈 KPI 3계층 (공통 40 + 역할 30 + 챔프 성향 30)
              </h4>
              <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                공통 {threeLayer.commonScore}/40 · 역할 {threeLayer.roleScore}/30 · 성향{' '}
                {threeLayer.archetypeScore}/30
              </p>
            </div>
            <span className="font-mono tabular-nums text-base font-extrabold text-[#121A14]">
              {threeLayer.totalScore}점 ({threeLayer.grade})
            </span>
          </div>

          {/* 6-Axis Personal Radar */}
          <div className="h-[235px] w-full bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-2.5">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="72%" data={individualLayerRadar}>
                <PolarGrid stroke="#DDE3D7" />
                <PolarAngleAxis
                  dataKey="axis"
                  tick={{ fill: '#121A14', fontSize: 11, fontWeight: 700 }}
                />
                <PolarRadiusAxis domain={[0, 140]} tick={false} axisLine={false} />
                <Radar
                  name="Baseline (100%)"
                  dataKey="baseline"
                  stroke="#98A68F"
                  strokeDasharray="4 4"
                  fill="#98A68F"
                  fillOpacity={0.07}
                  strokeWidth={1.5}
                />
                <Radar
                  name={targetLabel}
                  dataKey="actual"
                  stroke="#4D7C0F"
                  fill="#84CC16"
                  fillOpacity={0.35}
                  strokeWidth={2.4}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    const first = payload?.[0];
                    if (!active || !first || !isIndividualLayerRadarDatum(first.payload)) {
                      return null;
                    }
                    const d = first.payload;
                    return (
                      <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3 py-2 text-xs text-[#F7FAF7] shadow-xl space-y-0.5 max-w-[240px]">
                        <div className="font-bold text-[#84CC16]">{d.fullTitle}</div>
                        <div className="font-mono tabular-nums">
                          실측: <strong>{d.actualDisplay}</strong> ({d.statusLabel})
                        </div>
                        <div className="text-[11px] text-[#A3B8A9]">기준: {d.baselineDisplay}</div>
                      </div>
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* 3-Layer Compact Breakdown List */}
          <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white text-xs">
            {layerGroups.flatMap((group) =>
              group.rows.map((m) => {
                const st = statusMeta(m.status);
                return (
                  <div key={m.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className={`font-mono text-[10px] font-bold mr-1.5 ${group.tagTone}`}>
                        [{group.tag}]
                      </span>
                      <span className="font-bold text-[#121A14]">{m.shortLabel}</span>
                      <span className="mx-1.5 text-[#C8D0BF]">·</span>
                      <span className="text-[11px] text-[#5A665C] font-mono tabular-nums">
                        {m.baselineDisplay}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="font-bold text-[#121A14]">{m.actualDisplay}</span>
                      <span className="text-[11px] text-[#5A665C]">
                        ({Math.round(m.points)}/{m.maxPoints}점)
                      </span>
                      <span className={`text-[11px] font-bold ${st.text}`}>{m.statusLabel}</span>
                      <KpiRowTooltip
                        id={m.id}
                        label={m.label}
                        shortLabel={m.shortLabel}
                        baseline={m.baselineDisplay}
                        fallbackNote={m.note}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Axis B: Personal Team Contribution 5 Bar Chart (6 cols) */}
        <div className="xl:col-span-6">
          <KpiHorizontalBarSection
            title="축 B · 본인 팀 기여 KPI 5종 (팀운 배제 · 순수 본인 공헌)"
            scoreRightLabel={`${contrib.totalScore}점 (${contrib.grade})`}
            summarySub={`충족 ${contrib.pass} · 주의 ${contrib.warn} · 미달 ${contrib.fail} · 중복 지표 0개`}
            data={contribBarData}
          />
        </div>
      </div>

      {showDetailTable && <PersonalDetailTable threeLayer={threeLayer} contrib={contrib} />}
    </div>
  );
};
