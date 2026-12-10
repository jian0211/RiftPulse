import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Minus,
  TrendingUp,
} from 'lucide-react';
import { AnalysisPrinciplesView } from './AnalysisPrinciplesView';
import { CoachAgentView } from './CoachAgentView';
import { DeathHeatmap } from './DeathHeatmap';
import { computeTeamAnalytics, formatSigned } from '../lib/analyticsEngine';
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
  onReportUpdated?: (report: AiCoachReport | null) => void;
  onAccumulateMatches: () => Promise<void>;
  onAddCoachAction: (action: AiCoachRecommendedAction) => Promise<void>;
  onSelectMember: (memberKey: string) => void;
  onGoToReplay: () => void;
}

type SubTab = 'trends' | 'coach' | 'principles';

interface TrendDeltaMetric {
  key: string;
  label: string;
  recentDisplay: string;
  prevDisplay: string;
  deltaDisplay: string;
  status: 'improved' | 'regressed' | 'steady';
  note: string;
}

function calcAvg15GoldDiff(list: AnalyzedMatch[]): number {
  if (list.length === 0) return 0;
  let sum = 0;
  for (const m of list) {
    const pt15 =
      m.goldTimeline.find((p) => p.minute === 15) ||
      m.goldTimeline[Math.min(15, m.goldTimeline.length - 1)];
    sum += pt15 ? pt15.teamGoldDiff : 0;
  }
  return Math.round(sum / list.length);
}

function calcAvgIsolatedDeaths(list: AnalyzedMatch[]): number {
  if (list.length === 0) return 0;
  let total = 0;
  for (const m of list) {
    total += m.players.reduce((acc, p) => acc + (p.isolatedDeaths || 0), 0);
  }
  return Number((total / list.length).toFixed(1));
}

function calcThrowRate(list: AnalyzedMatch[]): number {
  const leadGames = list.filter((m) => {
    const peak = Math.max(0, ...m.goldTimeline.map((p) => p.teamGoldDiff));
    return peak >= 2000;
  });
  if (leadGames.length === 0) return 0;
  const throws = leadGames.filter((m) => !m.win || Boolean(m.throwPoint)).length;
  return Math.round((throws / leadGames.length) * 100);
}

export const TrendsAndCoachView: React.FC<TrendsAndCoachViewProps> = ({
  summary,
  matches,
  roster,
  actions,
  syncing,
  syncError,
  externalReport,
  onReportUpdated,
  onAccumulateMatches,
  onAddCoachAction,
  onSelectMember,
  onGoToReplay,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('trends');

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );

  // Split newest half (up to 10 recent games) vs earlier games to clearly show what improved vs what needs work
  const progressComparison = useMemo(() => {
    if (sortedMatches.length < 4) {
      return null;
    }
    const recentCount = Math.min(10, Math.floor(sortedMatches.length / 2));
    const recentSlice = sortedMatches.slice(0, recentCount);
    const prevSlice = sortedMatches.slice(recentCount);

    const recentSummary = computeTeamAnalytics(recentSlice, roster);
    const prevSummary = computeTeamAnalytics(prevSlice, roster);

    const recentGd15 = calcAvg15GoldDiff(recentSlice);
    const prevGd15 = calcAvg15GoldDiff(prevSlice);

    const recentIso = calcAvgIsolatedDeaths(recentSlice);
    const prevIso = calcAvgIsolatedDeaths(prevSlice);

    const recentThrow = calcThrowRate(recentSlice);
    const prevThrow = calcThrowRate(prevSlice);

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
        key: 'objSecure',
        label: '오브젝트 확보율',
        recentDisplay: `${recentSummary.objectiveSecureRate}%`,
        prevDisplay: `${prevSummary.objectiveSecureRate}%`,
        deltaDisplay: `${formatSigned(recentSummary.objectiveSecureRate - prevSummary.objectiveSecureRate)}%p`,
        status:
          recentSummary.objectiveSecureRate - prevSummary.objectiveSecureRate >= 4
            ? 'improved'
            : recentSummary.objectiveSecureRate - prevSummary.objectiveSecureRate <= -4
              ? 'regressed'
              : 'steady',
        note: '유충 · 용 · 전령 · 바론 종합',
      },
      {
        key: 'objVision',
        label: '오브젝트 60초 전 시야',
        recentDisplay: `${recentSummary.objectiveVisionScoreRate}%`,
        prevDisplay: `${prevSummary.objectiveVisionScoreRate}%`,
        deltaDisplay: `${formatSigned(recentSummary.objectiveVisionScoreRate - prevSummary.objectiveVisionScoreRate)}%p`,
        status:
          recentSummary.objectiveVisionScoreRate - prevSummary.objectiveVisionScoreRate >= 4
            ? 'improved'
            : recentSummary.objectiveVisionScoreRate - prevSummary.objectiveVisionScoreRate <= -4
              ? 'regressed'
              : 'steady',
        note: '선세팅 시야 선점 비율',
      },
      {
        key: 'gd15',
        label: '15분 팀 골드 격차',
        recentDisplay: `${formatSigned(recentGd15)}G`,
        prevDisplay: `${formatSigned(prevGd15)}G`,
        deltaDisplay: `${formatSigned(recentGd15 - prevGd15)}G`,
        status:
          recentGd15 - prevGd15 >= 350
            ? 'improved'
            : recentGd15 - prevGd15 <= -350
              ? 'regressed'
              : 'steady',
        note: '초반 라인전·교전 주도권',
      },
      {
        key: 'isoDeaths',
        label: '경기당 팀 고립사',
        recentDisplay: `${recentIso}회`,
        prevDisplay: `${prevIso}회`,
        deltaDisplay: `${formatSigned(Number((recentIso - prevIso).toFixed(1)))}회`,
        status:
          prevIso - recentIso >= 0.4
            ? 'improved'
            : recentIso - prevIso >= 0.4
              ? 'regressed'
              : 'steady',
        note: '낮을수록 개선 (합류·포지션 안정)',
      },
      {
        key: 'throwRate',
        label: '리드 경기 역전패율',
        recentDisplay: `${recentThrow}%`,
        prevDisplay: `${prevThrow}%`,
        deltaDisplay: `${formatSigned(recentThrow - prevThrow)}%p`,
        status:
          prevThrow - recentThrow >= 5
            ? 'improved'
            : recentThrow - prevThrow >= 5
              ? 'regressed'
              : 'steady',
        note: '낮을수록 개선 (+2k 리드 굳히기)',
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
        <div className="flex items-center gap-1 p-1 bg-[#0E1520] border border-[#1E293B] rounded-md">
          <button
            type="button"
            onClick={() => setSubTab('trends')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              subTab === 'trends'
                ? 'bg-[#192436] text-[#E6C577]'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>전체 성장 트렌드 ({sortedMatches.length}경기)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('coach')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              subTab === 'coach'
                ? 'bg-[#192436] text-[#E6C577]'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>AI 감독실 (종합 리포트 · 질문)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('principles')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              subTab === 'principles'
                ? 'bg-[#192436] text-[#E6C577]'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>승리 기준 · 분석 원칙</span>
          </button>
        </div>

        <p className="text-xs text-slate-400">
          {subTab === 'trends'
            ? '이전 경기 대비 최근 좋아진 부분과 아직 보완할 부분을 한눈에 비교합니다.'
            : subTab === 'coach'
              ? '최대 100경기 누적 데이터 기반 AI 감독 종합 진단 및 1:1 전술 질의응답'
              : '우리 팀 4대 승리 기둥과 2계층 역할 아키타입 평가 기준을 확인합니다.'}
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
      ) : subTab === 'principles' ? (
        <AnalysisPrinciplesView
          matches={sortedMatches}
          onGoToLatestMatch={onGoToReplay}
        />
      ) : sortedMatches.length === 0 ? (
        <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-sm text-slate-400">
          누적 분석할 경기가 아직 없습니다. 설정에서 Riot API 자유랭크 경기를 동기화해 주세요.
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Improved vs Needs Work Comparison (Recent vs Previous) */}
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs text-[#C89B3C] font-medium">
                  전체 시점 변화 추적 · 이전 vs 최근 비교
                </p>
                <h2 className="text-base font-semibold text-slate-100">
                  우리 팀이 좋아진 부분 vs 아직 보완할 부분
                </h2>
              </div>
              {progressComparison && (
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                  <span className="px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    개선 {progressComparison.improved.length}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400">
                    보완 필요 {progressComparison.regressed.length}
                  </span>
                </div>
              )}
            </div>

            {!progressComparison ? (
              <div className="p-6 text-xs text-slate-400">
                최소 4경기 이상 누적되면 전반기 대비 최근 경기의 개선/하락 추이를 자동으로 비교해 드립니다. (현재 {sortedMatches.length}경기)
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[#1E293B]">
                {progressComparison.metrics.map((m) => (
                  <div key={m.key} className="bg-[#111926] p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-300">
                        {m.label}
                      </span>
                      {m.status === 'improved' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                          <ArrowUpRight className="w-3 h-3" />
                          좋아짐 ({m.deltaDisplay})
                        </span>
                      ) : m.status === 'regressed' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded">
                          <ArrowDownRight className="w-3 h-3" />
                          보완 ({m.deltaDisplay})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                          <Minus className="w-3 h-3" />
                          유지 ({m.deltaDisplay})
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                      <span className="text-xl font-bold text-slate-50">
                        {m.recentDisplay}
                      </span>
                      <span className="text-xs text-slate-500">
                        이전 {m.prevDisplay}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{m.note}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Cumulative Death Heatmap + Vulnerable Zones */}
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-xs text-[#C89B3C] font-medium">
                누적 공간 패턴 · {sortedMatches.length}경기 합산
              </p>
              <h2 className="text-base font-semibold text-slate-100">
                소환사의 협곡 데스 히트맵 &amp; 반복 취약 구역
              </h2>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
              <div className="xl:col-span-7">
                <DeathHeatmap events={allDeathEvents} roster={roster} />
              </div>
              <div className="xl:col-span-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-200">
                  취약 데스 구역 Top {summary.vulnerableZones.length}
                </h3>
                <div className="divide-y divide-[#1E293B] border-y border-[#1E293B]">
                  {summary.vulnerableZones.map((zone, idx) => (
                    <div
                      key={zone.zoneLabel}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-medium text-slate-100">
                          <span className="font-mono text-slate-500 mr-2">
                            0{idx + 1}
                          </span>
                          {zone.zoneLabel}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          최다 피격 {zone.topVictim} · 평균 {zone.avgMinute}분대
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="text-xs font-semibold text-slate-100">
                          {zone.count}데스
                        </p>
                        <p className="text-[11px] text-amber-400">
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
            <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-[#C89B3C] font-medium">오브젝트 누적 지표</p>
                  <h2 className="text-base font-semibold text-slate-100">
                    오브젝트 확보율 &amp; 60초 전 시야
                  </h2>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-lg font-semibold text-slate-50">
                    {summary.objectiveSecureRate}%
                  </p>
                  <p className="text-[11px] text-slate-400">
                    시야 선점 {summary.objectiveVisionScoreRate}%
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#1E293B] text-slate-400">
                      <th className="py-2 font-medium">오브젝트</th>
                      <th className="py-2 font-medium text-right">확보율</th>
                      <th className="py-2 font-medium text-right">60초 전 설치</th>
                      <th className="py-2 font-medium text-right">60초 전 제거</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                    {summary.objectiveBreakdown.map((ob) => {
                      const rate =
                        ob.total > 0 ? Math.round((ob.secured / ob.total) * 100) : 0;
                      return (
                        <tr key={ob.objectiveType}>
                          <td className="py-2.5 font-sans font-medium text-slate-100">
                            {ob.label}
                          </td>
                          <td
                            className={`py-2.5 text-right ${
                              rate >= 55 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {rate}% ({ob.secured}/{ob.total})
                          </td>
                          <td className="py-2.5 text-right text-slate-200">
                            {ob.avgWards60s}개
                          </td>
                          <td className="py-2.5 text-right text-slate-400">
                            {ob.avgClears60s}개
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <p className="text-xs text-[#C89B3C] font-medium">밴픽 · 로스터 시너지</p>
                <h2 className="text-base font-semibold text-slate-100">
                  조합 태그 승률 &amp; 6인 듀오 시너지
                </h2>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-400">조합 스타일별 승률</p>
                  <div className="flex flex-wrap gap-2">
                    {summary.compSynergies.slice(0, 6).map((c) => (
                      <div
                        key={c.compTag}
                        className="px-3 py-1.5 rounded-md bg-[#0E1520] border border-[#1E293B] text-xs flex items-center gap-2"
                      >
                        <span className="text-slate-200 font-medium">{c.compTag}</span>
                        <span
                          className={`font-mono font-semibold ${
                            c.winRate >= 50 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {c.winRate}%
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          ({c.wins}승 {c.games - c.wins}패)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-400">듀오 시너지 Top 5</p>
                  <div className="divide-y divide-[#1E293B] border-y border-[#1E293B]">
                    {summary.duoSynergies.slice(0, 5).map((d) => (
                      <div
                        key={d.pairLabel}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-200 font-medium">
                          {d.pairLabel}
                        </span>
                        <span className="font-mono tabular-nums">
                          <span
                            className={
                              d.winRate >= 55
                                ? 'text-emerald-400 font-semibold'
                                : d.winRate < 45
                                  ? 'text-rose-400 font-semibold'
                                  : 'text-slate-200'
                            }
                          >
                            {d.winRate}%
                          </span>{' '}
                          <span className="text-slate-500">({d.games}판)</span>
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
