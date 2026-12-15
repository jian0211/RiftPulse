import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Flame,
  ShieldAlert,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import type React from 'react';
import {
  type DraftPlaybookItem,
  type MatchCompEarlyAnalysis,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';

interface DraftPlaybookAndWhatIfSectionProps {
  analysis: MatchCompEarlyAnalysis;
  ddragonVersion: string;
}

function executionBadge(status: DraftPlaybookItem['executionStatus']) {
  if (status === 'executed') {
    return {
      label: '실행됨',
      cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
      Icon: CheckCircle2,
    };
  }
  if (status === 'partial') {
    return {
      label: '부분 실행',
      cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
      Icon: AlertTriangle,
    };
  }
  return {
    label: '어긋남',
    cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    Icon: XCircle,
  };
}

export const DraftPlaybookAndWhatIfSection: React.FC<DraftPlaybookAndWhatIfSectionProps> = ({
  analysis,
  ddragonVersion,
}) => {
  return (
    <>
      {/* 3. WIN CONDITION PLAYBOOK */}
      <section className="rp-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#4D7C0F]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
              이 조합으로 했어야만 한 플레이 vs 실제 경기 대조
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#5A665C]">WIN CONDITION PLAYBOOK</span>
        </div>

        {analysis.actualVsPlanReview && (
          <p className="text-xs text-[#2B372E] bg-[#ECFCCB]/50 border border-[#BEF264] rounded-2xl px-4 py-3 leading-relaxed">
            <strong className="text-[#3F6212]">총평 (플랜 vs 실제): </strong>
            {analysis.actualVsPlanReview}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Must-Do */}
          <div className="lg:col-span-7 space-y-2.5">
            <p className="text-xs font-bold text-[#3F6212] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              반드시 했어야만 한 플레이 (Must-Do)
            </p>
            {(analysis.mustDoPlays || []).map((item, idx) => {
              const badge = executionBadge(item.executionStatus);
              const BadgeIcon = badge.Icon;
              return (
                <div
                  key={`mustdo-${item.title}`}
                  className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#121A14]">
                      <span className="font-mono text-[#4D7C0F] mr-1.5">0{idx + 1}</span>
                      {item.title}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${badge.cls}`}
                    >
                      <BadgeIcon className="w-3 h-3" />
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#3C4A3F] leading-relaxed">{item.detail}</p>
                  <p className="text-[11px] text-[#5A665C] pt-1 border-t border-[#E1E5DC]/80">
                    <strong className="text-[#121A14]">실제 경기: </strong>
                    {item.actualEvidence}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Must-Avoid */}
          <div className="lg:col-span-5 space-y-2.5">
            <p className="text-xs font-bold text-[#BE123C] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              절대 피했어야 할 플레이 (Must-Avoid)
            </p>
            {(analysis.mustAvoidPlays || []).map((item) => {
              const badge = executionBadge(item.executionStatus);
              const BadgeIcon = badge.Icon;
              return (
                <div
                  key={`avoid-${item.title}`}
                  className="bg-rose-50/45 border border-rose-200/80 rounded-2xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#121A14]">{item.title}</p>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${badge.cls}`}
                    >
                      <BadgeIcon className="w-3 h-3" />
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#3C4A3F] leading-relaxed">{item.detail}</p>
                  <p className="text-[11px] text-[#5A665C] pt-1 border-t border-rose-200/60">
                    <strong className="text-[#BE123C]">실제 경기: </strong>
                    {item.actualEvidence}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Early 1~14m Game Plan Mini Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-2 border-t border-[#E1E5DC]">
          <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
            <p className="text-[11px] font-bold text-[#3F6212]">정글 첫 동선 설계</p>
            <p className="text-xs text-[#2B372E] leading-relaxed">{analysis.junglePathingPlan}</p>
          </div>
          <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
            <p className="text-[11px] font-bold text-[#3F6212]">강사이드 투자 목표</p>
            <p className="text-xs text-[#2B372E] leading-relaxed">{analysis.strongSideTarget}</p>
          </div>
          <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
            <p className="text-[11px] font-bold text-[#5A665C]">약사이드 생존 플랜</p>
            <p className="text-xs text-[#2B372E] leading-relaxed">
              {analysis.weakSideSurvivalPlan}
            </p>
          </div>
          <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
            <p className="text-[11px] font-bold text-[#121A14]">첫 용(5분) vs 첫 유충(6분)</p>
            <p className="text-xs text-[#2B372E] leading-relaxed">{analysis.firstObjectivePlan}</p>
          </div>
        </div>
      </section>

      {/* 4. WHAT-IF ALTERNATIVE PICKS */}
      {(analysis.whatIfAlternatives?.length || 0) > 0 && (
        <section className="rp-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#4D7C0F]" />
              <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                더 좋았을 법한 조합 (What-If 대안 픽 시뮬레이션)
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#5A665C]">
              팀원 실제 챔피언 풀 &amp; 상대 조합 기준
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {(analysis.whatIfAlternatives || []).map((alt, idx) => (
              <div
                key={`whatif-${alt.role}-${alt.suggestedChampion}`}
                className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                      {ROLE_LABELS[alt.role]} 교체안 #{idx + 1}
                    </span>
                    <span className="text-[10px] font-mono text-[#5A665C]">BEFORE → AFTER</span>
                  </div>

                  <div className="flex items-center justify-center gap-3 py-2 bg-white rounded-2xl border border-[#E1E5DC]">
                    <div className="flex flex-col items-center gap-1">
                      <ChampionAvatar
                        championName={alt.originalChampion}
                        ddragonVersion={ddragonVersion}
                        size="md"
                        tone="neutral"
                        className="opacity-70"
                      />
                      <span className="text-[10px] font-medium text-[#5A665C]">
                        {alt.originalChampion}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#4D7C0F]" />
                    <div className="flex flex-col items-center gap-1">
                      <ChampionAvatar
                        championName={alt.suggestedChampion}
                        ddragonVersion={ddragonVersion}
                        size="md"
                        tone="ally"
                      />
                      <span className="text-[11px] font-extrabold text-[#3F6212]">
                        {alt.suggestedChampion}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#2B372E] leading-relaxed">{alt.reason}</p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#E1E5DC]">
                  <p className="text-[11px] font-bold text-[#3F6212]">
                    기대 효과:{' '}
                    <span className="font-medium text-[#121A14]">{alt.impactSummary}</span>
                  </p>
                  {alt.rosterFitNote && (
                    <p className="text-[11px] text-[#5A665C] bg-[#ECFCCB]/60 rounded-xl px-2.5 py-1">
                      팀원 풀 적합도: {alt.rosterFitNote}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {analysis.synergyPairs && analysis.synergyPairs.length > 0 && (
            <div className="pt-3 border-t border-[#E1E5DC] grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.synergyPairs.map((sp) => (
                <div
                  key={`syn-${sp.pairLabel}`}
                  className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3.5 py-2.5 flex items-center gap-3"
                >
                  <div className="flex -space-x-2 shrink-0">
                    {sp.champions.slice(0, 3).map((ch) => (
                      <ChampionAvatar
                        key={`syn-c-${sp.pairLabel}-${ch}`}
                        championName={ch}
                        ddragonVersion={ddragonVersion}
                        size="sm"
                        tone="ally"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#121A14]">{sp.pairLabel}</p>
                    <p className="text-[11px] text-[#5A665C] leading-snug">{sp.note}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
};
