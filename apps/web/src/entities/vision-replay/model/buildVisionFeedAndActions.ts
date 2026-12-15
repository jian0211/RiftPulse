import { ROLE_LABELS } from '../../../shared/model/index.ts';
import type {
  VisionAntiPatternId,
  VisionDeathEvent,
  VisionObjectiveEvent,
  VisionSide,
  VisionTurretEvent,
  VisionWardKillRecord,
  VisionWardRecord,
} from './visionCoreTypes.ts';
import type {
  VisionAnalysisDataset,
  VisionIntentScores,
  VisionRoleActionItem,
  VisionTimelineFeedItem,
} from './visionDatasetTypes.ts';
import { formatClock, getWardKoreanLabel } from './visionPrimitives.ts';

function formatIntentTagLabel(intent: VisionWardRecord['classifiedIntent']): string | null {
  if (intent === 'border') return '국경선 시야';
  if (intent === 'darkness') return '어둠 시야';
  if (intent === 'preview') return '예고편 시야';
  return null;
}

function formatAntiPatternNote(apTag: VisionAntiPatternId | undefined): string {
  if (apTag === 'pit_inside') return ' · [둥지 안쪽 와딩 적발]';
  if (apTag === 'late_aftermath') return ' · [뒷북 와딩 적발]';
  if (apTag === 'solo_no_turn') return ' · [턴 없는 단독 작업]';
  return '';
}

function resolveWardFeedTone(
  w: VisionWardRecord,
  apTag: VisionAntiPatternId | undefined
): VisionTimelineFeedItem['tone'] {
  if (apTag) return 'rose';
  if (!w.isAlly) return 'neutral';
  return w.classifiedIntent === 'preview' ? 'amber' : 'lime';
}

function toWardFeedItem(w: VisionWardRecord): VisionTimelineFeedItem {
  const intentLabel = formatIntentTagLabel(w.classifiedIntent);
  const apTag = w.antiPatterns[0];
  const uptimeText = w.destroyedEarly
    ? ` · 조기 파괴됨 (유지 ${w.uptimeSec}초)`
    : ` · 유지 ${w.uptimeSec}초`;
  return {
    id: `feed-${w.id}`,
    timestampSec: w.placedSec,
    type: 'WARD_PLACED',
    tone: resolveWardFeedTone(w, apTag),
    title: `${w.isAlly ? '아군' : '상대'} ${w.wardLabel} 설치 · ${w.zoneLabel}`,
    detail: `${w.actorLabel}${intentLabel ? ` · ${intentLabel}` : ''}${uptimeText}${formatAntiPatternNote(apTag)}`,
    intentTag: w.classifiedIntent !== 'none' ? w.classifiedIntent : undefined,
    antiPatternTag: apTag,
    x: w.x,
    y: w.y,
  };
}

function toWardKillFeedItem(
  wk: VisionWardKillRecord,
  wards: VisionWardRecord[]
): VisionTimelineFeedItem {
  const matched = wk.matchedWardId ? wards.find((w) => w.id === wk.matchedWardId) : undefined;
  const isDarknessTrap = wk.isAllyKill && wk.inDarknessZone;
  return {
    id: `feed-${wk.id}`,
    timestampSec: wk.timestampSec,
    type: 'WARD_KILL',
    tone: wk.isAllyKill ? 'violet' : 'rose',
    title: `${wk.isAllyKill ? '아군 시야 제거' : '아군 와드 파괴됨'} · ${wk.zoneLabel}`,
    detail: `${wk.actorLabel} → ${getWardKoreanLabel(wk.wardType)} 제거${
      matched ? ` (유지 ${matched.uptimeSec}초)` : ''
    }${isDarknessTrap ? ' · 어둠 시야 함정 형성' : ''}`,
    intentTag: isDarknessTrap ? 'darkness' : undefined,
    x: wk.x,
    y: wk.y,
  };
}

function toDeathFeedItem(d: VisionDeathEvent): VisionTimelineFeedItem {
  return {
    id: `feed-${d.id}`,
    timestampSec: d.timestampSec,
    type: 'CHAMPION_KILL',
    tone: d.isAllyDeath ? 'rose' : 'lime',
    title: d.isAllyDeath
      ? `아군 데스 · ${d.victimLabel} (${d.zoneLabel})`
      : `적 처치 · ${d.victimLabel} (${d.zoneLabel})`,
    detail: d.isAllyDeath ? d.rewind.coachingDiagnosis : `${d.killerLabel}가 ${d.victimLabel} 처치`,
    relatedDeathId: d.isAllyDeath ? d.id : undefined,
    x: d.x,
    y: d.y,
  };
}

function toObjectiveFeedItem(o: VisionObjectiveEvent): VisionTimelineFeedItem {
  return {
    id: `feed-${o.id}`,
    timestampSec: o.timestampSec,
    type: 'ELITE_MONSTER_KILL',
    tone: o.securedByAlly ? 'lime' : 'amber',
    title: `${o.label} ${o.securedByAlly ? '확보' : '헌납'} · ${o.verdictLabel}`,
    detail: o.coachingNote,
    intentTag: o.hasPreviewCoverage ? 'preview' : undefined,
    antiPatternTag: !o.hasPreviewCoverage && o.pitInsideWardsInSetup > 0 ? 'pit_inside' : undefined,
    x: o.x,
    y: o.y,
  };
}

function toTurretFeedItem(
  t: VisionTurretEvent,
  perspectiveSide: VisionSide
): VisionTimelineFeedItem {
  const isAllyLoss = t.teamLost === perspectiveSide;
  return {
    id: `feed-${t.id}`,
    timestampSec: t.timestampSec,
    type: 'BUILDING_KILL',
    tone: isAllyLoss ? 'rose' : 'lime',
    title: `${isAllyLoss ? '아군' : '상대'} 포탑 파괴 (${t.laneType.replace('_LANE', '')})`,
    detail: t.isOuterTurret ? '1차 외곽 포탑 파괴 — 맵 장악 경계선 변화' : '내곽 포탑 파괴',
    x: t.x,
    y: t.y,
  };
}

export function buildVisionTimelineFeed(params: {
  phaseShiftSec: number;
  triggeredByTurrets: boolean;
  wards: VisionWardRecord[];
  coreWards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  deaths: VisionDeathEvent[];
  objectives: VisionObjectiveEvent[];
  turrets: VisionTurretEvent[];
  perspectiveSide: VisionSide;
}): VisionTimelineFeedItem[] {
  const phaseShiftItem: VisionTimelineFeedItem = {
    id: 'feed-phase-shift',
    timestampSec: params.phaseShiftSec,
    type: 'PHASE_SHIFT',
    tone: 'lime',
    title: `15분 전환점 (Phase Shift) 발동 · ${formatClock(params.phaseShiftSec)}`,
    detail: params.triggeredByTurrets
      ? '양 팀 1차 포탑 2개 파괴로 운영 페이즈가 조기 개시되었습니다. 이제 시야는 갱킹 방어용 점(Dot)이 아니라 팀 행동 허가증(Line & Zone)입니다.'
      : '게임 시간 15:00 도달. 라인전 점(Dot) 시야에서 국경선·어둠·예고편 구역 시야로 전환해야 합니다.',
  };

  const feedItems: VisionTimelineFeedItem[] = [
    phaseShiftItem,
    ...params.coreWards.map(toWardFeedItem),
    ...params.wardKills
      .filter((wk) => wk.category === 'core')
      .map((wk) => toWardKillFeedItem(wk, params.wards)),
    ...params.deaths.map(toDeathFeedItem),
    ...params.objectives.map(toObjectiveFeedItem),
    ...params.turrets.map((t) => toTurretFeedItem(t, params.perspectiveSide)),
  ];

  return feedItems.sort((a, b) => a.timestampSec - b.timestampSec);
}

export function buildVisionRoleActions(params: {
  intentScores: VisionIntentScores;
  pitInsideCount: number;
  soloNoTurnCount: number;
  lateAftermathCount: number;
  sideDeathsNoBorderCount: number;
}): VisionRoleActionItem[] {
  const {
    intentScores,
    pitInsideCount,
    soloNoTurnCount,
    lateAftermathCount,
    sideDeathsNoBorderCount,
  } = params;

  return [
    {
      roleGroup: 'JUG',
      roleTitle: '정글러',
      headline: '오브젝트 T-60초에 둥지 대신 상대 정글 골목길 제어 와드 선점',
      actionLine:
        pitInsideCount > 0
          ? `바론·드래곤 1분 전 둥지 안쪽 와딩(${pitInsideCount}회)을 멈추고, 서폿과 2인 동행해 상대 레드/블루 진입 골목길에 예고편 제어 와드를 먼저 박습니다.`
          : '오브젝트 스폰 60초 전 강가 픽셀 부쉬 렌즈 소거와 동시에 상대 정글 입구 예고편 시야를 1개 이상 유지합니다.',
      metricBasis: `예고편 시야 ${intentScores.preview.score}% · 어둠 시야 ${intentScores.darkness.score}%`,
    },
    {
      roleGroup: 'SUP',
      roleTitle: '서포터',
      headline: '미드 웨이브 선푸시 확인 후 2인 이상 동행 와딩 + 뒷북 와딩 금지',
      actionLine:
        soloNoTurnCount > 0 || lateAftermathCount > 0
          ? `미드 주도권 없는 단독 강가 진입(${soloNoTurnCount}회)과 교전 후 뒷북 와딩(${lateAftermathCount}회)을 끊고, 정글·미드와 미드 강가 국경선 2개를 먼저 긋습니다.`
          : '15분 전환점 직후 미드 양쪽 강가 국경선 시야를 상시 유지하고, 1차 목표 구역에 제어 와드를 갱신합니다.',
      metricBasis: `턴 없는 단독 ${soloNoTurnCount}회 · 뒷북 와딩 ${lateAftermathCount}회`,
    },
    {
      roleGroup: 'LANER',
      roleTitle: '미드 / 사이드 라이너',
      headline: '국경선 시야 0개면 강을 넘지 않고 미드 선푸시 턴부터 확보',
      actionLine:
        sideDeathsNoBorderCount > 0
          ? `국경선 시야가 비어 있을 때 강을 넘어 사이드를 밀다 잘린 장면(${sideDeathsNoBorderCount}회)을 막기 위해, "국경선 와드 확인 전 2차 타워 압박 금지" 보이스 콜을 고정합니다.`
          : '미드 웨이브를 먼저 밀어 서폿·정글의 시야 작업 턴을 열어주고, 칼날부리·삼거리 국경선에 장신구를 1개씩 보탭니다.',
      metricBasis: `국경선 유지율 ${intentScores.border.score}% · 사이드 무방비 데스 ${sideDeathsNoBorderCount}회`,
    },
  ];
}

export function buildVisionKeyMoments(params: {
  phaseShiftSec: number;
  allyPostShiftDeaths: VisionDeathEvent[];
  objectives: VisionObjectiveEvent[];
}): VisionAnalysisDataset['keyMoments'] {
  const { phaseShiftSec, allyPostShiftDeaths, objectives } = params;
  const keyMoments: VisionAnalysisDataset['keyMoments'] = [
    {
      id: 'km-shift',
      label: `${formatClock(phaseShiftSec)} 전환점`,
      timestampSec: phaseShiftSec,
      tone: 'lime',
    },
  ];

  const criticalAllyDeaths = allyPostShiftDeaths.filter((d) => d.rewind.severity === 'critical');
  const pickedDeaths = (
    criticalAllyDeaths.length > 0 ? criticalAllyDeaths : allyPostShiftDeaths
  ).slice(0, 3);
  for (const d of pickedDeaths) {
    keyMoments.push({
      id: `km-death-${d.id}`,
      label: `${formatClock(d.timestampSec)} ${ROLE_LABELS[d.victimRole]} 데스 (T-30s)`,
      timestampSec: Math.max(0, d.timestampSec - 30),
      tone: 'rose',
      deathId: d.id,
    });
  }

  const postShiftObjectives = objectives.filter((o) => o.afterPhaseShift);
  const baronOrLateObj =
    postShiftObjectives.find((o) => o.objectiveType === 'BARON_NASHOR') ??
    postShiftObjectives[postShiftObjectives.length - 1];
  if (baronOrLateObj) {
    keyMoments.push({
      id: `km-obj-${baronOrLateObj.id}`,
      label: `${formatClock(baronOrLateObj.setupStartSec)} ${baronOrLateObj.label} T-60s`,
      timestampSec: baronOrLateObj.setupStartSec,
      tone: 'amber',
    });
  }

  return keyMoments;
}
