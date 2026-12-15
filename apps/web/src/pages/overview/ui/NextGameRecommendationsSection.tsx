import { MessageSquare } from 'lucide-react';
import type React from 'react';
import type {
  GameFlowRecommendationView,
  GameFlowStageView,
} from '../../../entities/game-flow/index.ts';
import { type AiVoiceRecommendationItem, flowStatusBadgeClass } from './overviewHelpers.ts';

export interface NextGameRecommendationsSectionProps {
  recSource: 'flow' | 'ai';
  onChangeRecSource: (source: 'flow' | 'ai') => void;
  flowRecommendations: GameFlowRecommendationView[];
  aiVoiceRecommendations: AiVoiceRecommendationItem[];
  onSelectStage: (stageId: GameFlowStageView['id']) => void;
}

export const NextGameRecommendationsSection: React.FC<NextGameRecommendationsSectionProps> = ({
  recSource,
  onChangeRecSource,
  flowRecommendations,
  aiVoiceRecommendations,
  onSelectStage,
}) => {
  const showAiRecommendations = recSource === 'ai' && aiVoiceRecommendations.length > 0;

  return (
    <section className="rp-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E1E5DC]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#132118] text-[#84CC16] flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#121A14]">경기 흐름 기반 다음 판 추천 가이드</h3>
            <p className="text-[11px] text-[#5A665C]">
              위 5단계 진단에서 보완 우선순위가 높은 구간을 기준으로 바로 실행할 보이스 콜과 행동을
              추천합니다
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {aiVoiceRecommendations.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-full bg-[#F2F4F0] border border-[#E1E5DC]">
              <button
                type="button"
                onClick={() => onChangeRecSource('flow')}
                className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  recSource === 'flow'
                    ? 'bg-[#132118] text-[#F7FAF7]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                5단계 흐름 추천
              </button>
              <button
                type="button"
                onClick={() => onChangeRecSource('ai')}
                className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  recSource === 'ai'
                    ? 'bg-[#132118] text-[#F7FAF7]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                AI 감독 제안
              </button>
            </div>
          )}
        </div>
      </div>

      {showAiRecommendations ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {aiVoiceRecommendations.map((rec, idx) => (
            <div
              key={rec.key}
              className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-mono font-bold text-[#3F6212] bg-[#ECFCCB] px-2 py-0.5 rounded-full text-[11px]">
                    0{idx + 1}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3] text-[#A16207] font-semibold text-[11px]">
                    {rec.timingTag}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#E1E5DC] text-[#5A665C] font-mono text-[11px]">
                    {rec.currentVsGoal}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-[#121A14] leading-snug">{rec.title}</h4>

                <div className="bg-white border border-[#E1E5DC] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#121A14] leading-relaxed">
                  “{rec.voiceScript}”
                </div>
              </div>

              <p className="text-[11px] text-[#5A665C] leading-relaxed pt-2 border-t border-[#E1E5DC]">
                {rec.whyNow}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {flowRecommendations.map((rec, idx) => (
            <div
              key={rec.key}
              className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-mono font-bold text-[#3F6212] bg-[#ECFCCB] px-2 py-0.5 rounded-full text-[11px]">
                    TOP {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectStage(rec.stageId)}
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-bold cursor-pointer ${flowStatusBadgeClass(
                      rec.stageStatus
                    )}`}
                  >
                    0{rec.stageOrder} {rec.stageTitle} · {rec.stageStatusLabel}
                  </button>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#E1E5DC] text-[#5A665C] text-[11px] font-medium">
                    {rec.timingTag}
                  </span>
                </div>

                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-[#121A14] leading-snug">{rec.title}</h4>
                  <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                    {rec.currentVsGoal}
                  </p>
                </div>

                <div className="bg-white border border-[#E1E5DC] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#121A14] leading-relaxed">
                  “{rec.voiceScript}”
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#E1E5DC] space-y-2">
                <p className="text-[11px] text-[#5A665C] leading-relaxed">{rec.whyNow}</p>
                <ul className="space-y-1 text-xs text-[#2B372E]">
                  {rec.actionSteps.map((step, sIdx) => (
                    <li
                      key={`${rec.key}-${step}`}
                      className="flex items-start gap-1.5 leading-relaxed"
                    >
                      <span className="font-mono text-[10px] font-bold text-[#4D7C0F] shrink-0 mt-0.5">
                        0{sIdx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
