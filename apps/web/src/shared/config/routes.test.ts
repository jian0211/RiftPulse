import { describe, expect, it } from 'vitest';
import {
  APP_ROUTES,
  buildShareableHashUrl,
  buildViewPath,
  parseLocationToViewState,
  resolveLegacyQueryRedirect,
} from './index.ts';

describe('shared/config HashRouter 라우트 규격 및 레거시 쿼리 마이그레이션', () => {
  it('해시 경로·레거시 /vision 별칭·?t= 초 파라미터와 잘못된 인코딩을 안전하게 파싱한다', () => {
    // Given
    const replayPath = '/replay/KR_7123456789';
    const visionAliasPath = '/vision/KR_888';
    const malformedMemberPath = '/individual/%E0%A4%A';
    const memberPath = `/individual/${encodeURIComponent('우유할배')}`;

    // When
    const replayState = parseLocationToViewState(replayPath, '?t=425');
    const visionState = parseLocationToViewState(visionAliasPath, '?t=-10');
    const badEncodingState = parseLocationToViewState(malformedMemberPath, '');
    const memberState = parseLocationToViewState(memberPath, '');
    const overviewState = parseLocationToViewState(APP_ROUTES.OVERVIEW, '');

    // Then
    expect(replayState).toEqual({
      view: 'replay',
      memberParam: null,
      matchId: 'KR_7123456789',
      seekSec: 425,
    });
    expect(visionState).toEqual({
      view: 'replay',
      memberParam: null,
      matchId: 'KR_888',
      seekSec: null,
    });
    expect(badEncodingState.view).toBe('individual');
    expect(badEncodingState.memberParam).toBe('%E0%A4%A');
    expect(memberState.memberParam).toBe('우유할배');
    expect(overviewState.view).toBe('overview');
  });

  it('GitHub Pages sub-path 환경에서도 유효한 해시 공유 URL을 조립한다', () => {
    // Given
    const path = buildViewPath({ view: 'individual', memberKey: 'kim' });

    // When
    const pagesUrl = buildShareableHashUrl('https://jian0211.github.io', '/RiftPulse/', path);
    const replayPath = buildViewPath({ view: 'replay', matchId: 'KR_999', timeSec: 123.6 });

    // Then
    expect(pagesUrl).toBe('https://jian0211.github.io/RiftPulse/#/individual/kim');
    expect(replayPath).toBe('/replay/KR_999?t=124');
  });

  it('모든 레거시 쿼리 파라미터(?member, ?view, ?matchId, ?t)를 해시 경로로 변환한다', () => {
    // Given
    const memberQuery = '?member=%EC%9A%B0%EC%9C%A0%ED%95%A0%EB%B0%B0';
    const replayQuery = '?view=vision&matchId=KR_1234&t=90';
    const matchOnlyQuery = '?matchId=KR_555&t=abc';
    const trendsQuery = '?view=trends';
    const principlesQuery = '?view=principles';
    const rosterQuery = '?view=roster';

    // When
    const redirects = {
      member: resolveLegacyQueryRedirect(memberQuery),
      replay: resolveLegacyQueryRedirect(replayQuery),
      matchOnly: resolveLegacyQueryRedirect(matchOnlyQuery),
      trends: resolveLegacyQueryRedirect(trendsQuery),
      principles: resolveLegacyQueryRedirect(principlesQuery),
      roster: resolveLegacyQueryRedirect(rosterQuery),
      empty: resolveLegacyQueryRedirect(''),
    };

    // Then
    expect(redirects).toEqual({
      member: '/individual/%EC%9A%B0%EC%9C%A0%ED%95%A0%EB%B0%B0',
      replay: '/replay/KR_1234?t=90',
      matchOnly: '/replay/KR_555',
      trends: '/trends',
      principles: '/principles',
      roster: '/roster',
      empty: null,
    });
  });
});
