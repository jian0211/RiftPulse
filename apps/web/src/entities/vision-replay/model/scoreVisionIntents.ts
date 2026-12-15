import { type IntentZoneSets, isPointInZones } from './parseVisionWards.ts';
import type {
  VisionDeathEvent,
  VisionFrameSnapshot,
  VisionIntentId,
  VisionObjectiveEvent,
  VisionSide,
  VisionWardKillRecord,
  VisionWardRecord,
} from './visionCoreTypes.ts';
import type {
  VisionBlindSpotWindow,
  VisionIntentScores,
  VisionPhaseShiftInfo,
} from './visionDatasetTypes.ts';
import { formatClock, interpolateGoldDiffAt } from './visionPrimitives.ts';
import { isBeyondMidlineForSide, isInSideLane } from './visionZones.ts';

function sampleBorderAndBlindSpots(params: {
  phaseShiftSec: number;
  durationSec: number;
  zones: IntentZoneSets;
  getActiveCoreWardsAt: (sec: number, onlyAlly?: boolean) => VisionWardRecord[];
}): {
  totalSamples: number;
  borderCoveredSamples: number;
  blindSpots: VisionBlindSpotWindow[];
} {
  const { phaseShiftSec, durationSec, zones, getActiveCoreWardsAt } = params;
  const sampleStep = 15;
  let totalSamples = 0;
  let borderCoveredSamples = 0;
  const blindSpots: VisionBlindSpotWindow[] = [];
  let blindStart: number | null = null;

  for (let t = phaseShiftSec; t <= durationSec; t += sampleStep) {
    totalSamples += 1;
    const activeAlly = getActiveCoreWardsAt(t, true);
    const hasBorder = activeAlly.some((w) => isPointInZones({ x: w.x, y: w.y }, zones.border));
    const hasAnyIntent = activeAlly.some((w) => isPointInZones({ x: w.x, y: w.y }, zones.all));

    if (hasBorder) borderCoveredSamples += 1;

    if (!hasAnyIntent) {
      if (blindStart === null) blindStart = t;
    } else if (blindStart !== null) {
      const dur = t - blindStart;
      if (dur >= 30) {
        blindSpots.push({
          startSec: blindStart,
          endSec: t,
          durationSec: dur,
          reason: `${formatClock(blindStart)}~${formatClock(t)} (${dur}초) 핵심 의도 구역 활성 와드 0개`,
        });
      }
      blindStart = null;
    }
  }

  if (blindStart !== null && durationSec - blindStart >= 30) {
    blindSpots.push({
      startSec: blindStart,
      endSec: durationSec,
      durationSec: durationSec - blindStart,
      reason: `${formatClock(blindStart)}~${formatClock(durationSec)} (${durationSec - blindStart}초) 핵심 의도 구역 활성 와드 0개`,
    });
  }

  return { totalSamples, borderCoveredSamples, blindSpots };
}

function buildHeadlineDiagnosis(params: {
  weakestIntent: VisionIntentId;
  previewScore: number;
  borderScore: number;
  darknessScore: number;
  lostPostShiftObjectives: VisionObjectiveEvent[];
  pitInsideCount: number;
  sideDeathsNoBorderCount: number;
  postShiftAllClears: number;
}): string {
  const {
    weakestIntent,
    previewScore,
    borderScore,
    darknessScore,
    lostPostShiftObjectives,
    pitInsideCount,
    sideDeathsNoBorderCount,
    postShiftAllClears,
  } = params;

  if (weakestIntent === 'preview') {
    const objNames = lostPostShiftObjectives.map((o) => o.label).join('·') || '주요 오브젝트';
    return `예고편 시야 달성률 ${previewScore}% — ${objNames} 1분 전 골목길 CCTV 없이 둥지 안쪽 와딩(${pitInsideCount}회)에 의존해 교전 구도를 선제적으로 내줬습니다.`;
  }
  if (weakestIntent === 'border') {
    return `국경선 시야 유지율 ${borderScore}% — 미드 강가 경계선이 비어 있는 구간에서 사이드 압박 데스 ${Math.max(1, sideDeathsNoBorderCount)}회가 발생해 초반 리드를 반납했습니다.`;
  }
  return `어둠 시야 달성률 ${darknessScore}% — 오브젝트 진입로 적 와드 제거(${postShiftAllClears}회)가 부족해 상대에게 유리한 진입 각을 계속 허용했습니다.`;
}

export function computeVisionIntentScoresAndBlindSpots(params: {
  coreWards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  objectives: VisionObjectiveEvent[];
  allyPostShiftDeaths: VisionDeathEvent[];
  pitInsideWardsAll: VisionWardRecord[];
  phaseShiftSec: number;
  durationSec: number;
  perspectiveSide: VisionSide;
  zones: IntentZoneSets;
  getActiveCoreWardsAt: (sec: number, onlyAlly?: boolean) => VisionWardRecord[];
}): {
  intentScores: VisionIntentScores;
  blindSpots: VisionBlindSpotWindow[];
  sideDeathsNoBorderCount: number;
} {
  const {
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
  } = params;

  const postShiftSpan = Math.max(60, durationSec - phaseShiftSec);
  const { totalSamples, borderCoveredSamples, blindSpots } = sampleBorderAndBlindSpots({
    phaseShiftSec,
    durationSec,
    zones,
    getActiveCoreWardsAt,
  });

  const postShiftBorderWards = coreWards.filter(
    (w) =>
      w.isAlly && w.placedSec >= phaseShiftSec && isPointInZones({ x: w.x, y: w.y }, zones.border)
  );
  const borderAvgUptime =
    postShiftBorderWards.length > 0
      ? Math.round(
          postShiftBorderWards.reduce((sum, w) => sum + w.uptimeSec, 0) /
            postShiftBorderWards.length
        )
      : 0;
  const borderScore = Math.min(
    100,
    Math.round((borderCoveredSamples / Math.max(1, totalSamples)) * 100)
  );

  const postShiftClearsInDarkness = wardKills.filter(
    (wk) =>
      wk.isAllyKill &&
      wk.category === 'core' &&
      wk.timestampSec >= phaseShiftSec &&
      wk.inDarknessZone
  ).length;
  const postShiftAllClears = wardKills.filter(
    (wk) => wk.isAllyKill && wk.category === 'core' && wk.timestampSec >= phaseShiftSec
  ).length;
  const postShiftDarknessControls = coreWards.filter(
    (w) =>
      w.isAlly &&
      w.placedSec >= phaseShiftSec &&
      w.wardType === 'CONTROL_WARD' &&
      isPointInZones({ x: w.x, y: w.y }, zones.darkness)
  ).length;
  const expectedDarknessActions = Math.max(3, Math.round((postShiftSpan / 60) * 0.65));
  const rawDarknessPoints =
    postShiftClearsInDarkness * 1.15 +
    postShiftDarknessControls * 0.85 +
    (postShiftAllClears - postShiftClearsInDarkness) * 0.35;
  const darknessScore = Math.min(
    100,
    Math.round((rawDarknessPoints / expectedDarknessActions) * 100)
  );

  const postShiftObjectives = objectives.filter((o) => o.afterPhaseShift);
  const coveredObjectives = postShiftObjectives.filter((o) => o.hasPreviewCoverage).length;
  const previewWardsAnyPostShift = coreWards.filter(
    (w) =>
      w.isAlly && w.placedSec >= phaseShiftSec && isPointInZones({ x: w.x, y: w.y }, zones.preview)
  ).length;
  const previewScore =
    postShiftObjectives.length > 0
      ? Math.round((coveredObjectives / postShiftObjectives.length) * 100)
      : Math.min(100, previewWardsAnyPostShift * 25);

  const scorePairs: Array<{ id: VisionIntentId; score: number }> = [
    { id: 'preview', score: previewScore },
    { id: 'border', score: borderScore },
    { id: 'darkness', score: darknessScore },
  ];
  scorePairs.sort((a, b) => a.score - b.score);
  const weakestIntent: VisionIntentId = scorePairs[0]?.id ?? 'preview';

  const lostPostShiftObjectives = postShiftObjectives.filter((o) => !o.securedByAlly);
  const sideDeathsNoBorder = allyPostShiftDeaths.filter(
    (d) =>
      !d.rewind.hasBorderVision &&
      (isInSideLane({ x: d.x, y: d.y }) ||
        isBeyondMidlineForSide({ x: d.x, y: d.y }, perspectiveSide))
  );

  const headlineDiagnosis = buildHeadlineDiagnosis({
    weakestIntent,
    previewScore,
    borderScore,
    darknessScore,
    lostPostShiftObjectives,
    pitInsideCount: pitInsideWardsAll.length,
    sideDeathsNoBorderCount: sideDeathsNoBorder.length,
    postShiftAllClears,
  });

  const intentScores: VisionIntentScores = {
    border: {
      score: borderScore,
      label: '국경선 시야',
      detail: `15분 이후 국경선 유지율 ${borderScore}% · 평균 수명 ${borderAvgUptime}초`,
      wardsPlaced: postShiftBorderWards.length,
      avgUptimeSec: borderAvgUptime,
    },
    darkness: {
      score: darknessScore,
      label: '어둠 시야',
      detail: `15분 이후 함정 구역 제거·제어 ${postShiftClearsInDarkness + postShiftDarknessControls}회 (총 제거 ${postShiftAllClears}회)`,
      clearsAndControls: postShiftClearsInDarkness + postShiftDarknessControls,
      postShiftClears: postShiftAllClears,
    },
    preview: {
      score: previewScore,
      label: '예고편 시야',
      detail:
        postShiftObjectives.length > 0
          ? `15분 이후 오브젝트 ${postShiftObjectives.length}건 중 ${coveredObjectives}건 T-60s 골목길 확보`
          : `15분 이후 골목길 예고편 와드 ${previewWardsAnyPostShift}개 설치`,
      coveredObjectives,
      totalPostShiftObjectives: postShiftObjectives.length,
    },
    weakestIntent,
    headlineDiagnosis,
  };

  return { intentScores, blindSpots, sideDeathsNoBorderCount: sideDeathsNoBorder.length };
}

export function buildPhaseShiftInfo(params: {
  phaseShiftSec: number;
  triggeredByTurrets: boolean;
  frames: VisionFrameSnapshot[];
  deaths: VisionDeathEvent[];
}): VisionPhaseShiftInfo {
  const { phaseShiftSec, triggeredByTurrets, frames, deaths } = params;
  const pre15RefSec = Math.min(870, Math.max(60, phaseShiftSec));
  const pre15GoldDiff = interpolateGoldDiffAt(frames, pre15RefSec);
  const post15EndGoldDiff = frames[frames.length - 1]?.goldDiff ?? 0;
  const post15GoldSwing = post15EndGoldDiff - pre15GoldDiff;

  const pre15AllyKills = deaths.filter(
    (d) => !d.isAllyDeath && d.timestampSec < phaseShiftSec
  ).length;
  const pre15EnemyKills = deaths.filter(
    (d) => d.isAllyDeath && d.timestampSec < phaseShiftSec
  ).length;
  const post15AllyKills = deaths.filter(
    (d) => !d.isAllyDeath && d.timestampSec >= phaseShiftSec
  ).length;
  const post15EnemyKills = deaths.filter(
    (d) => d.isAllyDeath && d.timestampSec >= phaseShiftSec
  ).length;

  const flowVerdict =
    pre15GoldDiff >= 1000 && post15GoldSwing <= -2000
      ? `초반 +${pre15GoldDiff.toLocaleString()}G 우세를 잡았으나 15분 전환점 이후 ${post15GoldSwing.toLocaleString()}G 급락하며 역전 허용`
      : pre15GoldDiff >= 500 && post15GoldSwing >= 0
        ? `초반 +${pre15GoldDiff.toLocaleString()}G 리드를 15분 이후에도 +${post15GoldSwing.toLocaleString()}G 추가 확장`
        : `14:30 ${pre15GoldDiff >= 0 ? '+' : ''}${pre15GoldDiff.toLocaleString()}G 출발 → 15분 이후 ${post15GoldSwing >= 0 ? '+' : ''}${post15GoldSwing.toLocaleString()}G 변화`;

  return {
    timestampSec: phaseShiftSec,
    triggerReason: triggeredByTurrets ? 'OUTER_TURRETS_2' : 'TIME_15M',
    triggerLabel: triggeredByTurrets
      ? `${formatClock(phaseShiftSec)} (1차 포탑 2개 파괴 조기 전환)`
      : `${formatClock(phaseShiftSec)} (15:00 운영 페이즈 전환)`,
    pre15GoldDiff,
    pre15AllyKills,
    pre15EnemyKills,
    post15EndGoldDiff,
    post15GoldSwing,
    post15AllyKills,
    post15EnemyKills,
    flowVerdict,
  };
}
