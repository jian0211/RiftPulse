import type {
  AnalyzedMatch,
  TeamAggregateSummary,
  TeamLaneAsymmetryAnalysis,
  TeamMatchSnapshot,
} from '../../../shared/model/index.ts';
import { getMatchTeamImpact } from './matchImpact.ts';
import { evaluateMatchPillarsForReport } from './pillarInputAdapter.ts';

export interface TeamAsymmetryResult {
  asymmetry: TeamLaneAsymmetryAnalysis;
  matchSnapshots: TeamMatchSnapshot[];
  teamValueDeathRate: number;
  teamEffectiveDmgRatio: number;
  avgTeamIsoDeaths: number;
  avgTeamPreObjDeaths: number;
}

function resolveSnapshotSummary(
  m: AnalyzedMatch,
  startState: 'ahead' | 'behind',
  isAsymmetric: boolean
): string {
  if (m.win && startState === 'ahead') {
    return '초반 주도권을 끝까지 지켜낸 깔끔한 승리';
  }
  if (m.win && startState === 'behind') {
    return '불리한 초반을 팀 호흡으로 뒤집은 역전승';
  }
  if (!m.win && m.throwPoint) {
    return `유리했던 흐름 속 ${m.throwPoint.minute}분대 분기점 아쉬움`;
  }
  if (!m.win && isAsymmetric) {
    return '라인 격차 비대칭 구도에서의 운영 학습 경기';
  }
  return '강팀 압박 속 중반 시야·합류 보완 과제 발견';
}

interface AsymmetryAccum {
  teamValDeathsSum: number;
  teamTotDeathsSum: number;
  teamEffRatioSum: number;
  teamIsoDeathsSum: number;
  teamPreObjDeathsSum: number;
  laneSpreadSum: number;
  asymmetricMatchCount: number;
  weakSideMatchCount: number;
  weakSideIsoSum: number;
  weakSideValSum: number;
  weakSideTotDeathsSum: number;
  strongSideMatchCount: number;
  strongSideObjWinTotal: number;
  strongSideObjWinPrep: number;
  strongSideObjSecured: number;
}

function updateSideAccumulators(
  m: AnalyzedMatch,
  strongPlayer: AnalyzedMatch['players'][number] | null,
  weakPlayer: AnalyzedMatch['players'][number] | null,
  strongGold15: number,
  weakGold15: number,
  acc: AsymmetryAccum
): number {
  if (weakPlayer && weakGold15 <= -350) {
    acc.weakSideMatchCount += 1;
    acc.weakSideIsoSum += weakPlayer.isolatedDeaths || 0;
    acc.weakSideTotDeathsSum += Math.max(0, weakPlayer.totalDeaths ?? weakPlayer.deaths ?? 0);
    acc.weakSideValSum += weakPlayer.valueDeaths ?? 0;
  }

  const objTotal = m.objectiveWindows.length;
  const objSecured = m.objectiveWindows.filter((o) => o.securedByUs).length;
  const objPrep = m.objectiveWindows.filter((o) => (o.allyNearCount ?? 0) >= 3).length;

  if (strongPlayer && strongGold15 >= 350) {
    acc.strongSideMatchCount += 1;
    acc.strongSideObjWinTotal += objTotal;
    acc.strongSideObjWinPrep += objPrep;
    acc.strongSideObjSecured += objSecured;
  }

  return objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0;
}

function accumulateMatchSnapshot(m: AnalyzedMatch, acc: AsymmetryAccum): TeamMatchSnapshot {
  const impact = getMatchTeamImpact(m);
  acc.teamValDeathsSum += impact.valueDeaths;
  acc.teamTotDeathsSum += impact.totalDeaths;
  acc.teamEffRatioSum += impact.effectiveDamageRatio;
  acc.teamIsoDeathsSum += impact.totalIsolatedDeaths;
  acc.teamPreObjDeathsSum += impact.totalPreObjDeaths;

  const sortedByLaneGold = [...m.players].sort((a, b) => b.goldDiff15 - a.goldDiff15);
  const strongPlayer = sortedByLaneGold[0] || null;
  const weakPlayer = sortedByLaneGold[sortedByLaneGold.length - 1] || null;
  const strongGold15 = strongPlayer ? Math.round(strongPlayer.goldDiff15) : 0;
  const weakGold15 = weakPlayer ? Math.round(weakPlayer.goldDiff15) : 0;
  const laneSpread15 = strongPlayer && weakPlayer ? strongGold15 - weakGold15 : 0;
  const isAsymmetric = laneSpread15 >= 1100 || (strongGold15 >= 500 && weakGold15 <= -500);

  acc.laneSpreadSum += laneSpread15;
  if (isAsymmetric) acc.asymmetricMatchCount += 1;

  const objectiveSecureRate = updateSideAccumulators(
    m,
    strongPlayer,
    weakPlayer,
    strongGold15,
    weakGold15,
    acc
  );

  const startState: 'ahead' | 'behind' = m.goldDiff15 >= 0 ? 'ahead' : 'behind';
  const fourPillarsEval = evaluateMatchPillarsForReport(m);

  return {
    matchId: m.matchId,
    gameCreation: m.gameCreation,
    gameDurationSec: m.gameDurationSec,
    win: m.win,
    compTag: m.compTag,
    goldDiff15: Math.round(m.goldDiff15),
    startState,
    strongRole: strongPlayer ? strongPlayer.role : null,
    strongGold15,
    weakRole: weakPlayer ? weakPlayer.role : null,
    weakGold15,
    laneSpread15,
    isAsymmetric,
    objectiveSecureRate,
    fourPillarPassCount: fourPillarsEval.passCount,
    valueDeathRate: impact.valueDeathRate,
    effectiveDamageRatio: impact.effectiveDamageRatio,
    throwOccurred: Boolean(m.throwPoint),
    oneLineSummary: resolveSnapshotSummary(m, startState, isAsymmetric),
  };
}

export function computeAsymmetryAndSnapshots(
  scopedMatches: AnalyzedMatch[],
  scopedSummary: TeamAggregateSummary
): TeamAsymmetryResult {
  const analyzedMatchCount = scopedMatches.length;
  const acc: AsymmetryAccum = {
    teamValDeathsSum: 0,
    teamTotDeathsSum: 0,
    teamEffRatioSum: 0,
    teamIsoDeathsSum: 0,
    teamPreObjDeathsSum: 0,
    laneSpreadSum: 0,
    asymmetricMatchCount: 0,
    weakSideMatchCount: 0,
    weakSideIsoSum: 0,
    weakSideValSum: 0,
    weakSideTotDeathsSum: 0,
    strongSideMatchCount: 0,
    strongSideObjWinTotal: 0,
    strongSideObjWinPrep: 0,
    strongSideObjSecured: 0,
  };

  const matchSnapshots = scopedMatches.map((m) => accumulateMatchSnapshot(m, acc));
  const {
    teamValDeathsSum,
    teamTotDeathsSum,
    teamEffRatioSum,
    teamIsoDeathsSum,
    teamPreObjDeathsSum,
    laneSpreadSum,
    asymmetricMatchCount,
    weakSideMatchCount,
    weakSideIsoSum,
    weakSideValSum,
    weakSideTotDeathsSum,
    strongSideMatchCount,
    strongSideObjWinTotal,
    strongSideObjWinPrep,
    strongSideObjSecured,
  } = acc;

  const teamValueDeathRate =
    teamTotDeathsSum > 0 ? Math.round((teamValDeathsSum / teamTotDeathsSum) * 100) : 0;
  const teamEffectiveDmgRatio = Math.round(teamEffRatioSum / analyzedMatchCount);
  const avgTeamIsoDeaths = Math.round((teamIsoDeathsSum / analyzedMatchCount) * 10) / 10;
  const avgTeamPreObjDeaths = Math.round((teamPreObjDeathsSum / analyzedMatchCount) * 10) / 10;

  const avgLaneSpread15 = Math.round(laneSpreadSum / analyzedMatchCount);
  const weakSideAvgIsolatedDeaths =
    weakSideMatchCount > 0
      ? Math.round((weakSideIsoSum / weakSideMatchCount) * 10) / 10
      : Math.round((avgTeamIsoDeaths / 5) * 10) / 10;
  const weakSideValueDeathRate =
    weakSideTotDeathsSum > 0
      ? Math.round((weakSideValSum / weakSideTotDeathsSum) * 100)
      : teamValueDeathRate;
  const weakSideResilienceScore = Math.max(
    28,
    Math.min(
      96,
      Math.round(76 - weakSideAvgIsolatedDeaths * 14 + (weakSideValueDeathRate - 35) * 0.45)
    )
  );

  const strongSideObjVisionRate =
    strongSideObjWinTotal > 0
      ? Math.round((strongSideObjWinPrep / strongSideObjWinTotal) * 100)
      : scopedSummary.objectiveVisionScoreRate;
  const strongSideObjSecureRate =
    strongSideObjWinTotal > 0
      ? Math.round((strongSideObjSecured / strongSideObjWinTotal) * 100)
      : scopedSummary.objectiveSecureRate;
  const strongSideConversionScore = Math.max(
    30,
    Math.min(96, Math.round(strongSideObjSecureRate * 0.55 + strongSideObjVisionRate * 0.45))
  );

  const weakSideHeadline =
    weakSideResilienceScore >= 70
      ? '상대가 강한 라인에서도 무너지지 않는 안정적인 약사이드 버티기'
      : weakSideAvgIsolatedDeaths >= 1.5
        ? '약사이드 고립 데스만 줄이면 반대편 이득이 곧바로 승리로 연결'
        : '약사이드 압박을 팀 교환(크로스맵)으로 전환할 성장 여지가 큼';

  const weakSideCoaching =
    weakSideMatchCount === 0
      ? '최근 경기에서는 크게 밀린 약사이드 없이 전 라인이 고르게 버텨주었습니다. 향후 상위 티어 라이너를 만나더라도 무리한 맞딜 대신 웨이브 정리와 정글 반대편 설계를 유지하면 됩니다.'
      : weakSideResilienceScore >= 70
        ? `상대 라이너가 강했던 ${weakSideMatchCount}경기에서 약사이드 고립 데스가 경기당 ${weakSideAvgIsolatedDeaths}회로 잘 억제되었고, 데스의 ${weakSideValueDeathRate}%가 팀 이득으로 이어졌습니다. 이 버티기 감각이 우리 팀의 큰 자산입니다.`
        : `상대 라이너가 강했던 ${weakSideMatchCount}경기에서 약사이드 고립 데스가 평균 ${weakSideAvgIsolatedDeaths}회 발생했습니다. 상대가 강한 라인을 억지로 풀어주기보다, 약사이드는 2차 타워 시야만 지키고 강사이드 쪽에서 4:3 숫적 우위를 만드는 팀 설계로 전환하면 승률이 크게 오릅니다.`;

  const strongSideHeadline =
    strongSideConversionScore >= 65
      ? '유리한 라인 주도권을 오브젝트 선합류와 확보로 잘 굴리는 스노우볼 감각'
      : '라인전 우위 대비 오브젝트 선합류·확보 전환율을 높이면 폭발적 성장 가능';

  const strongSideCoaching =
    strongSideMatchCount === 0
      ? '최근 경기에서는 뚜렷한 강사이드 우위가 적었지만, 유리한 매치업을 잡았을 때 웨이브를 먼저 밀고 3인이 먼저 강가로 합류해 첫 유충·드래곤을 잠그는 루틴을 맞춰두면 스노우볼 속도가 확 달라집니다.'
      : strongSideConversionScore >= 65
        ? `우리가 강했던 라인이 나온 ${strongSideMatchCount}경기에서 오브젝트 확보율 ${strongSideObjSecureRate}%로 주도권을 팀 이득으로 잘 환전했습니다.`
        : `우리가 강했던 라인이 나온 ${strongSideMatchCount}경기에서도 오브젝트 확보율이 ${strongSideObjSecureRate}%에 머물렀습니다. 강사이드가 웨이브를 먼저 민 직후 3인이 함께 강가로 선합류하면 같은 라인전 우위로도 승률이 훨씬 높아집니다.`;

  return {
    asymmetry: {
      asymmetricMatchCount,
      totalAnalyzedCount: analyzedMatchCount,
      avgLaneSpread15,
      weakSideMatchCount,
      weakSideAvgIsolatedDeaths,
      weakSideValueDeathRate,
      weakSideResilienceScore,
      weakSideHeadline,
      weakSideCoaching,
      weakSideVoiceCue:
        '“내 라인 상대가 세서 버틸게, 정글·서폿은 유리한 반대편 유충/용 턴으로 굴려줘!”',
      strongSideMatchCount,
      strongSideObjVisionRate,
      strongSideObjSecureRate,
      strongSideConversionScore,
      strongSideHeadline,
      strongSideCoaching,
      strongSideVoiceCue:
        '“우리 라인 주도권 있어! 웨이브 먼저 박고 30초 전에 유충/용 강가로 먼저 합류하자!”',
      matchSnapshots,
    },
    matchSnapshots,
    teamValueDeathRate,
    teamEffectiveDmgRatio,
    avgTeamIsoDeaths,
    avgTeamPreObjDeaths,
  };
}
