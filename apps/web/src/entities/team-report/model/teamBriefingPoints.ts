import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  TeamAggregateSummary,
  TeamCoachingPoint,
  TeamGameStateCoaching,
  TeamLaneAsymmetryAnalysis,
  TeamVoiceCallPromise,
} from '../../../shared/model/index.ts';
import type { NormalizedTeamPillarSummary } from './pillarInputAdapter.ts';

function addFallbackTeamStrengths(
  strengths: TeamCoachingPoint[],
  scopedSummary: TeamAggregateSummary,
  fourPillarSummary: NormalizedTeamPillarSummary
): void {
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
}

export function buildTeamStrengths(params: {
  scopedSummary: TeamAggregateSummary;
  fourPillarSummary: NormalizedTeamPillarSummary;
  gameState: TeamGameStateCoaching;
  teamEffectiveDmgRatio: number;
  teamValueDeathRate: number;
}): TeamCoachingPoint[] {
  const { scopedSummary, fourPillarSummary, gameState, teamEffectiveDmgRatio, teamValueDeathRate } =
    params;
  const strengths: TeamCoachingPoint[] = [];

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
  if (
    gameState.behindCount > 0 &&
    (gameState.behindWins > 0 || gameState.behindAvgGoldSwing15to25 >= 0)
  ) {
    strengths.push({
      key: 'team_str_resilience',
      category: '강팀 상대 회복력',
      title: '초반 열세 구도에서도 쉽게 무너지지 않는 중반 반등 저력',
      evidence: `열세 출발 ${gameState.behindCount}판 중 ${gameState.behindWins}승 · 15→25분 ${formatSigned(gameState.behindAvgGoldSwing15to25)}G 회복`,
      coachingNote:
        '상대 라이너가 강한 판에서도 멘탈과 팀 호흡을 유지하며 후반 기회를 만드는 힘이 확인되었습니다.',
    });
  }

  addFallbackTeamStrengths(strengths, scopedSummary, fourPillarSummary);
  return strengths.slice(0, 3);
}

export function buildTeamGrowthPoints(params: {
  scopedSummary: TeamAggregateSummary;
  fourPillarSummary: NormalizedTeamPillarSummary;
  asymmetry: TeamLaneAsymmetryAnalysis;
  aheadThrowCount: number;
  avgTeamPreObjDeaths: number;
  avgTeamIsoDeaths: number;
  teamEffectiveDmgRatio: number;
}): TeamCoachingPoint[] {
  const {
    scopedSummary,
    fourPillarSummary,
    asymmetry,
    aheadThrowCount,
    avgTeamPreObjDeaths,
    avgTeamIsoDeaths,
    teamEffectiveDmgRatio,
  } = params;
  const growthPoints: TeamCoachingPoint[] = [];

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
  if (avgTeamIsoDeaths >= 3.5 || asymmetry.weakSideAvgIsolatedDeaths >= 1.2) {
    growthPoints.push({
      key: 'team_grow_weakside_iso',
      category: '③ 약사이드 보호 · 고립 차단',
      title: '상대가 강한 라인(약사이드)과 중반 사이드 단독 전진 시 5초 위치 체크',
      evidence: `팀 고립 데스 경기당 ${avgTeamIsoDeaths}회 · 약사이드 고립 ${asymmetry.weakSideAvgIsolatedDeaths}회`,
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
  return growthPoints.slice(0, 3);
}

export function buildVoiceCallPromises(params: {
  analyzedMatchCount: number;
  scopedSummary: TeamAggregateSummary;
  fourPillarSummary: NormalizedTeamPillarSummary;
  asymmetry: TeamLaneAsymmetryAnalysis;
  avgTeamPreObjDeaths: number;
  aheadThrowCount: number;
}): TeamVoiceCallPromise[] {
  const {
    analyzedMatchCount,
    scopedSummary,
    fourPillarSummary,
    asymmetry,
    avgTeamPreObjDeaths,
    aheadThrowCount,
  } = params;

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
      voiceScript: '“무리하게 1명 더 쫓지 말고 살아서 나와! 바로 미드 포탑/바론으로 돌리자!”',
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
        (asymmetry.asymmetricMatchCount > 0 ? 40 : 18) +
        Math.max(0, fourPillarSummary.avgEarlyDeaths14m - 8) * 8 +
        asymmetry.weakSideAvgIsolatedDeaths * 14,
    },
  ];

  return voiceCandidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...rest }) => rest);
}
