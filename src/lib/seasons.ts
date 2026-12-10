import type { AnalyzedMatch } from '../types/analytics.ts';

export type SeasonFilterId =
  | '2026'
  | '2026_s3'
  | '2026_s2'
  | '2026_s1'
  | 'recent20'
  | 'all';

export type SyncSeasonId = '2026' | '2026_s3' | '2026_s2' | '2026_s1' | 'recent';

export interface SeasonDefinition {
  id: SeasonFilterId;
  label: string;
  shortLabel: string;
  periodLabel: string;
  startMs?: number;
  endMs?: number;
  limitCount?: number;
}

// KST (+09:00) official 2026 League of Legends ranked season schedule
// 2026 S1 (For Demacia): Jan 8, 2026 12:00 KST ~ Apr 28, 2026 23:59:59 KST
// 2026 S2 (Pandemonium): Apr 29, 2026 12:00 KST ~ Jul 28, 2026 23:59:59 KST
// 2026 S3 (Classic):     Jul 29, 2026 12:00 KST ~ Jan 7, 2027 23:59:59 KST
const MS_2026_S1_START = Date.parse('2026-01-08T00:00:00+09:00');
const MS_2026_S1_END = Date.parse('2026-04-28T23:59:59+09:00');
const MS_2026_S2_START = Date.parse('2026-04-29T00:00:00+09:00');
const MS_2026_S2_END = Date.parse('2026-07-28T23:59:59+09:00');
const MS_2026_S3_START = Date.parse('2026-07-29T00:00:00+09:00');
const MS_2026_YEAR_END = Date.parse('2027-01-07T23:59:59+09:00');

export const SEASON_DEFINITIONS: SeasonDefinition[] = [
  {
    id: '2026',
    label: '2026 시즌 전체',
    shortLabel: '2026 전체',
    periodLabel: '2026.01.08 ~ 현재',
    startMs: MS_2026_S1_START,
    endMs: MS_2026_YEAR_END,
  },
  {
    id: '2026_s3',
    label: '2026 S3 · 클래식',
    shortLabel: '2026 S3',
    periodLabel: '2026.07.29 ~ 현재',
    startMs: MS_2026_S3_START,
    endMs: MS_2026_YEAR_END,
  },
  {
    id: '2026_s2',
    label: '2026 S2 · 팬데모니엄',
    shortLabel: '2026 S2',
    periodLabel: '2026.04.29 ~ 07.28',
    startMs: MS_2026_S2_START,
    endMs: MS_2026_S2_END,
  },
  {
    id: '2026_s1',
    label: '2026 S1 · 데마시아',
    shortLabel: '2026 S1',
    periodLabel: '2026.01.08 ~ 04.28',
    startMs: MS_2026_S1_START,
    endMs: MS_2026_S1_END,
  },
  {
    id: 'recent20',
    label: '최근 20경기',
    shortLabel: '최근 20판',
    periodLabel: '최신 20경기',
    limitCount: 20,
  },
  {
    id: 'all',
    label: '전체 누적',
    shortLabel: '전체',
    periodLabel: '저장된 모든 경기',
  },
];

export const SYNC_SEASON_OPTIONS: Array<{
  id: SyncSeasonId;
  label: string;
  description: string;
}> = [
  {
    id: '2026',
    label: '2026 시즌 전체 (1/8 ~ 현재)',
    description: '2026년 자유랭크 3인+ 전 경기를 페이지네이션으로 탐색해 누적 수집합니다.',
  },
  {
    id: '2026_s3',
    label: '2026 S3 · 클래식 (7/29 ~ 현재)',
    description: '현재 진행 중인 2026 시즌 3 자유랭크 3인+ 경기를 집중 수집합니다.',
  },
  {
    id: '2026_s2',
    label: '2026 S2 · 팬데모니엄 (4/29 ~ 7/28)',
    description: '2026 시즌 2 기간의 팀 자유랭크 3인+ 경기를 수집합니다.',
  },
  {
    id: '2026_s1',
    label: '2026 S1 · 데마시아 (1/8 ~ 4/28)',
    description: '2026 시즌 1 기간의 팀 자유랭크 3인+ 경기를 수집합니다.',
  },
  {
    id: 'recent',
    label: '기간 무관 · 최신 경기 우선',
    description: '시즌 제한 없이 가장 최근 자유랭크 3인+ 경기부터 수집합니다.',
  },
];

export function getSeasonDefinition(seasonId: SeasonFilterId): SeasonDefinition {
  return (
    SEASON_DEFINITIONS.find((s) => s.id === seasonId) || SEASON_DEFINITIONS[0]
  );
}

export function getSyncSeasonTimeRange(seasonId?: string): {
  startTimeSec?: number;
  endTimeSec?: number;
  label: string;
} {
  if (!seasonId || seasonId === 'recent') {
    return { label: '최근 경기 우선' };
  }
  const def = SEASON_DEFINITIONS.find((s) => s.id === seasonId);
  if (!def) {
    return { label: '최근 경기 우선' };
  }
  return {
    startTimeSec:
      typeof def.startMs === 'number' ? Math.floor(def.startMs / 1000) : undefined,
    endTimeSec:
      typeof def.endMs === 'number'
        ? Math.min(Math.floor(Date.now() / 1000), Math.floor(def.endMs / 1000))
        : undefined,
    label: def.label,
  };
}

export function filterMatchesBySeason(
  matches: AnalyzedMatch[],
  seasonId: SeasonFilterId
): AnalyzedMatch[] {
  const sorted = [...matches].sort((a, b) => b.gameCreation - a.gameCreation);
  if (seasonId === 'all') return sorted;
  const def = getSeasonDefinition(seasonId);
  if (def.limitCount) {
    return sorted.slice(0, def.limitCount);
  }
  return sorted.filter((m) => {
    const ts = Number(m.gameCreation || 0);
    if (typeof def.startMs === 'number' && ts < def.startMs) return false;
    if (typeof def.endMs === 'number' && ts > def.endMs) return false;
    return true;
  });
}

export function countMatchesBySeason(
  matches: AnalyzedMatch[]
): Record<SeasonFilterId, number> {
  return {
    '2026': filterMatchesBySeason(matches, '2026').length,
    '2026_s3': filterMatchesBySeason(matches, '2026_s3').length,
    '2026_s2': filterMatchesBySeason(matches, '2026_s2').length,
    '2026_s1': filterMatchesBySeason(matches, '2026_s1').length,
    recent20: Math.min(20, matches.length),
    all: matches.length,
  };
}

export function formatMatchPatch(gameVersion?: string): string | null {
  if (!gameVersion) return null;
  const parts = String(gameVersion).split('.');
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return `${parts[0]}.${parts[1]}`;
  }
  return null;
}
