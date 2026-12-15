import { ArrowRight } from 'lucide-react';
import type React from 'react';
import type { GameFlowStageView, GameFlowViewModel } from '../../../entities/game-flow/index.ts';
import type { MatchTab } from '../../../shared/config/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  RosterMember,
  TeamCoachingBriefing,
  TeamCoachingHorizon,
  TeamMatchSnapshot,
} from '../../../shared/model/index.ts';
import { OverviewAiCoachAnchor } from './OverviewAiCoachAnchor.tsx';
import { OverviewRecentMatchStrip } from './OverviewRecentMatchStrip.tsx';
import { flowStatusAccentColor, flowStatusBadgeClass } from './overviewHelpers.ts';

export interface OverviewControlTowerProps {
  horizon: TeamCoachingHorizon;
  onChangeHorizon: (horizon: TeamCoachingHorizon) => void;
  briefing: TeamCoachingBriefing;
  flowDiagnosis: GameFlowViewModel;
  visibleStripMatches: TeamMatchSnapshot[];
  latestMatchId: string;
  roster: RosterMember[];
  isAiBacked: boolean;
  aiReportMatchCount: number | null;
  growthDirectionTag: string;
  bannerTitle: string;
  bannerSummary: string;
  generatingAiReport: boolean;
  onSelectStage: (stageId: GameFlowStageView['id']) => void;
  onInspectMatch: (matchId: string, tab?: MatchTab) => void;
  onSelectMember: (memberKey: string) => void;
  onGoToTrends: () => void;
  onGoToCoach: () => void;
  onRefreshAiReport: () => Promise<void>;
}

function getStrongestStageHeading(status: GameFlowStageView['status']): string {
  if (status === 'good') return '가장 잘하는 단계';
  if (status === 'warn') return '상대적 안정 단계';
  return '상대적 양호 단계 (전반 보완)';
}

export const OverviewControlTower: React.FC<OverviewControlTowerProps> = ({
  horizon,
  onChangeHorizon,
  briefing,
  flowDiagnosis,
  visibleStripMatches,
  latestMatchId,
  roster,
  isAiBacked,
  aiReportMatchCount,
  growthDirectionTag,
  bannerTitle,
  bannerSummary,
  generatingAiReport,
  onSelectStage,
  onInspectMatch,
  onSelectMember,
  onGoToTrends,
  onGoToCoach,
  onRefreshAiReport,
}) => {
  const winRingCircumference = 2 * Math.PI * 16;
  const winRingDash = (Math.max(0, Math.min(100, briefing.winRate)) / 100) * winRingCircumference;
  const pillarThreePlusRate = briefing.fourPillarThreePlusRate ?? 0;
  const strongestStage = flowDiagnosis.strongestStage;
  const weakestStage = flowDiagnosis.weakestStage;
  const showDeltaFromAll =
    horizon === 'recent5' && briefing.totalFlexMatchCount > briefing.analyzedMatchCount;

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* Left 8 Cols: Horizon Controls + 3 Pulse KPIs + Recent 5 Match Strip */}
      <div className="xl:col-span-8 rp-card p-5 sm:p-6 flex flex-col justify-between gap-5">
        {/* Top Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold tracking-wide px-2.5 py-1 rounded-full bg-[#ECFCCB] text-[#3F6212]">
              TEAM TELEMETRY · DUAL-AXIS KPI
            </span>
            <span className="text-xs font-mono tabular-nums text-[#5A665C]">
              {horizon === 'recent5'
                ? `최근 ${briefing.analyzedMatchCount}경기 기준`
                : `누적 ${briefing.analyzedMatchCount}경기 기준`}
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-full bg-[#F2F4F0] border border-[#E1E5DC]">
            <button
              type="button"
              onClick={() => onChangeHorizon('recent5')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                horizon === 'recent5'
                  ? 'bg-[#132118] text-[#F7FAF7] shadow-xs'
                  : 'text-[#5A665C] hover:text-[#121A14]'
              }`}
            >
              최근 5경기
            </button>
            <button
              type="button"
              onClick={() => onChangeHorizon('all')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                horizon === 'all'
                  ? 'bg-[#132118] text-[#F7FAF7] shadow-xs'
                  : 'text-[#5A665C] hover:text-[#121A14]'
              }`}
            >
              전체 ({briefing.totalFlexMatchCount}판)
            </button>
          </div>
        </div>

        {/* 3 Pulse KPIs: Win Rate & 4-Pillar Fulfillment + Strongest / Weakest Game-Flow Stage */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* KPI 01: Win Rate & 4-Pillar 3+ Fulfillment Rate */}
          <div className="rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#C8D0BF] transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-[#5A665C]">
                  <span className="font-mono text-[11px] text-[#4D7C0F] mr-1.5">01</span>
                  {horizon === 'recent5' ? '최근 성적 · 4대 기둥' : '누적 성적 · 4대 기둥'}
                </p>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl sm:text-[28px] font-extrabold text-[#121A14] font-mono tabular-nums tracking-tight leading-none">
                    {briefing.winRate}%
                  </span>
                  <span className="text-xs font-mono font-semibold tabular-nums text-[#5A665C]">
                    {briefing.wins}승 {briefing.losses}패
                  </span>
                </div>
              </div>
              <svg
                width="42"
                height="42"
                viewBox="0 0 42 42"
                className="shrink-0"
                aria-hidden="true"
              >
                <circle cx="21" cy="21" r="16" fill="none" stroke="#E1E5DC" strokeWidth="4.5" />
                <circle
                  cx="21"
                  cy="21"
                  r="16"
                  fill="none"
                  stroke={briefing.winRate >= 50 ? '#84CC16' : '#E11D48'}
                  strokeWidth="4.5"
                  strokeDasharray={`${winRingDash} ${winRingCircumference}`}
                  strokeLinecap="round"
                  transform="rotate(-90 21 21)"
                />
              </svg>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
              <span className="text-[#5A665C] font-mono tabular-nums truncate">
                기둥 3개↑{' '}
                <strong className={pillarThreePlusRate >= 50 ? 'text-[#3F6212]' : 'text-[#BE123C]'}>
                  {pillarThreePlusRate}%
                </strong>
                {showDeltaFromAll
                  ? ` · 전체比 ${formatSigned(briefing.winRateDeltaFromAll, 1)}%p`
                  : ''}
              </span>
              <button
                type="button"
                onClick={onGoToTrends}
                className="inline-flex items-center gap-1 text-[#4D7C0F] hover:text-[#365314] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>트렌드</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* KPI 02: Strongest Game-Flow Stage */}
          {strongestStage && (
            <button
              type="button"
              onClick={() => onSelectStage(strongestStage.id)}
              className="text-left rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#BEF264] transition-colors cursor-pointer"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#5A665C]">
                  <span
                    className={`font-mono text-[11px] mr-1.5 ${flowStatusAccentColor(
                      strongestStage.status
                    )}`}
                  >
                    02
                  </span>
                  {getStrongestStageHeading(strongestStage.status)}
                </p>
                <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                  {strongestStage.title}
                </p>
                <p
                  className={`text-xs font-mono tabular-nums font-bold ${flowStatusAccentColor(
                    strongestStage.status
                  )}`}
                >
                  {strongestStage.primaryLabel} {strongestStage.primaryValue}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                <span className="text-[#5A665C] truncate">
                  0{strongestStage.order} · {strongestStage.phaseLabel}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${flowStatusBadgeClass(
                    strongestStage.status
                  )}`}
                >
                  {strongestStage.statusLabel}
                </span>
              </div>
            </button>
          )}

          {/* KPI 03: Weakest Game-Flow Stage */}
          {weakestStage && (
            <button
              type="button"
              onClick={() => onSelectStage(weakestStage.id)}
              className="text-left rp-card-subtle p-4 flex flex-col justify-between gap-3 hover:border-[#FECDD3] transition-colors cursor-pointer"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#5A665C]">
                  <span
                    className={`font-mono text-[11px] mr-1.5 ${flowStatusAccentColor(
                      weakestStage.status
                    )}`}
                  >
                    03
                  </span>
                  {weakestStage.status === 'good'
                    ? '다음으로 다듬을 단계'
                    : '가장 보완이 필요한 단계'}
                </p>
                <p className="text-lg font-extrabold text-[#121A14] leading-tight">
                  {weakestStage.title}
                </p>
                <p
                  className={`text-xs font-mono tabular-nums font-bold ${flowStatusAccentColor(
                    weakestStage.status
                  )}`}
                >
                  {weakestStage.primaryLabel} {weakestStage.primaryValue}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-xs">
                <span className="text-[#5A665C] truncate">
                  0{weakestStage.order} · {weakestStage.phaseLabel}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${flowStatusBadgeClass(
                    weakestStage.status
                  )}`}
                >
                  {weakestStage.statusLabel}
                </span>
              </div>
            </button>
          )}
        </div>

        <OverviewRecentMatchStrip
          visibleStripMatches={visibleStripMatches}
          latestMatchId={latestMatchId}
          roster={roster}
          onInspectMatch={onInspectMatch}
          onSelectMember={onSelectMember}
        />
      </div>

      {/* Right 4 Cols: HIGH-CONTRAST DEEP FOREST INK AI COACH ANCHOR CARD */}
      <OverviewAiCoachAnchor
        isAiBacked={isAiBacked}
        aiReportMatchCount={aiReportMatchCount}
        growthDirectionTag={growthDirectionTag}
        bannerTitle={bannerTitle}
        bannerSummary={bannerSummary}
        generatingAiReport={generatingAiReport}
        onGoToCoach={onGoToCoach}
        onRefreshAiReport={onRefreshAiReport}
      />
    </section>
  );
};
