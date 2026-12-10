import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Check,
  Database,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatKstDateTime } from '../lib/dateFormat';
import { DIFFICULTY_LABELS } from '../lib/analyticsEngine';
import {
  ActionItem,
  AiCoachChatMessage,
  AiCoachRecommendedAction,
  AiCoachReport,
  AnalyzedMatch,
  RosterMember,
} from '../types/analytics';

interface CoachAgentViewProps {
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
}

type CoachTab = 'report' | 'chat';

const QUICK_PROMPTS = [
  '먹을 수 있었는데 놓친 용·유충·바론·포탑 턴의 공통 패턴과 오더 개선법 알려줘',
  '역전패하는 경기들의 공통 원인과 20분 이후 운영 해법을 정리해줘',
  '6인 로스터 중 최고 승률 5인 조합과 밴픽 방향성을 추천해줘',
  '멤버 6명별로 다음 판부터 당장 고쳐야 할 최우선 과제 1개씩 짚어줘',
];

function formatTimestamp(iso: string): string {
  return formatKstDateTime(iso);
}

export const CoachAgentView: React.FC<CoachAgentViewProps> = ({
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
}) => {
  const [activeTab, setActiveTab] = useState<CoachTab>('report');
  const [loadingState, setLoadingState] = useState(true);
  const [report, setReport] = useState<AiCoachReport | null>(externalReport ?? null);
  const [messages, setMessages] = useState<AiCoachChatMessage[]>([]);
  const [storedMatchCount, setStoredMatchCount] = useState<number>(matches.length);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(true);

  const [generatingReport, setGeneratingReport] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [question, setQuestion] = useState('');
  const [coachError, setCoachError] = useState<string | null>(null);
  const [addingActionTitle, setAddingActionTitle] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadCoachState = async () => {
    setLoadingState(true);
    setCoachError(null);
    try {
      const state = await api.getCoachState();
      setReport(state.latestReport);
      onReportUpdated?.(state.latestReport);
      setMessages(state.messages);
      setStoredMatchCount(state.storedMatchCount);
      setGeminiConfigured(state.geminiConfigured);
    } catch (err) {
      setCoachError(
        err instanceof ApiError
          ? err.message
          : 'AI 감독실 상태를 불러오지 못했습니다.'
      );
    } finally {
      setLoadingState(false);
    }
  };

  useEffect(() => {
    loadCoachState();
  }, []);

  useEffect(() => {
    if (externalReport && externalReport.id !== report?.id) {
      setReport(externalReport);
    }
  }, [externalReport, report?.id]);

  useEffect(() => {
    setStoredMatchCount(matches.length);
  }, [matches.length]);

  useEffect(() => {
    if (activeTab === 'chat' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeTab]);

  const existingActionTitles = useMemo(
    () => new Set(actions.map((a) => a.title.trim())),
    [actions]
  );

  const memberByName = useMemo(() => {
    const map = new Map<string, RosterMember>();
    for (const r of roster) {
      map.set(r.displayName.trim(), r);
      map.set(r.gameName.trim(), r);
      map.set(r.memberKey.trim(), r);
    }
    return map;
  }, [roster]);

  const progressPct = Math.min(100, Math.round((storedMatchCount / 100) * 100));

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    setCoachError(null);
    try {
      const res = await api.generateCoachReport();
      setReport(res.report);
      onReportUpdated?.(res.report);
      setActiveTab('report');
    } catch (err) {
      setCoachError(
        err instanceof ApiError
          ? err.message
          : 'AI 수석 감독 리포트 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleSendQuestion = async (rawPrompt?: string) => {
    const text = (rawPrompt ?? question).trim();
    if (!text || sendingChat) return;
    setSendingChat(true);
    setCoachError(null);
    if (!rawPrompt) setQuestion('');
    try {
      const res = await api.askCoach(text);
      setMessages((prev) => [...prev, res.userMessage, res.coachMessage]);
      setActiveTab('chat');
    } catch (err) {
      setCoachError(
        err instanceof ApiError
          ? err.message
          : 'AI 감독 응답 생성 중 오류가 발생했습니다.'
      );
      if (!rawPrompt) setQuestion(text);
    } finally {
      setSendingChat(false);
    }
  };

  const handleClearChat = async () => {
    setClearingChat(true);
    setCoachError(null);
    try {
      await api.clearCoachChat();
      setMessages([]);
    } catch (err) {
      setCoachError(
        err instanceof ApiError
          ? err.message
          : '대화 기록 초기화 중 오류가 발생했습니다.'
      );
    } finally {
      setClearingChat(false);
    }
  };

  const handleAddAction = async (act: AiCoachRecommendedAction) => {
    setAddingActionTitle(act.title);
    try {
      await onAddCoachAction(act);
    } finally {
      setAddingActionTitle(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Head Coach Room Header + 100-Match Accumulation Bar */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="p-5 sm:p-6 bg-[#131D2D] border-b border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#E6C577] font-semibold">
                <Bot className="w-3.5 h-3.5" />
                LoL 수석 감독 · 코칭 매니저 에이전트
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono text-slate-400 tabular-nums">
                최대 100경기 장기 데이터 정밀 코칭
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold text-slate-50 tracking-tight leading-snug">
              누적 팀 경기 데이터를 전수 분석하는 AI 감독실
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              저장된 자유랭크 5:5(3인+) 경기 최대 100건의 승패 흐름, 오브젝트·시야, 놓친 오브젝트·포탑 턴, 취약 구역, 5인 조합·듀오 시너지, 6인 개인별 세부 지표를 한 번에 감독 에이전트에게 전달해 종합 진단 리포트와 1:1 전술 질의응답을 받습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={onAccumulateMatches}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#0B111A] hover:bg-[#192436] text-slate-200 border border-[#243245] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Database className={`w-3.5 h-3.5 text-[#C89B3C] ${syncing ? 'animate-pulse' : ''}`} />
              <span>{syncing ? '경기 누적 수집 중...' : '최대 100경기 누적 수집 (+25판)'}</span>
            </button>

            <button
              type="button"
              disabled={generatingReport || storedMatchCount === 0}
              onClick={handleGenerateReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {generatingReport ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {generatingReport
                  ? `${storedMatchCount}경기 심층 분석 중...`
                  : report
                    ? `AI 감독 리포트 갱신 (${storedMatchCount}경기)`
                    : `AI 감독 리포트 생성 (${storedMatchCount}경기)`}
              </span>
            </button>
          </div>
        </div>

        {/* Accumulation Progress Strip */}
        <div className="p-4 sm:px-6 bg-[#0D141F] flex flex-wrap items-center justify-between gap-4">
          <div className="flex-1 min-w-[240px] space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-slate-300">
                감독 전달 데이터:{' '}
                <strong className="text-[#E6C577]">{storedMatchCount}</strong> / 100경기
              </span>
              <span className="text-slate-500">
                {storedMatchCount >= 100
                  ? '100경기 풀 데이터 준비 완료'
                  : storedMatchCount >= 20
                    ? '장기 트렌드 분석 가능 · 버튼 반복 클릭으로 100경기까지 누적'
                    : storedMatchCount > 0
                      ? '현재 저장된 경기로 즉시 분석 가능 · 추가 수집 권장'
                      : '먼저 Riot 누적 수집으로 자유랭크 경기를 불러오세요'}
              </span>
            </div>
            <div className="h-1.5 w-full bg-[#192436] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#C89B3C] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 whitespace-nowrap">
            <span>
              리포트 상태:{' '}
              <strong className="text-slate-200">
                {report
                  ? `${report.matchCount}경기 기준 (${formatTimestamp(report.createdAt)})`
                  : '미생성'}
              </strong>
            </span>
            {!geminiConfigured && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400">서버 GEMINI_API_KEY 필요</span>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Error Alerts */}
      {(coachError || syncError) && (
        <div
          role="alert"
          className="text-xs text-rose-300 bg-rose-950/40 border border-rose-900/60 rounded-lg px-4 py-3 leading-relaxed"
        >
          {coachError || syncError}
        </div>
      )}

      {/* 2. Mode Switcher Tabs: Structured Report vs Interactive Q&A */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#111926] border border-[#1E293B] rounded-md">
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'report'
                ? 'bg-[#192436] text-[#E6C577]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>수석 감독 종합 리포트</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-[#192436] text-[#E6C577]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>감독실 1:1 질의응답 ({messages.length})</span>
          </button>
        </div>

        {activeTab === 'chat' && messages.length > 0 && (
          <button
            type="button"
            disabled={clearingChat}
            onClick={handleClearChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-400 hover:text-rose-300 border border-[#1E293B] bg-[#111926] rounded-md transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{clearingChat ? '초기화 중...' : '대화 기록 비우기'}</span>
          </button>
        )}
      </div>

      {/* 3. Report Tab */}
      {activeTab === 'report' && (
        <>
          {loadingState ? (
            <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-[#C89B3C]" />
              <span>저장된 감독 리포트를 불러오는 중...</span>
            </div>
          ) : !report ? (
            <div className="bg-[#111926] border border-[#1E293B] rounded-lg p-10 text-center space-y-4">
              <p className="text-sm font-semibold text-slate-100">
                아직 생성된 AI 수석 감독 리포트가 없습니다.
              </p>
              <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
                현재 저장된 <strong className="text-slate-200">{storedMatchCount}경기</strong>의 자유랭크 데이터를 바탕으로 팀의 구조적 승패 원인, 6인 개별 처방전, 조합·밴픽 전략, 10경기 훈련 로드맵을 한 번에 받아보세요.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {storedMatchCount === 0 ? (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={onAccumulateMatches}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>자유랭크 경기 수집 시작하기</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={generatingReport}
                    onClick={handleGenerateReport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {generatingReport
                        ? 'AI 수석 감독이 데이터를 분석 중입니다...'
                        : `${storedMatchCount}경기 종합 감독 리포트 생성`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Executive Headline & Summary */}
              <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-[#1E293B] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#E6C577] font-semibold">
                      수석 감독 총평 · {report.matchCount}경기 전수 분석
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      생성 시각 {formatTimestamp(report.createdAt)}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-display font-bold text-slate-50 leading-snug">
                    {report.headline}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                    {report.executiveSummary}
                  </p>
                </div>

                {/* Team Identity + Trend Analysis */}
                <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#1E293B] bg-[#0D141F]">
                  <div className="p-5 sm:p-6 space-y-1.5">
                    <p className="text-xs font-semibold text-sky-400">
                      팀 정체성 &amp; 플레이스타일 진단
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                      {report.teamIdentity}
                    </p>
                  </div>
                  <div className="p-5 sm:p-6 space-y-1.5">
                    <p className="text-xs font-semibold text-[#E6C577]">
                      최근 구간 vs 과거 구간 변화 추세
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                      {report.trendAnalysis}
                    </p>
                  </div>
                </div>
              </section>

              {/* Structural Win Factors vs Loss Causes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="p-4 sm:px-6 border-b border-[#1E293B]">
                    <p className="text-xs font-semibold text-emerald-400">
                      구조적 승리 공식 (유지·극대화)
                    </p>
                  </div>
                  <ul className="divide-y divide-[#1E293B]">
                    {report.structuralWinFactors.map((item, idx) => (
                      <li
                        key={idx}
                        className="p-4 sm:px-6 flex items-start gap-3 text-xs text-slate-200 leading-relaxed"
                      >
                        <span className="font-mono text-emerald-400 font-semibold tabular-nums shrink-0">
                          0{idx + 1}
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="p-4 sm:px-6 border-b border-[#1E293B]">
                    <p className="text-xs font-semibold text-rose-400">
                      구조적 패배 원인 (반복되는 약점 · 직설 진단)
                    </p>
                  </div>
                  <ul className="divide-y divide-[#1E293B]">
                    {report.structuralLossCauses.map((item, idx) => (
                      <li
                        key={idx}
                        className="p-4 sm:px-6 flex items-start gap-3 text-xs text-slate-200 leading-relaxed"
                      >
                        <span className="font-mono text-rose-400 font-semibold tabular-nums shrink-0">
                          0{idx + 1}
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              {/* 6-Member Individual Coaching Prescriptions */}
              {report.playerPrescriptions.length > 0 && (
                <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-wrap items-baseline justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-xs text-[#C89B3C] font-medium">
                        개인 데이터 기반 6인 맞춤 처방전
                      </p>
                      <h3 className="text-base font-semibold text-slate-100">
                        멤버별 강점 · 최우선 교정 과제 · 실전 드릴
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      멤버 이름 클릭 시 개인 성장 페이지로 이동
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-[#1E293B]">
                    {report.playerPrescriptions.map((p) => {
                      const matched = memberByName.get(p.memberName.trim());
                      return (
                        <div
                          key={`${p.memberName}-${p.primaryRole}`}
                          className="bg-[#111926] p-5 space-y-3 flex flex-col justify-between"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              {matched ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectMember(matched.memberKey)}
                                  className="inline-flex items-center gap-1 text-sm font-semibold text-slate-100 hover:text-[#E6C577] transition-colors cursor-pointer"
                                >
                                  <span>{p.memberName}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                                </button>
                              ) : (
                                <span className="text-sm font-semibold text-slate-100">
                                  {p.memberName}
                                </span>
                              )}
                              <span className="text-xs font-mono tabular-nums text-slate-400">
                                {p.primaryRole} ·{' '}
                                <strong className="text-[#E6C577]">{p.grade}</strong>
                              </span>
                            </div>

                            <div className="space-y-2 text-xs leading-relaxed">
                              <div>
                                <span className="text-emerald-400 font-medium block mb-0.5">
                                  핵심 강점
                                </span>
                                <p className="text-slate-300">{p.keyStrength}</p>
                              </div>
                              <div>
                                <span className="text-rose-400 font-medium block mb-0.5">
                                  반드시 고칠 점
                                </span>
                                <p className="text-slate-200">{p.criticalFix}</p>
                              </div>
                              <div className="pt-2 border-t border-[#1E293B]">
                                <span className="text-sky-400 font-medium block mb-0.5">
                                  다음 5판 실전 드릴
                                </span>
                                <p className="text-slate-300">{p.practiceDrill}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Roster & Draft Strategy + 10-Game Training Plan */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="p-4 sm:px-6 border-b border-[#1E293B]">
                    <p className="text-xs font-semibold text-sky-400">
                      6인 로스터 조합 &amp; 밴픽 전략
                    </p>
                  </div>
                  <ul className="divide-y divide-[#1E293B]">
                    {report.rosterAndDraftStrategy.map((item, idx) => (
                      <li
                        key={idx}
                        className="p-4 sm:px-6 flex items-start gap-3 text-xs text-slate-300 leading-relaxed"
                      >
                        <span className="font-mono text-sky-400 tabular-nums shrink-0">
                          0{idx + 1}
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="p-4 sm:px-6 border-b border-[#1E293B]">
                    <p className="text-xs font-semibold text-[#E6C577]">
                      향후 10경기 단계별 훈련 로드맵
                    </p>
                  </div>
                  <ul className="divide-y divide-[#1E293B]">
                    {report.tenGameTrainingPlan.map((item, idx) => (
                      <li
                        key={idx}
                        className="p-4 sm:px-6 flex items-start gap-3 text-xs text-slate-300 leading-relaxed"
                      >
                        <span className="font-mono text-[#E6C577] tabular-nums shrink-0">
                          STEP {idx + 1}
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              {/* Recommended Actions -> 1-Click Add to Team Checklist */}
              {report.recommendedActions.length > 0 && (
                <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="p-5 sm:px-6 border-b border-[#1E293B] space-y-0.5">
                    <p className="text-xs text-[#C89B3C] font-medium">
                      체크리스트 연동 · 즉시 실행 과제
                    </p>
                    <h3 className="text-base font-semibold text-slate-100">
                      감독이 처방한 다음 판 우선 미션
                    </h3>
                  </div>
                  <div className="divide-y divide-[#1E293B]">
                    {report.recommendedActions.map((act, idx) => {
                      const alreadyAdded = existingActionTitles.has(act.title.trim());
                      return (
                        <div
                          key={`${act.title}-${idx}`}
                          className="p-5 sm:px-6 flex flex-wrap items-start justify-between gap-4"
                        >
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono text-[#E6C577] tabular-nums">
                                0{idx + 1}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-slate-300 font-medium">
                                {act.targetName}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-slate-400 font-mono tabular-nums">
                                {DIFFICULTY_LABELS[act.difficulty] || act.difficulty}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-emerald-400 font-mono tabular-nums">
                                목표: {act.goalValue}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-slate-100">
                              {act.title}
                            </p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              {act.howToExecute}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={alreadyAdded || addingActionTitle === act.title}
                            onClick={() => handleAddAction(act)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                              alreadyAdded
                                ? 'border-emerald-900/60 bg-emerald-950/30 text-emerald-400 cursor-default'
                                : 'border-[#2C3E57] bg-[#0B111A] hover:bg-[#192436] text-[#E6C577] cursor-pointer'
                            }`}
                          >
                            {alreadyAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>체크리스트 등록됨</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>
                                  {addingActionTitle === act.title
                                    ? '등록 중...'
                                    : '체크리스트에 추가'}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* 4. Interactive Coach Chat Tab */}
      {activeTab === 'chat' && (
        <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden flex flex-col">
          {/* Quick Coaching Prompts */}
          <div className="p-4 sm:px-6 bg-[#0D141F] border-b border-[#1E293B] space-y-2.5">
            <p className="text-xs font-medium text-slate-400">
              자주 묻는 감독 코칭 질문 (클릭 시 누적 {storedMatchCount}경기 데이터 기반으로 즉시 답변)
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sendingChat || storedMatchCount === 0}
                  onClick={() => handleSendQuestion(prompt)}
                  className="text-left px-3.5 py-2.5 text-xs text-slate-300 hover:text-slate-50 bg-[#111926] hover:bg-[#192436] border border-[#1E293B] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Message Stream */}
          <div className="p-5 sm:p-6 space-y-4 min-h-[340px] max-h-[560px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-medium text-slate-200">
                  수석 감독에게 팀 운영·밴픽·개인별 피드백을 직접 질문해 보세요.
                </p>
                <p className="text-xs text-slate-500">
                  모든 답변은 현재 저장된 자유랭크 {storedMatchCount}경기 실제 수치와 경기별 기록을 근거로 작성됩니다.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-3xl rounded-lg px-4 py-3 space-y-1.5 border ${
                        isUser
                          ? 'bg-[#192436] border-[#2C3E57] text-slate-100'
                          : 'bg-[#0D141F] border-[#1E293B] text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[11px] font-mono text-slate-400">
                        <span className={isUser ? 'text-sky-300' : 'text-[#E6C577]'}>
                          {isUser ? '팀 질문' : 'AI 수석 감독'}
                        </span>
                        <span>
                          {msg.matchCount}경기 기준 · {formatTimestamp(msg.createdAt)}
                        </span>
                      </div>
                      <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {sendingChat && (
              <div className="flex justify-start">
                <div className="rounded-lg px-4 py-3 bg-[#0D141F] border border-[#1E293B] text-xs text-slate-400 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C89B3C]" />
                  <span>누적 {storedMatchCount}경기 데이터를 검토하며 답변을 작성 중입니다...</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendQuestion();
            }}
            className="p-4 sm:px-6 bg-[#0D141F] border-t border-[#1E293B] flex items-center gap-3"
          >
            <input
              type="text"
              value={question}
              disabled={sendingChat || storedMatchCount === 0}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                storedMatchCount === 0
                  ? '먼저 자유랭크 경기를 수집하면 감독에게 질문할 수 있습니다.'
                  : '예: 옵세션 원딜일 때 승률과 바텀 운영 개선점 알려줘'
              }
              className="flex-1 px-3.5 py-2 text-xs sm:text-sm bg-[#0B111A] border border-[#243245] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#C89B3C] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={sendingChat || !question.trim() || storedMatchCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>질문 전송</span>
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
