import {
  type MatchFourPillarsResult,
  type MatchPillarMetrics,
  type PillarStatus,
  type SinglePillarResult,
  WIN_PILLARS_POLICY,
  type WinPillarId,
} from '@riftpulse/domain';

export interface SingleMatchPillarEval {
  id: WinPillarId;
  order: number;
  title: string;
  phaseLabel: string;
  status: PillarStatus;
  statusLabel: string;
  primaryMetricLabel: string;
  primaryValueDisplay: string;
  targetDisplay: string;
  secondaryDetail: string;
  whyShort: string;
}

export interface SingleMatchFourPillarSummary {
  pillars: SingleMatchPillarEval[];
  passCount: number;
  verdict: string;
  subVerdict: string;
}

const NO_DATA_LABEL = '집계 없음';

function formatStatusLabel(status: PillarStatus): string {
  switch (status) {
    case 'pass':
      return '충족';
    case 'warn':
      return '보통';
    case 'fail':
      return '미달';
    default: {
      const exhaustive: never = status;
      throw new Error(`Unhandled PillarStatus: ${String(exhaustive)}`);
    }
  }
}

function formatSignedGold(value: number | null): string {
  if (value === null) return NO_DATA_LABEL;
  const rounded = Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString()}G`;
}

function formatSignedFixed(value: number, digits: number, suffix: string): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}${suffix}`;
}

function presentEarlyPillar(
  pillar: SinglePillarResult,
  m: MatchPillarMetrics
): SingleMatchPillarEval {
  const { passMinGd15, passMaxDeaths } = WIN_PILLARS_POLICY.early;
  return {
    id: pillar.id,
    order: pillar.order,
    title: '초반 기반',
    phaseLabel: '0~14분',
    status: pillar.status,
    statusLabel: formatStatusLabel(pillar.status),
    primaryMetricLabel: '15분 팀 골드차',
    primaryValueDisplay: formatSignedGold(m.gd15),
    targetDisplay: `≥ ${passMinGd15}G · 14분 전 데스 ≤ ${passMaxDeaths}`,
    secondaryDetail: `14분 전 팀 데스 ${m.earlyDeaths14m}회`,
    whyShort: `초반에 ${passMinGd15}G 이상만 버텨도 팀 승률이 크게 상승합니다.`,
  };
}

function presentObjectivePillar(
  pillar: SinglePillarResult,
  m: MatchPillarMetrics
): SingleMatchPillarEval {
  const { passMinSecureRate } = WIN_PILLARS_POLICY.objective;
  return {
    id: pillar.id,
    order: pillar.order,
    title: '오브젝트 설계',
    phaseLabel: '중반 운영',
    status: pillar.status,
    statusLabel: formatStatusLabel(pillar.status),
    primaryMetricLabel: '오브젝트 확보율',
    primaryValueDisplay:
      m.objWinRate !== null ? `${m.objWinRate}% (${m.objSecured}/${m.objTotal})` : NO_DATA_LABEL,
    targetDisplay: `≥ ${passMinSecureRate}% · 합류 인원 우세`,
    secondaryDetail:
      m.objNumAdv !== null
        ? `평균 합류 인원차 ${formatSignedFixed(m.objNumAdv, 1, '명')}`
        : '오브젝트 교전 데이터 없음',
    whyShort: '와드 개수보다 싸움 전 먼저 인원을 모으는 것이 승패를 가릅니다.',
  };
}

function presentRiskPillar(
  pillar: SinglePillarResult,
  m: MatchPillarMetrics
): SingleMatchPillarEval {
  const { passMaxPreObjDeaths, passMaxCostlyDeaths } = WIN_PILLARS_POLICY.risk;
  return {
    id: pillar.id,
    order: pillar.order,
    title: '리스크 관리',
    phaseLabel: '전 구간',
    status: pillar.status,
    statusLabel: formatStatusLabel(pillar.status),
    primaryMetricLabel: '오브젝트 직전 데스',
    primaryValueDisplay: `${m.preObjDeaths}회`,
    targetDisplay: `≤ ${passMaxPreObjDeaths}회 · 손해 데스 ≤ ${passMaxCostlyDeaths}회`,
    secondaryDetail: `손해 데스 ${m.costlyDeaths}회 · 고립사 ${m.isolatedDeaths}회`,
    whyShort: `오브젝트 직전 잘림을 ${passMaxPreObjDeaths}회 이하로 억제하면 승률이 급상승합니다.`,
  };
}

function presentCombatPillar(
  pillar: SinglePillarResult,
  m: MatchPillarMetrics
): SingleMatchPillarEval {
  const { passMinSurvival, passMinEffDmg } = WIN_PILLARS_POLICY.combat;
  return {
    id: pillar.id,
    order: pillar.order,
    title: '전투 · 마무리',
    phaseLabel: '12분+ 한타',
    status: pillar.status,
    statusLabel: formatStatusLabel(pillar.status),
    primaryMetricLabel: '팀 한타 생존율',
    primaryValueDisplay: m.tfSurvival !== null ? `${m.tfSurvival}%` : NO_DATA_LABEL,
    targetDisplay: `≥ ${passMinSurvival}% · 유효 딜 ≥ ${passMinEffDmg}%`,
    secondaryDetail: `유효 딜 ${m.effDmgRatio !== null ? `${m.effDmgRatio}%` : NO_DATA_LABEL} · 포탑 딜 ${(m.turretDmg / 1000).toFixed(1)}k`,
    whyShort: '한타에서 살아서 나와야 포탑·바론으로 게임을 마무리할 수 있습니다.',
  };
}

function presentSinglePillar(
  pillar: SinglePillarResult,
  metrics: MatchPillarMetrics
): SingleMatchPillarEval {
  switch (pillar.id) {
    case 'early':
      return presentEarlyPillar(pillar, metrics);
    case 'objective':
      return presentObjectivePillar(pillar, metrics);
    case 'risk':
      return presentRiskPillar(pillar, metrics);
    case 'combat':
      return presentCombatPillar(pillar, metrics);
    default: {
      const exhaustive: never = pillar.id;
      throw new Error(`Unhandled WinPillarId: ${String(exhaustive)}`);
    }
  }
}

function buildWinVerdict(
  passCount: number,
  gd15: number | null,
  passedPillars: SingleMatchPillarEval[],
  failedPillars: SingleMatchPillarEval[]
): { verdict: string; subVerdict: string } {
  let verdict: string;
  if (passCount >= WIN_PILLARS_POLICY.quadrant.teamMinPassCount) {
    verdict = `승리 기준 4대 기둥 중 ${passCount}개 충족 — 탄탄한 운영으로 완성한 승리`;
  } else if (gd15 !== null && gd15 < WIN_PILLARS_POLICY.early.comebackMaxGd15) {
    verdict = `초반 ${Math.round(gd15).toLocaleString()}G 열세를 중후반 교전·오브젝트로 뒤집은 역전승`;
  } else {
    verdict = `승리했지만 ${failedPillars.map((p) => p.title).join('·') || '세부 운영'} 보완 여지가 남은 경기`;
  }

  const subVerdict =
    passedPillars.length > 0
      ? `핵심 승요인: ${passedPillars.map((p) => `${p.title}(${p.primaryValueDisplay})`).join(' · ')}`
      : '접전 끝에 승리를 챙겼습니다.';

  return { verdict, subVerdict };
}

function buildLossVerdict(
  gd15: number | null,
  failedPillars: SingleMatchPillarEval[]
): { verdict: string; subVerdict: string } {
  let verdict: string;
  if (gd15 !== null && gd15 >= WIN_PILLARS_POLICY.early.throwLeadMinGd15) {
    verdict = `15분 +${Math.round(gd15).toLocaleString()}G 리드를 지키지 못한 역전패`;
  } else if (failedPillars.length >= 3) {
    verdict = `초반부터 한타까지 ${failedPillars.map((p) => p.title).join('·')} 구간이 연쇄적으로 밀린 패배`;
  } else if (failedPillars.length > 0) {
    verdict = `${failedPillars.map((p) => p.title).join(' · ')} 기준 미달이 승패를 가른 경기`;
  } else {
    verdict = '전반적 지표는 비등했으나 후반 결정적 교전/마무리에서 밀린 석패';
  }

  const subVerdict =
    failedPillars.length > 0
      ? `우선 점검: ${failedPillars.map((p) => `${p.title}(${p.primaryValueDisplay})`).join(' · ')}`
      : '세부 타임라인과 데스 히트맵에서 결정적 변곡점을 확인해 보세요.';

  return { verdict, subVerdict };
}

export function toMatchFourPillarsView(
  result: MatchFourPillarsResult
): SingleMatchFourPillarSummary {
  const pillars = result.pillars.map((p) => presentSinglePillar(p, result.metrics));
  const passedPillars = pillars.filter((p) => p.status === 'pass');
  const failedPillars = pillars.filter((p) => p.status === 'fail');

  const { verdict, subVerdict } = result.win
    ? buildWinVerdict(result.passCount, result.metrics.gd15, passedPillars, failedPillars)
    : buildLossVerdict(result.metrics.gd15, failedPillars);

  return {
    pillars,
    passCount: result.passCount,
    verdict,
    subVerdict,
  };
}
