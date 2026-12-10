import {
  AnalyzedMatch,
  DeathDamageSource,
  DeathEvent,
  MapChampionSnapshot,
  MapMicroEvent,
  MapWardPin,
  MissedOpportunityEvent,
  ObjectiveVisionWindow,
  Role,
  ROLE_LABELS,
} from '../types/analytics.ts';

export const STORY_OBJ_LABELS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  string
> = {
  VOID_GRUB: '공허 유충',
  DRAGON: '드래곤',
  RIFT_HERALD: '협곡의 전령',
  BARON_NASHOR: '바론 내셔',
};

export const STORY_OBJECTIVE_COORDS: Record<
  'VOID_GRUB' | 'DRAGON' | 'RIFT_HERALD' | 'BARON_NASHOR',
  { x: number; y: number; label: string }
> = {
  VOID_GRUB: { x: 4950, y: 10350, label: '공허 유충 둥지' },
  RIFT_HERALD: { x: 4980, y: 10420, label: '협곡의 전령 둥지' },
  BARON_NASHOR: { x: 5007, y: 10471, label: '바론 둥지' },
  DRAGON: { x: 9866, y: 4414, label: '드래곤 둥지' },
};

const DEFAULT_ROLE_COORDS: Record<Role, { x: number; y: number }> = {
  TOP: { x: 2600, y: 12100 },
  JUG: { x: 5200, y: 7400 },
  MID: { x: 7400, y: 7400 },
  ADC: { x: 12000, y: 2700 },
  SUP: { x: 11200, y: 3400 },
};

export function formatStoryClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function clampRift(v: number): number {
  return Math.max(450, Math.min(14450, Math.round(v)));
}

function estimateZoneCoord(zoneHint: string, role: Role): { x: number; y: number } {
  if (zoneHint.includes('탑')) return { x: 2600, y: 12200 };
  if (zoneHint.includes('바텀')) return { x: 12100, y: 2600 };
  if (zoneHint.includes('미드')) return { x: 7450, y: 7450 };
  if (zoneHint.includes('바론') || zoneHint.includes('전령') || zoneHint.includes('유충')) {
    return { x: 5050, y: 10350 };
  }
  if (zoneHint.includes('드래곤')) return { x: 9850, y: 4450 };
  if (zoneHint.includes('정글')) return { x: 4800, y: 6200 };
  if (zoneHint.includes('본진') || zoneHint.includes('기지')) return { x: 1800, y: 1800 };
  return DEFAULT_ROLE_COORDS[role];
}

export interface RichStoryBeat {
  id: string;
  kind: 'objective' | 'death';
  timestampSec: number;
  minute: number;
  clock: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: 'lime' | 'warn' | 'danger';
  x: number;
  y: number;
  zoom: number;
  isSpotlight: boolean;
  spotlightReason?: string;
  hasEstimatedPositions?: boolean;
  objective?: ObjectiveVisionWindow;
  death?: DeathEvent;
  wardPins: MapWardPin[];
  championSnapshots: MapChampionSnapshot[];
  microEvents: MapMicroEvent[];
  deathRecap?: DeathDamageSource[];
  highlightChampionName?: string | null;
  relatedMissed?: MissedOpportunityEvent | null;
  isNearThrowPoint?: boolean;
}

export interface StoryBeatFactSheet {
  triggerFact: string;
  objectiveCallFact: string;
  visionTimingFact: string;
  combatPowerFact: string;
  goldAtMoment: number;
  goldSwing2m: number;
  observedBullets: Array<{ timestamp: string; timestampSec: number; text: string }>;
  unobservableNote: string;
}

function buildFallbackSnapshots(
  match: AnalyzedMatch,
  beat: {
    kind: 'objective' | 'death';
    x: number;
    y: number;
    death?: DeathEvent;
    objective?: ObjectiveVisionWindow;
  }
): MapChampionSnapshot[] {
  const snaps: MapChampionSnapshot[] = [];

  if (beat.kind === 'objective' && beat.objective) {
    const nearNames = beat.objective.playerDetails?.allyNearNames || [];
    const farNotes = beat.objective.playerDetails?.allyFarNotes || [];
    let nearSlot = 0;

    match.players.forEach((p, idx) => {
      const farNote = farNotes.find(
        (n) => n.includes(p.displayName) || n.includes(p.championName)
      );
      const isNear =
        !farNote &&
        (nearNames.some((n) => n.includes(p.displayName) || n.includes(p.championName)) ||
          nearNames.length === 0);

      let px: number;
      let py: number;
      if (isNear) {
        const angle = (nearSlot / Math.max(1, match.players.length)) * Math.PI * 2 + 0.5;
        const radius = 950 + (nearSlot % 2) * 520;
        px = clampRift(beat.x + Math.cos(angle) * radius);
        py = clampRift(beat.y + Math.sin(angle) * radius);
        nearSlot += 1;
      } else {
        const est = estimateZoneCoord(farNote || '', p.role);
        px = clampRift(est.x + ((idx % 3) - 1) * 320);
        py = clampRift(est.y + ((idx % 2) - 0.5) * 320);
      }

      snaps.push({
        role: p.role,
        championName: p.championName,
        displayName: p.displayName,
        isAlly: true,
        x: px,
        y: py,
      });
    });

    const enemyNearCount = Math.min(
      (match.enemies || []).length,
      Math.max(1, beat.objective.enemyNearCount ?? 2)
    );
    (match.enemies || []).slice(0, enemyNearCount).forEach((e, idx) => {
      const angle = (idx / Math.max(1, enemyNearCount)) * Math.PI * 1.4 - 0.8;
      const radius = 1150 + (idx % 2) * 420;
      snaps.push({
        role: e.role,
        championName: e.championName,
        displayName: e.championName,
        isAlly: false,
        x: clampRift(beat.x + Math.cos(angle) * radius),
        y: clampRift(beat.y + Math.sin(angle) * radius),
      });
    });

    return snaps;
  }

  if (beat.kind === 'death' && beat.death) {
    const victim = beat.death;
    snaps.push({
      role: victim.victimRole,
      championName: victim.championName,
      displayName: victim.victimName,
      isAlly: true,
      x: victim.x,
      y: victim.y,
      currentGold: victim.unspentGoldAtDeath,
    });

    let allyOffset = 0;
    match.players.forEach((p) => {
      if (p.role === victim.victimRole && p.championName === victim.championName) return;
      let px: number;
      let py: number;
      if (victim.isIsolated) {
        const base = DEFAULT_ROLE_COORDS[p.role];
        px = clampRift(base.x);
        py = clampRift(base.y);
      } else {
        const angle = (allyOffset / 4) * Math.PI * 2 + 0.9;
        const radius = allyOffset < 2 ? 1850 : 4800;
        px = clampRift(victim.x + Math.cos(angle) * radius);
        py = clampRift(victim.y + Math.sin(angle) * radius);
      }
      allyOffset += 1;
      snaps.push({
        role: p.role,
        championName: p.championName,
        displayName: p.displayName,
        isAlly: true,
        x: px,
        y: py,
      });
    });

    if (victim.killerChampion) {
      snaps.push({
        role: 'MID',
        championName: victim.killerChampion,
        displayName: victim.killerChampion,
        isAlly: false,
        x: clampRift(victim.x + 520),
        y: clampRift(victim.y + 380),
      });
    }
    return snaps;
  }

  return [];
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
    const coord = STORY_OBJECTIVE_COORDS[ow.objectiveType];
    const minute = Math.max(0, Math.round(ow.timestampSec / 60));
    const relatedMissed = findNearMissed(ow.timestampSec);
    const isNearThrowPoint = throwMin !== null && Math.abs(throwMin - minute) <= 1;
    const swing = Math.abs(goldSwingAt(minute));
    const isBaron = ow.objectiveType === 'BARON_NASHOR';
    const isHeavyFight =
      (ow.preKillsForUs ?? 0) +
        (ow.preKillsForEnemy ?? 0) +
        (ow.afterKillsForUs ?? 0) +
        (ow.afterKillsForEnemy ?? 0) >=
      2;
    const isSpotlight = Boolean(
      isBaron || isNearThrowPoint || relatedMissed || swing >= 1200 || isHeavyFight
    );
    const spotlightReason = isNearThrowPoint
      ? '흐름 반전 승부처'
      : isBaron
        ? '바론 핵심 교전'
        : relatedMissed
          ? '코칭 핵심 구간'
          : swing >= 1200
            ? '대규모 골드 스윙'
            : isHeavyFight
              ? '주요 한타 교전'
              : undefined;

    const hasRealSnaps = Boolean(ow.championSnapshots && ow.championSnapshots.length > 0);
    raw.push({
      id: `obj-${ow.objectiveType}-${ow.timestampSec}-${idx}`,
      kind: 'objective',
      timestampSec: ow.timestampSec,
      minute,
      clock: formatStoryClock(ow.timestampSec),
      title: `${STORY_OBJ_LABELS[ow.objectiveType]} ${ow.securedByUs ? '확보' : '헌납'}`,
      subtitle:
        ow.outcomeLabel ||
        `아군 ${ow.allyNearCount ?? 0}명 vs 상대 ${ow.enemyNearCount ?? 0}명 합류`,
      badge: ow.securedByUs ? '오브젝트 확보' : '오브젝트 헌납',
      tone: ow.securedByUs ? 'lime' : 'danger',
      x: coord.x,
      y: coord.y,
      zoom: isSpotlight ? 2.55 : 1.65,
      isSpotlight,
      spotlightReason,
      hasEstimatedPositions: !hasRealSnaps,
      objective: ow,
      wardPins: ow.wardPins || [],
      championSnapshots: hasRealSnaps
        ? ow.championSnapshots!
        : buildFallbackSnapshots(match, {
            kind: 'objective',
            x: coord.x,
            y: coord.y,
            objective: ow,
          }),
      microEvents: ow.microEvents || [],
      highlightChampionName: null,
      relatedMissed,
      isNearThrowPoint,
    });
  });

  const keyDeaths = (match.deathEvents || [])
    .filter((d) => d.nearObjective || d.isIsolated)
    .slice(0, 6);

  keyDeaths.forEach((d) => {
    const tooClose = raw.some((b) => Math.abs(b.timestampSec - d.timestampSec) < 25);
    if (tooClose && raw.length >= 6) return;
    const minute = Math.max(0, Math.round(d.timestampSec / 60));
    const relatedMissed = findNearMissed(d.timestampSec);
    const isNearThrowPoint = throwMin !== null && Math.abs(throwMin - minute) <= 1;
    const isSpotlight = Boolean(
      d.nearObjective || isNearThrowPoint || (d.unspentGoldAtDeath || 0) >= 1200 || relatedMissed
    );
    const spotlightReason = d.nearObjective
      ? '오브젝트 직전 픽'
      : isNearThrowPoint
        ? '흐름 반전 데스'
        : (d.unspentGoldAtDeath || 0) >= 1200
          ? '미귀환 고립 손실'
          : relatedMissed
            ? '코칭 핵심 구간'
            : undefined;
    const hasRealSnaps = Boolean(d.championSnapshots && d.championSnapshots.length > 0);
    raw.push({
      id: `death-${d.id}`,
      kind: 'death',
      timestampSec: d.timestampSec,
      minute,
      clock: formatStoryClock(d.timestampSec),
      title: `${d.victimName}(${d.championName}) ${
        d.nearObjective ? '오브젝트 직전 데스' : '고립 데스'
      }`,
      subtitle: `${d.zoneLabel} · ${
        d.tradeSummary || (d.isIsolated ? '아군 이탈 고립 상황' : '주요 교전 이탈')
      }`,
      badge: d.nearObjective ? '직전 데스' : '고립 주의',
      tone: d.nearObjective ? 'danger' : 'warn',
      x: d.x,
      y: d.y,
      zoom: isSpotlight ? 2.65 : 1.75,
      isSpotlight,
      spotlightReason,
      hasEstimatedPositions: !hasRealSnaps,
      death: d,
      wardPins: d.wardPins || [],
      championSnapshots: hasRealSnaps
        ? d.championSnapshots!
        : buildFallbackSnapshots(match, { kind: 'death', x: d.x, y: d.y, death: d }),
      microEvents: d.microEvents || [],
      deathRecap: d.deathRecap,
      highlightChampionName: d.championName,
      relatedMissed,
      isNearThrowPoint,
    });
  });

  if (raw.length === 0 && (match.deathEvents || []).length > 0) {
    (match.deathEvents || []).slice(0, 5).forEach((d, idx) => {
      const minute = Math.max(0, Math.round(d.timestampSec / 60));
      const hasRealSnaps = Boolean(d.championSnapshots && d.championSnapshots.length > 0);
      const isSpotlight = idx === 0 || (d.unspentGoldAtDeath || 0) >= 1200;
      raw.push({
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
        hasEstimatedPositions: !hasRealSnaps,
        death: d,
        wardPins: d.wardPins || [],
        championSnapshots: hasRealSnaps
          ? d.championSnapshots!
          : buildFallbackSnapshots(match, { kind: 'death', x: d.x, y: d.y, death: d }),
        microEvents: d.microEvents || [],
        deathRecap: d.deathRecap,
        highlightChampionName: d.championName,
        relatedMissed: findNearMissed(d.timestampSec),
        isNearThrowPoint: throwMin !== null && Math.abs(throwMin - minute) <= 1,
      });
    });
  }

  return raw.sort((a, b) => a.timestampSec - b.timestampSec).slice(0, 8);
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

  const avgLevel = (arr: MapChampionSnapshot[]) => {
    const lvls = arr.map((s) => s.level).filter((v): v is number => typeof v === 'number');
    if (lvls.length === 0) return null;
    return Number((lvls.reduce((a, b) => a + b, 0) / lvls.length).toFixed(1));
  };
  const totalCores = (arr: MapChampionSnapshot[]) =>
    arr.reduce((sum, s) => sum + (s.completedItemIds?.length || 0), 0);

  const allyLvl = avgLevel(allySnaps);
  const enemyLvl = avgLevel(enemySnaps);
  const allyCores = totalCores(allySnaps);
  const enemyCores = totalCores(enemySnaps);

  const distOf = (s: MapChampionSnapshot) => Math.round(Math.hypot(s.x - beat.x, s.y - beat.y));
  const nearAllies = allySnaps.filter((s) => distOf(s) <= 4800);
  const farAllies = allySnaps.filter((s) => distOf(s) > 4800);
  const nearEnemies = enemySnaps.filter((s) => distOf(s) <= 4800);

  const supSnap = allySnaps.find((s) => s.role === 'SUP');
  const jugSnap = allySnaps.find((s) => s.role === 'JUG');
  const supDist = supSnap ? distOf(supSnap) : null;
  const jugDist = jugSnap ? distOf(jugSnap) : null;

  const preEvents = beat.microEvents
    .filter((e) => e.timestampSec <= beat.timestampSec && e.timestampSec >= beat.timestampSec - 45)
    .sort((a, b) => a.timestampSec - b.timestampSec);
  const firstPreKill = preEvents.find((e) => e.type === 'kill');
  const preWards = beat.wardPins.filter(
    (w) => w.timestampSec <= beat.timestampSec && w.timestampSec >= beat.timestampSec - 60
  );
  const allyPreWards = preWards.filter((w) => w.team === 'ally' && w.action === 'placed');
  const allyPreClears = preWards.filter((w) => w.team === 'ally' && w.action === 'cleared');
  const enemyPreWards = preWards.filter((w) => w.team === 'enemy' && w.action === 'placed');
  const allyCtrlWards = allyPreWards.filter(
    (w) => w.wardType === 'CONTROL_WARD' || w.wardType === 'VISION_WARD'
  );

  const unspentList = allySnaps
    .filter((s) => (s.currentGold ?? 0) >= 1100)
    .sort((a, b) => (b.currentGold ?? 0) - (a.currentGold ?? 0))
    .map((s) => `${s.displayName}(${s.currentGold?.toLocaleString()}G)`);

  const observedBullets: Array<{ timestamp: string; timestampSec: number; text: string }> = [];
  preEvents.slice(0, 5).forEach((ev) => {
    observedBullets.push({
      timestamp: formatStoryClock(ev.timestampSec),
      timestampSec: ev.timestampSec,
      text: ev.label,
    });
  });

  // 1. Trigger Fact
  let triggerFact = '';
  if (beat.objective) {
    if (firstPreKill) {
      const diffSec = Math.max(0, beat.timestampSec - firstPreKill.timestampSec);
      triggerFact = `${formatStoryClock(firstPreKill.timestampSec)} (오브젝트 ${diffSec}초 전) '${firstPreKill.label}' 사건이 먼저 발생하며 교전 흐름이 열렸습니다.`;
    } else if ((beat.objective.preKillsForUs ?? 0) + (beat.objective.preKillsForEnemy ?? 0) > 0) {
      triggerFact = `오브젝트 직전 킬 교환 ${beat.objective.preKillsForUs ?? 0}:${beat.objective.preKillsForEnemy ?? 0}가 선행되었습니다.${
        beat.objective.playerDetails?.prePickActors?.length
          ? ` (${beat.objective.playerDetails.prePickActors.join(', ')})`
          : ''
      }`;
    } else {
      triggerFact = `오브젝트 확보 전 45초 내 선행 킬 없이 아군 ${beat.objective.allyNearCount ?? nearAllies.length}명 vs 상대 ${beat.objective.enemyNearCount ?? nearEnemies.length}명 대치·버스트 구도로 전개되었습니다.`;
    }
  } else if (beat.death) {
    const d = beat.death;
    const topRecap = beat.deathRecap?.[0];
    triggerFact = `${beat.clock} ${d.zoneLabel}에서 ${d.victimName}(${d.championName})이(가) ${
      d.killerChampion ? `${d.killerChampion}에게` : '상대에게'
    } 처치됨${
      topRecap
        ? ` (최대 피해: ${topRecap.attackerChampion} ${topRecap.totalDamage.toLocaleString()})`
        : ''
    }. 당시 교전 반경 내 아군은 ${nearAllies.length}/5명${
      farAllies.length > 0
        ? `, 원거리 이탈: ${farAllies
            .slice(0, 2)
            .map((a) => `${a.displayName}(${(distOf(a) / 1000).toFixed(1)}k)`)
            .join(', ')}`
        : ''
    }.`;
  }

  // 2. Objective / Fight Call Fact
  let objectiveCallFact = '';
  if (beat.objective) {
    const ow = beat.objective;
    const allyCnt = ow.allyNearCount ?? nearAllies.length;
    const enemyCnt = ow.enemyNearCount ?? nearEnemies.length;
    const wavePart = ow.playerDetails?.wavePushSummary
      ? ` 웨이브: ${ow.playerDetails.wavePushSummary}.`
      : '';
    const farPart =
      ow.playerDetails?.allyFarNotes && ow.playerDetails.allyFarNotes.length > 0
        ? ` 원거리 이탈: ${ow.playerDetails.allyFarNotes.join(', ')}.`
        : '';
    const unspentPart =
      unspentList.length > 0
        ? ` 미귀환 보유 골드: ${unspentList.slice(0, 2).join(', ')}.`
        : ow.playerDetails?.unspentGoldHolders?.length
          ? ` 미귀환 보유: ${ow.playerDetails.unspentGoldHolders.slice(0, 2).join(', ')}.`
          : '';
    objectiveCallFact = `합류 인원 아군 ${allyCnt} vs 상대 ${enemyCnt}, 팀 골드차 ${
      goldAtMoment >= 0 ? '+' : ''
    }${Math.round(goldAtMoment).toLocaleString()}G (2분 변화 ${
      goldSwing2m >= 0 ? '+' : ''
    }${Math.round(goldSwing2m).toLocaleString()}G).${wavePart}${farPart}${unspentPart}`;
  } else if (beat.death) {
    const d = beat.death;
    objectiveCallFact = `${d.tradeSummary || '교전 교환 기록 없음'}${
      (d.unspentGoldAtDeath ?? 0) >= 1000
        ? ` · 사망 시 미사용 골드 ${d.unspentGoldAtDeath?.toLocaleString()}G 보유`
        : ''
    } · 당시 팀 골드차 ${goldAtMoment >= 0 ? '+' : ''}${Math.round(goldAtMoment).toLocaleString()}G.`;
  }

  // 3. Vision Timing Fact
  const supJugNearStr = [
    supSnap ? `서폿(${supSnap.displayName}) ${(supDist! / 1000).toFixed(1)}k` : null,
    jugSnap ? `정글(${jugSnap.displayName}) ${(jugDist! / 1000).toFixed(1)}k` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const visionTimingFact = `직전 60초 반경 내 아군 와드 ${allyPreWards.length}설치(제어 ${allyCtrlWards.length})·${allyPreClears.length}제거 vs 상대 ${enemyPreWards.length}설치.${
    supJugNearStr ? ` 당시 거리: ${supJugNearStr}.` : ''
  }${
    beat.objective?.playerDetails?.wardContributors?.length
      ? ` 기여: ${beat.objective.playerDetails.wardContributors.slice(0, 3).join(', ')}.`
      : ''
  }`;

  // 4. Combat Power Fact
  const combatPowerFact =
    allyLvl !== null && enemyLvl !== null
      ? `평균 레벨 아군 Lv.${allyLvl} vs 상대 Lv.${enemyLvl} · 완성 코어템 합계 ${allyCores}개 vs ${enemyCores}개${
          unspentList.length > 0 ? ` · 미사용 골드 ${unspentList.slice(0, 2).join(', ')}` : ''
        }`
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

export function formatBeatForAiPrompt(
  match: AnalyzedMatch,
  beat: RichStoryBeat,
  idx: number
): string {
  const facts = buildStoryBeatFactSheet(match, beat);
  const distOf = (s: MapChampionSnapshot) => Math.round(Math.hypot(s.x - beat.x, s.y - beat.y));

  const allyLines = beat.championSnapshots
    .filter((s) => s.isAlly)
    .map((s) => {
      const d = (distOf(s) / 1000).toFixed(1);
      const lvl = s.level != null ? `Lv.${s.level}` : 'Lv.?';
      const gold = s.currentGold != null ? `미사용 ${s.currentGold}G` : '';
      const cores = s.completedItemIds?.length ? `코어 ${s.completedItemIds.length}개` : '코어 0';
      return `${ROLE_LABELS[s.role]} ${s.displayName}(${s.championName}): 거리 ${d}k, ${lvl}, ${cores}${gold ? `, ${gold}` : ''}`;
    })
    .join(' | ');

  const enemyLines = beat.championSnapshots
    .filter((s) => !s.isAlly)
    .map((s) => {
      const d = (distOf(s) / 1000).toFixed(1);
      const lvl = s.level != null ? `Lv.${s.level}` : 'Lv.?';
      const cores = s.completedItemIds?.length ? `코어 ${s.completedItemIds.length}개` : '코어 0';
      return `${ROLE_LABELS[s.role]} ${s.championName}: 거리 ${d}k, ${lvl}, ${cores}`;
    })
    .join(' | ');

  const microLines =
    beat.microEvents.length > 0
      ? beat.microEvents
          .slice(0, 12)
          .map((e) => `[${formatStoryClock(e.timestampSec)}] (${e.team === 'ally' ? '아군' : '상대'}) ${e.label}`)
          .join(' / ')
      : '초 단위 주변 이벤트 없음';

  const recapLines =
    beat.deathRecap && beat.deathRecap.length > 0
      ? beat.deathRecap
          .slice(0, 4)
          .map(
            (r) =>
              `${r.attackerChampion}${r.spellName ? `(${r.spellName})` : ''} ${r.totalDamage}딜`
          )
          .join(', ')
      : '';

  return [
    `### MOMENT ${idx + 1} | beatId="${beat.id}" | 시각=${beat.clock} (${beat.timestampSec}초) | 유형=${beat.kind} | 제목=${beat.title}`,
    `- 요약: ${beat.subtitle}`,
    `- [교전 발발 팩트]: ${facts.triggerFact}`,
    `- [오브젝트/교전 팩트]: ${facts.objectiveCallFact}`,
    `- [시야 타이밍 팩트]: ${facts.visionTimingFact}`,
    `- [전투력 비교]: ${facts.combatPowerFact}`,
    allyLines ? `- [아군 5명 스냅샷]: ${allyLines}` : '',
    enemyLines ? `- [상대 스냅샷]: ${enemyLines}` : '',
    `- [초 단위 로그 (-45초~+15초)]: ${microLines}`,
    recapLines ? `- [데스 피해 분해]: ${recapLines}` : '',
    beat.relatedMissed
      ? `- [연관 코칭 감지]: ${beat.relatedMissed.typeLabel} — ${beat.relatedMissed.situationEvidence}`
      : '',
    beat.isNearThrowPoint && match.throwPoint
      ? `- [흐름 반전 지점]: ${match.throwPoint.summary}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}
