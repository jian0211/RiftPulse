import { ROLE_LABELS, ROLES } from '../../types/analytics';
import type { AnalyzedMatch, Role, RosterMember } from '../../types/analytics';
import type { RichStoryBeat } from '../storyBeats';
import { formatClock } from './visionAnalyzer';
import type {
  RiotMatchTimelineRaw,
  VisionAnalysisDataset,
  VisionAntiPatternId,
  VisionDeathEvent,
  VisionIntentId,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionSide,
} from './visionTypes';
import {
  distance2D,
  isInRiverCorridor,
  PIT_CENTERS,
  VISION_INTENT_GUIDES,
} from './visionZones';

export type PlaybackZone = 'cause_window' | 'event_focus' | 'free_scrub';

export interface ChapterT30Snapshot {
  rewindSec: number;
  activeAllyCoreWards: number;
  activeEnemyCoreWards: number;
  borderWards: number;
  darknessActions: number;
  previewWards: number;
  hasRecommendedVision: boolean;
  antiPatternsInWindow: VisionAntiPatternId[];
  nearestAllyDistance: number | null;
  nearestAllyLabel: string;
  verdictStatus: 'good' | 'warn' | 'bad' | 'early';
  verdictHeadline: string;
  verdictDetail: string;
}

export interface StoryChapterBinding {
  beat: RichStoryBeat;
  index: number;
  afterPhaseShift: boolean;
  rewindSec: number;
  causeWindowStartSec: number;
  windowEndSec: number;
  recommendedIntent: VisionIntentId | null;
  recommendedIntentLabel: string;
  recommendedIntentShortReason: string;
  linkedDeath: VisionDeathEvent | null;
  linkedObjective: VisionObjectiveEvent | null;
  t30: ChapterT30Snapshot;
}

export interface TimelinePlaybackContext {
  isAfterPhaseShift: boolean;
  activeChapter: StoryChapterBinding | null;
  playbackZone: PlaybackZone;
  secondsUntilChapterEvent: number | null;
  prevChapter: StoryChapterBinding | null;
  nextChapter: StoryChapterBinding | null;
  autoActiveIntents: Set<VisionIntentId>;
  autoIntentReason: string;
}

const ANTI_PATTERN_LABELS: Record<VisionAntiPatternId, string> = {
  late_aftermath: '뒷북 와딩',
  solo_no_turn: '턴 없는 단독 작업',
  pit_inside: '둥지 안쪽 와딩',
};

export function getAntiPatternKoreanLabel(id: VisionAntiPatternId): string {
  return ANTI_PATTERN_LABELS[id];
}

export function getIntentKoreanLabel(intent: VisionIntentId | null): string {
  if (!intent) return '초반 점 시야 (라인전)';
  const found = VISION_INTENT_GUIDES.find((g) => g.id === intent);
  return found ? found.title : intent;
}

interface EarlyPidStats {
  pid: number;
  avgX: number;
  avgY: number;
  sampleCount: number;
  maxMinions: number;
  maxJungle: number;
}

function extractEarlyStatsByPid(rawTimeline?: RiotMatchTimelineRaw | null): Map<number, EarlyPidStats> {
  const map = new Map<number, EarlyPidStats>();
  const frames = rawTimeline?.info?.frames || [];
  for (let pid = 1; pid <= 10; pid += 1) {
    map.set(pid, { pid, avgX: 7400, avgY: 7400, sampleCount: 0, maxMinions: 0, maxJungle: 0 });
  }

  for (const f of frames) {
    const tSec = Math.round(Number(f.timestamp || 0) / 1000);
    if (tSec < 120 || tSec > 540) continue; // Minutes 2..9 laning phase
    const pFrames = f.participantFrames || {};
    for (const [k, pf] of Object.entries(pFrames)) {
      const pid = Number(pf?.participantId ?? k);
      if (pid < 1 || pid > 10) continue;
      const st = map.get(pid);
      if (!st) continue;
      if (pf.position && (pf.position.x > 0 || pf.position.y > 0)) {
        st.avgX = (st.avgX * st.sampleCount + pf.position.x) / (st.sampleCount + 1);
        st.avgY = (st.avgY * st.sampleCount + pf.position.y) / (st.sampleCount + 1);
        st.sampleCount += 1;
      }
      st.maxMinions = Math.max(st.maxMinions, Number(pf.minionsKilled || 0));
      st.maxJungle = Math.max(st.maxJungle, Number(pf.jungleMinionsKilled || 0));
    }
  }
  return map;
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

  // Check if we actually have early coordinate/CS signals
  const hasSignals = unassignedPids.some((pid) => {
    const s = earlyStats.get(pid);
    return s && (s.sampleCount > 0 || s.maxMinions > 0 || s.maxJungle > 0);
  });

  if (!hasSignals) {
    unassignedPids.forEach((pid, idx) => {
      if (remainingRoles[idx]) result.set(pid, remainingRoles[idx]);
    });
    return result;
  }

  const workingPids = [...unassignedPids];
  const workingRoles = [...remainingRoles];

  // 1. Identify JUG by highest jungleMinionsKilled
  if (workingRoles.includes('JUG')) {
    const bestJug = [...workingPids].sort(
      (a, b) => (earlyStats.get(b)?.maxJungle ?? 0) - (earlyStats.get(a)?.maxJungle ?? 0)
    )[0];
    if (bestJug !== undefined && (earlyStats.get(bestJug)?.maxJungle ?? 0) >= 8) {
      result.set(bestJug, 'JUG');
      workingPids.splice(workingPids.indexOf(bestJug), 1);
      workingRoles.splice(workingRoles.indexOf('JUG'), 1);
    }
  }

  // 2. Identify TOP (closest to top-left corner x=2400, y=12500)
  if (workingRoles.includes('TOP') && workingPids.length > 0) {
    const bestTop = [...workingPids].sort((a, b) => {
      const sa = earlyStats.get(a)!;
      const sb = earlyStats.get(b)!;
      return (
        distance2D({ x: sa.avgX, y: sa.avgY }, { x: 2400, y: 12500 }) -
        distance2D({ x: sb.avgX, y: sb.avgY }, { x: 2400, y: 12500 })
      );
    })[0];
    result.set(bestTop, 'TOP');
    workingPids.splice(workingPids.indexOf(bestTop), 1);
    workingRoles.splice(workingRoles.indexOf('TOP'), 1);
  }

  // 3. Identify MID (closest to center x=7400, y=7400)
  if (workingRoles.includes('MID') && workingPids.length > 0) {
    const bestMid = [...workingPids].sort((a, b) => {
      const sa = earlyStats.get(a)!;
      const sb = earlyStats.get(b)!;
      return (
        distance2D({ x: sa.avgX, y: sa.avgY }, { x: 7400, y: 7400 }) -
        distance2D({ x: sb.avgX, y: sb.avgY }, { x: 7400, y: 7400 })
      );
    })[0];
    result.set(bestMid, 'MID');
    workingPids.splice(workingPids.indexOf(bestMid), 1);
    workingRoles.splice(workingRoles.indexOf('MID'), 1);
  }

  // 4. Separate ADC vs SUP by lane minionsKilled (higher CS -> ADC, lower -> SUP)
  if (workingRoles.includes('ADC') && workingRoles.includes('SUP') && workingPids.length >= 2) {
    const byCs = [...workingPids].sort(
      (a, b) => (earlyStats.get(b)?.maxMinions ?? 0) - (earlyStats.get(a)?.maxMinions ?? 0)
    );
    const adcPid = byCs[0];
    const supPid = byCs[byCs.length - 1];
    result.set(adcPid, 'ADC');
    result.set(supPid, 'SUP');
    workingPids.splice(workingPids.indexOf(adcPid), 1);
    workingPids.splice(workingPids.indexOf(supPid), 1);
    workingRoles.splice(workingRoles.indexOf('ADC'), 1);
    workingRoles.splice(workingRoles.indexOf('SUP'), 1);
  }

  // 5. Assign any leftover slots deterministically
  workingPids.forEach((pid, idx) => {
    if (workingRoles[idx]) result.set(pid, workingRoles[idx]);
  });

  return result;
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

  // Build puuid -> participantId map from Riot Match-V5 timeline
  const puuidByPid = new Map<number, string>();
  if (rawTimeline?.info?.participants && rawTimeline.info.participants.length > 0) {
    rawTimeline.info.participants.forEach((p, idx) => {
      const pid = Number(p.participantId ?? idx + 1);
      if (pid >= 1 && pid <= 10 && p.puuid) puuidByPid.set(pid, p.puuid);
    });
  } else if (rawTimeline?.metadata?.participants && rawTimeline.metadata.participants.length >= 10) {
    rawTimeline.metadata.participants.slice(0, 10).forEach((puuid, idx) => {
      if (puuid) puuidByPid.set(idx + 1, puuid);
    });
  }

  // Exact PUUID match for our squad roster members
  const preAssignedAllyRoles = new Map<number, Role>();
  if (roster && roster.length > 0 && puuidByPid.size > 0) {
    const memberByPuuid = new Map<string, RosterMember>();
    roster.forEach((m) => {
      if (m.puuid) memberByPuuid.set(m.puuid, m);
    });
    for (const pid of allyPids) {
      const puuid = puuidByPid.get(pid);
      if (!puuid) continue;
      const member = memberByPuuid.get(puuid);
      if (!member) continue;
      const player = match.players.find((p) => p.memberKey === member.memberKey);
      if (player) {
        preAssignedAllyRoles.set(pid, player.role);
      }
    }
  }

  const earlyStats = extractEarlyStatsByPid(rawTimeline);
  const allyRoleByPid = assignTeamPidsToRoles(allyPids, preAssignedAllyRoles, earlyStats);
  const enemyRoleByPid = assignTeamPidsToRoles(enemyPids, new Map(), earlyStats);

  const list: VisionParticipantMeta[] = [];

  for (const pid of allyPids) {
    const role = allyRoleByPid.get(pid) ?? ROLES[(pid - 1) % 5];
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
    const role = enemyRoleByPid.get(pid) ?? ROLES[(pid - 1) % 5];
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

function isNearMajorPit(x: number, y: number, radius = 3200): boolean {
  const distBaron = distance2D({ x, y }, PIT_CENTERS.BARON_NASHOR);
  const distDragon = distance2D({ x, y }, PIT_CENTERS.DRAGON);
  return distBaron <= radius || distDragon <= radius;
}

function resolveRecommendedIntentForBeat(
  beat: RichStoryBeat,
  afterPhaseShift: boolean,
  linkedObjective: VisionObjectiveEvent | null,
  linkedDeath: VisionDeathEvent | null
): { intent: VisionIntentId | null; reason: string } {
  if (!afterPhaseShift) {
    return {
      intent: null,
      reason: '15분 전환점 이전은 갱킹 방어용 점 시야 단계로, 3대 의도 구역을 숨깁니다.',
    };
  }

  if (beat.kind === 'objective' || linkedObjective) {
    if (
      linkedObjective &&
      linkedObjective.hasPreviewCoverage &&
      linkedObjective.darknessActionsInSetup === 0
    ) {
      return {
        intent: 'darkness',
        reason: '예고편 시야는 확보되었으나 강가·부쉬 적 시야 지우기(어둠 시야)가 보강 포인트입니다.',
      };
    }
    return {
      intent: 'preview',
      reason: '오브젝트 60~45초 전 상대 접근 골목길에 미리 깔아두는 예고편 시야가 핵심입니다.',
    };
  }

  // Death beat after Phase Shift
  if (linkedDeath?.nearObjectiveType || isNearMajorPit(beat.x, beat.y, 2600)) {
    if (isInRiverCorridor({ x: beat.x, y: beat.y })) {
      return {
        intent: 'darkness',
        reason: '오브젝트 인근 강가 교전으로, 적 시야 제거와 매복 통제(어둠 시야)가 핵심입니다.',
      };
    }
    return {
      intent: 'preview',
      reason: '오브젝트 진입 동선 사고로, 상대 진입 골목길 CCTV(예고편 시야)가 필요합니다.',
    };
  }

  return {
    intent: 'border',
    reason: '사이드·정글 운영 중 고립 사고를 막기 위한 미드 강가·정글 입구 국경선 시야가 핵심입니다.',
  };
}

/**
 * Binds curated RichStoryBeats to the unified VisionAnalysisDataset on a shared 0:00 -> END timeline.
 * Each post-Phase-Shift chapter receives:
 * - A single context-matched Vision Intent lens (Principle 2)
 * - A T-30s cause-window snapshot for natural cause->effect playback & 1-click rewind (Principle 3)
 */
export function buildStoryChapterBindings(
  beats: RichStoryBeat[],
  dataset: VisionAnalysisDataset
): StoryChapterBinding[] {
  const phaseShiftSec = dataset.phaseShift.timestampSec;
  const allyDeaths = dataset.deaths.filter((d) => d.isAllyDeath);

  return beats.map((beat, index) => {
    const afterPhaseShift = beat.timestampSec >= phaseShiftSec;
    const rewindSec = Math.max(0, beat.timestampSec - 30);
    const causeWindowStartSec = rewindSec;
    const windowEndSec = Math.min(dataset.sourceMeta.durationSec, beat.timestampSec + 15);

    const linkedDeath =
      beat.kind === 'death'
        ? allyDeaths.reduce<VisionDeathEvent | null>((best, d) => {
            const diff = Math.abs(d.timestampSec - beat.timestampSec);
            if (diff > 15) return best;
            if (!best) return d;
            return diff < Math.abs(best.timestampSec - beat.timestampSec) ? d : best;
          }, null)
        : null;

    const linkedObjective =
      beat.kind === 'objective'
        ? dataset.objectives.reduce<VisionObjectiveEvent | null>((best, o) => {
            const diff = Math.abs(o.timestampSec - beat.timestampSec);
            if (diff > 20) return best;
            if (!best) return o;
            return diff < Math.abs(best.timestampSec - beat.timestampSec) ? o : best;
          }, null)
        : null;

    const { intent: recommendedIntent, reason: recommendedIntentShortReason } =
      resolveRecommendedIntentForBeat(beat, afterPhaseShift, linkedObjective, linkedDeath);

    // Evaluate T-30s vision state directly from unified dataset
    const activeAtT30 = dataset.wards.filter(
      (w) => w.category === 'core' && w.placedSec <= rewindSec && rewindSec < w.endSec
    );
    const allyAtT30 = activeAtT30.filter((w) => w.isAlly);
    const enemyAtT30 = activeAtT30.filter((w) => !w.isAlly);

    const borderWards = allyAtT30.filter((w) => w.classifiedIntent === 'border').length;
    const previewWards = allyAtT30.filter((w) => w.classifiedIntent === 'preview').length;
    const darknessWards = allyAtT30.filter((w) => w.classifiedIntent === 'darkness').length;
    const darknessClears = dataset.wardKills.filter(
      (k) =>
        k.isAllyKill &&
        k.inDarknessZone &&
        k.timestampSec >= Math.max(0, beat.timestampSec - 60) &&
        k.timestampSec <= beat.timestampSec
    ).length;
    const darknessActions = darknessWards + darknessClears;

    // Collect anti-patterns detected in [T-60s, T+10s]
    const antiSet = new Set<VisionAntiPatternId>();
    dataset.wards.forEach((w) => {
      if (
        w.isAlly &&
        w.placedSec >= Math.max(0, beat.timestampSec - 60) &&
        w.placedSec <= beat.timestampSec + 10
      ) {
        w.antiPatterns.forEach((ap) => antiSet.add(ap));
      }
    });
    const antiPatternsInWindow = Array.from(antiSet);

    const hasRecommendedVision =
      recommendedIntent === 'border'
        ? borderWards > 0
        : recommendedIntent === 'darkness'
          ? darknessActions > 0
          : recommendedIntent === 'preview'
            ? previewWards > 0 || Boolean(linkedObjective?.hasPreviewCoverage)
            : allyAtT30.length > 0;

    const nearestAllyDistance = linkedDeath?.rewind.nearestAllyDistance ?? null;
    const nearestAllyLabel = linkedDeath?.rewind.nearestAllyLabel ?? '';

    let verdictStatus: ChapterT30Snapshot['verdictStatus'] = 'early';
    let verdictHeadline = '';
    let verdictDetail = '';

    if (!afterPhaseShift) {
      verdictStatus = 'early';
      verdictHeadline = `전환점(${formatClock(phaseShiftSec)}) 이전 · 초반 점 시야 단계`;
      verdictDetail = `T-30s(${formatClock(rewindSec)}) 시점 아군 활성 와드 ${allyAtT30.length}개 vs 상대 ${enemyAtT30.length}개. 15분 전환점 전에는 라인전 갱킹 방어와 첫 오브젝트 합류 타이밍에 집중합니다.`;
    } else if (recommendedIntent === 'border') {
      if (borderWards === 0 || antiPatternsInWindow.includes('solo_no_turn')) {
        verdictStatus = 'bad';
        verdictHeadline = '국경선 시야 0개 · 시야 허가증 없이 전진';
        verdictDetail =
          linkedDeath?.rewind.coachingDiagnosis ||
          `사건 30초 전(${formatClock(rewindSec)}) 국경선 구역 아군 와드가 0개였습니다. 미드 웨이브 선푸시 후 강가·정글 입구 경계선 시야를 먼저 확보해야 했습니다.`;
      } else {
        verdictStatus = 'good';
        verdictHeadline = `국경선 시야 ${borderWards}개 유지 중`;
        verdictDetail = `T-30s(${formatClock(rewindSec)}) 시점 국경선 와드 ${borderWards}개가 작동 중이었습니다. 시야 자체보다 교전 합류 거리와 포지션 각도가 핵심 변수였습니다.`;
      }
    } else if (recommendedIntent === 'preview') {
      if (antiPatternsInWindow.includes('pit_inside') || !hasRecommendedVision) {
        verdictStatus = 'bad';
        verdictHeadline = antiPatternsInWindow.includes('pit_inside')
          ? '예고편 시야 누락 · 둥지 안쪽 와딩 탐지'
          : '오브젝트 예고편 시야 부재';
        verdictDetail =
          linkedObjective?.coachingNote ||
          `사건 30초 전(${formatClock(rewindSec)}) 상대 진입 골목길(예고편 구역) 와드가 ${previewWards}개였습니다. 둥지 코앞이 아닌 45~60초 전 길목 CCTV가 필요했습니다.`;
      } else {
        verdictStatus = 'good';
        verdictHeadline = `예고편 시야 선점 (${Math.max(previewWards, linkedObjective?.previewWardsInSetup ?? 0)}개)`;
        verdictDetail =
          linkedObjective?.coachingNote ||
          `T-30s(${formatClock(rewindSec)}) 시점에 상대 진입로 예고편 와드가 미리 깔려 있어 한타 구도를 먼저 읽을 수 있었습니다.`;
      }
    } else {
      // darkness
      if (darknessActions === 0) {
        verdictStatus = 'warn';
        verdictHeadline = '어둠 시야 작업 부족 · 상대 시야 제거 미흡';
        verdictDetail = `직전 60초 강가·부쉬 구역의 적 와드 제거 및 제어 와드 점유가 0회였습니다. 렌즈와 제어 와드로 상대의 페이스체크를 유도하는 어둠 시야가 부족했습니다.`;
      } else {
        verdictStatus = 'good';
        verdictHeadline = `어둠 시야 확보 (${darknessActions}회 지우기/제어)`;
        verdictDetail = `직전 60초 강가·부쉬 시야 지우기/제어 와드 ${darknessActions}회로 상대의 진입 시야를 잘 차단했습니다.`;
      }
    }

    return {
      beat,
      index,
      afterPhaseShift,
      rewindSec,
      causeWindowStartSec,
      windowEndSec,
      recommendedIntent,
      recommendedIntentLabel: getIntentKoreanLabel(recommendedIntent),
      recommendedIntentShortReason,
      linkedDeath,
      linkedObjective,
      t30: {
        rewindSec,
        activeAllyCoreWards: allyAtT30.length,
        activeEnemyCoreWards: enemyAtT30.length,
        borderWards,
        darknessActions,
        previewWards,
        hasRecommendedVision,
        antiPatternsInWindow,
        nearestAllyDistance,
        nearestAllyLabel,
        verdictStatus,
        verdictHeadline,
        verdictDetail,
      },
    };
  });
}

/**
 * Resolves the exact chapter, cause-window banner state, and auto-matched single Vision Intent zone
 * at any continuous second along 0:00 -> END.
 */
export function resolveTimelinePlaybackContext(
  chapters: StoryChapterBinding[],
  dataset: VisionAnalysisDataset,
  currentTimeSec: number
): TimelinePlaybackContext {
  const isAfterPhaseShift = currentTimeSec >= dataset.phaseShift.timestampSec;

  // Find active chapter whose [causeWindowStartSec, windowEndSec] contains currentTimeSec
  const matching = chapters.filter(
    (ch) => currentTimeSec >= ch.causeWindowStartSec && currentTimeSec <= ch.windowEndSec
  );

  let activeChapter: StoryChapterBinding | null = null;
  if (matching.length === 1) {
    activeChapter = matching[0];
  } else if (matching.length > 1) {
    // Prefer the chapter whose event timestamp is closest to currentTimeSec
    activeChapter = matching.reduce((best, cur) =>
      Math.abs(cur.beat.timestampSec - currentTimeSec) <
      Math.abs(best.beat.timestampSec - currentTimeSec)
        ? cur
        : best
    );
  }

  let playbackZone: PlaybackZone = 'free_scrub';
  let secondsUntilChapterEvent: number | null = null;

  if (activeChapter) {
    const diff = activeChapter.beat.timestampSec - currentTimeSec;
    if (diff > 4) {
      playbackZone = 'cause_window';
      secondsUntilChapterEvent = Math.round(diff);
    } else {
      playbackZone = 'event_focus';
      secondsUntilChapterEvent = Math.round(diff);
    }
  }

  const prevChapter =
    [...chapters].reverse().find((ch) => ch.beat.timestampSec < currentTimeSec - 2) || null;
  const nextChapter =
    chapters.find((ch) => ch.beat.timestampSec > currentTimeSec + 2) || null;

  // Principle 2: Phase-Gated + Single Contextual Zone Auto-Lighting
  const autoActiveIntents = new Set<VisionIntentId>();
  let autoIntentReason = '전환점 이전 (초반 점 시야 단계 · 구역 숨김)';

  if (isAfterPhaseShift) {
    if (activeChapter?.recommendedIntent) {
      autoActiveIntents.add(activeChapter.recommendedIntent);
      autoIntentReason = `${activeChapter.beat.clock} ${activeChapter.beat.title} → ${activeChapter.recommendedIntentLabel} 자동 점등`;
    } else {
      // Check if we are in an objective setup window (T-65s ~ T+10s)
      const nearObj = dataset.objectives.find(
        (o) =>
          o.afterPhaseShift &&
          currentTimeSec >= o.setupStartSec - 5 &&
          currentTimeSec <= o.timestampSec + 10
      );
      if (nearObj) {
        autoActiveIntents.add('preview');
        autoIntentReason = `${nearObj.label} 셋업 구간 → 예고편 시야 자동 점등`;
      } else {
        autoActiveIntents.add('border');
        autoIntentReason = '15분 이후 일반 운영 구간 → 국경선 시야 자동 점등';
      }
    }
  }

  return {
    isAfterPhaseShift,
    activeChapter,
    playbackZone,
    secondsUntilChapterEvent,
    prevChapter,
    nextChapter,
    autoActiveIntents,
    autoIntentReason,
  };
}

/**
 * Formats a concise 3-Vision-Intent + Anti-Pattern diagnostic snippet for Gemini AI storytelling prompts
 * so the AI Coach uses the exact same Vision Intent vocabulary shown on the unified map.
 */
export function formatChapterVisionContextForAiPrompt(
  chapter: StoryChapterBinding,
  dataset: VisionAnalysisDataset
): string {
  const phaseStr = chapter.afterPhaseShift
    ? `15분 전환점(${formatClock(dataset.phaseShift.timestampSec)}, ${dataset.phaseShift.triggerLabel}) 이후 운영 단계`
    : `15분 전환점(${formatClock(dataset.phaseShift.timestampSec)}) 이전 초반 라인전 단계`;

  const antiStr =
    chapter.t30.antiPatternsInWindow.length > 0
      ? chapter.t30.antiPatternsInWindow.map(getAntiPatternKoreanLabel).join(', ')
      : '탐지된 안티패턴 없음';

  const lines = [
    `- [시야 의도 페이즈]: ${phaseStr} | 권장 시야 의도: ${chapter.recommendedIntentLabel}`,
    `- [T-30s(${formatClock(chapter.t30.rewindSec)}) 시야 스냅샷]: 아군 핵심 와드 ${chapter.t30.activeAllyCoreWards}개 (국경선 ${chapter.t30.borderWards} · 예고편 ${chapter.t30.previewWards} · 어둠작업 ${chapter.t30.darknessActions}) vs 상대 ${chapter.t30.activeEnemyCoreWards}개`,
    `- [시야 의도 판정]: ${chapter.t30.verdictHeadline} — ${chapter.t30.verdictDetail}`,
    `- [의도 없는 와딩 탐지]: ${antiStr}`,
  ];
  return lines.join('\n');
}
