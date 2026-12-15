import { RefreshCw, Sparkles } from 'lucide-react';
import type React from 'react';
import type { DraftXRayComparison } from '../../../entities/champion-archetype/index.ts';
import { IS_STATIC_MODE } from '../../../shared/api/index.ts';
import type { MatchCompEarlyAnalysis } from '../../../shared/model/index.ts';

interface DraftStudioHeaderProps {
  isAllyBlue: boolean;
  analysis: MatchCompEarlyAnalysis | null;
  hasV2Story: boolean;
  xray: DraftXRayComparison;
  generating: boolean;
  loadingCached: boolean;
  onGenerate: (force: boolean) => void;
}

export const DraftStudioHeader: React.FC<DraftStudioHeaderProps> = ({
  isAllyBlue,
  analysis,
  hasV2Story,
  xray,
  generating,
  loadingCached,
  onGenerate,
}) => {
  const showDraftScore =
    hasV2Story &&
    typeof analysis?.draftScoreAlly === 'number' &&
    typeof analysis?.draftScoreEnemy === 'number';
  const genButtonLabel = generating
    ? 'AI 밴픽 분석 중...'
    : hasV2Story
      ? 'AI 스토리 재분석'
      : 'AI 밴픽 스토리 · What-If 생성';
  const sideBadgeCls = isAllyBlue
    ? 'bg-sky-50 text-sky-700 border-sky-200'
    : 'bg-rose-50 text-rose-700 border-rose-200';
  const sideLabel = isAllyBlue ? '블루 진영 (선픽 · B1)' : '레드 진영 (후픽 · R5 카운터)';
  const fallbackTitle = `${xray.ally.identity.primaryStyle} vs ${xray.enemy?.identity.primaryStyle || '상대 조합'} 밴픽 복기`;

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 text-[11px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
            LCK DRAFT STUDIO
          </span>
          <span
            className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${sideBadgeCls}`}
          >
            우리 팀: {sideLabel}
          </span>
          {analysis?.draftVerdictBadge && (
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]">
              {analysis.draftVerdictBadge}
            </span>
          )}
          {!hasV2Story && (
            <span className="px-2.5 py-0.5 text-[10px] font-medium rounded-full bg-[#F7F8F5] text-[#5A665C] border border-[#E1E5DC]">
              진영·상성 기반 기본 복기 모드
            </span>
          )}
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-[#121A14] tracking-tight">
          {analysis?.headline || fallbackTitle}
        </h3>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {showDraftScore && analysis && (
          <div className="px-3 py-1.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] text-xs font-mono tabular-nums flex items-center gap-2">
            <span className="text-[#3F6212] font-extrabold">우리 {analysis.draftScoreAlly}</span>
            <span className="text-[#8A978C]">vs</span>
            <span className="text-[#BE123C] font-extrabold">상대 {analysis.draftScoreEnemy}</span>
          </div>
        )}

        {!IS_STATIC_MODE && (
          <button
            type="button"
            disabled={generating || loadingCached}
            onClick={() => onGenerate(hasV2Story)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[#132118] text-[#F7FAF7] hover:bg-[#1E3326] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {generating ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#84CC16]" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#84CC16]" />
            )}
            <span>{genButtonLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
