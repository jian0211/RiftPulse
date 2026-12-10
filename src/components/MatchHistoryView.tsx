import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Save } from 'lucide-react';
import { DeathHeatmap } from './DeathHeatmap';
import {
  analyzeMatchDrivers,
  formatSecToMinSec,
  formatSigned,
} from '../lib/analyticsEngine';
import { formatKstDateTime } from '../lib/dateFormat';
import { AnalyzedMatch, RosterMember } from '../types/analytics';

interface MatchHistoryViewProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  onSaveNote: (matchId: string, note: string) => Promise<void>;
}

export const MatchHistoryView: React.FC<MatchHistoryViewProps> = ({
  matches,
  roster,
  selectedMatchId,
  onSelectMatch,
  onSaveNote,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'win' | 'loss'>('all');

  const visibleMatches = useMemo(() => {
    if (outcomeFilter === 'win') return matches.filter((m) => m.win);
    if (outcomeFilter === 'loss') return matches.filter((m) => !m.win);
    return matches;
  }, [matches, outcomeFilter]);

  const activeMatch =
    visibleMatches.find((m) => m.matchId === selectedMatchId) ||
    visibleMatches[0] ||
    null;

  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const matchDiagnoses = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzeMatchDrivers>>();
    matches.forEach((m) => map.set(m.matchId, analyzeMatchDrivers(m)));
    return map;
  }, [matches]);

  const activeDiagnosis = activeMatch
    ? matchDiagnoses.get(activeMatch.matchId) || null
    : null;

  useEffect(() => {
    if (activeMatch) {
      setNoteDraft(activeMatch.note || '');
      setSavedFeedback(false);
    }
  }, [activeMatch?.matchId, activeMatch?.note]);

  const handleSaveNote = async () => {
    if (!activeMatch) return;
    setSavingNote(true);
    try {
      await onSaveNote(activeMatch.matchId, noteDraft);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } finally {
      setSavingNote(false);
    }
  };

  if (matches.length === 0) {
    return (
      <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-sm text-slate-400">
        표시할 경기가 없습니다. 6인 멤버 · 동기화 탭에서 Riot API 자유랭크 경기를 동기화해 주세요.
      </div>
    );
  }

  const throwPointChartVal = activeMatch?.throwPoint
    ? activeMatch.goldTimeline.find(
        (pt) => pt.minute === activeMatch.throwPoint?.minute
      )
    : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Match Selector List (4 cols) */}
      <aside className="xl:col-span-4 bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[#1E293B] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              경기 목록 ({visibleMatches.length})
            </h2>
            <span className="text-[11px] text-slate-500">최신순</span>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md">
            {(
              [
                ['all', `전체 (${matches.length})`],
                ['win', `승리만 (${matches.filter((m) => m.win).length})`],
                ['loss', `패배만 (${matches.filter((m) => !m.win).length})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setOutcomeFilter(k)}
                className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap transition-colors cursor-pointer ${
                  outcomeFilter === k
                    ? 'bg-[#192436] text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#1E293B] max-h-[780px] overflow-y-auto">
          {visibleMatches.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              선택한 승패 조건에 해당하는 경기가 없습니다.
            </div>
          ) : (
            visibleMatches.map((m) => {
            const isSelected = activeMatch?.matchId === m.matchId;
            const diag = matchDiagnoses.get(m.matchId);
            const dateStr = formatKstDateTime(m.gameCreation);
            const partyLabel =
              m.matchedRosterCount >= 5
                ? '5인 풀파티'
                : `${m.matchedRosterCount}인 팀 경기`;
            return (
              <button
                key={m.matchId}
                type="button"
                onClick={() => onSelectMatch(m.matchId)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#182336]' : 'hover:bg-[#141E2E]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      m.win ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {m.win ? '승리' : '패배'} · {m.queueLabel}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {dateStr} · {formatSecToMinSec(m.gameDurationSec)}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="truncate">
                    {partyLabel} · {m.compTag}
                  </span>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      m.goldDiff15 >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    15분 {formatSigned(m.goldDiff15)}G
                  </span>
                </div>

                {diag && (
                  <p
                    className={`mt-1.5 text-[11px] truncate ${
                      m.win ? 'text-emerald-300/85' : 'text-amber-300/90'
                    }`}
                  >
                    {diag.verdictLabel}
                  </p>
                )}
              </button>
            );
          })
          )}
        </div>
      </aside>

      {/* Right: Per-Match Diagnosis + Timeline & Full Breakdown (8 cols) */}
      <div className="xl:col-span-8 space-y-6">
        {!activeMatch ? (
          <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-sm text-slate-400">
            선택한 승패 조건에 해당하는 경기가 없습니다.
          </div>
        ) : (
        <>
        {/* Per-Match Win/Loss Root-Cause Diagnosis Card */}
        {activeDiagnosis && (
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      activeMatch.win ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {activeMatch.win ? '승리 요인 자동 진단' : '패배 추정 원인 자동 진단'}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-[#E6C577] font-medium">
                    {activeDiagnosis.verdictLabel}
                  </span>
                </div>
                <h2 className="text-base font-semibold text-slate-100">
                  {activeDiagnosis.summaryLine}
                </h2>
              </div>
            </div>

            <div className="divide-y divide-[#1E293B]">
              {activeDiagnosis.primaryFactors.map((factor, idx) => (
                <div
                  key={factor.key}
                  className="p-4 sm:px-6 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-slate-500 tabular-nums">
                        0{idx + 1}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          factor.impact === 'positive'
                            ? 'text-emerald-400'
                            : factor.impact === 'negative'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {factor.category}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-100">
                      {factor.headline}
                    </p>
                    <p className="text-xs text-slate-400 font-mono tabular-nums">
                      {factor.evidence}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-[#0E1520] border-t border-[#1E293B] p-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {activeDiagnosis.watchOutOrHighlight && (
                <div className="space-y-1">
                  <p
                    className={`font-medium ${
                      activeMatch.win ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {activeMatch.win
                      ? '이긴 판에서도 보완할 점'
                      : '패배했지만 좋았던 점'}
                  </p>
                  <p className="text-slate-200">
                    {activeDiagnosis.watchOutOrHighlight.headline}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {activeDiagnosis.watchOutOrHighlight.evidence}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                <p className="font-medium text-[#C89B3C]">다음 판 핵심 체크포인트</p>
                <p className="text-slate-300 leading-relaxed">
                  {activeDiagnosis.nextGameCue}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Gold Diff Timeline Chart */}
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span
                  className={`font-semibold ${
                    activeMatch.win ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {activeMatch.win ? '승리' : '패배'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeMatch.queueLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#E6C577]">
                  {activeMatch.matchedRosterCount >= 5
                    ? '5인 풀파티'
                    : `${activeMatch.matchedRosterCount}인 팀 경기`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatSecToMinSec(activeMatch.gameDurationSec)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeMatch.compTag}</span>
              </div>
              <h2 className="text-base font-semibold text-slate-100">
                분당 팀 골드 격차 타임라인
              </h2>
            </div>

            {activeMatch.throwPoint && (
              <p className="text-xs text-amber-300 font-medium">
                {activeMatch.throwPoint.summary}
              </p>
            )}
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={activeMatch.goldTimeline}
                margin={{ top: 10, right: 12, left: -6, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="minute"
                  unit="분"
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#1E293B' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B111A',
                    borderColor: '#2C3A4E',
                    fontSize: '12px',
                    borderRadius: '6px',
                  }}
                  formatter={(val: unknown) => [
                    `${formatSigned(Number(val))}G`,
                    '팀 골드 격차',
                  ]}
                  labelFormatter={(label) => `${label}분`}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="teamGoldDiff"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="url(#goldFill)"
                />
                {throwPointChartVal && (
                  <ReferenceDot
                    x={throwPointChartVal.minute}
                    y={throwPointChartVal.teamGoldDiff}
                    r={6}
                    fill="#DC2626"
                    stroke="#F8FAFC"
                    strokeWidth={1.5}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 5-Player Match Scoreboard */}
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#1E293B]">
            <h3 className="text-sm font-semibold text-slate-100">
              경기별 팀원 10대 핵심 지표 스코어보드
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] text-slate-400 bg-[#0E1520]">
                  <th className="py-2.5 px-4 font-medium">포지션 · 멤버 · 챔피언</th>
                  <th className="py-2.5 px-3 font-medium text-right">K/D/A</th>
                  <th className="py-2.5 px-3 font-medium text-right">15분 골드/CS</th>
                  <th className="py-2.5 px-3 font-medium text-right">제어와드</th>
                  <th className="py-2.5 px-3 font-medium text-right">고립/직전</th>
                  <th className="py-2.5 px-3 font-medium text-right">1코어 / 묵힘</th>
                  <th className="py-2.5 px-4 font-medium text-right">딜효율 / KP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                {activeMatch.players.map((p) => (
                  <tr
                    key={`${p.role}_${p.displayName}`}
                    className={`hover:bg-[#141E2E] ${!p.isSquadMember ? 'opacity-65' : ''}`}
                  >
                    <td className="py-3 px-4 font-sans whitespace-nowrap">
                      <span className="font-mono text-[11px] text-[#C89B3C] mr-2">
                        {p.role}
                      </span>
                      <span className="font-medium text-slate-100">{p.displayName}</span>
                      {!p.isSquadMember && (
                        <span className="text-[11px] text-slate-500 ml-1">· 매칭</span>
                      )}
                      <span className="text-slate-500 ml-1.5">{p.championName}</span>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-200">
                      {p.kills}/{p.deaths}/{p.assists}
                      {typeof p.valueDeaths === 'number' && p.valueDeaths > 0 && (
                        <span className="block text-[11px] text-emerald-400">
                          의미데스 {p.valueDeaths}회
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-3 px-3 text-right ${
                        p.goldDiff15 >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatSigned(p.goldDiff15)}G
                      <span className="block text-[11px] text-slate-500">
                        CS {formatSigned(p.csDiff15)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-200">
                      {p.controlWardsBought}개
                      <span className="block text-[11px] text-slate-500">
                        VSPM {p.vspm}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className={p.isolatedDeaths >= 2 ? 'text-amber-400' : 'text-slate-300'}>
                        {p.isolatedDeaths}
                      </span>
                      <span className="text-slate-600"> / </span>
                      <span className={p.preObjectiveDeaths >= 1 ? 'text-rose-400' : 'text-slate-400'}>
                        {p.preObjectiveDeaths}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-200">
                      {formatSecToMinSec(p.firstCoreSec)}
                      <span className="block text-[11px] text-slate-500">
                        지연 {p.goldHoardMinutes}분
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right text-slate-200">
                      {p.damagePerGoldRatio}x
                      <span className="block text-[11px] text-slate-500">
                        KP {p.killParticipation}%
                        {typeof p.effectiveDamageRatio === 'number'
                          ? ` · 유효딜 ${p.effectiveDamageRatio}%`
                          : ''}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Match Death Map + Team Reflection Note */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              이 경기의 데스 위치 분포
            </h3>
            <DeathHeatmap events={activeMatch.deathEvents} roster={roster} compact />
          </section>

          <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  경기별 팀 회고 메모
                </h3>
                {savedFeedback && (
                  <span className="text-xs text-emerald-400">저장 완료</span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                이 경기에서 다음 판에 바로 적용할 1가지 개선 포인트를 팀원들과 공유해 두세요.
              </p>
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={7}
                placeholder="예: 23분 바론 강가 시야 없는 선진입 금지. 다음 판부터 용/바론 1분 전 정글·서폿 동시 귀환 콜."
                className="flex-1 w-full p-3 text-xs leading-relaxed bg-[#0B111A] border border-[#243245] rounded-md text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#C89B3C] resize-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                disabled={savingNote}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingNote ? '저장 중...' : '회고 메모 저장'}
              </button>
            </div>
          </section>
        </div>
        </>
        )}
      </div>
    </div>
  );
};
