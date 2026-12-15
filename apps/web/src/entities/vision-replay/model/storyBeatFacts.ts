import {
  type AnalyzedMatch,
  type MapChampionSnapshot,
  type MapMicroEvent,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { formatStoryClock, type RichStoryBeat, type StoryBeatFactSheet } from './storyBeatTypes.ts';

function computeAvgLevel(arr: MapChampionSnapshot[]): number | null {
  const lvls = arr.map((s) => s.level).filter((v): v is number => typeof v === 'number');
  if (lvls.length === 0) return null;
  return Number((lvls.reduce((a, b) => a + b, 0) / lvls.length).toFixed(1));
}

function computeTotalCores(arr: MapChampionSnapshot[]): number {
  return arr.reduce((sum, s) => sum + (s.completedItemIds?.length || 0), 0);
}

function buildObjectiveTriggerFact(
  beat: RichStoryBeat,
  firstPreKill: MapMicroEvent | undefined,
  nearAlliesCount: number,
  nearEnemiesCount: number
): string {
  const ow = beat.objective;
  if (!ow) return '';
  if (firstPreKill) {
    const diffSec = Math.max(0, beat.timestampSec - firstPreKill.timestampSec);
    return `${formatStoryClock(firstPreKill.timestampSec)} (오브젝트 ${diffSec}초 전) '${firstPreKill.label}' 사건이 먼저 발생하며 교전 흐름이 열렸습니다.`;
  }
  if ((ow.preKillsForUs ?? 0) + (ow.preKillsForEnemy ?? 0) > 0) {
    const actors = ow.playerDetails?.prePickActors;
    const actorPart = actors?.length ? ` (${actors.join(', ')})` : '';
    return `오브젝트 직전 킬 교환 ${ow.preKillsForUs ?? 0}:${ow.preKillsForEnemy ?? 0}가 선행되었습니다.${actorPart}`;
  }
  return `오브젝트 확보 전 45초 내 선행 킬 없이 아군 ${ow.allyNearCount ?? nearAlliesCount}명 vs 상대 ${ow.enemyNearCount ?? nearEnemiesCount}명 대치·버스트 구도로 전개되었습니다.`;
}

function buildDeathTriggerFact(
  beat: RichStoryBeat,
  nearAlliesCount: number,
  farAllies: MapChampionSnapshot[],
  distOf: (s: MapChampionSnapshot) => number
): string {
  const d = beat.death;
  if (!d) return '';
  const topRecap = beat.deathRecap?.[0];
  const killerStr = d.killerChampion ? `${d.killerChampion}에게` : '상대에게';
  const recapStr = topRecap
    ? ` (최대 피해: ${topRecap.attackerChampion} ${topRecap.totalDamage.toLocaleString()})`
    : '';
  const farStr =
    farAllies.length > 0
      ? `, 원거리 이탈: ${farAllies
          .slice(0, 2)
          .map((a) => `${a.displayName}(${(distOf(a) / 1000).toFixed(1)}k)`)
          .join(', ')}`
      : '';
  return `${beat.clock} ${d.zoneLabel}에서 ${d.victimName}(${d.championName})이(가) ${killerStr} 처치됨${recapStr}. 당시 교전 반경 내 아군은 ${nearAlliesCount}/5명${farStr}.`;
}

function buildObjectiveCallFact(params: {
  beat: RichStoryBeat;
  nearAlliesCount: number;
  nearEnemiesCount: number;
  goldAtMoment: number;
  goldSwing2m: number;
}): string {
  const { beat, nearAlliesCount, nearEnemiesCount, goldAtMoment, goldSwing2m } = params;
  const signedGold = `${goldAtMoment >= 0 ? '+' : ''}${Math.round(goldAtMoment).toLocaleString()}G`;
  const signedSwing = `${goldSwing2m >= 0 ? '+' : ''}${Math.round(goldSwing2m).toLocaleString()}G`;

  if (beat.objective) {
    const ow = beat.objective;
    const allyCnt = ow.allyNearCount ?? nearAlliesCount;
    const enemyCnt = ow.enemyNearCount ?? nearEnemiesCount;
    const wavePart = ow.playerDetails?.wavePushSummary
      ? ` 웨이브: ${ow.playerDetails.wavePushSummary}.`
      : '';
    const farNotes = ow.playerDetails?.allyFarNotes;
    const farPart = farNotes && farNotes.length > 0 ? ` 원거리 이탈: ${farNotes.join(', ')}.` : '';
    return `합류 인원 아군 ${allyCnt} vs 상대 ${enemyCnt}, 팀 골드차 ${signedGold} (2분 변화 ${signedSwing}).${wavePart}${farPart}`;
  }

  if (beat.death) {
    return `${beat.death.tradeSummary || '교전 교환 기록 없음'} · 당시 팀 골드차 ${signedGold}.`;
  }

  return '';
}

/**
 * Extracts 100% observable, non-speculative factual evidence for a beat.
 * Shown directly before AI generation and fed into the LLM prompt as ground truth.
 */
export function buildStoryBeatFactSheet(
  match: AnalyzedMatch,
  beat: RichStoryBeat
): StoryBeatFactSheet {
  const goldTl = match.goldTimeline || [];
  const atMin = (m: number) => {
    if (goldTl.length === 0) return 0;
    const found =
      goldTl.find((p) => p.minute === m) ||
      [...goldTl].reverse().find((p) => p.minute <= m) ||
      goldTl[0];
    return found?.teamGoldDiff ?? 0;
  };
  const goldAtMoment = atMin(beat.minute);
  const goldSwing2m = goldAtMoment - atMin(Math.max(0, beat.minute - 2));

  const allySnaps = beat.championSnapshots.filter((s) => s.isAlly);
  const enemySnaps = beat.championSnapshots.filter((s) => !s.isAlly);
  const allyLvl = computeAvgLevel(allySnaps);
  const enemyLvl = computeAvgLevel(enemySnaps);
  const allyCores = computeTotalCores(allySnaps);
  const enemyCores = computeTotalCores(enemySnaps);

  const distOf = (s: MapChampionSnapshot) => Math.round(Math.hypot(s.x - beat.x, s.y - beat.y));
  const nearAllies = allySnaps.filter((s) => distOf(s) <= 4800);
  const farAllies = allySnaps.filter((s) => distOf(s) > 4800);
  const nearEnemies = enemySnaps.filter((s) => distOf(s) <= 4800);

  const supSnap = allySnaps.find((s) => s.role === 'SUP');
  const jugSnap = allySnaps.find((s) => s.role === 'JUG');

  const preEvents = beat.microEvents
    .filter((e) => e.timestampSec <= beat.timestampSec && e.timestampSec >= beat.timestampSec - 45)
    .sort((a, b) => a.timestampSec - b.timestampSec);
  const firstPreKill = preEvents.find((e) => e.type === 'kill');
  const allyPreClears = beat.wardPins.filter(
    (w) =>
      w.timestampSec <= beat.timestampSec &&
      w.timestampSec >= beat.timestampSec - 60 &&
      w.team === 'ally' &&
      w.action === 'cleared'
  );

  const observedBullets = preEvents.slice(0, 5).map((ev) => ({
    timestamp: formatStoryClock(ev.timestampSec),
    timestampSec: ev.timestampSec,
    text: ev.label,
  }));

  const triggerFact = beat.objective
    ? buildObjectiveTriggerFact(beat, firstPreKill, nearAllies.length, nearEnemies.length)
    : buildDeathTriggerFact(beat, nearAllies.length, farAllies, distOf);

  const objectiveCallFact = buildObjectiveCallFact({
    beat,
    nearAlliesCount: nearAllies.length,
    nearEnemiesCount: nearEnemies.length,
    goldAtMoment,
    goldSwing2m,
  });

  const supJugNearStr = [
    supSnap ? `서폿(${supSnap.displayName}) ${(distOf(supSnap) / 1000).toFixed(1)}k` : null,
    jugSnap ? `정글(${jugSnap.displayName}) ${(distOf(jugSnap) / 1000).toFixed(1)}k` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const wardContributors = beat.objective?.playerDetails?.wardContributors;
  const visionTimingFact = `${
    allyPreClears.length > 0
      ? `교전 직전 적 와드 ${allyPreClears.length}개 제거`
      : '교전 직전 적 와드 제거 없음'
  }${supJugNearStr ? ` · 서폿/정글 거리 ${supJugNearStr}` : ''}.${
    wardContributors?.length ? ` 시야 분담: ${wardContributors.slice(0, 3).join(', ')}.` : ''
  }`;

  const combatPowerFact =
    allyLvl !== null && enemyLvl !== null
      ? `평균 레벨 아군 Lv.${allyLvl} vs 상대 Lv.${enemyLvl} · 완성 코어템 합계 ${allyCores}개 vs ${enemyCores}개`
      : `완성 코어템 아군 ${allyCores}개 vs 상대 ${enemyCores}개 (실제 좌표 동기화 시 10명 레벨/코어템 정밀 표시)`;

  return {
    triggerFact,
    objectiveCallFact,
    visionTimingFact,
    combatPowerFact,
    goldAtMoment,
    goldSwing2m,
    observedBullets,
    unobservableNote:
      '※ Riot 타임라인 API에는 소환사 주문(점멸·텔포)·궁극기 쿨다운, 스킬 적중 여부, 당시 팀 보이스 콜은 기록되지 않습니다.',
  };
}
