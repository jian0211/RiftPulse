import { describe, expect, it } from 'vitest';
import { isDomainError } from '../shared/index.ts';
import {
  analyzeCompIdentity,
  analyzeDraftXRay,
  CHAMPION_ARCHETYPE_POLICY,
  type CompSlotInput,
} from './index.ts';

const ALL_AD_COMP: CompSlotInput[] = [
  { championName: 'Renekton', role: 'TOP' },
  { championName: 'LeeSin', role: 'JUG' },
  { championName: 'Zed', role: 'MID' },
  { championName: 'Jinx', role: 'ADC' },
  { championName: 'Pyke', role: 'SUP' },
];

const AP_HEAVY_COMP: CompSlotInput[] = [
  { championName: 'Rumble', role: 'TOP' },
  { championName: 'Lillia', role: 'JUG' },
  { championName: 'Ahri', role: 'MID' },
  { championName: 'Ziggs', role: 'ADC' },
  { championName: 'Lux', role: 'SUP' },
];

const LATE_PROTECT_COMP: CompSlotInput[] = [
  { championName: 'Ornn', role: 'TOP' },
  { championName: 'Sejuani', role: 'JUG' },
  { championName: 'Azir', role: 'MID' },
  { championName: 'Jinx', role: 'ADC' },
  { championName: 'Lulu', role: 'SUP' },
];

const EARLY_SNOWBALL_COMP: CompSlotInput[] = [
  { championName: 'Renekton', role: 'TOP' },
  { championName: 'LeeSin', role: 'JUG' },
  { championName: 'Leblanc', role: 'MID' },
  { championName: 'Draven', role: 'ADC' },
  { championName: 'Nautilus', role: 'SUP' },
];

describe('champion-archetype 조합 정체성 & Draft X-Ray 도메인 공식', () => {
  it('빈 슬롯 배열이면 거짓 AP 100% 편중 경고나 앞라인 부족 판정 없이 안전한 기본값을 반환한다', () => {
    // Given
    const emptySlots: CompSlotInput[] = [];

    // When
    const identity = analyzeCompIdentity(emptySlots);
    const xray = analyzeDraftXRay(emptySlots);

    // Then
    expect(identity.primaryStyleId).toBe('balanced');
    expect(identity.tagIds).toEqual([]);
    expect(identity.frontlineCount).toBe(0);
    expect(xray.ally.slotCount).toBe(0);
    expect(xray.ally.adShare).toBe(0);
    expect(xray.ally.apShare).toBe(0);
    expect(xray.ally.damageSkew).toBe('balanced');
    expect(xray.ally.goldenWindowId).toBe('balanced');
    expect(xray.ally.executionDifficulty).toBe('low');
    expect(xray.ally.bottleneckIds).toEqual([]);
    expect(xray.clockVerdictId).toBe('no_enemy');
  });

  it('올AD·올AP 편중과 MIXED 50:50 분배 및 서폿 유형별 딜 가중치를 정확히 계산한다', () => {
    // Given
    const mixedWithMageSup: CompSlotInput[] = [
      { championName: 'Ezreal', role: 'ADC' },
      { championName: 'Brand', role: 'SUP' },
    ];
    const mixedWithTankSup: CompSlotInput[] = [
      { championName: 'Ezreal', role: 'ADC' },
      { championName: 'Nautilus', role: 'SUP' },
    ];

    // When
    const allAd = analyzeDraftXRay(ALL_AD_COMP);
    const allAp = analyzeDraftXRay(AP_HEAVY_COMP);
    const mageSupXray = analyzeDraftXRay(mixedWithMageSup);
    const tankSupXray = analyzeDraftXRay(mixedWithTankSup);

    // Then
    expect(allAd.ally.adShare).toBe(100);
    expect(allAd.ally.apShare).toBe(0);
    expect(allAd.ally.damageSkew).toBe('ad_heavy');
    expect(allAd.ally.bottleneckIds).toContain('ad_heavy');
    expect(allAp.ally.apShare).toBe(100);
    expect(allAp.ally.damageSkew).toBe('ap_heavy');
    expect(allAp.ally.executionDifficulty).toBe('high');
    expect(allAp.ally.bottleneckIds).toContain('ap_heavy');
    expect(allAp.ally.bottleneckIds).toContain('no_hard_engage');
    // Ezreal(1.4 -> 0.7 AD / 0.7 AP) + Brand(0.9 AP) => AP = 1.6/2.3 = 70%
    expect(mageSupXray.ally.apShare).toBe(70);
    // Ezreal(1.4 -> 0.7 AD / 0.7 AP) + Nautilus(0.35 AP) => AP = 1.05/1.75 = 60%
    expect(tankSupXray.ally.apShare).toBe(60);
  });

  it('초반 스노우볼 조합 vs 후반 캐리 보호 조합 비교 시 시계 판정이 대칭이고 입력 배열을 변이하지 않는다', () => {
    // Given
    const earlyCopy = EARLY_SNOWBALL_COMP.map((s) => ({ ...s }));
    const lateCopy = LATE_PROTECT_COMP.map((s) => ({ ...s }));

    // When
    const earlyVsLate = analyzeDraftXRay(earlyCopy, lateCopy);
    const lateVsEarly = analyzeDraftXRay(lateCopy, earlyCopy);
    const protectIdentity = analyzeCompIdentity(lateCopy);

    // Then
    expect(earlyVsLate.clockVerdictId).toBe('we_must_snowball');
    expect(lateVsEarly.clockVerdictId).toBe('time_is_on_our_side');
    expect(protectIdentity.primaryStyleId).toBe('protect_carry');
    expect(protectIdentity.tagIds).toContain('protect_carry');
    expect(earlyCopy).toEqual(EARLY_SNOWBALL_COMP);
    expect(lateCopy).toEqual(LATE_PROTECT_COMP);
  });

  it('모든 6축 점수와 파워 커브 점수는 CHAMPION_ARCHETYPE_POLICY.scoreClamp 범위 내에 존재한다', () => {
    // Given
    const { min, max } = CHAMPION_ARCHETYPE_POLICY.scoreClamp;

    // When
    const xray = analyzeDraftXRay(EARLY_SNOWBALL_COMP, LATE_PROTECT_COMP);

    // Then
    const allScores = [...Object.values(xray.ally.axes), ...Object.values(xray.ally.powerCurve)];
    expect(allScores.every((v) => v >= min && v <= max)).toBe(true);
  });

  it('조합 슬롯에 잘못된 role이 포함되면 INVALID_INPUT DomainError를 던진다', () => {
    // Given
    const invalidSlots = [{ championName: 'Ahri', role: 'BOT' as never }];

    // When
    let caught: unknown = null;
    try {
      analyzeDraftXRay(invalidSlots);
    } catch (error) {
      caught = error;
    }

    // Then
    expect(isDomainError(caught)).toBe(true);
    if (isDomainError(caught)) expect(caught.code).toBe('INVALID_INPUT');
  });
});
