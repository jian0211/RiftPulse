import type {
  PlayerAggregate,
  PlayerMatchMetrics,
  TeamAggregateSummary,
} from '../../../shared/model/index.ts';
import { round1, round2 } from './domainAdapters.ts';
import type {
  MemberConditionStat,
  MemberEnemyArchetypeMatchup,
  MemberEnrichedMatchLog,
  MemberMatchEntry,
  MemberRoleBreakdownItem,
  MemberTraitTag,
} from './types.ts';

function buildRiskOrLeadNote(
  me: PlayerMatchMetrics,
  win: boolean,
  roleScore: number,
  quadrantTitle: string
): string | null {
  if (me.preObjectiveDeaths >= 1 && !win) {
    return `${quadrantTitle} · 오브젝트 직전 ${me.preObjectiveDeaths}데스 발생 · 선합류 타이밍 점검 필요`;
  }
  if (me.isolatedDeaths >= 2) {
    return `${quadrantTitle} · 단독 고립사 ${me.isolatedDeaths}회 · 시야 없는 사이드 전진 주의`;
  }
  if (win && roleScore >= 70) {
    return `${quadrantTitle} · 개인 토탈(3계층) ${roleScore}점 · 한타 생존 ${me.teamfightSurvivalRate ?? 55}%로 팀 승리 견인`;
  }
  if (me.goldDiff15 >= 500) {
    return `${quadrantTitle} · 초반 15분 +${me.goldDiff15}G 리드 확보 · 주도권 구간 강점 발휘`;
  }
  if (me.goldDiff15 <= -600) {
    return `${quadrantTitle} · 초반 15분 ${me.goldDiff15}G 열세 · 불리한 매치업 데스 관리 포인트`;
  }
  return null;
}

function buildQuickMatchNote(
  me: PlayerMatchMetrics,
  win: boolean,
  roleScore: number,
  gradeCapped: boolean,
  quadrantTitle: string
): string {
  if (gradeCapped) {
    return '⚠ 기본 의무(L1+L2) 2개↑ 미달로 B 상한 발동 · 성향 지표보다 기본 생존·시야·CS 회복 우선';
  }
  const riskOrLeadNote = buildRiskOrLeadNote(me, win, roleScore, quadrantTitle);
  if (riskOrLeadNote) return riskOrLeadNote;

  if ((me.teamfightSurvivalRate ?? 60) < 48) {
    return `${quadrantTitle} · 한타 생존율 ${me.teamfightSurvivalRate}% 저조 · 교전 포지셔닝 보완 필요`;
  }
  if ((me.effectiveDamageRatio ?? 48) >= 56) {
    return `${quadrantTitle} · 유효 딜 ${me.effectiveDamageRatio}% · 한타 화력 전환 우수`;
  }
  const displaySurvival = me.teamfightSurvivalRate ?? 55;
  return win
    ? `${quadrantTitle} · KP ${me.killParticipation}% · 한타 생존 ${displaySurvival}%로 안정적인 승리 기여`
    : `${quadrantTitle} · KP ${me.killParticipation}% · 한타 생존 ${displaySurvival}% · 중반 오브젝트 합류 복기 추천`;
}

function collectTeamAwardTraits(
  memberKey: string,
  player: PlayerAggregate,
  summary: TeamAggregateSummary
): MemberTraitTag[] {
  const awards: MemberTraitTag[] = [];
  const activeMembers = summary.memberOrder
    .map((mk) => summary.memberAggregates[mk])
    .filter((m): m is PlayerAggregate => Boolean(m && m.games >= 3));

  if (activeMembers.length < 2 || player.games < 3) return awards;

  const isTop = (fn: (m: PlayerAggregate) => number): boolean => {
    const sorted = [...activeMembers].sort((a, b) => fn(b) - fn(a));
    const first = sorted[0];
    const second = sorted[1];
    return Boolean(first && second && first.memberKey === memberKey && fn(first) > fn(second));
  };

  if (isTop((m) => m.avgGoldDiff15) && player.avgGoldDiff15 > 0) {
    awards.push({
      key: 'award_g15',
      label: '팀 내 라인전 1위',
      detail: `15분 평균 +${player.avgGoldDiff15}G로 팀 최고 초반 주도권`,
      tone: 'award',
    });
  }
  if (isTop((m) => m.avgKda)) {
    awards.push({
      key: 'award_kda',
      label: '팀 내 KDA 1위',
      detail: `평균 KDA ${player.avgKda}로 팀 최상위 전투 효율`,
      tone: 'award',
    });
  }
  if (isTop((m) => m.avgKp)) {
    awards.push({
      key: 'award_kp',
      label: '팀 내 합류왕',
      detail: `평균 킬 관여율 ${player.avgKp}%로 팀 1위`,
      tone: 'award',
    });
  }
  if (isTop((m) => m.avgVspm)) {
    awards.push({
      key: 'award_vision',
      label: '팀 내 시야 1위',
      detail: `분당 시야 점수 ${player.avgVspm} · 적 와드 제거 ${player.avgWardsCleared}개`,
      tone: 'award',
    });
  }
  if (isTop((m) => m.avgSoloKills) && player.avgSoloKills >= 0.6) {
    awards.push({
      key: 'award_solo',
      label: '솔로킬 사냥꾼',
      detail: `경기당 평균 솔로킬 ${player.avgSoloKills}회로 팀 1위`,
      tone: 'award',
    });
  }

  return awards;
}

function collectStrengthTraits(player: PlayerAggregate): MemberTraitTag[] {
  const strengths: MemberTraitTag[] = [];
  if (player.avgGoldDiff15 >= 280) {
    strengths.push({
      key: 'str_lane',
      label: '초반 라인전 강자',
      detail: `15분 평균 +${player.avgGoldDiff15}G · CS +${player.avgCsDiff15}`,
      tone: 'strength',
    });
  }
  if (player.avgTeamfightSurvivalRate >= 64) {
    strengths.push({
      key: 'str_tf_surv',
      label: '한타 생존력 우수',
      detail: `한타 생존율 ${player.avgTeamfightSurvivalRate}%`,
      tone: 'strength',
    });
  }
  if (player.avgDamagePerGold >= 1.1 || player.avgEffectiveDamageRatio >= 55) {
    strengths.push({
      key: 'str_dpg',
      label: '고효율 유효 딜러',
      detail: `유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x`,
      tone: 'strength',
    });
  }
  if ((player.primaryRole === 'SUP' || player.primaryRole === 'JUG') && player.avgVspm >= 2.0) {
    strengths.push({
      key: 'str_vspm',
      label: '시야 장악 모범생',
      detail: `분당 시야 점수 ${player.avgVspm} (공통 KPI 기준 ≥ 2.0)`,
      tone: 'strength',
    });
  }
  return strengths;
}

function collectNeutralTraits(
  roleBreakdown: MemberRoleBreakdownItem[],
  sides: MemberConditionStat[]
): MemberTraitTag[] {
  const neutrals: MemberTraitTag[] = [];
  const mainRole = roleBreakdown[0];
  if (roleBreakdown.length >= 4) {
    neutrals.push({
      key: 'neu_flex',
      label: `${roleBreakdown.length}포지션 올라운더`,
      detail: `${roleBreakdown.map((r) => r.label).join(' · ')} 소화`,
      tone: 'neutral',
    });
  } else if (mainRole && mainRole.pickRate >= 70) {
    neutrals.push({
      key: 'neu_main',
      label: `${mainRole.label} 전문`,
      detail: `${mainRole.label} 비중 ${mainRole.pickRate}%`,
      tone: 'neutral',
    });
  }

  const blueSide = sides[0];
  const redSide = sides[1];
  if (blueSide && redSide && blueSide.games >= 4 && redSide.games >= 4) {
    if (blueSide.winRate - redSide.winRate >= 20) {
      neutrals.push({
        key: 'neu_blue',
        label: '블루 진영 강세',
        detail: `블루 ${blueSide.winRate}% vs 레드 ${redSide.winRate}%`,
        tone: 'neutral',
      });
    } else if (redSide.winRate - blueSide.winRate >= 20) {
      neutrals.push({
        key: 'neu_red',
        label: '레드 진영 강세',
        detail: `레드 ${redSide.winRate}% vs 블루 ${blueSide.winRate}%`,
        tone: 'neutral',
      });
    }
  }
  return neutrals;
}

function collectCautionTraits(
  player: PlayerAggregate,
  weakestArchetype: MemberEnemyArchetypeMatchup | null
): MemberTraitTag[] {
  const cautions: MemberTraitTag[] = [];
  if (player.avgPreObjectiveDeaths >= 0.55) {
    cautions.push({
      key: 'caut_preobj',
      label: '오브젝트 직전 데스 주의',
      detail: `경기당 ${player.avgPreObjectiveDeaths}회 오브젝트 직전 사망`,
      tone: 'caution',
    });
  }
  if (player.avgIsolatedDeaths >= 1.45) {
    cautions.push({
      key: 'caut_iso',
      label: '단독 고립사 주의',
      detail: `경기당 고립사 ${player.avgIsolatedDeaths}회 (전체의 ${player.isolatedDeathRate}%)`,
      tone: 'caution',
    });
  }
  if (player.avgTeamfightSurvivalRate < 50) {
    cautions.push({
      key: 'caut_surv',
      label: '한타 생존율 보강',
      detail: `평균 한타 생존율 ${player.avgTeamfightSurvivalRate}% (목표 ≥ 58%)`,
      tone: 'caution',
    });
  }
  if (player.avgGoldDiff15 <= -350) {
    cautions.push({
      key: 'caut_lane',
      label: '초반 라인전 열세',
      detail: `15분 평균 ${player.avgGoldDiff15}G`,
      tone: 'caution',
    });
  }
  if (weakestArchetype && weakestArchetype.games >= 2 && weakestArchetype.winRate <= 35) {
    cautions.push({
      key: 'caut_arch',
      label: `${weakestArchetype.shortTag} 상대 약세`,
      detail: `상대 ${weakestArchetype.label} 맞라인 승률 ${weakestArchetype.winRate}% (${weakestArchetype.games}경기)`,
      tone: 'caution',
    });
  }
  return cautions;
}

export function computeMemberTraits(params: {
  memberKey: string;
  player: PlayerAggregate;
  summary: TeamAggregateSummary;
  roleBreakdown: MemberRoleBreakdownItem[];
  sides: MemberConditionStat[];
  weakestArchetype: MemberEnemyArchetypeMatchup | null;
}): MemberTraitTag[] {
  const awards = collectTeamAwardTraits(params.memberKey, params.player, params.summary);
  const strengths = collectStrengthTraits(params.player);
  const neutrals = collectNeutralTraits(params.roleBreakdown, params.sides);
  const cautions = collectCautionTraits(params.player, params.weakestArchetype);

  return [
    ...awards.slice(0, 2),
    ...strengths.slice(0, 2),
    ...neutrals.slice(0, 1),
    ...cautions.slice(0, 2),
  ].slice(0, 6);
}

export function buildEnrichedMatchLogs(entries: MemberMatchEntry[]): MemberEnrichedMatchLog[] {
  return entries.map((e) => ({
    matchId: e.match.matchId,
    gameCreation: e.match.gameCreation,
    gameDurationSec: e.match.gameDurationSec,
    gameVersion: e.match.gameVersion,
    win: e.match.win,
    ourTeamId: e.match.ourTeamId,
    role: e.me.role,
    championName: e.me.championName,
    archetypeTag: e.archetype.shortTag,
    enemyChampionName: e.enemy?.championName ?? null,
    enemyKills: e.enemy?.kills,
    enemyDeaths: e.enemy?.deaths,
    enemyAssists: e.enemy?.assists,
    kills: e.me.kills,
    deaths: e.me.deaths,
    assists: e.me.assists,
    kda: e.kda,
    cspm: round1(e.me.cspm ?? 0),
    goldDiff15: e.me.goldDiff15,
    csDiff15: round1(e.me.csDiff15),
    damageShare: e.me.damageShare,
    killParticipation: e.me.killParticipation,
    controlWardsBought: e.me.controlWardsBought,
    visionScore: e.me.visionScore,
    vspm: round2(e.me.vspm),
    teamfightSurvivalRate: e.me.teamfightSurvivalRate ?? 55,
    isolatedDeaths: e.me.isolatedDeaths,
    preObjectiveDeaths: e.me.preObjectiveDeaths,
    roleScore: e.threeLayerScore,
    coreScore: e.threeLayer
      ? e.threeLayer.commonScore + e.threeLayer.roleScore
      : e.scorecard.coreScore,
    archetypeScore: e.threeLayer ? e.threeLayer.archetypeScore : e.scorecard.archetypeScore,
    roleGrade: e.threeLayerGrade,
    gradeCapped: e.threeLayerCapped,
    fourPillarPassCount: e.fourPillars.passCount,
    quadrantId: e.quadrant.id,
    quadrantShortLabel: e.quadrant.shortLabel,
    quadrantPillClass: e.quadrant.pillClass,
    growthNote: buildQuickMatchNote(
      e.me,
      e.match.win,
      e.threeLayerScore,
      e.threeLayerCapped,
      e.quadrant.shortLabel
    ),
  }));
}
