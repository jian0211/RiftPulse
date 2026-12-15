import { ROLE_LABELS, type RosterMember } from '../../../shared/model/index.ts';
import type {
  MemberConditionStat,
  MemberMatchEntry,
  MemberProfileDeepDive,
  MemberTeammateSynergy,
} from './types.ts';

function buildCondition(
  key: string,
  label: string,
  sublabel: string,
  list: MemberMatchEntry[]
): MemberConditionStat {
  const g = list.length;
  const w = list.filter((x) => x.match.win).length;
  return {
    key,
    label,
    sublabel,
    games: g,
    wins: w,
    winRate: g > 0 ? Math.round((w / g) * 100) : 0,
    avgGoldDiff15: g > 0 ? Math.round(list.reduce((s, x) => s + x.me.goldDiff15, 0) / g) : 0,
  };
}

function buildMateSynergy(
  entries: MemberMatchEntry[],
  mate: RosterMember,
  playerWinRate: number
): MemberTeammateSynergy {
  const shared = entries.filter((e) => e.match.players.some((p) => p.memberKey === mate.memberKey));
  const g = shared.length;
  if (g === 0) {
    return {
      memberKey: mate.memberKey,
      displayName: mate.displayName,
      games: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      deltaFromOwnWinRate: 0,
      avgCombinedKp: 0,
      avgTeamGoldDiff15: 0,
      topRolesPair: '출전 기록 없음',
    };
  }
  const wins = shared.filter((e) => e.match.win).length;
  const wr = Math.round((wins / g) * 100);
  const pairCounts = new Map<string, number>();
  let combinedKpSum = 0;
  let teamG15Sum = 0;

  for (const e of shared) {
    const matePlayer = e.match.players.find((p) => p.memberKey === mate.memberKey);
    if (!matePlayer) continue;
    combinedKpSum += (e.me.killParticipation + matePlayer.killParticipation) / 2;
    teamG15Sum += e.match.goldDiff15;
    const pairKey = `${ROLE_LABELS[e.me.role]}×${ROLE_LABELS[matePlayer.role]}`;
    pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1);
  }

  const topRolesPair = Array.from(pairCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';

  return {
    memberKey: mate.memberKey,
    displayName: mate.displayName,
    games: g,
    wins,
    losses: g - wins,
    winRate: wr,
    deltaFromOwnWinRate: wr - playerWinRate,
    avgCombinedKp: Math.round(combinedKpSum / g),
    avgTeamGoldDiff15: Math.round(teamG15Sum / g),
    topRolesPair,
  };
}

export function computeTeammateSynergies(
  entries: MemberMatchEntry[],
  memberKey: string,
  playerWinRate: number,
  roster: RosterMember[]
): MemberTeammateSynergy[] {
  return roster
    .filter((r) => r.memberKey !== memberKey)
    .map((mate) => buildMateSynergy(entries, mate, playerWinRate))
    .filter((s) => s.games > 0)
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games);
}

export function computeConditionSplits(
  entries: MemberMatchEntry[]
): MemberProfileDeepDive['conditionSplits'] {
  const blueGames = entries.filter((e) => e.match.ourTeamId === 100);
  const redGames = entries.filter((e) => e.match.ourTeamId === 200);
  const sides: MemberConditionStat[] = [
    buildCondition('blue', '블루 진영', '선픽 · 하단 진영', blueGames),
    buildCondition('red', '레드 진영', '후픽 · 상단 진영', redGames),
  ];

  const earlyGames = entries.filter((e) => e.match.gameDurationSec < 25 * 60);
  const midGames = entries.filter(
    (e) => e.match.gameDurationSec >= 25 * 60 && e.match.gameDurationSec < 35 * 60
  );
  const lateGames = entries.filter((e) => e.match.gameDurationSec >= 35 * 60);
  const durations: MemberConditionStat[] = [
    buildCondition('early', '초반 종결', '25분 미만', earlyGames),
    buildCondition('mid', '중반 승부', '25 ~ 35분', midGames),
    buildCondition('late', '후반 장기전', '35분 이상', lateGames),
  ];

  const compMap = new Map<string, MemberMatchEntry[]>();
  for (const e of entries) {
    const tag = e.match.compTag || '밸런스 · 오브젝트 조합';
    const arr = compMap.get(tag) ?? [];
    arr.push(e);
    compMap.set(tag, arr);
  }
  const comps: MemberConditionStat[] = Array.from(compMap.entries())
    .map(([tag, list]) => buildCondition(tag, tag, `${list.length}경기`, list))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

  return { sides, durations, comps };
}
