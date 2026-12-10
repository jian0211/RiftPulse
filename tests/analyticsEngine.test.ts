import { describe, expect, it } from 'vitest';
import {
  computeTeamAnalytics,
  filterMatchesByQueue,
  formatSecToMinSec,
  formatSigned,
  makeMemberKey,
} from '../src/lib/analyticsEngine.ts';
import { FIXED_SQUAD_ROSTER } from '../server/config/roster.ts';
import type { AnalyzedMatch } from '../src/types/analytics.ts';

describe('analyticsEngine modular barrel exports', () => {
  it('formats member keys, timestamps, and signed numbers consistently', () => {
    expect(makeMemberKey('  우유할배 ', '#KR1')).toBe('우유할배#KR1');
    expect(formatSecToMinSec(125)).toBe('2:05');
    expect(formatSecToMinSec(null)).toBe('-');
    expect(formatSigned(150)).toBe('+150');
    expect(formatSigned(-40)).toBe('-40');
    expect(formatSigned(0)).toBe('0');
  });

  it('filters matches by queue and handles empty team analytics gracefully', () => {
    const sample = [
      { queueId: 440, matchedRosterCount: 5 },
      { queueId: 440, matchedRosterCount: 3 },
      { queueId: 420, matchedRosterCount: 2 },
    ] as unknown as AnalyzedMatch[];

    expect(filterMatchesByQueue(sample, 'all')).toHaveLength(3);
    expect(filterMatchesByQueue(sample, 'flex')).toHaveLength(2);
    expect(filterMatchesByQueue(sample, 'five_stack')).toHaveLength(1);

    const summary = computeTeamAnalytics([], FIXED_SQUAD_ROSTER);
    expect(summary.totalMatches).toBe(0);
    expect(summary.memberOrder).toHaveLength(FIXED_SQUAD_ROSTER.length);
  });
});
