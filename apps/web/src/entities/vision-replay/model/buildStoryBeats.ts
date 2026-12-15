import type {
  AnalyzedMatch,
  DeathEvent,
  MissedOpportunityEvent,
  ObjectiveVisionWindow,
} from '../../../shared/model/index.ts';
import {
  buildDeathFallbackSnapshots,
  buildObjectiveFallbackSnapshots,
} from './storyBeatFallbacks.ts';
import {
  formatStoryClock,
  type RichStoryBeat,
  STORY_OBJ_LABELS,
  STORY_OBJECTIVE_COORDS,
} from './storyBeatTypes.ts';

function resolveObjectiveSpotlightReason(params: {
  isNearThrowPoint: boolean;
  isBaron: boolean;
  relatedMissed: MissedOpportunityEvent | null;
  swing: number;
  isHeavyFight: boolean;
}): string | undefined {
  if (params.isNearThrowPoint) return '흐름 반전 승부처';
  if (params.isBaron) return '바론 핵심 교전';
  if (params.relatedMissed) return '코칭 핵심 구간';
  if (params.swing >= 1200) return '대규모 골드 스윙';
  if (params.isHeavyFight) return '주요 한타 교전';
  return undefined;
}

function resolveDeathSpotlightReason(params: {
  nearObjective: boolean;
  isNearThrowPoint: boolean;
  unspentGold: number;
  relatedMissed: MissedOpportunityEvent | null;
}): string | undefined {
  if (params.nearObjective) return '오브젝트 직전 픽';
  if (params.isNearThrowPoint) return '흐름 반전 데스';
  if (params.unspentGold >= 1200) return '미귀환 고립 손실';
  if (params.relatedMissed) return '코칭 핵심 구간';
  return undefined;
}

function isHeavyObjectiveFight(ow: ObjectiveVisionWindow): boolean {
  const totalKills =
    (ow.preKillsForUs ?? 0) +
    (ow.preKillsForEnemy ?? 0) +
    (ow.afterKillsForUs ?? 0) +
    (ow.afterKillsForEnemy ?? 0);
  return totalKills >= 2;
}

function createObjectiveBeat(
  match: AnalyzedMatch,
  ow: ObjectiveVisionWindow,
  idx: number,
  throwMin: number | null,
  goldSwingAt: (minute: number) => number,
  findNearMissed: (tsSec: number) => MissedOpportunityEvent | null
): RichStoryBeat {
  const coord = STORY_OBJECTIVE_COORDS[ow.objectiveType];
  const minute = Math.max(0, Math.round(ow.timestampSec / 60));
  const relatedMissed = findNearMissed(ow.timestampSec);
  const isNearThrowPoint = throwMin !== null && Math.abs(throwMin - minute) <= 1;
  const swing = Math.abs(goldSwingAt(minute));
  const isBaron = ow.objectiveType === 'BARON_NASHOR';
  const isHeavyFight = isHeavyObjectiveFight(ow);
  const isSpotlight = Boolean(
    isBaron || isNearThrowPoint || relatedMissed || swing >= 1200 || isHeavyFight
  );
  const spotlightReason = resolveObjectiveSpotlightReason({
    isNearThrowPoint,
    isBaron,
    relatedMissed,
    swing,
    isHeavyFight,
  });

  const realSnaps =
    ow.championSnapshots && ow.championSnapshots.length > 0 ? ow.championSnapshots : null;
  return {
    id: `obj-${ow.objectiveType}-${ow.timestampSec}-${idx}`,
    kind: 'objective',
    timestampSec: ow.timestampSec,
    minute,
    clock: formatStoryClock(ow.timestampSec),
    title: `${STORY_OBJ_LABELS[ow.objectiveType]} ${ow.securedByUs ? '확보' : '헌납'}`,
    subtitle:
      ow.outcomeLabel || `아군 ${ow.allyNearCount ?? 0}명 vs 상대 ${ow.enemyNearCount ?? 0}명 합류`,
    badge: ow.securedByUs ? '오브젝트 확보' : '오브젝트 헌납',
    tone: ow.securedByUs ? 'lime' : 'danger',
    x: coord.x,
    y: coord.y,
    zoom: isSpotlight ? 2.55 : 1.65,
    isSpotlight,
    spotlightReason,
    hasEstimatedPositions: !realSnaps,
    objective: ow,
    wardPins: ow.wardPins || [],
    championSnapshots: realSnaps ?? buildObjectiveFallbackSnapshots(match, coord.x, coord.y, ow),
    microEvents: ow.microEvents || [],
    highlightChampionName: null,
    relatedMissed,
    isNearThrowPoint,
  };
}

function createKeyDeathBeat(
  match: AnalyzedMatch,
  d: DeathEvent,
  throwMin: number | null,
  findNearMissed: (tsSec: number) => MissedOpportunityEvent | null
): RichStoryBeat {
  const minute = Math.max(0, Math.round(d.timestampSec / 60));
  const relatedMissed = findNearMissed(d.timestampSec);
  const isNearThrowPoint = throwMin !== null && Math.abs(throwMin - minute) <= 1;
  const unspentGold = d.unspentGoldAtDeath || 0;
  const isSpotlight = Boolean(
    d.nearObjective || isNearThrowPoint || unspentGold >= 1200 || relatedMissed
  );
  const spotlightReason = resolveDeathSpotlightReason({
    nearObjective: Boolean(d.nearObjective),
    isNearThrowPoint,
    unspentGold,
    relatedMissed,
  });
  const realSnaps =
    d.championSnapshots && d.championSnapshots.length > 0 ? d.championSnapshots : null;

  return {
    id: `death-${d.id}`,
    kind: 'death',
    timestampSec: d.timestampSec,
    minute,
    clock: formatStoryClock(d.timestampSec),
    title: `${d.victimName}(${d.championName}) ${d.nearObjective ? '오브젝트 직전 데스' : '고립 데스'}`,
    subtitle: `${d.zoneLabel} · ${d.tradeSummary || (d.isIsolated ? '아군 이탈 고립 상황' : '주요 교전 이탈')}`,
    badge: d.nearObjective ? '직전 데스' : '고립 주의',
    tone: d.nearObjective ? 'danger' : 'warn',
    x: d.x,
    y: d.y,
    zoom: isSpotlight ? 2.65 : 1.75,
    isSpotlight,
    spotlightReason,
    hasEstimatedPositions: !realSnaps,
    death: d,
    wardPins: d.wardPins || [],
    championSnapshots: realSnaps ?? buildDeathFallbackSnapshots(match, d),
    microEvents: d.microEvents || [],
    deathRecap: d.deathRecap,
    highlightChampionName: d.championName,
    relatedMissed,
    isNearThrowPoint,
  };
}

function createFallbackDeathBeat(
  match: AnalyzedMatch,
  d: DeathEvent,
  idx: number,
  throwMin: number | null,
  findNearMissed: (tsSec: number) => MissedOpportunityEvent | null
): RichStoryBeat {
  const minute = Math.max(0, Math.round(d.timestampSec / 60));
  const realSnaps =
    d.championSnapshots && d.championSnapshots.length > 0 ? d.championSnapshots : null;
  const isSpotlight = idx === 0 || (d.unspentGoldAtDeath || 0) >= 1200;

  return {
    id: `death-${d.id}`,
    kind: 'death',
    timestampSec: d.timestampSec,
    minute,
    clock: formatStoryClock(d.timestampSec),
    title: `${d.victimName}(${d.championName}) 교전 데스`,
    subtitle: `${d.zoneLabel} · ${d.tradeSummary || '교전 발생'}`,
    badge: d.deathQuality === 'value' ? '가치 데스' : '교전',
    tone: d.deathQuality === 'value' ? 'lime' : 'warn',
    x: d.x,
    y: d.y,
    zoom: isSpotlight ? 2.5 : 1.65,
    isSpotlight,
    spotlightReason: isSpotlight ? '주요 교전 확대' : undefined,
    hasEstimatedPositions: !realSnaps,
    death: d,
    wardPins: d.wardPins || [],
    championSnapshots: realSnaps ?? buildDeathFallbackSnapshots(match, d),
    microEvents: d.microEvents || [],
    deathRecap: d.deathRecap,
    highlightChampionName: d.championName,
    relatedMissed: findNearMissed(d.timestampSec),
    isNearThrowPoint: throwMin !== null && Math.abs(throwMin - minute) <= 1,
  };
}

/**
 * Shared chronological story beat builder used identically by both the frontend
 * MatchStorytellingStage and the backend AI story-feedback generator so beat IDs
 * always match 1:1.
 */
export function buildStoryBeats(match: AnalyzedMatch): RichStoryBeat[] {
  const raw: RichStoryBeat[] = [];
  const missedList = match.missedOpportunities || [];
  const throwMin = match.throwPoint?.minute ?? null;
  const goldTl = match.goldTimeline || [];

  const goldSwingAt = (minute: number) => {
    if (goldTl.length === 0) return 0;
    const atMin = (m: number) => {
      const found =
        goldTl.find((p) => p.minute === m) ||
        [...goldTl].reverse().find((p) => p.minute <= m) ||
        goldTl[0];
      return found?.teamGoldDiff ?? 0;
    };
    return atMin(minute) - atMin(Math.max(0, minute - 2));
  };

  const findNearMissed = (tsSec: number) =>
    missedList.find((m) => Math.abs(m.timestampSec - tsSec) <= 55) || null;

  (match.objectiveWindows || []).forEach((ow, idx) => {
    raw.push(createObjectiveBeat(match, ow, idx, throwMin, goldSwingAt, findNearMissed));
  });

  const keyDeaths = (match.deathEvents || [])
    .filter((d) => d.nearObjective || d.isIsolated)
    .slice(0, 6);

  for (const d of keyDeaths) {
    const tooClose = raw.some((b) => Math.abs(b.timestampSec - d.timestampSec) < 25);
    if (tooClose && raw.length >= 6) continue;
    raw.push(createKeyDeathBeat(match, d, throwMin, findNearMissed));
  }

  if (raw.length === 0 && (match.deathEvents || []).length > 0) {
    (match.deathEvents || []).slice(0, 5).forEach((d, idx) => {
      raw.push(createFallbackDeathBeat(match, d, idx, throwMin, findNearMissed));
    });
  }

  return raw.sort((a, b) => a.timestampSec - b.timestampSec).slice(0, 8);
}
