import { ArrowUpRight, Database, RefreshCw, Sparkles } from 'lucide-react';
import type React from 'react';
import { formatKstDateTime } from '../../../shared/lib/index.ts';
import type {
  AiCoachRecommendedAction,
  AiCoachReport,
  RosterMember,
} from '../../../shared/model/index.ts';
import { CoachRecommendedActions } from './CoachRecommendedActions.tsx';

interface CoachReportSectionProps {
  loadingState: boolean;
  report: AiCoachReport | null;
  storedMatchCount: number;
  syncing: boolean;
  generatingReport: boolean;
  memberByName: Map<string, RosterMember>;
  existingActionTitles: Set<string>;
  addingActionTitle: string | null;
  onAccumulateMatches: () => Promise<void>;
  onGenerateReport: () => Promise<void>;
  onSelectMember: (memberKey: string) => void;
  onAddAction: (act: AiCoachRecommendedAction) => Promise<void>;
}

const CoachReportEmptyState: React.FC<{
  storedMatchCount: number;
  syncing: boolean;
  generatingReport: boolean;
  onAccumulateMatches: () => Promise<void>;
  onGenerateReport: () => Promise<void>;
}> = ({ storedMatchCount, syncing, generatingReport, onAccumulateMatches, onGenerateReport }) => (
  <div className="rp-card p-10 text-center space-y-4">
    <p className="text-sm font-bold text-[#121A14]">아직 생성된 AI 수석 감독 리포트가 없습니다.</p>
    <p className="text-xs text-[#5A665C] max-w-xl mx-auto leading-relaxed">
      현재 저장된 <strong className="text-[#121A14]">{storedMatchCount}경기</strong>의 자유랭크
      데이터를 바탕으로 팀의 구조적 승패 원인, 6인 개별 처방전, 조합·밴픽 전략, 10경기 훈련 로드맵을
      한 번에 받아보세요.
    </p>
    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
      {storedMatchCount === 0 ? (
        <button
          type="button"
          disabled={syncing}
          onClick={onAccumulateMatches}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] text-[#F7FAF7] cursor-pointer"
        >
          <Database className="w-3.5 h-3.5 text-[#84CC16]" />
          <span>자유랭크 경기 수집 시작하기</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={generatingReport}
          onClick={onGenerateReport}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-extrabold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] cursor-pointer disabled:opacity-60"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {generatingReport
              ? 'AI 수석 감독이 데이터를 분석 중입니다...'
              : `${storedMatchCount}경기 종합 감독 리포트 생성`}
          </span>
        </button>
      )}
    </div>
  </div>
);

export const CoachReportSection: React.FC<CoachReportSectionProps> = ({
  loadingState,
  report,
  storedMatchCount,
  syncing,
  generatingReport,
  memberByName,
  existingActionTitles,
  addingActionTitle,
  onAccumulateMatches,
  onGenerateReport,
  onSelectMember,
  onAddAction,
}) => {
  if (loadingState) {
    return (
      <div className="rp-card p-10 text-center text-xs text-[#5A665C] flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#4D7C0F]" />
        <span>저장된 감독 리포트를 불러오는 중...</span>
      </div>
    );
  }

  if (!report) {
    return (
      <CoachReportEmptyState
        storedMatchCount={storedMatchCount}
        syncing={syncing}
        generatingReport={generatingReport}
        onAccumulateMatches={onAccumulateMatches}
        onGenerateReport={onGenerateReport}
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="rp-card overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E1E5DC] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-bold">
              수석 감독 총평 · {report.matchCount}경기 전수 분석
            </span>
            <span className="font-mono text-[#5A665C] tabular-nums">
              생성 시각 {formatKstDateTime(report.createdAt)}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-display font-extrabold text-[#121A14] leading-snug">
            {report.headline}
          </h3>
          <p className="text-sm text-[#2B372E] leading-relaxed whitespace-pre-line">
            {report.executiveSummary}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E1E5DC] bg-[#F7F8F5]">
          <div className="p-5 sm:p-6 space-y-1.5">
            <p className="text-xs font-bold text-[#3F6212]">팀 정체성 &amp; 플레이스타일 진단</p>
            <p className="text-xs text-[#2B372E] leading-relaxed whitespace-pre-line">
              {report.teamIdentity}
            </p>
          </div>
          <div className="p-5 sm:p-6 space-y-1.5">
            <p className="text-xs font-bold text-[#B45309]">최근 구간 vs 과거 구간 변화 추세</p>
            <p className="text-xs text-[#2B372E] leading-relaxed whitespace-pre-line">
              {report.trendAnalysis}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rp-card overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#E1E5DC] bg-[#ECFCCB]/35">
            <p className="text-xs font-extrabold text-[#3F6212]">구조적 승리 공식 (유지·극대화)</p>
          </div>
          <ul className="divide-y divide-[#E1E5DC]">
            {report.structuralWinFactors.map((item, idx) => (
              <li
                key={`win-${item}`}
                className="p-4 sm:px-6 flex items-start gap-3 text-xs text-[#121A14] leading-relaxed"
              >
                <span className="font-mono text-[#4D7C0F] font-extrabold tabular-nums shrink-0">
                  0{idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rp-card overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#E1E5DC] bg-[#FFE4E6]/45">
            <p className="text-xs font-extrabold text-[#BE123C]">
              구조적 패배 원인 (반복되는 약점 · 직설 진단)
            </p>
          </div>
          <ul className="divide-y divide-[#E1E5DC]">
            {report.structuralLossCauses.map((item, idx) => (
              <li
                key={`loss-${item}`}
                className="p-4 sm:px-6 flex items-start gap-3 text-xs text-[#121A14] leading-relaxed"
              >
                <span className="font-mono text-[#BE123C] font-extrabold tabular-nums shrink-0">
                  0{idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {report.playerPrescriptions.length > 0 && (
        <section className="rp-card overflow-hidden">
          <div className="p-5 sm:px-6 border-b border-[#E1E5DC] flex flex-wrap items-baseline justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                6-MEMBER PRESCRIPTIONS
              </p>
              <h3 className="text-base font-extrabold text-[#121A14]">
                멤버별 강점 · 최우선 교정 과제 · 실전 드릴
              </h3>
            </div>
            <span className="text-xs text-[#5A665C]">
              멤버 이름 클릭 시 개인 성장 페이지로 이동
            </span>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {report.playerPrescriptions.map((p) => {
              const matched = memberByName.get(p.memberName.trim());
              return (
                <div
                  key={`${p.memberName}-${p.primaryRole}`}
                  className="rp-card-subtle p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E1E5DC]">
                      {matched ? (
                        <button
                          type="button"
                          onClick={() => onSelectMember(matched.memberKey)}
                          className="inline-flex items-center gap-1 text-sm font-extrabold text-[#121A14] hover:text-[#4D7C0F] transition-colors cursor-pointer"
                        >
                          <span>{p.memberName}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#5A665C]" />
                        </button>
                      ) : (
                        <span className="text-sm font-extrabold text-[#121A14]">
                          {p.memberName}
                        </span>
                      )}
                      <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16] font-bold">
                        {p.primaryRole} · {p.grade}
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs leading-relaxed">
                      <div>
                        <span className="text-[#3F6212] font-bold block mb-0.5">핵심 강점</span>
                        <p className="text-[#2B372E]">{p.keyStrength}</p>
                      </div>
                      <div>
                        <span className="text-[#BE123C] font-bold block mb-0.5">
                          반드시 고칠 점
                        </span>
                        <p className="text-[#121A14] font-medium">{p.criticalFix}</p>
                      </div>
                      <div className="pt-2 border-t border-[#E1E5DC]">
                        <span className="text-[#4D7C0F] font-bold block mb-0.5">
                          다음 5판 실전 드릴
                        </span>
                        <p className="text-[#2B372E]">{p.practiceDrill}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rp-card overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#E1E5DC]">
            <p className="text-xs font-extrabold text-[#121A14]">6인 로스터 조합 &amp; 밴픽 전략</p>
          </div>
          <ul className="divide-y divide-[#E1E5DC]">
            {report.rosterAndDraftStrategy.map((item, idx) => (
              <li
                key={`draft-${item}`}
                className="p-4 sm:px-6 flex items-start gap-3 text-xs text-[#2B372E] leading-relaxed"
              >
                <span className="font-mono font-bold text-[#4D7C0F] tabular-nums shrink-0">
                  0{idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rp-card overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#E1E5DC]">
            <p className="text-xs font-extrabold text-[#121A14]">향후 10경기 단계별 훈련 로드맵</p>
          </div>
          <ul className="divide-y divide-[#E1E5DC]">
            {report.tenGameTrainingPlan.map((item, idx) => (
              <li
                key={`plan-${item}`}
                className="p-4 sm:px-6 flex items-start gap-3 text-xs text-[#2B372E] leading-relaxed"
              >
                <span className="font-mono font-bold text-[#B45309] tabular-nums shrink-0">
                  STEP {idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <CoachRecommendedActions
        recommendedActions={report.recommendedActions}
        existingActionTitles={existingActionTitles}
        addingActionTitle={addingActionTitle}
        onAddAction={onAddAction}
      />
    </div>
  );
};
