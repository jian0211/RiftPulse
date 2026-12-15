import type {
  CompetencyId,
  CrossDiagnosisPatternId,
  KpiHorizon,
  KpiId,
  WinPillarId,
} from '@riftpulse/domain';
import type { KpiBaselineSpecItem } from './crossDiagnosisTypes.ts';
import { KPI_PILLAR_SHORT_LABELS } from './kpiMeta.ts';

export const PILLAR_SHORT_LABELS = KPI_PILLAR_SHORT_LABELS;

export const HORIZON_LABELS: Record<KpiHorizon, string> = {
  all: '전체 누적',
  recent10: '최근 10경기',
  recent5: '최근 5경기',
  single: '단판 정밀 분석',
};

export const COMPETENCY_BLUEPRINTS: Array<{
  id: CompetencyId;
  order: number;
  title: string;
  checkQuestion: string;
  mappedPillarIds: WinPillarId[];
  mappedKpiIds: KpiId[];
}> = [
  {
    id: 'laning_wave',
    order: 1,
    title: '라인전 및 웨이브 관리',
    checkQuestion: '단순 CS 수급을 넘어 프리징·빅웨이브 설계로 상대의 손실을 유도했는가?',
    mappedPillarIds: ['early'],
    mappedKpiIds: ['ind_gd_csd_15', 'ind_cspm', 'team_early_plates'],
  },
  {
    id: 'map_vision',
    order: 2,
    title: '맵 리딩과 시야 장악',
    checkQuestion: '상대 정글 동선을 추론하고, 교전 1분 전 핵심 길목에 시야를 선점했는가?',
    mappedPillarIds: ['objective', 'risk'],
    mappedKpiIds: ['ind_vspm', 'team_vspm'],
  },
  {
    id: 'objective_side',
    order: 3,
    title: '오브젝트 타이밍과 사이드 운영',
    checkQuestion:
      '주요 오브젝트 생성 40~60초 전 라인 주도권을 확보하고 텔레포트 유무에 맞춰 사이드를 운영했는가?',
    mappedPillarIds: ['objective'],
    mappedKpiIds: ['team_obj_setup', 'team_kill_obj_conv'],
  },
  {
    id: 'combat_positioning',
    order: 4,
    title: '교전 포지셔닝 및 스킬 배분',
    checkQuestion:
      '역할군에 맞는 거리를 유지하고, 상대 핵심 스킬이 빠진 타이밍에 맞춰 스킬을 배분했는가?',
    mappedPillarIds: ['combat'],
    mappedKpiIds: ['ind_dmg_per_gold', 'team_lead_closing'],
  },
  {
    id: 'death_control',
    order: 5,
    title: '데스 관리 (손해 최소화)',
    checkQuestion: '불리한 구도에서 무리한 교전을 피하고 경험치를 챙기며 다음 턴을 기약했는가?',
    mappedPillarIds: ['risk'],
    mappedKpiIds: ['ind_solo_deaths', 'team_lead_closing'],
  },
];

export const KPI_BASELINE_SPEC: KpiBaselineSpecItem[] = [
  {
    id: 'ind_gd_csd_15',
    group: 'individual',
    name: '15분 격차 (GD@15 / CSD@15)',
    baseline: '0 이상 (불리 상성 약 -300G / -10CS 이내 방어)',
    flexibilityNote: '서포터는 CS 격차 대신 15분 골드차 중심으로 탄력 해석',
    competencyId: 'laning_wave',
    pillarId: 'early',
  },
  {
    id: 'ind_cspm',
    group: 'individual',
    name: '분당 CS (CS/min)',
    baseline: '라이너 기준 평균 6.5 ~ 7.0개 이상',
    flexibilityNote: '정글은 캠프 효율(≥ 5.8) 탄력 적용, 서포터는 수급 의무 면제',
    competencyId: 'laning_wave',
    pillarId: 'early',
  },
  {
    id: 'ind_solo_deaths',
    group: 'individual',
    name: '솔로 데스 (Unassisted Deaths)',
    baseline: '게임당 1회 이하',
    flexibilityNote: '시야 없는 사이드 푸시·무리한 1:1 공짜 데스 억제 (현재 고립사 실측 기준)',
    competencyId: 'death_control',
    pillarId: 'risk',
  },
  {
    id: 'ind_dmg_per_gold',
    group: 'individual',
    name: '골드 대비 딜량 (DMG/Gold)',
    baseline: '딜러 포지션 기준 1.0 이상',
    flexibilityNote: '탱커·유틸 서포터 및 탱 정글은 역할군 특성에 맞춰 하한 탄력 해석',
    competencyId: 'combat_positioning',
    pillarId: 'combat',
  },
  {
    id: 'ind_vspm',
    group: 'individual',
    name: '분당 시야 점수 (개인 VSPM)',
    baseline: '라이너 1.0점 이상 / 정글·서포터 2.0점 이상',
    flexibilityNote: '9레벨 장신구 전환 및 교전 1분 전 핵심 길목 시야 선점 기준',
    competencyId: 'map_vision',
    pillarId: 'objective',
  },
  {
    id: 'team_early_plates',
    group: 'team',
    name: '초반 우위 · 포탑 압박',
    baseline: '15분 팀 골드차 ≥ +1,000G · 팀 포탑 철거 딜 ≥ 22k',
    flexibilityNote: '라인전 우세를 15분 골드 격차와 실제 포탑 철거 압박으로 환산했는지 점검',
    competencyId: 'laning_wave',
    pillarId: 'early',
  },
  {
    id: 'team_obj_setup',
    group: 'team',
    name: '오브젝트 선점 타이밍',
    baseline: '생성 30~45초 전 3인+ 집결 · 시야 장악 (확보율 ≥ 60%)',
    flexibilityNote: '기존 기둥 02의 합류 인원 우세 원칙과 연동해 판정',
    competencyId: 'objective_side',
    pillarId: 'objective',
  },
  {
    id: 'team_kill_obj_conv',
    group: 'team',
    name: '킬-오브젝트 전환율',
    baseline: '전환율 ≥ 65% · 미전환 기회 ≤ 0.8회/판',
    flexibilityNote: '단순 킬 추격 대신 오브젝트·포탑 후속 이득 연결 비율과 미전환 빈도 동시 측정',
    competencyId: 'objective_side',
    pillarId: 'combat',
  },
  {
    id: 'team_vspm',
    group: 'team',
    name: '팀 합산 시야 점수',
    baseline: '팀 전체 분당 시야 ≥ 6.5점 · 제어와드 ≥ 4인 분담',
    flexibilityNote: '5인 고정 큐 기준 서폿 단독 부담을 넘어 4인 이상 제어와드 분담 여부 병행 확인',
    competencyId: 'map_vision',
    pillarId: 'objective',
  },
  {
    id: 'team_lead_closing',
    group: 'team',
    name: '리드 굳히기',
    baseline: '15분 리드 승률 ≥ 75% · 급락(Throw) ≤ 15%',
    flexibilityNote: '15분 우세 경기 승률과 Throw 억제율을 동시에 반영해 점수 산출',
    competencyId: 'death_control',
    pillarId: 'combat',
  },
];

export const CROSS_DIAGNOSIS_RULES: Array<{
  id: CrossDiagnosisPatternId;
  axisTag: string;
  title: string;
  diagnosis: string;
  focusAction: string;
}> = [
  {
    id: 'ind_high_team_low',
    axisTag: '개인 KPI 우수 × 팀 KPI 부진',
    title: '턴 배분 지연 · 사이드 합류 괴리',
    diagnosis:
      '라인전과 개인 체급은 이겼으나 웨이브를 밀어놓고 쓰는 턴 배분이 늦었거나, 사이드 운영 중 합류 타이밍이 어긋나 팀이 수적 열세 교전을 반복했을 가능성이 높습니다.',
    focusAction:
      '오브젝트 생성 45~60초 전 웨이브 푸시 후 즉시 합류 콜을 맞춰 개인 우위를 팀 이득으로 전환합니다.',
  },
  {
    id: 'ideal_sync',
    axisTag: '개인 KPI 우수 × 팀 KPI 우수',
    title: '이상적 싱크 · 표준 승리 패턴',
    diagnosis: '개인 라인전·자원 효율과 팀 단위 오브젝트 선점·리드 굳히기가 맞물린 상태입니다.',
    focusAction: '현재 경기의 초반 웨이브 설계와 오브젝트 선집결 루틴을 팀의 표준 콜로 고정합니다.',
  },
  {
    id: 'both_low',
    axisTag: '개인 KPI 부진 × 팀 KPI 부진',
    title: '기본기 · 운영 동시 붕괴 (최우선 교정)',
    diagnosis:
      '개인 마지노선(15분 방어·고립사 억제)과 팀 합류·시야가 동시에 흔들려 스노우볼이 크게 벌어진 상태입니다.',
    focusAction:
      '복잡한 설계보다 15분 -300G 방어, 게임당 솔로 데스 1회 이하, 3인+ 선집결부터 우선 복구합니다.',
  },
  {
    id: 'team_high_ind_low',
    axisTag: '팀 KPI 우수 × 개인 KPI 부진',
    title: '과도한 로밍·조기 합류로 체급 저하',
    diagnosis:
      '팀 운영 호흡은 좋았으나 과도한 로밍이나 조기 합류로 본인 라인 미니언·경험치를 대량 손실해 중후반 체급이 무너진 상태일 가능성이 높습니다.',
    focusAction:
      '합류 전 최소 1웨이브 이상을 포탑에 밀어 넣은 뒤 이동하여 CS/min 6.5~7.0 마지노선을 지킵니다.',
  },
];
