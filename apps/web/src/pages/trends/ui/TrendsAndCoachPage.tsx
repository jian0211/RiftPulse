import { Bot, Target, TrendingUp } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ActionItem,
  AiCoachRecommendedAction,
  AiCoachReport,
  AnalyzedMatch,
  RosterMember,
  TeamAggregateSummary,
} from '../../../shared/model/index.ts';
import {
  type KpiActionPayload,
  KpiCrossDiagnosisPanel,
} from '../../../widgets/kpi-diagnosis-panel/index.ts';
import { CoachAgentView } from './CoachAgentView.tsx';
import { TrendsOverviewSection } from './TrendsOverviewSection.tsx';
import { computeProgressComparison } from './trendsDelta.ts';

type TrendsSubTab = 'trends' | 'kpi' | 'coach';

export interface TrendsAndCoachPageProps {
  summary: TeamAggregateSummary;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  actions: ActionItem[];
  syncing: boolean;
  syncError: string | null;
  externalReport?: AiCoachReport | null;
  initialSubTab?: TrendsSubTab;
  onReportUpdated?: (report: AiCoachReport | null) => void;
  onAccumulateMatches: () => Promise<void>;
  onAddCoachAction: (action: AiCoachRecommendedAction) => Promise<void>;
  onSelectMember: (memberKey: string) => void;
  onGoToPrinciples?: () => void;
  onAddAction?: (payload: KpiActionPayload) => Promise<void> | void;
}

function getSubTabDescription(subTab: TrendsSubTab): string {
  if (subTab === 'trends') {
    return '이전 경기 대비 최근 좋아진 부분과 아직 보완할 부분을 한눈에 비교합니다.';
  }
  if (subTab === 'kpi') {
    return '팀 운영 KPI 100점과 개인 토탈 평균을 5대 역량 레이더·4사분면·세부 바 차트로 정밀 교차 진단합니다.';
  }
  return '최대 100경기 누적 데이터 기반 AI 감독 종합 진단 및 1:1 전술 질의응답';
}

export const TrendsAndCoachPage: React.FC<TrendsAndCoachPageProps> = ({
  summary,
  matches,
  roster,
  actions,
  syncing,
  syncError,
  externalReport,
  initialSubTab = 'trends',
  onReportUpdated,
  onAccumulateMatches,
  onAddCoachAction,
  onSelectMember,
  onGoToPrinciples,
  onAddAction,
}) => {
  const [subTab, setSubTab] = useState<TrendsSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );

  const progressComparison = useMemo(
    () => computeProgressComparison(sortedMatches, roster),
    [sortedMatches, roster]
  );

  const allDeathEvents = useMemo(
    () => sortedMatches.flatMap((m) => m.deathEvents),
    [sortedMatches]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E1E5DC] rounded-full shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('trends')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
              subTab === 'trends'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <TrendingUp className={`w-3.5 h-3.5 ${subTab === 'trends' ? 'text-[#84CC16]' : ''}`} />
            <span>전체 성장 트렌드 ({sortedMatches.length}경기)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('kpi')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
              subTab === 'kpi'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <Target className={`w-3.5 h-3.5 ${subTab === 'kpi' ? 'text-[#84CC16]' : ''}`} />
            <span>2축 팀 KPI 교차 진단</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('coach')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-all cursor-pointer ${
              subTab === 'coach'
                ? 'bg-[#132118] text-[#F7FAF7]'
                : 'text-[#5A665C] hover:text-[#121A14]'
            }`}
          >
            <Bot className={`w-3.5 h-3.5 ${subTab === 'coach' ? 'text-[#84CC16]' : ''}`} />
            <span>AI 감독실 (종합 리포트 · 질문)</span>
          </button>
        </div>

        <p className="text-xs text-[#5A665C]">{getSubTabDescription(subTab)}</p>
      </div>

      {subTab === 'coach' ? (
        <CoachAgentView
          matches={sortedMatches}
          roster={roster}
          actions={actions}
          syncing={syncing}
          syncError={syncError}
          externalReport={externalReport}
          onReportUpdated={onReportUpdated}
          onAccumulateMatches={onAccumulateMatches}
          onAddCoachAction={onAddCoachAction}
          onSelectMember={onSelectMember}
        />
      ) : subTab === 'kpi' ? (
        <KpiCrossDiagnosisPanel
          mode="overview"
          matches={sortedMatches}
          roster={roster}
          onSelectMember={onSelectMember}
          onGoToPrinciples={onGoToPrinciples}
          onAddAction={onAddAction}
        />
      ) : sortedMatches.length === 0 ? (
        <div className="rp-card p-10 text-center text-sm text-[#5A665C]">
          누적 분석할 경기가 아직 없습니다. 설정에서 Riot API 자유랭크 경기를 동기화해 주세요.
        </div>
      ) : (
        <TrendsOverviewSection
          matchCount={sortedMatches.length}
          summary={summary}
          roster={roster}
          progressComparison={progressComparison}
          allDeathEvents={allDeathEvents}
        />
      )}
    </div>
  );
};
