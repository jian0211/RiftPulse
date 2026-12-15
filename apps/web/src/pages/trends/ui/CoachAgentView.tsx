import { MessageSquare, Sparkles, Trash2 } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, api } from '../../../shared/api/index.ts';
import type {
  ActionItem,
  AiCoachChatMessage,
  AiCoachRecommendedAction,
  AiCoachReport,
  AnalyzedMatch,
  RosterMember,
} from '../../../shared/model/index.ts';
import { CoachChatSection } from './CoachChatSection.tsx';
import { CoachReportSection } from './CoachReportSection.tsx';
import { CoachRoomHeader } from './CoachRoomHeader.tsx';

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

function toCoachErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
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
  const onReportUpdatedRef = useRef(onReportUpdated);
  onReportUpdatedRef.current = onReportUpdated;

  useEffect(() => {
    setLoadingState(true);
    setCoachError(null);
    api
      .getCoachState()
      .then((state) => {
        setReport(state.latestReport);
        onReportUpdatedRef.current?.(state.latestReport);
        setMessages(state.messages);
        setStoredMatchCount(state.storedMatchCount);
        setGeminiConfigured(state.geminiConfigured);
      })
      .catch((err: unknown) => {
        setCoachError(toCoachErrorMessage(err, 'AI 감독실 상태를 불러오지 못했습니다.'));
      })
      .finally(() => setLoadingState(false));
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
    if (activeTab === 'chat' && messages.length >= 0 && chatEndRef.current) {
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
      setCoachError(toCoachErrorMessage(err, 'AI 수석 감독 리포트 생성 중 오류가 발생했습니다.'));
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
      setCoachError(toCoachErrorMessage(err, 'AI 감독 응답 생성 중 오류가 발생했습니다.'));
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
      setCoachError(toCoachErrorMessage(err, '대화 기록 초기화 중 오류가 발생했습니다.'));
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
      <CoachRoomHeader
        storedMatchCount={storedMatchCount}
        progressPct={progressPct}
        syncing={syncing}
        generatingReport={generatingReport}
        geminiConfigured={geminiConfigured}
        report={report}
        onAccumulateMatches={onAccumulateMatches}
        onGenerateReport={handleGenerateReport}
      />

      {(coachError || syncError) && (
        <div
          role="alert"
          className="text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-2xl px-4 py-3 leading-relaxed font-medium"
        >
          {coachError || syncError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E1E5DC] rounded-full">
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'report'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <Sparkles className={`w-3.5 h-3.5 ${activeTab === 'report' ? 'text-[#84CC16]' : ''}`} />
            <span>수석 감독 종합 리포트</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <MessageSquare
              className={`w-3.5 h-3.5 ${activeTab === 'chat' ? 'text-[#84CC16]' : ''}`}
            />
            <span>감독실 1:1 질의응답 ({messages.length})</span>
          </button>
        </div>

        {activeTab === 'chat' && messages.length > 0 && (
          <button
            type="button"
            disabled={clearingChat}
            onClick={handleClearChat}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#5A665C] hover:text-[#BE123C] border border-[#E1E5DC] bg-white rounded-full transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{clearingChat ? '초기화 중...' : '대화 기록 비우기'}</span>
          </button>
        )}
      </div>

      {activeTab === 'report' && (
        <CoachReportSection
          loadingState={loadingState}
          report={report}
          storedMatchCount={storedMatchCount}
          syncing={syncing}
          generatingReport={generatingReport}
          memberByName={memberByName}
          existingActionTitles={existingActionTitles}
          addingActionTitle={addingActionTitle}
          onAccumulateMatches={onAccumulateMatches}
          onGenerateReport={handleGenerateReport}
          onSelectMember={onSelectMember}
          onAddAction={handleAddAction}
        />
      )}

      {activeTab === 'chat' && (
        <CoachChatSection
          storedMatchCount={storedMatchCount}
          messages={messages}
          sendingChat={sendingChat}
          question={question}
          chatEndRef={chatEndRef}
          onQuestionChange={setQuestion}
          onSendQuestion={handleSendQuestion}
        />
      )}
    </div>
  );
};
