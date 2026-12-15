import type { PersonalContribKpiId } from '@riftpulse/domain';
import type { Role } from '../../../shared/model/index.ts';

export const ROLE_CORE_LAYER2_SPEC: Record<
  Role,
  Array<{ label: string; baseline: string; desc: string }>
> = {
  TOP: [
    {
      label: '손해 데스 억제',
      baseline: '≤ 1.5회/판',
      desc: '교환 이득 없이 무리하게 내준 손해 데스를 억제해 사이드 주도권 유지',
    },
    {
      label: '사이드 압박 (포탑 철거 · 솔로킬)',
      baseline: '포탑 딜 ≥ 7k · 솔킬 ≥ 1.5 (압박 지수 ≥ 1.0)',
      desc: '1:1 라인전 주도권을 실제 사이드 포탑 철거 화력과 솔로킬 압박으로 환산',
    },
  ],
  JUG: [
    {
      label: '초반 정글링 · 성장 템포',
      baseline: '10분 정글CS ≥ 55 (또는 15분 XP차 ≥ 0)',
      desc: '초반 캠프 순환과 레벨 우위로 교전 타이밍 선점',
    },
    {
      label: '골드 대비 화력 (DMG/Gold)',
      baseline: '≥ 0.90',
      desc: '성장 자원을 소규모 교전과 한타 실질 화력으로 전환',
    },
  ],
  MID: [
    {
      label: '골드 대비 화력 (DMG/Gold)',
      baseline: '≥ 1.10',
      desc: '미드 핵심 딜러로서 획득 골드 대비 충분한 챔피언 딜량 산출',
    },
    {
      label: '유효 딜 집중도',
      baseline: '≥ 50%',
      desc: '단순 견제(허수 딜)가 아닌 실제 킬·교전으로 연결된 실질 딜 비중',
    },
  ],
  ADC: [
    {
      label: '골드 대비 화력 (DMG/Gold)',
      baseline: '≥ 1.25',
      desc: '팀 자원을 투자받는 주력 캐리로서 최고 수준의 골드당 딜 효율 달성',
    },
    {
      label: '손해 데스 억제 (원딜 생존)',
      baseline: '≤ 1.5회/판',
      desc: '교환 이득 없는 무리한 데스를 억제해 팀 주력 화력 공백 차단',
    },
  ],
  SUP: [
    {
      label: '손해 데스 억제',
      baseline: '≤ 1.5회/판',
      desc: '시야 작업·교전 설계 중 불필요한 무리 데스를 최소화해 턴 유지',
    },
    {
      label: '시야 설치량 (와드 경제)',
      baseline: '와드 설치 ≥ 18개/판',
      desc: '꾸준한 와드 설치량으로 아군 동선 안전망과 오브젝트 시야 공급',
    },
  ],
};

export const PERSONAL_CONTRIB_BASELINE_SPEC: Array<{
  id: PersonalContribKpiId;
  name: string;
  baseline: string;
  whyTeamContrib: string;
}> = [
  {
    id: 'contrib_pre_obj_survival',
    name: '오브젝트 직전 생존',
    baseline: '오브젝트 60초 전 데스 ≤ 0.7회/판',
    whyTeamContrib: '교전 직전 잘림을 막아 팀의 5:5 오브젝트 턴을 보전한 정도',
  },
  {
    id: 'contrib_kp_join',
    name: '팀 교전 · 킬 관여율 (KP)',
    baseline: '정글·서폿 ≥ 62% / 미드·원딜 ≥ 55% / 탑 ≥ 45%',
    whyTeamContrib: '혼자 사이드만 돌지 않고 아군 교전·합류에 실질적으로 참여한 비중',
  },
  {
    id: 'contrib_vision_share',
    name: '팀 시야 제거 · 분담 기여',
    baseline: '서폿 ≥ 16회 / 정글 ≥ 13회 / 미드·원딜 ≥ 7회 / 탑 ≥ 5회',
    whyTeamContrib:
      '서포터 단독 부담을 덜어주고 와드 제거와 팀 시야 분담에 참여한 정도 (단순 개인 제어와드 구매 수 단독 판정 배제)',
  },
  {
    id: 'contrib_obj_turret_conv',
    name: '오브젝트 · 포탑 전환 기여',
    baseline: '정글 ≥ 22k / 원딜 ≥ 12k / 탑 ≥ 9k / 미드 ≥ 8k / 서폿 ≥ 2k',
    whyTeamContrib:
      '개인 성장을 드래곤·바론·포탑 철거 등 팀 승리 목표로 환원한 순수 오브젝트·포탑 화력',
  },
  {
    id: 'contrib_tf_survival',
    name: '한타 생존 · 지속 기여',
    baseline: '12분+ 다수 교전 생존율 ≥ 58% (민감 구간 38~68%)',
    whyTeamContrib: '팀 한타에서 끝까지 살아남아 후속 오브젝트·포탑 턴까지 이어간 지속력',
  },
];
