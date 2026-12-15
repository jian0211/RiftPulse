import { RefreshCw } from 'lucide-react';
import type React from 'react';
import {
  formatClock,
  type StoryChapterBinding,
  type VisionAnalysisDataset,
  type VisionIntentId,
} from '../../../entities/vision-replay/index.ts';
import { IS_STATIC_MODE } from '../../../shared/api/index.ts';

interface StoryStageHeaderProps {
  dataset: VisionAnalysisDataset;
  chapters: StoryChapterBinding[];
  activeChapter: StoryChapterBinding | null;
  currentTimeSec: number;
  loadingTimeline: boolean;
  isFullTimelineMode: boolean;
  hasRichBeatTelemetry: boolean;
  upgrading: boolean;
  upgradeError: string | null;
  onToggleManualIntent: (id: VisionIntentId) => void;
  onUpgradeTimeline: () => void;
  onJumpToStart: () => void;
  onJumpToPhaseShift: () => void;
  onSelectChapter: (chapter: StoryChapterBinding, mode?: 'event' | 'cause') => void;
}

function getChapterDotColor(tone: StoryChapterBinding['beat']['tone']): string {
  if (tone === 'lime') return 'bg-[#84CC16]';
  if (tone === 'warn') return 'bg-[#F59E0B]';
  return 'bg-[#FB7185]';
}

export const StoryStageHeader: React.FC<StoryStageHeaderProps> = ({
  dataset,
  chapters,
  activeChapter,
  currentTimeSec,
  loadingTimeline,
  isFullTimelineMode,
  hasRichBeatTelemetry,
  upgrading,
  upgradeError,
  onToggleManualIntent,
  onUpgradeTimeline,
  onJumpToStart,
  onJumpToPhaseShift,
  onSelectChapter,
}) => {
  const intentGaugeList = [
    {
      id: 'border' as const,
      label: '국경선',
      score: dataset.intentScores.border.score,
      barColor: '#84CC16',
    },
    {
      id: 'darkness' as const,
      label: '어둠',
      score: dataset.intentScores.darkness.score,
      barColor: '#C084FC',
    },
    {
      id: 'preview' as const,
      label: '예고편',
      score: dataset.intentScores.preview.score,
      barColor: '#F59E0B',
    },
  ];

  const modeLabel = loadingTimeline
    ? '불러오는 중'
    : isFullTimelineMode
      ? '정밀 타임라인'
      : '요약 모드';

  return (
    <>
      {/* 1. Compact Executive Strip: 1-Line Core Diagnosis + 3 Vision Intent Bars */}
      <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-[#F2F7F3] tracking-tight">
              시간순 스토리 · 시야 복기
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-[#9EB3A4]">
              14:30{' '}
              <strong
                className={
                  dataset.phaseShift.pre15GoldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                }
              >
                {dataset.phaseShift.pre15GoldDiff >= 0 ? '+' : ''}
                {dataset.phaseShift.pre15GoldDiff.toLocaleString()}G
              </strong>
              {' → 종료 '}
              <strong
                className={
                  dataset.phaseShift.post15EndGoldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                }
              >
                {dataset.phaseShift.post15EndGoldDiff >= 0 ? '+' : ''}
                {dataset.phaseShift.post15EndGoldDiff.toLocaleString()}G
              </strong>
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#7D9484]">
              · {modeLabel}
              {dataset.blindSpots.length > 0 ? ` · 공백기 ${dataset.blindSpots.length}회` : ''}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:grid grid-cols-3 gap-3 w-[270px]">
              {intentGaugeList.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onToggleManualIntent(g.id)}
                  className="text-left space-y-1 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#9EB3A4] group-hover:text-[#F2F7F3]">{g.label}</span>
                    <span className="font-bold text-[#F2F7F3]">{g.score}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#0B140E] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${g.score}%`, backgroundColor: g.barColor }}
                    />
                  </div>
                </button>
              ))}
            </div>

            {!hasRichBeatTelemetry && !IS_STATIC_MODE && (
              <button
                type="button"
                disabled={upgrading}
                onClick={onUpgradeTimeline}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A2B20] hover:bg-[#22382A] border border-[#355541] text-[11px] font-semibold text-[#D7E4DA] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${upgrading ? 'animate-spin' : ''}`} />
                <span>{upgrading ? '재분석 중' : '정밀 업그레이드'}</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#CBD8CF] leading-snug pt-2 border-t border-[#213629]">
          <span className="text-[#FDA4AF] font-bold mr-1.5">핵심 진단</span>
          {dataset.intentScores.headlineDiagnosis}
        </p>

        {upgradeError && <p className="text-xs text-[#FDA4AF]">{upgradeError}</p>}
      </div>

      {/* 2. Restored Key Turning Points Timeline Grid */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-[#F2F7F3]">
              핵심 전환점 타임라인 ({chapters.length}개)
            </span>
            <span className="text-[11px] text-[#7D9484]">클릭 시 해당 시점으로 이동</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onJumpToStart}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                currentTimeSec < 15 && !activeChapter
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                  : 'bg-[#132118] text-[#CBD8CF] border-[#263D2E] hover:border-[#84CC16]/60'
              }`}
            >
              00:00 시작
            </button>
            <button
              type="button"
              onClick={onJumpToPhaseShift}
              className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-[#17291B] text-[#BEF264] border border-[#84CC16]/45 hover:bg-[#1F3824] transition-colors cursor-pointer"
            >
              ⚡ {formatClock(dataset.phaseShift.timestampSec)} 전환점
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {chapters.map((ch) => {
            const isCurrent = activeChapter?.beat.id === ch.beat.id;
            return (
              <button
                key={ch.beat.id}
                type="button"
                onClick={() => onSelectChapter(ch, 'event')}
                className={`text-left rounded-xl px-3 py-2 border transition-colors cursor-pointer space-y-1 ${
                  isCurrent
                    ? 'bg-[#1B331F] border-[#84CC16] shadow-sm'
                    : 'bg-[#132118] border-[#263D2E] hover:border-[#4B6353]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#BEF264]">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${getChapterDotColor(ch.beat.tone)}`}
                    />
                    {String(ch.index + 1).padStart(2, '0')} · {ch.beat.clock}
                  </span>
                  <span className="text-[10px] text-[#8EA495] truncate">{ch.beat.badge}</span>
                </div>
                <p className="text-xs font-bold text-[#F2F7F3] leading-snug line-clamp-1">
                  {ch.beat.title}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
