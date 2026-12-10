import { ROLE_LABELS, ROLES } from '../../../src/types/analytics.ts';
import type {
  AnalyzedMatch,
  ChampionWaypoint,
  DeathDamageSource,
  DeathEvent,
  DraftBanSlot,
  EarlySkirmishEvent,
  EnemyPlayerSlot,
  GoldTimelinePoint,
  MapChampionSnapshot,
  MapMicroEvent,
  MapWardPin,
  MissedOpportunityEvent,
  MissedOpportunityType,
  ObjectiveAftermathRating,
  ObjectiveOutcomeCategory,
  ObjectiveVisionWindow,
  PlayerMatchMetrics,
  Role,
  RosterMember,
  ThrowPoint,
} from '../../../src/types/analytics.ts';
import {
  classifyRiftZone,
  dist,
  inferCompTag,
  LEGENDARY_ITEM_NAMES,
  mapObjectiveType,
  mapRiotPosition,
  NON_CORE_ITEMS,
  QUEUE_LABELS,
} from './constants.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractBansFromDetail(detail: any, championIdMap: Map<number, string>): DraftBanSlot[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const teams: any[] = detail?.info?.teams || [];
  const result: DraftBanSlot[] = [];
  teams.forEach((team) => {
    const teamId: 100 | 200 = Number(team?.teamId) === 200 ? 200 : 100;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bans: any[] = team?.bans || [];
    bans.forEach((b) => {
      const championId = Number(b?.championId ?? -1);
      if (!Number.isFinite(championId) || championId <= 0) return;
      result.push({
        championId,
        championName: championIdMap.get(championId) || `Champ${championId}`,
        pickTurn: Number(b?.pickTurn || 0),
        teamId,
      });
    });
  });
  return result.sort((a, b) => a.pickTurn - b.pickTurn);
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseRiotMatchAndTimeline(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  detail: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  timeline: any,
  rosterByPuuid: Map<string, RosterMember>,
  championIdMap: Map<number, string> = new Map()
): AnalyzedMatch | null {
  const info = detail?.info;
  if (Number(info?.queueId) !== 440) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const participants: any[] = info?.participants || [];
  if (participants.length < 10) return null;

  // Identify our teamId via roster match & require >= 3 squad members on the same team
  let team100Matches = 0;
  let team200Matches = 0;
  participants.forEach((p) => {
    if (rosterByPuuid.has(p.puuid)) {
      if (p.teamId === 100) team100Matches += 1;
      else team200Matches += 1;
    }
  });
  const ourTeamId: 100 | 200 = team200Matches > team100Matches ? 200 : 100;
  const matchedRosterCount = Math.max(team100Matches, team200Matches);
  if (matchedRosterCount < 3) {
    return null;
  }

  const allies = participants.filter((p) => p.teamId === ourTeamId);
  const enemies = participants.filter((p) => p.teamId !== ourTeamId);
  const win = Boolean(allies[0]?.win);
  const durationSec = Number(info.gameDuration || 1800);
  const durationMin = Math.max(1, durationSec / 60);

  // Map participantId (1..10) -> participant info & accurate role assignment
  const pIdToPart = new Map<number, { part: typeof participants[0]; role: Role; isAlly: boolean }>();

  const SUPPORT_ITEM_IDS = new Set<number>([
    3865, 3866, 3867, 3869, 3870, 3871, 3876, 3877,
  ]);
  const hasSupportItem = (p: typeof participants[0]): boolean => {
    const items = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6];
    return items.some((id) => SUPPORT_ITEM_IDS.has(Number(id || 0))) || p.role === 'SUPPORT';
  };
  const hasSmite = (p: typeof participants[0]): boolean =>
    Number(p.summoner1Id) === 11 || Number(p.summoner2Id) === 11;
  const getTotalCs = (p: typeof participants[0]): number =>
    Number(p.totalMinionsKilled || 0) + Number(p.neutralMinionsKilled || 0);

  const assignTeamRoles = (teamParts: typeof participants, isAlly: boolean) => {
    const assigned = new Map<number, Role>();
    const usedRoles = new Set<Role>();

    // Pass 1: Trust unique explicit Riot teamPosition values first
    const posCounts = new Map<Role, number>();
    teamParts.forEach((p) => {
      const mapped = mapRiotPosition(p.teamPosition);
      if (mapped) posCounts.set(mapped, (posCounts.get(mapped) || 0) + 1);
    });
    teamParts.forEach((p) => {
      const mapped = mapRiotPosition(p.teamPosition);
      if (mapped && posCounts.get(mapped) === 1 && !usedRoles.has(mapped)) {
        assigned.set(p.participantId, mapped);
        usedRoles.add(mapped);
      }
    });

    // Pass 2: Resolve collisions / missing teamPosition using Smite, Support Quest Item, and CS
    let remaining = teamParts.filter((p) => !assigned.has(p.participantId));

    if (!usedRoles.has('JUG') && remaining.length > 0) {
      const smiteCandidates = remaining
        .filter((p) => hasSmite(p))
        .sort((a, b) => Number(b.neutralMinionsKilled || 0) - Number(a.neutralMinionsKilled || 0));
      if (smiteCandidates.length > 0) {
        assigned.set(smiteCandidates[0].participantId, 'JUG');
        usedRoles.add('JUG');
        remaining = remaining.filter((p) => p.participantId !== smiteCandidates[0].participantId);
      }
    }

    if (!usedRoles.has('SUP') && remaining.length > 0) {
      const supCandidates = remaining
        .filter((p) => hasSupportItem(p) || mapRiotPosition(p.individualPosition) === 'SUP')
        .sort((a, b) => getTotalCs(a) - getTotalCs(b));
      if (supCandidates.length > 0) {
        assigned.set(supCandidates[0].participantId, 'SUP');
        usedRoles.add('SUP');
        remaining = remaining.filter((p) => p.participantId !== supCandidates[0].participantId);
      }
    }

    if (!usedRoles.has('ADC') && remaining.length > 0) {
      const adcCandidates = remaining
        .filter(
          (p) =>
            !hasSupportItem(p) &&
            (mapRiotPosition(p.teamPosition) === 'ADC' ||
              mapRiotPosition(p.individualPosition) === 'ADC')
        )
        .sort((a, b) => getTotalCs(b) - getTotalCs(a));
      if (adcCandidates.length > 0) {
        assigned.set(adcCandidates[0].participantId, 'ADC');
        usedRoles.add('ADC');
        remaining = remaining.filter((p) => p.participantId !== adcCandidates[0].participantId);
      }
    }

    // Pass 3: Assign remaining by individualPosition, then remaining unused roles (lowest CS -> SUP if still open)
    for (const p of remaining) {
      const ind = mapRiotPosition(p.individualPosition);
      if (ind && !usedRoles.has(ind)) {
        assigned.set(p.participantId, ind);
        usedRoles.add(ind);
      }
    }
    const stillUnassigned = remaining
      .filter((p) => !assigned.has(p.participantId))
      .sort((a, b) => getTotalCs(b) - getTotalCs(a));
    for (const p of stillUnassigned) {
      const fallback =
        (usedRoles.has('SUP')
          ? ROLES.find((r) => !usedRoles.has(r))
          : ROLES.find((r) => !usedRoles.has(r) && r !== 'SUP')) ||
        ROLES.find((r) => !usedRoles.has(r)) ||
        'MID';
      assigned.set(p.participantId, fallback);
      usedRoles.add(fallback);
    }

    teamParts.forEach((p) => {
      const role = assigned.get(p.participantId) || 'MID';
      pIdToPart.set(p.participantId, { part: p, role, isAlly });
    });
  };

  assignTeamRoles(allies, true);
  assignTeamRoles(enemies, false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const frames: any[] = timeline?.info?.frames || [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allEvents: any[] = frames.flatMap((f) => f.events || []);

  // Minute-by-minute team gold timeline
  const goldTimeline: GoldTimelinePoint[] = frames.map((f, idx) => {
    let allyG = 0;
    let enemyG = 0;
    const pFrames = f.participantFrames || {};
    Object.values(pFrames).forEach((pf: unknown) => {
      const typed = pf as { participantId: number; totalGold?: number };
      const meta = pIdToPart.get(typed.participantId);
      if (!meta) return;
      if (meta.isAlly) allyG += typed.totalGold || 0;
      else enemyG += typed.totalGold || 0;
    });
    return { minute: idx, teamGoldDiff: Math.round(allyG - enemyG) };
  });

  const goldDiff15 =
    goldTimeline[Math.min(15, goldTimeline.length - 1)]?.teamGoldDiff || 0;

  // Detect Throw Point (peak lead >= 2000g followed by a drop >= 2500g)
  let throwPoint: ThrowPoint | null = null;
  let runningPeak = 0;
  let maxDrop = 0;
  let dropMinute = 0;
  let peakBeforeDrop = 0;
  for (const pt of goldTimeline) {
    if (pt.minute >= 10 && pt.teamGoldDiff > runningPeak) {
      runningPeak = pt.teamGoldDiff;
    }
    if (runningPeak >= 2000) {
      const drop = runningPeak - pt.teamGoldDiff;
      if (drop >= 2500 && drop > maxDrop) {
        maxDrop = drop;
        dropMinute = pt.minute;
        peakBeforeDrop = runningPeak;
      }
    }
  }
  if (maxDrop >= 2500) {
    throwPoint = {
      minute: dropMinute,
      peakLeadGold: peakBeforeDrop,
      dropGold: maxDrop,
      summary: `${dropMinute}분 구간 리드 +${peakBeforeDrop.toLocaleString()}G에서 -${maxDrop.toLocaleString()}G 급락`,
    };
  }

  // Objective windows (60s before ELITE_MONSTER_KILL)
  const eliteKills = allEvents.filter(
    (e) => e.type === 'ELITE_MONSTER_KILL' && mapObjectiveType(e.monsterType)
  );
  const wardPlacedEvents = allEvents.filter((e) => e.type === 'WARD_PLACED');
  const wardKillEvents = allEvents.filter((e) => e.type === 'WARD_KILL');
  const killEvents = allEvents.filter((e) => e.type === 'CHAMPION_KILL');
  const buildingKills = allEvents.filter((e) => e.type === 'BUILDING_KILL');

  const itemTimelineEvents = allEvents.filter(
    (e) =>
      e.type === 'ITEM_PURCHASED' ||
      e.type === 'ITEM_SOLD' ||
      e.type === 'ITEM_DESTROYED' ||
      e.type === 'ITEM_UNDO'
  );

  // Reconstruct notable non-consumable items (legendary/boots/epic) held by pid at tsMs
  const getItemsAtTimestamp = (pid: number, tsMs: number): number[] => {
    const inv: number[] = [];
    for (const ev of itemTimelineEvents) {
      const ets = Number(ev.timestamp || 0);
      if (ets > tsMs) break;
      if (ev.participantId !== pid) continue;
      if (ev.type === 'ITEM_PURCHASED' && typeof ev.itemId === 'number' && ev.itemId > 0) {
        inv.push(ev.itemId);
      } else if (
        (ev.type === 'ITEM_SOLD' || ev.type === 'ITEM_DESTROYED') &&
        typeof ev.itemId === 'number'
      ) {
        const idx = inv.lastIndexOf(ev.itemId);
        if (idx >= 0) inv.splice(idx, 1);
      } else if (ev.type === 'ITEM_UNDO') {
        if (typeof ev.beforeId === 'number' && ev.beforeId > 0) {
          const idx = inv.lastIndexOf(ev.beforeId);
          if (idx >= 0) inv.splice(idx, 1);
        }
        if (typeof ev.afterId === 'number' && ev.afterId > 0) {
          inv.push(ev.afterId);
        }
      }
    }
    const filtered = inv.filter(
      (id) => !NON_CORE_ITEMS.has(id) && id !== 2003 && id !== 2010 && id !== 2031 && id !== 2033 && id !== 2055 && id !== 3340 && id !== 3363 && id !== 3364
    );
    // Prioritize completed legendary items first, then boots/components, max 6 slots
    const sorted = [...filtered].sort((a, b) => {
      const aLeg = LEGENDARY_ITEM_NAMES[a] ? 1 : 0;
      const bLeg = LEGENDARY_ITEM_NAMES[b] ? 1 : 0;
      return bLeg - aLeg;
    });
    return sorted.slice(0, 6);
  };

  // Linearly sample a participant's exact position at any timestamp ms from 1-minute frames
  const sampleFramePosition = (pid: number, tsMs: number): { x: number; y: number } | null => {
    if (frames.length === 0) return null;
    const clampedMs = Math.max(0, tsMs);
    const exactIdx = clampedMs / 60000;
    const i0 = Math.max(0, Math.min(frames.length - 1, Math.floor(exactIdx)));
    const i1 = Math.max(0, Math.min(frames.length - 1, Math.ceil(exactIdx)));
    const p0 = frames[i0]?.participantFrames?.[String(pid)]?.position;
    const p1 = frames[i1]?.participantFrames?.[String(pid)]?.position;
    const valid0 = p0 && (p0.x !== 0 || p0.y !== 0);
    const valid1 = p1 && (p1.x !== 0 || p1.y !== 0);
    if (valid0 && valid1 && i0 !== i1) {
      const t = exactIdx - i0;
      return {
        x: Math.round(p0.x + (p1.x - p0.x) * t),
        y: Math.round(p0.y + (p1.y - p0.y) * t),
      };
    }
    if (valid0) return { x: Math.round(p0.x), y: Math.round(p0.y) };
    if (valid1) return { x: Math.round(p1.x), y: Math.round(p1.y) };
    return null;
  };

  // Build precise ±30s multi-waypoint trajectory for a champion fusing minute frames + real in-window events
  const buildChampionWaypoints = (
    pid: number,
    centerTsMs: number,
    centerOverride?: { x: number; y: number },
    windowHalfMs = 30000
  ): ChampionWaypoint[] => {
    const startMs = Math.max(0, centerTsMs - windowHalfMs);
    const endMs = centerTsMs + windowHalfMs;
    const rawPts: ChampionWaypoint[] = [];

    const startPos = sampleFramePosition(pid, startMs);
    if (startPos) {
      rawPts.push({ tSec: Math.round(startMs / 1000), x: startPos.x, y: startPos.y, action: 'start' });
    }

    // Real in-window ward events
    wardPlacedEvents.forEach((wp) => {
      const wts = Number(wp.timestamp || 0);
      if (wts < startMs || wts > endMs || wp.creatorId !== pid) return;
      const pos = wp.position || sampleFramePosition(pid, wts);
      if (pos && (pos.x !== 0 || pos.y !== 0)) {
        rawPts.push({ tSec: Math.round(wts / 1000), x: Math.round(pos.x), y: Math.round(pos.y), action: 'ward' });
      }
    });
    wardKillEvents.forEach((wk) => {
      const wts = Number(wk.timestamp || 0);
      if (wts < startMs || wts > endMs || wk.killerId !== pid) return;
      const pos = wk.position || sampleFramePosition(pid, wts);
      if (pos && (pos.x !== 0 || pos.y !== 0)) {
        rawPts.push({ tSec: Math.round(wts / 1000), x: Math.round(pos.x), y: Math.round(pos.y), action: 'ward' });
      }
    });

    // Real in-window kill / death / assist events
    killEvents.forEach((ke) => {
      const kts = Number(ke.timestamp || 0);
      if (kts < startMs || kts > endMs || !ke.position) return;
      const assists: number[] = Array.isArray(ke.assistingParticipantIds) ? ke.assistingParticipantIds : [];
      if (ke.killerId === pid) {
        rawPts.push({ tSec: Math.round(kts / 1000), x: Math.round(ke.position.x), y: Math.round(ke.position.y), action: 'kill' });
      } else if (ke.victimId === pid) {
        rawPts.push({ tSec: Math.round(kts / 1000), x: Math.round(ke.position.x), y: Math.round(ke.position.y), action: 'death' });
      } else if (assists.includes(pid)) {
        rawPts.push({ tSec: Math.round(kts / 1000), x: Math.round(ke.position.x), y: Math.round(ke.position.y), action: 'assist' });
      }
    });

    // Real in-window elite monster & building events
    eliteKills.forEach((ek) => {
      const ets = Number(ek.timestamp || 0);
      if (ets < startMs || ets > endMs || !ek.position) return;
      const assists: number[] = Array.isArray(ek.assistingParticipantIds) ? ek.assistingParticipantIds : [];
      if (ek.killerId === pid || assists.includes(pid)) {
        rawPts.push({ tSec: Math.round(ets / 1000), x: Math.round(ek.position.x), y: Math.round(ek.position.y), action: 'objective' });
      }
    });
    buildingKills.forEach((bk) => {
      const bts = Number(bk.timestamp || 0);
      if (bts < startMs || bts > endMs || !bk.position) return;
      const assists: number[] = Array.isArray(bk.assistingParticipantIds) ? bk.assistingParticipantIds : [];
      if (bk.killerId === pid || assists.includes(pid)) {
        rawPts.push({ tSec: Math.round(bts / 1000), x: Math.round(bk.position.x), y: Math.round(bk.position.y), action: 'turret' });
      }
    });

    // Exact center anchor if no event already landed right at centerTsMs
    const centerSec = Math.round(centerTsMs / 1000);
    const hasNearCenter = rawPts.some((pt) => Math.abs(pt.tSec - centerSec) <= 3);
    if (!hasNearCenter) {
      const cPos = centerOverride || sampleFramePosition(pid, centerTsMs);
      if (cPos && (cPos.x !== 0 || cPos.y !== 0)) {
        rawPts.push({ tSec: centerSec, x: Math.round(cPos.x), y: Math.round(cPos.y) });
      }
    }

    const endPos = sampleFramePosition(pid, endMs);
    if (endPos) {
      rawPts.push({ tSec: Math.round(endMs / 1000), x: endPos.x, y: endPos.y, action: 'end' });
    }

    // Sort chronologically and collapse points within 2s (preferring real action waypoints)
    rawPts.sort((a, b) => a.tSec - b.tSec);
    const merged: ChampionWaypoint[] = [];
    for (const pt of rawPts) {
      const last = merged[merged.length - 1];
      if (last && Math.abs(pt.tSec - last.tSec) <= 2) {
        if (pt.action && pt.action !== 'start' && pt.action !== 'end') {
          merged[merged.length - 1] = pt;
        }
      } else {
        merged.push(pt);
      }
    }
    return merged.slice(0, 8);
  };

  const buildChampionSnapshots = (
    tsMs: number,
    overrides?: Map<number, { x: number; y: number }>
  ): MapChampionSnapshot[] => {
    const fIdx = Math.max(0, Math.min(frames.length - 1, Math.round(tsMs / 60000)));
    const pFrames = frames[fIdx]?.participantFrames || {};
    const prevFrames = fIdx > 0 ? frames[fIdx - 1]?.participantFrames || {} : {};
    const nextFrames = fIdx < frames.length - 1 ? frames[fIdx + 1]?.participantFrames || {} : {};
    const list: MapChampionSnapshot[] = [];
    pIdToPart.forEach((meta, pid) => {
      const pf = pFrames[String(pid)];
      const prevPos = prevFrames[String(pid)]?.position;
      const nextPos = nextFrames[String(pid)]?.position;
      const overridePos = overrides?.get(pid);
      const rawPos = overridePos || sampleFramePosition(pid, tsMs) || pf?.position || prevPos || nextPos;
      const pos = rawPos && (rawPos.x !== 0 || rawPos.y !== 0) ? rawPos : prevPos || nextPos;
      if (!pos || (pos.x === 0 && pos.y === 0)) return;
      const rm = meta.isAlly ? rosterByPuuid.get(meta.part.puuid) : undefined;
      const completedItemIds = getItemsAtTimestamp(pid, tsMs);
      const waypoints = buildChampionWaypoints(pid, tsMs, overridePos, 30000);
      list.push({
        role: meta.role,
        championName: meta.part.championName || 'Unknown',
        displayName: meta.isAlly
          ? rm?.displayName || meta.part.riotIdGameName || ROLE_LABELS[meta.role]
          : meta.part.championName || ROLE_LABELS[meta.role],
        isAlly: meta.isAlly,
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        prevX: prevPos && (prevPos.x !== 0 || prevPos.y !== 0) ? Math.round(prevPos.x) : undefined,
        prevY: prevPos && (prevPos.x !== 0 || prevPos.y !== 0) ? Math.round(prevPos.y) : undefined,
        nextX: nextPos && (nextPos.x !== 0 || nextPos.y !== 0) ? Math.round(nextPos.x) : undefined,
        nextY: nextPos && (nextPos.x !== 0 || nextPos.y !== 0) ? Math.round(nextPos.y) : undefined,
        waypoints: waypoints.length >= 2 ? waypoints : undefined,
        currentGold: typeof pf?.currentGold === 'number' ? Math.round(pf.currentGold) : undefined,
        level: typeof pf?.level === 'number' ? pf.level : undefined,
        completedItemIds: completedItemIds.length > 0 ? completedItemIds : undefined,
      });
    });
    return list;
  };

  const buildWardPins = (
    startMs: number,
    endMs: number,
    centerX: number,
    centerY: number,
    radius = 5200
  ): MapWardPin[] => {
    const pins: MapWardPin[] = [];
    wardPlacedEvents.forEach((wp) => {
      const wts = Number(wp.timestamp || 0);
      if (wts < startMs || wts > endMs) return;
      const meta = pIdToPart.get(wp.creatorId);
      if (!meta) return;
      const fIdx = Math.max(0, Math.min(frames.length - 1, Math.floor(wts / 60000)));
      const pos = wp.position || frames[fIdx]?.participantFrames?.[String(wp.creatorId)]?.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) return;
      if (dist(pos.x, pos.y, centerX, centerY) > radius) return;
      const rm = meta.isAlly ? rosterByPuuid.get(meta.part.puuid) : undefined;
      pins.push({
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        team: meta.isAlly ? 'ally' : 'enemy',
        action: 'placed',
        wardType: typeof wp.wardType === 'string' ? wp.wardType : undefined,
        actorName: meta.isAlly
          ? rm?.displayName || meta.part.riotIdGameName || ROLE_LABELS[meta.role]
          : meta.part.championName,
        championName: meta.part.championName || undefined,
        timestampSec: Math.round(wts / 1000),
      });
    });
    wardKillEvents.forEach((wk) => {
      const wts = Number(wk.timestamp || 0);
      if (wts < startMs || wts > endMs) return;
      const meta = pIdToPart.get(wk.killerId);
      if (!meta) return;
      const fIdx = Math.max(0, Math.min(frames.length - 1, Math.floor(wts / 60000)));
      const pos = wk.position || frames[fIdx]?.participantFrames?.[String(wk.killerId)]?.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) return;
      if (dist(pos.x, pos.y, centerX, centerY) > radius) return;
      const rm = meta.isAlly ? rosterByPuuid.get(meta.part.puuid) : undefined;
      pins.push({
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        team: meta.isAlly ? 'ally' : 'enemy',
        action: 'cleared',
        wardType: typeof wk.wardType === 'string' ? wk.wardType : undefined,
        actorName: meta.isAlly
          ? rm?.displayName || meta.part.riotIdGameName || ROLE_LABELS[meta.role]
          : meta.part.championName,
        championName: meta.part.championName || undefined,
        timestampSec: Math.round(wts / 1000),
      });
    });
    return pins.sort((a, b) => a.timestampSec - b.timestampSec).slice(-20);
  };

  // Second-by-second micro events around a key moment for Spotlight scroll replay
  const buildMicroEvents = (
    startMs: number,
    endMs: number,
    centerX: number,
    centerY: number,
    radius = 5200
  ): MapMicroEvent[] => {
    const events: MapMicroEvent[] = [];

    wardPlacedEvents.forEach((wp) => {
      const wts = Number(wp.timestamp || 0);
      if (wts < startMs || wts > endMs) return;
      const meta = pIdToPart.get(wp.creatorId);
      if (!meta) return;
      const fIdx = Math.max(0, Math.min(frames.length - 1, Math.floor(wts / 60000)));
      const pos = wp.position || frames[fIdx]?.participantFrames?.[String(wp.creatorId)]?.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) return;
      if (dist(pos.x, pos.y, centerX, centerY) > radius) return;
      const isCtrl = wp.wardType === 'CONTROL_WARD' || wp.wardType === 'VISION_WARD';
      const rm = meta.isAlly ? rosterByPuuid.get(meta.part.puuid) : undefined;
      const actor = meta.isAlly
        ? rm?.displayName || meta.part.championName
        : meta.part.championName;
      events.push({
        timestampSec: Math.round(wts / 1000),
        type: 'ward_placed',
        team: meta.isAlly ? 'ally' : 'enemy',
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        label: `${actor} ${isCtrl ? '제어와드' : '와드'} 설치`,
        actorChampion: meta.part.championName || undefined,
        wardType: typeof wp.wardType === 'string' ? wp.wardType : undefined,
      });
    });

    wardKillEvents.forEach((wk) => {
      const wts = Number(wk.timestamp || 0);
      if (wts < startMs || wts > endMs) return;
      const meta = pIdToPart.get(wk.killerId);
      if (!meta) return;
      const fIdx = Math.max(0, Math.min(frames.length - 1, Math.floor(wts / 60000)));
      const pos = wk.position || frames[fIdx]?.participantFrames?.[String(wk.killerId)]?.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) return;
      if (dist(pos.x, pos.y, centerX, centerY) > radius) return;
      const rm = meta.isAlly ? rosterByPuuid.get(meta.part.puuid) : undefined;
      const actor = meta.isAlly
        ? rm?.displayName || meta.part.championName
        : meta.part.championName;
      events.push({
        timestampSec: Math.round(wts / 1000),
        type: 'ward_cleared',
        team: meta.isAlly ? 'ally' : 'enemy',
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        label: `${actor} 와드 제거`,
        actorChampion: meta.part.championName || undefined,
        wardType: typeof wk.wardType === 'string' ? wk.wardType : undefined,
      });
    });

    killEvents.forEach((ke) => {
      const kts = Number(ke.timestamp || 0);
      if (kts < startMs || kts > endMs) return;
      const pos = ke.position;
      if (!pos || dist(pos.x, pos.y, centerX, centerY) > radius + 800) return;
      const kMeta = pIdToPart.get(ke.killerId);
      const vMeta = pIdToPart.get(ke.victimId);
      if (!vMeta) return;
      const killerIsAlly = kMeta ? kMeta.isAlly : !vMeta.isAlly;
      const killerName = kMeta
        ? kMeta.isAlly
          ? rosterByPuuid.get(kMeta.part.puuid)?.displayName || kMeta.part.championName
          : kMeta.part.championName
        : '포탑/미니언';
      const victimName = vMeta.isAlly
        ? rosterByPuuid.get(vMeta.part.puuid)?.displayName || vMeta.part.championName
        : vMeta.part.championName;
      events.push({
        timestampSec: Math.round(kts / 1000),
        type: 'kill',
        team: killerIsAlly ? 'ally' : 'enemy',
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        label: `${killerName} → ${victimName} 처치`,
        actorChampion: kMeta?.part.championName || undefined,
        targetChampion: vMeta.part.championName || undefined,
      });
    });

    eliteKills.forEach((ek) => {
      const ets = Number(ek.timestamp || 0);
      if (ets < startMs || ets > endMs) return;
      const objT = mapObjectiveType(ek.monsterType);
      if (!objT) return;
      const pos = ek.position || { x: centerX, y: centerY };
      const byUs = Number(ek.killerTeamId) === ourTeamId;
      const objLabel =
        objT === 'BARON_NASHOR'
          ? '바론 내셔'
          : objT === 'DRAGON'
            ? '드래곤'
            : objT === 'RIFT_HERALD'
              ? '협곡의 전령'
              : '공허 유충';
      events.push({
        timestampSec: Math.round(ets / 1000),
        type: 'objective',
        team: byUs ? 'ally' : 'enemy',
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        label: `${byUs ? '아군' : '상대'} ${objLabel} 처치`,
      });
    });

    buildingKills.forEach((bk) => {
      const bts = Number(bk.timestamp || 0);
      if (bts < startMs || bts > endMs) return;
      const pos = bk.position;
      if (!pos || dist(pos.x, pos.y, centerX, centerY) > radius + 1200) return;
      const byUs = Number(bk.teamId) !== ourTeamId;
      events.push({
        timestampSec: Math.round(bts / 1000),
        type: 'turret',
        team: byUs ? 'ally' : 'enemy',
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        label: `${byUs ? '아군' : '상대'} 포탑 파괴`,
      });
    });

    return events.sort((a, b) => a.timestampSec - b.timestampSec).slice(0, 14);
  };

  // Group consecutive VOID_GRUB kills (within 55s) into a single nest contest so 3 grubs show as 1 situational battle
  interface ObjectiveEncounterGroup {
    objType: ObjectiveVisionWindow['objectiveType'];
    startTs: number;
    endTs: number;
    monsterCount: number;
    allySecuredCount: number;
    securedByUs: boolean;
  }

  const sortedEliteRaw = [...eliteKills].sort(
    (a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0)
  );
  const encounterGroups: ObjectiveEncounterGroup[] = [];
  sortedEliteRaw.forEach((ek) => {
    const objType = mapObjectiveType(ek.monsterType)!;
    const ts = Number(ek.timestamp || 0);
    const byUs = Number(ek.killerTeamId) === ourTeamId;
    const last = encounterGroups[encounterGroups.length - 1];
    if (
      objType === 'VOID_GRUB' &&
      last &&
      last.objType === 'VOID_GRUB' &&
      ts - last.endTs <= 55000
    ) {
      last.endTs = ts;
      last.monsterCount += 1;
      if (byUs) last.allySecuredCount += 1;
      last.securedByUs = last.allySecuredCount >= Math.ceil(last.monsterCount / 2);
    } else {
      encounterGroups.push({
        objType,
        startTs: ts,
        endTs: ts,
        monsterCount: 1,
        allySecuredCount: byUs ? 1 : 0,
        securedByUs: byUs,
      });
    }
  });

  const OBJ_KR_NAME: Record<ObjectiveVisionWindow['objectiveType'], string> = {
    VOID_GRUB: '공허 유충',
    DRAGON: '드래곤',
    RIFT_HERALD: '협곡의 전령',
    BARON_NASHOR: '바론 내셔',
  };

  const objectiveWindows: ObjectiveVisionWindow[] = encounterGroups.map((grp) => {
    const { objType, startTs, endTs, monsterCount, allySecuredCount, securedByUs } = grp;
    const ox = objType === 'DRAGON' ? 9866 : 5007;
    const oy = objType === 'DRAGON' ? 4414 : 10471;
    const oppX = objType === 'DRAGON' ? 5007 : 9866;
    const oppY = objType === 'DRAGON' ? 10471 : 4414;

    // 1. Setup & Vision Phase (pit-area ward placement & clears before objective finishes)
    let allyPlaced = 0;
    let enemyPlaced = 0;
    let allyCleared = 0;
    const allyWardCountByPid = new Map<number, number>();

    const formatAllyLabel = (pid: number): string => {
      const m = pIdToPart.get(pid);
      if (!m) return '';
      const rm = rosterByPuuid.get(m.part.puuid);
      const name = rm?.displayName || m.part.riotIdGameName || ROLE_LABELS[m.role];
      return `${name}(${ROLE_LABELS[m.role]})`;
    };
    const formatActorShort = (pid: number): string => {
      const m = pIdToPart.get(pid);
      if (!m) return '미상';
      if (m.isAlly) {
        const rm = rosterByPuuid.get(m.part.puuid);
        const name = rm?.displayName || m.part.riotIdGameName || ROLE_LABELS[m.role];
        return `${name}(${m.part.championName})`;
      }
      return `상대 ${m.part.championName}(${ROLE_LABELS[m.role]})`;
    };
    const fmtClockLocal = (ms: number) => {
      const s = Math.max(0, Math.round(ms / 1000));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };

    wardPlacedEvents.forEach((wp) => {
      const wts = Number(wp.timestamp || 0);
      if (wts < startTs - 60000 || wts > endTs) return;
      const meta = pIdToPart.get(wp.creatorId);
      if (!meta) return;
      const frameIdx = Math.min(frames.length - 1, Math.floor(wts / 60000));
      const pos = frames[frameIdx]?.participantFrames?.[String(wp.creatorId)]?.position;
      if (pos && dist(pos.x, pos.y, ox, oy) <= 4600) {
        if (meta.isAlly) {
          allyPlaced += 1;
          allyWardCountByPid.set(wp.creatorId, (allyWardCountByPid.get(wp.creatorId) || 0) + 1);
        } else {
          enemyPlaced += 1;
        }
      }
    });

    wardKillEvents.forEach((wk) => {
      const wts = Number(wk.timestamp || 0);
      if (wts < startTs - 60000 || wts > endTs) return;
      const meta = pIdToPart.get(wk.killerId);
      if (!meta || !meta.isAlly) return;
      const frameIdx = Math.min(frames.length - 1, Math.floor(wts / 60000));
      const pos = frames[frameIdx]?.participantFrames?.[String(wk.killerId)]?.position;
      if (pos && dist(pos.x, pos.y, ox, oy) <= 4600) {
        allyCleared += 1;
        allyWardCountByPid.set(wk.killerId, (allyWardCountByPid.get(wk.killerId) || 0) + 1);
      }
    });

    const allyVisionScore = allyPlaced + allyCleared;
    let setupStatus: 'advantage' | 'contested' | 'blind' = 'contested';
    let setupLabel = '시야 대등 대치';
    let setupSummary = `둥지 시야 아군 ${allyPlaced}설치·${allyCleared}제거 vs 상대 ${enemyPlaced}설치로 비등하게 진입했습니다.`;
    if (allyVisionScore >= enemyPlaced + 1 && allyVisionScore >= 1) {
      setupStatus = 'advantage';
      setupLabel = '시야 선점 우위';
      setupSummary =
        allyCleared > 0
          ? `아군 와드 ${allyPlaced}개 설치 · 상대 와드 ${allyCleared}개 제거(상대 ${enemyPlaced}개)로 둥지 시야를 먼저 장악했습니다.`
          : `아군 와드 ${allyPlaced}개(상대 ${enemyPlaced}개)로 먼저 시야를 깔고 유리하게 자리를 잡았습니다.`;
    } else if (enemyPlaced > allyVisionScore || (allyPlaced === 0 && allyCleared === 0 && !securedByUs)) {
      setupStatus = 'blind';
      setupLabel = '시야 열세 진입';
      setupSummary =
        enemyPlaced > 0
          ? `상대 와드 ${enemyPlaced}개 대비 아군 시야 작업(${allyPlaced}설치·${allyCleared}제거)이 부족해 어둠 속으로 진입했습니다.`
          : `사전 와드 선점(0개) 없이 둥지 교전·오브젝트 구간에 들어갔습니다.`;
    }

    // 2. Convergence & Numbers Phase (nearby champion count + pre-objective picks)
    const allyNearPids = new Set<number>();
    const enemyNearPids = new Set<number>();
    const enemyOppositePids = new Set<number>();
    const allyOppositePids = new Set<number>();

    const candidateFrameIdxs = new Set<number>([
      Math.max(0, Math.min(frames.length - 1, Math.round(startTs / 60000))),
      Math.max(0, Math.min(frames.length - 1, Math.floor(startTs / 60000))),
    ]);
    candidateFrameIdxs.forEach((fIdx) => {
      const pFrames = frames[fIdx]?.participantFrames || {};
      pIdToPart.forEach((meta, pid) => {
        const pos = pFrames[String(pid)]?.position;
        if (!pos) return;
        const dPit = dist(pos.x, pos.y, ox, oy);
        const dOpp = dist(pos.x, pos.y, oppX, oppY);
        if (dPit <= 4400) {
          if (meta.isAlly) allyNearPids.add(pid);
          else enemyNearPids.add(pid);
        } else if (dOpp <= 5600) {
          if (meta.isAlly) allyOppositePids.add(pid);
          else enemyOppositePids.add(pid);
        }
      });
    });

    // Also include anyone directly involved in pit-area kills during [startTs - 35s, endTs + 6s]
    let preKillsForUs = 0;
    let preKillsForEnemy = 0;
    let fightKillsForUs = 0;
    let fightKillsForEnemy = 0;
    const prePickActors: string[] = [];

    killEvents.forEach((ke) => {
      const kts = Number(ke.timestamp || 0);
      const pos = ke.position;
      const vMeta = pIdToPart.get(ke.victimId);
      if (!vMeta) return;
      const nearPit = pos ? dist(pos.x, pos.y, ox, oy) <= 5200 : false;

      if (kts >= startTs - 35000 && kts < startTs - 3000) {
        const killerLabel = formatActorShort(ke.killerId);
        const victimLabel = formatActorShort(ke.victimId);
        if (!vMeta.isAlly) {
          preKillsForUs += 1;
          prePickActors.push(`${fmtClockLocal(kts)} ${victimLabel} 선제 처치 (${killerLabel})`);
        } else {
          preKillsForEnemy += 1;
          prePickActors.push(`${fmtClockLocal(kts)} ${victimLabel} 선데스 ← ${killerLabel}`);
        }
      }

      if (kts >= startTs - 18000 && kts <= endTs + 8000 && nearPit) {
        if (!vMeta.isAlly) fightKillsForUs += 1;
        else fightKillsForEnemy += 1;

        const involvedIds = [ke.killerId, ke.victimId, ...(ke.assistingParticipantIds || [])];
        involvedIds.forEach((pid: number) => {
          const m = pIdToPart.get(pid);
          if (!m) return;
          if (m.isAlly) allyNearPids.add(pid);
          else enemyNearPids.add(pid);
        });
      }
    });

    let allyNearCount = Math.min(5, allyNearPids.size);
    let enemyNearCount = Math.min(5, enemyNearPids.size);
    if (securedByUs && allyNearCount === 0) allyNearCount = 1;
    if (!securedByUs && enemyNearCount === 0) enemyNearCount = 1;

    let convStatus: 'advantage' | 'even' | 'disadvantage' = 'even';
    let convLabel = `합류 대등 (${allyNearCount}:${enemyNearCount})`;
    let convSummary = `둥지 반경 아군 ${allyNearCount}명 vs 상대 ${enemyNearCount}명이 모여 대치했습니다.`;

    if (preKillsForEnemy > preKillsForUs) {
      convStatus = 'disadvantage';
      convLabel = `직전 선데스 · 열세 (${allyNearCount}:${enemyNearCount})`;
      convSummary = `진입 직전 아군 ${preKillsForEnemy}명이 먼저 잘리며 ${allyNearCount}:${enemyNearCount} 불리한 구도로 몰렸습니다.`;
    } else if (preKillsForUs > preKillsForEnemy || allyNearCount >= enemyNearCount + 1) {
      convStatus = 'advantage';
      convLabel =
        preKillsForUs > 0
          ? `선제 킬 · 수적 우위 (${allyNearCount}:${enemyNearCount})`
          : `수적 우위 합류 (${allyNearCount}:${enemyNearCount})`;
      convSummary =
        preKillsForUs > 0
          ? `직전 선제 ${preKillsForUs}킬과 함께 아군 ${allyNearCount}명 vs 상대 ${enemyNearCount}명 수적 우위 구도를 만들었습니다.`
          : `아군 ${allyNearCount}명이 먼저 집결해 상대 ${enemyNearCount}명 대비 수적 우위를 점했습니다.`;
    } else if (enemyNearCount >= allyNearCount + 1) {
      convStatus = 'disadvantage';
      convLabel = `합류 열세 (${allyNearCount}:${enemyNearCount})`;
      convSummary = `상대 ${enemyNearCount}명이 먼저 모인 반면 아군은 ${allyNearCount}명만 합류해 진입 각이 좁았습니다.`;
    }

    // 4. Aftermath & Conversion Phase (immediately after objective: [endTs + 2s, endTs + 38s])
    let afterKillsForUs = 0;
    let afterKillsForEnemy = 0;
    let afterTurretsTaken = 0;
    let enemyTurretsTaken = 0;
    const aftermathActors: string[] = [];

    killEvents.forEach((ke) => {
      const kts = Number(ke.timestamp || 0);
      if (kts <= endTs + 2000 || kts > endTs + 38000) return;
      const vMeta = pIdToPart.get(ke.victimId);
      if (!vMeta) return;
      const killerLabel = formatActorShort(ke.killerId);
      const victimLabel = formatActorShort(ke.victimId);
      if (!vMeta.isAlly) {
        afterKillsForUs += 1;
        aftermathActors.push(`${fmtClockLocal(kts)} ${victimLabel} 추격 처치 (${killerLabel})`);
      } else {
        afterKillsForEnemy += 1;
        aftermathActors.push(`${fmtClockLocal(kts)} ${victimLabel} 직후 데스 ← ${killerLabel}`);
      }
    });

    buildingKills.forEach((bk) => {
      const bts = Number(bk.timestamp || 0);
      if (bts < startTs - 10000 || bts > endTs + 42000) return;
      const laneTag =
        bk.laneType === 'TOP_LANE'
          ? '탑'
          : bk.laneType === 'MID_LANE'
            ? '미드'
            : bk.laneType === 'BOT_LANE'
              ? '바텀'
              : '포탑';
      if (Number(bk.teamId) !== ourTeamId) {
        afterTurretsTaken += 1;
        aftermathActors.push(`${fmtClockLocal(bts)} 상대 ${laneTag} 포탑 철거`);
      } else {
        enemyTurretsTaken += 1;
        aftermathActors.push(`${fmtClockLocal(bts)} 아군 ${laneTag} 포탑 실점`);
      }
    });

    // 3. Execution & Contestation Phase (Why did we succeed OR fail?)
    const objLabel =
      objType === 'VOID_GRUB' && monsterCount > 1
        ? `${OBJ_KR_NAME[objType]} (${allySecuredCount}/${monsterCount})`
        : OBJ_KR_NAME[objType];

    let outcomeCategory: ObjectiveOutcomeCategory;
    let outcomeLabel: string;
    let execSummary: string;

    if (securedByUs) {
      if (fightKillsForUs >= 2 && fightKillsForUs >= fightKillsForEnemy) {
        outcomeCategory = 'TEAMFIGHT_WIN_TAKE';
        outcomeLabel = '한타 교전 승리 확보';
        execSummary = `둥지 교전에서 ${fightKillsForUs}:${fightKillsForEnemy}로 승리하며 ${objLabel}을(를) 확실히 챙겼습니다.`;
      } else if (enemyNearCount <= 1 && (enemyOppositePids.size >= 2 || allyNearCount >= 2)) {
        outcomeCategory = 'CROSSMAP_UNCONTESTED';
        outcomeLabel = '반대편 빈집 설계';
        execSummary = `상대 인원이 반대편에 묶인 타이밍을 정확히 찔러 교전 손실 없이 ${objLabel}을(를) 무혈 확보했습니다.`;
      } else if (preKillsForUs >= 1 || allyNearCount >= enemyNearCount + 1) {
        outcomeCategory = 'NUMBERS_PICK_CONVERT';
        outcomeLabel = '수적 우위 · 선제 킬 전환';
        execSummary =
          preKillsForUs >= 1
            ? `직전 선제 ${preKillsForUs}킬로 상대 진입을 원천 봉쇄하고 ${objLabel}을(를) 깔끔하게 전환했습니다.`
            : `${allyNearCount}:${enemyNearCount} 합류 우위로 상대를 밀어내고 ${objLabel}을(를) 안정적으로 확보했습니다.`;
      } else if (setupStatus === 'advantage' && fightKillsForEnemy === 0) {
        outcomeCategory = 'VISION_CLEAN_TAKE';
        outcomeLabel = '선시야 무혈 확보';
        execSummary = `사전 시야 선점으로 상대 접근을 차단해 데스 없이 ${objLabel}을(를) 확보했습니다.`;
      } else if (enemyNearCount > allyNearCount || fightKillsForEnemy > fightKillsForUs) {
        outcomeCategory = 'CLUTCH_STEAL';
        outcomeLabel = '열세 강타 · 클러치 확보';
        execSummary = `불리한 합류(${allyNearCount}:${enemyNearCount})·교전 속에서도 강타 집중력으로 ${objLabel}을(를) 쟁취했습니다.`;
      } else {
        outcomeCategory = 'VISION_CLEAN_TAKE';
        outcomeLabel = '선시야 · 턴 선점 확보';
        execSummary = `상대 견제를 막아내며 ${objLabel} 확보 턴을 정확하게 마무리했습니다.`;
      }
    } else {
      if (afterTurretsTaken >= 1 || allyOppositePids.size >= 3) {
        outcomeCategory = 'CROSSMAP_TRADED';
        outcomeLabel = '반대편 교환 · 포기';
        execSummary =
          afterTurretsTaken >= 1
            ? `${objLabel}을(를) 넘기는 대신 반대편 포탑 ${afterTurretsTaken}개를 철거하며 턴을 교환했습니다.`
            : `아군 주력이 반대편 사이드 운영을 선택해 ${objLabel} 싸움을 넘겼습니다.`;
      } else if (preKillsForEnemy >= 1) {
        outcomeCategory = 'PRE_OBJ_PICK_LOSS';
        outcomeLabel = '직전 선데스 후 헌납';
        execSummary = `오브젝트 직전 아군 ${preKillsForEnemy}명이 먼저 잘리면서 ${objLabel} 주도권을 그대로 내줬습니다.`;
      } else if (fightKillsForEnemy >= 2 && fightKillsForEnemy > fightKillsForUs) {
        outcomeCategory = 'TEAMFIGHT_LOST';
        outcomeLabel = '둥지 한타 패배 상실';
        execSummary = `둥지 교전에서 ${fightKillsForUs}:${fightKillsForEnemy}로 밀리며 ${objLabel}을(를) 빼앗겼습니다.`;
      } else if (setupStatus === 'advantage') {
        outcomeCategory = 'SETUP_HESITATION_STEAL';
        outcomeLabel = '시야 선점 후 결단 지연';
        execSummary = `시야를 먼저 깔아두고도 결단·마무리가 늦어 상대에게 ${objLabel}을(를) 내줬습니다.`;
      } else {
        outcomeCategory = 'BLIND_LATE_CONCEDE';
        outcomeLabel = '시야 · 합류 지각 상실';
        execSummary = `시야 열세와 합류 지연(${allyNearCount}:${enemyNearCount})으로 제대로 싸워보지 못하고 ${objLabel}을(를) 상실했습니다.`;
      }
    }

    // 4. Aftermath Rating & Summary
    let aftermathRating: ObjectiveAftermathRating;
    let aftermathLabel: string;
    let aftermathSummary: string;

    if (securedByUs) {
      if (afterKillsForEnemy >= 2 || (afterKillsForEnemy >= 1 && afterKillsForEnemy > afterKillsForUs && afterTurretsTaken === 0)) {
        aftermathRating = 'overchase_throw';
        aftermathLabel = '무리한 추격 역데스 반납';
        aftermathSummary = `확보 직후 추가 교전·추격에서 ${afterKillsForUs}:${afterKillsForEnemy} 손해를 보며 어렵게 먹은 이득을 일부 반납했습니다.`;
      } else if (afterTurretsTaken >= 1 || (afterKillsForUs >= 2 && afterKillsForEnemy === 0)) {
        aftermathRating = 'snowball';
        aftermathLabel = '포탑 · 추가 이득 전환';
        aftermathSummary =
          afterTurretsTaken >= 1
            ? `확보 직후 추가 데스 없이 포탑 ${afterTurretsTaken}개 철거(추가 ${afterKillsForUs}킬)까지 완벽하게 굴렸습니다.`
            : `확보 직후 추격전에서 ${afterKillsForUs}:0 완승으로 스노우볼을 이어갔습니다.`;
      } else {
        aftermathRating = 'clean_reset';
        aftermathLabel = '깔끔한 무사 이탈';
        aftermathSummary =
          afterKillsForUs > 0
            ? `확보 직후 ${afterKillsForUs}:${afterKillsForEnemy} 교환 후 무리하지 않고 안전하게 턴을 닫았습니다.`
            : `확보 직후 추가 데스 없이 깔끔하게 빠져 정비·라인 복귀에 성공했습니다.`;
      }
    } else {
      if (afterKillsForEnemy >= 2 || enemyTurretsTaken >= 1) {
        aftermathRating = 'wipe_collapse';
        aftermathLabel = '상실 후 연쇄 추가 손실';
        aftermathSummary = `오브젝트를 내준 뒤에도 후퇴·수비가 꼬이며 추가 ${afterKillsForEnemy}데스${enemyTurretsTaken > 0 ? ` · 포탑 ${enemyTurretsTaken}실점` : ''}이 이어졌습니다.`;
      } else {
        aftermathRating = 'damage_control';
        aftermathLabel = '손실 최소화 · 안전 정비';
        aftermathSummary =
          afterTurretsTaken >= 1
            ? `오브젝트는 내줬지만 추가 데스를 막고 포탑 ${afterTurretsTaken}개 철거로 손실을 메웠습니다.`
            : `오브젝트 상실 직후 무리한 재진입을 멈추고 추가 데스 없이 다음 턴을 준비했습니다.`;
      }
    }

    // Player-level tactical snapshot for this objective (wards, convergence, wave push, unspent gold)
    const startFrameIdx = Math.max(0, Math.min(frames.length - 1, Math.floor(startTs / 60000)));
    const prev2FrameIdx = Math.max(0, startFrameIdx - 2);
    const startPFrames = frames[startFrameIdx]?.participantFrames || {};
    const prev2PFrames = frames[prev2FrameIdx]?.participantFrames || {};

    const wardContributors: string[] = [];
    const zeroWardAllies: string[] = [];
    const allyNearNames: string[] = [];
    const allyFarNotes: string[] = [];
    const unspentGoldHolders: string[] = [];
    const wavePushedLanes: string[] = [];
    const waveBehindLanes: string[] = [];

    allies.forEach((a) => {
      const pid = a.participantId;
      const meta = pIdToPart.get(pid);
      if (!meta) return;
      const label = formatAllyLabel(pid);
      const wCount = allyWardCountByPid.get(pid) || 0;
      if (wCount > 0) {
        wardContributors.push(`${label} ${wCount}회`);
      } else {
        zeroWardAllies.push(label);
      }

      const pfNow = startPFrames[String(pid)];
      if (allyNearPids.has(pid)) {
        allyNearNames.push(label);
      } else if (pfNow?.position) {
        const zone = classifyRiftZone(pfNow.position.x, pfNow.position.y, ourTeamId);
        allyFarNotes.push(`${label} · ${zone}`);
      }

      const curGold = Number(pfNow?.currentGold || 0);
      if (curGold >= 1100) {
        unspentGoldHolders.push(`${label} ${curGold.toLocaleString()}G 미귀환`);
      }

      // Wave push proxy: compare ally laner's 2-minute CS delta against enemy same-role laner
      if (meta.role === 'TOP' || meta.role === 'MID' || meta.role === 'ADC') {
        const oppEntry = Array.from(pIdToPart.values()).find(
          (v) => !v.isAlly && v.role === meta.role
        );
        const pfPrev = prev2PFrames[String(pid)];
        const opNow = oppEntry ? startPFrames[String(oppEntry.part.participantId)] : null;
        const opPrev = oppEntry ? prev2PFrames[String(oppEntry.part.participantId)] : null;
        if (pfNow && pfPrev && opNow && opPrev) {
          const myDelta = Number(pfNow.minionsKilled || 0) - Number(pfPrev.minionsKilled || 0);
          const opDelta = Number(opNow.minionsKilled || 0) - Number(opPrev.minionsKilled || 0);
          const laneName = meta.role === 'TOP' ? '탑' : meta.role === 'MID' ? '미드' : '바텀';
          if (myDelta >= 8 && myDelta >= opDelta + 2) {
            wavePushedLanes.push(`${laneName}(직전 CS +${myDelta})`);
          } else if (opDelta >= myDelta + 3) {
            waveBehindLanes.push(`${laneName}(상대 +${opDelta - myDelta} 선푸시)`);
          }
        }
      }
    });

    const wavePushSummary =
      wavePushedLanes.length > 0 && waveBehindLanes.length > 0
        ? `선푸시: ${wavePushedLanes.join('·')} / 밀림: ${waveBehindLanes.join('·')}`
        : wavePushedLanes.length > 0
          ? `${wavePushedLanes.join(' · ')} 라인 웨이브 선푸시 후 합류`
          : waveBehindLanes.length > 0
            ? `${waveBehindLanes.join(' · ')} 웨이브가 밀린 채 진입`
            : '주요 라인 웨이브 대등 상태';

    return {
      timestampSec: Math.round(startTs / 1000),
      objectiveType: objType,
      securedByUs,
      allyWardsPlaced60s: allyPlaced,
      allyWardsCleared60s: allyCleared,
      enemyWardsPlaced60s: enemyPlaced,
      monsterCount,
      allySecuredCount,
      outcomeCategory,
      outcomeLabel,
      allyNearCount,
      enemyNearCount,
      preKillsForUs,
      preKillsForEnemy,
      afterKillsForUs,
      afterKillsForEnemy,
      afterTurretsTaken,
      aftermathRating,
      aftermathLabel,
      setupPhase: {
        status: setupStatus,
        label: setupLabel,
        summary: setupSummary,
      },
      convergencePhase: {
        status: convStatus,
        label: convLabel,
        summary: convSummary,
      },
      executionPhase: {
        status: securedByUs ? 'success' : 'fail',
        label: outcomeLabel,
        summary: execSummary,
      },
      aftermathPhase: {
        rating: aftermathRating,
        label: aftermathLabel,
        summary: aftermathSummary,
      },
      playerDetails: {
        wardContributors,
        zeroWardAllies,
        allyNearNames,
        allyFarNotes,
        wavePushSummary,
        unspentGoldHolders,
        prePickActors: prePickActors.slice(0, 4),
        aftermathActors: aftermathActors.slice(0, 4),
      },
      wardPins: buildWardPins(startTs - 60000, endTs, ox, oy, 5200),
      championSnapshots: buildChampionSnapshots(startTs),
      microEvents: buildMicroEvents(startTs - 50000, endTs + 15000, ox, oy, 5400),
    };
  });

  // Death events (Isolated, Pre-Objective & Meaningful Value vs Costly Trade detection)
  const deathEvents: DeathEvent[] = [];
  const isolatedByPid = new Map<number, number>();
  const preObjByPid = new Map<number, number>();
  const valueDeathByPid = new Map<number, number>();
  const costlyDeathByPid = new Map<number, number>();

  // Effective kill-conversion damage per ally participantId (from enemy CHAMPION_KILL victimDamageReceived)
  const effectiveDamageByPid = new Map<number, number>();
  killEvents.forEach((ke) => {
    const vMeta = pIdToPart.get(ke.victimId);
    if (!vMeta || vMeta.isAlly) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dmgList: any[] = ke.victimDamageReceived || [];
    dmgList.forEach((entry) => {
      const attackerPid = Number(entry.participantId || 0);
      const aMeta = pIdToPart.get(attackerPid);
      if (!aMeta || !aMeta.isAlly) return;
      const dealt =
        Number(entry.physicalDamage || 0) +
        Number(entry.magicDamage || 0) +
        Number(entry.trueDamage || 0);
      if (dealt > 0) {
        effectiveDamageByPid.set(
          attackerPid,
          (effectiveDamageByPid.get(attackerPid) || 0) + dealt
        );
      }
    });
  });

  killEvents.forEach((ke, idx) => {
    const victimMeta = pIdToPart.get(ke.victimId);
    if (!victimMeta || !victimMeta.isAlly) return;
    const ts = Number(ke.timestamp || 0);
    const pos = ke.position || { x: 7400, y: 7400 };
    const frameIdx = Math.min(frames.length - 1, Math.floor(ts / 60000));
    const pFrames = frames[frameIdx]?.participantFrames || {};

    // Check distance to nearest ally
    let minAllyDist = Infinity;
    allies.forEach((a) => {
      if (a.participantId === ke.victimId) return;
      const ap = pFrames[String(a.participantId)]?.position;
      if (ap) {
        minAllyDist = Math.min(minAllyDist, dist(pos.x, pos.y, ap.x, ap.y));
      }
    });
    const isIsolated = minAllyDist > 2800 && ts > 240000;

    // Check if within 45s before any elite monster kill
    let nearObjType: DeathEvent['objectiveType'] | undefined;
    for (const ek of eliteKills) {
      const ets = Number(ek.timestamp || 0);
      if (ets >= ts && ets - ts <= 45000) {
        nearObjType = mapObjectiveType(ek.monsterType) || undefined;
        break;
      }
    }

    // Evaluate death quality using [-8s, +25s] trade/objective/turret outcome window
    let allyKillsInWindow = 0;
    let enemyKillsInWindow = 0;
    let victimAssistsInWindow = 0;
    killEvents.forEach((other) => {
      const ots = Number(other.timestamp || 0);
      if (ots < ts - 8000 || ots > ts + 25000) return;
      const ovMeta = pIdToPart.get(other.victimId);
      if (!ovMeta) return;
      if (!ovMeta.isAlly) {
        allyKillsInWindow += 1;
        const assists: number[] = other.assistingParticipantIds || [];
        if (other.killerId === ke.victimId || assists.includes(ke.victimId)) {
          victimAssistsInWindow += 1;
        }
      } else {
        enemyKillsInWindow += 1;
      }
    });

    const securedObjectiveAfter = eliteKills.some((ek) => {
      const ets = Number(ek.timestamp || 0);
      return (
        Number(ek.killerTeamId) === ourTeamId &&
        ets >= ts - 5000 &&
        ets <= ts + 28000
      );
    });

    const destroyedEnemyTurretAfter = buildingKills.some((bk) => {
      const bts = Number(bk.timestamp || 0);
      // In Riot timeline, BUILDING_KILL.teamId is the team that OWNED the destroyed building
      return (
        Number(bk.teamId) !== ourTeamId &&
        bts >= ts - 5000 &&
        bts <= ts + 28000
      );
    });

    let deathQuality: 'value' | 'costly' | 'neutral' = 'neutral';
    let tradeSummary = '교전 중 교환 데스';

    if (securedObjectiveAfter) {
      deathQuality = 'value';
      tradeSummary = '희생 직후 아군 오브젝트(용·바론·유충) 확보';
    } else if (destroyedEnemyTurretAfter) {
      deathQuality = 'value';
      tradeSummary = '시선 분산 직후 아군 포탑·억제기 철거';
    } else if (allyKillsInWindow >= 2 && allyKillsInWindow > enemyKillsInWindow) {
      deathQuality = 'value';
      tradeSummary = `직후 한타 ${allyKillsInWindow}:${enemyKillsInWindow} 이득 교환`;
    } else if (victimAssistsInWindow >= 2 && allyKillsInWindow >= enemyKillsInWindow) {
      deathQuality = 'value';
      tradeSummary = `어그로·어시스트 ${victimAssistsInWindow}회 기여 후 교환`;
    } else if (allyKillsInWindow === 0) {
      deathQuality = 'costly';
      tradeSummary = nearObjType
        ? '오브젝트 직전 교환 이득 없는 데스'
        : isIsolated
          ? '교환 이득 없는 단독 고립사'
          : '후속 이득이 없던 아쉬운 데스';
    } else {
      deathQuality = 'neutral';
      tradeSummary = `${allyKillsInWindow}:${enemyKillsInWindow} 비등한 교전 교환`;
    }

    if (isIsolated) {
      isolatedByPid.set(ke.victimId, (isolatedByPid.get(ke.victimId) || 0) + 1);
    }
    if (nearObjType) {
      preObjByPid.set(ke.victimId, (preObjByPid.get(ke.victimId) || 0) + 1);
    }
    if (deathQuality === 'value') {
      valueDeathByPid.set(ke.victimId, (valueDeathByPid.get(ke.victimId) || 0) + 1);
    } else if (deathQuality === 'costly') {
      costlyDeathByPid.set(ke.victimId, (costlyDeathByPid.get(ke.victimId) || 0) + 1);
    }

    const rosterMatch = rosterByPuuid.get(victimMeta.part.puuid);
    const killerMeta = pIdToPart.get(ke.killerId);
    const victimFrameAtDeath = pFrames[String(ke.victimId)];
    const unspentGoldAtDeath =
      victimFrameAtDeath && typeof victimFrameAtDeath.currentGold === 'number'
        ? Math.round(victimFrameAtDeath.currentGold)
        : undefined;

    const posOverrides = new Map<number, { x: number; y: number }>();
    posOverrides.set(ke.victimId, { x: pos.x, y: pos.y });

    // Build Death Recap (who dealt what physical/magic/true damage & top spell)
    const recapMap = new Map<
      string,
      DeathDamageSource & { topSpellDmg: number }
    >();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recvList: any[] = ke.victimDamageReceived || [];
    recvList.forEach((entry) => {
      const attackerPid = Number(entry.participantId || 0);
      const aMeta = pIdToPart.get(attackerPid);
      const attackerChampion =
        aMeta?.part.championName ||
        (typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : '기타');
      const phys = Math.max(0, Math.round(Number(entry.physicalDamage || 0)));
      const mag = Math.max(0, Math.round(Number(entry.magicDamage || 0)));
      const tru = Math.max(0, Math.round(Number(entry.trueDamage || 0)));
      const tot = phys + mag + tru;
      if (tot <= 0) return;
      const spellRaw =
        typeof entry.spellName === 'string' && entry.spellName.trim()
          ? entry.spellName.trim()
          : entry.basic
            ? '기본 공격'
            : undefined;
      const existing = recapMap.get(attackerChampion);
      if (existing) {
        existing.physicalDamage += phys;
        existing.magicDamage += mag;
        existing.trueDamage += tru;
        existing.totalDamage += tot;
        if (spellRaw && tot > existing.topSpellDmg) {
          existing.spellName = spellRaw;
          existing.topSpellDmg = tot;
        }
      } else {
        recapMap.set(attackerChampion, {
          attackerChampion,
          attackerName: aMeta?.part.championName || attackerChampion,
          spellName: spellRaw,
          physicalDamage: phys,
          magicDamage: mag,
          trueDamage: tru,
          totalDamage: tot,
          topSpellDmg: tot,
        });
      }
    });
    const deathRecap: DeathDamageSource[] = Array.from(recapMap.values())
      .sort((a, b) => b.totalDamage - a.totalDamage)
      .slice(0, 4)
      .map(({ topSpellDmg: _drop, ...rest }) => rest);

    deathEvents.push({
      id: `${detail.metadata.matchId}_d_${idx}`,
      timestampSec: Math.round(ts / 1000),
      victimMemberKey: rosterMatch?.memberKey ?? null,
      victimRole: victimMeta.role,
      victimName:
        rosterMatch?.displayName ||
        victimMeta.part.riotIdGameName ||
        ROLE_LABELS[victimMeta.role],
      championName: victimMeta.part.championName || 'Unknown',
      killerChampion: killerMeta?.part.championName || undefined,
      unspentGoldAtDeath,
      x: pos.x,
      y: pos.y,
      zoneLabel: classifyRiftZone(pos.x, pos.y, ourTeamId),
      isIsolated,
      nearObjective: Boolean(nearObjType),
      objectiveType: nearObjType,
      deathQuality,
      tradeSummary,
      wardPins: buildWardPins(ts - 60000, ts + 5000, pos.x, pos.y, 4600),
      championSnapshots: buildChampionSnapshots(ts, posOverrides),
      deathRecap: deathRecap.length > 0 ? deathRecap : undefined,
      microEvents: buildMicroEvents(ts - 40000, ts + 15000, pos.x, pos.y, 4800),
    });
  });

  // Early Skirmishes (< 15:00 with >= 3 total champions involved)
  const earlyKills = killEvents.filter((ke) => Number(ke.timestamp || 0) <= 900000);
  const earlySkirmishes: EarlySkirmishEvent[] = [];
  const visitedKillIdx = new Set<number>();

  earlyKills.forEach((ke, i) => {
    if (visitedKillIdx.has(i)) return;
    const cluster = [ke];
    visitedKillIdx.add(i);
    for (let j = i + 1; j < earlyKills.length; j++) {
      if (visitedKillIdx.has(j)) continue;
      const other = earlyKills[j];
      if (
        Math.abs(other.timestamp - ke.timestamp) <= 18000 &&
        ke.position &&
        other.position &&
        dist(ke.position.x, ke.position.y, other.position.x, other.position.y) <= 3500
      ) {
        cluster.push(other);
        visitedKillIdx.add(j);
      }
    }

    const allyRoleSet = new Set<Role>();
    const allyMemberKeySet = new Set<string>();
    const enemyIdSet = new Set<number>();
    let killsForUs = 0;
    let killsForEnemy = 0;

    const recordAlly = (meta: { part: typeof participants[0]; role: Role }) => {
      allyRoleSet.add(meta.role);
      const rm = rosterByPuuid.get(meta.part.puuid);
      if (rm) allyMemberKeySet.add(rm.memberKey);
    };

    cluster.forEach((ev) => {
      const kMeta = pIdToPart.get(ev.killerId);
      const vMeta = pIdToPart.get(ev.victimId);
      if (kMeta?.isAlly) {
        killsForUs += 1;
        recordAlly(kMeta);
      } else if (kMeta) {
        killsForEnemy += 1;
        enemyIdSet.add(ev.killerId);
      }
      if (vMeta?.isAlly) recordAlly(vMeta);
      else if (vMeta) enemyIdSet.add(ev.victimId);

      (ev.assistingParticipantIds || []).forEach((aid: number) => {
        const aMeta = pIdToPart.get(aid);
        if (aMeta?.isAlly) recordAlly(aMeta);
        else if (aMeta) enemyIdSet.add(aid);
      });
    });

    if (allyRoleSet.size + enemyIdSet.size >= 3) {
      const p0 = ke.position || { x: 7400, y: 7400 };
      earlySkirmishes.push({
        timestampSec: Math.round(Number(ke.timestamp || 0) / 1000),
        locationZone: classifyRiftZone(p0.x, p0.y, ourTeamId),
        allyParticipants: allyRoleSet.size,
        enemyParticipants: Math.max(1, enemyIdSet.size),
        allyRoles: Array.from(allyRoleSet),
        allyMemberKeys: Array.from(allyMemberKeySet),
        wonSkirmish: killsForUs >= killsForEnemy,
        killsForUs,
        killsForEnemy,
      });
    }
  });

  // 4-Pattern Missed Opportunity & Turn Conversion Detection
  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const OBJ_KR_LABELS: Record<ObjectiveVisionWindow['objectiveType'], string> = {
    VOID_GRUB: '공허 유충',
    DRAGON: '드래곤',
    RIFT_HERALD: '협곡의 전령',
    BARON_NASHOR: '바론 내셔',
  };
  const OBJ_SUBJECT_LABELS: Record<ObjectiveVisionWindow['objectiveType'], string> = {
    VOID_GRUB: '공허 유충이',
    DRAGON: '드래곤이',
    RIFT_HERALD: '협곡의 전령이',
    BARON_NASHOR: '바론 내셔가',
  };
  const OBJ_OBJECT_LABELS: Record<ObjectiveVisionWindow['objectiveType'], string> = {
    VOID_GRUB: '공허 유충을',
    DRAGON: '드래곤을',
    RIFT_HERALD: '협곡의 전령을',
    BARON_NASHOR: '바론 내셔를',
  };

  const DRAGON_PIT = { x: 9866, y: 4414 };
  const BARON_PIT = { x: 5007, y: 10471 };

  const allyJugMeta = Array.from(pIdToPart.values()).find((v) => v.isAlly && v.role === 'JUG');
  const enemyJugMeta = Array.from(pIdToPart.values()).find((v) => !v.isAlly && v.role === 'JUG');
  const allyJugPid = allyJugMeta?.part.participantId ?? null;
  const enemyJugPid = enemyJugMeta?.part.participantId ?? null;

  // Detect Baron first spawn safely across Season 14 (20:00) & Season 15/16 (25:00)
  const earliestBaronKillTs = eliteKills
    .filter((ek) => mapObjectiveType(ek.monsterType) === 'BARON_NASHOR')
    .reduce((min, ek) => Math.min(min, Number(ek.timestamp || Infinity)), Infinity);
  const baronFirstSpawnMs = earliestBaronKillTs < 1500000 ? 1200000 : 1500000;

  const sortedEliteKills = [...eliteKills].sort(
    (a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0)
  );

  const getAliveObjectivesAt = (tsMs: number): Array<ObjectiveVisionWindow['objectiveType']> => {
    const alive: Array<ObjectiveVisionWindow['objectiveType']> = [];

    // 1. DRAGON (first spawn 5:00, respawn 5:00, Elder 6:00 after 4 team dragons)
    if (tsMs >= 305000) {
      const priorDragons = sortedEliteKills.filter(
        (ek) => mapObjectiveType(ek.monsterType) === 'DRAGON' && Number(ek.timestamp || 0) <= tsMs
      );
      if (priorDragons.length === 0) {
        alive.push('DRAGON');
      } else {
        const lastDragonTs = Number(priorDragons[priorDragons.length - 1].timestamp || 0);
        const allyDrakes = priorDragons.filter((d) => Number(d.killerTeamId) === ourTeamId).length;
        const enemyDrakes = priorDragons.length - allyDrakes;
        const respawnMs = allyDrakes >= 4 || enemyDrakes >= 4 ? 360000 : 300000;
        if (tsMs - lastDragonTs >= respawnMs) {
          alive.push('DRAGON');
        }
      }
    }

    // 2. VOID_GRUB (first batch 6:00 ~ 13:45 if untouched)
    if (tsMs >= 365000 && tsMs <= 825000) {
      const priorGrubs = sortedEliteKills.filter(
        (ek) => mapObjectiveType(ek.monsterType) === 'VOID_GRUB' && Number(ek.timestamp || 0) <= tsMs
      );
      if (priorGrubs.length === 0) {
        alive.push('VOID_GRUB');
      }
    }

    // 3. RIFT_HERALD (14:00 ~ 19:45 if untouched)
    if (tsMs >= 845000 && tsMs <= 1185000) {
      const priorHeralds = sortedEliteKills.filter(
        (ek) =>
          mapObjectiveType(ek.monsterType) === 'RIFT_HERALD' && Number(ek.timestamp || 0) <= tsMs
      );
      if (priorHeralds.length === 0) {
        alive.push('RIFT_HERALD');
      }
    }

    // 4. BARON_NASHOR (spawn 20:00 or 25:00, respawn 6:00)
    if (tsMs >= baronFirstSpawnMs + 5000) {
      const priorBarons = sortedEliteKills.filter(
        (ek) =>
          mapObjectiveType(ek.monsterType) === 'BARON_NASHOR' && Number(ek.timestamp || 0) <= tsMs
      );
      if (priorBarons.length === 0) {
        alive.push('BARON_NASHOR');
      } else {
        const lastBaronTs = Number(priorBarons[priorBarons.length - 1].timestamp || 0);
        if (tsMs - lastBaronTs >= 360000) {
          alive.push('BARON_NASHOR');
        }
      }
    }

    return alive;
  };

  const hadAllyConversionWithin = (tsMs: number, windowMs = 75000) => {
    const securedObj = sortedEliteKills.some((ek) => {
      const ets = Number(ek.timestamp || 0);
      return Number(ek.killerTeamId) === ourTeamId && ets >= tsMs - 5000 && ets <= tsMs + windowMs;
    });
    const tookBuilding = buildingKills.some((bk) => {
      const bts = Number(bk.timestamp || 0);
      return Number(bk.teamId) !== ourTeamId && bts >= tsMs - 5000 && bts <= tsMs + windowMs;
    });
    return { securedObj, tookBuilding };
  };

  const isParticipantDeadAt = (pid: number | null, tsMs: number): boolean => {
    if (pid === null) return false;
    const min = tsMs / 60000;
    const respawnMs = min < 10 ? 15000 : min < 20 ? 25000 : 38000;
    return killEvents.some((ke) => {
      const kts = Number(ke.timestamp || 0);
      return ke.victimId === pid && kts <= tsMs && tsMs - kts <= respawnMs;
    });
  };

  const missedOpportunities: MissedOpportunityEvent[] = [];
  const lastTypeTs = new Map<MissedOpportunityType, number>();
  const canRecordMiss = (type: MissedOpportunityType, tsSec: number, cooldownSec = 95) => {
    const prev = lastTypeTs.get(type);
    if (prev !== undefined && Math.abs(tsSec - prev) < cooldownSec) return false;
    return true;
  };
  const pushMiss = (ev: Omit<MissedOpportunityEvent, 'id'>) => {
    lastTypeTs.set(ev.type, ev.timestampSec);
    missedOpportunities.push({
      id: `${detail.metadata.matchId}_mo_${missedOpportunities.length}`,
      ...ev,
    });
  };

  // Pattern 4: SETUP_HESITATION_LOSS (Vision secured 60s before objective, yet lost objective)
  objectiveWindows.forEach((ow) => {
    if (ow.securedByUs) return;
    const visionDominant =
      (ow.allyWardsPlaced60s + ow.allyWardsCleared60s >= 3 &&
        ow.allyWardsPlaced60s >= ow.enemyWardsPlaced60s) ||
      (ow.allyWardsPlaced60s >= 2 && ow.allyWardsPlaced60s >= ow.enemyWardsPlaced60s + 1);
    if (!visionDominant) return;
    if (!canRecordMiss('SETUP_HESITATION_LOSS', ow.timestampSec, 90)) return;

    const objLabel = OBJ_KR_LABELS[ow.objectiveType];
    const objObject = OBJ_OBJECT_LABELS[ow.objectiveType];
    const clock = formatClock(ow.timestampSec);
    pushMiss({
      timestampSec: ow.timestampSec,
      type: 'SETUP_HESITATION_LOSS',
      typeLabel: '시야 선점 후 결단 지연',
      targetLabel: objLabel,
      situationEvidence: `${clock} ${objLabel} 60초 전 아군 와드 ${ow.allyWardsPlaced60s}개 설치·${ow.allyWardsCleared60s}개 제거로 시야를 먼저 잡았으나(상대 ${ow.enemyWardsPlaced60s}개), 결단이 늦어져 상대에게 ${objObject} 내줬습니다.`,
      recommendedVoiceCall: `"${objLabel} 시야 우리가 먼저 먹었어! 망설이지 말고 10초 전에 먼저 버스트하거나 상대 진입로 한 번에 막자."`,
      severity: ow.objectiveType === 'BARON_NASHOR' || ow.objectiveType === 'DRAGON' ? 'high' : 'medium',
    });
  });

  // Cluster all post-5:00 kills into fights for Pattern 1 & Pattern 3
  const postFiveKills = killEvents
    .filter((ke) => Number(ke.timestamp || 0) >= 300000)
    .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));

  const fightClusters: Array<{
    startTs: number;
    endTs: number;
    allyKills: number;
    enemyKills: number;
    enemyJugKilled: boolean;
    allyJugKilled: boolean;
  }> = [];

  postFiveKills.forEach((ke) => {
    const kts = Number(ke.timestamp || 0);
    const vMeta = pIdToPart.get(ke.victimId);
    if (!vMeta) return;
    const last = fightClusters[fightClusters.length - 1];
    if (last && kts - last.endTs <= 22000) {
      last.endTs = kts;
      if (!vMeta.isAlly) {
        last.allyKills += 1;
        if (ke.victimId === enemyJugPid) last.enemyJugKilled = true;
      } else {
        last.enemyKills += 1;
        if (ke.victimId === allyJugPid) last.allyJugKilled = true;
      }
    } else {
      fightClusters.push({
        startTs: kts,
        endTs: kts,
        allyKills: vMeta.isAlly ? 0 : 1,
        enemyKills: vMeta.isAlly ? 1 : 0,
        enemyJugKilled: !vMeta.isAlly && ke.victimId === enemyJugPid,
        allyJugKilled: vMeta.isAlly && ke.victimId === allyJugPid,
      });
    }
  });

  const OBJ_PRIORITY: Array<ObjectiveVisionWindow['objectiveType']> = [
    'BARON_NASHOR',
    'DRAGON',
    'RIFT_HERALD',
    'VOID_GRUB',
  ];

  fightClusters.forEach((fc) => {
    const endSec = Math.round(fc.endTs / 1000);
    const clock = formatClock(endSec);
    const conv = hadAllyConversionWithin(fc.endTs, 75000);
    if (conv.securedObj || conv.tookBuilding) return;

    const allyJugAlive = !fc.allyJugKilled && !isParticipantDeadAt(allyJugPid, fc.endTs);
    const strongNumberAdvantage = fc.allyKills >= 2 && fc.allyKills > fc.enemyKills;
    const cleanJunglePick = fc.enemyJugKilled && fc.allyKills > fc.enemyKills;

    // Pattern 1: POST_FIGHT_OBJ_MISS
    if ((strongNumberAdvantage || cleanJunglePick) && (allyJugAlive || fc.allyKills >= 3)) {
      const aliveObjs = getAliveObjectivesAt(fc.endTs);
      const bestObj = OBJ_PRIORITY.find((o) => aliveObjs.includes(o));
      if (bestObj && canRecordMiss('POST_FIGHT_OBJ_MISS', endSec, 95)) {
        const targetLabel = OBJ_KR_LABELS[bestObj];
        const targetSubject = OBJ_SUBJECT_LABELS[bestObj];
        const fightReason = fc.enemyJugKilled
          ? `상대 정글러 포함 ${fc.allyKills}:${fc.enemyKills} 교전 승리`
          : `${fc.allyKills}:${fc.enemyKills} 한타 수적 우위`;
        pushMiss({
          timestampSec: endSec,
          type: 'POST_FIGHT_OBJ_MISS',
          typeLabel: '교전 승리 후 오브젝트 미전환',
          targetLabel,
          situationEvidence: `${clock} ${fightReason} 직후 ${targetSubject} 살아있었지만, 이후 75초간 오브젝트 확보나 포탑 철거로 연결하지 못하고 턴이 끝났습니다.`,
          recommendedVoiceCall: `"${fc.enemyJugKilled ? '상대 정글 컷!' : `${fc.allyKills}명 잡았어!`} 라인 정리 길게 하지 말고 바로 ${targetLabel} 핑 찍고 버스트하자!"`,
          severity: bestObj === 'BARON_NASHOR' || bestObj === 'DRAGON' ? 'high' : 'medium',
        });
        return;
      }
    }

    // Pattern 3: POST_KILL_TURRET_WASTE (14m+, enemy >= 2 dead with net >= +2 advantage, zero conversion)
    if (
      fc.endTs >= 840000 &&
      fc.allyKills >= 2 &&
      fc.allyKills - fc.enemyKills >= 2 &&
      canRecordMiss('POST_KILL_TURRET_WASTE', endSec, 110)
    ) {
      const netAdv = fc.allyKills - fc.enemyKills;
      pushMiss({
        timestampSec: endSec,
        type: 'POST_KILL_TURRET_WASTE',
        typeLabel: '수적 우위 후 포탑 턴 낭비',
        targetLabel: fc.endTs >= 1320000 ? '포탑 · 억제기' : '외곽 · 2차 포탑',
        situationEvidence: `${clock} 상대 ${fc.allyKills}명을 처치해 +${netAdv}명 수적 우위(긴 부활 타이머)를 만들었으나, 이후 75초 내 포탑·억제기 철거나 오브젝트 확보 없이 턴이 흘렀습니다.`,
        recommendedVoiceCall: `"${fc.allyKills}명 컷! 지금 정글 캠프·귀환 멈추고 가장 가까운 웨이브 같이 밀어 포탑 하나 무조건 깨고 빠지자."`,
        severity: fc.endTs >= 1320000 ? 'high' : 'medium',
      });
    }
  });

  // Pattern 2: CROSSMAP_FREE_OBJ (Enemy jungler shown on opposite map side while free Dragon/Grub/Herald alive)
  if (allyJugPid !== null && enemyJugPid !== null) {
    const maxCheckMin = Math.min(20, frames.length - 1);
    for (let min = 6; min <= maxCheckMin; min++) {
      const tsMs = min * 60000;
      const tsSec = min * 60;
      if (isParticipantDeadAt(allyJugPid, tsMs) || isParticipantDeadAt(enemyJugPid, tsMs)) continue;

      const pFrames = frames[min]?.participantFrames || {};
      const enemyJugPos = pFrames[String(enemyJugPid)]?.position;
      const allyJugPos = pFrames[String(allyJugPid)]?.position;
      if (!enemyJugPos || !allyJugPos) continue;

      const aliveObjs = getAliveObjectivesAt(tsMs);
      if (aliveObjs.length === 0) continue;

      const conv = hadAllyConversionWithin(tsMs, 80000);
      if (conv.securedObj || conv.tookBuilding) continue;

      // Avoid flagging if our team was actively losing a fight around this minute
      const allyDiedNearby = killEvents.some((ke) => {
        const kts = Number(ke.timestamp || 0);
        const vm = pIdToPart.get(ke.victimId);
        return Boolean(vm?.isAlly) && kts >= tsMs - 15000 && kts <= tsMs + 45000;
      });
      if (allyDiedNearby) continue;

      // Check free Dragon when enemy jungler is far top side
      if (
        aliveObjs.includes('DRAGON') &&
        dist(enemyJugPos.x, enemyJugPos.y, DRAGON_PIT.x, DRAGON_PIT.y) >= 6800 &&
        enemyJugPos.y >= 8800 &&
        dist(allyJugPos.x, allyJugPos.y, DRAGON_PIT.x, DRAGON_PIT.y) <= 5000
      ) {
        const nearbyAllies = allies.filter((a) => {
          if (a.participantId === allyJugPid || isParticipantDeadAt(a.participantId, tsMs)) {
            return false;
          }
          const pos = pFrames[String(a.participantId)]?.position;
          return Boolean(pos && dist(pos.x, pos.y, DRAGON_PIT.x, DRAGON_PIT.y) <= 5200);
        }).length;

        if (nearbyAllies >= 1 && canRecordMiss('CROSSMAP_FREE_OBJ', tsSec, 150)) {
          pushMiss({
            timestampSec: tsSec,
            type: 'CROSSMAP_FREE_OBJ',
            typeLabel: '상대 정글 반대편 · 프리 오브젝트',
            targetLabel: '드래곤',
            situationEvidence: `${formatClock(tsSec)} 상대 정글러가 탑·상단 쪽에 위치가 노출됐고 아군 정글과 바텀/미드 ${nearbyAllies}명이 드래곤 인근에 있었지만, 이후 80초간 프리 드래곤 시도로 이어지지 않았습니다.`,
            recommendedVoiceCall: `"상대 정글 탑 보였다! 강타 싸움 없는 공짜 용이니까 바텀 웨이브 박고 바로 용 치자."`,
            severity: 'medium',
          });
          continue;
        }
      }

      // Check free Void Grub / Rift Herald when enemy jungler is far bot side
      const topObj = aliveObjs.includes('RIFT_HERALD')
        ? 'RIFT_HERALD'
        : aliveObjs.includes('VOID_GRUB')
          ? 'VOID_GRUB'
          : null;
      if (
        topObj &&
        dist(enemyJugPos.x, enemyJugPos.y, BARON_PIT.x, BARON_PIT.y) >= 6800 &&
        enemyJugPos.y <= 5600 &&
        dist(allyJugPos.x, allyJugPos.y, BARON_PIT.x, BARON_PIT.y) <= 5000
      ) {
        const nearbyAllies = allies.filter((a) => {
          if (a.participantId === allyJugPid || isParticipantDeadAt(a.participantId, tsMs)) {
            return false;
          }
          const pos = pFrames[String(a.participantId)]?.position;
          return Boolean(pos && dist(pos.x, pos.y, BARON_PIT.x, BARON_PIT.y) <= 5200);
        }).length;

        if (nearbyAllies >= 1 && canRecordMiss('CROSSMAP_FREE_OBJ', tsSec, 150)) {
          const objLabel = OBJ_KR_LABELS[topObj];
          pushMiss({
            timestampSec: tsSec,
            type: 'CROSSMAP_FREE_OBJ',
            typeLabel: '상대 정글 반대편 · 프리 오브젝트',
            targetLabel: objLabel,
            situationEvidence: `${formatClock(tsSec)} 상대 정글러가 바텀·하단 쪽에 노출됐고 아군 정글과 탑/미드 ${nearbyAllies}명이 상단에 있었지만, 이후 80초간 프리 ${objLabel} 시도로 이어지지 않았습니다.`,
            recommendedVoiceCall: `"상대 정글 바텀 보였다! 탑·미드 주도권 얹고 강타 없이 공짜 ${objLabel} 바로 챙기자."`,
            severity: 'medium',
          });
        }
      }
    }
  }

  missedOpportunities.sort((a, b) => a.timestampSec - b.timestampSec);
  const finalMissedOpportunities = missedOpportunities.slice(0, 6);

  // Team totals for share calculations
  const teamTotalKills = Math.max(
    1,
    allies.reduce((sum, p) => sum + Number(p.kills || 0), 0)
  );
  const teamTotalGold = Math.max(
    1,
    allies.reduce((sum, p) => sum + Number(p.goldEarned || 0), 0)
  );
  const teamTotalDamage = Math.max(
    1,
    allies.reduce((sum, p) => sum + Number(p.totalDamageDealtToChampions || 0), 0)
  );
  const teamTotalTank = Math.max(
    1,
    allies.reduce((sum, p) => sum + Number(p.totalDamageTaken || 0), 0)
  );

  // Per-player metrics (5 individual pillars)
  const itemEvents = allEvents.filter((e) => e.type === 'ITEM_PURCHASED');
  const frame10 = frames[Math.min(10, frames.length - 1)]?.participantFrames || {};
  const frame15 = frames[Math.min(15, frames.length - 1)]?.participantFrames || {};

  const players: PlayerMatchMetrics[] = allies
    .map((p) => {
      const meta = pIdToPart.get(p.participantId)!;
      const oppEntry = Array.from(pIdToPart.values()).find(
        (v) => !v.isAlly && v.role === meta.role
      );
      const oppId = oppEntry?.part.participantId;

      const my10 = frame10[String(p.participantId)];
      const op10 = oppId ? frame10[String(oppId)] : null;
      const my15 = frame15[String(p.participantId)];
      const op15 = oppId ? frame15[String(oppId)] : null;

      const cs = (pf?: { minionsKilled?: number; jungleMinionsKilled?: number }) =>
        (pf?.minionsKilled || 0) + (pf?.jungleMinionsKilled || 0);

      // Trinket swap & 1st core timing
      let trinketSwapSec: number | null = null;
      let firstCoreSec: number | null = null;
      let firstCoreItemName = '1코어 아이템';

      for (const ie of itemEvents) {
        if (ie.participantId !== p.participantId) continue;
        const itemId = Number(ie.itemId);
        if (trinketSwapSec === null && (itemId === 3364 || itemId === 3363)) {
          trinketSwapSec = Math.round(Number(ie.timestamp || 0) / 1000);
        }
        if (
          firstCoreSec === null &&
          !NON_CORE_ITEMS.has(itemId) &&
          (LEGENDARY_ITEM_NAMES[itemId] || (itemId >= 3000 && Number(ie.timestamp) >= 360000))
        ) {
          firstCoreSec = Math.round(Number(ie.timestamp || 0) / 1000);
          firstCoreItemName = LEGENDARY_ITEM_NAMES[itemId] || `코어 #${itemId}`;
        }
      }

      // Gold hoarding minutes (frames after minute 5 where currentGold >= 1300)
      let goldHoardMinutes = 0;
      let peakGoldHoard: { minute: number; gold: number } | null = null;
      for (let fi = 5; fi < frames.length; fi++) {
        const pf = frames[fi]?.participantFrames?.[String(p.participantId)];
        const cg = pf ? Number(pf.currentGold || 0) : 0;
        if (cg >= 1300) {
          goldHoardMinutes += 1;
          if (!peakGoldHoard || cg > peakGoldHoard.gold) {
            peakGoldHoard = { minute: fi, gold: Math.round(cg) };
          }
        }
      }

      const goldShare = Number(((Number(p.goldEarned || 0) / teamTotalGold) * 100).toFixed(1));
      const damageShare = Number(
        ((Number(p.totalDamageDealtToChampions || 0) / teamTotalDamage) * 100).toFixed(1)
      );
      const tankShare = Number(
        ((Number(p.totalDamageTaken || 0) / teamTotalTank) * 100).toFixed(1)
      );
      const damagePerGoldRatio = Number(
        (damageShare / Math.max(1, goldShare)).toFixed(2)
      );
      const killParticipation = Math.round(
        ((Number(p.kills || 0) + Number(p.assists || 0)) / teamTotalKills) * 100
      );

      const rosterMatch = rosterByPuuid.get(p.puuid);
      const totalChampDmg = Math.max(0, Number(p.totalDamageDealtToChampions || 0));
      const rawEffDmg = effectiveDamageByPid.get(p.participantId) || 0;
      const effectiveDamage = Math.min(totalChampDmg, Math.round(rawEffDmg));
      const effectiveDamageRatio =
        totalChampDmg > 0 && rawEffDmg > 0
          ? Math.min(95, Math.round((effectiveDamage / totalChampDmg) * 100))
          : Math.min(
              85,
              Math.max(
                28,
                Math.round(34 + killParticipation * 0.42 + (damagePerGoldRatio - 0.9) * 14)
              )
            );
      const valueDeaths = valueDeathByPid.get(p.participantId) || 0;
      const costlyDeaths = costlyDeathByPid.get(p.participantId) || 0;

      // 4 New Core Real-Match Metric Groups
      const damageDealtToObjectives = Math.round(Number(p.damageDealtToObjectives || 0));
      const damageDealtToTurrets = Math.round(Number(p.damageDealtToTurrets || 0));
      const timeCCingOthers = Math.round(Number(p.timeCCingOthers || 0));
      const damageSelfMitigated = Math.round(Number(p.damageSelfMitigated || 0));
      const totalCsAll = Number(p.totalMinionsKilled || 0) + Number(p.neutralMinionsKilled || 0);
      const cspm = Number((totalCsAll / durationMin).toFixed(1));
      const gpm = Math.round(Number(p.goldEarned || 0) / durationMin);
      const soloKillsTimeline = killEvents.filter((ke) => {
        const assists: number[] = ke.assistingParticipantIds || [];
        return ke.killerId === p.participantId && assists.length === 0;
      }).length;
      const soloKills =
        typeof p.challenges?.soloKills === 'number'
          ? Number(p.challenges.soloKills)
          : soloKillsTimeline;
      const firstBloodInvolved = Boolean(p.firstBloodKill || p.firstBloodAssist);

      // Estimate Teamfight Survival Rate from teamfight-sized kill clusters (12m+)
      const midLateKills = killEvents.filter((ke) => Number(ke.timestamp || 0) >= 720000);
      const visitedTf = new Set<number>();
      let tfParticipated = 0;
      let tfSurvived = 0;
      midLateKills.forEach((ke, ki) => {
        if (visitedTf.has(ki)) return;
        const cluster = [ke];
        visitedTf.add(ki);
        for (let kj = ki + 1; kj < midLateKills.length; kj++) {
          if (visitedTf.has(kj)) continue;
          const other = midLateKills[kj];
          if (
            Math.abs(other.timestamp - ke.timestamp) <= 20000 &&
            ke.position &&
            other.position &&
            dist(ke.position.x, ke.position.y, other.position.x, other.position.y) <= 4200
          ) {
            cluster.push(other);
            visitedTf.add(kj);
          }
        }
        const involvedPids = new Set<number>();
        let diedInTf = false;
        cluster.forEach((ev) => {
          if (ev.killerId) involvedPids.add(ev.killerId);
          if (ev.victimId) involvedPids.add(ev.victimId);
          (ev.assistingParticipantIds || []).forEach((aid: number) => involvedPids.add(aid));
          if (ev.victimId === p.participantId) diedInTf = true;
        });
        if (involvedPids.size >= 4 && involvedPids.has(p.participantId)) {
          tfParticipated += 1;
          if (!diedInTf) tfSurvived += 1;
        }
      });
      const teamfightSurvivalRate =
        tfParticipated > 0
          ? Math.round((tfSurvived / tfParticipated) * 100)
          : Math.max(
              15,
              Math.min(95, Math.round(82 - Number(p.deaths || 0) * 8 + (win ? 8 : -4)))
            );

      return {
        memberKey: rosterMatch?.memberKey ?? null,
        isSquadMember: Boolean(rosterMatch),
        role: meta.role,
        displayName:
          rosterMatch?.displayName || p.riotIdGameName || ROLE_LABELS[meta.role],
        gameName: rosterMatch?.gameName || p.riotIdGameName || '',
        tagLine: rosterMatch?.tagLine || p.riotIdTagline || 'KR1',
        championName: p.championName || 'Unknown',
        kills: Number(p.kills || 0),
        deaths: Number(p.deaths || 0),
        assists: Number(p.assists || 0),
        win,
        csDiff10: my10 && op10 ? cs(my10) - cs(op10) : 0,
        csDiff15: my15 && op15 ? cs(my15) - cs(op15) : 0,
        goldDiff10: my10 && op10 ? Math.round((my10.totalGold || 0) - (op10.totalGold || 0)) : 0,
        goldDiff15: my15 && op15 ? Math.round((my15.totalGold || 0) - (op15.totalGold || 0)) : 0,
        xpDiff10: my10 && op10 ? Math.round((my10.xp || 0) - (op10.xp || 0)) : 0,
        xpDiff15: my15 && op15 ? Math.round((my15.xp || 0) - (op15.xp || 0)) : 0,
        turretPlates: Number(p.challenges?.turretPlatesTaken || 0),
        controlWardsBought: Number(p.visionWardsBoughtInGame || 0),
        wardsPlaced: Number(p.wardsPlaced || 0),
        wardsKilled: Number(p.wardsKilled || 0),
        visionScore: Number(p.visionScore || 0),
        vspm: Number((Number(p.visionScore || 0) / durationMin).toFixed(2)),
        trinketSwapSec,
        isolatedDeaths: isolatedByPid.get(p.participantId) || 0,
        preObjectiveDeaths: preObjByPid.get(p.participantId) || 0,
        totalDeaths: Number(p.deaths || 0),
        firstCoreItemName,
        firstCoreSec,
        goldHoardMinutes,
        goldShare,
        damageShare,
        tankShare,
        damagePerGoldRatio,
        killParticipation,
        valueDeaths,
        costlyDeaths,
        effectiveDamage,
        totalChampionDamage: totalChampDmg,
        effectiveDamageRatio,
        damageDealtToObjectives,
        damageDealtToTurrets,
        timeCCingOthers,
        damageSelfMitigated,
        teamfightSurvivalRate,
        cspm,
        gpm,
        soloKills,
        firstBloodInvolved,
        peakGoldHoard,
        effectiveHealAndShielding: Math.round(
          Number(
            p.challenges?.effectiveHealAndShielding ??
              Number(p.totalHealsOnTeammates || 0) +
                Number(p.totalDamageShieldedOnTeammates || 0)
          )
        ),
        saveAllyFromDeath: Number(p.challenges?.saveAllyFromDeath || 0),
        immobilizeAndKillWithAlly: Number(p.challenges?.immobilizeAndKillWithAlly || 0),
        pickKillWithAlly: Number(p.challenges?.pickKillWithAlly || 0),
        damageTakenOnTeamPercentage:
          typeof p.challenges?.damageTakenOnTeamPercentage === 'number'
            ? Number((p.challenges.damageTakenOnTeamPercentage * 100).toFixed(1))
            : tankShare,
        jungleCsBefore10Minutes: Math.round(
          Number(p.challenges?.jungleCsBefore10Minutes || 0)
        ),
        scuttleCrabKills: Number(p.challenges?.scuttleCrabKills || 0),
        soloTurretsLategame: Number(p.challenges?.soloTurretsLategame || 0),
        skillshotsHit:
          typeof p.challenges?.skillshotsHit === 'number'
            ? Math.round(p.challenges.skillshotsHit)
            : undefined,
        skillshotsDodged:
          typeof p.challenges?.skillshotsDodged === 'number'
            ? Math.round(p.challenges.skillshotsDodged)
            : undefined,
        visionScoreAdvantageLaneOpponent:
          typeof p.challenges?.visionScoreAdvantageLaneOpponent === 'number'
            ? Number((p.challenges.visionScoreAdvantageLaneOpponent * 100).toFixed(1))
            : undefined,
        outnumberedKills:
          typeof p.challenges?.outnumberedKills === 'number'
            ? Math.round(p.challenges.outnumberedKills)
            : undefined,
        turretPlatesTaken:
          typeof p.challenges?.turretPlatesTaken === 'number'
            ? Math.round(p.challenges.turretPlatesTaken)
            : undefined,
        wardTakedownsBefore20M:
          typeof p.challenges?.wardTakedownsBefore20M === 'number'
            ? Math.round(p.challenges.wardTakedownsBefore20M)
            : undefined,
      };
    })
    .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));

  const enemyTeamTotalKills = Math.max(
    1,
    enemies.reduce((sum, p) => sum + Number(p.kills || 0), 0)
  );
  const enemyTeamTotalGold = Math.max(
    1,
    enemies.reduce((sum, p) => sum + Number(p.goldEarned || 0), 0)
  );
  const enemyTeamTotalDamage = Math.max(
    1,
    enemies.reduce((sum, p) => sum + Number(p.totalDamageDealtToChampions || 0), 0)
  );

  const enemySlots: EnemyPlayerSlot[] = enemies
    .map((p) => {
      const meta = pIdToPart.get(p.participantId);
      const role: Role = meta?.role || 'MID';
      const kills = Number(p.kills || 0);
      const deaths = Number(p.deaths || 0);
      const assists = Number(p.assists || 0);
      const visionScore = Number(p.visionScore || 0);
      const totalCs =
        Number(p.totalMinionsKilled || 0) + Number(p.neutralMinionsKilled || 0);
      const goldEarned = Math.max(1, Number(p.goldEarned || 0));
      const damageToChampions = Number(p.totalDamageDealtToChampions || 0);
      const eGoldShare = Number(((goldEarned / enemyTeamTotalGold) * 100).toFixed(1));
      const eDmgShare = Number(((damageToChampions / enemyTeamTotalDamage) * 100).toFixed(1));
      return {
        role,
        championName: p.championName || 'Unknown',
        kills,
        deaths,
        assists,
        visionScore,
        vspm: Number((visionScore / durationMin).toFixed(2)),
        wardsPlaced: Number(p.wardsPlaced || 0),
        wardsKilled: Number(p.wardsKilled || 0),
        controlWardsBought: Number(p.visionWardsBoughtInGame || 0),
        cspm: Number((totalCs / durationMin).toFixed(1)),
        goldEarned,
        gpm: Math.round(goldEarned / durationMin),
        damageToChampions,
        dpm: Math.round(damageToChampions / durationMin),
        damageShare: Math.round(eDmgShare),
        damagePerGoldRatio: Number((eDmgShare / Math.max(1, eGoldShare)).toFixed(2)),
        damageDealtToObjectives: Number(p.damageDealtToObjectives || 0),
        damageDealtToTurrets: Number(p.damageDealtToTurrets || 0),
        timeCCingOthers: Math.round(Number(p.timeCCingOthers || 0)),
        damageSelfMitigated: Number(p.damageSelfMitigated || 0),
        killParticipation: Math.min(
          100,
          Math.round(((kills + assists) / enemyTeamTotalKills) * 100)
        ),
      };
    })
    .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));

  const queueId = Number(info.queueId || 440);
  const bans = extractBansFromDetail(detail, championIdMap);
  return {
    matchId: detail.metadata.matchId,
    queueId,
    queueLabel: QUEUE_LABELS[queueId] || `큐 #${queueId}`,
    gameVersion: typeof info.gameVersion === 'string' ? info.gameVersion : undefined,
    gameCreation: Number(info.gameCreation || Date.now()),
    gameDurationSec: durationSec,
    win,
    ourTeamId,
    matchedRosterCount,
    compTag: inferCompTag(players.map((p) => p.championName)),
    players,
    enemies: enemySlots,
    bans,
    deathEvents,
    objectiveWindows,
    earlySkirmishes,
    goldTimeline,
    goldDiff15,
    throwPoint,
    missedOpportunities: finalMissedOpportunities,
    note: '',
    source: 'riot',
  };
}
