import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  Minus,
  Target,
  TrendingUp,
} from 'lucide-react';
import { CoachAgentView } from './CoachAgentView';
import { DeathHeatmap } from './DeathHeatmap';
import {
  KpiCrossDiagnosisPanel,
  type KpiActionPayload,
} from './KpiCrossDiagnosisPanel';
import { computeTeamAnalytics, formatSigned } from '../lib/analyticsEngine';
import { computeTeamFourPillarSummary } from '../lib/winPillars';
import {
  ActionItem,
  AiCoachRecommendedAction,
  AiCoachReport,
  AnalyzedMatch,
  RosterMember,
  TeamAggregateSummary,
} from '../types/analytics';

interface TrendsAndCoachViewProps {
  summary: TeamAggregateSummary;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  syncing: boolean;
  syncError: string | null;
  externalReport?: AiCoachReport | null;
  initialSubTab?: TrendsSubTab;
  onReportUpdated?: (report: AiCoachReport | null) => void;
  onAccumulateMatches: () => Promise<void>;
  onAddCoachAction: (action: AiCoachRecommendedAction) => Promise<void>;
  onSelectMember: (memberKey: string) => void;
  onGoToPrinciples?: () => void;
  onAddAction?: (payload: KpiActionPayload) => Promise<void> | void;
}

export type TrendsSubTab = 'trends' | 'kpi' | 'coach';

interface TrendDeltaMetric {
  key: string;
  label: string;
  recentDisplay: string;
  prevDisplay: string;
  deltaDisplay: string;
  status: 'improved' | 'regressed' | 'steady';
  note: string;
}

export const TrendsAndCoachView: React.FC<TrendsAndCoachViewProps> = ({
  summary,
  matches,
  roster,
  actions,
  syncing,
  syncError,
  externalReport,
  initialSubTab = 'trends',
  onReportUpdated,
  onAccumulateMatches,
  onAddCoachAction,
  onSelectMember,
  onGoToPrinciples,
  onAddAction,
}) => {
  const [subTab, setSubTab] = useState<TrendsSubTab>(initialSubTab);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );

  // Split newest half (up to 10 recent games) vs earlier games aligned strictly with 4 Win Pillars
  const progressComparison = useMemo(() => {
    if (sortedMatches.length < 4) {
      return null;
    }
    const recentCount = Math.min(10, Math.floor(sortedMatches.length / 2));
    const recentSlice = sortedMatches.slice(0, recentCount);
    const prevSlice = sortedMatches.slice(recentCount);

    const recentSummary = computeTeamAnalytics(recentSlice, roster);
    const prevSummary = computeTeamAnalytics(prevSlice, roster);
    const recentFp = computeTeamFourPillarSummary(recentSlice);
    const prevFp = computeTeamFourPillarSummary(prevSlice);

    const recentNumAdv = recentFp.avgObjNumAdv ?? 0;
    const prevNumAdv = prevFp.avgObjNumAdv ?? 0;
    const numAdvDelta = Number((recentNumAdv - prevNumAdv).toFixed(2));
    const preObjDelta = Number((recentFp.avgPreObjDeaths - prevFp.avgPreObjDeaths).toFixed(1));

    const metrics: TrendDeltaMetric[] = [
      {
        key: 'winRate',
        label: '팀 승률',
        recentDisplay: `${recentSummary.winRate}%`,
        prevDisplay: `${prevSummary.winRate}%`,
        deltaDisplay: `${formatSigned(recentSummary.winRate - prevSummary.winRate)}%p`,
        status:
          recentSummary.winRate - prevSummary.winRate >= 5
            ? 'improved'
            : recentSummary.winRate - prevSummary.winRate <= -5
              ? 'regressed'
              : 'steady',
        note: `최근 ${recentSlice.length}판 vs 이전 ${prevSlice.length}판`,
      },
      {
        key: 'fourPillarRate',
        label: '4대 기둥 3개↑ 충족률',
        recentDisplay: `${recentFp.threePlusRate}%`,
        prevDisplay: `${prevFp.threePlusRate}%`,
        deltaDisplay: `${formatSigned(recentFp.threePlusRate - prevFp.threePlusRate)}%p`,
        status:
          recentFp.threePlusRate - prevFp.threePlusRate >= 5
            ? 'improved'
            : recentFp.threePlusRate - prevFp.threePlusRate <= -5
              ? 'regressed'
              : 'steady',
        note: `평균 ${recentFp.avgPassCount}/4 vs 이전 ${prevFp.avgPassCount}/4 충족`,
      },
      {
        key: 'gd15',
        label: '① 15분 팀 골드 격차',
        recentDisplay: `${formatSigned(recentFp.avgGd15)}G`,
        prevDisplay: `${formatSigned(prevFp.avgGd15)}G`,
        deltaDisplay: `${formatSigned(recentFp.avgGd15 - prevFp.avgGd15)}G`,
        status:
          recentFp.avgGd15 - prevFp.avgGd15 >= 350
            ? 'improved'
            : recentFp.avgGd15 - prevFp.avgGd15 <= -350
              ? 'regressed'
              : 'steady',
        note: '초반 기반 · 목표 ≥ 0G',
      },
      {
        key: 'objNumAdv',
        label: '② 오브젝트 합류 인원차',
        recentDisplay: `${formatSigned(recentNumAdv, 2)}명`,
        prevDisplay: `${formatSigned(prevNumAdv, 2)}명`,
        deltaDisplay: `${formatSigned(numAdvDelta, 2)}명`,
        status:
          numAdvDelta >= 0.2
            ? 'improved'
            : numAdvDelta <= -0.2
              ? 'regressed'
              : 'steady',
        note: `확보율 ${recentSummary.objectiveSecureRate}% (이전 ${prevSummary.objectiveSecureRate}%) · 목표 ≥ 0명`,
      },
      {
        key: 'preObjDeaths',
        label: '③ 오브젝트 직전 데스',
        recentDisplay: `${recentFp.avgPreObjDeaths}회`,
        prevDisplay: `${prevFp.avgPreObjDeaths}회`,
        deltaDisplay: `${formatSigned(preObjDelta, 1)}회`,
        status:
          prevFp.avgPreObjDeaths - recentFp.avgPreObjDeaths >= 0.4
            ? 'improved'
            : recentFp.avgPreObjDeaths - prevFp.avgPreObjDeaths >= 0.4
              ? 'regressed'
              : 'steady',
        note: '낮을수록 개선 · 목표 ≤ 4회',
      },
      {
        key: 'tfSurvival',
        label: '④ 팀 한타 생존율',
        recentDisplay: `${recentFp.avgTfSurvival}%`,
        prevDisplay: `${prevFp.avgTfSurvival}%`,
        deltaDisplay: `${formatSigned(recentFp.avgTfSurvival - prevFp.avgTfSurvival)}%p`,
        status:
          recentFp.avgTfSurvival - prevFp.avgTfSurvival >= 3
            ? 'improved'
            : recentFp.avgTfSurvival - prevFp.avgTfSurvival <= -3
              ? 'regressed'
              : 'steady',
        note: '전투 마무리 · 목표 ≥ 60%',
      },
    ];

    return {
      recentCount: recentSlice.length,
      prevCount: prevSlice.length,
      metrics,
      improved: metrics.filter((m) => m.status === 'improved'),
      regressed: metrics.filter((m) => m.status === 'regressed'),
    };
  }, [sortedMatches, roster]);

  const allDeathEvents = useMemo(
    () => sortedMatches.flatMap((m) => m.deathEvents),
    [sortedMatches]
  );

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E1E5DC] rounded-full shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('trends')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
              subTab === 'trends'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <TrendingUp className={`w-3.5 h-3.5 ${subTab === 'trends' ? 'text-[#84CC16]' : ''}`} />
            <span>전체 성장 트렌드 ({sortedMatches.length}경기)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('kpi')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
              subTab === 'kpi'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <Target className={`w-3.5 h-3.5 ${subTab === 'kpi' ? 'text-[#84CC16]' : ''}`} />
            <span>2축 팀 KPI 교차 진단</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('coach')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
              subTab === 'coach'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <Bot className={`w-3.5 h-3.5 ${subTab === 'coach' ? 'text-[#84CC16]' : ''}`} />
            <span>AI 감독실 (종합 리포트 · 질문)</span>
          </button>
        </div>

        <p className="text-xs text-[#5A665C]">
          {subTab === 'trends'
            ? '이전 경기 대비 최근 좋아진 부분과 아직 보완할 부분을 한눈에 비교합니다.'
            : subTab === 'kpi'
              ? '팀 운영 KPI 100점과 개인 토탈 평균을 5대 역량 레이더·4사분면·세부 바 차트로 정밀 교차 진단합니다.'
              : '최대 100경기 누적 데이터 기반 AI 감독 종합 진단 및 1:1 전술 질의응답'}
        </p>
      </div>

      {subTab === 'coach' ? (
        <CoachAgentView
          matches={sortedMatches}
          roster={roster}
          actions={actions}
          syncing={syncing}
          syncError={syncError}
          externalReport={externalReport}
          onReportUpdated={onReportUpdated}
          onAccumulateMatches={onAccumulateMatches}
          onAddCoachAction={onAddCoachAction}
          onSelectMember={onSelectMember}
        />
      ) : subTab === 'kpi' ? (
        <KpiCrossDiagnosisPanel
          mode="overview"
          matches={sortedMatches}
          roster={roster}
          onSelectMember={onSelectMember}
          onGoToPrinciples={onGoToPrinciples}
          onAddAction={onAddAction}
        />
      ) : sortedMatches.length === 0 ? (
        <div className="rp-card p-10 text-center text-sm text-[#5A665C]">
          누적 분석할 경기가 아직 없습니다. 설정에서 Riot API 자유랭크 경기를 동기화해 주세요.
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Improved vs Needs Work Comparison (Recent vs Previous) */}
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
                최소 4경기 이상 누적되면 전반기 대비 최근 경기의 개선/하락 추이를 자동으로 비교해 드립니다. (현재 {sortedMatches.length}경기)
              </div>
            ) : (
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {progressComparison.metrics.map((m) => (
                  <div key={m.key} className="rp-card-subtle p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#121A14]">{m.label}</span>
                      {m.status === 'improved' ? (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#3F6212] bg-[#ECFCCB] px-2.5 py-0.5 rounded-full">
                          <ArrowUpRight className="w-3 h-3" />
                          좋아짐 ({m.deltaDisplay})
                        </span>
                      ) : m.status === 'regressed' ? (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#BE123C] bg-[#FFE4E6] px-2.5 py-0.5 rounded-full">
                          <ArrowDownRight className="w-3 h-3" />
                          보완 ({m.deltaDisplay})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5A665C] bg-white border border-[#E1E5DC] px-2.5 py-0.5 rounded-full">
                          <Minus className="w-3 h-3" />
                          유지 ({m.deltaDisplay})
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                      <span className="text-2xl font-extrabold text-[#121A14]">
                        {m.recentDisplay}
                      </span>
                      <span className="text-xs text-[#5A665C]">이전 {m.prevDisplay}</span>
                    </div>
                    <p className="text-[11px] text-[#5A665C]">{m.note}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Cumulative Death Heatmap + Vulnerable Zones */}
          <section className="rp-card p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <span className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                SPATIAL HEATMAP · {sortedMatches.length}경기 합산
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
                        <p className="text-xs font-extrabold text-[#121A14]">
                          {zone.count}데스
                        </p>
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

          {/* 3. Objective Control + Comp & Duo Synergy */}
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
                  <p className="text-xl font-extrabold text-[#121A14]">
                    {summary.objectiveSecureRate}%
                  </p>
                  <p className="text-[11px] text-[#5A665C]">
                    평균 인원차{' '}
                    <strong
                      className={
                        (summary.avgObjNumAdv ?? 0) >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                      }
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
                      const rate =
                        ob.total > 0 ? Math.round((ob.secured / ob.total) * 100) : 0;
                      const numAdv = ob.avgNumAdv ?? 0;
                      const advRate = ob.numAdvRate ?? 0;
                      return (
                        <tr key={ob.objectiveType} className="hover:bg-[#F7F8F5]">
                          <td className="py-3 font-sans font-bold text-[#121A14]">
                            {ob.label}
                          </td>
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
                          <td className="py-3 text-right text-[#5A665C] font-semibold">
                            {advRate}%
                          </td>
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
                      <div
                        key={d.pairLabel}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="text-[#121A14] font-bold">{d.pairLabel}</span>
                        <span className="font-mono tabular-nums">
                          <span
                            className={
                              d.winRate >= 55
                                ? 'text-[#3F6212] font-extrabold'
                                : d.winRate < 45
                                  ? 'text-[#BE123C] font-extrabold'
                                  : 'text-[#121A14] font-semibold'
                            }
                          >
                            {d.winRate}%
                          </span>{' '}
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
      )}
    </div>
  );
};
