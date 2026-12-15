import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type AnalyzedMatch,
  type MemberCoachingPoint,
  type MemberGrowthProfile,
  type MemberRadarAxis,
  type PlayerAggregate,
  ROLE_LABELS,
  type Role,
  type TeamAggregateSummary,
} from '../../../shared/model/index.ts';
import {
  buildMemberStrengths,
  buildRadarAxes,
  computePlayerFiveAxes,
  resolvePlaystyleArchetype,
} from './memberGrowthAxes.ts';
import { buildMeaningfulImpact, buildMemberCoreMetrics } from './memberGrowthCoreMetrics.ts';
import {
  buildMemberRecentLogs,
  buildMemberWinLossRows,
  collectTopDeathZones,
  computeMemberWinLossStats,
  type MemberMatchEntry,
} from './memberGrowthLogs.ts';
import { buildMemberGrowthOpportunities } from './memberGrowthWeaknesses.ts';

function prependMeaningfulStrength(
  strengths: MemberCoachingPoint[],
  player: PlayerAggregate,
  valRate: number,
  effRatio: number
): MemberCoachingPoint[] {
  const next = [...strengths];
  if (valRate >= 48 && next.length < 3) {
    next.unshift({
      key: 'str_meaningful_death',
      category: '의미 있는 희생 · 어그로 가치',
      title: '데스 숫자 이면에 숨은 높은 팀 이득 전환율 (가치 있는 데스)',
      evidence: `의미 있는 데스 비중 ${valRate}% (경기당 ${player.avgValueDeaths}회 이득 교환)`,
      potentialMessage:
        '단순 KDA로 보이지 않는 어그로 분산과 오브젝트·한타 교환 기여가 데이터로 확인됩니다.',
    });
  } else if (effRatio >= 62 && next.length < 3) {
    next.unshift({
      key: 'str_effective_dmg',
      category: '고순도 유효 딜 결정력',
      title: '허수 포킹이 아닌 실제 처치로 이어지는 높은 킬 직결 딜 비중',
      evidence: `킬 직결 유효 딜 약 ${effRatio}% · 골드 대비 딜 효율 ${player.avgDamagePerGold}x`,
      potentialMessage: '단순 딜량 그래프보다 실제 한타를 매듭짓는 결정력이 돋보입니다.',
    });
  }
  return next.slice(0, 3);
}

function buildMemberBanner(params: {
  player: PlayerAggregate;
  role: Role;
  roleLabel: string;
  topAxis: MemberRadarAxis;
  lowestAxis: MemberRadarAxis;
  primaryGrowth: MemberCoachingPoint | undefined;
  valRate: number;
  effRatio: number;
}) {
  const { player, role, roleLabel, topAxis, lowestAxis, primaryGrowth, valRate, effRatio } = params;
  const focusCategory = primaryGrowth?.category || lowestAxis.axis;
  const focusTitle = primaryGrowth?.title || lowestAxis.axis;
  const topImprovementTitle = primaryGrowth
    ? `${primaryGrowth.category} · ${primaryGrowth.title}`
    : `${lowestAxis.axis} 집중 보강 필요`;

  let analysisBannerTitle = `데이터 진단 · ${roleLabel} '${topAxis.axis}' 강점 / 최우선 개선 '${focusCategory}'`;
  let analysisBannerSummary = `${player.displayName}님(${roleLabel})은 ${topAxis.axis}(${topAxis.playerScore}점)과 유효 딜 ${effRatio}%·가치 데스 ${valRate}%가 강점인 반면, 데이터상 가장 먼저 고쳐야 할 과제는 "${focusTitle}"입니다.`;

  if (effRatio >= 62 && player.avgDamagePerGold >= 1.05) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 고순도 유효 딜(${effRatio}%) 캐리형 · 보완점 '${focusCategory}'`;
  } else if (valRate >= 50 && (role === 'SUP' || role === 'JUG' || player.avgTankShare >= 26)) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 가치 데스(${valRate}%) 헌신 설계형 · 보완점 '${focusCategory}'`;
  } else if (player.winRate < 45 && player.games >= 3) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 승률 반등 핵심은 '${focusCategory}' 교정`;
    analysisBannerSummary = `최근 ${player.games}경기 승률 ${player.winRate}% 구간에서 강점(${topAxis.axis})은 유지되고 있으나, "${focusTitle}"이(가) 패배 판의 직접 원인으로 확인됩니다.`;
  }

  return {
    analysisBannerTitle,
    analysisBannerSummary,
    topImprovementTitle,
    growthHeadline: `${player.displayName}님(${roleLabel}) 최우선 개선 과제: ${focusTitle}`,
    nextBreakthroughLabel: topImprovementTitle,
  };
}

export function computeMemberGrowthProfile(
  memberKey: string,
  summary: TeamAggregateSummary,
  matches: AnalyzedMatch[]
): MemberGrowthProfile | null {
  const player = summary.memberAggregates[memberKey];
  if (!player) return null;

  const activeMembers = summary.memberOrder
    .map((mk) => summary.memberAggregates[mk])
    .filter((m): m is PlayerAggregate => Boolean(m && m.games > 0));

  const playerAxes = computePlayerFiveAxes(player);
  const radarAxes = buildRadarAxes(player, playerAxes, activeMembers);
  const sortedAxes = [...radarAxes].sort((a, b) => b.playerScore - a.playerScore);
  const topAxis = sortedAxes[0] ?? radarAxes[0];
  const lowestAxis = sortedAxes[sortedAxes.length - 1] ?? radarAxes[0];
  if (!topAxis || !lowestAxis) return null;

  const { playstyleTitle, playstyleSubtitle } = resolvePlaystyleArchetype(topAxis);
  const baseStrengths = buildMemberStrengths(player, playerAxes);

  const memberMatchEntries: MemberMatchEntry[] = matches
    .map((m) => {
      const me = m.players.find((p) => p.memberKey === memberKey);
      return me ? { match: m, me } : null;
    })
    .filter((x): x is MemberMatchEntry => Boolean(x))
    .sort((a, b) => b.match.gameCreation - a.match.gameCreation);

  const winEntries = memberMatchEntries.filter((x) => x.match.win);
  const lossEntries = memberMatchEntries.filter((x) => !x.match.win);
  const wl = computeMemberWinLossStats(winEntries, lossEntries);
  const topDeathZones = collectTopDeathZones(matches, memberKey);

  const role: Role = player.primaryRole || 'MID';
  const roleLabel = ROLE_LABELS[role];
  const growthOpportunities = buildMemberGrowthOpportunities({
    player,
    role,
    wl,
    topDeathZones,
    lowestAxis,
  });

  const primaryGrowth = growthOpportunities[0];
  const winFormula = wl.hasW
    ? `${player.displayName}님은 이긴 판에서 15분 ${formatSigned(wl.wG15)}G · KP ${wl.wKp}% · 고립사 ${wl.wIso}회로 ${roleLabel} 역할을 확실히 수행했습니다.`
    : `승리 표본이 쌓이면 ${player.displayName}님의 승리 공식이 자동으로 도출됩니다.`;
  const reboundCue =
    wl.hasL && wl.hasW
      ? primaryGrowth
        ? `패배 판 반등을 위해 가장 먼저 고쳐야 할 점은 '${primaryGrowth.title}'입니다. (${primaryGrowth.evidence})`
        : `패배 판의 고립사(${wl.lIso}회)와 15분 격차(${formatSigned(wl.lG15)}G)를 승리 판 수준으로 좁히는 것이 핵심입니다.`
      : `${primaryGrowth?.title || `${lowestAxis.axis} 보강`}을 최우선 과제로 잡고 다음 5경기를 점검해 보세요.`;

  const meaningfulImpact = buildMeaningfulImpact(player, role);
  const strengths = prependMeaningfulStrength(
    baseStrengths,
    player,
    meaningfulImpact.valueDeathRate,
    meaningfulImpact.effectiveDamageRatio
  );
  const banner = buildMemberBanner({
    player,
    role,
    roleLabel,
    topAxis,
    lowestAxis,
    primaryGrowth,
    valRate: meaningfulImpact.valueDeathRate,
    effRatio: meaningfulImpact.effectiveDamageRatio,
  });

  return {
    memberKey,
    ...banner,
    playstyleTitle,
    playstyleSubtitle,
    meaningfulImpact,
    coreMetrics: buildMemberCoreMetrics(player, role),
    radarAxes,
    strengths,
    growthOpportunities,
    winCount: winEntries.length,
    lossCount: lossEntries.length,
    winFormula,
    reboundCue,
    winLossRows: buildMemberWinLossRows(wl),
    topDeathZones,
    recentLogs: buildMemberRecentLogs(memberMatchEntries),
  };
}
