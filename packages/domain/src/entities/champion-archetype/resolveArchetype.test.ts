import { describe, expect, it } from 'vitest';
import { isDomainError, ROLE_IDS } from '../shared/index.ts';
import {
  CHAMPION_ARCHETYPE_IDS,
  computeArchetypeRadarScores,
  resolveChampionArchetypeId,
  resolveChampionDamageType,
} from './index.ts';

function captureThrown(fn: () => unknown): unknown {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

describe('champion-archetype 분류 · 딜유형 · 레이더 도메인 공식', () => {
  it("챔피언명 대소문자·특수문자 변형(LeBlanc, K'Sante, Vel'Koz, Mundo)을 일관되게 정규화해 분류한다", () => {
    // Given
    const cases = [
      { name: 'LeBlanc', role: 'MID' as const, expected: 'mid_assassin' },
      { name: "K'Sante", role: 'TOP' as const, expected: 'top_tank' },
      { name: "Vel'Koz", role: 'SUP' as const, expected: 'sup_mage' },
      { name: '  mundo  ', role: 'TOP' as const, expected: 'top_tank' },
      { name: 'khazix', role: 'JUG' as const, expected: 'jug_carry' },
    ];

    // When
    const actual = cases.map((c) => resolveChampionArchetypeId(c.name, c.role));

    // Then
    expect(actual).toEqual(cases.map((c) => c.expected));
  });

  it('미등록 챔피언이나 빈 문자열은 각 포지션의 기본 아키타입으로 안전하게 폴백한다', () => {
    // Given
    const expectedDefaults = {
      SUP: 'sup_tank',
      JUG: 'jug_bruiser',
      TOP: 'top_split',
      MID: 'mid_mage',
      ADC: 'adc_hyper',
    };

    // When
    const unknownResults = Object.fromEntries(
      ROLE_IDS.map((role) => [role, resolveChampionArchetypeId('UnknownNewChamp', role)])
    );
    const emptyResults = Object.fromEntries(
      ROLE_IDS.map((role) => [role, resolveChampionArchetypeId('', role)])
    );

    // Then
    expect(unknownResults).toEqual(expectedDefaults);
    expect(emptyResults).toEqual(expectedDefaults);
  });

  it('AD 미드 챔피언(Zed, Yasuo, Talon, Qiyana, Irelia, Jayce)은 AP가 아니라 AD로 정확히 판정한다', () => {
    // Given
    const adMids = ['Zed', 'Yasuo', 'Talon', 'Qiyana', 'Irelia', 'Jayce', 'Tristana'];

    // When
    const adResults = adMids.map((name) => resolveChampionDamageType(name, 'MID'));
    const ahriDmg = resolveChampionDamageType('Ahri', 'MID');
    const kaisaDmg = resolveChampionDamageType("Kai'Sa", 'ADC');
    const unknownMidDmg = resolveChampionDamageType('UnknownMage', 'MID');

    // Then
    expect(adResults.every((dmg) => dmg === 'AD')).toBe(true);
    expect(ahriDmg).toBe('AP');
    expect(kaisaDmg).toBe('MIXED');
    expect(unknownMidDmg).toBe('AP');
  });

  it('모든 16종 아키타입 레이더 점수는 5축을 반환하며 withArchetype가 100을 초과하지 않는다', () => {
    // Given
    const roleByPrefix = {
      sup: 'SUP',
      jug: 'JUG',
      top: 'TOP',
      mid: 'MID',
      adc: 'ADC',
    } as const;

    // When
    const allRadars = CHAMPION_ARCHETYPE_IDS.map((archId) => {
      const prefix = archId.split('_')[0] as keyof typeof roleByPrefix;
      return computeArchetypeRadarScores(roleByPrefix[prefix], archId);
    });

    // Then
    expect(allRadars).toHaveLength(16);
    for (const scores of allRadars) {
      expect(scores).toHaveLength(5);
      for (const pt of scores) {
        expect(pt.coreDuty).toBeGreaterThanOrEqual(0);
        expect(pt.withArchetype).toBeGreaterThanOrEqual(pt.coreDuty);
        expect(pt.withArchetype).toBeLessThanOrEqual(100);
      }
    }
  });

  it('유효하지 않은 role이나 archetypeId를 전달하면 INVALID_INPUT DomainError를 던진다', () => {
    // Given
    const badRole = 'INVALID_ROLE' as never;
    const badArch = 'not_an_archetype' as never;

    // When
    const archErr = captureThrown(() => resolveChampionArchetypeId('Ahri', badRole));
    const dmgErr = captureThrown(() => resolveChampionDamageType('Ahri', badRole));
    const radarErr = captureThrown(() => computeArchetypeRadarScores('MID', badArch));

    // Then
    for (const err of [archErr, dmgErr, radarErr]) {
      expect(isDomainError(err)).toBe(true);
      if (isDomainError(err)) expect(err.code).toBe('INVALID_INPUT');
    }
  });
});
