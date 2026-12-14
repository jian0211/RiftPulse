import {
  analyzeCompIdentity,
  analyzeDraftXRay,
  CHAMPION_ARCHETYPE_IDS,
  computeArchetypeRadarScores,
} from '@riftpulse/domain';
import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_CATALOG,
  getChampionArchetypeInfo,
  toArchetypeRadarView,
  toCompIdentityView,
  toDraftXRayView,
} from '../index.ts';

describe('web entities/champion-archetype ViewModel 변환', () => {
  it('모든 16종 아키타입이 ARCHETYPE_CATALOG에 누락 없이 매핑되어 있다', () => {
    // Given
    const ids = CHAMPION_ARCHETYPE_IDS;

    // When
    const infos = ids.map((id) => getChampionArchetypeInfo(id));

    // Then
    expect(Object.keys(ARCHETYPE_CATALOG)).toHaveLength(16);
    expect(infos.every((info) => info.label.length > 0 && info.keyMetrics.length === 2)).toBe(true);
  });

  it('빈 조합 X-Ray를 변환할 때 거짓 편중 경고나 병목 문구 없이 밸런스형으로 표시한다', () => {
    // Given
    const domainXRay = analyzeDraftXRay([]);

    // When
    const view = toDraftXRayView(domainXRay);

    // Then
    expect(view.ally.damageWarning).toBeNull();
    expect(view.ally.bottlenecks).toEqual([]);
    expect(view.ally.goldenWindowLabel).toBe('전 구간 밸런스형');
    expect(view.ally.identity.primaryStyle).toBe('밸런스 한타 조합');
    expect(view.ally.identity.tags).toEqual([]);
  });

  it('올AD 조합의 AD 편중 경고와 병목 문구가 동일한 AD 비중으로 일관되게 표시된다', () => {
    // Given
    const domainXRay = analyzeDraftXRay([
      { championName: 'Renekton', role: 'TOP' },
      { championName: 'LeeSin', role: 'JUG' },
      { championName: 'Zed', role: 'MID' },
      { championName: 'Jinx', role: 'ADC' },
      { championName: 'Pyke', role: 'SUP' },
    ]);

    // When
    const view = toDraftXRayView(domainXRay);

    // Then
    expect(view.ally.damageWarning).toContain(`AD 비중 ${view.ally.adShare}% 편중`);
    expect(view.ally.bottlenecks).toContain(view.ally.damageWarning);
    expect(view.axisComparison).toHaveLength(6);
    expect(view.powerCurveSeries).toHaveLength(3);
  });

  it('조합 정체성 태그에 앞라인 인원 수가 동적으로 보간되고 레이더 5축 라벨을 반환한다', () => {
    // Given
    const identity = analyzeCompIdentity([
      { championName: 'Ornn', role: 'TOP' },
      { championName: 'Sejuani', role: 'JUG' },
      { championName: 'Orianna', role: 'MID' },
      { championName: 'Jinx', role: 'ADC' },
      { championName: 'Nautilus', role: 'SUP' },
    ]);
    const radarScores = computeArchetypeRadarScores('SUP', 'sup_tank');

    // When
    const identityView = toCompIdentityView(identity);
    const radarView = toArchetypeRadarView(radarScores);

    // Then
    expect(identityView.tags).toContain('앞라인 3명');
    expect(identityView.primaryStyle).toBe('정면 이니시 · 한타 조합');
    expect(radarView.map((p) => p.axis)).toEqual([
      '성장·라인전',
      '화력·철거',
      'CC·변수',
      '생존·탱킹',
      '시야·합류',
    ]);
  });
});
