import { GAME_FLOW_POLICY, type GameFlowStageEvaluation } from '@riftpulse/domain';
import {
  formatOptionalGold,
  formatOptionalPct,
  formatSignedGold,
  formatSplit,
  formatStatusLabel,
  type GameFlowStageView,
} from './stageViewTypes.ts';

export function presentEarlyLane(
  stage: Extract<GameFlowStageEvaluation, { id: 'early_lane' }>
): GameFlowStageView {
  const m = stage.metrics;
  const s = GAME_FLOW_POLICY.earlyLane.scoring;
  const t = GAME_FLOW_POLICY.earlyLane.subTargets;
  const gd15Display = formatOptionalGold(m.avgGd15);
  const stretchDisplay = formatSignedGold(t.stretchGoalGd15);

  return {
    id: stage.id,
    order: stage.order,
    title: '초반 라인전',
    phaseLabel: '0~14분',
    status: stage.status,
    statusLabel: formatStatusLabel(stage.status),
    score: stage.score,
    primaryLabel: '15분 팀 골드차',
    primaryValue: gd15Display,
    targetLabel: `≥ ${s.goodMinGd15}G · 14분 전 데스 ≤ ${s.goodMaxDeaths}`,
    summary:
      stage.status === 'good'
        ? '초반 라인전 기반이 탄탄해 중반 운영으로 매끄럽게 넘어가고 있습니다.'
        : m.avgEarlyDeaths14m > s.goodMaxDeaths
          ? `14분 전 데스가 평균 ${m.avgEarlyDeaths14m}회로 많아 초반 주도권이 흔들립니다.`
          : m.avgGd15 === null
            ? '15분 골드차 표본이 없어 초반 데스 억제와 라인 주도권 관리를 함께 점검해야 합니다.'
            : `15분 골드가 평균 ${gd15Display}로 밀려 중반 설계가 빡빡해집니다.`,
    subMetrics: [
      {
        label: '15분 골드차',
        value: gd15Display,
        target: `≥ ${s.goodMinGd15}G`,
        met: m.avgGd15 !== null && m.avgGd15 >= s.goodMinGd15,
      },
      {
        label: '14분 전 팀 데스',
        value: `${m.avgEarlyDeaths14m}회`,
        target: `≤ ${s.goodMaxDeaths}회`,
        met: m.avgEarlyDeaths14m <= s.goodMaxDeaths,
      },
      {
        label: '초반 소규모 교전',
        value: formatOptionalPct(m.skirmishWinRate),
        target: `≥ ${t.skirmishWinRate}%`,
        met: m.skirmishWinRate !== null && m.skirmishWinRate >= t.skirmishWinRate,
      },
      {
        label: '15분 골드 우세율',
        value: formatOptionalPct(m.gd15LeadRate),
        target: `≥ ${t.gd15LeadRate}%`,
        met: m.gd15LeadRate !== null && m.gd15LeadRate >= t.gd15LeadRate,
      },
    ],
    winAvgDisplay: formatOptionalGold(m.winAvgGd15, '-'),
    lossAvgDisplay: formatOptionalGold(m.lossAvgGd15, '-'),
    ...formatSplit(stage),
    recommendation:
      m.avgEarlyDeaths14m > s.goodMaxDeaths
        ? {
            timingTag: '초반 3~14분',
            title: '14분 전 무리한 킬각·갱킹 노출 줄이기',
            currentVsGoal: `14분 전 데스 ${m.avgEarlyDeaths14m}회 → 목표 ${s.goodMaxDeaths}회 이하`,
            voiceScript:
              '상대 정글 위치 안 보이면 웨이브만 받아먹자, 14분 전 데스 줄이고 반반만 가도 이긴다',
            whyNow: `초반 데스가 쌓이면 15분 골드(${gd15Display})가 벌어져 중반 오브젝트 설계가 어려워집니다.`,
            actionSteps: [
              '3분 30초 첫 바위게 타이밍에 상대 정글 시작 위치 브리핑하기',
              '불리한 라인은 무리한 딜교환 대신 CS·경험치 손실 최소화하기',
            ],
          }
        : {
            timingTag: '초반 5~14분',
            title: '라인 주도권 확보 후 첫 유충·1차 포탑 압박 연결',
            currentVsGoal: `15분 골드 ${gd15Display} → 목표 ${stretchDisplay} 이상`,
            voiceScript:
              '우리 강사이드 웨이브 먼저 밀고 정글이랑 유충·1차 포탑 압박까지 턴 맞춰서 챙기자',
            whyNow: `초반에 ${s.goodMinGd15}G 이상(${stretchDisplay} 목표) 우위를 만들면 중반 오브젝트 합류 주도권과 팀 승률이 크게 올라갑니다.`,
            actionSteps: [
              '유리한 라인(강사이드)을 중심으로 정글 동선 맞추기',
              '라인전 킬/귀환 직후 빅웨이브를 1차 포탑에 박아 골드 격차와 유충 턴 연결하기',
            ],
          },
  };
}

export function presentVisionControl(
  stage: Extract<GameFlowStageEvaluation, { id: 'vision_control' }>
): GameFlowStageView {
  const m = stage.metrics;
  const s = GAME_FLOW_POLICY.visionControl.scoring;
  const t = GAME_FLOW_POLICY.visionControl.subTargets;
  const blindDisplay = formatOptionalPct(m.blindRate);

  return {
    id: stage.id,
    order: stage.order,
    title: '시야 & 정보전',
    phaseLabel: '전 구간',
    status: stage.status,
    statusLabel: formatStatusLabel(stage.status),
    score: stage.score,
    primaryLabel: '팀 합산 VSPM',
    primaryValue: `${m.avgTeamVspmSum.toFixed(2)}점/분`,
    targetLabel: `≥ ${s.goodMinVspm} · ${s.visionShareMinBuyers}인+ 분담 ≥ ${s.goodMinShareRate}%`,
    summary:
      stage.status === 'good'
        ? `팀 전체 시야 점수(VSPM ≥ ${s.goodMinVspm})와 ${s.visionShareMinBuyers}인 이상 시야 분담·적 와드 제거가 안정적으로 작동하고 있습니다.`
        : `팀 합산 VSPM(${m.avgTeamVspmSum.toFixed(2)}점/분) 또는 ${s.visionShareMinBuyers}인+ 시야 분담(${m.visionShareRate}%)이 낮고, 블라인드 진입(${blindDisplay})이 잦습니다.`,
    subMetrics: [
      {
        label: '팀 합산 VSPM',
        value: `${m.avgTeamVspmSum.toFixed(2)}/분`,
        target: `≥ ${s.goodMinVspm}/분`,
        met: m.avgTeamVspmSum >= s.goodMinVspm,
      },
      {
        label: `${s.visionShareMinBuyers}인+ 시야 분담률`,
        value: `${m.visionShareRate}%`,
        target: `≥ ${s.goodMinShareRate}%`,
        met: m.visionShareRate >= s.goodMinShareRate,
      },
      {
        label: '블라인드 진입률',
        value: blindDisplay,
        target: `≤ ${s.goodMaxBlindRate}%`,
        met: m.blindRate === null || m.blindRate <= s.goodMaxBlindRate,
      },
      {
        label: '경기당 와드 제거',
        value: `${m.avgWardsKilled}개`,
        target: `≥ ${t.wardsKilled}개`,
        met: m.avgWardsKilled >= t.wardsKilled,
      },
    ],
    winAvgDisplay: m.winAvgVspmSum !== null ? `${m.winAvgVspmSum.toFixed(2)}/분` : '-',
    lossAvgDisplay: m.lossAvgVspmSum !== null ? `${m.lossAvgVspmSum.toFixed(2)}/분` : '-',
    ...formatSplit(stage),
    recommendation: {
      timingTag: '15분+ · 오브젝트 60초 전',
      title: `팀 VSPM ${s.goodMinVspm} 달성 · ${s.visionShareMinBuyers}인 이상 시야 분담 & 블라인드 진입 금지`,
      currentVsGoal: `팀 VSPM ${m.avgTeamVspmSum.toFixed(2)}/분 · ${s.visionShareMinBuyers}인+ 분담 ${m.visionShareRate}% → ${s.goodMinVspm} / ${s.goodMinShareRate}%+`,
      voiceScript:
        '오브젝트 1분 전 귀환 시 정글·서폿 외 라이너 2명도 시야 같이 분담하고, 어두운 강가는 2인 이상 동행하자',
      whyNow: `단순 60초 전 와드 개수가 아니라 팀 합산 VSPM(${m.avgTeamVspmSum.toFixed(2)})과 ${s.visionShareMinBuyers}인+ 시야 분담·블라인드 억제(${blindDisplay})가 실제 승패를 가릅니다.`,
      actionSteps: [
        '15분 이후 미드 선푸시와 동시에 정글·서폿+라이너가 강가 국경선 시야와 렌즈 제거를 함께 분담하기',
        '시야 없는 부시 체크는 절대 혼자 가지 말고 2인 이상 함께 진입하기',
      ],
    },
  };
}
