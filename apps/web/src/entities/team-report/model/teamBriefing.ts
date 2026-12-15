import type {
  AnalyzedMatch,
  RosterMember,
  TeamCoachingBriefing,
  TeamCoachingHorizon,
} from '../../../shared/model/index.ts';
import { computeTeamPillarSummaryForReport } from './pillarInputAdapter.ts';
import { computeTeamAnalytics } from './teamAnalytics.ts';
import { computeAsymmetryAndSnapshots } from './teamBriefingAsymmetry.ts';
import { createEmptyTeamBriefing } from './teamBriefingEmpty.ts';
import { computeGameStateCoaching } from './teamBriefingGameState.ts';
import { computePhaseCoachings } from './teamBriefingPhases.ts';
import {
  buildTeamGrowthPoints,
  buildTeamStrengths,
  buildVoiceCallPromises,
} from './teamBriefingPoints.ts';

export function computeTeamCoachingBriefing(
  matches: AnalyzedMatch[],
  roster: RosterMember[],
  horizon: TeamCoachingHorizon = 'recent5'
): TeamCoachingBriefing {
  const sorted = [...matches].sort((a, b) => b.gameCreation - a.gameCreation);
  const scopedMatches = horizon === 'recent5' ? sorted.slice(0, 5) : sorted;
  const totalFlexMatchCount = sorted.length;
  const analyzedMatchCount = scopedMatches.length;

  const scopedSummary = computeTeamAnalytics(scopedMatches, roster);
  const overallSummary = computeTeamAnalytics(sorted, roster);
  const fourPillarSummary = computeTeamPillarSummaryForReport(scopedMatches);

  if (analyzedMatchCount === 0) {
    return createEmptyTeamBriefing(horizon, scopedSummary.winLossAnalysis);
  }

  const wins = scopedSummary.wins;
  const losses = analyzedMatchCount - wins;
  const winRate = scopedSummary.winRate;
  const overallWinRate = overallSummary.winRate;
  const winRateDeltaFromAll = Math.round((winRate - overallWinRate) * 10) / 10;

  const {
    asymmetry,
    matchSnapshots,
    teamValueDeathRate,
    teamEffectiveDmgRatio,
    avgTeamIsoDeaths,
    avgTeamPreObjDeaths,
  } = computeAsymmetryAndSnapshots(scopedMatches, scopedSummary);

  const gameState = computeGameStateCoaching(
    scopedMatches,
    teamValueDeathRate,
    teamEffectiveDmgRatio,
    avgTeamIsoDeaths
  );

  const phases = computePhaseCoachings({
    scopedMatches,
    scopedSummary,
    fourPillarSummary,
    gameState,
    teamEffectiveDmgRatio,
    teamValueDeathRate,
    avgTeamPreObjDeaths,
    avgTeamIsoDeaths,
  });

  const strengths = buildTeamStrengths({
    scopedSummary,
    fourPillarSummary,
    gameState,
    teamEffectiveDmgRatio,
    teamValueDeathRate,
  });

  const growthPoints = buildTeamGrowthPoints({
    scopedSummary,
    fourPillarSummary,
    asymmetry,
    aheadThrowCount: gameState.aheadThrowCount,
    avgTeamPreObjDeaths,
    avgTeamIsoDeaths,
    teamEffectiveDmgRatio,
  });

  const voiceCallPromises = buildVoiceCallPromises({
    analyzedMatchCount,
    scopedSummary,
    fourPillarSummary,
    asymmetry,
    avgTeamPreObjDeaths,
    aheadThrowCount: gameState.aheadThrowCount,
  });

  const scopeLabel =
    horizon === 'recent5'
      ? `최근 ${analyzedMatchCount}경기`
      : `전체 자유랭크 ${analyzedMatchCount}경기`;
  const growthDirectionTag = growthPoints[0]?.category || '② 오브젝트 선합류';

  let bannerTitle = `4대 승리 기둥 진단 · ${scopeLabel} 평균 ${fourPillarSummary.avgPassCount}/4 충족 (${wins}승 ${losses}패)`;
  let bannerSummary = `${scopeLabel} 4대 기둥 3개↑ 충족률 ${fourPillarSummary.threePlusRate}% · 팀 한타 생존율 ${fourPillarSummary.avgTfSurvival}% · 오브젝트 직전 데스 ${avgTeamPreObjDeaths}회입니다. ${growthPoints[0]?.category || '② 오브젝트 선합류 인원 우세'} 기준만 채우면 안정적으로 승률을 끌어올릴 수 있습니다.`;

  if (winRate >= 60 && gameState.aheadThrowCount === 0) {
    bannerTitle = "4대 승리 기둥 충족 · 강사이드 주도권과 선합류가 맞물린 '상승 궤도 스쿼드'";
    bannerSummary = `${scopeLabel} ${wins}승 ${losses}패(승률 ${winRate}%) · 4대 기둥 3개↑ 충족률 ${fourPillarSummary.threePlusRate}%입니다. 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · 한타 생존율 ${fourPillarSummary.avgTfSurvival}%를 팀 표준 루틴으로 고정하세요.`;
  } else if (gameState.aheadCount >= 2 && gameState.aheadThrowCount > 0) {
    bannerTitle = '초반 기반(①)은 탄탄 · 리스크 관리(③) 콜만 맞추면 즉시 연승 궤도';
    bannerSummary = `${scopeLabel} 중 ${gameState.aheadCount}판에서 15분 리드를 잡았지만 리드 경기 중 ${gameState.aheadThrowCount}판에서 역전 분기가 나왔습니다. 오브젝트 직전 데스(${avgTeamPreObjDeaths}회)를 4회 이하로만 억제해도 굳히기 승률이 급상승합니다.`;
  } else if (gameState.behindCount >= Math.ceil(analyzedMatchCount / 2)) {
    bannerTitle = '초반 열세 구간 · 리스크 관리(③)와 한타 생존(④)으로 반격 각 확보';
    bannerSummary = `${scopeLabel} 중 ${gameState.behindCount}판이 15분 열세로 출발했으나 팀 유효 딜 ${teamEffectiveDmgRatio}% · 한타 생존율 ${fourPillarSummary.avgTfSurvival}%로 반격 저력을 보였습니다. 오브젝트 직전 단독 잘림을 끊고 수적 우세 교전만 선택하세요.`;
  } else if (asymmetry.asymmetricMatchCount >= Math.ceil(analyzedMatchCount / 2)) {
    bannerTitle = '비대칭 라인전 구간 · 약사이드 생존(①)과 오브젝트 선합류(②)로 도약할 시점';
    bannerSummary = `${scopeLabel} 중 ${asymmetry.asymmetricMatchCount}경기에서 라인 격차가 크게 벌어졌습니다. 약사이드는 14분 전 데스를 억제하고, 강사이드 턴을 수적 우세 오브젝트로 환전하는 팀 공식을 통일하세요.`;
  }

  return {
    horizon,
    analyzedMatchCount,
    totalFlexMatchCount,
    wins,
    losses,
    winRate,
    overallWinRate,
    winRateDeltaFromAll,
    avgGoldDiff15: scopedSummary.avgGoldDiff15,
    objectiveVisionRate: scopedSummary.objectiveVisionScoreRate,
    objectiveSecureRate: scopedSummary.objectiveSecureRate,
    avgObjNumAdv: fourPillarSummary.avgObjNumAdv,
    avgPreObjDeaths: fourPillarSummary.avgPreObjDeaths,
    avgTfSurvival: fourPillarSummary.avgTfSurvival,
    fourPillarThreePlusRate: fourPillarSummary.threePlusRate,
    teamValueDeathRate,
    teamEffectiveDmgRatio,
    bannerTitle,
    bannerSummary,
    growthDirectionTag,
    strengths,
    growthPoints,
    asymmetry,
    gameState,
    phases,
    voiceCallPromises,
    recentMatches: matchSnapshots,
    winLossAnalysis: scopedSummary.winLossAnalysis,
  };
}
