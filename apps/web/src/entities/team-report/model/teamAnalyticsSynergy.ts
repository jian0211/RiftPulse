import { makeMemberKey, OBJECTIVE_LABELS } from '../../../shared/lib/index.ts';
import type { PlayerAggregate, RosterMember } from '../../../shared/model/index.ts';
import {
  createEmptyPlayerAggregate,
  type DuoEntry,
  OBJECTIVE_TYPES,
  type ObjBucket,
  type TeamEventState,
} from './teamAnalyticsEvents.ts';

export function makeEmptyBucket(): ObjBucket {
  return {
    total: 0,
    secured: 0,
    wards: 0,
    clears: 0,
    numAdvSum: 0,
    numAdvCount: 0,
    numAdvWins: 0,
  };
}

export function recordDuoSynergies(
  activeMembersInMatch: Array<{ key: string; kp: number }>,
  memberOrder: string[],
  win: boolean,
  duoMap: Map<string, DuoEntry>
): void {
  for (let i = 0; i < activeMembersInMatch.length; i++) {
    const a = activeMembersInMatch[i];
    if (!a) continue;
    for (let j = i + 1; j < activeMembersInMatch.length; j++) {
      const b = activeMembersInMatch[j];
      if (!b) continue;
      const ordered: [string, string] =
        memberOrder.indexOf(a.key) <= memberOrder.indexOf(b.key) ? [a.key, b.key] : [b.key, a.key];
      const pairKey = `${ordered[0]}|${ordered[1]}`;
      const existing = duoMap.get(pairKey) || {
        members: ordered,
        games: 0,
        wins: 0,
        kpSum: 0,
      };
      existing.games += 1;
      if (win) existing.wins += 1;
      existing.kpSum += (a.kp + b.kp) / 2;
      duoMap.set(pairKey, existing);
    }
  }
}

export function createMemberResolver(
  roster: RosterMember[],
  memberAggregates: Record<string, PlayerAggregate>
): {
  memberDisplayByKey: Map<string, string>;
  resolveMemberKey: (
    memberKey: string | null | undefined,
    gameName?: string,
    tagLine?: string
  ) => string | null;
} {
  const memberByLowerKey = new Map<string, string>();
  const memberDisplayByKey = new Map<string, string>();
  for (const member of roster) {
    memberAggregates[member.memberKey] = createEmptyPlayerAggregate(member);
    memberByLowerKey.set(member.memberKey.toLowerCase(), member.memberKey);
    memberByLowerKey.set(
      makeMemberKey(member.gameName, member.tagLine).toLowerCase(),
      member.memberKey
    );
    memberDisplayByKey.set(member.memberKey, member.displayName || member.gameName);
  }
  const resolveMemberKey = (
    memberKey: string | null | undefined,
    gameName?: string,
    tagLine?: string
  ): string | null => {
    if (memberKey && memberAggregates[memberKey]) return memberKey;
    if (memberKey) {
      const found = memberByLowerKey.get(memberKey.toLowerCase());
      if (found) return found;
    }
    if (gameName && tagLine) {
      return memberByLowerKey.get(makeMemberKey(gameName, tagLine).toLowerCase()) ?? null;
    }
    return null;
  };
  return { memberDisplayByKey, resolveMemberKey };
}

export function buildObjectiveBreakdown(objStats: TeamEventState['objStats']) {
  return OBJECTIVE_TYPES.map((t) => {
    const b = objStats[t];
    return {
      objectiveType: t,
      label: OBJECTIVE_LABELS[t],
      total: b.total,
      secured: b.secured,
      avgWards60s: b.total > 0 ? Number((b.wards / b.total).toFixed(1)) : 0,
      avgClears60s: b.total > 0 ? Number((b.clears / b.total).toFixed(1)) : 0,
      avgNumAdv: b.numAdvCount > 0 ? Number((b.numAdvSum / b.numAdvCount).toFixed(2)) : null,
      numAdvRate: b.numAdvCount > 0 ? Math.round((b.numAdvWins / b.numAdvCount) * 100) : null,
    };
  });
}

export function buildDuoSynergies(
  duoMap: Map<string, DuoEntry>,
  memberDisplayByKey: Map<string, string>
) {
  return Array.from(duoMap.values())
    .filter((d) => d.games >= 2)
    .map((d) => ({
      pairLabel: `${memberDisplayByKey.get(d.members[0]) || d.members[0]} · ${memberDisplayByKey.get(d.members[1]) || d.members[1]}`,
      members: d.members,
      games: d.games,
      wins: d.wins,
      winRate: Math.round((d.wins / d.games) * 100),
      avgCombinedKp: Math.round(d.kpSum / d.games),
    }))
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games)
    .slice(0, 6);
}
