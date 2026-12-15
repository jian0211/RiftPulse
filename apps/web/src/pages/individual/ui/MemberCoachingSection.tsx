import { Check, Plus, Sparkles } from 'lucide-react';
import type React from 'react';
import type {
  AnalyzedMatch,
  MemberGrowthProfile,
  PlayerAggregate,
  RosterMember,
} from '../../../shared/model/index.ts';
import { KpiCrossDiagnosisPanel } from '../../../widgets/kpi-diagnosis-panel/index.ts';
import type {
  ActiveNarrativeSummary,
  PersonalMissionPayload,
  RecommendedMissionAction,
  ResolvedImprovementItem,
  ResolvedStrengthItem,
} from './individualTypes.ts';

interface MemberCoachingSectionProps {
  player: PlayerAggregate;
  effectiveKey: string;
  seasonMatches: AnalyzedMatch[];
  roster: RosterMember[];
  growthProfile: MemberGrowthProfile;
  narrative: ActiveNarrativeSummary;
  resolvedStrengths: ResolvedStrengthItem[];
  resolvedImprovements: ResolvedImprovementItem[];
  personalActionTitles: Set<string>;
  addingMissionKey: string | null;
  onSelectMember: (memberKey: string) => void;
  onGoToPrinciples?: () => void;
  onAddPersonalMission: (payload: PersonalMissionPayload) => Promise<void>;
  onAddRecommendedMission: (key: string, nextStep: RecommendedMissionAction) => Promise<void>;
}

const AiPrescriptionRow: React.FC<{
  item: ResolvedImprovementItem;
  index: number;
  alreadyAdded: boolean;
  isAdding: boolean;
  onAdd: (key: string, nextStep: RecommendedMissionAction) => Promise<void>;
}> = ({ item, index, alreadyAdded, isAdding, onAdd }) => {
  const nextStep = item.nextStepAction;
  return (
    <div className="p-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-mono text-[#E11D48] font-extrabold tabular-nums">
            처방 0{index + 1}
          </span>
          <span className="text-[#C8D0BF]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#B45309] font-bold">{item.category}</span>
        </div>
        {nextStep && (
          <button
            type="button"
            disabled={alreadyAdded || isAdding}
            onClick={() => onAdd(item.key, nextStep)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              alreadyAdded
                ? 'border-[#BEF264] bg-[#ECFCCB] text-[#3F6212] cursor-default'
                : 'border-[#132118] bg-[#132118] hover:bg-[#1B2F22] text-[#84CC16] cursor-pointer'
            }`}
          >
            {alreadyAdded ? (
              <>
                <Check className="w-3 h-3" />
                <span>등록됨</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                <span>{isAdding ? '등록 중...' : '미션 추가'}</span>
              </>
            )}
          </button>
        )}
      </div>
      <p className="text-xs font-extrabold text-[#121A14]">{item.title}</p>
      <p className="text-[11px] font-mono text-[#5A665C] tabular-nums">{item.evidence}</p>
      <p className="text-xs text-[#5A665C] leading-relaxed">{item.potentialMessage}</p>
      {item.actionSteps && item.actionSteps.length > 0 && (
        <ul className="pt-1.5 border-t border-[#E1E5DC] space-y-1 text-xs text-[#121A14]">
          {item.actionSteps.map((step, sIdx) => (
            <li key={`${item.key}_step_${sIdx}`} className="flex items-start gap-2 leading-relaxed">
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#E11D48] shrink-0 mt-0.5">
                0{sIdx + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const MemberCoachingSection: React.FC<MemberCoachingSectionProps> = ({
  player,
  effectiveKey,
  seasonMatches,
  roster,
  growthProfile,
  narrative,
  resolvedStrengths,
  resolvedImprovements,
  personalActionTitles,
  addingMissionKey,
  onSelectMember,
  onGoToPrinciples,
  onAddPersonalMission,
  onAddRecommendedMission,
}) => (
  <div className="space-y-6">
    {/* Unified Conclusion-First Dual-Axis Personal KPI */}
    <KpiCrossDiagnosisPanel
      mode="individual"
      matches={seasonMatches}
      roster={roster}
      memberKey={effectiveKey}
      onSelectMember={onSelectMember}
      onGoToPrinciples={onGoToPrinciples}
      onAddAction={onAddPersonalMission}
      existingActionTitles={personalActionTitles}
    />

    {/* AI Coach Narrative Deep-Dive (Shown ONLY when an AI Coach Report exists) */}
    {narrative.isAiBacked && (
      <section className="rp-card overflow-hidden">
        <div className="px-5 py-4 sm:px-6 border-b border-[#E1E5DC] bg-[#F7F8F5] flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="font-mono text-[11px] font-bold text-[#4D7C0F] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI COACH DEEP-DIVE · 정성 리포트</span>
            </p>
            <h3 className="text-sm font-extrabold text-[#121A14]">
              {player.displayName}님 AI 감독 강점 및 맞춤 처방
            </h3>
          </div>
          {narrative.bannerSummary && (
            <p className="text-xs text-[#2B372E] leading-relaxed w-full pt-1">
              {narrative.bannerSummary}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#E1E5DC]">
          {/* AI Strengths */}
          <div className="divide-y divide-[#E1E5DC]">
            <div className="px-5 py-3 bg-[#ECFCCB]/35">
              <p className="text-xs font-extrabold text-[#3F6212]">이미 빛나는 개인 무기</p>
            </div>
            {resolvedStrengths.map((item, idx) => (
              <div key={item.key} className="p-5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-mono font-bold text-[#8A978C] tabular-nums">
                    0{idx + 1}
                  </span>
                  <span className="text-[#C8D0BF]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#3F6212] font-bold">{item.category}</span>
                  <span className="text-[#C8D0BF]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#5A665C] font-mono tabular-nums">{item.evidence}</span>
                </div>
                <p className="text-xs font-extrabold text-[#121A14]">{item.title}</p>
                <p className="text-xs text-[#5A665C] leading-relaxed">{item.potentialMessage}</p>
                {item.matchExamples && item.matchExamples.length > 0 && (
                  <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                    실제 사례: {item.matchExamples.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* AI Prescriptions */}
          <div className="divide-y divide-[#E1E5DC]">
            <div className="px-5 py-3 bg-[#FFE4E6]/30">
              <p className="text-xs font-extrabold text-[#BE123C]">AI 감독 직설 처방</p>
            </div>
            {resolvedImprovements.map((item, idx) => {
              const alreadyAdded = Boolean(
                item.nextStepAction && personalActionTitles.has(item.nextStepAction.title.trim())
              );
              return (
                <AiPrescriptionRow
                  key={item.key}
                  item={item}
                  index={idx}
                  alreadyAdded={alreadyAdded}
                  isAdding={addingMissionKey === item.key}
                  onAdd={onAddRecommendedMission}
                />
              );
            })}
          </div>
        </div>
      </section>
    )}

    {/* Personal Win vs Loss Table (Full-Width) */}
    <section className="rp-card overflow-hidden">
      <div className="p-5 sm:px-6 border-b border-[#E1E5DC] space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">WIN VS LOSS PATTERN</p>
          <span className="text-xs font-mono font-semibold tabular-nums text-[#5A665C]">
            승리 {growthProfile.winCount}경기 · 패배 {growthProfile.lossCount}경기
          </span>
        </div>
        <h3 className="text-base font-extrabold text-[#121A14]">
          {player.displayName}님의 승리 공식 vs 패배 판 반등 포인트
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E1E5DC] bg-[#F7F8F5] border-b border-[#E1E5DC]">
        <div className="p-4 sm:px-6 space-y-1">
          <p className="text-xs font-extrabold text-[#3F6212]">내가 이길 때 나오는 승리 공식</p>
          <p className="text-xs text-[#121A14] leading-relaxed">{narrative.winFormula}</p>
        </div>
        <div className="p-4 sm:px-6 space-y-1">
          <p className="text-xs font-extrabold text-[#B45309]">패배 판을 승리로 바꿀 성장 열쇠</p>
          <p className="text-xs text-[#121A14] leading-relaxed">{narrative.reboundCue}</p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E1E5DC] text-[#5A665C]">
              <th className="py-2.5 px-5 font-bold">핵심 지표</th>
              <th className="py-2.5 px-3 font-bold text-right">승리 평균</th>
              <th className="py-2.5 px-3 font-bold text-right">패배 평균</th>
              <th className="py-2.5 px-5 font-bold">성장 해석</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E5DC]">
            {growthProfile.winLossRows.map((row) => (
              <tr key={row.label} className="hover:bg-[#F7F8F5]">
                <td className="py-3 px-5 font-bold text-[#121A14] whitespace-nowrap">
                  {row.label}
                </td>
                <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#3F6212] whitespace-nowrap">
                  {row.winValue}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5A665C] whitespace-nowrap">
                  {row.lossValue}
                </td>
                <td className="py-3 px-5 text-[#5A665C] leading-snug">{row.insight}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  </div>
);
