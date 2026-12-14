import {
  type DiagnosticQuadrantId,
  type QuadrantDistributionResult,
  type QuadrantEvaluationResult,
  WIN_PILLARS_POLICY,
} from '@riftpulse/domain';

export interface DiagnosticQuadrantMeta {
  id: DiagnosticQuadrantId;
  title: string;
  shortLabel: string;
  badge: string;
  toneClass: string;
  pillClass: string;
  activeClass: string;
  summary: string;
  howToRead: string;
  nextAction: string;
}

export interface DiagnosticQuadrantEvaluation extends DiagnosticQuadrantMeta {
  teamMet: boolean;
  individualMet: boolean;
  teamPassCount: number;
  playerScore: number;
  playerGrade: string;
  gradeCapped: boolean;
}

export interface MemberQuadrantDistribution {
  totalGames: number;
  guardrailCapCount: number;
  counts: Record<DiagnosticQuadrantId, number>;
  rates: Record<DiagnosticQuadrantId, number>;
  dominantQuadrant: DiagnosticQuadrantMeta;
}

const MIN_INDIVIDUAL_SCORE = WIN_PILLARS_POLICY.quadrant.individualMinScore;

const QUADRANT_META_BY_ID: Record<DiagnosticQuadrantId, DiagnosticQuadrantMeta> = {
  ace_loss: {
    id: 'ace_loss',
    title: '고군분투 · 억울한 패배',
    shortLabel: '고군분투',
    badge: '팀 기둥 미달 × 개인 충족',
    toneClass: 'text-[#0369A1]',
    pillClass: 'bg-[#F0F9FF] text-[#0369A1] border-[#7DD3FC]',
    activeClass: 'border-[#38BDF8] bg-[#F0F9FF] ring-1 ring-[#38BDF8]/30',
    summary: '내 3계층 개인 역할은 다했으나 팀의 운영 축(초반·오브젝트·리스크)이 무너진 경기',
    howToRead: `개인 등급은 B~S권(${MIN_INDIVIDUAL_SCORE}점+)이지만 팀이 패배했다면, 개인 탓이 아니라 팀 운영 KPI 중 어느 단계가 끊겼는지(예: 오브젝트 직전 잘림, 15분 골드 열세)를 팀 단위로 복기해야 합니다.`,
    nextAction:
      '경기 리플레이 상단의 팀 운영 KPI와 4대 기둥 카드에서 미달 지표를 먼저 열어 팀 합류 타이밍을 맞추세요.',
  },
  perfect: {
    id: 'perfect',
    title: '완벽한 승리 · 이상적 싱크',
    shortLabel: '이상적 싱크',
    badge: '팀 기둥 충족 × 개인 충족',
    toneClass: 'text-[#3F6212]',
    pillClass: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    activeClass: 'border-[#84CC16] bg-[#ECFCCB]/60 ring-1 ring-[#84CC16]/35',
    summary: '팀 운영 기준과 개인 토탈 KPI(3계층 40+30+30)가 모두 맞물린 모범 경기',
    howToRead:
      '팀이 수적 우세로 오브젝트를 설계하고 한타에서 생존했으며, 각자 픽한 챔피언의 아키타입 특화 지표까지 제 몫을 다한 상태입니다.',
    nextAction:
      '이 경기의 초반 라인전 템포와 오브젝트 45초 전 선합류 루틴을 팀의 표준 승리 패턴으로 고정하세요.',
  },
  collapse: {
    id: 'collapse',
    title: '연쇄 붕괴 · 최우선 교정',
    shortLabel: '연쇄 붕괴',
    badge: '팀 기둥 미달 × 개인 미달',
    toneClass: 'text-[#BE123C]',
    pillClass: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    activeClass: 'border-[#FB7185] bg-[#FFF1F2] ring-1 ring-[#FB7185]/30',
    summary: '팀 운영과 개인 기본기(공통·역할)가 동시에 무너져 스노우볼이 크게 굴러간 경기',
    howToRead:
      '딜량이나 KDA를 보기 전에, 공통 최소(40점) + 역할 핵심(30점) 중 몇 개가 Guardrail에 걸렸는지부터 확인해야 합니다.',
    nextAction:
      '아키타입 특화 지표(30점)보다 "안 잘리기·시야·CS" 같은 기본 마지노선 1~2개 회복을 다음 판 목표로 잡으세요.',
  },
  bus_ride: {
    id: 'bus_ride',
    title: '팀 운영 편승 · 보완 필요',
    shortLabel: '팀 운영 편승',
    badge: '팀 기둥 충족 × 개인 미달',
    toneClass: 'text-[#A16207]',
    pillClass: 'bg-[#FEFCE8] text-[#A16207] border-[#FDE047]',
    activeClass: 'border-[#FACC15] bg-[#FEFCE8] ring-1 ring-[#FACC15]/35',
    summary: '팀 운영 덕분에 이겼지만, 본인은 기본기 미달 또는 Guardrail(B 상한)에 걸린 경기',
    howToRead:
      '승리에 가려져 놓치기 쉬운 구간입니다. 팀이 이겼더라도 공통·역할 기본 지표 2개 이상 미달로 B 상한이 발동했다면 다음 강한 상대를 만났을 때 구멍이 될 수 있습니다.',
    nextAction:
      '스코어카드에서 미달 항목을 체크하고, 이긴 판에서도 기본 책임만은 놓치지 않도록 점검하세요.',
  },
};

// 2x2 grid display order: top-left (ace_loss), top-right (perfect), bottom-left (collapse), bottom-right (bus_ride)
export const DIAGNOSTIC_QUADRANTS_META: DiagnosticQuadrantMeta[] = [
  QUADRANT_META_BY_ID.ace_loss,
  QUADRANT_META_BY_ID.perfect,
  QUADRANT_META_BY_ID.collapse,
  QUADRANT_META_BY_ID.bus_ride,
];

function getQuadrantMeta(id: DiagnosticQuadrantId): DiagnosticQuadrantMeta {
  switch (id) {
    case 'perfect':
      return QUADRANT_META_BY_ID.perfect;
    case 'ace_loss':
      return QUADRANT_META_BY_ID.ace_loss;
    case 'bus_ride':
      return QUADRANT_META_BY_ID.bus_ride;
    case 'collapse':
      return QUADRANT_META_BY_ID.collapse;
    default: {
      const exhaustive: never = id;
      throw new Error(`Unhandled DiagnosticQuadrantId: ${String(exhaustive)}`);
    }
  }
}

export function toQuadrantView(result: QuadrantEvaluationResult): DiagnosticQuadrantEvaluation {
  return {
    ...getQuadrantMeta(result.id),
    teamMet: result.teamMet,
    individualMet: result.individualMet,
    teamPassCount: result.teamPassCount,
    playerScore: result.playerScore,
    playerGrade: result.playerGrade,
    gradeCapped: result.gradeCapped,
  };
}

export function toQuadrantDistributionView(
  result: QuadrantDistributionResult
): MemberQuadrantDistribution {
  return {
    totalGames: result.totalGames,
    guardrailCapCount: result.guardrailCapCount,
    counts: result.counts,
    rates: result.rates,
    dominantQuadrant: getQuadrantMeta(result.dominantQuadrantId),
  };
}
