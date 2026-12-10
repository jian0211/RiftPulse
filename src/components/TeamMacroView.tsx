import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  MessageSquare,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { DeathHeatmap } from './DeathHeatmap';
import { formatKstDateTime } from '../lib/dateFormat';
import {
  ActionItem,
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  MissedOpportunityEvent,
  MissedOpportunityType,
  ObjectiveVisionWindow,
  RosterMember,
  TeamAggregateSummary,
} from '../types/analytics';

interface TeamMacroViewProps {
  summary: TeamAggregateSummary;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  syncing: boolean;
  onInspectMatch: (matchId: string) => void;
  onResyncMissedOpportunities: () => Promise<void>;
  onAddTeamPromise: (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
}

type MissedFilter = 'ALL' | MissedOpportunityType;

const MISSED_FILTER_TABS: Array<{ key: MissedFilter; label: string }> = [
  { key: 'ALL', label: '전체' },
  { key: 'POST_FIGHT_OBJ_MISS', label: '교전 후 미전환' },
  { key: 'CROSSMAP_FREE_OBJ', label: '프리 오브젝트' },
  { key: 'POST_KILL_TURRET_WASTE', label: '포탑 턴 낭비' },
  { key: 'SETUP_HESITATION_LOSS', label: '시야 선점 상실' },
];

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatShortDate(ts: number): string {
  return formatKstDateTime(ts);
}

export const TeamMacroView: React.FC<TeamMacroViewProps> = ({
  summary,
  matches,
  roster,
  actions,
  syncing,
  onInspectMatch,
  onResyncMissedOpportunities,
  onAddTeamPromise,
}) => {
  const [missedFilter, setMissedFilter] = useState<MissedFilter>('ALL');
  const [showAllMissed, setShowAllMissed] = useState(false);
  const [addingPromiseId, setAddingPromiseId] = useState<string | null>(null);
  const [objCaseTab, setObjCaseTab] = useState<'success' | 'fail' | 'overchase'>('success');

  const objectivePhaseStats = useMemo(() => {
    const analyzedMatches = matches.filter(
      (m) =>
        m.objectiveWindows.length === 0 ||
        Boolean(m.objectiveWindows[0]?.setupPhase)
    );
    const unanalyzedCount = matches.length - analyzedMatches.length;

    const allObjs: Array<
      ObjectiveVisionWindow & {
        matchId: string;
        gameCreation: number;
        matchWin: boolean;
      }
    > = [];

    matches.forEach((m) => {
      m.objectiveWindows.forEach((ow) => {
        if (!ow.setupPhase || !ow.outcomeLabel) return;
        allObjs.push({
          ...ow,
          matchId: m.matchId,
          gameCreation: m.gameCreation,
          matchWin: m.win,
        });
      });
    });

    allObjs.sort((a, b) =>
      b.gameCreation !== a.gameCreation
        ? b.gameCreation - a.gameCreation
        : a.timestampSec - b.timestampSec
    );

    const secured = allObjs.filter((o) => o.securedByUs);
    const lost = allObjs.filter((o) => !o.securedByUs);

    const groupByOutcome = (list: typeof allObjs) => {
      const map = new Map<
        string,
        {
          label: string;
          count: number;
          matchWins: number;
          allyNearSum: number;
          enemyNearSum: number;
        }
      >();
      list.forEach((o) => {
        const key = o.outcomeLabel || '기타';
        const prev = map.get(key) || {
          label: key,
          count: 0,
          matchWins: 0,
          allyNearSum: 0,
          enemyNearSum: 0,
        };
        prev.count += 1;
        if (o.matchWin) prev.matchWins += 1;
        prev.allyNearSum += o.allyNearCount ?? 0;
        prev.enemyNearSum += o.enemyNearCount ?? 0;
        map.set(key, prev);
      });
      return Array.from(map.values())
        .map((row) => ({
          label: row.label,
          count: row.count,
          sharePct: list.length > 0 ? Math.round((row.count / list.length) * 100) : 0,
          winRate: row.count > 0 ? Math.round((row.matchWins / row.count) * 100) : 0,
          avgAlly: row.count > 0 ? (row.allyNearSum / row.count).toFixed(1) : '0.0',
          avgEnemy: row.count > 0 ? (row.enemyNearSum / row.count).toFixed(1) : '0.0',
        }))
        .sort((a, b) => b.count - a.count);
    };

    const snowballCount = secured.filter((o) => o.aftermathRating === 'snowball').length;
    const cleanResetCount = secured.filter((o) => o.aftermathRating === 'clean_reset').length;
    const overchaseList = secured.filter((o) => o.aftermathRating === 'overchase_throw');

    return {
      analyzedMatchesCount: analyzedMatches.length,
      unanalyzedCount,
      totalPhased: allObjs.length,
      secured,
      lost,
      overchaseList,
      successPatterns: groupByOutcome(secured),
      failurePatterns: groupByOutcome(lost),
      snowballCount,
      cleanResetCount,
      overchaseCount: overchaseList.length,
    };
  }, [matches]);

  const allDeathEvents = useMemo(
    () => matches.flatMap((m) => m.deathEvents),
    [matches]
  );

  const throwMatches = useMemo(
    () => matches.filter((m) => Boolean(m.throwPoint)),
    [matches]
  );

  const missedStats = useMemo(() => {
    const analyzedMatches = matches.filter((m) => Array.isArray(m.missedOpportunities));
    const unanalyzedCount = matches.length - analyzedMatches.length;

    const flat: Array<
      MissedOpportunityEvent & {
        matchId: string;
        gameCreation: number;
        win: boolean;
        compTag: string;
      }
    > = [];

    analyzedMatches.forEach((m) => {
      (m.missedOpportunities || []).forEach((ev) => {
        flat.push({
          ...ev,
          matchId: m.matchId,
          gameCreation: m.gameCreation,
          win: m.win,
          compTag: m.compTag,
        });
      });
    });

    // Sort newest match first, then chronological within match
    flat.sort((a, b) =>
      b.gameCreation !== a.gameCreation
        ? b.gameCreation - a.gameCreation
        : a.timestampSec - b.timestampSec
    );

    const counts: Record<MissedOpportunityType, number> = {
      POST_FIGHT_OBJ_MISS: 0,
      CROSSMAP_FREE_OBJ: 0,
      POST_KILL_TURRET_WASTE: 0,
      SETUP_HESITATION_LOSS: 0,
    };
    flat.forEach((item) => {
      counts[item.type] += 1;
    });

    const topEntry = (Object.entries(counts) as Array<[MissedOpportunityType, number]>).sort(
      (a, b) => b[1] - a[1]
    )[0];

    const typeTitleMap: Record<MissedOpportunityType, string> = {
      POST_FIGHT_OBJ_MISS: '교전 승리 후 오브젝트 미전환',
      CROSSMAP_FREE_OBJ: '상대 정글 반대편 프리 오브젝트 놓침',
      POST_KILL_TURRET_WASTE: '수적 우위 후 포탑·억제기 턴 낭비',
      SETUP_HESITATION_LOSS: '시야 선점 후 결단 지연으로 상실',
    };

    const avgPerGame =
      analyzedMatches.length > 0
        ? Number((flat.length / analyzedMatches.length).toFixed(1))
        : 0;

    return {
      analyzedCount: analyzedMatches.length,
      unanalyzedCount,
      items: flat,
      counts,
      avgPerGame,
      topPatternLabel:
        topEntry && topEntry[1] > 0
          ? `${typeTitleMap[topEntry[0]]} (${topEntry[1]}회)`
          : '반복 패턴 없음',
    };
  }, [matches]);

  const filteredMissed = useMemo(() => {
    if (missedFilter === 'ALL') return missedStats.items;
    return missedStats.items.filter((it) => it.type === missedFilter);
  }, [missedStats.items, missedFilter]);

  const visibleMissed = showAllMissed ? filteredMissed : filteredMissed.slice(0, 10);

  const existingActionTitles = useMemo(
    () => new Set(actions.map((a) => a.title.trim())),
    [actions]
  );

  const handleAddMissedCall = async (
    item: MissedOpportunityEvent & { matchId: string }
  ) => {
    const title = `[${item.typeLabel}] ${item.targetLabel} 턴 전환 콜`;
    setAddingPromiseId(item.id);
    try {
      await onAddTeamPromise({
        metricKey:
          item.type === 'SETUP_HESITATION_LOSS'
            ? 'objective_vision_60s'
            : 'lead_conversion_throw',
        difficulty: item.severity === 'high' ? 'medium' : 'easy',
        title,
        currentValue: `경기당 놓친 기회 ${missedStats.avgPerGame}건`,
        goalValue: '유리한 턴 75초 내 오브젝트·포탑 전환',
        howToExecute: `보이스 콜: ${item.recommendedVoiceCall}`,
      });
    } finally {
      setAddingPromiseId(null);
    }
  };

  if (summary.totalMatches === 0) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-sm text-slate-400">
        분석된 경기가 없어 팀 운영 지표를 표시할 수 없습니다.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Metric 6: Death Heatmap & Vulnerable Zones */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <p className="text-xs text-[#C89B3C] font-medium">팀 지표 06 · 공간 위치 분석</p>
          <h2 className="text-base font-semibold text-slate-100">
            소환사의 협곡 데스 히트맵 &amp; 반복 취약 구역
          </h2>
          <p className="text-xs text-slate-400">
            타임라인 (x, y) 좌표를 미니맵에 투영해 우리 6인 멤버가 반복적으로 잘리는 위험 구역을 파악합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          <div className="xl:col-span-7">
            <DeathHeatmap events={allDeathEvents} roster={roster} />
          </div>

          <div className="xl:col-span-5 space-y-4">
            <h3 className="text-xs font-semibold text-slate-200">
              취약 데스 구역 Top {summary.vulnerableZones.length}
            </h3>
            <div className="divide-y divide-[#1E293B] border-y border-[#1E293B]">
              {summary.vulnerableZones.map((zone, idx) => (
                <div key={zone.zoneLabel} className="py-3 flex items-center justify-between gap-3">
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

      {/* Metric 7: Objective 60s Pre-Vision + Metric 8: Early 15m Skirmish Join */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Metric 7 */}
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-[#C89B3C] font-medium">팀 지표 07 · 1단계 핵심 과제</p>
              <h2 className="text-base font-semibold text-slate-100">
                오브젝트 60초 전 시야 선점률
              </h2>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-lg font-semibold text-slate-50">
                {summary.objectiveVisionScoreRate}%
              </p>
              <p className="text-[11px] text-slate-400">
                확보율 {summary.objectiveSecureRate}%
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] text-slate-400">
                  <th className="py-2.5 font-medium">오브젝트</th>
                  <th className="py-2.5 font-medium text-right">확보율</th>
                  <th className="py-2.5 font-medium text-right">60초 전 설치</th>
                  <th className="py-2.5 font-medium text-right">60초 전 제거</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                {summary.objectiveBreakdown.map((ob) => {
                  const rate =
                    ob.total > 0 ? Math.round((ob.secured / ob.total) * 100) : 0;
                  return (
                    <tr key={ob.objectiveType}>
                      <td className="py-3 font-sans font-medium text-slate-100">
                        {ob.label}
                      </td>
                      <td
                        className={`py-3 text-right ${
                          rate >= 55 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rate}% ({ob.secured}/{ob.total})
                      </td>
                      <td className="py-3 text-right text-slate-200">
                        {ob.avgWards60s}개
                      </td>
                      <td className="py-3 text-right text-slate-400">
                        {ob.avgClears60s}개
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Metric 8 */}
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-[#C89B3C] font-medium">팀 지표 08 · 초반 교전 템포</p>
              <h2 className="text-base font-semibold text-slate-100">
                15분 전 소규모 교전 합류율 (출전 경기 기준)
              </h2>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-lg font-semibold text-slate-50">
                승률 {summary.earlySkirmishWinRate}%
              </p>
              <p className="text-[11px] text-slate-400">
                평균 {summary.avgSkirmishAllyJoiners}명 합류 ({summary.earlySkirmishTotal}회)
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            {summary.memberOrder.map((memberKey) => {
              const p = summary.memberAggregates[memberKey];
              if (!p) return null;
              const rate = summary.memberSkirmishJoinRates[memberKey] ?? 0;
              return (
                <div key={memberKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-200 truncate">
                      {p.displayName}
                      <span className="text-slate-500 text-[11px] ml-2">
                        {p.roleSummary}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-300 shrink-0">
                      {p.games > 0 ? `${rate}%` : '-'}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#0B111A] rounded overflow-hidden">
                    <div
                      className="h-full bg-[#3B82F6] transition-all"
                      style={{ width: `${Math.min(100, rate)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Metric 9: Lead Conversion & Throw Point + Metric 10: Comp & Duo Synergy */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Metric 9 */}
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <p className="text-xs text-[#C89B3C] font-medium">팀 지표 09 · 중반 스노우볼링</p>
            <h2 className="text-base font-semibold text-slate-100">
              유리한 경기 굳히기 &amp; 역전패 분기점 (Throw Point)
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-4 border-y border-[#1E293B] py-4 font-mono tabular-nums">
            <div>
              <p className="text-[11px] font-sans text-slate-400">15분 리드 경기</p>
              <p className="text-base font-semibold text-slate-100 mt-1">
                {summary.leadAt15Count}경기
              </p>
            </div>
            <div>
              <p className="text-[11px] font-sans text-slate-400">리드 승리 전환율</p>
              <p
                className={`text-base font-semibold mt-1 ${
                  summary.leadConversionRate >= 75 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {summary.leadConversionRate}%
              </p>
            </div>
            <div>
              <p className="text-[11px] font-sans text-slate-400">역전 분기 감지</p>
              <p
                className={`text-base font-semibold mt-1 ${
                  summary.throwMatchesCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {summary.throwMatchesCount}회
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">
              감지된 골드 급락 분기점 (클릭해 타임라인 복기)
            </p>
            {throwMatches.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                리드를 크게 상실한 역전 분기 경기가 없습니다.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B] border-t border-[#1E293B]">
                {throwMatches.map((m) => (
                  <button
                    key={m.matchId}
                    type="button"
                    onClick={() => onInspectMatch(m.matchId)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#162133] px-2 rounded transition-colors cursor-pointer"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-medium text-rose-300 truncate">
                        {m.throwPoint?.summary}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {m.queueLabel} · {m.compTag} · 15분 +{m.goldDiff15.toLocaleString()}G
                      </p>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Metric 10 */}
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <p className="text-xs text-[#C89B3C] font-medium">팀 지표 10 · 밴픽 &amp; 멤버 조합 합</p>
            <h2 className="text-base font-semibold text-slate-100">
              조합 태그 승률 &amp; 6인 멤버 듀오 시너지
            </h2>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-300">팀 조합 유형별 승률</p>
              <div className="divide-y divide-[#1E293B] border-y border-[#1E293B]">
                {summary.compSynergies.map((c) => (
                  <div
                    key={c.compTag}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-100 font-medium">{c.compTag}</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      <strong className={c.winRate >= 50 ? 'text-emerald-400' : 'text-rose-400'}>
                        {c.winRate}%
                      </strong>{' '}
                      <span className="text-slate-500">
                        ({c.wins}승 {c.games - c.wins}패)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-300">함께 출전한 멤버 듀오 시너지 Top {summary.duoSynergies.length}</p>
              <div className="divide-y divide-[#1E293B] border-y border-[#1E293B]">
                {summary.duoSynergies.map((d) => (
                  <div
                    key={d.pairLabel}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-200 truncate">
                      {d.pairLabel}
                      <span className="text-slate-500 font-mono text-[11px] ml-1.5">
                        ({d.games}판)
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      평균 KP <strong className="text-slate-100">{d.avgCombinedKp}%</strong> · 승률{' '}
                      <strong className={d.winRate >= 50 ? 'text-emerald-400' : 'text-rose-400'}>
                        {d.winRate}%
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Metric 10.5: Situational 4-Phase Objective Success Formulas vs Failure Causes & Aftermath */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <p className="text-xs text-[#C89B3C] font-medium">
              오브젝트 상황 4단계 누적 분석 · 성공 공식 &amp; 실패 원인
            </p>
            <h2 className="text-base font-semibold text-slate-100">
              우리가 성공한 오브젝트 공식 vs 내준 원인 &amp; 직후 마무리 품질
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              실패한 상황뿐 아니라 성공적으로 확보한 오브젝트가 선시야·수적 우위·반대편 빈집·한타 승리 중 어떤 공식으로 성공했고, 확보 직후 포탑 전환·안전 귀환 vs 무리한 추격 반납으로 끝났는지 집계합니다.
            </p>
          </div>

          {objectivePhaseStats.unanalyzedCount > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={onResyncMissedOpportunities}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>
                {syncing
                  ? '4단계 분석 보강 중...'
                  : `미분석 ${objectivePhaseStats.unanalyzedCount}경기 4단계 보강`}
              </span>
            </button>
          )}
        </div>

        {objectivePhaseStats.totalPhased === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs text-slate-300">
              저장된 경기의 4단계 오브젝트 상황 데이터가 아직 계산되지 않았습니다.
            </p>
            <button
              type="button"
              disabled={syncing}
              onClick={onResyncMissedOpportunities}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>오브젝트 4단계 타임라인 일괄 분석 실행</span>
            </button>
          </div>
        ) : (
          <>
            {/* 3-Column Pattern & Aftermath Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#1E293B] border-b border-[#1E293B]">
              {/* Col 1: Success Formulas */}
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-400">
                    성공한 오브젝트 공식 TOP
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    총 {objectivePhaseStats.secured.length}건 확보
                  </span>
                </div>
                <div className="space-y-2.5">
                  {objectivePhaseStats.successPatterns.map((sp) => (
                    <div key={sp.label} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-100 font-medium truncate">
                          {sp.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-300 shrink-0">
                          {sp.count}건 ({sp.sharePct}%) · 합류 {sp.avgAlly}:{sp.avgEnemy}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-[#0D141F] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-emerald-500/80"
                            style={{ width: `${Math.max(6, sp.sharePct)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-emerald-400 shrink-0">
                          경기 승률 {sp.winRate}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Col 2: Failure Causes */}
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-rose-400">
                    내준 오브젝트 실패 원인 TOP
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    총 {objectivePhaseStats.lost.length}건 상실
                  </span>
                </div>
                <div className="space-y-2.5">
                  {objectivePhaseStats.failurePatterns.map((fp) => (
                    <div key={fp.label} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-100 font-medium truncate">
                          {fp.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-300 shrink-0">
                          {fp.count}건 ({fp.sharePct}%) · 합류 {fp.avgAlly}:{fp.avgEnemy}
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#0D141F] rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-rose-500/80"
                          style={{ width: `${Math.max(6, fp.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Col 3: Post-Objective Aftermath Quality */}
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#E6C577]">
                    확보 직후 마무리 품질 성적표
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    확보 후 전환 평가
                  </span>
                </div>
                {(() => {
                  const totalSec = Math.max(1, objectivePhaseStats.secured.length);
                  const rows = [
                    {
                      label: '포탑 · 추가 이득 전환 (스노우볼)',
                      count: objectivePhaseStats.snowballCount,
                      pct: Math.round((objectivePhaseStats.snowballCount / totalSec) * 100),
                      bar: 'bg-emerald-500/85',
                      text: 'text-emerald-400',
                    },
                    {
                      label: '깔끔한 무사 이탈 · 안전 정비',
                      count: objectivePhaseStats.cleanResetCount,
                      pct: Math.round((objectivePhaseStats.cleanResetCount / totalSec) * 100),
                      bar: 'bg-sky-500/80',
                      text: 'text-sky-300',
                    },
                    {
                      label: '확보 후 무리한 추격 역데스 반납',
                      count: objectivePhaseStats.overchaseCount,
                      pct: Math.round((objectivePhaseStats.overchaseCount / totalSec) * 100),
                      bar: 'bg-rose-500/85',
                      text: 'text-rose-400',
                    },
                  ];
                  return (
                    <div className="space-y-3">
                      {rows.map((r) => (
                        <div key={r.label} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-200">{r.label}</span>
                            <span className={`font-mono tabular-nums font-semibold ${r.text}`}>
                              {r.count}건 ({r.pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 bg-[#0D141F] rounded-sm overflow-hidden">
                            <div
                              className={`h-full ${r.bar}`}
                              style={{ width: `${Math.max(4, r.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Interactive Success / Failure / Overchase Representative Cases */}
            <div className="px-5 py-3.5 sm:px-6 border-b border-[#1E293B] bg-[#0D141F] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['success', `성공 공식 사례 (${objectivePhaseStats.secured.length})`],
                    ['fail', `실패 원인 사례 (${objectivePhaseStats.lost.length})`],
                    [
                      'overchase',
                      `먹고 추격 반납 (${objectivePhaseStats.overchaseList.length})`,
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setObjCaseTab(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      objCaseTab === key
                        ? 'bg-[#192436] text-[#E6C577] border border-[#2C3E57]'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                최근 6건 표시 · 클릭 시 해당 경기 리포트 이동
              </span>
            </div>

            <div className="divide-y divide-[#1E293B]">
              {(objCaseTab === 'success'
                ? objectivePhaseStats.secured
                : objCaseTab === 'fail'
                  ? objectivePhaseStats.lost
                  : objectivePhaseStats.overchaseList
              )
                .slice(0, 6)
                .map((item, idx) => {
                  const objNameMap: Record<ObjectiveVisionWindow['objectiveType'], string> = {
                    VOID_GRUB: '공허 유충',
                    DRAGON: '드래곤',
                    RIFT_HERALD: '협곡의 전령',
                    BARON_NASHOR: '바론 내셔',
                  };
                  const labelName =
                    item.objectiveType === 'VOID_GRUB' && (item.monsterCount || 1) > 1
                      ? `${objNameMap[item.objectiveType]} (${item.allySecuredCount ?? 0}/${item.monsterCount})`
                      : objNameMap[item.objectiveType];

                  return (
                    <button
                      key={`${item.matchId}-${item.timestampSec}-${idx}`}
                      type="button"
                      onClick={() => onInspectMatch(item.matchId)}
                      className="w-full text-left p-4 sm:px-6 hover:bg-[#141E2E]/60 transition-colors space-y-2 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono tabular-nums text-slate-400">
                            {formatShortDate(item.gameCreation)}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono tabular-nums text-amber-300 font-semibold">
                            {formatClock(item.timestampSec)}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="font-semibold text-slate-100">{labelName}</span>
                          <span className="text-slate-600">·</span>
                          <span
                            className={`font-semibold ${
                              item.securedByUs ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {item.outcomeLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                          <span>
                            합류 아군 {item.allyNearCount ?? '-'}명 vs 상대 {item.enemyNearCount ?? '-'}명
                          </span>
                          <span className="text-slate-600">·</span>
                          <span
                            className={`font-sans font-semibold ${
                              item.aftermathRating === 'overchase_throw' ||
                              item.aftermathRating === 'wipe_collapse'
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {item.aftermathLabel}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        <span className="text-slate-400">{item.setupPhase?.label}</span>
                        <span className="text-slate-600 mx-1.5">→</span>
                        <span className="text-slate-200">{item.executionPhase?.summary}</span>
                        <span className="text-slate-600 mx-1.5">→</span>
                        <span className="text-slate-400">{item.aftermathPhase?.summary}</span>
                      </p>
                    </button>
                  );
                })}
            </div>
          </>
        )}
      </section>

      {/* Metric 11: Missed Opportunities & Turn Conversion Diagnosis */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <p className="text-xs text-[#C89B3C] font-medium">
              팀 지표 11 · 아쉬운 판단 &amp; 턴 전환 복기
            </p>
            <h2 className="text-base font-semibold text-slate-100">
              먹을 수 있었는데 놓친 오브젝트·포탑 기회 탐지
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              교전 승리·상대 정글 반대편 노출·수적 우위·시야 선점 등 객관적으로 턴이 열렸던 순간에 75초 내 용·유충·전령·바론·포탑으로 이어지지 못한 구간만 골라 발생 시각과 권장 보이스 콜을 제시합니다.
            </p>
          </div>

          {missedStats.unanalyzedCount > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={onResyncMissedOpportunities}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>
                {syncing
                  ? '타임라인 재분석 중...'
                  : `미분석 ${missedStats.unanalyzedCount}경기 타임라인 재분석`}
              </span>
            </button>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1E293B] bg-[#0D141F] border-b border-[#1E293B] font-mono tabular-nums">
          <div className="p-4 sm:px-6">
            <p className="text-[11px] font-sans text-slate-400">총 포착된 아쉬운 판단</p>
            <p className="text-base font-semibold text-amber-300 mt-1">
              {missedStats.items.length}건{' '}
              <span className="text-xs font-normal text-slate-500">
                ({missedStats.analyzedCount}경기 분석)
              </span>
            </p>
          </div>
          <div className="p-4 sm:px-6">
            <p className="text-[11px] font-sans text-slate-400">경기당 평균 놓친 턴</p>
            <p className="text-base font-semibold text-slate-100 mt-1">
              {missedStats.avgPerGame}회
            </p>
          </div>
          <div className="p-4 sm:px-6 col-span-2">
            <p className="text-[11px] font-sans text-slate-400">가장 반복되는 취약 판단 유형</p>
            <p className="text-sm font-sans font-semibold text-rose-300 mt-1 truncate">
              {missedStats.topPatternLabel}
            </p>
          </div>
        </div>

        {/* 5-Tab Segmented Type Filter */}
        <div className="p-4 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md">
            {MISSED_FILTER_TABS.map((tab) => {
              const count =
                tab.key === 'ALL'
                  ? missedStats.items.length
                  : missedStats.counts[tab.key];
              const active = missedFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setMissedFilter(tab.key);
                    setShowAllMissed(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#192436] text-[#E6C577]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            표시 {visibleMissed.length} / {filteredMissed.length}건
          </span>
        </div>

        {/* Chronological Missed Opportunity Review List */}
        {missedStats.analyzedCount === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs text-slate-300">
              저장된 경기의 놓친 기회 타임라인 데이터가 아직 계산되지 않았습니다.
            </p>
            <button
              type="button"
              disabled={syncing}
              onClick={onResyncMissedOpportunities}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>기존 경기 타임라인 재분석 실행</span>
            </button>
          </div>
        ) : visibleMissed.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            선택한 유형에 해당하는 아쉬운 판단이 포착되지 않았습니다.
          </div>
        ) : (
          <div className="divide-y divide-[#1E293B]">
            {visibleMissed.map((item) => {
              const promiseTitle = `[${item.typeLabel}] ${item.targetLabel} 턴 전환 콜`;
              const alreadyAdded = existingActionTitles.has(promiseTitle);
              return (
                <div
                  key={item.id}
                  className="p-5 sm:px-6 space-y-3 hover:bg-[#131C2B]/60 transition-colors"
                >
                  {/* Clean Unboxed Metadata Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatShortDate(item.gameCreation)}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          item.win ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {item.win ? '승리 경기' : '패배 경기'}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-amber-300">
                        {formatClock(item.timestampSec)}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          item.severity === 'high' ? 'text-rose-300' : 'text-sky-300'
                        }`}
                      >
                        {item.typeLabel}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-200 font-medium">
                        대상: {item.targetLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={alreadyAdded || addingPromiseId === item.id}
                        onClick={() => handleAddMissedCall(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                          alreadyAdded
                            ? 'border-emerald-900/60 bg-emerald-950/30 text-emerald-400 cursor-default'
                            : 'border-[#2C3E57] bg-[#0B111A] hover:bg-[#192436] text-[#E6C577] cursor-pointer'
                        }`}
                      >
                        {alreadyAdded ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>체크리스트 등록됨</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>
                              {addingPromiseId === item.id ? '등록 중...' : '보이스 콜 등록'}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onInspectMatch(item.matchId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-[#243245] bg-[#0B111A] hover:bg-[#192436] text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>경기 복기</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Evidence + Voice Call 2-Column Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                    <div className="lg:col-span-7 space-y-1">
                      <p className="text-[11px] text-slate-500 font-medium">
                        타임라인 상황 근거
                      </p>
                      <p className="text-slate-200 leading-relaxed">
                        {item.situationEvidence}
                      </p>
                    </div>
                    <div className="lg:col-span-5 bg-[#0D141F] border border-[#1E293B] rounded-md px-3.5 py-2.5 space-y-1">
                      <p className="text-[11px] text-[#E6C577] font-medium inline-flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" />
                        <span>그때 나왔어야 할 인게임 보이스 콜</span>
                      </p>
                      <p className="text-slate-100 leading-relaxed font-medium">
                        {item.recommendedVoiceCall}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filteredMissed.length > 10 && (
          <div className="p-3.5 border-t border-[#1E293B] bg-[#0D141F] text-center">
            <button
              type="button"
              onClick={() => setShowAllMissed((prev) => !prev)}
              className="text-xs font-medium text-slate-300 hover:text-[#E6C577] transition-colors cursor-pointer"
            >
              {showAllMissed
                ? '최근 10건만 접어서 보기'
                : `나머지 ${filteredMissed.length - 10}건 더 보기 (총 ${filteredMissed.length}건)`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
