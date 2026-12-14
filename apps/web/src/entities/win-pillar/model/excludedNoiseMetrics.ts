import type { WinPillarId } from '@riftpulse/domain';

export interface ExcludedNoiseMetric {
  id: string;
  name: string;
  mythBelief: string;
  reason: string;
  replacedByPillarId: WinPillarId;
  replacedByLabel: string;
}

export const EXCLUDED_NOISE_METRICS: ExcludedNoiseMetric[] = [
  {
    id: 'obj_wards_60s',
    name: '오브젝트 60초 전 와드 단순 개수',
    mythBelief: '"오브젝트 직전에 와드를 많이 박으면 시야 싸움에서 이긴다"',
    reason:
      '3~5분 전에 미리 박아둔 제어와드를 놓치고, 실제 우리 팀 전적에서도 와드 개수보다 "오브젝트 직전 안 잘리고 먼저 인원이 모이는 것"이 승패를 압도적으로 갈랐습니다.',
    replacedByPillarId: 'objective',
    replacedByLabel: '② 오브젝트 합류 인원 우세로 대체',
  },
  {
    id: 'gold_hoard',
    name: '골드 미사용 시간 (Gold Hoard)',
    mythBelief: '"돈을 안 쓰고 들고 있으면 스노우볼 손해이므로 무조건 감점해야 한다"',
    reason:
      '이기는 판에서 킬을 많이 먹고 오래 살아남아 귀환이 늦어지면 오히려 수치가 높게 나오는 역전 현상이 있어 패널티 지표로 부적합합니다.',
    replacedByPillarId: 'combat',
    replacedByLabel: '④ 한타 생존율 · 유효 딜로 대체',
  },
  {
    id: 'control_wards_fb',
    name: '단순 개인 제어와드 구매 수 · 퍼스트블러드 단독 판정',
    mythBelief: '"제어와드를 많이 사고 퍼블을 따면 유리한 게임이다"',
    reason:
      '실제 팀 전적에서 패배한 판의 개인 제어와드 구매 수와 퍼블 관여율이 오히려 더 높아 단독 판정 기준으로 부적합합니다. (팀 4인 이상 시야 분담·와드 제거 합산 지표만 보조 반영)',
    replacedByPillarId: 'early',
    replacedByLabel: '① 15분 골드차 · 팀 VSPM(4인+ 분담)으로 대체',
  },
];
