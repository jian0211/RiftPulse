import { analyzeVisionDeaths } from './analyzeVisionDeaths.ts';
import { buildParticipantTracksAndDeaths } from './buildParticipantTracks.ts';
import {
  buildVisionKeyMoments,
  buildVisionRoleActions,
  buildVisionTimelineFeed,
} from './buildVisionFeedAndActions.ts';
import { detectVisionAntiPatterns } from './detectVisionAntiPatterns.ts';
import { evaluateVisionObjectives } from './evaluateVisionObjectives.ts';
import {
  extractFramesAndEvents,
  extractRawObjectives,
  extractTurretEvents,
} from './extractTimelineFrames.ts';
import { type IntentZoneSets, parseWardsAndKills } from './parseVisionWards.ts';
import { resolveTrackPositionAt } from './participantTracks.ts';
import {
  buildPhaseShiftInfo,
  computeVisionIntentScoresAndBlindSpots,
} from './scoreVisionIntents.ts';
import type { VisionParticipantMeta, VisionSide, VisionWardRecord } from './visionCoreTypes.ts';
import type {
  ParseVisionOptions,
  RiotMatchTimelineRaw,
  VisionAnalysisDataset,
} from './visionDatasetTypes.ts';
import { buildDefaultParticipants, formatClock } from './visionPrimitives.ts';
import { getIntentZonesForSide } from './visionZones.ts';

export function parseRiotTimelineToVisionDataset(
  raw: RiotMatchTimelineRaw,
  options: ParseVisionOptions = {}
): VisionAnalysisDataset {
  const rawFrames = raw?.info?.frames;
  if (!Array.isArray(rawFrames) || rawFrames.length < 2) {
    throw new Error(
      '유효한 Riot Match-V5 Timeline JSON이 아닙니다. info.frames 배열(최소 2프레임 이상)이 필요합니다.'
    );
  }

  const perspectiveSide: VisionSide = options.perspectiveSide ?? 'BLUE';
  const participants = buildDefaultParticipants(options.participantsMeta ?? raw._participantsMeta);
  const participantMap = new Map<number, VisionParticipantMeta>();
  for (const p of participants) participantMap.set(p.participantId, p);

  const getTeamOfPid = (pid: number): VisionSide =>
    participantMap.get(pid)?.team ?? (pid <= 5 ? 'BLUE' : 'RED');
  const isAllyPid = (pid: number): boolean => getTeamOfPid(pid) === perspectiveSide;

  const { frames, allEvents, durationSec } = extractFramesAndEvents(rawFrames, isAllyPid);
  const turrets = extractTurretEvents(allEvents);
  const outerTurrets = turrets
    .filter((t) => t.isOuterTurret)
    .sort((a, b) => a.timestampSec - b.timestampSec);
  const secondOuterSec = outerTurrets[1]?.timestampSec ?? null;
  const triggeredByTurrets = secondOuterSec !== null && secondOuterSec < 900;
  const phaseShiftSec = triggeredByTurrets ? secondOuterSec : Math.min(900, durationSec);

  const allZones = getIntentZonesForSide(perspectiveSide);
  const zones: IntentZoneSets = {
    all: allZones,
    border: allZones.filter((z) => z.intent === 'border'),
    darkness: allZones.filter((z) => z.intent === 'darkness'),
    preview: allZones.filter((z) => z.intent === 'preview'),
  };

  const rawObjectives = extractRawObjectives(allEvents, perspectiveSide, getTeamOfPid);
  const { participantTracks, deathIntervals } = buildParticipantTracksAndDeaths({
    allEvents,
    frames,
    participantMap,
    getTeamOfPid,
    durationSec,
  });

  const resolveTrackPosition = (pid: number, sec: number) =>
    resolveTrackPositionAt(participantTracks, deathIntervals, frames, pid, sec);

  const { wards, wardKills, filteredOutWardCount } = parseWardsAndKills({
    allEvents,
    perspectiveSide,
    durationSec,
    participantMap,
    getTeamOfPid,
    resolveTrackPosition,
    rawObjectives,
    zones,
  });

  const coreWards = wards.filter((w) => w.category === 'core');
  const getActiveCoreWardsAt = (sec: number, onlyAlly?: boolean): VisionWardRecord[] =>
    coreWards.filter((w) => {
      if (onlyAlly === true && !w.isAlly) return false;
      if (onlyAlly === false && w.isAlly) return false;
      return w.placedSec <= sec && sec < w.endSec;
    });

  const objectives = evaluateVisionObjectives({
    rawObjectives,
    coreWards,
    wardKills,
    phaseShiftSec,
    zones,
  });

  const deaths = analyzeVisionDeaths({
    allEvents,
    frames,
    participants,
    participantMap,
    perspectiveSide,
    phaseShiftSec,
    objectives,
    zones,
    getTeamOfPid,
    getActiveCoreWardsAt,
    resolveTrackPosition,
  });

  const allyPostShiftDeaths = deaths.filter((d) => d.isAllyDeath && d.afterPhaseShift);
  const { antiPatterns, lateAftermathWards, pitInsideWardsAll, soloNoTurnOccurrences } =
    detectVisionAntiPatterns({
      coreWards,
      allyPostShiftDeaths,
      objectives,
      phaseShiftSec,
      perspectiveSide,
    });

  const { intentScores, blindSpots, sideDeathsNoBorderCount } =
    computeVisionIntentScoresAndBlindSpots({
      coreWards,
      wardKills,
      objectives,
      allyPostShiftDeaths,
      pitInsideWardsAll,
      phaseShiftSec,
      durationSec,
      perspectiveSide,
      zones,
      getActiveCoreWardsAt,
    });

  const phaseShift = buildPhaseShiftInfo({ phaseShiftSec, triggeredByTurrets, frames, deaths });
  const feedItems = buildVisionTimelineFeed({
    phaseShiftSec,
    triggeredByTurrets,
    wards,
    coreWards,
    wardKills,
    deaths,
    objectives,
    turrets,
    perspectiveSide,
  });
  const roleActions = buildVisionRoleActions({
    intentScores,
    pitInsideCount: pitInsideWardsAll.length,
    soloNoTurnCount: soloNoTurnOccurrences.length,
    lateAftermathCount: lateAftermathWards.length,
    sideDeathsNoBorderCount,
  });
  const keyMoments = buildVisionKeyMoments({ phaseShiftSec, allyPostShiftDeaths, objectives });

  return {
    sourceMeta: {
      mode: options.mode ?? 'json_paste',
      title: options.title ?? `Riot Timeline 분석 (${raw.metadata?.matchId || '붙여넣기 데이터'})`,
      subtitle:
        options.subtitle ??
        `${perspectiveSide === 'BLUE' ? '블루 진영' : '레드 진영'} 시점 · 총 ${formatClock(durationSec)} · 핵심 와드 ${coreWards.length}개 분석`,
      matchId: options.matchId ?? raw.metadata?.matchId,
      perspectiveSide,
      durationSec,
      notice: options.notice,
      filteredOutWardCount,
    },
    participants,
    phaseShift,
    intentScores,
    wards,
    wardKills,
    deaths,
    objectives,
    turrets,
    frames,
    participantTracks,
    deathIntervals,
    feedItems,
    antiPatterns,
    roleActions,
    blindSpots,
    keyMoments,
  };
}
