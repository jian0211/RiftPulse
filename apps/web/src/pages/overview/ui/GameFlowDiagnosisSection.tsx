import { AlertTriangle, ArrowRight, CheckCircle2, CircleDot, Layers } from 'lucide-react';
import type React from 'react';
import type { GameFlowStageView, GameFlowViewModel } from '../../../entities/game-flow/index.ts';
import type { TeamCoachingHorizon } from '../../../shared/model/index.ts';
import { flowStatusAccentColor, flowStatusBadgeClass } from './overviewHelpers.ts';

export interface GameFlowDiagnosisSectionProps {
  horizon: TeamCoachingHorizon;
  flowDiagnosis: GameFlowViewModel;
  activeStage: GameFlowStageView | null;
  onSelectStage: (stageId: GameFlowStageView['id']) => void;
  onGoToPrinciples: () => void;
}

function renderStageStatusIcon(status: GameFlowStageView['status']): React.ReactNode {
  if (status === 'good') return <CheckCircle2 className="w-3 h-3" />;
  if (status === 'warn') return <CircleDot className="w-3 h-3" />;
  return <AlertTriangle className="w-3 h-3" />;
}

export const GameFlowDiagnosisSection: React.FC<GameFlowDiagnosisSectionProps> = ({
  horizon,
  flowDiagnosis,
  activeStage,
  onSelectStage,
  onGoToPrinciples,
}) => {
  if (flowDiagnosis.stages.length === 0) return null;

  return (
    <section className="rp-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#E1E5DC]">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#ECFCCB] text-[#4D7C0F] flex items-center justify-center shrink-0 mt-0.5">
            <Layers className="w-4 h-4" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#121A14]">
                경기 흐름별 우리 팀 진단
              </h3>
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F2F4F0] text-[#5A665C] border border-[#E1E5DC]">
                {horizon === 'recent5'
                  ? `최근 ${flowDiagnosis.analyzedCount}경기`
                  : `전체 ${flowDiagnosis.analyzedCount}경기`}
              </span>
            </div>
            <p className="text-xs text-[#5A665C] leading-relaxed">{flowDiagnosis.headline}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums">
            <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212]">
              잘함 {flowDiagnosis.goodCount}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3] text-[#A16207]">
              보통 {flowDiagnosis.warnCount}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C]">
              보완 {flowDiagnosis.weakCount}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToPrinciples}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer whitespace-nowrap"
          >
            <span>평가 기준</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 5 Sequential Stage Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {flowDiagnosis.stages.map((stage) => {
          const isSelected = activeStage?.id === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectStage(stage.id)}
              className={`text-left rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${
                isSelected
                  ? 'bg-white border-[#132118] ring-2 ring-[#84CC16]/35 shadow-sm'
                  : 'bg-[#F7F8F5] border-[#E1E5DC] hover:bg-white hover:border-[#C8D0BF]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-[#5A665C]">
                    0{stage.order} · {stage.phaseLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap shrink-0 ${flowStatusBadgeClass(
                      stage.status
                    )}`}
                  >
                    {renderStageStatusIcon(stage.status)}
                    {stage.statusLabel}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#121A14] leading-snug">{stage.title}</h4>
              </div>

              <div className="pt-2 border-t border-[#E1E5DC] space-y-0.5">
                <p className="text-[11px] text-[#5A665C] truncate">{stage.primaryLabel}</p>
                <p
                  className={`text-lg font-extrabold font-mono tabular-nums tracking-tight leading-tight ${flowStatusAccentColor(
                    stage.status
                  )}`}
                >
                  {stage.primaryValue}
                </p>
                <p className="text-[10px] font-mono tabular-nums text-[#748276] truncate">
                  기준 {stage.targetLabel}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Stage Detail Breakdown */}
      {activeStage && (
        <div className="rp-card-subtle p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#3F6212]">
                  0{activeStage.order}단계 상세
                </span>
                <span className="text-sm font-bold text-[#121A14]">
                  {activeStage.title} ({activeStage.phaseLabel})
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${flowStatusBadgeClass(
                    activeStage.status
                  )}`}
                >
                  {activeStage.statusLabel}
                </span>
              </div>
              <p className="text-xs text-[#2B372E] leading-relaxed">{activeStage.summary}</p>
            </div>
          </div>

          {/* Sub-Metrics Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {activeStage.subMetrics.map((sub) => (
              <div
                key={sub.label}
                className="bg-white rounded-xl border border-[#E1E5DC] px-3.5 py-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-medium text-[#5A665C] truncate">
                    {sub.label}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      sub.met ? 'bg-[#84CC16]' : 'bg-[#E11D48]'
                    }`}
                    title={sub.met ? '기준 충족' : '보완 필요'}
                  />
                </div>
                <p className="text-sm font-extrabold font-mono tabular-nums text-[#121A14]">
                  {sub.value}
                </p>
                <p className="text-[10px] font-mono tabular-nums text-[#748276]">
                  목표 {sub.target}
                </p>
              </div>
            ))}
          </div>

          {/* Win vs Loss Evidence Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#E1E5DC] text-xs">
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span className="text-[#5A665C]">
                승리 판 평균 <strong className="text-[#3F6212]">{activeStage.winAvgDisplay}</strong>
              </span>
              <span className="text-[#5A665C]">
                패배 판 평균{' '}
                <strong className="text-[#BE123C]">{activeStage.lossAvgDisplay}</strong>
              </span>
            </div>
            {activeStage.metWinRate !== null && activeStage.missWinRate !== null && (
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-bold">
                  기준 충족 시 승률 {activeStage.metWinRate}% ({activeStage.metSample})
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] font-bold">
                  미달 시 {activeStage.missWinRate}% ({activeStage.missSample})
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
