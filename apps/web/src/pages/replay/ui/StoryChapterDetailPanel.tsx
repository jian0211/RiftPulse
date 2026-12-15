import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Play,
  RotateCcw,
  ShieldAlert,
  Target,
} from 'lucide-react';
import type React from 'react';
import {
  formatClock,
  getAntiPatternKoreanLabel,
  type StoryBeatFactSheet,
  type StoryChapterBinding,
  type TimelinePlaybackContext,
  type VisionBlindSpotWindow,
} from '../../../entities/vision-replay/index.ts';
import { type ChapterAllyPresenceItem, StoryChapterFactCard } from './StoryChapterFactCard.tsx';

interface LiveStoryTelemetry {
  allyWardCount: number;
  enemyWardCount: number;
  borderCount: number;
  previewCount: number;
  goldDiff: number;
  activeBlindSpot: VisionBlindSpotWindow | null;
}

interface StoryChapterDetailPanelProps {
  activeChapter: StoryChapterBinding | null;
  activeFactSheet: StoryBeatFactSheet | null;
  activeChapterAllyPresence: ChapterAllyPresenceItem[];
  playbackCtx: TimelinePlaybackContext;
  liveTelemetry: LiveStoryTelemetry;
  currentTimeSec: number;
  ddragonVersion: string;
  onSelectChapter: (chapter: StoryChapterBinding, mode?: 'event' | 'cause') => void;
  onPlayFromCause: (chapter: StoryChapterBinding) => void;
}

function getVerdictBoxClass(status: StoryChapterBinding['t30']['verdictStatus']): string {
  if (status === 'bad') return 'bg-[#251017] border-[#FB7185]/40';
  if (status === 'warn') return 'bg-[#241B0C] border-[#F59E0B]/40';
  if (status === 'good') return 'bg-[#152819] border-[#84CC16]/40';
  return 'bg-[#0E1812] border-[#263D2E]';
}

const VerdictStatusIcon: React.FC<{ status: StoryChapterBinding['t30']['verdictStatus'] }> = ({
  status,
}) => {
  if (status === 'good') return <CheckCircle2 className="w-3.5 h-3.5 text-[#84CC16] shrink-0" />;
  if (status === 'early') return <Clock className="w-3.5 h-3.5 text-[#9EB3A4] shrink-0" />;
  return <ShieldAlert className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />;
};

const FreeScrubTelemetryCard: React.FC<{
  playbackCtx: TimelinePlaybackContext;
  liveTelemetry: LiveStoryTelemetry;
  currentTimeSec: number;
  onSelectChapter: (chapter: StoryChapterBinding, mode?: 'event' | 'cause') => void;
}> = ({ playbackCtx, liveTelemetry, currentTimeSec, onSelectChapter }) => {
  const nextChapter = playbackCtx.nextChapter;
  return (
    <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#F2F7F3] flex items-center gap-1.5">
          <Target className="w-3.5 h-3.5 text-[#84CC16]" />
          실시간 현황
        </span>
        <span className="font-mono text-xs font-bold text-[#BEF264] tabular-nums">
          {formatClock(currentTimeSec)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
          <p className="text-[10.5px] text-[#8EA495]">팀 골드차</p>
          <p
            className={`text-sm font-mono font-extrabold tabular-nums mt-0.5 ${
              liveTelemetry.goldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
            }`}
          >
            {liveTelemetry.goldDiff >= 0 ? '+' : ''}
            {liveTelemetry.goldDiff.toLocaleString()}G
          </p>
        </div>

        <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
          <p className="text-[10.5px] text-[#8EA495]">활성 와드</p>
          <p className="text-sm font-mono font-extrabold tabular-nums mt-0.5 text-[#F2F7F3]">
            아군 <span className="text-[#84CC16]">{liveTelemetry.allyWardCount}</span> · 적{' '}
            <span className="text-[#FB7185]">{liveTelemetry.enemyWardCount}</span>
          </p>
        </div>

        <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
          <p className="text-[10.5px] text-[#8EA495]">시야 단계</p>
          <p
            className={`text-xs font-bold mt-1 ${
              playbackCtx.isAfterPhaseShift ? 'text-[#84CC16]' : 'text-[#D7E4DA]'
            }`}
          >
            {playbackCtx.isAfterPhaseShift ? '⚡ 15분+ 의도 시야' : '초반 시야'}
          </p>
        </div>

        <div className="p-2.5 rounded-xl bg-[#0D1811] border border-[#213629]">
          <p className="text-[10.5px] text-[#8EA495]">의도 구역</p>
          <p className="text-xs font-mono font-bold tabular-nums mt-1 text-[#CBD8CF]">
            국경 {liveTelemetry.borderCount} · 예고편 {liveTelemetry.previewCount}
          </p>
        </div>
      </div>

      {liveTelemetry.activeBlindSpot && (
        <div className="px-3 py-2 rounded-xl bg-[#271018] border border-[#FB7185]/45 text-xs text-[#FFE4E6] font-semibold">
          ⚠ 시야 공백 · {liveTelemetry.activeBlindSpot.reason}
        </div>
      )}

      {nextChapter && (
        <div className="p-3 rounded-xl bg-[#0E1A12] border border-[#2C4736] space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#84CC16]">다음 전환점</span>
            <span className="font-mono text-[#9EB3A4] tabular-nums">
              {nextChapter.beat.clock} (
              {Math.max(1, Math.round(nextChapter.beat.timestampSec - currentTimeSec))}초 뒤)
            </span>
          </div>
          <p className="text-xs font-bold text-[#F2F7F3]">
            #{nextChapter.index + 1} {nextChapter.beat.title}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {nextChapter.afterPhaseShift && (
              <button
                type="button"
                onClick={() => onSelectChapter(nextChapter, 'cause')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#261D0D] hover:bg-[#352811] border border-[#F59E0B]/45 text-[11px] font-bold text-[#FCD34D] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>T-30s 원인</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectChapter(nextChapter, 'event')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#84CC16] hover:bg-[#9BE22B] text-[#0B140E] text-[11px] font-extrabold cursor-pointer"
            >
              <span>바로 이동</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const StoryChapterDetailPanel: React.FC<StoryChapterDetailPanelProps> = ({
  activeChapter,
  activeFactSheet,
  activeChapterAllyPresence,
  playbackCtx,
  liveTelemetry,
  currentTimeSec,
  ddragonVersion,
  onSelectChapter,
  onPlayFromCause,
}) => {
  if (!activeChapter || !activeFactSheet) {
    return (
      <FreeScrubTelemetryCard
        playbackCtx={playbackCtx}
        liveTelemetry={liveTelemetry}
        currentTimeSec={currentTimeSec}
        onSelectChapter={onSelectChapter}
      />
    );
  }

  return (
    <>
      <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3">
        {playbackCtx.playbackZone === 'cause_window' ? (
          <div className="px-3 py-1.5 rounded-xl bg-[#271C0B] border border-[#F59E0B]/50 flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-[#FEF3C7] font-bold truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              사건 {playbackCtx.secondsUntilChapterEvent ?? 30}초 전 시야 체크
            </span>
            <button
              type="button"
              onClick={() => onSelectChapter(activeChapter, 'event')}
              className="text-[11px] font-bold text-[#FCD34D] hover:underline whitespace-nowrap cursor-pointer"
            >
              결과(T-0s) →
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8EA495]">
            <span>
              #{String(activeChapter.index + 1).padStart(2, '0')} · {activeChapter.beat.clock} ·{' '}
              {activeChapter.beat.badge}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!playbackCtx.prevChapter}
                onClick={() =>
                  playbackCtx.prevChapter && onSelectChapter(playbackCtx.prevChapter, 'event')
                }
                aria-label="이전 전환점"
                className="p-1 rounded bg-[#0B140E] border border-[#263D2E] text-[#CBD8CF] hover:border-[#84CC16] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!playbackCtx.nextChapter}
                onClick={() =>
                  playbackCtx.nextChapter && onSelectChapter(playbackCtx.nextChapter, 'event')
                }
                aria-label="다음 전환점"
                className="p-1 rounded bg-[#0B140E] border border-[#263D2E] text-[#CBD8CF] hover:border-[#84CC16] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <h4 className="text-sm sm:text-base font-extrabold text-[#F2F7F3] leading-snug">
          {activeChapter.beat.title}
        </h4>

        {activeChapter.beat.timestampSec >= 30 && (
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onSelectChapter(activeChapter, 'cause')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                playbackCtx.playbackZone === 'cause_window'
                  ? 'bg-[#F59E0B] text-[#0B140E] border-[#F59E0B]'
                  : 'bg-[#0E1912] text-[#FCD34D] border-[#F59E0B]/40 hover:bg-[#241B0D]'
              }`}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>T-30s 원인</span>
            </button>
            <button
              type="button"
              onClick={() => onPlayFromCause(activeChapter)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-[#1A2B20] hover:bg-[#233A2C] text-[#BEF264] border border-[#84CC16]/45 transition-colors cursor-pointer"
            >
              <Play className="w-3 h-3 shrink-0" />
              <span>30초 재생</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectChapter(activeChapter, 'event')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                playbackCtx.playbackZone === 'event_focus'
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                  : 'bg-[#0E1912] text-[#D7E4DA] border-[#263D2E] hover:border-[#4B6353]'
              }`}
            >
              <Crosshair className="w-3 h-3 shrink-0" />
              <span>T-0s 결과</span>
            </button>
          </div>
        )}

        <div
          className={`rounded-xl p-3 border space-y-1.5 ${getVerdictBoxClass(activeChapter.t30.verdictStatus)}`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#F2F7F3]">
            <span className="flex items-center gap-1.5 truncate">
              <VerdictStatusIcon status={activeChapter.t30.verdictStatus} />
              <span className="truncate">{activeChapter.t30.verdictHeadline}</span>
            </span>
            <span className="text-[10.5px] font-mono tabular-nums text-[#9EB3A4] shrink-0">
              와드 {activeChapter.t30.activeAllyCoreWards}:{activeChapter.t30.activeEnemyCoreWards}
            </span>
          </div>
          <p className="text-[11.5px] text-[#D7E4DA] leading-snug">
            {activeChapter.t30.verdictDetail}
          </p>
          {activeChapter.t30.antiPatternsInWindow.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {activeChapter.t30.antiPatternsInWindow.map((ap) => (
                <span
                  key={ap}
                  className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#3B101E] border border-[#FB7185]/45 text-[#FFE4E6]"
                >
                  {getAntiPatternKoreanLabel(ap)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <StoryChapterFactCard
        factSheet={activeFactSheet}
        allyPresence={activeChapterAllyPresence}
        ddragonVersion={ddragonVersion}
      />
    </>
  );
};
