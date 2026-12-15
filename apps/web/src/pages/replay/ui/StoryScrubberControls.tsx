import { Eye, GitBranch, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type React from 'react';
import {
  VISION_INTENT_GUIDES,
  type VisionIntentId,
  type VisionPerspectiveMode,
} from '../../../entities/vision-replay/index.ts';

export type IntentLensMode = 'auto' | 'manual' | 'off';

interface StoryScrubberControlsProps {
  lensMode: IntentLensMode;
  manualIntents: Set<VisionIntentId>;
  visionPerspective: VisionPerspectiveMode;
  zoomToFocus: boolean;
  showChampionTrails: boolean;
  showEnemyWards: boolean;
  onSelectAutoLens: () => void;
  onTurnOffLens: () => void;
  onToggleManualIntent: (intent: VisionIntentId) => void;
  onChangeVisionPerspective: (mode: VisionPerspectiveMode) => void;
  onToggleZoomToFocus: () => void;
  onToggleChampionTrails: () => void;
  onToggleEnemyWards: () => void;
}

const PERSPECTIVE_OPTIONS: ReadonlyArray<{ id: VisionPerspectiveMode; label: string }> = [
  { id: 'both', label: '전체 보기' },
  { id: 'ally', label: '우리팀 시야' },
  { id: 'enemy', label: '상대팀 시야' },
];

export const StoryScrubberControls: React.FC<StoryScrubberControlsProps> = ({
  lensMode,
  manualIntents,
  visionPerspective,
  zoomToFocus,
  showChampionTrails,
  showEnemyWards,
  onSelectAutoLens,
  onTurnOffLens,
  onToggleManualIntent,
  onChangeVisionPerspective,
  onToggleZoomToFocus,
  onToggleChampionTrails,
  onToggleEnemyWards,
}) => {
  return (
    <div className="pt-2 border-t border-[#213629] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Team Vision Perspective Switcher (Both / Our Team / Enemy Team) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#7D9484] mr-0.5 whitespace-nowrap">
            시야 기준
          </span>
          <fieldset
            className="inline-flex items-center p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]"
            aria-label="시야 기준 전환"
          >
            {PERSPECTIVE_OPTIONS.map((opt) => {
              const isSelected = visionPerspective === opt.id;
              const selectedCls =
                opt.id === 'enemy'
                  ? 'bg-[#BE123C]/45 text-[#FFE4E6] border border-[#FB7185]/55'
                  : 'bg-[#84CC16] text-[#0B140E] border border-[#84CC16]';
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeVisionPerspective(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? selectedCls
                      : 'text-[#8EA495] hover:text-[#F2F7F3] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </fieldset>
        </div>

        {/* Map View Detail Toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleZoomToFocus}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              zoomToFocus
                ? 'bg-[#1D3525] text-[#BEF264] border-[#84CC16]/60'
                : 'bg-[#0E1912] text-[#9EB3A4] border-[#263D2E] hover:text-[#F2F7F3]'
            }`}
          >
            {zoomToFocus ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
            <span>{zoomToFocus ? '교전 줌 ON' : '전체 맵'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleChampionTrails}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showChampionTrails
                ? 'bg-[#1D3525] text-[#F2F7F3] border-[#355541]'
                : 'bg-[#0E1912] text-[#7D9484] border-[#263D2E]'
            }`}
          >
            <GitBranch className="w-3 h-3" />
            <span>이동 궤적</span>
          </button>

          {visionPerspective === 'both' && (
            <button
              type="button"
              onClick={onToggleEnemyWards}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showEnemyWards
                  ? 'bg-[#1D3525] text-[#F2F7F3] border-[#355541]'
                  : 'bg-[#0E1912] text-[#7D9484] border-[#263D2E]'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>적 와드</span>
            </button>
          )}
        </div>
      </div>

      {/* Vision Intent Lens Selector Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#1B2E22]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#7D9484] mr-0.5 whitespace-nowrap">
            시야 의도 구역
          </span>
          <button
            type="button"
            onClick={onSelectAutoLens}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              lensMode === 'auto'
                ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                : 'bg-[#0E1912] text-[#9EB3A4] border-[#263D2E] hover:text-[#F2F7F3]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>자동 맥락</span>
          </button>

          {VISION_INTENT_GUIDES.map((g) => {
            const active = lensMode === 'manual' && manualIntents.has(g.id);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onToggleManualIntent(g.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1D3525] text-[#ECFCCB] border-[#84CC16]'
                    : 'bg-[#0E1912] text-[#9EB3A4] border-[#263D2E] hover:text-[#F2F7F3]'
                }`}
              >
                {g.title.replace(' 시야', '')}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onTurnOffLens}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              lensMode === 'off'
                ? 'bg-[#263D2E] text-[#F2F7F3] border-[#4B6353]'
                : 'bg-[#0E1912] text-[#7D9484] border-[#263D2E] hover:text-[#F2F7F3]'
            }`}
          >
            숨김
          </button>
        </div>
      </div>
    </div>
  );
};
