import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  AnalyzedMatch,
  TeamAggregateSummary,
  TeamGameStateCoaching,
  TeamPhaseCoachingItem,
} from '../../../shared/model/index.ts';
import { getGoldAtMinute } from './matchImpact.ts';
import type { NormalizedTeamPillarSummary } from './pillarInputAdapter.ts';

type PhaseStatus = 'strength' | 'balanced' | 'growth';

const STATUS_LABEL_MAP: Record<PhaseStatus, string> = {
  strength: '팀 강점 구간',
  balanced: '안정 · 성장 중',
  growth: '핵심 성장 구간',
};

const EARLY_HEADLINES: Record<PhaseStatus, string> = {
  strength: '초반 교전 합류와 15분 라인 주도권이 탄탄한 출발',
  balanced: '티어 편차 속에서도 초반 균형을 잘 맞추는 안정적 출발',
  growth: '상대 강한 라인을 피하고 강사이드 중심 합류로 초반 반등 가능',
};

const MID_HEADLINES: Record<PhaseStatus, string> = {
  strength: '오브젝트 선합류 인원 우세와 팀 리듬이 빛나는 핵심 강점 구간',
  balanced: '오브젝트 선합류 타이밍과 직전 데스 억제만 맞추면 확실한 우위 구간',
  growth: '오브젝트 선합류 인원 우세 확보와 직전 데스 차단으로 승률 급상승 구간',
};

const LATE_HEADLINES: Record<PhaseStatus, string> = {
  strength: '고순도 유효 딜과 가치 있는 희생으로 한타를 매듭짓는 저력',
  balanced: '후반 한타 집중력은 준수, 오브젝트 직전 합류 타이밍 보강 구간',
  growth: '후반 오브젝트 직전 데스 억제와 타겟 집중으로 승부처 뒤집기 가능',
};

function toPhaseStatus(score: number): PhaseStatus {
  if (score >= 1) return 'strength';
  if (score <= -1) return 'growth';
  return 'balanced';
}

function scoreEarlyStatus(s: TeamAggregateSummary): PhaseStatus {
  const goldPart = s.avgGoldDiff15 >= 300 ? 1 : s.avgGoldDiff15 <= -500 ? -1 : 0;
  const skPart =
    s.earlySkirmishWinRate >= 55
      ? 1
      : s.earlySkirmishWinRate < 45 && s.earlySkirmishTotal > 0
        ? -1
        : 0;
  return toPhaseStatus(goldPart + skPart);
}

function buildEarlyPhase(scopedSummary: TeamAggregateSummary): TeamPhaseCoachingItem {
  const status = scoreEarlyStatus(scopedSummary);
  const hasSk = scopedSummary.earlySkirmishTotal > 0;

  return {
    phaseKey: 'early',
    phaseLabel: '초반 설계',
    timeWindow: '0–15분',
    status,
    statusLabel: STATUS_LABEL_MAP[status],
    headline: EARLY_HEADLINES[status],
    metrics: [
      { label: '15분 팀 골드', value: `${formatSigned(scopedSummary.avgGoldDiff15)}G` },
      { label: '초반 교전 승률', value: hasSk ? `${scopedSummary.earlySkirmishWinRate}%` : '-' },
      { label: '평균 합류 인원', value: hasSk ? `${scopedSummary.avgSkirmishAllyJoiners}명` : '-' },
    ],
    didWell:
      hasSk && scopedSummary.avgSkirmishAllyJoiners >= 2.6
        ? `15분 전 소규모 교전에 평균 ${scopedSummary.avgSkirmishAllyJoiners}명이 빠르게 호응하며(${scopedSummary.earlySkirmishWinRate}% 승률) 팀 합류 의지가 돋보였습니다.`
        : scopedSummary.avgGoldDiff15 >= 0
          ? `15분 평균 ${formatSigned(scopedSummary.avgGoldDiff15)}G로 초반 체급 싸움에서 밀리지 않고 출발했습니다.`
          : '라인별 실력 차이가 있는 매치업에서도 초반부터 무리하게 무너지지 않고 다음 페이즈를 준비했습니다.',
    growthPoint:
      scopedSummary.avgGoldDiff15 < 0
        ? '15분 전 불리한 라인 싸움에 억지 합류하기보다, 유리한 라인(강사이드) 쪽 유충·바위게로 3인 동선을 모으면 초반 손실이 절반 이하로 줄어듭니다.'
        : '초반에 잡은 소규모 교전 승리를 바로 1차 포탑 압박이나 첫 유충/용 선합류로 연결하는 후속 콜을 더하면 스노우볼이 훨씬 커집니다.',
  };
}

function scoreMidStatus(
  objSecureRate: number,
  numAdv: number | null,
  avgTeamPreObjDeaths: number,
  avgTeamIsoDeaths: number
): PhaseStatus {
  const objScore =
    objSecureRate >= 52 && (numAdv === null || numAdv >= 0)
      ? 1
      : objSecureRate < 45 || (numAdv !== null && numAdv < -0.2)
        ? -1
        : 0;
  const riskScore =
    avgTeamPreObjDeaths <= 4 && avgTeamIsoDeaths <= 3.5
      ? 1
      : avgTeamPreObjDeaths >= 5 || avgTeamIsoDeaths >= 5.5
        ? -1
        : 0;
  return toPhaseStatus(objScore + riskScore);
}

function buildMidPhase(
  scopedMatches: AnalyzedMatch[],
  scopedSummary: TeamAggregateSummary,
  fourPillarSummary: NormalizedTeamPillarSummary,
  avgTeamPreObjDeaths: number,
  avgTeamIsoDeaths: number
): TeamPhaseCoachingItem {
  const midGoldSwingAvg = Math.round(
    scopedMatches.reduce((acc, m) => acc + (getGoldAtMinute(m, 25) - m.goldDiff15), 0) /
      scopedMatches.length
  );
  const numAdv = fourPillarSummary.avgObjNumAdv;
  const status = scoreMidStatus(
    scopedSummary.objectiveSecureRate,
    numAdv,
    avgTeamPreObjDeaths,
    avgTeamIsoDeaths
  );
  const midNumAdvDisplay =
    numAdv !== null
      ? `${numAdv >= 0 ? '+' : ''}${numAdv.toFixed(2)}명`
      : `${scopedSummary.objectiveSecureRate}%`;
  const numAdvSuffix = numAdv !== null ? ` · 합류 인원차 ${midNumAdvDisplay}` : '';
  const needsRiskOrNumAdvFix = (numAdv !== null && numAdv < 0) || avgTeamPreObjDeaths > 4;

  return {
    phaseKey: 'mid',
    phaseLabel: '중반 운영 · 오브젝트',
    timeWindow: '15–25분',
    status,
    statusLabel: STATUS_LABEL_MAP[status],
    headline: MID_HEADLINES[status],
    metrics: [
      { label: numAdv !== null ? '오브젝트 합류차' : '오브젝트 확보율', value: midNumAdvDisplay },
      { label: '15→25분 골드 흐름', value: `${formatSigned(midGoldSwingAvg)}G` },
      { label: '오브젝트 직전 데스', value: `${avgTeamPreObjDeaths}회/판` },
    ],
    didWell:
      scopedSummary.objectiveSecureRate >= 52
        ? `중반 주요 오브젝트 확보율 ${scopedSummary.objectiveSecureRate}%${numAdvSuffix}로 팀 단위 선합류·교전 집중력을 보여주었습니다.`
        : midGoldSwingAvg >= 0
          ? `15분에서 25분 사이 팀 골드를 평균 ${formatSigned(midGoldSwingAvg)}G 끌어올리며 중반 운영 전환력을 입증했습니다.`
          : '중반 교전에서 팀원 간 스킬 연계와 오브젝트 경합 의지가 꾸준히 유지되었습니다.',
    growthPoint: needsRiskOrNumAdvFix
      ? `오브젝트 45초 전 단독 잘림(${avgTeamPreObjDeaths}회/판)을 4회 이하로 줄이고, 용·전령 30초 전엔 아군 3~4인이 먼저 모여 수적 우세(${midNumAdvDisplay})를 만드는 약속만 지켜도 한타 난이도가 확 낮아집니다.`
      : `팀 고립 데스(경기당 ${avgTeamIsoDeaths}회)를 3회 이하로 낮추기 위해, 사이드 웨이브를 밀 때 아군 본대 위치를 먼저 확인하는 5초 체크 콜을 추천합니다.`,
  };
}

function buildLatePhase(
  scopedMatches: AnalyzedMatch[],
  gameState: TeamGameStateCoaching,
  teamEffectiveDmgRatio: number,
  teamValueDeathRate: number
): TeamPhaseCoachingItem {
  const lateMatches = scopedMatches.filter((m) => m.gameDurationSec >= 1500);
  const lateTarget = lateMatches.length > 0 ? lateMatches : scopedMatches;
  const lateWins = lateTarget.filter((m) => m.win).length;
  const lateWinRate = Math.round((lateWins / lateTarget.length) * 100);
  const score =
    (lateWinRate >= 60 ? 1 : lateWinRate < 45 ? -1 : 0) +
    (teamEffectiveDmgRatio >= 58 || teamValueDeathRate >= 45 ? 1 : 0) +
    (gameState.aheadThrowCount >= 2 ? -1 : 0);
  const status = toPhaseStatus(score);

  return {
    phaseKey: 'late',
    phaseLabel: '후반 한타 · 마무리',
    timeWindow: '25분+',
    status,
    statusLabel: STATUS_LABEL_MAP[status],
    headline: LATE_HEADLINES[status],
    metrics: [
      { label: '킬 직결 유효 딜', value: `${teamEffectiveDmgRatio}%` },
      { label: '가치 데스 비중', value: `${teamValueDeathRate}%` },
      {
        label: gameState.aheadCount > 0 ? '리드 굳히기' : '25분+ 승률',
        value: gameState.aheadCount > 0 ? `${gameState.aheadWinRate}%` : `${lateWinRate}%`,
      },
    ],
    didWell:
      teamEffectiveDmgRatio >= 56
        ? `팀 전체 딜량의 약 ${teamEffectiveDmgRatio}%가 실제 킬 처치로 직결되고 가치 데스 비중도 ${teamValueDeathRate}%에 달해, 후반 교전 집중력이 매우 실속 있습니다.`
        : `25분 이후 장기전에서도 승률 ${lateWinRate}%를 기록하며 끝까지 집중력을 잃지 않는 팀 저력을 보여주었습니다.`,
    growthPoint:
      gameState.aheadThrowCount > 0
        ? `유리했던 판의 후반 분기점(${gameState.aheadThrowCount}회)을 막기 위해 바론·장로 45초 전부터 절대 흩어지지 않고 5인 동선을 묶는 콜이 가장 효과적입니다.`
        : `후반 한타에서 먼저 물렸을 때도 어그로를 분산시키며 딜러진의 킬 직결 유효 딜(${teamEffectiveDmgRatio}%)을 극대화하는 포커싱 콜을 맞추면 승률이 한층 올라갑니다.`,
  };
}

export function computePhaseCoachings(params: {
  scopedMatches: AnalyzedMatch[];
  scopedSummary: TeamAggregateSummary;
  fourPillarSummary: NormalizedTeamPillarSummary;
  gameState: TeamGameStateCoaching;
  teamEffectiveDmgRatio: number;
  teamValueDeathRate: number;
  avgTeamPreObjDeaths: number;
  avgTeamIsoDeaths: number;
}): TeamPhaseCoachingItem[] {
  return [
    buildEarlyPhase(params.scopedSummary),
    buildMidPhase(
      params.scopedMatches,
      params.scopedSummary,
      params.fourPillarSummary,
      params.avgTeamPreObjDeaths,
      params.avgTeamIsoDeaths
    ),
    buildLatePhase(
      params.scopedMatches,
      params.gameState,
      params.teamEffectiveDmgRatio,
      params.teamValueDeathRate
    ),
  ];
}
