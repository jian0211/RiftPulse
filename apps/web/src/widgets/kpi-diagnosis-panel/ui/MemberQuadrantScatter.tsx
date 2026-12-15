import type React from 'react';
import {
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { ROLE_LABELS } from '../../../shared/model/index.ts';
import { extractScatterMemberKey, isScatterPoint, type ScatterPoint } from './kpiPanelTypes.ts';

export interface MemberQuadrantScatterProps {
  scatterData: ScatterPoint[];
  patternTag: string;
  gapSummary: string;
  onClickMember: (memberKey: string) => void;
}

function scatterPointFill(entry: ScatterPoint): string {
  if (entry.isFocus) return '#84CC16';
  if (entry.patternId === 'ideal_sync') return '#4D7C0F';
  if (entry.patternId === 'ind_high_team_low') return '#0369A1';
  if (entry.patternId === 'team_high_ind_low') return '#CA8A04';
  return '#E11D48';
}

export const MemberQuadrantScatter: React.FC<MemberQuadrantScatterProps> = ({
  scatterData,
  patternTag,
  gapSummary,
  onClickMember,
}) => (
  <div className="xl:col-span-7 bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-4 flex flex-col justify-between gap-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h4 className="text-sm font-extrabold text-[#121A14]">
          개인 토탈 KPI × 본인 팀 기여 KPI 교차 맵 (70점 4사분면)
        </h4>
        <p className="text-[11px] text-[#5A665C]">
          가로축 본인 팀 기여(100점) · 세로축 개인 토탈 3계층(100점) · 점선 70점 기준선 · 점 클릭 시
          멤버 상세
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#5A665C]">
        <span className="text-[#0369A1] font-semibold">↖ 체급 우수·연계 부족</span>
        <span>·</span>
        <span className="text-[#3F6212] font-semibold">↗ 이상적 싱크</span>
        <span>·</span>
        <span className="text-[#A16207] font-semibold">↘ 헌신형·체급 저하</span>
      </div>
    </div>

    <div className="h-[245px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 14, right: 28, bottom: 16, left: 4 }}>
          <ReferenceArea x1={70} x2={100} y1={70} y2={100} fill="#ECFCCB" fillOpacity={0.55} />
          <ReferenceArea x1={0} x2={70} y1={70} y2={100} fill="#E0F2FE" fillOpacity={0.45} />
          <ReferenceArea x1={70} x2={100} y1={0} y2={70} fill="#FEF9C3" fillOpacity={0.5} />
          <ReferenceArea x1={0} x2={70} y1={0} y2={70} fill="#FFE4E6" fillOpacity={0.42} />
          <CartesianGrid strokeDasharray="3 3" stroke="#DDE3D7" />
          <XAxis
            type="number"
            dataKey="x"
            name="본인 팀 기여 KPI"
            domain={[0, 100]}
            ticks={[0, 35, 70, 100]}
            tickFormatter={(v) => `${v}점`}
            tick={{ fill: '#5A665C', fontSize: 10, fontFamily: 'monospace' }}
            label={{
              value: '본인 팀 기여 KPI (100점) →',
              position: 'insideBottom',
              offset: -10,
              style: { fill: '#5A665C', fontSize: 10, fontWeight: 700 },
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name="개인 토탈 KPI"
            domain={[0, 100]}
            ticks={[0, 35, 70, 100]}
            tickFormatter={(v) => `${v}점`}
            tick={{ fill: '#5A665C', fontSize: 10, fontFamily: 'monospace' }}
            width={42}
          />
          <ZAxis range={[110, 110]} />
          <ReferenceLine x={70} stroke="#132118" strokeDasharray="4 4" strokeWidth={1.2} />
          <ReferenceLine y={70} stroke="#132118" strokeDasharray="4 4" strokeWidth={1.2} />
          <Tooltip
            cursor={{ strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const first = payload?.[0];
              if (!active || !first || !isScatterPoint(first.payload)) return null;
              const d = first.payload;
              return (
                <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3.5 py-2.5 text-xs text-[#F7FAF7] shadow-xl space-y-1">
                  <div className="font-bold text-[#84CC16]">
                    {d.displayName} {d.primaryRole ? `(${ROLE_LABELS[d.primaryRole]})` : ''}
                  </div>
                  <div className="font-mono tabular-nums">
                    개인 토탈 {d.indScorePct}점 · 팀 기여 {d.teamScorePct}점 (격차{' '}
                    {d.gap > 0 ? '+' : ''}
                    {d.gap}점)
                  </div>
                  <div className="text-[11px] text-[#D9F99D]">
                    판정: {d.patternLabel} · 최우선 누수: {d.keyLeakage}
                  </div>
                </div>
              );
            }}
          />
          <Scatter
            data={scatterData}
            onClick={(pt) => {
              const clickedKey = extractScatterMemberKey(pt);
              if (clickedKey) {
                onClickMember(clickedKey);
              }
            }}
            className="cursor-pointer"
          >
            {scatterData.map((entry) => (
              <Cell
                key={entry.memberKey}
                fill={scatterPointFill(entry)}
                stroke="#132118"
                strokeWidth={entry.isFocus ? 2.5 : 1.5}
              />
            ))}
            <LabelList
              dataKey="displayName"
              position="top"
              offset={8}
              style={{
                fontSize: 11,
                fontWeight: 700,
                fill: '#121A14',
              }}
            />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-[11px] font-mono tabular-nums text-[#5A665C]">
      <span>
        현재 진단: <strong className="text-[#121A14]">{patternTag}</strong>
      </span>
      <span>{gapSummary}</span>
    </div>
  </div>
);
