import {
  CHAMPION_ARCHETYPE_POLICY,
  type CompIdentityResult,
  type CompPrimaryStyleId,
  type CompTagId,
} from '@riftpulse/domain';

export interface CompIdentityProfile {
  primaryStyle: string;
  tags: string[];
  frontlineCount: number;
  engageCount: number;
  scalingCarryCount: number;
  splitCount: number;
  winPlanHint: string;
}

function presentCompTag(tagId: CompTagId, frontlineCount: number): string {
  switch (tagId) {
    case 'strong_engage':
      return '강한 이니시';
    case 'solid_frontline':
      return `앞라인 ${frontlineCount}명`;
    case 'thin_frontline':
      return '앞라인 부족 주의';
    case 'late_teamfight':
      return '중후반 한타 화력';
    case 'protect_carry':
      return '캐리 보호 조합';
    case 'split_131':
      return '1-3-1 사이드 압박';
    case 'early_lane_prio':
      return '초반 라인 주도권';
    default: {
      const exhaustive: never = tagId;
      throw new Error(`Unhandled CompTagId: ${String(exhaustive)}`);
    }
  }
}

function presentPrimaryStyle(styleId: CompPrimaryStyleId): {
  primaryStyle: string;
  winPlanHint: string;
} {
  const goalGd15 =
    CHAMPION_ARCHETYPE_POLICY.identityThresholds.earlySnowballGoalGd15.toLocaleString();
  switch (styleId) {
    case 'hard_engage':
      return {
        primaryStyle: '정면 이니시 · 한타 조합',
        winPlanHint:
          '오브젝트 직전 선합류 후 확실한 선이니시로 한타를 열면 강합니다. 싸우기 전 고립 데스만 피하세요.',
      };
    case 'protect_carry':
      return {
        primaryStyle: '후반 캐리 보호 조합',
        winPlanHint:
          '초반 무리한 소규모 교전을 줄이고, 원딜/메이지가 2~3코어 타이밍까지 안전하게 성장해 한타 생존율을 높이는 게 핵심입니다.',
      };
    case 'split_pick':
      return {
        primaryStyle: '사이드 스플릿 · 픽오프 조합',
        winPlanHint:
          '정면 5:5보다 사이드 포탑 압박과 시야 밖 잘라먹기(픽오프)로 수적 우위를 만든 뒤 오브젝트를 챙기세요.',
      };
    case 'early_snowball':
      return {
        primaryStyle: '초반 주도권 · 스노우볼 조합',
        winPlanHint: `14분 전 라인 주도권과 첫 유충·드래곤을 먼저 선점해 15분 골드차(+${goalGd15}G 이상)를 벌려야 유리합니다.`,
      };
    case 'poke_kite_thin_front':
      return {
        primaryStyle: '포킹 · 카이팅 조합 (앞라인 얇음)',
        winPlanHint:
          '앞라인이 얇아 먼저 물리면 불리합니다. 오브젝트 선합류 후 받아치는 구도와 한타 생존 포지셔닝이 중요합니다.',
      };
    case 'balanced':
      return {
        primaryStyle: '밸런스 한타 조합',
        winPlanHint:
          '15분까지 무리 없이 버틴 뒤 오브젝트 합류 인원 우세로 5:5 한타를 설계하는 조합입니다.',
      };
    default: {
      const exhaustive: never = styleId;
      throw new Error(`Unhandled CompPrimaryStyleId: ${String(exhaustive)}`);
    }
  }
}

export function toCompIdentityView(result: CompIdentityResult): CompIdentityProfile {
  const { primaryStyle, winPlanHint } = presentPrimaryStyle(result.primaryStyleId);
  return {
    primaryStyle,
    tags: result.tagIds.map((id) => presentCompTag(id, result.frontlineCount)),
    frontlineCount: result.frontlineCount,
    engageCount: result.engageCount,
    scalingCarryCount: result.scalingCarryCount,
    splitCount: result.splitCount,
    winPlanHint,
  };
}
