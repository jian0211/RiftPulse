import { Ban } from 'lucide-react';
import type React from 'react';
import type { DraftXRayComparison } from '../../../entities/champion-archetype/index.ts';
import {
  type DraftBanSlot,
  type DraftStoryStep,
  type MatchCompEarlyAnalysis,
  ROLE_LABELS,
  type Role,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { DraftStoryStepViewer } from './DraftStoryStepViewer.tsx';
import { DraftStudioHeader } from './DraftStudioHeader.tsx';
import { normalizeChampKey } from './draftFallbackSteps.ts';

export interface DraftSideSlot {
  role: Role;
  championName: string;
  subLabel: string;
  isAlly: boolean;
}

interface DraftStudioSectionProps {
  isAllyBlue: boolean;
  analysis: MatchCompEarlyAnalysis | null;
  hasV2Story: boolean;
  xray: DraftXRayComparison;
  generating: boolean;
  loadingCached: boolean;
  errorMsg: string | null;
  blueBans: DraftBanSlot[];
  redBans: DraftBanSlot[];
  blueSlots: DraftSideSlot[];
  redSlots: DraftSideSlot[];
  storySteps: DraftStoryStep[];
  activeStepIdx: number;
  activeStep: DraftStoryStep | undefined;
  highlightedSet: Set<string>;
  autoPlaying: boolean;
  ddragonVersion: string;
  onGenerate: (force: boolean) => void;
  onSelectStep: (idx: number) => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onToggleAutoPlay: () => void;
}

function getSlotHighlightClass(isHi: boolean, isAlly: boolean, side: 'blue' | 'red'): string {
  if (!isHi) return 'bg-[#F7F8F5] border-[#E1E5DC]';
  if (isAlly) return 'bg-[#ECFCCB] border-[#84CC16] shadow-xs scale-[1.02]';
  return side === 'blue'
    ? 'bg-sky-50 border-sky-400 shadow-xs scale-[1.02]'
    : 'bg-rose-50 border-rose-400 shadow-xs scale-[1.02]';
}

const DraftBanList: React.FC<{
  bans: DraftBanSlot[];
  side: 'blue' | 'red';
  highlightedSet: Set<string>;
  loadingCached: boolean;
  ddragonVersion: string;
}> = ({ bans, side, highlightedSet, loadingCached, ddragonVersion }) => {
  if (bans.length === 0) {
    return (
      <span className="text-[11px] text-[#8A978C]">
        {loadingCached ? '불러오는 중...' : '밴 기록 미수집'}
      </span>
    );
  }
  const hiRing = side === 'blue' ? 'ring-[#84CC16]' : 'ring-rose-500';
  return (
    <>
      {bans.map((b) => {
        const isHi = highlightedSet.has(normalizeChampKey(b.championName));
        return (
          <div
            key={`${side}ban-${b.championId}-${b.pickTurn}`}
            className={`relative rounded-xl transition-transform ${
              isHi ? `scale-110 ring-2 ${hiRing}` : 'opacity-80'
            }`}
          >
            <ChampionAvatar
              championName={b.championName}
              ddragonVersion={ddragonVersion}
              size="sm"
              tone="neutral"
              className="grayscale-[55%]"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="w-7 h-[2px] bg-rose-600/85 rotate-[-45deg] rounded-full" />
            </span>
          </div>
        );
      })}
    </>
  );
};

const DraftSideColumn: React.FC<{
  side: 'blue' | 'red';
  isAllySide: boolean;
  slots: DraftSideSlot[];
  highlightedSet: Set<string>;
  ddragonVersion: string;
}> = ({ side, isAllySide, slots, highlightedSet, ddragonVersion }) => {
  const isBlue = side === 'blue';
  return (
    <div className="lg:col-span-3 space-y-2">
      <div className="flex items-center justify-between px-1">
        {isBlue ? (
          <>
            <span className="text-[11px] font-mono font-bold text-sky-700">
              BLUE SIDE {isAllySide ? '· OUR TEAM' : '· ENEMY'}
            </span>
            <span className="text-[10px] font-mono text-[#8A978C]">선픽 진영</span>
          </>
        ) : (
          <>
            <span className="text-[10px] font-mono text-[#8A978C]">후픽 카운터</span>
            <span className="text-[11px] font-mono font-bold text-rose-700">
              {isAllySide ? 'OUR TEAM · ' : 'ENEMY · '}RED SIDE
            </span>
          </>
        )}
      </div>
      <div className="space-y-1.5">
        {slots.map((slot) => {
          const isHi = highlightedSet.has(normalizeChampKey(slot.championName));
          return (
            <div
              key={`${side}-${slot.role}`}
              className={`flex items-center gap-2.5 p-2 rounded-2xl border transition-all ${getSlotHighlightClass(
                isHi,
                slot.isAlly,
                side
              )}`}
            >
              {isBlue ? (
                <>
                  <ChampionAvatar
                    championName={slot.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone={slot.isAlly ? 'ally' : 'enemy'}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#121A14] truncate">{slot.championName}</p>
                    <p className="text-[10px] text-[#5A665C] truncate">
                      {ROLE_LABELS[slot.role]} · {slot.subLabel}
                    </p>
                  </div>
                  {isHi && (
                    <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                      FOCUS
                    </span>
                  )}
                </>
              ) : (
                <>
                  {isHi && (
                    <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-full bg-rose-600 text-white">
                      FOCUS
                    </span>
                  )}
                  <div className="min-w-0 flex-1 text-right">
                    <p className="text-xs font-bold text-[#121A14] truncate">{slot.championName}</p>
                    <p className="text-[10px] text-[#5A665C] truncate">
                      {slot.subLabel} · {ROLE_LABELS[slot.role]}
                    </p>
                  </div>
                  <ChampionAvatar
                    championName={slot.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone={slot.isAlly ? 'ally' : 'enemy'}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const DraftStudioSection: React.FC<DraftStudioSectionProps> = ({
  isAllyBlue,
  analysis,
  hasV2Story,
  xray,
  generating,
  loadingCached,
  errorMsg,
  blueBans,
  redBans,
  blueSlots,
  redSlots,
  storySteps,
  activeStepIdx,
  activeStep,
  highlightedSet,
  autoPlaying,
  ddragonVersion,
  onGenerate,
  onSelectStep,
  onPrevStep,
  onNextStep,
  onToggleAutoPlay,
}) => {
  return (
    <section className="rp-card p-5 sm:p-6 space-y-5">
      <DraftStudioHeader
        isAllyBlue={isAllyBlue}
        analysis={analysis}
        hasV2Story={hasV2Story}
        xray={xray}
        generating={generating}
        loadingCached={loadingCached}
        onGenerate={onGenerate}
      />

      {errorMsg && (
        <div className="px-4 py-2.5 rounded-2xl bg-[#FFE4E6] border border-[#FECDD3] text-xs text-[#BE123C] font-medium">
          {errorMsg}
        </div>
      )}

      {/* 10-Ban Strip */}
      <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono font-bold text-sky-700 flex items-center gap-1">
            <Ban className="w-3.5 h-3.5" />
            BLUE BANS {isAllyBlue ? '(우리)' : '(상대)'}
          </span>
          <div className="flex items-center gap-1.5">
            <DraftBanList
              bans={blueBans}
              side="blue"
              highlightedSet={highlightedSet}
              loadingCached={loadingCached}
              ddragonVersion={ddragonVersion}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <DraftBanList
              bans={redBans}
              side="red"
              highlightedSet={highlightedSet}
              loadingCached={loadingCached}
              ddragonVersion={ddragonVersion}
            />
          </div>
          <span className="text-[11px] font-mono font-bold text-rose-700 flex items-center gap-1">
            RED BANS {!isAllyBlue ? '(우리)' : '(상대)'}
            <Ban className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>

      {/* 3-Column LCK Draft Board */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <DraftSideColumn
          side="blue"
          isAllySide={isAllyBlue}
          slots={blueSlots}
          highlightedSet={highlightedSet}
          ddragonVersion={ddragonVersion}
        />

        <DraftStoryStepViewer
          storySteps={storySteps}
          activeStepIdx={activeStepIdx}
          activeStep={activeStep}
          autoPlaying={autoPlaying}
          onSelectStep={onSelectStep}
          onPrevStep={onPrevStep}
          onNextStep={onNextStep}
          onToggleAutoPlay={onToggleAutoPlay}
        />

        <DraftSideColumn
          side="red"
          isAllySide={!isAllyBlue}
          slots={redSlots}
          highlightedSet={highlightedSet}
          ddragonVersion={ddragonVersion}
        />
      </div>
    </section>
  );
};
