import React, { useState } from 'react';
import { FileJson, X } from 'lucide-react';
import { createBuiltInSimulationTimeline } from '../../lib/vision/mockSimulationData';
import type { RiotMatchTimelineRaw, VisionSide } from '../../lib/vision/visionTypes';

interface VisionJsonModalProps {
  open: boolean;
  initialSide: VisionSide;
  onClose: () => void;
  onApplyJson: (raw: RiotMatchTimelineRaw, side: VisionSide) => void;
}

export const VisionJsonModal: React.FC<VisionJsonModalProps> = ({
  open,
  initialSide,
  onClose,
  onApplyJson,
}) => {
  const [rawText, setRawText] = useState('');
  const [side, setSide] = useState<VisionSide>(initialSide);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleParse = () => {
    setError(null);
    const trimmed = rawText.trim();
    if (!trimmed) {
      setError('Riot Match-V5 Timeline JSON 응답을 붙여넣어 주세요.');
      return;
    }
    try {
      const parsed = JSON.parse(trimmed) as RiotMatchTimelineRaw;
      if (!parsed?.info?.frames || !Array.isArray(parsed.info.frames) || parsed.info.frames.length < 2) {
        setError(
          'info.frames 배열을 찾을 수 없습니다. /lol/match/v5/matches/{matchId}/timeline 엔드포인트의 JSON 응답인지 확인해 주세요.'
        );
        return;
      }
      onApplyJson(parsed, side);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? `JSON 구문 오류: ${err.message}`
          : '올바른 JSON 형식이 아닙니다.'
      );
    }
  };

  const handleFillSample = () => {
    setError(null);
    setRawText(JSON.stringify(createBuiltInSimulationTimeline(), null, 2));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050A07]/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vision-json-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#132118] border border-[#2A4534] rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#263D2E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileJson className="w-4 h-4 text-[#84CC16] shrink-0" />
            <h2 id="vision-json-modal-title" className="text-sm font-bold text-[#F2F7F3] truncate">
              실제 Riot Match-V5 Timeline JSON 붙여넣기
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-[#9EB3A4] hover:text-[#F2F7F3] hover:bg-[#1B2F22] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#9EB3A4]">
            <p>
              Riot API <code className="font-mono text-[#BEF264]">/lol/match/v5/matches/&#123;matchId&#125;/timeline</code> 응답 JSON을 그대로 붙여넣으면 와드·데스·포탑·오브젝트를 즉시 분석합니다.
            </p>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-[#CBD8CF]">우리 팀 진영:</span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E]">
                <button
                  type="button"
                  onClick={() => setSide('BLUE')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                    side === 'BLUE' ? 'bg-[#1D4ED8]/40 text-[#93C5FD]' : 'text-[#8EA495]'
                  }`}
                >
                  BLUE (1~5번)
                </button>
                <button
                  type="button"
                  onClick={() => setSide('RED')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                    side === 'RED' ? 'bg-[#BE123C]/40 text-[#FDA4AF]' : 'text-[#8EA495]'
                  }`}
                >
                  RED (6~10번)
                </button>
              </div>
            </div>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={11}
            placeholder='{"metadata": {"matchId": "KR_..."}, "info": {"frameInterval": 60000, "frames": [...]}}'
            className="w-full rounded-xl bg-[#0B140E] border border-[#263D2E] focus:border-[#84CC16] focus:outline-none p-3.5 text-xs font-mono text-[#E4EFE7] placeholder:text-[#556C5D]"
          />

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#2D0C17] border border-[#FB7185]/45 px-3.5 py-2.5 text-xs text-[#FFE4E6]"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleFillSample}
              className="px-3.5 py-2 rounded-lg bg-[#1A2B20] hover:bg-[#22382A] border border-[#2C4736] text-xs font-semibold text-[#D7E4DA] cursor-pointer whitespace-nowrap"
            >
              26분 샘플 JSON 채우기
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#1A2B20] hover:bg-[#22382A] text-xs font-semibold text-[#9EB3A4] cursor-pointer whitespace-nowrap"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleParse}
                className="px-5 py-2 rounded-lg bg-[#84CC16] hover:bg-[#9BE22B] text-[#0B140E] text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                타임라인 파싱 및 분석 적용
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
