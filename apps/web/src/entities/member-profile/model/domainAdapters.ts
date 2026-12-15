import {
  aggregateQuadrantDistribution,
  type ChampionArchetypeId,
  type DiagnosticQuadrantId,
  evaluateMatchFourPillars,
  evaluateQuadrant,
  evaluateRoleScorecard,
  type QuadrantEvalInput,
  resolveChampionArchetypeId,
  type ScorecardEnemyInput,
  type ScorecardPlayerInput,
  scoreToGradeBand,
  WIN_PILLARS_POLICY,
  type WinPillarMatchInput,
} from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  Role,
} from '../../../shared/model/index.ts';
import type {
  ArchetypeLabelMeta,
  MemberMatchEntry,
  MemberProfileQuadrantDistribution,
  MemberProfileQuadrantMeta,
  ThreeLayerEvaluator,
} from './types.ts';

const MIN_INDIVIDUAL_SCORE = WIN_PILLARS_POLICY.quadrant.individualMinScore;

const ARCHETYPE_LABEL_MAP: Record<ChampionArchetypeId, ArchetypeLabelMeta> = {
  sup_tank: { id: 'sup_tank', role: 'SUP', label: '탱커 · 이니시', shortTag: '탱커/이니시' },
  sup_enchanter: {
    id: 'sup_enchanter',
    role: 'SUP',
    label: '유틸 · 엔찬터',
    shortTag: '유틸/힐·실드',
  },
  sup_catcher: { id: 'sup_catcher', role: 'SUP', label: '캐처 · 그랩', shortTag: '캐처/픽오프' },
  sup_mage: { id: 'sup_mage', role: 'SUP', label: '딜 · 견제 포터', shortTag: '딜/견제' },
  jug_tank: { id: 'jug_tank', role: 'JUG', label: '탱커 · 이니시 정글', shortTag: '탱커/이니시' },
  jug_bruiser: {
    id: 'jug_bruiser',
    role: 'JUG',
    label: '브루저 · 템포 정글',
    shortTag: '브루저/템포',
  },
  jug_carry: { id: 'jug_carry', role: 'JUG', label: '캐리 · 성장 정글', shortTag: '캐리/성장' },
  top_tank: { id: 'top_tank', role: 'TOP', label: '탱커 · 프론트 탑', shortTag: '탱커/프론트' },
  top_split: {
    id: 'top_split',
    role: 'TOP',
    label: '스플릿 · 브루저 탑',
    shortTag: '스플릿/브루저',
  },
  top_ranged: { id: 'top_ranged', role: 'TOP', label: '원거리 · 딜러 탑', shortTag: '딜러/견제' },
  mid_mage: { id: 'mid_mage', role: 'MID', label: '메이지 · 컨트롤 미드', shortTag: '메이지/화력' },
  mid_assassin: {
    id: 'mid_assassin',
    role: 'MID',
    label: '암살자 · 픽오프 미드',
    shortTag: '암살/픽오프',
  },
  mid_roam: { id: 'mid_roam', role: 'MID', label: '로밍 · 유틸 미드', shortTag: '로밍/유틸' },
  adc_hyper: { id: 'adc_hyper', role: 'ADC', label: '하이퍼캐리 원딜', shortTag: '하이퍼캐리' },
  adc_utility: {
    id: 'adc_utility',
    role: 'ADC',
    label: '유틸 · 이니시 원딜',
    shortTag: '유틸/이니시',
  },
  adc_lane: { id: 'adc_lane', role: 'ADC', label: '라인전 압박 원딜', shortTag: '라인압박' },
};

const QUADRANT_META_MAP: Record<DiagnosticQuadrantId, MemberProfileQuadrantMeta> = {
  ace_loss: {
    id: 'ace_loss',
    title: '고군분투 · 억울한 패배',
    shortLabel: '고군분투',
    badge: '팀 기둥 미달 × 개인 충족',
    toneClass: 'text-[#0369A1]',
    pillClass: 'bg-[#F0F9FF] text-[#0369A1] border-[#7DD3FC]',
    activeClass: 'border-[#38BDF8] bg-[#F0F9FF] ring-1 ring-[#38BDF8]/30',
    summary: '내 3계층 개인 역할은 다했으나 팀의 운영 축(초반·오브젝트·리스크)이 무너진 경기',
    howToRead: `개인 등급은 B~S권(${MIN_INDIVIDUAL_SCORE}점+)이지만 팀이 패배했다면, 개인 탓이 아니라 팀 운영 KPI 중 어느 단계가 끊겼는지(예: 오브젝트 직전 잘림, 15분 골드 열세)를 팀 단위로 복기해야 합니다.`,
    nextAction:
      '경기 리플레이 상단의 팀 운영 KPI와 4대 기둥 카드에서 미달 지표를 먼저 열어 팀 합류 타이밍을 맞추세요.',
  },
  perfect: {
    id: 'perfect',
    title: '완벽한 승리 · 이상적 싱크',
    shortLabel: '이상적 싱크',
    badge: '팀 기둥 충족 × 개인 충족',
    toneClass: 'text-[#3F6212]',
    pillClass: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    activeClass: 'border-[#84CC16] bg-[#ECFCCB]/60 ring-1 ring-[#84CC16]/35',
    summary: '팀 운영 기준과 개인 토탈 KPI(3계층 40+30+30)가 모두 맞물린 모범 경기',
    howToRead:
      '팀이 수적 우세로 오브젝트를 설계하고 한타에서 생존했으며, 각자 픽한 챔피언의 아키타입 특화 지표까지 제 몫을 다한 상태입니다.',
    nextAction:
      '이 경기의 초반 라인전 템포와 오브젝트 45초 전 선합류 루틴을 팀의 표준 승리 패턴으로 고정하세요.',
  },
  collapse: {
    id: 'collapse',
    title: '연쇄 붕괴 · 최우선 교정',
    shortLabel: '연쇄 붕괴',
    badge: '팀 기둥 미달 × 개인 미달',
    toneClass: 'text-[#BE123C]',
    pillClass: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    activeClass: 'border-[#FB7185] bg-[#FFF1F2] ring-1 ring-[#FB7185]/30',
    summary: '팀 운영과 개인 기본기(공통·역할)가 동시에 무너져 스노우볼이 크게 굴러간 경기',
    howToRead:
      '딜량이나 KDA를 보기 전에, 공통 최소(40점) + 역할 핵심(30점) 중 몇 개가 Guardrail에 걸렸는지부터 확인해야 합니다.',
    nextAction:
      '아키타입 특화 지표(30점)보다 "안 잘리기·시야·CS" 같은 기본 마지노선 1~2개 회복을 다음 판 목표로 잡으세요.',
  },
  bus_ride: {
    id: 'bus_ride',
    title: '팀 운영 편승 · 보완 필요',
    shortLabel: '팀 운영 편승',
    badge: '팀 기둥 충족 × 개인 미달',
    toneClass: 'text-[#A16207]',
    pillClass: 'bg-[#FEFCE8] text-[#A16207] border-[#FDE047]',
    activeClass: 'border-[#FACC15] bg-[#FEFCE8] ring-1 ring-[#FACC15]/35',
    summary: '팀 운영 덕분에 이겼지만, 본인은 기본기 미달 또는 Guardrail(B 상한)에 걸린 경기',
    howToRead:
      '승리에 가려져 놓치기 쉬운 구간입니다. 팀이 이겼더라도 공통·역할 기본 지표 2개 이상 미달로 B 상한이 발동했다면 다음 강한 상대를 만났을 때 구멍이 될 수 있습니다.',
    nextAction:
      '스코어카드에서 미달 항목을 체크하고, 이긴 판에서도 기본 책임만은 놓치지 않도록 점검하세요.',
  },
};

export function round1(n: number): number {
  return Number(n.toFixed(1));
}

export function round2(n: number): number {
  return Number(n.toFixed(2));
}

export function resolveArchetypeMeta(championName: string, role: Role): ArchetypeLabelMeta {
  const id = resolveChampionArchetypeId(championName, role);
  return ARCHETYPE_LABEL_MAP[id];
}

function toScorecardPlayerInput(player: PlayerMatchMetrics): ScorecardPlayerInput {
  return {
    memberKey: player.memberKey,
    displayName: player.displayName,
    role: player.role,
    championName: player.championName,
    kills: player.kills,
    assists: player.assists,
    totalDeaths: player.totalDeaths,
    csDiff15: player.csDiff15,
    goldDiff15: player.goldDiff15,
    vspm: player.vspm,
    wardsKilled: player.wardsKilled,
    isolatedDeaths: player.isolatedDeaths,
    preObjectiveDeaths: player.preObjectiveDeaths,
    killParticipation: player.killParticipation,
    damageShare: player.damageShare,
    damagePerGoldRatio: player.damagePerGoldRatio,
    totalChampionDamage: player.totalChampionDamage,
    cspm: player.cspm,
    damageDealtToObjectives: player.damageDealtToObjectives,
    damageDealtToTurrets: player.damageDealtToTurrets,
    timeCCingOthers: player.timeCCingOthers,
    damageTakenOnTeamPercentage: player.damageTakenOnTeamPercentage,
    tankShare: player.tankShare,
    teamfightSurvivalRate: player.teamfightSurvivalRate,
    effectiveDamageRatio: player.effectiveDamageRatio,
    costlyDeaths: player.costlyDeaths,
    immobilizeAndKillWithAlly: player.immobilizeAndKillWithAlly,
    pickKillWithAlly: player.pickKillWithAlly,
    effectiveHealAndShielding: player.effectiveHealAndShielding,
    saveAllyFromDeath: player.saveAllyFromDeath,
    jungleCsBefore10Minutes: player.jungleCsBefore10Minutes,
    scuttleCrabKills: player.scuttleCrabKills,
    soloKills: player.soloKills,
  };
}

function toScorecardEnemyInput(enemy?: EnemyPlayerSlot | null): ScorecardEnemyInput | null {
  if (!enemy) return null;
  return {
    championName: enemy.championName,
    kills: enemy.kills,
    deaths: enemy.deaths,
    assists: enemy.assists,
    cspm: enemy.cspm,
    vspm: enemy.vspm,
    dpm: enemy.dpm,
    killParticipation: enemy.killParticipation,
    damageShare: enemy.damageShare,
    damagePerGoldRatio: enemy.damagePerGoldRatio,
    damageDealtToObjectives: enemy.damageDealtToObjectives,
    damageDealtToTurrets: enemy.damageDealtToTurrets,
    timeCCingOthers: enemy.timeCCingOthers,
  };
}

function toWinPillarMatchInput(match: AnalyzedMatch): WinPillarMatchInput {
  const goldDiff15 =
    typeof match.goldDiff15 === 'number'
      ? match.goldDiff15
      : (match.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? null);

  return {
    win: Boolean(match.win),
    goldDiff15,
    earlyDeathTimestampsSec: (match.deathEvents ?? []).map((d) => d.timestampSec),
    objectives: (match.objectiveWindows ?? []).map((o) => ({
      securedByUs: o.securedByUs,
      allyNearCount: o.allyNearCount,
      enemyNearCount: o.enemyNearCount,
    })),
    players: (match.players ?? []).map((p) => ({
      role: p.role,
      preObjectiveDeaths: p.preObjectiveDeaths,
      costlyDeaths: p.costlyDeaths,
      isolatedDeaths: p.isolatedDeaths,
      teamfightSurvivalRate: p.teamfightSurvivalRate,
      effectiveDamageRatio: p.effectiveDamageRatio,
      damageDealtToTurrets: p.damageDealtToTurrets,
    })),
  };
}

export function buildMemberEntries(
  memberKey: string,
  matches: AnalyzedMatch[],
  evaluateThreeLayer?: ThreeLayerEvaluator
): MemberMatchEntry[] {
  const entries: MemberMatchEntry[] = [];

  for (const match of matches) {
    const me = match.players.find((p) => p.memberKey === memberKey);
    if (!me) continue;
    const enemy = match.enemies?.find((e) => e.role === me.role) ?? null;
    const scorecard = evaluateRoleScorecard(
      toScorecardPlayerInput(me),
      toScorecardEnemyInput(enemy),
      match.gameDurationSec
    );
    const threeLayer = evaluateThreeLayer ? evaluateThreeLayer([match], memberKey, me.role) : null;
    const threeLayerScore = threeLayer?.totalScore ?? scorecard.totalScore;
    const threeLayerGrade = threeLayer?.grade ?? scoreToGradeBand(threeLayerScore).grade;
    const threeLayerCapped = Boolean(threeLayer?.gradeCapped ?? scorecard.gradeCapped);
    const fourPillars = evaluateMatchFourPillars(toWinPillarMatchInput(match));
    const quadrantResult = evaluateQuadrant({
      teamPassCount: fourPillars.passCount,
      playerScore: threeLayerScore,
      playerGrade: threeLayerGrade,
      gradeCapped: threeLayerCapped,
    });
    const archetype = resolveArchetypeMeta(me.championName, me.role);
    const kda = round2((me.kills + me.assists) / Math.max(1, me.deaths));

    entries.push({
      match,
      me,
      enemy,
      scorecard,
      threeLayer,
      threeLayerScore,
      threeLayerGrade,
      threeLayerCapped,
      fourPillars,
      quadrant: { ...QUADRANT_META_MAP[quadrantResult.id], ...quadrantResult },
      archetype,
      kda,
    });
  }

  return entries.sort((a, b) => b.match.gameCreation - a.match.gameCreation);
}

export function computeQuadrantDistribution(
  matches: AnalyzedMatch[],
  memberKey: string
): MemberProfileQuadrantDistribution {
  const inputs: QuadrantEvalInput[] = [];
  for (const match of matches) {
    const me = match.players.find((p) => p.memberKey === memberKey);
    if (!me) continue;
    const enemy = (match.enemies ?? []).find((e) => e.role === me.role) ?? null;
    const fourPillars = evaluateMatchFourPillars(toWinPillarMatchInput(match));
    const scorecard = evaluateRoleScorecard(
      toScorecardPlayerInput(me),
      toScorecardEnemyInput(enemy),
      match.gameDurationSec
    );
    inputs.push({
      teamPassCount: fourPillars.passCount,
      playerScore: scorecard.totalScore,
      playerGrade: scorecard.grade ?? '',
      gradeCapped: Boolean(scorecard.gradeCapped),
    });
  }
  const dist = aggregateQuadrantDistribution(inputs);
  return {
    totalGames: dist.totalGames,
    guardrailCapCount: dist.guardrailCapCount,
    counts: dist.counts,
    rates: dist.rates,
    dominantQuadrant: QUADRANT_META_MAP[dist.dominantQuadrantId],
  };
}
