import {
  type AnalyzedMatch,
  ROLE_LABELS,
  ROLES,
  type Role,
  type RosterMember,
} from '../../../shared/model/index.ts';
import type { Point2D, VisionParticipantMeta, VisionSide } from './visionCoreTypes.ts';
import type { RiotMatchTimelineRaw, RiotTimelineFrameRaw } from './visionDatasetTypes.ts';
import { distance2D } from './visionZones.ts';

interface EarlyPidStats {
  pid: number;
  avgX: number;
  avgY: number;
  sampleCount: number;
  maxMinions: number;
  maxJungle: number;
}

function updateEarlyPidStat(
  st: EarlyPidStats,
  pf: NonNullable<RiotTimelineFrameRaw['participantFrames']>[string]
): void {
  if (pf.position && (pf.position.x > 0 || pf.position.y > 0)) {
    st.avgX = (st.avgX * st.sampleCount + pf.position.x) / (st.sampleCount + 1);
    st.avgY = (st.avgY * st.sampleCount + pf.position.y) / (st.sampleCount + 1);
    st.sampleCount += 1;
  }
  st.maxMinions = Math.max(st.maxMinions, Number(pf.minionsKilled || 0));
  st.maxJungle = Math.max(st.maxJungle, Number(pf.jungleMinionsKilled || 0));
}

function accumulateFrameEarlyStats(
  frame: RiotTimelineFrameRaw,
  map: Map<number, EarlyPidStats>
): void {
  const tSec = Math.round(Number(frame.timestamp || 0) / 1000);
  if (tSec < 120 || tSec > 540) return;

  for (const [k, pf] of Object.entries(frame.participantFrames || {})) {
    const pid = Number(pf?.participantId ?? k);
    const st = pid >= 1 && pid <= 10 ? map.get(pid) : undefined;
    if (st && pf) updateEarlyPidStat(st, pf);
  }
}

function extractEarlyStatsByPid(
  rawTimeline?: RiotMatchTimelineRaw | null
): Map<number, EarlyPidStats> {
  const map = new Map<number, EarlyPidStats>();
  for (let pid = 1; pid <= 10; pid += 1) {
    map.set(pid, { pid, avgX: 7400, avgY: 7400, sampleCount: 0, maxMinions: 0, maxJungle: 0 });
  }
  for (const f of rawTimeline?.info?.frames || []) {
    accumulateFrameEarlyStats(f, map);
  }
  return map;
}

function claimRole(
  result: Map<number, Role>,
  workingPids: number[],
  workingRoles: Role[],
  pid: number,
  role: Role
): void {
  result.set(pid, role);
  const pidIdx = workingPids.indexOf(pid);
  if (pidIdx >= 0) workingPids.splice(pidIdx, 1);
  const roleIdx = workingRoles.indexOf(role);
  if (roleIdx >= 0) workingRoles.splice(roleIdx, 1);
}

function findClosestPidToTarget(
  workingPids: number[],
  earlyStats: Map<number, EarlyPidStats>,
  target: Point2D
): number | undefined {
  return [...workingPids].sort((a, b) => {
    const sa = earlyStats.get(a);
    const sb = earlyStats.get(b);
    const da = sa ? distance2D({ x: sa.avgX, y: sa.avgY }, target) : Infinity;
    const db = sb ? distance2D({ x: sb.avgX, y: sb.avgY }, target) : Infinity;
    return da - db;
  })[0];
}

function claimClosestRole(
  role: Role,
  target: Point2D,
  result: Map<number, Role>,
  workingPids: number[],
  workingRoles: Role[],
  earlyStats: Map<number, EarlyPidStats>
): void {
  if (!workingRoles.includes(role) || workingPids.length === 0) return;
  const best = findClosestPidToTarget(workingPids, earlyStats, target);
  if (best !== undefined) claimRole(result, workingPids, workingRoles, best, role);
}

function claimBotDuoRoles(
  result: Map<number, Role>,
  workingPids: number[],
  workingRoles: Role[],
  earlyStats: Map<number, EarlyPidStats>
): void {
  if (!workingRoles.includes('ADC') || !workingRoles.includes('SUP') || workingPids.length < 2) {
    return;
  }
  const byCs = [...workingPids].sort(
    (a, b) => (earlyStats.get(b)?.maxMinions ?? 0) - (earlyStats.get(a)?.maxMinions ?? 0)
  );
  const adcPid = byCs[0];
  const supPid = byCs[byCs.length - 1];
  if (adcPid !== undefined) claimRole(result, workingPids, workingRoles, adcPid, 'ADC');
  if (supPid !== undefined) claimRole(result, workingPids, workingRoles, supPid, 'SUP');
}

function assignLaneRolesBySignals(
  result: Map<number, Role>,
  workingPids: number[],
  workingRoles: Role[],
  earlyStats: Map<number, EarlyPidStats>
): void {
  if (workingRoles.includes('JUG')) {
    const bestJug = [...workingPids].sort(
      (a, b) => (earlyStats.get(b)?.maxJungle ?? 0) - (earlyStats.get(a)?.maxJungle ?? 0)
    )[0];
    if (bestJug !== undefined && (earlyStats.get(bestJug)?.maxJungle ?? 0) >= 8) {
      claimRole(result, workingPids, workingRoles, bestJug, 'JUG');
    }
  }

  claimClosestRole('TOP', { x: 2400, y: 12500 }, result, workingPids, workingRoles, earlyStats);
  claimClosestRole('MID', { x: 7400, y: 7400 }, result, workingPids, workingRoles, earlyStats);
  claimBotDuoRoles(result, workingPids, workingRoles, earlyStats);
}

function assignTeamPidsToRoles(
  teamPids: number[],
  preAssigned: Map<number, Role>,
  earlyStats: Map<number, EarlyPidStats>
): Map<number, Role> {
  const result = new Map<number, Role>(preAssigned);
  const usedRoles = new Set<Role>(Array.from(result.values()));
  const unassignedPids = teamPids.filter((pid) => !result.has(pid));
  const remainingRoles = ROLES.filter((r) => !usedRoles.has(r));

  if (unassignedPids.length === 0 || remainingRoles.length === 0) return result;

  const hasSignals = unassignedPids.some((pid) => {
    const s = earlyStats.get(pid);
    return Boolean(s && (s.sampleCount > 0 || s.maxMinions > 0 || s.maxJungle > 0));
  });

  const workingPids = [...unassignedPids];
  const workingRoles = [...remainingRoles];
  if (hasSignals) {
    assignLaneRolesBySignals(result, workingPids, workingRoles, earlyStats);
  }

  workingPids.forEach((pid, idx) => {
    const role = workingRoles[idx];
    if (role) result.set(pid, role);
  });

  return result;
}

function buildPuuidByPidMap(rawTimeline?: RiotMatchTimelineRaw | null): Map<number, string> {
  const puuidByPid = new Map<number, string>();
  if (rawTimeline?.info?.participants && rawTimeline.info.participants.length > 0) {
    rawTimeline.info.participants.forEach((p, idx) => {
      const pid = Number(p.participantId ?? idx + 1);
      if (pid >= 1 && pid <= 10 && p.puuid) puuidByPid.set(pid, p.puuid);
    });
  } else if (
    rawTimeline?.metadata?.participants &&
    rawTimeline.metadata.participants.length >= 10
  ) {
    rawTimeline.metadata.participants.slice(0, 10).forEach((puuid, idx) => {
      if (puuid) puuidByPid.set(idx + 1, puuid);
    });
  }
  return puuidByPid;
}

function matchAllyRolesByPuuid(
  match: AnalyzedMatch,
  allyPids: number[],
  puuidByPid: Map<number, string>,
  roster?: RosterMember[]
): Map<number, Role> {
  const preAssigned = new Map<number, Role>();
  if (!roster || roster.length === 0 || puuidByPid.size === 0) return preAssigned;

  const memberByPuuid = new Map<string, RosterMember>();
  for (const m of roster) {
    if (m.puuid) memberByPuuid.set(m.puuid, m);
  }
  for (const pid of allyPids) {
    const puuid = puuidByPid.get(pid);
    const member = puuid ? memberByPuuid.get(puuid) : undefined;
    if (!member) continue;
    const player = match.players.find((p) => p.memberKey === member.memberKey);
    if (player) preAssigned.set(pid, player.role);
  }
  return preAssigned;
}

/**
 * Shared participant metadata builder from AnalyzedMatch for Riot Match-V5 timeline parsing.
 * When `rawTimeline` is supplied, matches squad players by exact PUUID and infers remaining
 * participantId -> Role mappings from early laning position + jungle/lane CS so portraits
 * always match the exact Riot participant moving on the map.
 */
export function buildParticipantsMetaFromMatch(
  match: AnalyzedMatch,
  rawTimeline?: RiotMatchTimelineRaw | null,
  roster?: RosterMember[]
): VisionParticipantMeta[] {
  const naturalSide: VisionSide = match.ourTeamId === 200 ? 'RED' : 'BLUE';
  const enemySide: VisionSide = naturalSide === 'BLUE' ? 'RED' : 'BLUE';
  const allyPids = naturalSide === 'BLUE' ? [1, 2, 3, 4, 5] : [6, 7, 8, 9, 10];
  const enemyPids = naturalSide === 'BLUE' ? [6, 7, 8, 9, 10] : [1, 2, 3, 4, 5];

  const puuidByPid = buildPuuidByPidMap(rawTimeline);
  const preAssignedAllyRoles = matchAllyRolesByPuuid(match, allyPids, puuidByPid, roster);
  const earlyStats = extractEarlyStatsByPid(rawTimeline);
  const allyRoleByPid = assignTeamPidsToRoles(allyPids, preAssignedAllyRoles, earlyStats);
  const enemyRoleByPid = assignTeamPidsToRoles(enemyPids, new Map(), earlyStats);

  const list: VisionParticipantMeta[] = [];

  for (const pid of allyPids) {
    const role = allyRoleByPid.get(pid) ?? ROLES[(pid - 1) % 5] ?? 'MID';
    const ally = match.players.find((p) => p.role === role);
    list.push({
      participantId: pid,
      team: naturalSide,
      role,
      championName: ally?.championName || `Ally_${role}`,
      displayName: ally
        ? `${ally.displayName} (${ally.championName})`
        : `아군 ${ROLE_LABELS[role]}`,
    });
  }

  for (const pid of enemyPids) {
    const role = enemyRoleByPid.get(pid) ?? ROLES[(pid - 1) % 5] ?? 'MID';
    const enemy = match.enemies?.find((e) => e.role === role);
    list.push({
      participantId: pid,
      team: enemySide,
      role,
      championName: enemy?.championName || `Enemy_${role}`,
      displayName: enemy
        ? `적 ${ROLE_LABELS[role]} (${enemy.championName})`
        : `적 ${ROLE_LABELS[role]}`,
    });
  }

  return list.sort((a, b) => a.participantId - b.participantId);
}
