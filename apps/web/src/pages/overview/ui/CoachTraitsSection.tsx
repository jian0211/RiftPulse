import { ChevronDown, ChevronUp, Compass, TrendingUp } from 'lucide-react';
import type React from 'react';
import type { CoachTraitItem } from './overviewHelpers.ts';

export interface CoachTraitsSectionProps {
  strengths: CoachTraitItem[];
  weaknesses: CoachTraitItem[];
  expandedCardKeys: Record<string, boolean>;
  onToggleCardDetail: (key: string) => void;
}

interface TraitCardColumnProps {
  variant: 'strength' | 'weakness';
  items: CoachTraitItem[];
  expandedCardKeys: Record<string, boolean>;
  onToggleCardDetail: (key: string) => void;
}

const TraitCardColumn: React.FC<TraitCardColumnProps> = ({
  variant,
  items,
  expandedCardKeys,
  onToggleCardDetail,
}) => {
  const isStrength = variant === 'strength';

  return (
    <div className="rp-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E1E5DC]">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isStrength ? 'bg-[#ECFCCB] text-[#4D7C0F]' : 'bg-[#FFE4E6] text-[#E11D48]'
            }`}
          >
            {isStrength ? <TrendingUp className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#121A14]">
              {isStrength ? `핵심 강점 (${items.length})` : `최우선 교정 약점 (${items.length})`}
            </h3>
            <p className="text-[11px] text-[#5A665C]">
              {isStrength
                ? '승리 공식으로 굳혀야 할 우리 팀 강점'
                : '승률을 가장 크게 깎아먹는 반복 패턴'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {items.map((item) => {
          const isOpen = Boolean(expandedCardKeys[item.key]);
          return (
            <div
              key={item.key}
              className="rp-card-subtle p-4 space-y-2.5 transition-colors hover:border-[#C8D0BF]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold text-[11px] ${
                        isStrength ? 'bg-[#ECFCCB] text-[#3F6212]' : 'bg-[#FFE4E6] text-[#BE123C]'
                      }`}
                    >
                      {item.category}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
                      {item.evidence}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#121A14] leading-snug">{item.title}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleCardDetail(item.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5A665C] hover:text-[#121A14] bg-white border border-[#E1E5DC] rounded-full shrink-0 cursor-pointer"
                >
                  <span>{isOpen ? '접기' : '상세'}</span>
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {isOpen && (
                <div className="pt-2.5 border-t border-[#E1E5DC] space-y-2">
                  <p className="text-xs text-[#2B372E] leading-relaxed">{item.coachingNote}</p>
                  {item.matchExamples.length > 0 && (
                    <p
                      className={`text-[11px] font-mono tabular-nums ${
                        isStrength ? 'text-[#5A665C]' : 'text-[#B45309]'
                      }`}
                    >
                      <span
                        className={`font-sans font-semibold mr-1.5 ${
                          isStrength ? 'text-[#4D7C0F]' : 'text-[#5A665C]'
                        }`}
                      >
                        사례
                      </span>
                      {item.matchExamples.join(' · ')}
                    </p>
                  )}
                  {item.actionSteps.length > 0 && (
                    <ul className="space-y-1.5 text-xs text-[#2B372E]">
                      {item.actionSteps.map((step, sIdx) => (
                        <li
                          key={`${item.key}-${step}`}
                          className="flex items-start gap-2 leading-relaxed"
                        >
                          <span
                            className={`font-mono tabular-nums text-[11px] font-bold shrink-0 mt-0.5 ${
                              isStrength ? 'text-[#4D7C0F]' : 'text-[#E11D48]'
                            }`}
                          >
                            0{sIdx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CoachTraitsSection: React.FC<CoachTraitsSectionProps> = ({
  strengths,
  weaknesses,
  expandedCardKeys,
  onToggleCardDetail,
}) => {
  if (strengths.length === 0 && weaknesses.length === 0) return null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <TraitCardColumn
        variant="strength"
        items={strengths}
        expandedCardKeys={expandedCardKeys}
        onToggleCardDetail={onToggleCardDetail}
      />
      <TraitCardColumn
        variant="weakness"
        items={weaknesses}
        expandedCardKeys={expandedCardKeys}
        onToggleCardDetail={onToggleCardDetail}
      />
    </section>
  );
};
