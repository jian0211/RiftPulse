import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Crosshair, RotateCcw } from 'lucide-react';
import { formatClock } from '../../lib/vision/visionAnalyzer';
import type {
  VisionAnalysisDataset,
  VisionDeathEvent,
} from '../../lib/vision/visionTypes';

interface VisionLiveFeedPanelProps {
  dataset: VisionAnalysisDataset;
  currentTimeSec: number;
  activeRewindDeath: VisionDeathEvent | null;
  onSeek: (sec: number) => void;
  onRewindToDeath: (death: VisionDeathEvent) => void;
  onClearRewind: () => void;
}

export const VisionLiveFeedPanel: React.FC<VisionLiveFeedPanelProps> = ({
  dataset,
  currentTimeSec,
  activeRewindDeath,
  onSeek,
  onRewindToDeath,
  onClearRewind,
}) => {
  const [feedScope, setFeedScope] = useState<'window' | 'all'>('window');

  const activeBlindSpot = useMemo(() => {
    if (currentTimeSec < dataset.phaseShift.timestampSec) return null;
    return (
      dataset.blindSpots.find(
        (bs) => currentTimeSec >= bs.startSec && currentTimeSec <= bs.endSec
      ) ?? null
    );
  }, [dataset.blindSpots, dataset.phaseShift.timestampSec, currentTimeSec]);

  const visibleFeedItems = useMemo(() => {
    if (feedScope === 'all') return dataset.feedItems;
    return dataset.feedItems.filter(
      (item) =>
        item.timestampSec >= currentTimeSec - 75 &&
        item.timestampSec <= currentTimeSec + 45
    );
  }, [dataset.feedItems, feedScope, currentTimeSec]);

  return (
    <div className="flex flex-col bg-[#132118] border border-[#263D2E] rounded-2xl overflow-hidden max-h-[720px]">
      <div className="px-4 py-2.5 border-b border-[#263D2E] bg-[#101C14] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Crosshair className="w-3.5 h-3.5 text-[#84CC16] shrink-0" />
          <span className="text-xs font-bold text-[#F2F7F3] truncate">
            와드 · 코칭 피드
          </span>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E] shrink-0">
          <button
            type="button"
            onClick={() => setFeedScope('window')}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              feedScope === 'window' ? 'bg-[#263D2E] text-[#84CC16]' : 'text-[#8EA495]'
            }`}
          >
            현재 구간
          </button>
          <button
            type="button"
            onClick={() => setFeedScope('all')}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              feedScope === 'all' ? 'bg-[#263D2E] text-[#84CC16]' : 'text-[#8EA495]'
            }`}
          >
            전체 ({dataset.feedItems.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {/* T-30s Rewind Death Snapshot */}
        {activeRewindDeath && (
          <div className="rounded-xl bg-[#221018] border border-[#FB7185]/55 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10.5px] font-mono font-bold text-[#FDA4AF]">
                  T-30s ({formatClock(activeRewindDeath.rewind.rewindSec)})
                </span>
                <h4 className="text-xs font-extrabold text-[#FFE4E6] truncate">
                  {formatClock(activeRewindDeath.timestampSec)} {activeRewindDeath.victimLabel} 데스 원인
                </h4>
              </div>
              <button
                type="button"
                onClick={onClearRewind}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#361522] hover:bg-[#491B2D] text-[11px] font-semibold text-[#FFE4E6] shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>닫기</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
              <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-2.5 py-1.5">
                <span className="text-[10px] text-[#C899A7] block">30초 전 와드</span>
                <span className="font-extrabold text-[#FFE4E6]">
                  아군 {activeRewindDeath.rewind.activeAllyCoreWards} / 적{' '}
                  {activeRewindDeath.rewind.activeEnemyCoreWards}
                </span>
              </div>
              <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-2.5 py-1.5">
                <span className="text-[10px] text-[#C899A7] block">최단 아군 거리</span>
                <span className="font-extrabold text-[#FDE047]">
                  {activeRewindDeath.rewind.nearestAllyDistance !== null
                    ? activeRewindDeath.rewind.nearestAllyDistance.toLocaleString()
                    : '-'}
                </span>
              </div>
              <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-2.5 py-1.5">
                <span className="text-[10px] text-[#C899A7] block">국경선</span>
                <span
                  className={`font-bold ${
                    activeRewindDeath.rewind.hasBorderVision ? 'text-[#84CC16]' : 'text-[#FB7185]'
                  }`}
                >
                  {activeRewindDeath.rewind.hasBorderVision
                    ? `${activeRewindDeath.rewind.borderWardCount}개`
                    : '0개'}
                </span>
              </div>
              <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-2.5 py-1.5">
                <span className="text-[10px] text-[#C899A7] block">예고편</span>
                <span
                  className={`font-bold ${
                    activeRewindDeath.rewind.hasPreviewVision ? 'text-[#F59E0B]' : 'text-[#FB7185]'
                  }`}
                >
                  {activeRewindDeath.rewind.hasPreviewVision
                    ? `${activeRewindDeath.rewind.previewWardCount}개`
                    : '0개'}
                </span>
              </div>
            </div>

            <p className="text-[11.5px] text-[#FFE4E6] leading-snug">
              {activeRewindDeath.rewind.coachingDiagnosis}
            </p>
          </div>
        )}

        {/* Compact Blind Spot Alert */}
        {activeBlindSpot && (
          <div className="rounded-xl bg-[#261D0D] border border-[#F59E0B]/50 px-3 py-2 flex items-center gap-2 text-xs text-[#FEF08A]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
            <span className="truncate font-semibold">
              시야 공백 · {activeBlindSpot.reason}
            </span>
          </div>
        )}

        {/* Compact Chronological Event Feed */}
        {visibleFeedItems.length === 0 ? (
          <div className="py-10 text-center space-y-2 text-xs text-[#7D9484]">
            <Clock className="w-4 h-4 mx-auto opacity-60" />
            <p>{formatClock(currentTimeSec)} 주변 이벤트 없음</p>
            <button
              type="button"
              onClick={() => setFeedScope('all')}
              className="text-[#84CC16] font-semibold hover:underline cursor-pointer"
            >
              전체 보기 ({dataset.feedItems.length}건)
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#1F3427]">
            {visibleFeedItems.map((item) => {
              const isNear = Math.abs(item.timestampSec - currentTimeSec) <= 15;
              const linkedDeath = item.relatedDeathId
                ? dataset.deaths.find((d) => d.id === item.relatedDeathId)
                : null;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (linkedDeath) onRewindToDeath(linkedDeath);
                    else onSeek(item.timestampSec);
                  }}
                  className={`py-2 px-2 -mx-2 rounded-lg transition-colors cursor-pointer ${
                    isNear ? 'bg-[#1B2F22]' : 'hover:bg-[#17281D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span
                      className={`font-bold ${
                        item.tone === 'rose'
                          ? 'text-[#FDA4AF]'
                          : item.tone === 'amber'
                            ? 'text-[#FCD34D]'
                            : item.tone === 'violet'
                              ? 'text-[#D8B4FE]'
                              : item.tone === 'lime'
                                ? 'text-[#BEF264]'
                                : 'text-[#9EB3A4]'
                      }`}
                    >
                      {formatClock(item.timestampSec)}
                    </span>
                    <span className="text-[10.5px] text-[#7D9484]">
                      {item.antiPatternTag === 'pit_inside'
                        ? '둥지 안쪽'
                        : item.antiPatternTag === 'late_aftermath'
                          ? '뒷북 와딩'
                          : item.antiPatternTag === 'solo_no_turn'
                            ? '단독 데스'
                            : item.intentTag === 'border'
                              ? '국경선'
                              : item.intentTag === 'darkness'
                                ? '어둠'
                                : item.intentTag === 'preview'
                                  ? '예고편'
                                  : linkedDeath
                                    ? 'T-30s 역추적'
                                    : ''}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#F2F7F3] mt-0.5 truncate">{item.title}</p>
                  <p className="text-[11px] text-[#9EB3A4] leading-snug line-clamp-2">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
