import {
  type TeamPillarEvidenceItem,
  WIN_PILLARS_POLICY,
  type WinPillarId,
} from '@riftpulse/domain';

export interface TeamPillarEvidenceStat {
  id: WinPillarId;
  order: number;
  title: string;
  phaseLabel: string;
  phaseType: 'timeline' | 'spanning';
  shortRule: string;
  question: string;
  whyItMatters: string;
  actionRule: string;
  metricName: string;
  targetDisplay: string;
  winAvgDisplay: string;
  lossAvgDisplay: string;
  metWinRate: number | null;
  metSample: string;
  missWinRate: number | null;
  missSample: string;
  winRateGap: number | null;
}

const NO_DATA_LABEL = '집계 없음';

function formatGoldAvg(value: number | null): string {
  if (value === null) return NO_DATA_LABEL;
  const rounded = Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString()}G`;
}

function formatNumAdvAvg(value: number | null): string {
  if (value === null) return NO_DATA_LABEL;
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}명`;
}

function formatCountAvg(value: number | null): string {
  if (value === null) return NO_DATA_LABEL;
  return `${value.toFixed(1)}회`;
}

function formatPercentAvg(value: number | null): string {
  if (value === null) return NO_DATA_LABEL;
  return `${Math.round(value)}%`;
}

function buildSplitFields(item: TeamPillarEvidenceItem) {
  return {
    metWinRate: item.split.metWinRate,
    metSample: `${item.split.metWins}/${item.split.metTotal}`,
    missWinRate: item.split.missWinRate,
    missSample: `${item.split.missWins}/${item.split.missTotal}`,
    winRateGap: item.split.winRateGap,
  };
}

function presentEvidenceItem(item: TeamPillarEvidenceItem): TeamPillarEvidenceStat {
  const splitFields = buildSplitFields(item);

  switch (item.id) {
    case 'early': {
      const { passMinGd15, passMaxDeaths } = WIN_PILLARS_POLICY.early;
      return {
        id: item.id,
        order: item.order,
        title: '초반 기반',
        phaseLabel: '0~14분 라인전',
        phaseType: 'timeline',
        shortRule: `15분 골드차 ≥ ${passMinGd15}G · 14분 전 데스 ≤ ${passMaxDeaths}`,
        question: '초반에 굴릴 힘(골드·주도권)을 잃지 않고 버텼는가?',
        whyItMatters: `우리 팀 전적에서 15분 골드가 ${passMinGd15}G 이상이면 승률이 급상승하지만, 초반에 터지면 역전 빈도가 극도로 낮습니다. 무리한 킬각보다 안 터지는 라인전이 1순위입니다.`,
        actionRule: `14분 전 팀 데스 ${passMaxDeaths}회 이하 유지 · 불리한 라인은 CS/경험치 손실 최소화`,
        metricName: '15분 팀 골드차 (GD@15)',
        targetDisplay: `≥ ${passMinGd15}G`,
        winAvgDisplay: formatGoldAvg(item.winAvg),
        lossAvgDisplay: formatGoldAvg(item.lossAvg),
        ...splitFields,
      };
    }
    case 'objective':
      return {
        id: item.id,
        order: item.order,
        title: '오브젝트 설계',
        phaseLabel: '14~25분 중반 운영',
        phaseType: 'timeline',
        shortRule: '합류 인원 우세 (아군 ≥ 상대)',
        question: '용·유충·전령·바론 싸움을 수적 우세 조건에서 시작했는가?',
        whyItMatters:
          '단순 와드 개수보다 "오브젝트 생성 전 누가 먼저 모여 인원 우세를 만들었는가"가 우리 팀 승패를 압도적으로 가릅니다.',
        actionRule: '오브젝트 40~60초 전 라인 정리 후 먼저 합류 · 인원 열세 시 과감히 교환 선택',
        metricName: '오브젝트 합류 인원 우세',
        targetDisplay: '아군 ≥ 상대',
        winAvgDisplay: formatNumAdvAvg(item.winAvg),
        lossAvgDisplay: formatNumAdvAvg(item.lossAvg),
        ...splitFields,
      };
    case 'risk': {
      const { passMaxPreObjDeaths } = WIN_PILLARS_POLICY.risk;
      return {
        id: item.id,
        order: item.order,
        title: '리스크 관리',
        phaseLabel: '전 구간 실수 억제',
        phaseType: 'spanning',
        shortRule: `오브젝트 직전 데스 ≤ ${passMaxPreObjDeaths}회`,
        question: '안 죽어도 될 타이밍(오브젝트 직전·고립)에 흐름을 넘겨주지 않았는가?',
        whyItMatters:
          '교환 이득이 없는 손해 데스와 오브젝트 직전 잘림이 겹치면, 유리하던 게임도 한 번에 무너집니다.',
        actionRule: `오브젝트 1분 전 단독 시야 체크 금지 · 팀 오브젝트 직전 데스 ${passMaxPreObjDeaths}회 이하 억제`,
        metricName: '오브젝트 직전 데스',
        targetDisplay: `≤ ${passMaxPreObjDeaths}회`,
        winAvgDisplay: formatCountAvg(item.winAvg),
        lossAvgDisplay: formatCountAvg(item.lossAvg),
        ...splitFields,
      };
    }
    case 'combat': {
      const { passMinSurvival } = WIN_PILLARS_POLICY.combat;
      return {
        id: item.id,
        order: item.order,
        title: '전투 · 마무리',
        phaseLabel: '12분+ 한타 & 철거',
        phaseType: 'timeline',
        shortRule: `팀 한타 생존율 ≥ ${passMinSurvival}%`,
        question: '한타에서 살아서 딜을 넣고 포탑·오브젝트 철거로 연결했는가?',
        whyItMatters: `한타 생존율이 ${passMinSurvival}% 이상인 경기에서 승률이 압도적입니다. 킬 교환 후 살아남아야 포탑과 바론으로 게임을 닫을 수 있습니다.`,
        actionRule: `팀 한타 생존율 ${passMinSurvival}% 이상 · 한타 승리 직후 귀환 대신 포탑/오브젝트 전환`,
        metricName: '팀 한타 생존율',
        targetDisplay: `≥ ${passMinSurvival}%`,
        winAvgDisplay: formatPercentAvg(item.winAvg),
        lossAvgDisplay: formatPercentAvg(item.lossAvg),
        ...splitFields,
      };
    }
    default: {
      const exhaustive: never = item.id;
      throw new Error(`Unhandled WinPillarId: ${String(exhaustive)}`);
    }
  }
}

export function toTeamPillarEvidenceView(
  items: readonly TeamPillarEvidenceItem[]
): TeamPillarEvidenceStat[] {
  return items.map(presentEvidenceItem);
}
