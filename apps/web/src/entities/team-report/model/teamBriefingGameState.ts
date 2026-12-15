import { formatSigned } from '../../../shared/lib/index.ts';
import type { AnalyzedMatch, TeamGameStateCoaching } from '../../../shared/model/index.ts';
import { getGoldAtMinute, getMatchTeamImpact } from './matchImpact.ts';

function computeAheadState(aheadMatches: AnalyzedMatch[]) {
  const aheadCount = aheadMatches.length;
  const aheadWins = aheadMatches.filter((m) => m.win).length;
  const aheadWinRate = aheadCount > 0 ? Math.round((aheadWins / aheadCount) * 100) : 0;
  const aheadThrowCount = aheadMatches.filter((m) => Boolean(m.throwPoint)).length;
  const aheadAvgPreObjDeaths =
    aheadCount > 0
      ? Math.round(
          (aheadMatches.reduce((acc, m) => acc + getMatchTeamImpact(m).totalPreObjDeaths, 0) /
            aheadCount) *
            10
        ) / 10
      : 0;
  const aheadObjTotal = aheadMatches.reduce((acc, m) => acc + m.objectiveWindows.length, 0);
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
        ? '초반 리드 잡는 힘은 이미 충분, 중반 굳히기 완성도만 올리면 바로 연승'
        : '초반 리드를 확실하게 승리로 잠그는 탄탄한 스노우볼 완성도';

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

  return {
    aheadCount,
    aheadWins,
    aheadWinRate,
    aheadThrowCount,
    aheadAvgPreObjDeaths,
    aheadObjSecureRate,
    aheadHeadline,
    aheadStrength,
    aheadGrowthPoint,
    aheadPlaybook:
      '유리할 때 팀 약속: 오브젝트 60초 전 3인 시야 선점 → 상대 들어오는 길목에서 기다렸다가 깔끔하게 마무리',
  };
}

function computeBehindState(
  behindMatches: AnalyzedMatch[],
  teamValueDeathRate: number,
  teamEffectiveDmgRatio: number,
  avgTeamIsoDeaths: number
) {
  const behindCount = behindMatches.length;
  const behindWins = behindMatches.filter((m) => m.win).length;
  const behindWinRate = behindCount > 0 ? Math.round((behindWins / behindCount) * 100) : 0;
  const behindGoldSwingSum = behindMatches.reduce(
    (acc, m) => acc + (getGoldAtMinute(m, 25) - m.goldDiff15),
    0
  );
  const behindAvgGoldSwing15to25 =
    behindCount > 0 ? Math.round(behindGoldSwingSum / behindCount) : 0;
  const behindValD = behindMatches.reduce((acc, m) => acc + getMatchTeamImpact(m).valueDeaths, 0);
  const behindTotD = behindMatches.reduce((acc, m) => acc + getMatchTeamImpact(m).totalDeaths, 0);
  const behindValueDeathRate =
    behindTotD > 0 ? Math.round((behindValD / behindTotD) * 100) : teamValueDeathRate;
  const behindEffectiveDmgRatio =
    behindCount > 0
      ? Math.round(
          behindMatches.reduce((acc, m) => acc + getMatchTeamImpact(m).effectiveDamageRatio, 0) /
            behindCount
        )
      : teamEffectiveDmgRatio;
  const behindAvgIsolatedDeaths =
    behindCount > 0
      ? Math.round(
          (behindMatches.reduce((acc, m) => acc + getMatchTeamImpact(m).totalIsolatedDeaths, 0) /
            behindCount) *
            10
        ) / 10
      : avgTeamIsoDeaths;

  const behindHeadline =
    behindCount === 0
      ? '최근 경기 전 판에서 초반 15분 주도권을 빼앗기지 않은 탄탄한 출발'
      : behindWins > 0 || behindAvgGoldSwing15to25 > 0
        ? '강팀·열세 출발에도 중반에 격차를 좁혀내는 끈질긴 팀 회복력'
        : "초반 불리한 강팀 구도에서 '시야 방어선 & 고립 차단'으로 역전 각을 만들 시점";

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
        : '불리한 판에서 오브젝트를 전부 싸우기보다, 내줄 용은 과감히 내주고 반대편 웨이브·포탑 골드를 챙겨 2코어 타이밍 한타에 집중하면 역전 승률이 눈에 띄게 올라갑니다.';

  return {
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
    behindPlaybook:
      '불리할 때 팀 약속: 어두운 정글 단독 진입 금지 → 2차 포탑 시야선 방어 후 2코어 타이밍 역이니시 집중',
  };
}

export function computeGameStateCoaching(
  scopedMatches: AnalyzedMatch[],
  teamValueDeathRate: number,
  teamEffectiveDmgRatio: number,
  avgTeamIsoDeaths: number
): TeamGameStateCoaching {
  const aheadMatches = scopedMatches.filter((m) => m.goldDiff15 >= 0);
  const behindMatches = scopedMatches.filter((m) => m.goldDiff15 < 0);
  return {
    ...computeAheadState(aheadMatches),
    ...computeBehindState(
      behindMatches,
      teamValueDeathRate,
      teamEffectiveDmgRatio,
      avgTeamIsoDeaths
    ),
  };
}
