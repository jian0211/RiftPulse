import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type React from 'react';
import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  DeathEvent,
  RosterMember,
  TeamAggregateSummary,
} from '../../../shared/model/index.ts';
import { DeathHeatmap } from './DeathHeatmap.tsx';
import type { ProgressComparison, TrendDeltaMetric } from './trendsDelta.ts';

interface TrendsOverviewSectionProps {
  matchCount: number;
  summary: TeamAggregateSummary;
  roster: RosterMember[];
  progressComparison: ProgressComparison | null;
  allDeathEvents: DeathEvent[];
}

const DeltaStatusBadge: React.FC<{ metric: TrendDeltaMetric }> = ({ metric }) => {
  if (metric.status === 'improved') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#3F6212] bg-[#ECFCCB] px-2.5 py-0.5 rounded-full">
        <ArrowUpRight className="w-3 h-3" />
        좋아짐 ({metric.deltaDisplay})
      </span>
    );
  }
  if (metric.status === 'regressed') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#BE123C] bg-[#FFE4E6] px-2.5 py-0.5 rounded-full">
        <ArrowDownRight className="w-3 h-3" />
        보완 ({metric.deltaDisplay})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5A665C] bg-white border border-[#E1E5DC] px-2.5 py-0.5 rounded-full">
      <Minus className="w-3 h-3" />
      유지 ({metric.deltaDisplay})
    </span>
  );
};

function getDuoWinRateClass(winRate: number): string {
  if (winRate >= 55) return 'text-[#3F6212] font-extrabold';
  if (winRate < 45) return 'text-[#BE123C] font-extrabold';
  return 'text-[#121A14] font-semibold';
}

export const TrendsOverviewSection: React.FC<TrendsOverviewSectionProps> = ({
  matchCount,
  summary,
  roster,
  progressComparison,
  allDeathEvents,
}) => (
  <div className="space-y-6">
    <section className="rp-card overflow-hidden">
      <div className="p-5 sm:px-6 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
            TREND DELTA · 이전 vs 최근
          </span>
          <h2 className="text-base font-extrabold text-[#121A14]">
            우리 팀이 좋아진 부분 vs 아직 보완할 부분
          </h2>
        </div>
        {progressComparison && (
          <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
            <span className="px-3 py-1 rounded-full bg-[#ECFCCB] border border-[#BEF264] text-[#3F6212] font-bold">
              개선 {progressComparison.improved.length}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] font-bold">
              보완 필요 {progressComparison.regressed.length}
            </span>
          </div>
        )}
      </div>

      {!progressComparison ? (
        <div className="p-6 text-xs text-[#5A665C]">
          최소 4경기 이상 누적되면 전반기 대비 최근 경기의 개선/하락 추이를 자동으로 비교해
          드립니다. (현재 {matchCount}경기)
        </div>
      ) : (
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {progressComparison.metrics.map((m) => (
            <div key={m.key} className="rp-card-subtle p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#121A14]">{m.label}</span>
                <DeltaStatusBadge metric={m} />
              </div>
              <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                <span className="text-2xl font-extrabold text-[#121A14]">{m.recentDisplay}</span>
                <span className="text-xs text-[#5A665C]">이전 {m.prevDisplay}</span>
              </div>
              <p className="text-[11px] text-[#5A665C]">{m.note}</p>
            </div>
          ))}
        </div>
      )}
    </section>

    <section className="rp-card p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <span className="font-mono text-[11px] font-bold text-[#4D7C0F]">
          SPATIAL HEATMAP · {matchCount}경기 합산
        </span>
        <h2 className="text-base font-extrabold text-[#121A14]">
          소환사의 협곡 누적 데스 히트맵 &amp; 반복 취약 구역
        </h2>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7">
          <DeathHeatmap events={allDeathEvents} roster={roster} />
        </div>
        <div className="xl:col-span-5 space-y-3">
          <h3 className="text-xs font-bold text-[#121A14]">
            취약 데스 구역 Top {summary.vulnerableZones.length}
          </h3>
          <div className="space-y-2">
            {summary.vulnerableZones.map((zone, idx) => (
              <div
                key={zone.zoneLabel}
                className="rp-card-subtle px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-[#121A14]">
                    <span className="font-mono text-[#4D7C0F] mr-2">0{idx + 1}</span>
                    {zone.zoneLabel}
                  </p>
                  <p className="text-[11px] text-[#5A665C]">
                    최다 피격 {zone.topVictim} · 평균 {zone.avgMinute}분대
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <p className="text-xs font-extrabold text-[#121A14]">{zone.count}데스</p>
                  <p className="text-[11px] text-[#B45309] font-semibold">
                    고립 {zone.isolatedCount} · 직전 {zone.preObjectiveCount}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>

    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <section className="rp-card p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">OBJECTIVES · PILLAR 02</p>
            <h2 className="text-base font-extrabold text-[#121A14]">
              오브젝트 확보율 &amp; 합류 인원 우세
            </h2>
          </div>
          <div className="text-right font-mono tabular-nums">
            <p className="text-xl font-extrabold text-[#121A14]">{summary.objectiveSecureRate}%</p>
            <p className="text-[11px] text-[#5A665C]">
              평균 인원차{' '}
              <strong
                className={(summary.avgObjNumAdv ?? 0) >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'}
              >
                {typeof summary.avgObjNumAdv === 'number'
                  ? `${formatSigned(summary.avgObjNumAdv, 2)}명`
                  : '-'}
              </strong>
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E1E5DC] text-[#5A665C]">
                <th className="py-2 font-semibold">오브젝트</th>
                <th className="py-2 font-semibold text-right">확보율</th>
                <th className="py-2 font-semibold text-right">평균 합류 인원차</th>
                <th className="py-2 font-semibold text-right">우세 합류율</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DC] font-mono tabular-nums">
              {summary.objectiveBreakdown.map((ob) => {
                const rate = ob.total > 0 ? Math.round((ob.secured / ob.total) * 100) : 0;
                const numAdv = ob.avgNumAdv ?? 0;
                const advRate = ob.numAdvRate ?? 0;
                return (
                  <tr key={ob.objectiveType} className="hover:bg-[#F7F8F5]">
                    <td className="py-3 font-sans font-bold text-[#121A14]">{ob.label}</td>
                    <td
                      className={`py-3 text-right font-bold ${
                        rate >= 50 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                      }`}
                    >
                      {rate}% ({ob.secured}/{ob.total})
                    </td>
                    <td
                      className={`py-3 text-right font-bold ${
                        numAdv >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                      }`}
                    >
                      {typeof ob.avgNumAdv === 'number' ? `${formatSigned(numAdv, 2)}명` : '-'}
                    </td>
                    <td className="py-3 text-right text-[#5A665C] font-semibold">{advRate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rp-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">SYNERGY</p>
          <h2 className="text-base font-extrabold text-[#121A14]">
            조합 태그 승률 &amp; 6인 듀오 시너지
          </h2>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#5A665C]">조합 스타일별 승률</p>
            <div className="flex flex-wrap gap-2">
              {summary.compSynergies.slice(0, 6).map((c) => (
                <div
                  key={c.compTag}
                  className="px-3 py-1.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-xs flex items-center gap-2"
                >
                  <span className="text-[#121A14] font-bold">{c.compTag}</span>
                  <span
                    className={`font-mono font-extrabold ${
                      c.winRate >= 50 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                    }`}
                  >
                    {c.winRate}%
                  </span>
                  <span className="text-[11px] font-mono text-[#5A665C]">
                    ({c.wins}승 {c.games - c.wins}패)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#5A665C]">듀오 시너지 Top 5</p>
            <div className="divide-y divide-[#E1E5DC] border-y border-[#E1E5DC]">
              {summary.duoSynergies.slice(0, 5).map((d) => (
                <div key={d.pairLabel} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-[#121A14] font-bold">{d.pairLabel}</span>
                  <span className="font-mono tabular-nums">
                    <span className={getDuoWinRateClass(d.winRate)}>{d.winRate}%</span>{' '}
                    <span className="text-[#5A665C]">({d.games}판)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
);
