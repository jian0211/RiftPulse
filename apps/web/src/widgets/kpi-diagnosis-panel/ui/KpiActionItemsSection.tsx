import { ArrowUpRight, CheckCircle2, ClipboardPlus, Database } from 'lucide-react';
import type React from 'react';
import type {
  DataGapSuggestion,
  KpiHorizon,
  TopActionItem,
} from '../../../entities/kpi-diagnosis/index.ts';

export interface KpiActionItemsSectionProps {
  mode: 'overview' | 'individual' | 'match';
  targetScope: string;
  selectedMatchId: string | null;
  horizon: KpiHorizon;
  activeActions: TopActionItem[];
  activeDataGaps: DataGapSuggestion[];
  actionSidePanel?: React.ReactNode;
  addedActionKeys: Record<string, boolean>;
  existingActionTitles?: Set<string>;
  hasSelectMemberHandler: boolean;
  onRegisterAction?: (item: TopActionItem) => void;
}

export const KpiActionItemsSection: React.FC<KpiActionItemsSectionProps> = ({
  mode,
  targetScope,
  selectedMatchId,
  horizon,
  activeActions,
  activeDataGaps,
  actionSidePanel,
  addedActionKeys,
  existingActionTitles,
  hasSelectMemberHandler,
  onRegisterAction,
}) => (
  <>
    {/* 3단계 (개선안): 최우선 Action Item Top 3 (+ Optional Side Panel) */}
    <div
      className={`pt-4 border-t border-[#E1E5DC] ${
        actionSidePanel ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start' : 'space-y-3'
      }`}
    >
      <div className={actionSidePanel ? 'xl:col-span-7 space-y-3' : 'space-y-3'}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-sm sm:text-base font-extrabold text-[#121A14]">
            3단계. 다음 경기 최우선 개선안 (Top 3)
          </h4>
          <span className="text-xs text-[#5A665C]">[상황 · 기존 문제 · 개선 행동] 구조</span>
        </div>

        <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white overflow-hidden">
          {activeActions.map((item) => {
            const actionKey = `${mode}:${targetScope}:${selectedMatchId || horizon}:${item.title}`;
            const isAdded =
              Boolean(addedActionKeys[actionKey]) ||
              Boolean(existingActionTitles?.has(item.title.trim()));
            return (
              <div key={`${item.rank}-${item.title}`} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                      <span className="font-extrabold text-[#4D7C0F]">TOP 0{item.rank}</span> ·{' '}
                      {item.competencyLabel} · {item.currentValue} → {item.goalValue}
                    </div>
                    <div className="text-sm font-extrabold text-[#121A14]">{item.title}</div>
                  </div>
                  {onRegisterAction && (
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() => onRegisterAction(item)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                        isAdded
                          ? 'bg-[#ECFCCB] border-[#BEF264] text-[#3F6212]'
                          : 'bg-[#F7F8F5] hover:bg-[#132118] hover:text-[#84CC16] border-[#E1E5DC] text-[#121A14]'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>체크리스트 등록됨</span>
                        </>
                      ) : (
                        <>
                          <ClipboardPlus className="w-3.5 h-3.5" />
                          <span>체크리스트 등록</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 text-xs leading-relaxed">
                  <div className="p-3 rounded-xl bg-[#F7F8F5]">
                    <span className="block text-[11px] font-bold text-[#5A665C] mb-1">상황</span>
                    <p className="text-[#121A14]">{item.situation}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FFF1F2]/70">
                    <span className="block text-[11px] font-bold text-[#BE123C] mb-1">
                      기존 문제
                    </span>
                    <p className="text-[#2B372E]">{item.problem}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#ECFCCB]/55">
                    <span className="block text-[11px] font-bold text-[#3F6212] mb-1">
                      개선 행동
                    </span>
                    <p className="text-[#121A14] font-medium">{item.action}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {actionSidePanel && <div className="xl:col-span-5">{actionSidePanel}</div>}
    </div>

    {/* 4단계: 데이터 보완 제안 */}
    {activeDataGaps.length > 0 && (
      <div className="pt-4 border-t border-[#E1E5DC] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#121A14]">
            <Database className="w-3.5 h-3.5 text-[#4D7C0F]" />
            <span>정밀 분석을 위한 데이터 보완 제안</span>
          </div>
          {hasSelectMemberHandler && mode === 'overview' && (
            <span className="text-[11px] text-[#5A665C] inline-flex items-center gap-1">
              <span>사분면 멤버 클릭 시 개인 페이지 이동</span>
              <ArrowUpRight className="w-3 h-3" />
            </span>
          )}
        </div>
        <div
          className={`grid grid-cols-1 ${activeDataGaps.length > 1 ? 'md:grid-cols-2' : ''} gap-3 text-xs`}
        >
          {activeDataGaps.map((g, idx) => (
            <div
              key={g.id}
              className="p-3.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] space-y-1"
            >
              <div className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                보완 0{idx + 1} · {g.title}
              </div>
              <p className="text-[#2B372E] leading-relaxed">{g.whyNeeded}</p>
            </div>
          ))}
        </div>
      </div>
    )}
  </>
);
