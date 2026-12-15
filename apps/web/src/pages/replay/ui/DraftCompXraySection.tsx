import { AlertTriangle } from 'lucide-react';
import type React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DraftXRayComparison } from '../../../entities/champion-archetype/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import type { MatchCompEarlyAnalysis } from '../../../shared/model/index.ts';

interface DraftCompXRaySectionProps {
  xray: DraftXRayComparison;
  analysis: MatchCompEarlyAnalysis | null;
  actualPhaseGold: { g14: number; g25: number | null };
}

function getDifficultyBadge(difficulty: 'low' | 'medium' | 'high'): {
  label: string;
  cls: string;
} {
  if (difficulty === 'high') {
    return { label: '높음', cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]' };
  }
  if (difficulty === 'medium') {
    return { label: '보통', cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]' };
  }
  return { label: '낮음', cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]' };
}

export const DraftCompXRaySection: React.FC<DraftCompXRaySectionProps> = ({
  xray,
  analysis,
  actualPhaseGold,
}) => {
  const execDiff = analysis?.executionDifficulty || xray.ally.executionDifficulty;
  const diffBadge = getDifficultyBadge(execDiff);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: 6-Axis Comp X-Ray + AD/AP Balance + Bottlenecks */}
      <section className="rp-card p-5 lg:col-span-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#121A14]">조합 X-Ray · 6대 지표 대결</h3>
            <p className="text-[11px] text-[#5A665C]">
              우리 팀 ({xray.ally.identity.primaryStyle}) vs 상대 팀 (
              {xray.enemy?.identity.primaryStyle || '정보 없음'})
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1 text-[#3F6212] font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#65A30D]" /> 우리
            </span>
            <span className="inline-flex items-center gap-1 text-[#BE123C] font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> 상대
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {xray.axisComparison.map((ax) => {
            const allyWin = ax.enemy !== null && ax.ally >= ax.enemy;
            return (
              <div key={ax.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#121A14]">{ax.label}</span>
                  <span className="font-mono tabular-nums">
                    <strong className={allyWin ? 'text-[#3F6212]' : 'text-[#5A665C]'}>
                      {ax.ally}
                    </strong>
                    {ax.enemy !== null && (
                      <>
                        <span className="text-[#8A978C] mx-1">vs</span>
                        <strong className={!allyWin ? 'text-[#BE123C]' : 'text-[#5A665C]'}>
                          {ax.enemy}
                        </strong>
                      </>
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-2 rounded-full bg-[#EEF2EA] overflow-hidden flex justify-end">
                    <div
                      className="h-full rounded-full bg-[#65A30D]"
                      style={{ width: `${ax.ally}%` }}
                    />
                  </div>
                  <div className="h-2 rounded-full bg-[#F5ECEE] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-400"
                      style={{ width: `${ax.enemy ?? 0}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* AD / AP Damage Profile Bar */}
        <div className="pt-3 border-t border-[#E1E5DC] space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-[#121A14]">우리 팀 딜 밸런스 (AD / AP)</span>
            <span className="font-mono font-bold tabular-nums">
              <span className="text-amber-700">AD {xray.ally.adShare}%</span>
              <span className="text-[#8A978C] mx-1.5">·</span>
              <span className="text-indigo-700">AP {xray.ally.apShare}%</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full overflow-hidden flex bg-[#E1E5DC]">
            <div className="h-full bg-amber-500" style={{ width: `${xray.ally.adShare}%` }} />
            <div className="h-full bg-indigo-500" style={{ width: `${xray.ally.apShare}%` }} />
          </div>

          {xray.ally.bottlenecks.length > 0 && (
            <div className="space-y-1 pt-1">
              {xray.ally.bottlenecks.map((b) => (
                <div
                  key={`bn-${b}`}
                  className="flex items-start gap-1.5 text-[11px] text-[#B45309] bg-[#FEF9C3]/70 border border-[#FDE68A] rounded-xl px-2.5 py-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Right: Time-based Power Curve & Game Clock */}
      <section className="rp-card p-5 lg:col-span-6 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#121A14]">
              시간대별 파워 커브 · 게임 시계 (Game Clock)
            </h3>
            <span
              className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full border ${diffBadge.cls}`}
            >
              실행 난이도: {diffBadge.label}
            </span>
          </div>

          <p className="text-xs text-[#2B372E] bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3.5 py-2.5 leading-relaxed">
            <strong className="text-[#3F6212]">골든타임 판정: </strong>
            {xray.clockVerdict}
            {analysis?.executionDifficultyNote ? ` ${analysis.executionDifficultyNote}` : ''}
          </p>
        </div>

        <div className="h-[195px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={xray.powerCurveSeries}
              margin={{ top: 10, right: 16, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E9DF" />
              <XAxis
                dataKey="phase"
                tick={{ fontSize: 11, fill: '#5A665C', fontWeight: 600 }}
                axisLine={{ stroke: '#D5DDD0' }}
              />
              <YAxis
                domain={[25, 100]}
                tick={{ fontSize: 10, fill: '#8A978C' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 14,
                  border: '1px solid #E1E5DC',
                  fontSize: 12,
                }}
                formatter={(value: unknown, name: unknown) => [
                  `${value}점`,
                  String(name) === 'ally' ? '우리 조합 파워' : '상대 조합 파워',
                ]}
                labelFormatter={(label, payload) => {
                  const first = payload?.[0]?.payload as { window?: string } | undefined;
                  return first?.window ? `${label} (${first.window})` : String(label);
                }}
              />
              <Line
                type="monotone"
                dataKey="ally"
                stroke="#65A30D"
                strokeWidth={3}
                dot={{ r: 5, fill: '#65A30D', strokeWidth: 2, stroke: '#fff' }}
              />
              {xray.enemy && (
                <Line
                  type="monotone"
                  dataKey="enemy"
                  stroke="#E11D48"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 4, fill: '#E11D48', strokeWidth: 2, stroke: '#fff' }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E1E5DC]">
          <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3 py-2">
            <p className="text-[10px] text-[#5A665C]">실제 14~15분 팀 골드차</p>
            <p
              className={`text-sm font-mono font-extrabold tabular-nums ${
                actualPhaseGold.g14 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
              }`}
            >
              {formatSigned(actualPhaseGold.g14)}G
            </p>
          </div>
          <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3 py-2">
            <p className="text-[10px] text-[#5A665C]">실제 25분 시점 골드차</p>
            <p
              className={`text-sm font-mono font-extrabold tabular-nums ${
                actualPhaseGold.g25 === null
                  ? 'text-[#8A978C]'
                  : actualPhaseGold.g25 >= 0
                    ? 'text-[#3F6212]'
                    : 'text-[#BE123C]'
              }`}
            >
              {actualPhaseGold.g25 !== null
                ? `${formatSigned(actualPhaseGold.g25)}G`
                : '25분 전 종료'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
