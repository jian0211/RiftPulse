import type React from 'react';
import type {
  IndividualThreeLayerScore,
  KpiScorecardRow,
  PersonalTeamContributionScore,
} from '../../../entities/kpi-diagnosis/index.ts';
import { statusMeta } from './kpiPanelTypes.ts';

export interface PersonalDetailTableProps {
  threeLayer: IndividualThreeLayerScore;
  contrib: PersonalTeamContributionScore;
}

function getLayerLabel(layer: 'common' | 'role' | 'archetype'): string {
  if (layer === 'common') return '공통';
  if (layer === 'role') return '역할';
  return '성향';
}

export const PersonalDetailTable: React.FC<PersonalDetailTableProps> = ({
  threeLayer,
  contrib,
}) => {
  const personalRows = [
    ...threeLayer.commonMetrics,
    ...threeLayer.roleMetrics,
    ...threeLayer.archetypeMetrics,
  ];

  return (
    <div className="overflow-x-auto border border-[#E1E5DC] rounded-2xl bg-white">
      <table className="w-full min-w-[680px] text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] font-bold text-[#5A665C]">
            <th className="py-2.5 px-4">구분 · 지표</th>
            <th className="py-2.5 px-3 text-right">현재 실측</th>
            <th className="py-2.5 px-3 text-right">승리 평균</th>
            <th className="py-2.5 px-3 text-right">패배 평균</th>
            <th className="py-2.5 px-3 text-right">배점</th>
            <th className="py-2.5 px-4 text-right">판정</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E1E5DC]">
          {personalRows.map((row) => {
            const st = statusMeta(row.status);
            return (
              <tr key={row.id} className="hover:bg-[#FAFBF9]">
                <td className="py-2.5 px-4">
                  <div className="font-bold text-[#121A14]">
                    [개인 {getLayerLabel(row.layer)}] {row.label}
                  </div>
                  <div className="text-[11px] text-[#5A665C]">{row.note}</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14]">
                  {row.actualDisplay}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3F6212]">
                  {row.winAvgDisplay ?? '-'}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#BE123C]">
                  {row.lossAvgDisplay ?? '-'}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#121A14]">
                  {Math.round(row.points)} / {row.maxPoints}
                </td>
                <td className={`py-2.5 px-4 text-right font-bold whitespace-nowrap ${st.text}`}>
                  {row.statusLabel}
                </td>
              </tr>
            );
          })}
          {contrib.rows.map((row) => {
            const st = statusMeta(row.status);
            return (
              <tr key={row.id} className="hover:bg-[#FAFBF9]">
                <td className="py-2.5 px-4">
                  <div className="font-bold text-[#121A14]">[팀 기여] {row.label}</div>
                  <div className="text-[11px] text-[#5A665C]">{row.note}</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14]">
                  {row.actualDisplay}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3F6212]">
                  {row.winAvgDisplay ?? '-'}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#BE123C]">
                  {row.lossAvgDisplay ?? '-'}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#121A14]">
                  {Math.round(row.points)} / {row.maxPoints}
                </td>
                <td className={`py-2.5 px-4 text-right font-bold whitespace-nowrap ${st.text}`}>
                  {row.statusLabel}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export interface TeamDetailTableProps {
  teamKpis: KpiScorecardRow[];
  individualKpis: KpiScorecardRow[];
}

export const TeamDetailTable: React.FC<TeamDetailTableProps> = ({ teamKpis, individualKpis }) => (
  <div className="overflow-x-auto border border-[#E1E5DC] rounded-2xl bg-white">
    <table className="w-full min-w-[680px] text-left border-collapse text-xs">
      <thead>
        <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] font-bold text-[#5A665C]">
          <th className="py-2.5 px-4">구분 · KPI</th>
          <th className="py-2.5 px-3 text-right">현재 실측</th>
          <th className="py-2.5 px-3 text-right">승리 평균</th>
          <th className="py-2.5 px-3 text-right">패배 평균</th>
          <th className="py-2.5 px-3 text-right">충족률</th>
          <th className="py-2.5 px-4 text-right">판정</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[#E1E5DC]">
        {[...teamKpis, ...individualKpis].map((row) => {
          const st = statusMeta(row.status);
          return (
            <tr key={row.id} className="hover:bg-[#FAFBF9]">
              <td className="py-2.5 px-4">
                <div className="font-bold text-[#121A14]">
                  {row.group === 'team' ? '[팀] ' : '[개인] '}
                  {row.label}
                </div>
                <div className="text-[11px] text-[#5A665C]">{row.measurementNote}</div>
              </td>
              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14]">
                {row.actualDisplay}
              </td>
              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3F6212]">
                {row.winAvgDisplay ?? '-'}
              </td>
              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#BE123C]">
                {row.lossAvgDisplay ?? '-'}
              </td>
              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#121A14]">
                {row.passRatePct !== null ? `${row.passRatePct}%` : '-'}
              </td>
              <td className={`py-2.5 px-4 text-right font-bold whitespace-nowrap ${st.text}`}>
                {row.statusLabel}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
