import { Bot, Database, RefreshCw, Sparkles } from 'lucide-react';
import type React from 'react';
import { formatKstDateTime } from '../../../shared/lib/index.ts';
import type { AiCoachReport } from '../../../shared/model/index.ts';

function getAccumulationStatusText(storedMatchCount: number): string {
  if (storedMatchCount >= 100) return '100경기 풀 데이터 준비 완료';
  if (storedMatchCount >= 20) return '장기 트렌드 분석 가능 · 추가 수집으로 100경기 누적';
  if (storedMatchCount > 0) return '현재 저장된 경기로 즉시 분석 가능';
  return '먼저 Riot 누적 수집으로 경기를 불러오세요';
}

function getReportButtonLabel(
  generatingReport: boolean,
  storedMatchCount: number,
  hasReport: boolean
): string {
  if (generatingReport) return `${storedMatchCount}경기 심층 분석 중...`;
  return hasReport
    ? `AI 감독 리포트 갱신 (${storedMatchCount}경기)`
    : `AI 감독 리포트 생성 (${storedMatchCount}경기)`;
}

interface CoachRoomHeaderProps {
  storedMatchCount: number;
  progressPct: number;
  syncing: boolean;
  generatingReport: boolean;
  geminiConfigured: boolean;
  report: AiCoachReport | null;
  onAccumulateMatches: () => Promise<void>;
  onGenerateReport: () => Promise<void>;
}

export const CoachRoomHeader: React.FC<CoachRoomHeaderProps> = ({
  storedMatchCount,
  progressPct,
  syncing,
  generatingReport,
  geminiConfigured,
  report,
  onAccumulateMatches,
  onGenerateReport,
}) => (
  <section className="rp-anchor overflow-hidden">
    <div className="p-5 sm:p-6 border-b border-[#2A4534] flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#84CC16] font-mono font-bold">
            <Bot className="w-3.5 h-3.5" />
            HEAD COACH AGENT
          </span>
          <span className="text-[#5A665C]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-[#A3B8A9] tabular-nums">
            최대 100경기 장기 데이터 정밀 코칭
          </span>
        </div>
        <h2 className="text-lg sm:text-xl font-display font-extrabold text-[#F7FAF7] tracking-tight leading-snug">
          누적 팀 경기 데이터를 전수 분석하는 AI 감독실
        </h2>
        <p className="text-xs sm:text-sm text-[#A3B8A9] leading-relaxed">
          저장된 자유랭크 5:5(2인+) 경기 최대 100건의 승패 흐름, 오브젝트·시야, 놓친 오브젝트·포탑
          턴, 취약 구역, 5인 조합·듀오 시너지, 6인 개인별 세부 지표를 한 번에 분석해 종합 진단
          리포트와 1:1 전술 질의응답을 제공합니다.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={syncing}
          onClick={onAccumulateMatches}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[#1B2F22] hover:bg-[#243D2D] text-[#F7FAF7] border border-[#2A4534] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Database className={`w-3.5 h-3.5 text-[#84CC16] ${syncing ? 'animate-pulse' : ''}`} />
          <span>{syncing ? '경기 누적 수집 중...' : '최대 100경기 누적 수집 (+25판)'}</span>
        </button>

        <button
          type="button"
          disabled={generatingReport || storedMatchCount === 0}
          onClick={onGenerateReport}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {generatingReport ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>{getReportButtonLabel(generatingReport, storedMatchCount, Boolean(report))}</span>
        </button>
      </div>
    </div>

    <div className="p-4 sm:px-6 bg-[#1B2F22]/70 flex flex-wrap items-center justify-between gap-4">
      <div className="flex-1 min-w-[240px] space-y-1.5">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="text-[#D9F99D]">
            감독 전달 데이터: <strong className="text-[#84CC16]">{storedMatchCount}</strong> /
            100경기
          </span>
          <span className="text-[#A3B8A9]">{getAccumulationStatusText(storedMatchCount)}</span>
        </div>
        <div className="h-2 w-full bg-[#132118] rounded-full overflow-hidden border border-[#2A4534]">
          <div
            className="h-full bg-[#84CC16] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="flex items-center gap-3 text-[11px] font-mono text-[#A3B8A9] whitespace-nowrap">
        <span>
          리포트 상태:{' '}
          <strong className="text-[#F7FAF7]">
            {report
              ? `${report.matchCount}경기 기준 (${formatKstDateTime(report.createdAt)})`
              : '미생성'}
          </strong>
        </span>
        {!geminiConfigured && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-[#FDE047]">서버 GEMINI_API_KEY 필요</span>
          </>
        )}
      </div>
    </div>
  </section>
);
