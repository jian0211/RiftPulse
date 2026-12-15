import type React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiRowTooltip } from './KpiRowTooltip.tsx';
import { type BarDatum, isBarDatum, statusMeta } from './kpiPanelTypes.ts';

export interface KpiHorizontalBarSectionProps {
  title: string;
  scoreRightLabel: string;
  summarySub: string;
  data: BarDatum[];
}

export const KpiHorizontalBarSection: React.FC<KpiHorizontalBarSectionProps> = ({
  title,
  scoreRightLabel,
  summarySub,
  data,
}) => (
  <div className="space-y-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div className="space-y-0.5">
        <h4 className="text-xs sm:text-sm font-extrabold text-[#121A14]">{title}</h4>
        <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">{summarySub}</p>
      </div>
      <span className="font-mono tabular-nums text-base font-extrabold text-[#121A14]">
        {scoreRightLabel}
      </span>
    </div>

    <div className="h-[235px] w-full bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-2.5">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 56, left: 4, bottom: 4 }}
          barCategoryGap="24%"
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E1E5DC" />
          <XAxis
            type="number"
            domain={[0, 140]}
            ticks={[0, 50, 100, 140]}
            tickFormatter={(v) => (v === 100 ? '기준' : `${v}%`)}
            tick={{ fill: '#5A665C', fontSize: 10, fontFamily: 'monospace' }}
            axisLine={{ stroke: '#E1E5DC' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={96}
            tick={{ fill: '#121A14', fontSize: 11, fontWeight: 700 }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine x={100} stroke="#132118" strokeDasharray="4 3" strokeWidth={1.5} />
          <Tooltip
            cursor={{ fill: 'rgba(132, 204, 22, 0.08)' }}
            content={({ active, payload }) => {
              const first = payload?.[0];
              if (!active || !first || !isBarDatum(first.payload)) return null;
              const d = first.payload;
              return (
                <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3.5 py-2.5 text-xs text-[#F7FAF7] shadow-xl space-y-1 max-w-[270px]">
                  <div className="font-bold text-[#84CC16]">{d.fullLabel}</div>
                  <div className="font-mono tabular-nums">
                    실측: <strong>{d.actual}</strong> ({d.statusLabel})
                  </div>
                  <div className="text-[11px] text-[#A3B8A9]">
                    기준: {d.baseline}
                    {d.pointsLabel ? ` · 배점 ${d.pointsLabel}` : ''}
                  </div>
                </div>
              );
            }}
          />
          <Bar dataKey="pct" radius={[0, 6, 6, 0]} maxBarSize={18}>
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
            ))}
            <LabelList
              dataKey="statusLabel"
              position="right"
              style={{
                fontSize: 11,
                fontWeight: 700,
                fill: '#121A14',
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>

    <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white text-xs">
      {data.map((item) => {
        const st = statusMeta(item.status);
        return (
          <div key={item.id} className="px-3.5 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-bold text-[#121A14]">{item.name}</span>
              <span className="mx-1.5 text-[#C8D0BF]">·</span>
              <span className="text-[11px] text-[#5A665C] font-mono tabular-nums">
                {item.baseline}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
              <span className="font-bold text-[#121A14]">{item.actual}</span>
              {item.pointsLabel && (
                <span className="text-[11px] text-[#5A665C]">({item.pointsLabel})</span>
              )}
              <span className={`text-[11px] font-bold ${st.text}`}>{item.statusLabel}</span>
              <KpiRowTooltip
                id={item.id}
                label={item.fullLabel}
                shortLabel={item.name}
                baseline={item.baseline}
                fallbackNote={item.note}
              />
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
