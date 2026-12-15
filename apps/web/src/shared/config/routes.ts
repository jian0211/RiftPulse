export type NavView = 'overview' | 'replay' | 'trends' | 'principles' | 'individual' | 'roster';

export type MatchTab = 'draft' | 'flow' | 'roles' | 'kpi';

export const APP_ROUTES = {
  OVERVIEW: '/',
  REPLAY: '/replay',
  REPLAY_MATCH: '/replay/:matchId',
  TRENDS: '/trends',
  PRINCIPLES: '/principles',
  INDIVIDUAL: '/individual',
  INDIVIDUAL_MEMBER: '/individual/:memberKey',
  ROSTER: '/roster',
} as const;

export interface ParsedViewState {
  view: NavView;
  memberParam: string | null;
  matchId: string | null;
  seekSec: number | null;
}

export interface BuildViewPathInput {
  view?: NavView;
  memberKey?: string | null;
  matchId?: string | null;
  timeSec?: number | null;
}

function decodeSegment(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}

function parseSeekSec(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

function normalizeTeamView(rawView: string | null): Exclude<NavView, 'individual'> {
  if (rawView === 'vision' || rawView === 'replay') return 'replay';
  if (rawView === 'trends' || rawView === 'principles' || rawView === 'roster') return rawView;
  return 'overview';
}

export function parseLocationToViewState(pathname: string, search = ''): ParsedViewState {
  const segments = pathname.split('/').filter((s) => s.length > 0);
  const head = segments[0] ?? '';
  const tail = segments[1];
  const params = new URLSearchParams(search);
  const seekSec = parseSeekSec(params.get('t'));

  if (head === 'individual') {
    return {
      view: 'individual',
      memberParam: decodeSegment(tail) ?? decodeSegment(params.get('member') ?? undefined),
      matchId: null,
      seekSec: null,
    };
  }

  if (head === 'replay' || head === 'vision') {
    return {
      view: 'replay',
      memberParam: null,
      matchId: decodeSegment(tail) ?? decodeSegment(params.get('matchId') ?? undefined),
      seekSec,
    };
  }

  if (head === 'trends' || head === 'principles' || head === 'roster') {
    return {
      view: head,
      memberParam: null,
      matchId: null,
      seekSec: null,
    };
  }

  return {
    view: 'overview',
    memberParam: null,
    matchId: null,
    seekSec: null,
  };
}

export function buildViewPath(target: BuildViewPathInput): string {
  const view = target.view ?? 'overview';

  if (view === 'individual') {
    const key = target.memberKey?.trim();
    return key ? `/individual/${encodeURIComponent(key)}` : APP_ROUTES.INDIVIDUAL;
  }

  if (view === 'replay') {
    const matchId = target.matchId?.trim();
    const base = matchId ? `/replay/${encodeURIComponent(matchId)}` : APP_ROUTES.REPLAY;
    if (typeof target.timeSec === 'number' && Number.isFinite(target.timeSec)) {
      return `${base}?t=${Math.max(0, Math.round(target.timeSec))}`;
    }
    return base;
  }

  if (view === 'trends') return APP_ROUTES.TRENDS;
  if (view === 'principles') return APP_ROUTES.PRINCIPLES;
  if (view === 'roster') return APP_ROUTES.ROSTER;
  return APP_ROUTES.OVERVIEW;
}

export function buildShareableHashUrl(origin: string, pathname: string, hashPath: string): string {
  const normalizedPath = hashPath.startsWith('/') ? hashPath : `/${hashPath}`;
  return `${origin}${pathname}#${normalizedPath}`;
}

export function resolveLegacyQueryRedirect(search: string): string | null {
  const params = new URLSearchParams(search);
  const member = params.get('member')?.trim();
  if (member) {
    return buildViewPath({ view: 'individual', memberKey: member });
  }

  const rawView = params.get('view')?.trim() ?? null;
  const matchId = params.get('matchId')?.trim() || null;
  const timeSec = parseSeekSec(params.get('t'));

  if (!rawView && !matchId) {
    return null;
  }

  const parsedView = normalizeTeamView(rawView);
  if (parsedView === 'replay' || matchId) {
    return buildViewPath({ view: 'replay', matchId, timeSec });
  }
  return buildViewPath({ view: parsedView });
}
