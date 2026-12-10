import { ROLE_LABELS, ROLES } from '../../types/analytics.ts';
import type {
  AnalyzedMatch,
  Role,
  RosterMember,
  TeamCoachingBriefing,
  TeamCoachingHorizon,
  TeamCoachingPoint,
  TeamGameStateCoaching,
  TeamLaneAsymmetryAnalysis,
  TeamMatchSnapshot,
  TeamPhaseCoachingItem,
  TeamVoiceCallPromise,
} from '../../types/analytics.ts';
import {
  computeTeamFourPillarSummary,
  evaluateMatchFourPillars,
} from '../winPillars.ts';
import { formatSigned } from './formatters.ts';
import { getGoldAtMinute, getMatchTeamImpact } from './matchDiagnosis.ts';
import { computeTeamAnalytics } from './teamAnalytics.ts';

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
  const fourPillarSummary = computeTeamFourPillarSummary(scopedMatches);

  if (analyzedMatchCount === 0) {
    return {
      horizon,
      analyzedMatchCount: 0,
      totalFlexMatchCount: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      overallWinRate: 0,
      winRateDeltaFromAll: 0,
      avgGoldDiff15: 0,
      objectiveVisionRate: 0,
      objectiveSecureRate: 0,
      avgObjNumAdv: null,
      avgPreObjDeaths: 0,
      avgTfSurvival: 0,
      fourPillarThreePlusRate: 0,
      teamValueDeathRate: 0,
      teamEffectiveDmgRatio: 0,
      bannerTitle: '데이터 분석 대기 · 자유랭크 경기를 동기화하면 팀 코칭이 시작됩니다',
      bannerSummary:
        '최근 자유랭크 5:5 경기를 불러오면 강사이드·약사이드 운영, 초반 유리/불리 구도별 대처, 시간대별 팀 호흡과 다음 판 보이스 콜 약속 3가지를 자동으로 브리핑합니다.',
      growthDirectionTag: '동기화 대기',
      strengths: [],
      growthPoints: [],
      asymmetry: {
        asymmetricMatchCount: 0,
        totalAnalyzedCount: 0,
        avgLaneSpread15: 0,
        weakSideMatchCount: 0,
        weakSideAvgIsolatedDeaths: 0,
        weakSideValueDeathRate: 0,
        weakSideResilienceScore: 50,
        weakSideHeadline: '약사이드 데이터 대기 중',
        weakSideCoaching: '최근 경기가 쌓이면 상대가 강한 라인을 팀이 어떻게 커버했는지 진단합니다.',
        weakSideVoiceCue: '약사이드 압박 시 타워 허깅 + 반대편 오브젝트/포탑 교환 콜',
        strongSideMatchCount: 0,
        strongSideObjVisionRate: 0,
        strongSideObjSecureRate: 0,
        strongSideConversionScore: 50,
        strongSideHeadline: '강사이드 데이터 대기 중',
        strongSideCoaching: '최근 경기가 쌓이면 유리한 라인의 주도권을 오브젝트로 전환한 효율을 진단합니다.',
        strongSideVoiceCue: '강사이드 라인전 우위 시 14분 전 유충·전령·첫 용 선시야 합류 콜',
        matchSnapshots: [],
      },
      gameState: {
        aheadCount: 0,
        aheadWins: 0,
        aheadWinRate: 0,
        aheadThrowCount: 0,
        aheadAvgPreObjDeaths: 0,
        aheadObjSecureRate: 0,
        aheadHeadline: '유리한 출발 표본 대기',
        aheadStrength: '초반 리드 경기 기록이 쌓이면 굳히기 강점을 진단합니다.',
        aheadGrowthPoint: '오브젝트 60초 전 시야 선점과 합류 템포가 핵심입니다.',
        aheadPlaybook: '유리할수록 오브젝트 60초 전 3인 시야 장악 → 단독 전진 금지',
        behindCount: 0,
        behindWins: 0,
        behindWinRate: 0,
        behindAvgGoldSwing15to25: 0,
        behindValueDeathRate: 0,
        behindEffectiveDmgRatio: 0,
        behindAvgIsolatedDeaths: 0,
        behindHeadline: '불리한 출발 표본 대기',
        behindStrength: '강팀 상대 열세 경기 기록이 쌓이면 버티기·역전 잠재력을 분석합니다.',
        behindGrowthPoint: '2차 포탑 시야선 유지와 한타 화력 집중이 역전의 열쇠입니다.',
        behindPlaybook: '불리할수록 사이드 단독 푸시 중단 → 시야 방어선에서 상대 진입 받아치기',
      },
      phases: [],
      voiceCallPromises: [],
      recentMatches: [],
      winLossAnalysis: scopedSummary.winLossAnalysis,
    };
  }

  const wins = scopedSummary.wins;
  const losses = analyzedMatchCount - wins;
  const winRate = scopedSummary.winRate;
  const overallWinRate = overallSummary.winRate;
  const winRateDeltaFromAll = Math.round((winRate - overallWinRate) * 10) / 10;

  // Aggregate meaningful impact & per-match snapshots
  let teamValDeathsSum = 0;
  let teamTotDeathsSum = 0;
  let teamEffRatioSum = 0;
  let teamIsoDeathsSum = 0;
  let teamPreObjDeathsSum = 0;

  let laneSpreadSum = 0;
  let asymmetricMatchCount = 0;

  let weakSideMatchCount = 0;
  let weakSideIsoSum = 0;
  let weakSideValSum = 0;
  let weakSideTotDeathsSum = 0;

  let strongSideMatchCount = 0;
  let strongSideObjWinTotal = 0;
  let strongSideObjWinPrep = 0;
  let strongSideObjSecured = 0;

  const matchSnapshots: TeamMatchSnapshot[] = scopedMatches.map((m) => {
    const impact = getMatchTeamImpact(m);
    teamValDeathsSum += impact.valueDeaths;
    teamTotDeathsSum += impact.totalDeaths;
    teamEffRatioSum += impact.effectiveDamageRatio;
    teamIsoDeathsSum += impact.totalIsolatedDeaths;
    teamPreObjDeathsSum += impact.totalPreObjDeaths;

    const sortedByLaneGold = [...m.players].sort((a, b) => b.goldDiff15 - a.goldDiff15);
    const strongPlayer = sortedByLaneGold[0] || null;
    const weakPlayer = sortedByLaneGold[sortedByLaneGold.length - 1] || null;
    const strongGold15 = strongPlayer ? Math.round(strongPlayer.goldDiff15) : 0;
    const weakGold15 = weakPlayer ? Math.round(weakPlayer.goldDiff15) : 0;
    const laneSpread15 = strongPlayer && weakPlayer ? strongGold15 - weakGold15 : 0;
    const isAsymmetric =
      laneSpread15 >= 1100 || (strongGold15 >= 500 && weakGold15 <= -500);

    laneSpreadSum += laneSpread15;
    if (isAsymmetric) asymmetricMatchCount += 1;

    if (weakPlayer && weakGold15 <= -350) {
      weakSideMatchCount += 1;
      weakSideIsoSum += weakPlayer.isolatedDeaths || 0;
      const wpDeaths = Math.max(0, weakPlayer.totalDeaths ?? weakPlayer.deaths ?? 0);
      weakSideTotDeathsSum += wpDeaths;
      weakSideValSum += weakPlayer.valueDeaths ?? 0;
    }

    const objTotal = m.objectiveWindows.length;
    const objSecured = m.objectiveWindows.filter((o) => o.securedByUs).length;
    const objPrep = m.objectiveWindows.filter(
      (o) => o.allyWardsPlaced60s + o.allyWardsCleared60s >= 2
    ).length;
    const objectiveSecureRate =
      objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0;

    if (strongPlayer && strongGold15 >= 350) {
      strongSideMatchCount += 1;
      strongSideObjWinTotal += objTotal;
      strongSideObjWinPrep += objPrep;
      strongSideObjSecured += objSecured;
    }

    const startState: 'ahead' | 'behind' = m.goldDiff15 >= 0 ? 'ahead' : 'behind';
    let oneLineSummary = '';
    if (m.win && startState === 'ahead') {
      oneLineSummary = '초반 주도권을 끝까지 지켜낸 깔끔한 승리';
    } else if (m.win && startState === 'behind') {
      oneLineSummary = '불리한 초반을 팀 호흡으로 뒤집은 역전승';
    } else if (!m.win && m.throwPoint) {
      oneLineSummary = `유리했던 흐름 속 ${m.throwPoint.minute}분대 분기점 아쉬움`;
    } else if (!m.win && isAsymmetric) {
      oneLineSummary = '라인 격차 비대칭 구도에서의 운영 학습 경기';
    } else {
      oneLineSummary = '강팀 압박 속 중반 시야·합류 보완 과제 발견';
    }

    const fourPillarsEval = evaluateMatchFourPillars(m);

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
      oneLineSummary,
    };
  });

  const teamValueDeathRate =
    teamTotDeathsSum > 0 ? Math.round((teamValDeathsSum / teamTotDeathsSum) * 100) : 0;
  const teamEffectiveDmgRatio = Math.round(teamEffRatioSum / analyzedMatchCount);
  const avgTeamIsoDeaths =
    Math.round((teamIsoDeathsSum / analyzedMatchCount) * 10) / 10;
  const avgTeamPreObjDeaths =
    Math.round((teamPreObjDeathsSum / analyzedMatchCount) * 10) / 10;

  // --- 1. Lane Asymmetry (Strong-Side vs Weak-Side) Coaching ---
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
      Math.round(
        76 - weakSideAvgIsolatedDeaths * 14 + (weakSideValueDeathRate - 35) * 0.45
      )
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
    Math.min(
      96,
      Math.round(strongSideObjSecureRate * 0.55 + strongSideObjVisionRate * 0.45)
    )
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

  const weakSideVoiceCue =
    '“내 라인 상대가 세서 버틸게, 정글·서폿은 유리한 반대편 유충/용 턴으로 굴려줘!”';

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

  const strongSideVoiceCue =
    '“우리 라인 주도권 있어! 웨이브 먼저 박고 30초 전에 유충/용 강가로 먼저 합류하자!”';

  const asymmetry: TeamLaneAsymmetryAnalysis = {
    asymmetricMatchCount,
    totalAnalyzedCount: analyzedMatchCount,
    avgLaneSpread15,
    weakSideMatchCount,
    weakSideAvgIsolatedDeaths,
    weakSideValueDeathRate,
    weakSideResilienceScore,
    weakSideHeadline,
    weakSideCoaching,
    weakSideVoiceCue,
    strongSideMatchCount,
    strongSideObjVisionRate,
    strongSideObjSecureRate,
    strongSideConversionScore,
    strongSideHeadline,
    strongSideCoaching,
    strongSideVoiceCue,
    matchSnapshots,
  };

  // --- 2. Ahead-at-15 vs Behind-at-15 Game-State Coaching ---
  const aheadMatches = scopedMatches.filter((m) => m.goldDiff15 >= 0);
  const behindMatches = scopedMatches.filter((m) => m.goldDiff15 < 0);

  const aheadCount = aheadMatches.length;
  const aheadWins = aheadMatches.filter((m) => m.win).length;
  const aheadWinRate =
    aheadCount > 0 ? Math.round((aheadWins / aheadCount) * 100) : 0;
  const aheadThrowCount = aheadMatches.filter((m) => Boolean(m.throwPoint)).length;
  const aheadAvgPreObjDeaths =
    aheadCount > 0
      ? Math.round(
          (aheadMatches.reduce(
            (acc, m) => acc + getMatchTeamImpact(m).totalPreObjDeaths,
            0
          ) /
            aheadCount) *
            10
        ) / 10
      : 0;
  const aheadObjTotal = aheadMatches.reduce(
    (acc, m) => acc + m.objectiveWindows.length,
    0
  );
  const aheadObjSec = aheadMatches.reduce(
    (acc, m) => acc + m.objectiveWindows.filter((o) => o.securedByUs).length,
    0
  );
  const aheadObjSecureRate =
    aheadObjTotal > 0 ? Math.round((aheadObjSec / aheadObjTotal) * 100) : 0;

  const aheadHeadline =
    aheadCount === 0
      ? '최근 경기들은 대부분 초반 열세에서 출발 (강팀 매치업 구간)'
      : aheadThrowCount > 0 || aheadWinRate < 70
        ? `초반 리드 잡는 힘은 이미 충분, 중반 굳히기 완성도만 올리면 바로 연승`
        : `초반 리드를 확실하게 승리로 잠그는 탄탄한 스노우볼 완성도`;

  const aheadStrength =
    aheadCount === 0
      ? '초반부터 어려운 상대를 자주 만났지만, 유리한 출발을 잡았을 때 굴릴 수 있는 팀 한타 화력은 충분히 검증되어 있습니다.'
      : `초반 유리하게 출발한 ${aheadCount}경기에서 승률 ${aheadWinRate}% · 오브젝트 확보율 ${aheadObjSecureRate}%를 기록하며 주도권을 팀 운영으로 연결했습니다.`;

  const aheadGrowthPoint =
    aheadCount === 0
      ? '다음에 초반 리드를 잡으면 급하게 다이브하기보다 1분 전 시야 장악으로 상대의 역전 각을 원천 차단하는 루틴이 핵심입니다.'
      : aheadThrowCount > 0
        ? `유리했던 경기 중 ${aheadThrowCount}판에서 중반 역전 흐름(오브젝트 직전 데스 평균 ${aheadAvgPreObjDeaths}회)이 있었습니다. 리드할수록 혼자 시야를 뚫지 않고 3인 동반 시야 장악만 지켜도 굳히기 승률이 90% 가까이 올라갑니다.`
        : `오브젝트 직전 데스(평균 ${aheadAvgPreObjDeaths}회)를 1회 이하로 유지하면서 바론 시야 압박 속도를 한 박자만 더 당기면 훨씬 깔끔하게 경기를 마무리할 수 있습니다.`;

  const aheadPlaybook =
    '유리할 때 팀 약속: 오브젝트 60초 전 3인 시야 선점 → 상대 들어오는 길목에서 기다렸다가 깔끔하게 마무리';

  const behindCount = behindMatches.length;
  const behindWins = behindMatches.filter((m) => m.win).length;
  const behindWinRate =
    behindCount > 0 ? Math.round((behindWins / behindCount) * 100) : 0;
  const behindGoldSwingSum = behindMatches.reduce(
    (acc, m) => acc + (getGoldAtMinute(m, 25) - m.goldDiff15),
    0
  );
  const behindAvgGoldSwing15to25 =
    behindCount > 0 ? Math.round(behindGoldSwingSum / behindCount) : 0;
  const behindValD = behindMatches.reduce(
    (acc, m) => acc + getMatchTeamImpact(m).valueDeaths,
    0
  );
  const behindTotD = behindMatches.reduce(
    (acc, m) => acc + getMatchTeamImpact(m).totalDeaths,
    0
  );
  const behindValueDeathRate =
    behindTotD > 0 ? Math.round((behindValD / behindTotD) * 100) : teamValueDeathRate;
  const behindEffectiveDmgRatio =
    behindCount > 0
      ? Math.round(
          behindMatches.reduce(
            (acc, m) => acc + getMatchTeamImpact(m).effectiveDamageRatio,
            0
          ) / behindCount
        )
      : teamEffectiveDmgRatio;
  const behindAvgIsolatedDeaths =
    behindCount > 0
      ? Math.round(
          (behindMatches.reduce(
            (acc, m) => acc + getMatchTeamImpact(m).totalIsolatedDeaths,
            0
          ) /
            behindCount) *
            10
        ) / 10
      : avgTeamIsoDeaths;

  const behindHeadline =
    behindCount === 0
      ? '최근 경기 전 판에서 초반 15분 주도권을 빼앗기지 않은 탄탄한 출발'
      : behindWins > 0 || behindAvgGoldSwing15to25 > 0
        ? `강팀·열세 출발에도 중반에 격차를 좁혀내는 끈질긴 팀 회복력`
        : `초반 불리한 강팀 구도에서 '시야 방어선 & 고립 차단'으로 역전 각을 만들 시점`;

  const behindStrength =
    behindCount === 0
      ? '최근 경기에서 초반부터 밀린 판이 없었습니다. 상대 티어가 높은 판이 나오더라도 당황하지 않고 팀 합류로 버틸 기초 체력이 잡혀 있습니다.'
      : behindAvgGoldSwing15to25 >= 0
        ? `초반 열세였던 ${behindCount}경기에서 15→25분 사이 평균 ${formatSigned(behindAvgGoldSwing15to25)}G 격차를 좁혔고, 킬 직결 유효 딜 ${behindEffectiveDmgRatio}% · 가치 데스 ${behindValueDeathRate}%로 끝까지 반격 의지를 보여주었습니다.`
        : `강팀 상대로 초반이 불리했던 ${behindCount}경기에서도 팀 킬 직결 유효 딜 ${behindEffectiveDmgRatio}% · 의미 있는 희생 ${behindValueDeathRate}%를 유지하며 한타 반격의 불씨를 살렸습니다.`;

  const behindGrowthPoint =
    behindCount === 0
      ? '상위 티어 팀을 만나 초반 2천 골드 이상 뒤처졌을 때도, 2차 포탑 앞 와드선만 유지하며 코어 타이밍을 기다리는 팀 약속을 미리 정해두면 든든합니다.'
      : behindAvgIsolatedDeaths >= 4
        ? `불리한 판에서 팀 고립 데스가 경기당 ${behindAvgIsolatedDeaths}회로 늘어나며 역전 타이밍이 늦어졌습니다. 불리할수록 사이드 단독 전진을 멈추고 2차 포탑 방어선에서 상대의 무리한 진입을 받아치는 콜이 가장 큰 성장 레버입니다.`
        : `불리한 판에서 오브젝트를 전부 싸우기보다, 내줄 용은 과감히 내주고 반대편 웨이브·포탑 골드를 챙겨 2코어 타이밍 한타에 집중하면 역전 승률이 눈에 띄게 올라갑니다.`;

  const behindPlaybook =
    '불리할 때 팀 약속: 어두운 정글 단독 진입 금지 → 2차 포탑 시야선 방어 후 2코어 타이밍 역이니시 집중';

  const gameState: TeamGameStateCoaching = {
    aheadCount,
    aheadWins,
    aheadWinRate,
    aheadThrowCount,
    aheadAvgPreObjDeaths,
    aheadObjSecureRate,
    aheadHeadline,
    aheadStrength,
    aheadGrowthPoint,
    aheadPlaybook,
    behindCount,
    behindWins,
    behindWinRate,
    behindAvgGoldSwing15to25,
    behindValueDeathRate,
    behindEffectiveDmgRatio,
    behindAvgIsolatedDeaths,
    behindHeadline,
    behindStrength,
    behindGrowthPoint,
    behindPlaybook,
  };

  // --- 3. Phase-by-Phase Team Coaching (Early 0-15 / Mid 15-25 / Late 25+) ---
  const earlyScore =
    (scopedSummary.avgGoldDiff15 >= 300 ? 1 : scopedSummary.avgGoldDiff15 <= -500 ? -1 : 0) +
    (scopedSummary.earlySkirmishWinRate >= 55
      ? 1
      : scopedSummary.earlySkirmishWinRate < 45 && scopedSummary.earlySkirmishTotal > 0
        ? -1
        : 0);
  const earlyStatus: 'strength' | 'balanced' | 'growth' =
    earlyScore >= 1 ? 'strength' : earlyScore <= -1 ? 'growth' : 'balanced';

  const midGoldSwingAvg = Math.round(
    scopedMatches.reduce(
      (acc, m) => acc + (getGoldAtMinute(m, 25) - m.goldDiff15),
      0
    ) / analyzedMatchCount
  );
  const midScore =
    (scopedSummary.objectiveSecureRate >= 52 &&
    (fourPillarSummary.avgObjNumAdv === null || fourPillarSummary.avgObjNumAdv >= 0)
      ? 1
      : scopedSummary.objectiveSecureRate < 45 ||
          (fourPillarSummary.avgObjNumAdv !== null && fourPillarSummary.avgObjNumAdv < -0.2)
        ? -1
        : 0) +
    (avgTeamPreObjDeaths <= 4 && avgTeamIsoDeaths <= 3.5
      ? 1
      : avgTeamPreObjDeaths >= 5 || avgTeamIsoDeaths >= 5.5
        ? -1
        : 0);
  const midStatus: 'strength' | 'balanced' | 'growth' =
    midScore >= 1 ? 'strength' : midScore <= -1 ? 'growth' : 'balanced';

  const lateMatches = scopedMatches.filter((m) => m.gameDurationSec >= 1500);
  const lateTarget = lateMatches.length > 0 ? lateMatches : scopedMatches;
  const lateWins = lateTarget.filter((m) => m.win).length;
  const lateWinRate = Math.round((lateWins / lateTarget.length) * 100);
  const lateScore =
    (lateWinRate >= 60 ? 1 : lateWinRate < 45 ? -1 : 0) +
    (teamEffectiveDmgRatio >= 58 || teamValueDeathRate >= 45 ? 1 : 0) +
    (aheadThrowCount >= 2 ? -1 : 0);
  const lateStatus: 'strength' | 'balanced' | 'growth' =
    lateScore >= 1 ? 'strength' : lateScore <= -1 ? 'growth' : 'balanced';

  const statusLabelMap: Record<'strength' | 'balanced' | 'growth', string> = {
    strength: '팀 강점 구간',
    balanced: '안정 · 성장 중',
    growth: '핵심 성장 구간',
  };

  const midNumAdvDisplay =
    fourPillarSummary.avgObjNumAdv !== null
      ? `${fourPillarSummary.avgObjNumAdv >= 0 ? '+' : ''}${fourPillarSummary.avgObjNumAdv.toFixed(2)}명`
      : `${scopedSummary.objectiveSecureRate}%`;

  const phases: TeamPhaseCoachingItem[] = [
    {
      phaseKey: 'early',
      phaseLabel: '초반 설계',
      timeWindow: '0–15분',
      status: earlyStatus,
      statusLabel: statusLabelMap[earlyStatus],
      headline:
        earlyStatus === 'strength'
          ? '초반 교전 합류와 15분 라인 주도권이 탄탄한 출발'
          : earlyStatus === 'balanced'
            ? '티어 편차 속에서도 초반 균형을 잘 맞추는 안정적 출발'
            : '상대 강한 라인을 피하고 강사이드 중심 합류로 초반 반등 가능',
      metrics: [
        {
          label: '15분 팀 골드',
          value: `${formatSigned(scopedSummary.avgGoldDiff15)}G`,
        },
        {
          label: '초반 교전 승률',
          value:
            scopedSummary.earlySkirmishTotal > 0
              ? `${scopedSummary.earlySkirmishWinRate}%`
              : '-',
        },
        {
          label: '평균 합류 인원',
          value:
            scopedSummary.earlySkirmishTotal > 0
              ? `${scopedSummary.avgSkirmishAllyJoiners}명`
              : '-',
        },
      ],
      didWell:
        scopedSummary.earlySkirmishTotal > 0 && scopedSummary.avgSkirmishAllyJoiners >= 2.6
          ? `15분 전 소규모 교전에 평균 ${scopedSummary.avgSkirmishAllyJoiners}명이 빠르게 호응하며(${scopedSummary.earlySkirmishWinRate}% 승률) 팀 합류 의지가 돋보였습니다.`
          : scopedSummary.avgGoldDiff15 >= 0
            ? `15분 평균 ${formatSigned(scopedSummary.avgGoldDiff15)}G로 초반 체급 싸움에서 밀리지 않고 출발했습니다.`
            : `라인별 실력 차이가 있는 매치업에서도 초반부터 무리하게 무너지지 않고 다음 페이즈를 준비했습니다.`,
      growthPoint:
        scopedSummary.avgGoldDiff15 < 0
          ? '15분 전 불리한 라인 싸움에 억지 합류하기보다, 유리한 라인(강사이드) 쪽 유충·바위게로 3인 동선을 모으면 초반 손실이 절반 이하로 줄어듭니다.'
          : '초반에 잡은 소규모 교전 승리를 바로 포탑 방패나 첫 유충/용 선합류로 연결하는 후속 콜을 더하면 스노우볼이 훨씬 커집니다.',
    },
    {
      phaseKey: 'mid',
      phaseLabel: '중반 운영 · 오브젝트',
      timeWindow: '15–25분',
      status: midStatus,
      statusLabel: statusLabelMap[midStatus],
      headline:
        midStatus === 'strength'
          ? '오브젝트 선합류 인원 우세와 팀 리듬이 빛나는 핵심 강점 구간'
          : midStatus === 'balanced'
            ? '오브젝트 선합류 타이밍과 직전 데스 억제만 맞추면 확실한 우위 구간'
            : '오브젝트 선합류 인원 우세 확보와 직전 데스 차단으로 승률 급상승 구간',
      metrics: [
        {
          label: fourPillarSummary.avgObjNumAdv !== null ? '오브젝트 합류차' : '오브젝트 확보율',
          value: midNumAdvDisplay,
        },
        {
          label: '15→25분 골드 흐름',
          value: `${formatSigned(midGoldSwingAvg)}G`,
        },
        {
          label: '오브젝트 직전 데스',
          value: `${avgTeamPreObjDeaths}회/판`,
        },
      ],
      didWell:
        scopedSummary.objectiveSecureRate >= 52
          ? `중반 주요 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}%${
              fourPillarSummary.avgObjNumAdv !== null
                ? ` · 합류 인원차 ${midNumAdvDisplay}`
                : ''
            }로 팀 단위 선합류·교전 집중력을 보여주었습니다.`
          : midGoldSwingAvg >= 0
            ? `15분에서 25분 사이 팀 골드를 평균 ${formatSigned(midGoldSwingAvg)}G 끌어올리며 중반 운영 전환력을 입증했습니다.`
            : `중반 교전에서 팀원 간 스킬 연계와 오브젝트 경합 의지가 꾸준히 유지되었습니다.`,
      growthPoint:
        (fourPillarSummary.avgObjNumAdv !== null && fourPillarSummary.avgObjNumAdv < 0) ||
        avgTeamPreObjDeaths > 4
          ? `오브젝트 45초 전 단독 잘림(${avgTeamPreObjDeaths}회/판)을 4회 이하로 줄이고, 용·전령 30초 전엔 아군 3~4인이 먼저 모여 수적 우세(${midNumAdvDisplay})를 만드는 약속만 지켜도 한타 난이도가 확 낮아집니다.`
          : `팀 고립 데스(경기당 ${avgTeamIsoDeaths}회)를 3회 이하로 낮추기 위해, 사이드 웨이브를 밀 때 아군 본대 위치를 먼저 확인하는 5초 체크 콜을 추천합니다.`,
    },
    {
      phaseKey: 'late',
      phaseLabel: '후반 한타 · 마무리',
      timeWindow: '25분+',
      status: lateStatus,
      statusLabel: statusLabelMap[lateStatus],
      headline:
        lateStatus === 'strength'
          ? '고순도 유효 딜과 가치 있는 희생으로 한타를 매듭짓는 저력'
          : lateStatus === 'balanced'
            ? '후반 한타 집중력은 준수, 오브젝트 직전 합류 타이밍 보강 구간'
            : '후반 오브젝트 직전 데스 억제와 타겟 집중으로 승부처 뒤집기 가능',
      metrics: [
        {
          label: '킬 직결 유효 딜',
          value: `${teamEffectiveDmgRatio}%`,
        },
        {
          label: '가치 데스 비중',
          value: `${teamValueDeathRate}%`,
        },
        {
          label: aheadCount > 0 ? '리드 굳히기' : '25분+ 승률',
          value: aheadCount > 0 ? `${aheadWinRate}%` : `${lateWinRate}%`,
        },
      ],
      didWell:
        teamEffectiveDmgRatio >= 56
          ? `팀 전체 딜량의 약 ${teamEffectiveDmgRatio}%가 실제 킬 처치로 직결되고 가치 데스 비중도 ${teamValueDeathRate}%에 달해, 후반 교전 집중력이 매우 실속 있습니다.`
          : `25분 이후 장기전에서도 승률 ${lateWinRate}%를 기록하며 끝까지 집중력을 잃지 않는 팀 저력을 보여주었습니다.`,
      growthPoint:
        aheadThrowCount > 0
          ? `유리했던 판의 후반 분기점(${aheadThrowCount}회)을 막기 위해 바론·장로 45초 전부터 절대 흩어지지 않고 5인 동선을 묶는 콜이 가장 효과적입니다.`
          : `후반 한타에서 먼저 물렸을 때도 어그로를 분산시키며 딜러진의 킬 직결 유효 딜(${teamEffectiveDmgRatio}%)을 극대화하는 포커싱 콜을 맞추면 승률이 한층 올라갑니다.`,
    },
  ];

  // --- 4. Team Strengths (2-3) & Growth Points (2-3) ---
  const strengths: TeamCoachingPoint[] = [];
  const growthPoints: TeamCoachingPoint[] = [];

  if (scopedSummary.earlySkirmishTotal > 0 && scopedSummary.earlySkirmishWinRate >= 52) {
    strengths.push({
      key: 'team_str_skirmish',
      category: '팀 합류 호흡',
      title: '초반 소규모 교전에서 먼저 모여 이득을 만드는 팀 기동력',
      evidence: `초반 교전 승률 ${scopedSummary.earlySkirmishWinRate}% · 평균 ${scopedSummary.avgSkirmishAllyJoiners}명 합류`,
      coachingNote:
        '개별 라인전 티어 차이를 팀 합류 속도로 덮어낼 수 있는 훌륭한 강점입니다. 이 호흡을 강사이드 오브젝트 턴과 묶으면 파괴력이 배가됩니다.',
    });
  }
  if (teamEffectiveDmgRatio >= 55 || teamValueDeathRate >= 42) {
    strengths.push({
      key: 'team_str_impact',
      category: '실속 있는 교전 기여',
      title: '단순 수치 너머 실제 킬·오브젝트로 연결되는 팀 한타 효율',
      evidence: `킬 직결 유효 딜 ${teamEffectiveDmgRatio}% · 가치 있는 희생 데스 ${teamValueDeathRate}%`,
      coachingNote:
        '허수 포킹이나 의미 없는 데스보다 팀 전체 이득으로 이어지는 교전 비율이 높습니다. 불리한 구도에서도 한타 한 번으로 역전할 저력이 충분합니다.',
    });
  }
  if (scopedSummary.objectiveSecureRate >= 52 || (fourPillarSummary.avgObjNumAdv ?? -1) >= 0) {
    const numAdvLabel =
      fourPillarSummary.avgObjNumAdv !== null
        ? `합류 인원차 ${fourPillarSummary.avgObjNumAdv >= 0 ? '+' : ''}${fourPillarSummary.avgObjNumAdv.toFixed(2)}명`
        : '오브젝트 합류 우세';
    strengths.push({
      key: 'team_str_obj',
      category: '② 오브젝트 합류 설계',
      title: '주요 오브젝트 타이밍에 먼저 인원을 모아 수적 우세로 확보',
      evidence: `오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · ${numAdvLabel}`,
      coachingNote:
        '라인전 변수가 큰 자유랭크에서 먼저 합류해 수적 우세로 오브젝트를 챙기는 습관은 장기 승률을 지켜주는 핵심 기둥입니다.',
    });
  }
  if (behindCount > 0 && (behindWins > 0 || behindAvgGoldSwing15to25 >= 0)) {
    strengths.push({
      key: 'team_str_resilience',
      category: '강팀 상대 회복력',
      title: '초반 열세 구도에서도 쉽게 무너지지 않는 중반 반등 저력',
      evidence: `열세 출발 ${behindCount}판 중 ${behindWins}승 · 15→25분 ${formatSigned(behindAvgGoldSwing15to25)}G 회복`,
      coachingNote:
        '상대 라이너가 강한 판에서도 멘탈과 팀 호흡을 유지하며 후반 기회를 만드는 힘이 확인되었습니다.',
    });
  }
  if (strengths.length < 2) {
    strengths.push({
      key: 'team_str_tf_survival',
      category: '④ 한타 생존 · 마무리',
      title: '교전에서 끝까지 살아남아 포탑·오브젝트로 연결하는 팀 집중력',
      evidence: `팀 한타 생존율 ${fourPillarSummary.avgTfSurvival}% · 유효 딜 ${fourPillarSummary.avgEffDmgRatio}%`,
      coachingNote:
        '한타 생존율 60% 이상을 유지하면 킬 교환 직후 곧바로 포탑과 바론으로 게임을 닫을 수 있습니다.',
    });
  }
  if (strengths.length < 2) {
    strengths.push({
      key: 'team_str_base_lane',
      category: '① 초반 기반 잠재력',
      title: '강사이드 라인을 중심으로 주도권을 만들어내는 초반 성장 가능성',
      evidence: `15분 평균 팀 골드 ${formatSigned(scopedSummary.avgGoldDiff15)}G · 14분 전 데스 ${fourPillarSummary.avgEarlyDeaths14m}회`,
      coachingNote:
        '초반 15분 골드를 0G 이상으로 버티며 유리한 라인의 턴을 오브젝트로 모으면 승률이 빠르게 올라갑니다.',
    });
  }

  // Growth Points (strictly 4-Pillar aligned — NO excluded noise metrics)
  if (
    (fourPillarSummary.avgObjNumAdv !== null && fourPillarSummary.avgObjNumAdv < 0.2) ||
    scopedSummary.objectiveSecureRate < 55
  ) {
    const numAdvText =
      fourPillarSummary.avgObjNumAdv !== null
        ? `${fourPillarSummary.avgObjNumAdv >= 0 ? '+' : ''}${fourPillarSummary.avgObjNumAdv.toFixed(2)}명`
        : '-';
    growthPoints.push({
      key: 'team_grow_obj_numadv',
      category: '② 오브젝트 선합류 인원 우세',
      title: '용·유충 40~60초 전 웨이브 정리 후 상대보다 먼저 인원 모으기',
      evidence: `현재 합류 인원차 ${numAdvText} · 확보율 ${scopedSummary.objectiveSecureRate}% → 목표 아군 ≥ 상대`,
      coachingNote:
        '단순 와드 개수보다 오브젝트 시작 전 먼저 모여 수적 우세를 만드는 것이 우리 팀 승패를 압도적으로 가릅니다.',
    });
  }
  if (avgTeamPreObjDeaths > 4 || aheadThrowCount > 0) {
    growthPoints.push({
      key: 'team_grow_risk_preobj',
      category: '③ 리스크 관리 · 직전 데스 억제',
      title: '오브젝트 1분 전 단독 시야 체크·사이드 전진 금지로 4회 이하 억제',
      evidence: `오브젝트 직전 데스 ${avgTeamPreObjDeaths}회/판 · 손해 데스 ${fourPillarSummary.avgCostlyDeaths}회/판`,
      coachingNote:
        '오브젝트 직전 잘림을 경기당 4회 이하로만 막아도 유리한 판 굳히기와 역전 방어가 동시에 안정됩니다.',
    });
  }
  if (fourPillarSummary.avgTfSurvival < 60) {
    growthPoints.push({
      key: 'team_grow_tf_survival',
      category: '④ 한타 생존율 · 마무리',
      title: '한타 생존율 60%+ 유지 및 승리 직후 포탑·바론 즉시 전환',
      evidence: `현재 팀 한타 생존율 ${fourPillarSummary.avgTfSurvival}% (목표 ≥ 60%) · 유효 딜 ${fourPillarSummary.avgEffDmgRatio}%`,
      coachingNote:
        '한타에서 살아서 나와야 포탑과 바론으로 게임을 닫을 수 있습니다. 무리한 추격보다 생존 후 철거 전환을 우선하세요.',
    });
  }
  if (avgTeamIsoDeaths >= 3.5 || weakSideAvgIsolatedDeaths >= 1.2) {
    growthPoints.push({
      key: 'team_grow_weakside_iso',
      category: '③ 약사이드 보호 · 고립 차단',
      title: '상대가 강한 라인(약사이드)과 중반 사이드 단독 전진 시 5초 위치 체크',
      evidence: `팀 고립 데스 경기당 ${avgTeamIsoDeaths}회 · 약사이드 고립 ${weakSideAvgIsolatedDeaths}회`,
      coachingNote:
        '약사이드에서 1~2번의 고립 데스만 줄여도 반대편 강사이드가 벌어온 골드가 온전히 스노우볼로 이어집니다.',
    });
  }
  if (growthPoints.length < 2) {
    growthPoints.push({
      key: 'team_grow_focus_fire',
      category: '④ 한타 타겟 집중 콜',
      title: '교전 시작 3초 전 1순위 타겟 지정으로 킬 직결 유효 딜 극대화',
      evidence: `현재 팀 유효 딜 ${teamEffectiveDmgRatio}% · 한타 생존율 ${fourPillarSummary.avgTfSurvival}%`,
      coachingNote:
        '같은 화력이라도 한 대상을 먼저 끊어내고 살아남는 콜을 맞추면 교전 후 오브젝트 전환력이 크게 올라갑니다.',
    });
  }

  // --- 5. Next-Game 3 In-Game Voice-Call Promises (4-Pillar Aligned) ---
  const voiceCandidates: Array<TeamVoiceCallPromise & { score: number }> = [
    {
      key: 'voice_obj_numadv',
      timingTag: '오브젝트 40~60초 전',
      title: '오브젝트 50초 전 웨이브 선푸시 → 수적 우세 선합류 콜',
      voiceScript:
        '“용/유충 50초 전! 라인 먼저 박고 상대보다 먼저 4명 모여서 인원 우세 잡고 시작하자!”',
      whyNow: `최근 ${analyzedMatchCount}경기 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · 합류 인원 우세가 승률을 가장 크게 가름`,
      currentValue:
        fourPillarSummary.avgObjNumAdv !== null
          ? `인원차 ${fourPillarSummary.avgObjNumAdv >= 0 ? '+' : ''}${fourPillarSummary.avgObjNumAdv.toFixed(2)}명`
          : `확보율 ${scopedSummary.objectiveSecureRate}%`,
      goalValue: '합류 인원 우세(아군 ≥ 상대)',
      metricKey: 'early_skirmish_join',
      difficulty: 'easy',
      score:
        (fourPillarSummary.avgObjNumAdv !== null
          ? Math.max(0, (0.5 - fourPillarSummary.avgObjNumAdv) * 45)
          : 25) +
        (100 - scopedSummary.objectiveSecureRate),
    },
    {
      key: 'voice_risk_preobj',
      timingTag: '오브젝트 1분 전 · 전 구간',
      title: '오브젝트 직전 단독 시야 체크 금지 · 팀 직전 데스 4회 이하 억제',
      voiceScript:
        '“오브젝트 1분 전이다! 혼자 부시·사이드 절대 가지 말고 5명 동선 묶어서 같이 움직이자!”',
      whyNow: `경기당 오브젝트 직전 데스 ${avgTeamPreObjDeaths}회 · 손해 데스 ${fourPillarSummary.avgCostlyDeaths}회 억제 필요`,
      currentValue: `직전 데스 ${avgTeamPreObjDeaths}회`,
      goalValue: '팀 직전 데스 ≤ 4회',
      metricKey: 'fatal_deaths',
      difficulty: 'easy',
      score: avgTeamPreObjDeaths * 16 + aheadThrowCount * 30,
    },
    {
      key: 'voice_combat_closing',
      timingTag: '12분+ 한타 · 마무리',
      title: '한타 생존율 60%+ 유지 후 귀환 대신 포탑·오브젝트 즉시 전환',
      voiceScript:
        '“무리하게 1명 더 쫓지 말고 살아서 나와! 바로 미드 포탑/바론으로 돌리자!”',
      whyNow: `현재 팀 한타 생존율 ${fourPillarSummary.avgTfSurvival}% · 유효 딜 ${fourPillarSummary.avgEffDmgRatio}%`,
      currentValue: `생존율 ${fourPillarSummary.avgTfSurvival}%`,
      goalValue: '한타 생존율 ≥ 60%',
      metricKey: 'gold_efficiency_kp',
      difficulty: 'medium',
      score: Math.max(0, 68 - fourPillarSummary.avgTfSurvival) * 2.2 + 20,
    },
    {
      key: 'voice_weakside_cover',
      timingTag: '라인 비대칭 · 0~14분',
      title: '약사이드는 14분 데스 억제, 강사이드 3인 턴으로 오브젝트 교환 콜',
      voiceScript:
        '“여기 상대가 세서 타워 끼고 안 죽을게! 정글·서폿은 유리한 반대편 유충/포탑 굴려줘!”',
      whyNow: `15분 평균 ${formatSigned(scopedSummary.avgGoldDiff15)}G · 14분 전 팀 데스 ${fourPillarSummary.avgEarlyDeaths14m}회 관리 핵심`,
      currentValue: `14분 전 데스 ${fourPillarSummary.avgEarlyDeaths14m}회`,
      goalValue: '15분 ≥ 0G · 14분 데스 ≤ 10',
      metricKey: 'lane_diff_15',
      difficulty: 'medium',
      score:
        (asymmetricMatchCount > 0 ? 40 : 18) +
        Math.max(0, fourPillarSummary.avgEarlyDeaths14m - 8) * 8 +
        weakSideAvgIsolatedDeaths * 14,
    },
  ];

  const voiceCallPromises: TeamVoiceCallPromise[] = voiceCandidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...rest }) => rest);

  // --- 6. Top-of-Page Team Coaching Headline Banner ---
  const scopeLabel =
    horizon === 'recent5'
      ? `최근 ${analyzedMatchCount}경기`
      : `전체 자유랭크 ${analyzedMatchCount}경기`;

  let bannerTitle = `4대 승리 기둥 진단 · ${scopeLabel} 평균 ${fourPillarSummary.avgPassCount}/4 충족 (${wins}승 ${losses}패)`;
  let bannerSummary = `${scopeLabel} 4대 기둥 3개↑ 충족률 ${fourPillarSummary.threePlusRate}% · 팀 한타 생존율 ${fourPillarSummary.avgTfSurvival}% · 오브젝트 직전 데스 ${avgTeamPreObjDeaths}회입니다. ${growthPoints[0]?.category || '② 오브젝트 선합류 인원 우세'} 기준만 채우면 안정적으로 승률을 끌어올릴 수 있습니다.`;
  let growthDirectionTag = growthPoints[0]?.category || '② 오브젝트 선합류';

  if (winRate >= 60 && aheadThrowCount === 0) {
    bannerTitle = `4대 승리 기둥 충족 · 강사이드 주도권과 선합류가 맞물린 '상승 궤도 스쿼드'`;
    bannerSummary = `${scopeLabel} ${wins}승 ${losses}패(승률 ${winRate}%) · 4대 기둥 3개↑ 충족률 ${fourPillarSummary.threePlusRate}%입니다. 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}% · 한타 생존율 ${fourPillarSummary.avgTfSurvival}%를 팀 표준 루틴으로 고정하세요.`;
  } else if (aheadCount >= 2 && aheadThrowCount > 0) {
    bannerTitle = `초반 기반(①)은 탄탄 · 리스크 관리(③) 콜만 맞추면 즉시 연승 궤도`;
    bannerSummary = `${scopeLabel} 중 ${aheadCount}판에서 15분 리드를 잡았지만 리드 경기 중 ${aheadThrowCount}판에서 역전 분기가 나왔습니다. 오브젝트 직전 데스(${avgTeamPreObjDeaths}회)를 4회 이하로만 억제해도 굳히기 승률이 급상승합니다.`;
  } else if (behindCount >= Math.ceil(analyzedMatchCount / 2)) {
    bannerTitle = `초반 열세 구간 · 리스크 관리(③)와 한타 생존(④)으로 반격 각 확보`;
    bannerSummary = `${scopeLabel} 중 ${behindCount}판이 15분 열세로 출발했으나 팀 유효 딜 ${teamEffectiveDmgRatio}% · 한타 생존율 ${fourPillarSummary.avgTfSurvival}%로 반격 저력을 보였습니다. 오브젝트 직전 단독 잘림을 끊고 수적 우세 교전만 선택하세요.`;
  } else if (asymmetricMatchCount >= Math.ceil(analyzedMatchCount / 2)) {
    bannerTitle = `비대칭 라인전 구간 · 약사이드 생존(①)과 오브젝트 선합류(②)로 도약할 시점`;
    bannerSummary = `${scopeLabel} 중 ${asymmetricMatchCount}경기에서 라인 격차가 크게 벌어졌습니다. 약사이드는 14분 전 데스를 억제하고, 강사이드 턴을 수적 우세 오브젝트로 환전하는 팀 공식을 통일하세요.`;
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
    strengths: strengths.slice(0, 3),
    growthPoints: growthPoints.slice(0, 3),
    asymmetry,
    gameState,
    phases,
    voiceCallPromises,
    recentMatches: matchSnapshots,
    winLossAnalysis: scopedSummary.winLossAnalysis,
  };
}

