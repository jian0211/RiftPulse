import { ChevronLeft, ChevronRight, Compass, Pause, Play } from 'lucide-react';
import type React from 'react';
import type { DraftStoryStep } from '../../../shared/model/index.ts';

interface DraftStoryStepViewerProps {
  storySteps: DraftStoryStep[];
  activeStepIdx: number;
  activeStep: DraftStoryStep | undefined;
  autoPlaying: boolean;
  onSelectStep: (idx: number) => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onToggleAutoPlay: () => void;
}

export const DraftStoryStepViewer: React.FC<DraftStoryStepViewerProps> = ({
  storySteps,
  activeStepIdx,
  activeStep,
  autoPlaying,
  onSelectStep,
  onPrevStep,
  onNextStep,
  onToggleAutoPlay,
}) => (
  <div className="lg:col-span-6 flex flex-col justify-between bg-[#132118] text-[#F7FAF7] rounded-3xl p-5 space-y-4">
    <div className="flex flex-wrap items-center gap-1.5">
      {storySteps.map((st, idx) => (
        <button
          key={`step-pill-${st.stepNumber}-${st.phaseLabel}`}
          type="button"
          onClick={() => onSelectStep(idx)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-all cursor-pointer ${
            idx === activeStepIdx
              ? 'bg-[#84CC16] text-[#132118]'
              : 'bg-white/10 text-[#C5D1C7] hover:bg-white/20'
          }`}
        >
          0{idx + 1} {st.phaseLabel}
        </button>
      ))}
    </div>

    {activeStep && (
      <div className="space-y-3 my-auto">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-white/15 text-[#BEF264]">
            {activeStep.turnTag}
          </span>
          <span className="text-[11px] text-[#9FB0A2] font-medium">
            STEP {activeStepIdx + 1} / {storySteps.length}
          </span>
        </div>
        <h4 className="text-base sm:text-lg font-extrabold leading-snug text-white">
          {activeStep.headline}
        </h4>
        <p className="text-xs sm:text-[13px] text-[#DCE5DD] leading-relaxed">
          {activeStep.narrative}
        </p>
        {activeStep.tacticalNote && (
          <div className="rounded-2xl bg-white/8 border border-white/12 px-3.5 py-2.5 flex items-start gap-2">
            <Compass className="w-4 h-4 text-[#84CC16] shrink-0 mt-0.5" />
            <p className="text-[11px] sm:text-xs text-[#E8F0E9] leading-relaxed">
              <strong className="text-[#BEF264]">코치 포인트: </strong>
              {activeStep.tacticalNote}
            </p>
          </div>
        )}
      </div>
    )}

    <div className="flex items-center justify-between pt-2 border-t border-white/10">
      <button
        type="button"
        disabled={activeStepIdx <= 0}
        onClick={onPrevStep}
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        이전 턴
      </button>
      <button
        type="button"
        onClick={onToggleAutoPlay}
        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-[#84CC16] text-[#132118] hover:bg-[#A3E635] cursor-pointer"
      >
        {autoPlaying ? (
          <>
            <Pause className="w-3.5 h-3.5" />
            일시정지
          </>
        ) : (
          <>
            <Play className="w-3.5 h-3.5" />
            자동 중계
          </>
        )}
      </button>
      <button
        type="button"
        disabled={activeStepIdx >= storySteps.length - 1}
        onClick={onNextStep}
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
      >
        다음 턴
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);
