import { Sparkles } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';
import {
  computeTeamGameFlowDiagnosis,
  type GameFlowStageView,
} from '../../../entities/game-flow/index.ts';
import { computeKpiCrossDiagnosis } from '../../../entities/kpi-diagnosis/index.ts';
import { computeTeamCoachingBriefing } from '../../../entities/team-report/index.ts';
import type { MatchTab } from '../../../shared/config/index.ts';
import type {
  AiCoachReport,
  AnalyzedMatch,
  RosterMember,
  TeamCoachingHorizon,
} from '../../../shared/model/index.ts';
import { CoachTraitsSection } from './CoachTraitsSection.tsx';
import { GameFlowDiagnosisSection } from './GameFlowDiagnosisSection.tsx';
import { NextGameRecommendationsSection } from './NextGameRecommendationsSection.tsx';
import { OverviewControlTower } from './OverviewControlTower.tsx';
import { OverviewKpiSummaryStrip } from './OverviewKpiSummaryStrip.tsx';
import { mapAiStrengths, mapAiVoiceRecommendations, mapAiWeaknesses } from './overviewHelpers.ts';

export interface OverviewPageProps {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  aiReport: AiCoachReport | null;
  generatingAiReport: boolean;
  onRefreshAiReport: () => Promise<void>;
  onInspectMatch: (matchId: string, tab?: MatchTab) => void;
  onSelectMember: (memberKey: string) => void;
  onGoToSync: () => void;
  onGoToCoach: () => void;
  onGoToTrends: () => void;
  onGoToKpiDiagnosis: () => void;
  onGoToPrinciples: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  matches,
  roster,
  aiReport,
  generatingAiReport,
  onRefreshAiReport,
  onInspectMatch,
  onSelectMember,
  onGoToSync,
  onGoToCoach,
  onGoToTrends,
  onGoToKpiDiagnosis,
  onGoToPrinciples,
}) => {
  const [horizon, setHorizon] = useState<TeamCoachingHorizon>('recent5');
  const [expandedCardKeys, setExpandedCardKeys] = useState<Record<string, boolean>>({});
  const [selectedStageId, setSelectedStageId] = useState<GameFlowStageView['id'] | null>(null);
  const [recSource, setRecSource] = useState<'flow' | 'ai'>('flow');

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => b.gameCreation - a.gameCreation),
    [matches]
  );
  const scopedMatches = useMemo(
    () => (horizon === 'recent5' ? sortedMatches.slice(0, 5) : sortedMatches),
    [sortedMatches, horizon]
  );

  const briefing = useMemo(
    () => computeTeamCoachingBriefing(matches, roster, horizon),
    [matches, roster, horizon]
  );

  const flowDiagnosis = useMemo(
    () => computeTeamGameFlowDiagnosis(scopedMatches, sortedMatches),
    [scopedMatches, sortedMatches]
  );

  const kpiSnapshot = useMemo(
    () =>
      computeKpiCrossDiagnosis(matches, roster, {
        targetScope: 'TEAM',
        horizon,
      }),
    [matches, roster, horizon]
  );

  const activeStage = useMemo(() => {
    if (flowDiagnosis.stages.length === 0) return null;
    if (selectedStageId) {
      const found = flowDiagnosis.stages.find((s) => s.id === selectedStageId);
      if (found) return found;
    }
    return flowDiagnosis.weakestStage ?? flowDiagnosis.stages[0] ?? null;
  }, [flowDiagnosis, selectedStageId]);

  const aiTeam = aiReport?.teamBriefing ?? null;
  const isAiBacked = Boolean(aiTeam?.bannerTitle);
  const activeBannerTitle = aiTeam?.bannerTitle || briefing.bannerTitle;
  const activeBannerSummary = aiTeam?.bannerSummary || briefing.bannerSummary;
  const activeGrowthDirectionTag = aiTeam?.growthDirectionTag || briefing.growthDirectionTag;

  // Strengths/weaknesses are shown only when the AI coach report provides them.
  // The rule-based fallback overlapped heavily with the 5-stage game-flow diagnosis.
  const activeStrengths = useMemo(() => mapAiStrengths(aiTeam), [aiTeam]);
  const activeWeaknesses = useMemo(() => mapAiWeaknesses(aiTeam), [aiTeam]);
  const aiVoiceRecommendations = useMemo(() => mapAiVoiceRecommendations(aiTeam), [aiTeam]);

  const toggleCardDetail = (key: string) => {
    setExpandedCardKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (briefing.analyzedMatchCount === 0) {
    return (
      <div className="rp-card p-10 text-center space-y-5 max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-2xl bg-[#ECFCCB] text-[#4D7C0F] flex items-center justify-center mx-auto">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#121A14]">
            저장된 자유랭크 5:5 경기가 아직 없습니다
          </h2>
          <p className="text-sm text-[#5A665C] leading-relaxed">
            6명 중 2인 이상 함께한 자유랭크 5:5 경기를 동기화하면 핵심 브리핑이 생성됩니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToSync}
            className="px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Riot API 경기 동기화
          </button>
        </div>
      </div>
    );
  }

  const visibleStripMatches = briefing.recentMatches.slice(0, 5);
  const latestMatchId = visibleStripMatches[0]?.matchId || matches[0]?.matchId || '';

  return (
    <div className="space-y-6">
      <OverviewControlTower
        horizon={horizon}
        onChangeHorizon={setHorizon}
        briefing={briefing}
        flowDiagnosis={flowDiagnosis}
        visibleStripMatches={visibleStripMatches}
        latestMatchId={latestMatchId}
        roster={roster}
        isAiBacked={isAiBacked}
        aiReportMatchCount={aiReport?.matchCount ?? null}
        growthDirectionTag={activeGrowthDirectionTag}
        bannerTitle={activeBannerTitle}
        bannerSummary={activeBannerSummary}
        generatingAiReport={generatingAiReport}
        onSelectStage={setSelectedStageId}
        onInspectMatch={onInspectMatch}
        onSelectMember={onSelectMember}
        onGoToTrends={onGoToTrends}
        onGoToCoach={onGoToCoach}
        onRefreshAiReport={onRefreshAiReport}
      />

      <OverviewKpiSummaryStrip
        kpiSnapshot={kpiSnapshot}
        onGoToPrinciples={onGoToPrinciples}
        onGoToKpiDiagnosis={onGoToKpiDiagnosis}
      />

      <GameFlowDiagnosisSection
        horizon={horizon}
        flowDiagnosis={flowDiagnosis}
        activeStage={activeStage}
        onSelectStage={setSelectedStageId}
        onGoToPrinciples={onGoToPrinciples}
      />

      <CoachTraitsSection
        strengths={activeStrengths}
        weaknesses={activeWeaknesses}
        expandedCardKeys={expandedCardKeys}
        onToggleCardDetail={toggleCardDetail}
      />

      <NextGameRecommendationsSection
        recSource={recSource}
        onChangeRecSource={setRecSource}
        flowRecommendations={flowDiagnosis.recommendations}
        aiVoiceRecommendations={aiVoiceRecommendations}
        onSelectStage={setSelectedStageId}
      />
    </div>
  );
};
