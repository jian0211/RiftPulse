import { Check, Plus } from 'lucide-react';
import type React from 'react';
import { DIFFICULTY_LABELS } from '../../../shared/lib/index.ts';
import type { AiCoachRecommendedAction } from '../../../shared/model/index.ts';

interface CoachRecommendedActionsProps {
  recommendedActions: AiCoachRecommendedAction[];
  existingActionTitles: Set<string>;
  addingActionTitle: string | null;
  onAddAction: (act: AiCoachRecommendedAction) => Promise<void>;
}

export const CoachRecommendedActions: React.FC<CoachRecommendedActionsProps> = ({
  recommendedActions,
  existingActionTitles,
  addingActionTitle,
  onAddAction,
}) => {
  if (recommendedActions.length === 0) return null;

  return (
    <section className="rp-card overflow-hidden">
      <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-0.5">
        <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">ACTIONABLE MISSIONS</p>
        <h3 className="text-base font-extrabold text-[#121A14]">감독이 처방한 다음 판 우선 미션</h3>
      </div>
      <div className="divide-y divide-[#E1E5DC]">
        {recommendedActions.map((act, idx) => {
          const alreadyAdded = existingActionTitles.has(act.title.trim());
          return (
            <div
              key={`${act.title}-${act.targetName}`}
              className="p-5 sm:px-6 flex flex-wrap items-start justify-between gap-4 hover:bg-[#F7F8F5]/70 transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16] font-mono font-bold text-[11px]">
                    0{idx + 1}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14] font-bold text-[11px]">
                    {act.targetName}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C] font-mono text-[11px]">
                    {DIFFICULTY_LABELS[act.difficulty] || act.difficulty}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-mono font-bold text-[11px]">
                    목표: {act.goalValue}
                  </span>
                </div>
                <p className="text-sm font-bold text-[#121A14]">{act.title}</p>
                <p className="text-xs text-[#5A665C] leading-relaxed">{act.howToExecute}</p>
              </div>

              <button
                type="button"
                disabled={alreadyAdded || addingActionTitle === act.title}
                onClick={() => onAddAction(act)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  alreadyAdded
                    ? 'bg-[#ECFCCB] border border-[#BEF264] text-[#3F6212] cursor-default'
                    : 'bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] cursor-pointer'
                }`}
              >
                {alreadyAdded ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>체크리스트 등록됨</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 text-[#84CC16]" />
                    <span>
                      {addingActionTitle === act.title ? '등록 중...' : '체크리스트에 추가'}
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
