import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { IS_STATIC_MODE } from '../../lib/api';
import { formatClock } from '../../lib/vision/visionAnalyzer';
import type {
  VisionAnalysisDataset,
  VisionDeathEvent,
  VisionIntentId,
} from '../../lib/vision/visionTypes';
import { VISION_INTENT_GUIDES } from '../../lib/vision/visionZones';
import type { DifficultyLevel, MetricKey } from '../../types/analytics';
import type { IntentLensMode } from './UnifiedStoryScrubber';

interface VisionCoachingSectionsProps {
  dataset: VisionAnalysisDataset;
  lensMode: IntentLensMode;
  effectiveActiveIntents: Set<VisionIntentId>;
  onToggleIntent: (intent: VisionIntentId) => void;
  onShowAllIntents: () => void;
  onSelectAutoLens: () => void;
  onHideAllIntents: () => void;
  onJumpToTime: (sec: number) => void;
  onRewindToDeath: (death: VisionDeathEvent) => void;
  onAddTeamAction?: (payload: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
}

const CONCISE_TIMING: Record<VisionIntentId, string> = {
  border: '15분+ 미드 선푸시 직후',
  darkness: '오브젝트 60~30초 전 부쉬',
  preview: '오브젝트 60~45초 전 골목길',
};

export const VisionCoachingSections: React.FC<VisionCoachingSectionsProps> = ({
  dataset,
  lensMode,
  effectiveActiveIntents,
  onToggleIntent,
  onShowAllIntents,
  onSelectAutoLens,
  onHideAllIntents,
  onJumpToTime,
  onRewindToDeath,
  onAddTeamAction,
}) => {
  const [addedRoleAction, setAddedRoleAction] = useState<Record<string, boolean>>({});
  const scores = dataset.intentScores;

  const handleRegisterRoleAction = async (
    roleGroup: string,
    headline: string,
    metricBasis: string,
    actionLine: string
  ) => {
    if (!onAddTeamAction || addedRoleAction[roleGroup]) return;
    await onAddTeamAction({
      metricKey: 'vision_habits',
      difficulty: 'medium',
      title: `[15분+ 시야] ${headline}`,
      currentValue: metricBasis,
      goalValue: '국경선·어둠·예고편 65% 이상',
      howToExecute: actionLine,
    });
    setAddedRoleAction((prev) => ({ ...prev, [roleGroup]: true }));
  };

  return (
    <div className="space-y-4 pt-3 border-t border-[#213629]">
      {/* 1. Compact 3 Vision Intents Toggle Cards */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-[#F2F7F3]">
            15분+ 시야 의도 3원칙
          </h4>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSelectAutoLens}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                lensMode === 'auto'
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                  : 'bg-[#132118] hover:bg-[#1B2F22] border-[#263D2E] text-[#CBD8CF]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>자동</span>
            </button>
            <button
              type="button"
              onClick={onShowAllIntents}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#132118] hover:bg-[#1B2F22] border border-[#263D2E] text-[#CBD8CF] whitespace-nowrap cursor-pointer"
            >
              전체 표시
            </button>
            <button
              type="button"
              onClick={onHideAllIntents}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#132118] hover:bg-[#1B2F22] border border-[#263D2E] text-[#8EA495] whitespace-nowrap cursor-pointer"
            >
              숨김
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {VISION_INTENT_GUIDES.map((guide) => {
            const isActive = effectiveActiveIntents.has(guide.id);
            const intentScore = scores[guide.id].score;
            return (
              <button
                key={guide.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onToggleIntent(guide.id)}
                className={`text-left rounded-xl p-3.5 border transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
                  isActive
                    ? 'bg-[#16271C]'
                    : 'bg-[#111D15] border-[#22382A] opacity-85 hover:opacity-100 hover:border-[#345340]'
                }`}
                style={isActive ? { borderColor: guide.accentHex } : undefined}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#F2F7F3] flex items-center gap-1.5">
                      <span className="font-mono text-xs" style={{ color: guide.accentHex }}>
                        {guide.number}
                      </span>
                      {guide.title}
                    </span>
                    <span
                      className="font-mono text-sm font-extrabold tabular-nums"
                      style={{ color: intentScore < 35 ? '#FB7185' : guide.accentHex }}
                    >
                      {intentScore}%
                    </span>
                  </div>
                  <p className="text-xs text-[#CBD8CF]">{guide.tagline}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#22382A] text-[11px]">
                  <span className="text-[#8EA495] truncate">{CONCISE_TIMING[guide.id]}</span>
                  <span
                    className="inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0"
                    style={{ color: isActive ? guide.accentHex : '#7D9484' }}
                  >
                    {isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{isActive ? '표시 중' : '맵 보기'}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Compact 3 Anti-Patterns + Role Promises */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-[#213629]">
        {/* Left: 3 Anti-Patterns */}
        <div className="lg:col-span-6 space-y-2">
          <h4 className="text-sm font-extrabold text-[#F2F7F3]">
            반복 실수 (클릭 시 이동)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {dataset.antiPatterns.map((ap) => (
              <div
                key={ap.id}
                className="bg-[#132118] border border-[#263D2E] rounded-xl p-3 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#F2F7F3] flex items-center gap-1 truncate">
                    <ShieldAlert
                      className={`w-3.5 h-3.5 shrink-0 ${
                        ap.count > 0 ? 'text-[#FB7185]' : 'text-[#84CC16]'
                      }`}
                    />
                    <span className="truncate">{ap.title}</span>
                  </span>
                  <span
                    className={`font-mono text-sm font-extrabold tabular-nums shrink-0 ${
                      ap.count > 0 ? 'text-[#FB7185]' : 'text-[#84CC16]'
                    }`}
                  >
                    {ap.count}회
                  </span>
                </div>

                {ap.occurrences.length === 0 ? (
                  <p className="text-[11px] text-[#84CC16] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>미적발</span>
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {ap.occurrences.slice(0, 4).map((occ) => (
                      <button
                        key={occ.id}
                        type="button"
                        title={occ.detail}
                        onClick={() => {
                          const death = occ.relatedDeathId
                            ? dataset.deaths.find((d) => d.id === occ.relatedDeathId)
                            : null;
                          if (death) onRewindToDeath(death);
                          else onJumpToTime(occ.timestampSec);
                        }}
                        className="px-2 py-0.5 rounded-md bg-[#2A1019] hover:bg-[#3D1624] border border-[#FB7185]/40 font-mono text-[11px] font-bold text-[#FFE4E6] cursor-pointer"
                      >
                        {formatClock(occ.timestampSec)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Role-Specific 1-Line Next-Game Vision Promises */}
        <div className="lg:col-span-6 space-y-2">
          <h4 className="text-sm font-extrabold text-[#F2F7F3] flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-[#84CC16]" />
            <span>다음 판 1줄 약속</span>
          </h4>
          <div className="bg-[#132118] border border-[#263D2E] rounded-xl divide-y divide-[#22382A]">
            {dataset.roleActions.map((ra) => {
              const registered = Boolean(addedRoleAction[ra.roleGroup]);
              return (
                <div
                  key={ra.roleGroup}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 text-xs leading-snug">
                    <span className="font-extrabold text-[#84CC16] mr-1.5">
                      {ra.roleTitle}
                    </span>
                    <span className="text-[#E4EFE7]">{ra.actionLine}</span>
                  </div>

                  {onAddTeamAction && !IS_STATIC_MODE && (
                    <button
                      type="button"
                      disabled={registered}
                      onClick={() =>
                        void handleRegisterRoleAction(
                          ra.roleGroup,
                          ra.headline,
                          ra.metricBasis,
                          ra.actionLine
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                        registered
                          ? 'bg-[#17281B] border-[#84CC16]/45 text-[#BEF264]'
                          : 'bg-[#1A2B20] hover:bg-[#243B2C] border-[#304D3B] text-[#E4EFE7]'
                      }`}
                    >
                      {registered ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-[#84CC16]" />
                          <span>등록됨</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3 text-[#84CC16]" />
                          <span>체크리스트</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
