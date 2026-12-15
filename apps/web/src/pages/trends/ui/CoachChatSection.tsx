import { RefreshCw, Send } from 'lucide-react';
import type React from 'react';
import { formatKstDateTime } from '../../../shared/lib/index.ts';
import type { AiCoachChatMessage } from '../../../shared/model/index.ts';

const QUICK_PROMPTS = [
  '먹을 수 있었는데 놓친 용·유충·바론·포탑 턴의 공통 패턴과 오더 개선법 알려줘',
  '역전패하는 경기들의 공통 원인과 20분 이후 운영 해법을 정리해줘',
  '6인 로스터 중 최고 승률 5인 조합과 밴픽 방향성을 추천해줘',
  '멤버 6명별로 다음 판부터 당장 고쳐야 할 최우선 과제 1개씩 짚어줘',
];

interface CoachChatSectionProps {
  storedMatchCount: number;
  messages: AiCoachChatMessage[];
  sendingChat: boolean;
  question: string;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
  onQuestionChange: (value: string) => void;
  onSendQuestion: (rawPrompt?: string) => Promise<void>;
}

export const CoachChatSection: React.FC<CoachChatSectionProps> = ({
  storedMatchCount,
  messages,
  sendingChat,
  question,
  chatEndRef,
  onQuestionChange,
  onSendQuestion,
}) => (
  <section className="rp-card overflow-hidden flex flex-col">
    <div className="p-4 sm:px-6 bg-[#F7F8F5] border-b border-[#E1E5DC] space-y-2.5">
      <p className="text-xs font-bold text-[#5A665C]">
        자주 묻는 감독 코칭 질문 (클릭 시 누적 {storedMatchCount}경기 데이터 기반으로 즉시 답변)
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sendingChat || storedMatchCount === 0}
            onClick={() => onSendQuestion(prompt)}
            className="text-left px-3.5 py-2.5 text-xs text-[#121A14] font-medium bg-white hover:bg-[#ECFCCB]/60 border border-[#E1E5DC] hover:border-[#84CC16] rounded-2xl transition-colors cursor-pointer disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>

    <div className="p-5 sm:p-6 space-y-4 min-h-[340px] max-h-[560px] overflow-y-auto bg-white">
      {messages.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <p className="text-sm font-bold text-[#121A14]">
            수석 감독에게 팀 운영·밴픽·개인별 피드백을 직접 질문해 보세요.
          </p>
          <p className="text-xs text-[#5A665C]">
            모든 답변은 현재 저장된 자유랭크 {storedMatchCount}경기 실제 수치와 경기별 기록을 근거로
            작성됩니다.
          </p>
        </div>
      ) : (
        messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-3xl rounded-2xl px-4 py-3 space-y-1.5 border ${
                  isUser
                    ? 'bg-[#132118] border-[#2A4534] text-[#F7FAF7]'
                    : 'bg-[#F7F8F5] border-[#E1E5DC] text-[#121A14]'
                }`}
              >
                <div className="flex items-center justify-between gap-4 text-[11px] font-mono">
                  <span
                    className={isUser ? 'text-[#84CC16] font-bold' : 'text-[#3F6212] font-bold'}
                  >
                    {isUser ? '팀 질문' : 'AI 수석 감독'}
                  </span>
                  <span className={isUser ? 'text-[#A3B8A9]' : 'text-[#5A665C]'}>
                    {msg.matchCount}경기 기준 · {formatKstDateTime(msg.createdAt)}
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
          <div className="rounded-2xl px-4 py-3 bg-[#F7F8F5] border border-[#E1E5DC] text-xs text-[#5A665C] flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#4D7C0F]" />
            <span>누적 {storedMatchCount}경기 데이터를 검토하며 답변을 작성 중입니다...</span>
          </div>
        </div>
      )}
      <div ref={chatEndRef} />
    </div>

    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSendQuestion();
      }}
      className="p-4 sm:px-6 bg-[#F7F8F5] border-t border-[#E1E5DC] flex items-center gap-3"
    >
      <input
        type="text"
        value={question}
        disabled={sendingChat || storedMatchCount === 0}
        onChange={(e) => onQuestionChange(e.target.value)}
        placeholder={
          storedMatchCount === 0
            ? '먼저 자유랭크 경기를 수집하면 감독에게 질문할 수 있습니다.'
            : '예: 옵세션 원딜일 때 승률과 바텀 운영 개선점 알려줘'
        }
        className="flex-1 px-4 py-2.5 text-xs sm:text-sm bg-white border border-[#E1E5DC] rounded-full text-[#121A14] placeholder:text-[#8A978C] focus:outline-none focus:border-[#4D7C0F] disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={sendingChat || !question.trim() || storedMatchCount === 0}
        className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-extrabold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
      >
        <Send className="w-3.5 h-3.5 text-[#84CC16]" />
        <span>질문 전송</span>
      </button>
    </form>
  </section>
);
