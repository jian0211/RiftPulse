import { GAME_FLOW_POLICY, type GameFlowStageEvaluation } from '@riftpulse/domain';
import {
  formatNumAdv,
  formatOptionalPct,
  formatSplit,
  formatStatusLabel,
  type GameFlowStageView,
} from './stageViewTypes.ts';

function buildObjectiveSummary(
  status: GameFlowStageEvaluation['status'],
  avgNumAdv: number | null,
  secureDisplay: string,
  gatherDisplay: string
): string {
  const s = GAME_FLOW_POLICY.objectiveSetup.scoring;
  if (status === 'good') {
    return `오브젝트 타이밍에 ${s.gatherMinAllies}인 이상 먼저 모여 수적 우세로 이득을 잘 챙기고 있습니다.`;
  }
  if (avgNumAdv !== null && avgNumAdv < s.goodMinNumAdv) {
    return `평균 합류 인원차가 ${formatNumAdv(avgNumAdv)}(${s.gatherMinAllies}인+ 합류 ${gatherDisplay})으로, 상대보다 늦게 합류해 불리한 싸움을 여는 편입니다.`;
  }
  return `오브젝트 확보율이 ${secureDisplay}로 기준(${s.goodMinSecureRate}%)에 미달해 교전 전 라인 정리와 선집결이 필요합니다.`;
}

export function presentObjectiveSetup(
  stage: Extract<GameFlowStageEvaluation, { id: 'objective_setup' }>
): GameFlowStageView {
  const m = stage.metrics;
  const s = GAME_FLOW_POLICY.objectiveSetup.scoring;
  const t = GAME_FLOW_POLICY.objectiveSetup.subTargets;
  const secureDisplay = formatOptionalPct(m.objSecureRate);
  const gatherDisplay = formatOptionalPct(m.gather3PlusRate);
  const numAdvDisplay = formatNumAdv(m.avgNumAdv);

  return {
    id: stage.id,
    order: stage.order,
    title: '오브젝트 설계',
    phaseLabel: '중반 운영',
    status: stage.status,
    statusLabel: formatStatusLabel(stage.status),
    score: stage.score,
    primaryLabel: '오브젝트 확보율',
    primaryValue: secureDisplay,
    targetLabel: `≥ ${s.goodMinSecureRate}% · ${s.gatherMinAllies}인+ 선합류 ≥ ${s.goodMinGatherRate}%`,
    summary: buildObjectiveSummary(stage.status, m.avgNumAdv, secureDisplay, gatherDisplay),
    subMetrics: [
      {
        label: '오브젝트 확보율',
        value:
          m.objSecureRate !== null
            ? `${m.objSecureRate}% (${m.totalObjSecured}/${m.totalObjCount})`
            : '표본 없음',
        target: `≥ ${s.goodMinSecureRate}%`,
        met: m.objSecureRate !== null && m.objSecureRate >= s.goodMinSecureRate,
      },
      {
        label: `${s.gatherMinAllies}인+ 선합류율`,
        value: gatherDisplay,
        target: `≥ ${s.goodMinGatherRate}%`,
        met: m.gather3PlusRate !== null && m.gather3PlusRate >= s.goodMinGatherRate,
      },
      {
        label: '합류 인원차',
        value: numAdvDisplay,
        target: `≥ ${s.goodMinNumAdv}명`,
        met: m.avgNumAdv !== null && m.avgNumAdv >= s.goodMinNumAdv,
      },
      {
        label: '후속 정리 안정률',
        value: formatOptionalPct(m.cleanAftermathRate),
        target: `≥ ${t.cleanAftermathRate}%`,
        met: m.cleanAftermathRate !== null && m.cleanAftermathRate >= t.cleanAftermathRate,
      },
    ],
    winAvgDisplay: formatOptionalPct(m.winAvgObjSecureRate, '-'),
    lossAvgDisplay: formatOptionalPct(m.lossAvgObjSecureRate, '-'),
    ...formatSplit(stage),
    recommendation: {
      timingTag: '오브젝트 45초 전',
      title: '미드·사이드 선푸시 후 먼저 합류 · 열세 시 과감한 교환',
      currentVsGoal: `확보율 ${secureDisplay} · 합류 ${numAdvDisplay} → 우세 전환`,
      voiceScript:
        '40초 전 미드 먼저 밀고 4명 모여주자! 인원 안 맞으면 싸우지 말고 반대편 포탑·유충 교환!',
      whyNow: '오브젝트 싸움에서 먼저 인원 우세를 잡는 것이 우리 팀 승패를 가장 크게 가릅니다.',
      actionSteps: [
        '오브젝트 45초 전 미드 웨이브 선푸시로 합류 턴 먼저 잡기',
        '아군 1명 이상 귀환/사이드로 인원 열세면 핑 찍고 반대편 포탑·캠프 교환 선택하기',
      ],
    },
  };
}

export function presentRiskManagement(
  stage: Extract<GameFlowStageEvaluation, { id: 'risk_management' }>
): GameFlowStageView {
  const m = stage.metrics;
  const s = GAME_FLOW_POLICY.riskManagement.scoring;
  const t = GAME_FLOW_POLICY.riskManagement.subTargets;

  return {
    id: stage.id,
    order: stage.order,
    title: '리스크 관리',
    phaseLabel: '던짐 방지',
    status: stage.status,
    statusLabel: formatStatusLabel(stage.status),
    score: stage.score,
    primaryLabel: '오브젝트 직전 데스',
    primaryValue: `${m.avgPreObjDeaths}회`,
    targetLabel: `≤ ${s.goodMaxPreObjDeaths.toFixed(1)}회 · 고립사 ≤ ${s.goodMaxIsolatedDeaths}회`,
    summary:
      stage.status === 'good'
        ? '중요한 타이밍에 잘리는 실수가 적어 경기 흐름을 안정적으로 지키고 있습니다.'
        : `오브젝트 직전 잘림(${m.avgPreObjDeaths}회)이나 고립사(${m.avgIsolatedDeaths}회)로 흐름을 넘겨주는 장면이 반복됩니다.`,
    subMetrics: [
      {
        label: '오브젝트 직전 데스',
        value: `${m.avgPreObjDeaths}회`,
        target: `≤ ${s.goodMaxPreObjDeaths.toFixed(1)}회`,
        met: m.avgPreObjDeaths <= s.goodMaxPreObjDeaths,
      },
      {
        label: '경기당 고립사',
        value: `${m.avgIsolatedDeaths}회`,
        target: `≤ ${s.goodMaxIsolatedDeaths}회`,
        met: m.avgIsolatedDeaths <= s.goodMaxIsolatedDeaths,
      },
      {
        label: '리드 소실(던짐)',
        value: `${m.throwCount}/${m.matchCount}경기 (${m.throwRatePct}%)`,
        target: `≤ ${s.goodMaxThrowRatePct}%`,
        met: m.throwRatePct <= s.goodMaxThrowRatePct,
      },
      {
        label: '가치 데스 비율',
        value: formatOptionalPct(m.valueDeathRate),
        target: `≥ ${t.valueDeathRate}%`,
        met: m.valueDeathRate === null || m.valueDeathRate >= t.valueDeathRate,
      },
    ],
    winAvgDisplay: m.winAvgPreObjDeaths !== null ? `${m.winAvgPreObjDeaths}회` : '-',
    lossAvgDisplay: m.lossAvgPreObjDeaths !== null ? `${m.lossAvgPreObjDeaths}회` : '-',
    ...formatSplit(stage),
    recommendation: {
      timingTag: '중후반 15분+',
      title: '오브젝트 1분 전 단독 전진 금지 · 유리할수록 템포 끊기',
      currentVsGoal: `오브젝트 직전 데스 ${m.avgPreObjDeaths}회 → 목표 ${s.goodMaxPreObjDeaths}회 이하`,
      voiceScript:
        '오브젝트 1분 전이야, 사이드 욕심내지 말고 바로 빠져! 킬 땄으면 추격 말고 정비하자',
      whyNow: `오브젝트 직전 데스(${m.avgPreObjDeaths}회)와 고립사(${m.avgIsolatedDeaths}회)만 줄여도 역전패 확률이 급격히 떨어집니다.`,
      actionSteps: [
        '오브젝트 60초 전에는 시야 없는 사이드 2차 라인 깊게 밀지 않기',
        '유리한 교전 후 딸피 무리 추격 대신 턴 끊고 집 정비 콜 외치기',
      ],
    },
  };
}

export function presentTeamfightClosing(
  stage: Extract<GameFlowStageEvaluation, { id: 'teamfight_closing' }>
): GameFlowStageView {
  const m = stage.metrics;
  const s = GAME_FLOW_POLICY.teamfightClosing.scoring;
  const t = GAME_FLOW_POLICY.teamfightClosing.subTargets;
  const survDisplay = formatOptionalPct(m.avgTfSurvival);
  const effDisplay = formatOptionalPct(m.avgEffDmgRatio);
  const targetTurretK = (t.turretDmg / 1000).toFixed(1);

  return {
    id: stage.id,
    order: stage.order,
    title: '한타 & 마무리',
    phaseLabel: '후반 교전',
    status: stage.status,
    statusLabel: formatStatusLabel(stage.status),
    score: stage.score,
    primaryLabel: '팀 한타 생존율',
    primaryValue: survDisplay,
    targetLabel: `≥ ${s.goodMinSurvival}% · 유효 딜 ≥ ${s.goodMinEffDmg}%`,
    summary:
      stage.status === 'good'
        ? '한타에서 살아서 딜을 넣고 포탑·오브젝트 철거로 게임을 잘 마무리하고 있습니다.'
        : `한타 생존율(${survDisplay}) 또는 유효 딜 전환(${effDisplay})이 낮아 교전 승리 후 스노우볼이 끊기는 경향이 있습니다.`,
    subMetrics: [
      {
        label: '팀 한타 생존율',
        value: survDisplay,
        target: `≥ ${s.goodMinSurvival}%`,
        met: m.avgTfSurvival !== null && m.avgTfSurvival >= s.goodMinSurvival,
      },
      {
        label: '유효 딜 비율',
        value: effDisplay,
        target: `≥ ${s.goodMinEffDmg}%`,
        met: m.avgEffDmgRatio !== null && m.avgEffDmgRatio >= s.goodMinEffDmg,
      },
      {
        label: '평균 팀 포탑 딜',
        value: `${(m.avgTurretDmg / 1000).toFixed(1)}k`,
        target: `≥ ${targetTurretK}k`,
        met: m.avgTurretDmg >= t.turretDmg,
      },
      {
        label: '놓친 마무리 기회',
        value: `${m.avgMissedOpp}회`,
        target: `≤ ${t.maxMissedOpp}회`,
        met: m.avgMissedOpp <= t.maxMissedOpp,
      },
    ],
    winAvgDisplay: formatOptionalPct(m.winAvgTfSurvival, '-'),
    lossAvgDisplay: formatOptionalPct(m.lossAvgTfSurvival, '-'),
    ...formatSplit(stage),
    recommendation: {
      timingTag: '한타 직전 · 직후',
      title: '포커싱 통일 + 한타 승리 직후 포탑·바론 즉시 전환',
      currentVsGoal: `한타 생존율 ${survDisplay} · 유효 딜 ${effDisplay} → ${s.goodMinSurvival}% / ${s.goodMinEffDmg}%+`,
      voiceScript:
        '우리 진입 각 맞추고 앞라인부터 같이 녹이자! 이겼으면 집 가지 말고 바로 미드 포탑·바론!',
      whyNow: `한타에서 살아서 나와야 포탑과 바론으로 게임을 닫을 수 있습니다 (놓친 마무리 기회 평균 ${m.avgMissedOpp}회).`,
      actionSteps: [
        '교전 전 "먼저 열지 / 받아칠지" 한 줄로 합의하고 점사 대상 콜하기',
        '한타 승리 직후 체력 남았으면 정글 캠프 대신 포탑·바론부터 밀기',
      ],
    },
  };
}
