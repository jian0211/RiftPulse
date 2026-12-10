import type {
  AnalyzedMatch,
  DifficultyLevel,
  QueueFilter,
  Role,
} from '../../types/analytics.ts';

export const OBJECTIVE_LABELS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  string
> = {
  VOID_GRUB: '공허 유충',
  DRAGON: '드래곤',
  RIFT_HERALD: '협곡의 전령',
  BARON_NASHOR: '내셔 남작',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: '1단계 · 바로 실행',
  medium: '2단계 · 습관 교정',
  hard: '3단계 · 팀 운영',
};

export const ROLE_CW_TARGETS: Record<Role, number> = {
  TOP: 2.0,
  JUG: 3.5,
  MID: 2.5,
  ADC: 1.5,
  SUP: 5.0,
};

export function makeMemberKey(gameName: string, tagLine: string): string {
  return `${gameName.trim()}#${tagLine.trim().replace(/^#/, '')}`;
}

export function formatSecToMinSec(sec: number | null): string {
  if (sec === null || Number.isNaN(sec)) return '-';
  const rounded = Math.max(0, Math.round(sec));
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatSigned(val: number, decimals = 0): string {
  const fixed = val.toFixed(decimals);
  return val > 0 ? `+${fixed}` : fixed;
}

export function filterMatchesByQueue(
  matches: AnalyzedMatch[],
  filter: QueueFilter
): AnalyzedMatch[] {
  if (filter === 'flex') {
    return matches.filter((m) => m.queueId === 440);
  }
  if (filter === 'five_stack') {
    return matches.filter((m) => m.queueId === 440 && m.matchedRosterCount >= 5);
  }
  return matches;
}

