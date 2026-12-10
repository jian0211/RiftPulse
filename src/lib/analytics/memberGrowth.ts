import { ROLE_LABELS, ROLES } from '../../types/analytics.ts';
import type {
  AnalyzedMatch,
  MemberCoachingPoint,
  MemberCoreMetricCard,
  MemberGrowthProfile,
  MemberRadarAxis,
  MemberRecentMatchLog,
  MemberWinLossCompareRow,
  PlayerAggregate,
  Role,
  TeamAggregateSummary,
} from '../../types/analytics.ts';
import { formatSigned } from './formatters.ts';

function clampScore(val: number): number {
  return Math.max(22, Math.min(98, Math.round(val)));
}

const ROLE_VSPM_BASE: Record<Role, number> = {
  TOP: 0.85,
  JUG: 1.2,
  MID: 0.85,
  ADC: 0.8,
  SUP: 2.2,
};

const ROLE_WARD_CLEAR_BASE: Record<Role, number> = {
  TOP: 2.4,
  JUG: 5.2,
  MID: 3.1,
  ADC: 3.8,
  SUP: 7.5,
};

const ROLE_CSPM_BASE: Record<Role, number> = {
  TOP: 6.6,
  JUG: 5.8,
  MID: 6.8,
  ADC: 7.2,
  SUP: 1.2,
};

function roleWeightedBaseline(p: PlayerAggregate, byRole: Record<Role, number>): number {
  let totalGames = 0;
  let weightedSum = 0;
  for (const r of ROLES) {
    const count = p.roleCounts?.[r] ?? 0;
    if (count > 0) {
      totalGames += count;
      weightedSum += count * byRole[r];
    }
  }
  if (totalGames > 0) return weightedSum / totalGames;
  return byRole[p.primaryRole || 'MID'];
}

function computePlayerFiveAxes(p: PlayerAggregate): {
  laning: number;
  vision: number;
  survivability: number;
  tempo: number;
  impact: number;
} {
  // 1. Laning 주도력 (순수 15분 골드/CS/경험치 격차 — 시즌 2026 전체 포탑 방패 누적 왜곡 제거)
  const laning = clampScore(
    58 + p.avgGoldDiff15 / 35 + p.avgCsDiff15 * 0.85 + p.avgXpDiff15 / 120
  );

  // 2. 시야 기여도 (포지션 출전 비율 가중 VSPM + 적 와드 제거, 기준치 1.0배 = 58점 중심)
  const vspmBase = roleWeightedBaseline(p, ROLE_VSPM_BASE);
  const clearBase = roleWeightedBaseline(p, ROLE_WARD_CLEAR_BASE);
  const vspmRatio = vspmBase > 0 ? p.avgVspm / vspmBase : 1;
  const clearRatio = clearBase > 0 ? p.avgWardsCleared / clearBase : 1;
  const vision = clampScore(
    58 +
      Math.max(-0.8, Math.min(0.9, vspmRatio - 1)) * 32 +
      Math.max(-0.8, Math.min(0.9, clearRatio - 1)) * 18
  );

  // 3. 생존 · 안정성 (한타 생존율 + 오브젝트 직전/고립/손해 데스 억제, 기준치 = 58점 중심)
  const survivability = clampScore(
    58 +
      (p.avgTeamfightSurvivalRate - 58) * 1.1 -
      (p.avgIsolatedDeaths - 2.0) * 10 -
      (p.avgPreObjectiveDeaths - 0.9) * 14 -
      (p.avgCostlyDeaths - 2.3) * 5
  );

  // 4. 성장 · 오브젝트 템포 (포지션 비율 가중 CSPM 또는 서폿 KP + 포탑/오브젝트 전환)
  const cspmBase = roleWeightedBaseline(p, ROLE_CSPM_BASE);
  const tempo =
    p.primaryRole === 'SUP'
      ? clampScore(50 + (p.avgKp - 52) * 1.0 + (p.avgCcSeconds - 30) * 0.45)
      : clampScore(
          54 +
            (p.avgCspm - cspmBase) * 10 +
            Math.min(14, (p.avgTurretDamage + p.avgObjectiveDamage) / 1400)
        );

  // 5. 교전 · 전환 효율 (유효 딜 비율, 딜/골드 효율, 앞라인 피해 흡수, KP%)
  const roleEff =
    p.primaryRole === 'SUP'
      ? (p.avgKp - 55) * 0.9 + p.avgTankShare * 0.5
      : p.primaryRole === 'TOP'
        ? (p.avgEffectiveDamageRatio - 48) * 0.7 +
          (p.avgDamagePerGold - 0.85) * 32 +
          (p.avgTankShare - 22) * 0.7
        : (p.avgEffectiveDamageRatio - 48) * 0.8 +
          (p.avgDamagePerGold - 0.9) * 38 +
          (p.avgKp - 55) * 0.5;
  const impact = clampScore(58 + roleEff);

  return { laning, vision, survivability, tempo, impact };
}

function getZoneSafetyTip(zoneLabel: string): string {
  if (zoneLabel.includes('바론') || zoneLabel.includes('유충')) {
    return '바론·유충 둥지 진입 전 팀원 2명 이상 합류와 강가 진입 각을 먼저 확인하면 생존율이 크게 올라갑니다.';
  }
  if (zoneLabel.includes('드래곤')) {
    return '드래곤 생성 50초 전 라인 정리 후 본대와 함께 먼저 합류하면 불리한 각도로 물리는 상황을 크게 줄일 수 있습니다.';
  }
  if (zoneLabel.includes('사이드')) {
    return '사이드 라인에서는 상대 핵심 2명이 미니맵에서 사라졌을 때 한 웨이브만 욕심을 줄이면 성장 템포를 완벽히 지킬 수 있습니다.';
  }
  if (zoneLabel.includes('정글')) {
    return '상대 정글 진입 전 아군 미드·사이드 라인 주도권을 먼저 체크하면 안전하게 이득을 굴릴 수 있습니다.';
  }
  return '교전 전 아군과의 거리와 스킬 쿨타임을 한 박자 맞추면 훨씬 안정적인 포지셔닝이 가능합니다.';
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
  const teamAxesList = activeMembers.map((m) => computePlayerFiveAxes(m));
  const avgAxis = (k: keyof typeof playerAxes) =>
    teamAxesList.length > 0
      ? Math.round(teamAxesList.reduce((s, a) => s + a[k], 0) / teamAxesList.length)
      : 60;

  const radarAxes: MemberRadarAxis[] = [
    {
      axis: '라인전 주도력',
      playerScore: playerAxes.laning,
      teamAvgScore: avgAxis('laning'),
      rawLabel: `15분 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}`,
    },
    {
      axis: '시야 기여도',
      playerScore: playerAxes.vision,
      teamAvgScore: avgAxis('vision'),
      rawLabel: `VSPM ${player.avgVspm} · 와드 제거 ${player.avgWardsCleared}개`,
    },
    {
      axis: '생존 · 안정성',
      playerScore: playerAxes.survivability,
      teamAvgScore: avgAxis('survivability'),
      rawLabel: `한타 생존 ${player.avgTeamfightSurvivalRate}% · 직전 ${player.avgPreObjectiveDeaths}회`,
    },
    {
      axis: '성장 · 철거 템포',
      playerScore: playerAxes.tempo,
      teamAvgScore: avgAxis('tempo'),
      rawLabel:
        player.primaryRole === 'SUP'
          ? `KP ${player.avgKp}% · CC ${player.avgCcSeconds}초`
          : `CSPM ${player.avgCspm} · 포탑 ${(player.avgTurretDamage / 1000).toFixed(1)}k`,
    },
    {
      axis: '교전 · 전환',
      playerScore: playerAxes.impact,
      teamAvgScore: avgAxis('impact'),
      rawLabel: `유효 딜 ${player.avgEffectiveDamageRatio}% · 딜효율 ${player.avgDamagePerGold}x`,
    },
  ];

  // Determine encouraging playstyle archetype from strongest axis
  const sortedAxes = [...radarAxes].sort((a, b) => b.playerScore - a.playerScore);
  const topAxis = sortedAxes[0];
  const lowestAxis = sortedAxes[sortedAxes.length - 1];

  let playstyleTitle = '균형 잡힌 팀 올라운더';
  let playstyleSubtitle =
    '특정 영역에 치우치지 않고 팀 조합에 맞춰 안정적으로 빈틈을 메워주는 유연한 플레이어입니다.';

  if (topAxis.axis === '라인전 주도력') {
    playstyleTitle = '초반 주도권 선도형 · 라인전 강자';
    playstyleSubtitle =
      '초반 15분 라인전부터 상대보다 한 발 앞서 성장하며 팀에 스노우볼 출발점을 만들어주는 스타일입니다.';
  } else if (topAxis.axis === '시야 기여도') {
    playstyleTitle = '맵 장악 설계형 · 시야 리더';
    playstyleSubtitle =
      '높은 분당 시야 점수와 와드 제거로 팀원들이 자신 있게 한타를 열 수 있도록 판을 깔아주는 스타일입니다.';
  } else if (topAxis.axis === '생존 · 안정성') {
    playstyleTitle = '안정적 흐름 유지형 · 신뢰할 수 있는 축';
    playstyleSubtitle =
      '한타 생존율과 오브젝트 직전 안정성이 높아 결정적인 타이밍마다 팀의 축을 지켜내는 스타일입니다.';
  } else if (topAxis.axis === '성장 · 철거 템포') {
    playstyleTitle = '성장·운영 템포형 · 전환 스페셜리스트';
    playstyleSubtitle =
      '안정적인 CS 수급과 교전 후 포탑·오브젝트 전환 속도로 팀 운영에 힘을 싣는 스타일입니다.';
  } else if (topAxis.axis === '교전 · 전환') {
    playstyleTitle = '한타 화력 전환형 · 클러치 플레이메이커';
    playstyleSubtitle =
      '투자받은 골드 이상의 유효 딜·탱킹·교전 기여를 뽑아내며 한타에서 존재감을 확실히 보여주는 스타일입니다.';
  }

  // Build Strengths (always 2~3 concrete encouraging points — NO noise metrics)
  const strengthCandidates: Array<MemberCoachingPoint & { score: number }> = [];

  if (player.avgGoldDiff15 >= 120 || player.avgCsDiff15 >= 3) {
    strengthCandidates.push({
      key: 'str_laning',
      category: '초반 라인전 강점',
      title: '초반 15분부터 상대를 앞서는 확실한 라인전 기본기',
      evidence: `15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)} · 방패 ${player.avgTurretPlates}개`,
      potentialMessage:
        '이미 초반 주도권을 잡는 능력이 탄탄합니다. 이 리드를 첫 유충·드래곤 선합류로 연결하면 팀 전체 승률을 끌어올리는 핵심 엔진이 됩니다.',
      score: playerAxes.laning + 12,
    });
  }

  if (player.avgDamagePerGold >= 1.05 || player.avgEffectiveDamageRatio >= 54 || player.avgKp >= 65) {
    strengthCandidates.push({
      key: 'str_impact',
      category: '교전 · 전환 효율',
      title: '팀 싸움에서 높은 존재감과 뛰어난 유효 화력 전환력',
      evidence: `유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%`,
      potentialMessage:
        '허수 딜 없이 실제 킬과 교전 승리로 이어지는 영향력이 뚜렷합니다. 한타 생존이 받쳐주면 캐리력이 폭발할 잠재력이 큽니다.',
      score: playerAxes.impact + 10,
    });
  }

  const expectedVspm = roleWeightedBaseline(player, ROLE_VSPM_BASE);
  if (expectedVspm > 0 && player.avgVspm >= expectedVspm * 1.1) {
    strengthCandidates.push({
      key: 'str_vision',
      category: '시야 장악력 (VSPM)',
      title: '높은 분당 시야 점수와 와드 제거로 맵 주도권을 지원하는 습관',
      evidence: `VSPM ${player.avgVspm}/분 (포지션 기대치 ${expectedVspm.toFixed(2)}) · 적 와드 제거 ${player.avgWardsCleared}개`,
      potentialMessage:
        '꾸준한 시야 장악력을 갖추고 있어 오브젝트 선합류 콜의 중심 역할을 맡기 좋습니다.',
      score: playerAxes.vision + 10,
    });
  }

  if (
    player.avgTeamfightSurvivalRate >= 60 ||
    (player.avgPreObjectiveDeaths <= 0.5 && player.avgIsolatedDeaths <= 1.2)
  ) {
    strengthCandidates.push({
      key: 'str_survival',
      category: '한타 생존 · 리스크 억제',
      title: '한타 생존과 오브젝트 직전 자리 지키기가 탄탄한 안정성',
      evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% · 고립사 ${player.avgIsolatedDeaths}회 · 직전 데스 ${player.avgPreObjectiveDeaths}회`,
      potentialMessage:
        '결정적인 타이밍에 먼저 잘리지 않고 교전에서 살아남아 포탑·바론으로 게임을 마무리하는 힘이 큽니다.',
      score: playerAxes.survivability + 8,
    });
  }

  if (player.avgTurretDamage >= 3500 || player.avgObjectiveDamage >= 15000) {
    strengthCandidates.push({
      key: 'str_siege',
      category: '오브젝트 · 철거 전환',
      title: '교전 승리 후 포탑·오브젝트 철거로 이득을 굳히는 마무리 템포',
      evidence: `포탑 딜 ${player.avgTurretDamage.toLocaleString()} · 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}`,
      potentialMessage:
        '킬 교환에서 그치지 않고 실제 건물과 오브젝트로 게임을 닫는 운영 전환력이 돋보입니다.',
      score: playerAxes.tempo + 8,
    });
  }

  if (player.avgTankShare >= 26) {
    strengthCandidates.push({
      key: 'str_frontline',
      category: '앞라인 헌신도',
      title: '팀의 딜각을 열어주는 든든한 앞라인 피해 흡수력',
      evidence: `팀 내 피해 흡수 비중 ${player.avgTankShare}% · KP ${player.avgKp}%`,
      potentialMessage:
        '한타 구도에서 앞선을 든든하게 버텨줘 팀 딜러진이 편하게 화력을 쏟을 수 있게 만드는 귀중한 강점입니다.',
      score: 76,
    });
  }

  const bestChamp = [...player.champions].sort((a, b) => b.winRate - a.winRate || b.games - a.games)[0];
  if (bestChamp && bestChamp.games >= 1) {
    strengthCandidates.push({
      key: 'str_champ',
      category: '주력 챔피언 숙련도',
      title: `${bestChamp.championName} 픽에서 드러나는 높은 경기 이해도와 잠재력`,
      evidence: `${bestChamp.championName} ${bestChamp.games}경기 · 승률 ${bestChamp.winRate}% · KDA ${bestChamp.kda}`,
      potentialMessage:
        '익숙한 주력 챔피언을 잡았을 때 안정적인 경기력이 나오고 있습니다. 비슷한 역할군의 2~3챔프 풀로 확장하면 밴픽 대응력이 크게 올라갑니다.',
      score: 68 + (bestChamp.winRate >= 50 ? 8 : 0),
    });
  }

  if (strengthCandidates.length < 2) {
    strengthCandidates.push({
      key: 'str_flexibility',
      category: '팀 기여 · 유연성',
      title: `${player.roleSummary} 포지션에서 꾸준히 팀과 호흡을 맞추는 성장 기반`,
      evidence: `최근 ${player.games}경기 출전 · 평균 KDA ${player.avgKda} · KP ${player.avgKp}%`,
      potentialMessage:
        '팀과 함께 경기를 소화하며 데이터를 쌓아가고 있는 단계입니다. 작은 습관 1~2개만 고정하면 지표 전반이 빠르게 상승할 잠재력이 큽니다.',
      score: 62,
    });
  }

  const strengths: MemberCoachingPoint[] = strengthCandidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _s, ...rest }) => rest);

  // Personal Win vs Loss split (computed FIRST so individualized weaknesses use real personal W-vs-L collapses)
  const memberMatchEntries = matches
    .map((m) => {
      const me = m.players.find((p) => p.memberKey === memberKey);
      return me ? { match: m, me } : null;
    })
    .filter((x): x is { match: AnalyzedMatch; me: AnalyzedMatch['players'][number] } =>
      Boolean(x)
    )
    .sort((a, b) => b.match.gameCreation - a.match.gameCreation);

  const winEntries = memberMatchEntries.filter((x) => x.match.win);
  const lossEntries = memberMatchEntries.filter((x) => !x.match.win);

  const avgOf = (
    list: typeof memberMatchEntries,
    fn: (x: (typeof memberMatchEntries)[number]) => number,
    decimals = 1
  ) => {
    if (list.length === 0) return 0;
    const val = list.reduce((s, x) => s + fn(x), 0) / list.length;
    return Number(val.toFixed(decimals));
  };

  const calcKda = (list: typeof memberMatchEntries) => {
    if (list.length === 0) return 0;
    const k = list.reduce((s, x) => s + x.me.kills, 0);
    const d = list.reduce((s, x) => s + x.me.deaths, 0);
    const a = list.reduce((s, x) => s + x.me.assists, 0);
    return Number(((k + a) / Math.max(1, d)).toFixed(2));
  };

  const hasW = winEntries.length > 0;
  const hasL = lossEntries.length > 0;

  const wKda = calcKda(winEntries);
  const lKda = calcKda(lossEntries);
  const wG15 = Math.round(avgOf(winEntries, (x) => x.me.goldDiff15, 0));
  const lG15 = Math.round(avgOf(lossEntries, (x) => x.me.goldDiff15, 0));
  const wCs15 = avgOf(winEntries, (x) => x.me.csDiff15, 1);
  const lCs15 = avgOf(lossEntries, (x) => x.me.csDiff15, 1);
  const wCw = avgOf(winEntries, (x) => x.me.controlWardsBought, 1);
  const lCw = avgOf(lossEntries, (x) => x.me.controlWardsBought, 1);
  const wIso = avgOf(winEntries, (x) => x.me.isolatedDeaths, 1);
  const lIso = avgOf(lossEntries, (x) => x.me.isolatedDeaths, 1);
  const wPreObj = avgOf(winEntries, (x) => x.me.preObjectiveDeaths, 1);
  const lPreObj = avgOf(lossEntries, (x) => x.me.preObjectiveDeaths, 1);
  const wKp = Math.round(avgOf(winEntries, (x) => x.me.killParticipation, 0));
  const lKp = Math.round(avgOf(lossEntries, (x) => x.me.killParticipation, 0));
  const wCspm = avgOf(winEntries, (x) => x.me.cspm ?? 0, 1);
  const lCspm = avgOf(lossEntries, (x) => x.me.cspm ?? 0, 1);

  // Personal top death zones
  const zoneMap = new Map<string, number>();
  matches.forEach((m) => {
    m.deathEvents
      .filter((d) => d.victimMemberKey === memberKey)
      .forEach((d) => {
        zoneMap.set(d.zoneLabel, (zoneMap.get(d.zoneLabel) || 0) + 1);
      });
  });

  const topDeathZones = Array.from(zoneMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([zoneLabel, count]) => ({
      zoneLabel,
      count,
      tip: getZoneSafetyTip(zoneLabel),
    }));

  // --- 4 New Core Real-Match Metric Group Cards (Role-Aware Benchmarks) ---
  const role: Role = player.primaryRole || 'MID';
  const roleLabel = ROLE_LABELS[role];
  const expectedCspm =
    role === 'ADC' ? 7.2 : role === 'MID' ? 6.8 : role === 'TOP' ? 6.6 : role === 'JUG' ? 5.6 : 1.2;
  const expectedObjDmg =
    role === 'JUG' ? 16000 : role === 'ADC' ? 9500 : role === 'TOP' ? 7000 : role === 'MID' ? 6500 : 2500;
  const expectedTurretDmg =
    role === 'ADC' ? 3500 : role === 'TOP' ? 3600 : role === 'MID' ? 2400 : role === 'JUG' ? 1400 : 700;
  const expectedCcSec =
    role === 'SUP' ? 36 : role === 'JUG' ? 22 : role === 'TOP' ? 20 : role === 'MID' ? 18 : 10;

  const objScore =
    (player.avgObjectiveDamage >= expectedObjDmg ? 1 : player.avgObjectiveDamage < expectedObjDmg * 0.65 ? -1 : 0) +
    (player.avgTurretDamage >= expectedTurretDmg ? 1 : player.avgTurretDamage < expectedTurretDmg * 0.6 ? -1 : 0);
  const combatScore =
    (player.avgTeamfightSurvivalRate >= 64 ? 1 : player.avgTeamfightSurvivalRate < 48 ? -1 : 0) +
    (player.avgCcSeconds >= expectedCcSec ? 1 : player.avgCcSeconds < expectedCcSec * 0.6 ? -1 : 0);
  const tempoScore =
    role === 'SUP'
      ? player.avgVspm >= 1.8
        ? 1
        : player.avgVspm < 1.35
          ? -1
          : 0
      : player.avgCspm >= expectedCspm
        ? 1
        : player.avgCspm < expectedCspm - 1.1
          ? -1
          : 0;
  const laneImpactScore =
    (player.avgGoldDiff15 >= 250 ? 1 : player.avgGoldDiff15 <= -350 ? -1 : 0) +
    (player.avgSoloKills >= 0.7 || player.avgCsDiff15 >= 5 ? 1 : 0);

  const toVerdict = (s: number): { verdict: 'strong' | 'average' | 'weak'; label: string } =>
    s >= 1
      ? { verdict: 'strong', label: `${roleLabel} 기준 상위` }
      : s <= -1
        ? { verdict: 'weak', label: '보완 필요' }
        : { verdict: 'average', label: '적정 수준' };

  const objV = toVerdict(objScore);
  const combatV = toVerdict(combatScore);
  const tempoV = toVerdict(tempoScore);
  const laneV = toVerdict(laneImpactScore);

  const coreMetrics: MemberCoreMetricCard[] = [
    {
      key: 'objectives',
      title: '오브젝트 · 포탑 기여도',
      primaryLabel: role === 'JUG' ? '경기당 오브젝트 딜' : '경기당 포탑 · 오브젝트 딜',
      primaryValue:
        role === 'JUG'
          ? `${player.avgObjectiveDamage.toLocaleString()}`
          : `${(player.avgTurretDamage + player.avgObjectiveDamage).toLocaleString()}`,
      subMetrics: [
        { label: '오브젝트 딜', value: player.avgObjectiveDamage.toLocaleString() },
        { label: '포탑 딜', value: player.avgTurretDamage.toLocaleString() },
        { label: '방패 채굴', value: `${player.avgTurretPlates}개` },
      ],
      verdict: objV.verdict,
      verdictLabel: objV.label,
      commentary:
        objV.verdict === 'weak'
          ? role === 'ADC'
            ? `원딜 포지션 대비 포탑 딜(${player.avgTurretDamage.toLocaleString()})·오브젝트 딜(${player.avgObjectiveDamage.toLocaleString()})이 낮습니다. 한타 승리 후 킬 추격보다 포탑·용 타격을 먼저 챙겨야 합니다.`
            : role === 'JUG'
              ? `정글 기준 오브젝트 딜(${player.avgObjectiveDamage.toLocaleString()})이 기대치(${expectedObjDmg.toLocaleString()}) 아래입니다. 유충·드래곤 선합류 타이밍을 앞당겨야 합니다.`
              : `교전 승리 이후 포탑(${player.avgTurretDamage.toLocaleString()})·방패(${player.avgTurretPlates}개) 환전 효율을 높여야 승리로 굳어집니다.`
          : `경기당 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()} · 포탑 딜 ${player.avgTurretDamage.toLocaleString()}로 ${roleLabel} 역할을 실속 있게 수행 중입니다.`,
    },
    {
      key: 'combat_control',
      title: '교전 제어력 · 한타 생존',
      primaryLabel: role === 'SUP' ? '평균 CC 제어 시간' : '한타 생존율',
      primaryValue:
        role === 'SUP'
          ? `${player.avgCcSeconds}초`
          : `${player.avgTeamfightSurvivalRate}%`,
      subMetrics: [
        { label: 'CC 시간', value: `${player.avgCcSeconds}초` },
        { label: '유효 딜', value: `${player.avgEffectiveDamageRatio}%` },
        { label: '한타 생존율', value: `${player.avgTeamfightSurvivalRate}%` },
      ],
      verdict: combatV.verdict,
      verdictLabel: combatV.label,
      commentary:
        combatV.verdict === 'weak'
          ? role === 'ADC' || role === 'MID'
            ? `핵심 딜러인데 한타 생존율이 ${player.avgTeamfightSurvivalRate}%로 낮습니다. 상대 진입기 빠지기 전 앞포지션에서 먼저 끊기는 빈도를 줄여야 딜 지속력이 살아납니다.`
            : `CC 시간 ${player.avgCcSeconds}초 · 한타 생존율 ${player.avgTeamfightSurvivalRate}%로 아군 진영 보호 및 선진입 효율 보강이 필요합니다.`
          : `한타 생존율 ${player.avgTeamfightSurvivalRate}% · CC ${player.avgCcSeconds}초 · 유효 딜 ${player.avgEffectiveDamageRatio}%로 교전 안정감이 확보되어 있습니다.`,
    },
    {
      key: 'tempo',
      title: role === 'SUP' ? '시야 장악 · 와드 제거' : '성장 템포 · 자원 관리',
      primaryLabel: role === 'SUP' ? '분당 시야 점수 (VSPM)' : '분당 CS (CSPM)',
      primaryValue:
        role === 'SUP' ? `${player.avgVspm}/분` : `${player.avgCspm}`,
      subMetrics:
        role === 'SUP'
          ? [
              { label: '와드 제거', value: `${player.avgWardsCleared}개` },
              { label: '킬 관여율', value: `${player.avgKp}%` },
              { label: '손해 데스', value: `${player.avgCostlyDeaths}회` },
            ]
          : [
              { label: '분당 골드', value: `${player.avgGpm}G` },
              { label: '15분 경험치', value: `${formatSigned(player.avgXpDiff15)}` },
              { label: '손해 데스', value: `${player.avgCostlyDeaths}회` },
            ],
      verdict: tempoV.verdict,
      verdictLabel: tempoV.label,
      commentary:
        tempoV.verdict === 'weak'
          ? role === 'SUP'
            ? `서폿 분당 시야 점수(VSPM ${player.avgVspm})가 기본 의무 기준(1.80+) 아래입니다. 서폿 퀘스트 직후 렌즈 전환과 오브젝트 주변 와드 제거를 우선하세요.`
            : `${roleLabel} 평균 CSPM ${player.avgCspm}(권장 ${expectedCspm}+)로 중반 성장 템포가 밀립니다. 교전 사이사이 사이드·미드 웨이브 수급을 놓치지 마세요.`
          : role === 'SUP'
            ? `분당 시야 ${player.avgVspm} · 와드 제거 ${player.avgWardsCleared}개 · KP ${player.avgKp}%로 서폿 기본 의무를 안정적으로 수행 중입니다.`
            : `분당 ${player.avgGpm}G · CSPM ${player.avgCspm} · 15분 경험치 ${formatSigned(player.avgXpDiff15)}로 안정적인 성장 곡선을 유지 중입니다.`,
    },
    {
      key: 'laning_impact',
      title: '라인전 1:1 · 초반 기반',
      primaryLabel: '15분 맞라인 골드차',
      primaryValue: `${formatSigned(player.avgGoldDiff15)}G`,
      subMetrics: [
        { label: '15분 CS', value: `${formatSigned(player.avgCsDiff15, 1)}` },
        { label: '10분 골드', value: `${formatSigned(player.avgGoldDiff10)}G` },
        { label: '솔로킬', value: `${player.avgSoloKills}회` },
      ],
      verdict: laneV.verdict,
      verdictLabel: laneV.label,
      commentary:
        laneV.verdict === 'weak'
          ? `15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}로 초반 주도권을 내주는 빈도가 높습니다. 1~5레벨 무리한 딜교환보다 데스 억제와 웨이브 수급이 우선입니다.`
          : `15분 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)} · 솔로킬 ${player.avgSoloKills}회로 초반 기반이 탄탄합니다.`,
    },
  ];

  // --- Honest, Individualized, Role-Specific Improvement Priorities (2-Layer & 4-Pillar Aligned) ---
  const growthCandidates: Array<MemberCoachingPoint & { priority: number }> = [];

  // 1) Personal Win-vs-Loss sharpest drop (unique to THIS player's own matches)
  if (hasW && hasL) {
    const g15Drop = wG15 - lG15;
    const isoSpike = lIso - wIso;
    const preObjSpike = lPreObj - wPreObj;
    const kpDrop = wKp - lKp;

    if (preObjSpike >= 0.5 && lPreObj >= 0.7) {
      growthCandidates.push({
        key: 'ind_wl_preobj',
        category: '승패 분기 · 오브젝트 직전 사망',
        title: `${player.displayName}님 패배 판에서 오브젝트 직전 데스가 급증(${wPreObj}→${lPreObj}회)`,
        evidence: `승리 판 ${wPreObj}회 vs 패배 판 ${lPreObj}회 · ${roleLabel} 핵심 타이밍 이탈`,
        potentialMessage: `이긴 판에서는 오브젝트 직전 자리를 지켰지만, 진 판에서는 용·바론 직전에 먼저 끊기며 4:5 한타를 강요했습니다. 60초 카운트다운이 뜨면 사이드 파밍·시야 단독 확인을 즉시 중단해야 합니다.`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName} 오브젝트 직전 사망 ${lPreObj}→0.2회 이하로 차단`,
          currentValue: `패배 판 ${lPreObj}회`,
          goalValue: '경기당 0.2회 이하',
          howToExecute: '오브젝트 60초 전에는 무조건 본대와 합류해 단독 전진을 멈춥니다.',
        },
        priority: 102 + preObjSpike * 20,
      });
    } else if (g15Drop >= 650 && lG15 <= -350) {
      growthCandidates.push({
        key: 'ind_wl_lane_collapse',
        category: `${roleLabel} 라인전 기복 · 초반 붕괴`,
        title: `패배 판 초반 15분 격차가 ${formatSigned(lG15)}G(CS ${formatSigned(lCs15, 1)})까지 크게 무너짐`,
        evidence: `승리 판 15분 ${formatSigned(wG15)}G vs 패배 판 ${formatSigned(lG15)}G (격차 ${g15Drop}G)`,
        potentialMessage: `유리한 매치업에서는 확실히 리드하지만, 불리한 상대를 만났을 때 손실을 최소화하지 못하고 15분 만에 격차가 벌어집니다. 밀리는 판에서는 킬각 대신 타워 앞 경험치·CS 유지로 데스를 끊는 운영이 시급합니다.`,
        nextStepAction: {
          metricKey: 'lane_diff_15',
          difficulty: 'medium',
          title: `${player.displayName} 불리한 매치업 15분 골드 손실 -400G 이내 방어`,
          currentValue: `패배 판 ${formatSigned(lG15)}G`,
          goalValue: '불리 시 -400G 이내 방어',
          howToExecute: '초반 1데스 이후 맞딜을 중단하고 정글 반대편 턴을 기다리며 웨이브만 수급합니다.',
        },
        priority: 98 + Math.min(25, g15Drop / 60),
      });
    } else if (isoSpike >= 0.8 && lIso >= 1.4) {
      const topZone = topDeathZones[0];
      growthCandidates.push({
        key: 'ind_wl_iso_spike',
        category: '승패 분기 · 단독 고립사 급증',
        title: `패배 판 단독 고립사 ${lIso}회${topZone ? ` (특히 '${topZone.zoneLabel}' 반복)` : ''}`,
        evidence: `승리 판 ${wIso}회 vs 패배 판 ${lIso}회 · 전체 데스 중 고립사 ${player.isolatedDeathRate}%`,
        potentialMessage: `${player.displayName}님은 불리할 때 혼자 라인을 밀거나 어두운 구역에 들어갔다 잘리는 패턴이 승패를 직접 가르고 있습니다.${topZone ? ` 특히 '${topZone.zoneLabel}' 구역에서 ${topZone.count}회 사망이 집중됐습니다.` : ''}`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName} '${topZone?.zoneLabel || '사이드'}' 단독 고립사 1회 이하 제한`,
          currentValue: `패배 판 ${lIso}회`,
          goalValue: '경기당 1.0회 이하',
          howToExecute: '상대 핵심 2명이 미니맵에서 사라지면 웨이브 1개를 포기하고 2차 포탑 선까지 후퇴합니다.',
        },
        priority: 97 + isoSpike * 15,
      });
    } else if (kpDrop >= 12 && lKp < 52) {
      growthCandidates.push({
        key: 'ind_wl_kp_drop',
        category: `${roleLabel} 합류 단절 · 팀 교전 누락`,
        title: `패배 판 킬 관여율이 ${wKp}%→${lKp}%로 급락하며 팀 교전에서 이탈`,
        evidence: `승리 판 KP ${wKp}% vs 패배 판 KP ${lKp}% (차이 -${kpDrop}%p)`,
        potentialMessage: `이길 때는 팀 교전 중심에 서지만, 밀리는 판에서는 사이드 파밍이나 늦은 합류로 팀 싸움에 참여하지 못하는 경향이 뚜렷합니다. 2용·전령 타이밍 40초 전 미리 합류 동선을 잡아야 합니다.`,
        nextStepAction: {
          metricKey: 'early_skirmish_join',
          difficulty: 'medium',
          title: `${player.displayName} 불리한 판에서도 주요 교전 KP 58% 이상 유지`,
          currentValue: `패배 판 KP ${lKp}%`,
          goalValue: 'KP 58% 이상',
          howToExecute: '오브젝트 40초 전 사이드 웨이브를 끝까지 밀지 말고 본대 합류 핑에 맞춰 이동합니다.',
        },
        priority: 93 + kpDrop * 0.8,
      });
    }
  }

  // 2) Role-Specific Real-Metric Weaknesses (2-Layer Core Duties — NO excluded noise metrics)
  if (role === 'ADC') {
    if (player.avgTeamfightSurvivalRate < 60 || player.avgDeaths >= 5.2) {
      growthCandidates.push({
        key: 'role_adc_survival',
        category: '원딜 기본 의무 · 한타 생존율 부족',
        title: `원딜 한타 생존율 ${player.avgTeamfightSurvivalRate}% · 평균 ${player.avgDeaths}데스로 딜 유지력 급감`,
        evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% (목표 ≥ 60%) · 손해 데스 ${player.avgCostlyDeaths}회 · 유효 딜 ${player.avgEffectiveDamageRatio}%`,
        potentialMessage: `원딜은 끝까지 살아남아 후반 포탑·바론 딜을 넣어야 합니다. 상대 암살자·이니시에이터 핵심 스킬이 빠지기 전 사거리 안으로 먼저 진입하는 습관을 반드시 고쳐야 합니다.`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName}(원딜) 한타 생존율 60%+ · 평균 데스 4회 이하`,
          currentValue: `생존율 ${player.avgTeamfightSurvivalRate}% (${player.avgDeaths}데스)`,
          goalValue: '생존율 60%+ / 4데스 이하',
          howToExecute: '교전 개시 후 2초 동안 상대 주요 CC·돌진기가 빠진 것을 확인한 뒤 앞무빙합니다.',
        },
        priority: 95 + (60 - player.avgTeamfightSurvivalRate),
      });
    }
    if (player.avgCspm > 0 && player.avgCspm < 7.0) {
      growthCandidates.push({
        key: 'role_adc_cspm',
        category: '원딜 기본 의무 · CS 수급 부족',
        title: `원딜 분당 CS ${player.avgCspm}(기본 의무 7.2+)로 2~3코어 타이밍이 지연됨`,
        evidence: `CSPM ${player.avgCspm} · GPM ${player.avgGpm}G`,
        potentialMessage: `교전 합류 이후 미드 웨이브와 정글 캠프 수급이 끊기면서 원딜 핵심 파워 스파이크가 늦어집니다. 15분 이후 미드 라인 정리 → 오브젝트 합류 루틴을 고정해야 합니다.`,
        nextStepAction: {
          metricKey: 'lane_diff_15',
          difficulty: 'easy',
          title: `${player.displayName}(원딜) 분당 CS 7.2+ 유지`,
          currentValue: `CSPM ${player.avgCspm}`,
          goalValue: 'CSPM 7.2 이상',
          howToExecute: '바텀 1차 철거 직후 미드로 스왑해 대포 웨이브를 놓치지 않고 수급합니다.',
        },
        priority: 90 + (7.2 - player.avgCspm) * 14,
      });
    }
    if (player.avgTurretDamage > 0 && player.avgTurretDamage < 2600) {
      growthCandidates.push({
        key: 'role_adc_turret',
        category: '원딜 운영 · 포탑 철거 전환 부족',
        title: `원딜 평균 포탑 딜 ${player.avgTurretDamage.toLocaleString()}로 교전 승리 후 철거 전환이 약함`,
        evidence: `포탑 딜 ${player.avgTurretDamage.toLocaleString()} (권장 3,500+) · 방패 ${player.avgTurretPlates}개`,
        potentialMessage: `킬을 낸 직후 추격전이나 귀환에 시간을 쓰면서 포탑 압박이 부족합니다. 원딜이 살아남은 교전 직후에는 반드시 미드/사이드 포탑 1개 이상을 깎는 콜을 먼저 외쳐야 합니다.`,
        nextStepAction: {
          metricKey: 'lead_conversion_throw',
          difficulty: 'easy',
          title: `${player.displayName}(원딜) 교전 승리 직후 포탑 딜 3,500+ 확보`,
          currentValue: `포탑 딜 ${player.avgTurretDamage.toLocaleString()}`,
          goalValue: '경기당 3,500 이상',
          howToExecute: '한타 승리 직후 남은 적 1명 추격 대신 가장 가까운 포탑 타격을 최우선 콜합니다.',
        },
        priority: 86,
      });
    }
  } else if (role === 'SUP') {
    if (player.avgVspm < 1.65) {
      growthCandidates.push({
        key: 'role_sup_vision',
        category: '서폿 기본 의무 · 시야 장악(VSPM) 부족',
        title: `서폿 분당 시야 점수(VSPM ${player.avgVspm})가 기본 의무(1.80+)에 미달`,
        evidence: `VSPM ${player.avgVspm}/분 (기본 의무 ≥ 1.80) · 적 와드 제거 ${player.avgWardsCleared}개`,
        potentialMessage: `서폿의 기본 의무인 VSPM과 와드 제거가 밀리면 팀 전체의 오브젝트 선합류 각이 좁아집니다. 서폿 퀘스트 직후 렌즈 교체와 정글 동반 시야 장악을 선행해야 합니다.`,
        nextStepAction: {
          metricKey: 'vision_habits',
          difficulty: 'easy',
          title: `${player.displayName}(서폿) 분당 시야 점수(VSPM) 1.80+ 달성`,
          currentValue: `VSPM ${player.avgVspm}/분`,
          goalValue: 'VSPM 1.80+/분',
          howToExecute: '서폿 퀘스트 완료 직후 렌즈 교체하고 오브젝트 50초 전 정글과 함께 둥지 주변 와드를 제거합니다.',
        },
        priority: 96 + (1.8 - player.avgVspm) * 18,
      });
    }
    if (player.avgCostlyDeaths >= 2.2 || player.avgIsolatedDeaths >= 1.2) {
      growthCandidates.push({
        key: 'role_sup_facecheck',
        category: '서폿 기본 의무 · 단독 시야 페이스체크 사망',
        title: `서폿 손해 데스 ${player.avgCostlyDeaths}회 · 고립사 ${player.avgIsolatedDeaths}회`,
        evidence: `손해 데스 ${player.avgCostlyDeaths}회 · 고립사 ${player.avgIsolatedDeaths}회 · 직전 데스 ${player.avgPreObjectiveDeaths}회`,
        potentialMessage: `서폿이 와드를 박으려다 혼자 어두운 부시에 들어가 끊기면 팀의 이니시·시야 축이 동시에 사라집니다. 정글·미드 1명과 동행하지 않으면 강가 부시에 단독 진입하지 말아야 합니다.`,
        nextStepAction: {
          metricKey: 'fatal_deaths',
          difficulty: 'medium',
          title: `${player.displayName}(서폿) 정글 동반 시야 장악으로 손해 데스 2회 이하`,
          currentValue: `손해 데스 ${player.avgCostlyDeaths}회 / 고립사 ${player.avgIsolatedDeaths}회`,
          goalValue: '손해 데스 ≤ 2회 · 직전 데스 ≤ 1회',
          howToExecute: '어두운 강가 와딩 전 "정글 같이 시야 뚫자" 콜을 먼저 띄우고 동반 이동합니다.',
        },
        priority: 92 + player.avgCostlyDeaths * 8,
      });
    }
  } else if (role === 'JUG') {
    if (player.avgObjectiveDamage > 0 && player.avgObjectiveDamage < 18000) {
      growthCandidates.push({
        key: 'role_jug_obj',
        category: '정글 기본 의무 · 오브젝트 주도권 부족',
        title: `정글 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}(기본 의무 22k)로 오브젝트 설계 약함`,
        evidence: `오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()} · 오브젝트 직전 데스 ${player.avgPreObjectiveDeaths}회`,
        potentialMessage: `자유랭크에서 정글러의 오브젝트 주도권이 약해지면 강사이드 우위가 승리로 환전되지 않습니다. 유리한 라인 웨이브가 박히는 타이밍에 유충·용 선합류를 과감하게 콜해야 합니다.`,
        nextStepAction: {
          metricKey: 'early_skirmish_join',
          difficulty: 'medium',
          title: `${player.displayName}(정글) 유충·드래곤 50초 전 선합류 동선 설계`,
          currentValue: `오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}`,
          goalValue: '22k+ 및 수적 우세 선합류',
          howToExecute: '첫 유충(6분)·드래곤 생성 50초 전 강사이드 쪽 캠프를 비우고 아군과 먼저 모입니다.',
        },
        priority: 95,
      });
    }
    if (player.avgKp < 55) {
      growthCandidates.push({
        key: 'role_jug_kp',
        category: '정글 기본 의무 · 교전 관여율 저조',
        title: `정글 킬 관여율 ${player.avgKp}%로 초반·중반 팀 교전 개입이 부족함`,
        evidence: `KP ${player.avgKp}% (정글 기본 의무 ≥ 55%)`,
        potentialMessage: `풀캠프 위주로 돌다 팀 소규모 교전 타이밍을 놓치는 구간이 보입니다. 강사이드 웨이브가 밀릴 때 캠프 1개를 미루고 먼저 커버·다이브 각을 열어줘야 합니다.`,
        nextStepAction: {
          metricKey: 'early_skirmish_join',
          difficulty: 'medium',
          title: `${player.displayName}(정글) 초반·중반 교전 합류 강화로 KP 55%+ 달성`,
          currentValue: `KP ${player.avgKp}%`,
          goalValue: 'KP 55% 이상',
          howToExecute: '강사이드 라인전 주도권이 보이면 바로 캠프를 끊고 강가·다이브 턴을 맞춥니다.',
        },
        priority: 91 + (58 - player.avgKp),
      });
    }
  } else {
    // TOP or MID
    if (player.avgGoldDiff15 < -250 || player.avgCsDiff15 < -5) {
      growthCandidates.push({
        key: 'role_solo_lane',
        category: `${roleLabel} 기본 의무 · 초반 15분 열세`,
        title: `${roleLabel} 15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}로 초반 주도권 열세`,
        evidence: `10분 ${formatSigned(player.avgGoldDiff10)}G → 15분 ${formatSigned(player.avgGoldDiff15)}G · CSPM ${player.avgCspm}`,
        potentialMessage: `초반 라인전에서 밀린 상태로 중반에 들어가면 팀이 강사이드 운영을 설계하기 어렵습니다. 상대가 강한 매치업에서는 킬 욕심을 버리고 15분 CS·골드 손실을 방어하는 것이 최우선입니다.`,
        nextStepAction: {
          metricKey: 'lane_diff_15',
          difficulty: 'medium',
          title: `${player.displayName}(${roleLabel}) 15분 맞라이너 CS 격차 -6 · 골드 -350G 이내 방어`,
          currentValue: `15분 ${formatSigned(player.avgGoldDiff15)}G / CS ${formatSigned(player.avgCsDiff15, 1)}`,
          goalValue: '15분 ≥ -350G / CS ≥ -6',
          howToExecute: '초반 불리한 상성에서 무리한 딜교환을 끊고 웨이브 받아먹기와 갱킹 회피에 집중합니다.',
        },
        priority: 94 + Math.min(20, Math.abs(player.avgGoldDiff15) / 50),
      });
    }
    if (player.avgEffectiveDamageRatio < 50 && player.avgDamagePerGold < 1.0) {
      growthCandidates.push({
        key: 'role_solo_effdmg',
        category: `${roleLabel} 딜 효율 · 킬 결정력 보강`,
        title: `킬 직결 유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x로 낮음`,
        evidence: `유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%`,
        potentialMessage: `성장 골드 대비 실제 킬로 이어지는 교전 임팩트가 부족합니다. 사이드에서 단순 딜교환만 반복하기보다 아군 CC·이니시 타이밍에 핵심 딜러를 노리는 합류각을 잡아야 합니다.`,
        nextStepAction: {
          metricKey: 'gold_efficiency_kp',
          difficulty: 'medium',
          title: `${player.displayName}(${roleLabel}) 한타 타겟 집중으로 유효 딜 52%+ · 효율 1.05x+`,
          currentValue: `유효 딜 ${player.avgEffectiveDamageRatio}% (${player.avgDamagePerGold}x)`,
          goalValue: '유효 딜 52%+ / 1.05x+',
          howToExecute: '중반 오브젝트 한타에서 아군 1순위 포커싱 대상에 스킬 콤보를 집중합니다.',
        },
        priority: 89,
      });
    }
  }

  // 3) Personal Weak Champion Trap (unique to THIS player's champ pool)
  const strugglingChamp = player.champions.find((c) => c.games >= 2 && c.winRate <= 35);
  if (strugglingChamp) {
    growthCandidates.push({
      key: `ind_weak_champ_${strugglingChamp.championName}`,
      category: '챔피언 풀 점검 · 저승률 픽',
      title: `${strugglingChamp.championName} 선택 시 승률 ${strugglingChamp.winRate}% (${strugglingChamp.games}판 · KDA ${strugglingChamp.kda})로 고전 중`,
      evidence: `${strugglingChamp.championName} ${strugglingChamp.games}전 ${strugglingChamp.wins}승 (${strugglingChamp.winRate}%)`,
      potentialMessage: `자유랭크 팀 조합과 맞지 않거나 숙련도 리스크가 수치로 드러난 픽입니다. 승률이 검증된 주력 픽 위주로 좁히고, 해당 픽은 확실한 후픽 카운터 구도에서만 꺼내는 것이 승률에 유리합니다.`,
      nextStepAction: {
        metricKey: 'champ_pool_synergy',
        difficulty: 'easy',
        title: `${player.displayName} 자유랭크 주력 2~3챔프 집중 (${strugglingChamp.championName} 후픽 제한)`,
        currentValue: `${strugglingChamp.championName} 승률 ${strugglingChamp.winRate}%`,
        goalValue: '검증된 주력 픽 위주 밴픽',
        howToExecute: '선픽 상황에서는 팀 조합 안정성이 검증된 고승률 주력 챔피언을 우선 선택합니다.',
      },
      priority: 87 + strugglingChamp.games * 4,
    });
  }

  // 4) Pillar 4: Low Teamfight Survival (replaces excluded gold hoarding & control ward gap)
  if (player.avgTeamfightSurvivalRate < 55 && !growthCandidates.some((g) => g.key === 'role_adc_survival')) {
    growthCandidates.push({
      key: 'ind_tf_survival',
      category: '④ 한타 생존율 보강',
      title: `한타 생존율이 ${player.avgTeamfightSurvivalRate}%로 낮아 교전 후 오브젝트 전환력이 떨어짐`,
      evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% (목표 ≥ 60%) · 손해 데스 ${player.avgCostlyDeaths}회`,
      potentialMessage: `교전에서 먼저 끊기면 이긴 한타도 포탑·바론으로 이어가지 못합니다. 상대 핵심 진입 스킬을 확인한 뒤 한 박자 안전한 포지션을 잡는 습관이 중요합니다.`,
      nextStepAction: {
        metricKey: 'fatal_deaths',
        difficulty: 'medium',
        title: `${player.displayName} 한타 생존율 ${player.avgTeamfightSurvivalRate}%→60%+ 끌어올리기`,
        currentValue: `생존율 ${player.avgTeamfightSurvivalRate}%`,
        goalValue: '한타 생존율 60%+',
        howToExecute: '한타 초반 무리한 추격과 선진입을 줄이고 아군 본대 사거리 안에서 딜·CC를 연계합니다.',
      },
      priority: 86 + (60 - player.avgTeamfightSurvivalRate),
    });
  }

  // Fallback only if genuinely strong everywhere: pinpoint the exact lowest radar axis with real numbers
  if (growthCandidates.length < 2) {
    const topZone = topDeathZones[0];
    growthCandidates.push({
      key: 'ind_lowest_axis_refine',
      category: `최저 지표 보강 · ${lowestAxis.axis}`,
      title: `본인 5대 지표 중 가장 낮은 '${lowestAxis.axis}(${lowestAxis.playerScore}점)' 집중 보강 필요`,
      evidence: `${lowestAxis.axis} ${lowestAxis.playerScore}점 (팀 평균 ${lowestAxis.teamAvgScore}점 · ${lowestAxis.rawLabel})${topZone ? ` · 최다 사망 '${topZone.zoneLabel}'` : ''}`,
      potentialMessage: `전반적인 기본 지표는 준수하지만 '${lowestAxis.axis}' 구간이 본인 데이터 중 가장 큰 약점입니다. 이 영역만 팀 평균 이상으로 끌어올리면 승률 변동폭이 크게 줄어듭니다.`,
      nextStepAction: {
        metricKey: 'early_skirmish_join',
        difficulty: 'medium',
        title: `${player.displayName} '${lowestAxis.axis}' 지표 팀 평균 이상으로 끌어올리기`,
        currentValue: `${lowestAxis.rawLabel}`,
        goalValue: `${lowestAxis.axis} 70점+ 달성`,
        howToExecute: topZone
          ? `'${topZone.zoneLabel}' 구역 진입 전 시야 확인과 ${lowestAxis.axis} 중심 플레이를 의식합니다.`
          : `경기 전 ${lowestAxis.axis} 목표 수치를 정해두고 15분마다 체크합니다.`,
      },
      priority: 72,
    });
  }

  const growthOpportunities: MemberCoachingPoint[] = growthCandidates
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3)
    .map(({ priority: _p, ...rest }) => rest);

  // Honest Win vs Loss comparison table
  const winLossRows: MemberWinLossCompareRow[] = [
    {
      label: '평균 KDA',
      winValue: hasW ? String(wKda) : '-',
      lossValue: hasL ? String(lKda) : '-',
      insight:
        hasW && hasL
          ? wKda >= lKda + 1.2
            ? `패배 판 KDA가 ${lKda}까지 급락 — 불리할 때 데스 관리가 핵심 과제`
            : '승패 간 KDA 편차가 작음'
          : '승패 표본 누적 중',
    },
    {
      label: '15분 맞라이너 골드',
      winValue: hasW ? `${formatSigned(wG15)}G` : '-',
      lossValue: hasL ? `${formatSigned(lG15)}G` : '-',
      insight:
        hasW && hasL
          ? wG15 - lG15 >= 500
            ? `패배 판 초반 손실(${formatSigned(lG15)}G)이 승패에 직접 영향`
            : '초반 라인전보다 중반 운영에서 승부가 갈림'
          : '15분 라인전 추이',
    },
    {
      label: '분당 CS (CSPM)',
      winValue: hasW && wCspm > 0 ? String(wCspm) : '-',
      lossValue: hasL && lCspm > 0 ? String(lCspm) : '-',
      insight:
        hasW && hasL && wCspm > 0
          ? wCspm - lCspm >= 0.7
            ? `패배 판 파밍 템포(${lCspm})가 급감 — 중반 웨이브 수급 유지 필요`
            : '승패 무관하게 파밍 템포 유지'
          : '분당 파밍 효율',
    },
    {
      label: '경기당 고립사',
      winValue: hasW ? `${wIso}회` : '-',
      lossValue: hasL ? `${lIso}회` : '-',
      insight:
        hasW && hasL
          ? lIso > wIso + 0.5
            ? `패배 판 고립사가 +${(lIso - wIso).toFixed(1)}회 증가 — 단독 사이드 자제 필수`
            : '포지셔닝 기복이 크지 않음'
          : '단독 고립 데스 빈도',
    },
    {
      label: '오브젝트 직전 데스',
      winValue: hasW ? `${wPreObj}회` : '-',
      lossValue: hasL ? `${lPreObj}회` : '-',
      insight:
        hasW && hasL
          ? lPreObj > wPreObj + 0.3
            ? `패배 판에서 용·바론 직전 사망(${lPreObj}회)이 치명타로 작용`
            : '오브젝트 직전 생존은 안정적'
          : '오브젝트 직전 생존력',
    },
    {
      label: '킬 관여율 (KP%)',
      winValue: hasW ? `${wKp}%` : '-',
      lossValue: hasL ? `${lKp}%` : '-',
      insight:
        hasW && hasL
          ? wKp >= lKp + 8
            ? `패배 판 KP가 ${lKp}%로 하락 — 불리할수록 본대 합류 속도 개선 필요`
            : '교전 합류 비중이 일정함'
          : '팀 교전 참여 비중',
    },
  ];

  const winFormula = hasW
    ? `${player.displayName}님은 이긴 판에서 15분 ${formatSigned(wG15)}G · KP ${wKp}% · 고립사 ${wIso}회로 ${roleLabel} 역할을 확실히 수행했습니다.`
    : `승리 표본이 쌓이면 ${player.displayName}님의 승리 공식이 자동으로 도출됩니다.`;

  const reboundCue =
    hasL && hasW
      ? growthOpportunities[0]
        ? `패배 판 반등을 위해 가장 먼저 고쳐야 할 점은 '${growthOpportunities[0].title}'입니다. (${growthOpportunities[0].evidence})`
        : `패배 판의 고립사(${lIso}회)와 15분 격차(${formatSigned(lG15)}G)를 승리 판 수준으로 좁히는 것이 핵심입니다.`
      : `${growthOpportunities[0]?.title || `${lowestAxis.axis} 보강`}을 최우선 과제로 잡고 다음 5경기를 점검해 보세요.`;

  // Honest per-match diagnostic notes (clear cause on losses, real credit on wins — NO excluded noise metrics)
  const recentLogs: MemberRecentMatchLog[] = memberMatchEntries.slice(0, 12).map(({ match, me }) => {
    let growthNote = '';
    if (match.win) {
      if (me.goldDiff15 >= 600) {
        growthNote = `15분 ${formatSigned(me.goldDiff15)}G 주도권 확보 · 팀 스노우볼 견인`;
      } else if (me.killParticipation >= 70 && me.isolatedDeaths === 0) {
        growthNote = `KP ${me.killParticipation}% · 고립사 0회로 안정적인 교전 캐리`;
      } else if ((me.damageDealtToObjectives ?? 0) >= 15000 || (me.damageDealtToTurrets ?? 0) >= 4500) {
        growthNote = `오브젝트·포탑 철거 기여가 돋보인 실속 승리`;
      } else if (me.preObjectiveDeaths >= 1 || me.isolatedDeaths >= 2) {
        growthNote = `승리했으나 고립사 ${me.isolatedDeaths}회·오브젝트 전 데스 ${me.preObjectiveDeaths}회는 보완 필요`;
      } else {
        growthNote = `유효 딜 ${me.effectiveDamageRatio ?? 55}% · 한타 생존 ${me.teamfightSurvivalRate ?? 55}% · ${ROLE_LABELS[me.role]} 역할 안정 수행`;
      }
    } else {
      const issues: string[] = [];
      if (me.goldDiff15 <= -500) issues.push(`15분 ${formatSigned(me.goldDiff15)}G 열세`);
      if (me.preObjectiveDeaths >= 1) issues.push(`오브젝트 직전 ${me.preObjectiveDeaths}데스`);
      if (me.isolatedDeaths >= 2) issues.push(`고립사 ${me.isolatedDeaths}회`);
      if ((me.teamfightSurvivalRate ?? 60) < 50) {
        issues.push(`한타 생존 ${me.teamfightSurvivalRate}% 저조`);
      }
      if (me.role === 'SUP' && me.vspm < 1.35) {
        issues.push(`서폿 VSPM ${me.vspm.toFixed(2)} 저조`);
      }
      if (issues.length > 0) {
        growthNote = `개선 필요: ${issues.slice(0, 3).join(' · ')}`;
      } else if (me.goldDiff15 >= 300) {
        growthNote = `초반 ${formatSigned(me.goldDiff15)}G 우위였으나 중반 이후 팀 합류·마무리 전환 실패`;
      } else {
        growthNote = `KP ${me.killParticipation}% · 유효 딜 ${me.effectiveDamageRatio ?? 48}% — 교전 영향력 확대 필요`;
      }
    }

    return {
      matchId: match.matchId,
      gameCreation: match.gameCreation,
      gameDurationSec: match.gameDurationSec,
      win: match.win,
      role: me.role,
      championName: me.championName,
      kills: me.kills,
      deaths: me.deaths,
      assists: me.assists,
      goldDiff15: me.goldDiff15,
      csDiff15: me.csDiff15,
      controlWardsBought: me.controlWardsBought,
      isolatedDeaths: me.isolatedDeaths,
      preObjectiveDeaths: me.preObjectiveDeaths,
      goldHoardMinutes: me.goldHoardMinutes,
      damagePerGoldRatio: me.damagePerGoldRatio,
      killParticipation: me.killParticipation,
      growthNote,
    };
  });

  // Meaningful Impact (Productive Sacrifice Deaths & Effective Kill-Conversion Damage)
  const valRate = player.valueDeathRate;
  const effRatio = player.avgEffectiveDamageRatio;

  let valueDeathTitle = '균형 잡힌 교전 데스 비율';
  let valueDeathSummary = `전체 데스(경기당 ${player.avgDeaths}회) 중 ${valRate}%가 아군 킬 교환·오브젝트·포탑 이득으로 이어졌습니다. 교환 없는 아쉬운 데스(${player.avgCostlyDeaths}회)를 줄이는 것이 핵심입니다.`;
  if (valRate >= 48) {
    valueDeathTitle = '단순 데스가 아닌, 팀 이득으로 연결된 가치 있는 희생 비중이 높음';
    valueDeathSummary = `전체 데스의 ${valRate}%(경기당 ${player.avgValueDeaths}회)가 직후 아군 한타 승리·오브젝트 확보·포탑 철거로 이어졌습니다. 표기 데스보다 실제 팀 기여도가 높은 기록입니다.`;
  } else if (player.avgDeaths <= 2.8) {
    valueDeathTitle = '데스 자체를 낮게 통제하는 높은 생존 안정성';
    valueDeathSummary = `경기당 평균 ${player.avgDeaths}데스로 생존력이 안정적이며, 발생한 데스 중 ${valRate}%도 팀 교전 이득과 맞바꾼 데스입니다.`;
  } else if (player.avgCostlyDeaths >= 2.2) {
    valueDeathTitle = `교환 이득 없는 아쉬운 데스(경기당 ${player.avgCostlyDeaths}회) 비중이 높아 즉시 교정 필요`;
    valueDeathSummary = `가치 있는 데스는 ${valRate}%에 그치고, 직후 아군 이득이 없던 단독/선사망 데스가 경기당 ${player.avgCostlyDeaths}회 발생했습니다. 무리한 시야 확인과 단독 사이드 진입을 줄여야 합니다.`;
  }

  let effectiveDamageTitle = '적정 수준의 킬 직결 유효 딜 전환';
  let effectiveDamageSummary = `총 챔피언 피해량 중 약 ${effRatio}%가 실제 킬 처치에 직접 기여했습니다(딜/골드 효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%).`;
  if (effRatio >= 62) {
    effectiveDamageTitle = '허수 딜 없이 실제 킬로 직결시키는 고순도 유효 딜 결정력';
    effectiveDamageSummary = `전체 딜량의 약 ${effRatio}%가 실제 처치로 이어졌습니다. 단순 견제 딜이 아니라 한타를 끝내는 타겟 집중력이 매우 높습니다.`;
  } else if (role === 'SUP' || player.avgTankShare >= 28) {
    effectiveDamageTitle = '딜량보다 CC 제어·피해 흡수로 팀 화력을 여는 역할 기여';
    effectiveDamageSummary = `유효 딜 ${effRatio}%와 함께 피해 흡수 ${player.avgTankShare}% · CC ${player.avgCcSeconds}초 · KP ${player.avgKp}%로 진영 설계를 담당하고 있습니다.`;
  } else if (effRatio < 50) {
    effectiveDamageTitle = `킬 직결 유효 딜이 ${effRatio}%로 낮아 허수 딜 비중 축소 필요`;
    effectiveDamageSummary = `총 딜량 대비 실제 처치로 이어진 유효 딜이 ${effRatio}%에 머물렀습니다. 의미 없는 원거리 견제보다 아군 CC·이니시에 맞춘 점사 화력 집중이 필요합니다.`;
  }

  if (valRate >= 48 && strengths.length < 3) {
    strengths.unshift({
      key: 'str_meaningful_death',
      category: '의미 있는 희생 · 어그로 가치',
      title: '데스 숫자 이면에 숨은 높은 팀 이득 전환율 (가치 있는 데스)',
      evidence: `의미 있는 데스 비중 ${valRate}% (경기당 ${player.avgValueDeaths}회 이득 교환)`,
      potentialMessage:
        '단순 KDA로 보이지 않는 어그로 분산과 오브젝트·한타 교환 기여가 데이터로 확인됩니다.',
    });
  } else if (effRatio >= 62 && strengths.length < 3) {
    strengths.unshift({
      key: 'str_effective_dmg',
      category: '고순도 유효 딜 결정력',
      title: '허수 포킹이 아닌 실제 처치로 이어지는 높은 킬 직결 딜 비중',
      evidence: `킬 직결 유효 딜 약 ${effRatio}% · 골드 대비 딜 효율 ${player.avgDamagePerGold}x`,
      potentialMessage:
        '단순 딜량 그래프보다 실제 한타를 매듭짓는 결정력이 돋보입니다.',
    });
  }

  // Honest Balanced #1 First-Impression Banner (Strength + #1 Must-Fix side by side)
  const primaryGrowth = growthOpportunities[0];
  const topImprovementTitle = primaryGrowth
    ? `${primaryGrowth.category} · ${primaryGrowth.title}`
    : `${lowestAxis.axis} 집중 보강 필요`;

  let analysisBannerTitle = `데이터 진단 · ${roleLabel} '${topAxis.axis}' 강점 / 최우선 개선 '${primaryGrowth?.category || lowestAxis.axis}'`;
  let analysisBannerSummary = `${player.displayName}님(${roleLabel})은 ${topAxis.axis}(${topAxis.playerScore}점)과 유효 딜 ${effRatio}%·가치 데스 ${valRate}%가 강점인 반면, 데이터상 가장 먼저 고쳐야 할 과제는 "${primaryGrowth?.title || lowestAxis.axis}"입니다.`;

  if (effRatio >= 62 && player.avgDamagePerGold >= 1.05) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 고순도 유효 딜(${effRatio}%) 캐리형 · 보완점 '${primaryGrowth?.category || lowestAxis.axis}'`;
  } else if (valRate >= 50 && (role === 'SUP' || role === 'JUG' || player.avgTankShare >= 26)) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 가치 데스(${valRate}%) 헌신 설계형 · 보완점 '${primaryGrowth?.category || lowestAxis.axis}'`;
  } else if (player.winRate < 45 && player.games >= 3) {
    analysisBannerTitle = `데이터 진단 · ${roleLabel} 승률 반등 핵심은 '${primaryGrowth?.category || lowestAxis.axis}' 교정`;
    analysisBannerSummary = `최근 ${player.games}경기 승률 ${player.winRate}% 구간에서 강점(${topAxis.axis})은 유지되고 있으나, "${primaryGrowth?.title || lowestAxis.axis}"이(가) 패배 판의 직접 원인으로 확인됩니다.`;
  }

  const growthHeadline = `${player.displayName}님(${roleLabel}) 최우선 개선 과제: ${primaryGrowth?.title || lowestAxis.axis}`;
  const nextBreakthroughLabel = topImprovementTitle;

  return {
    memberKey,
    analysisBannerTitle,
    analysisBannerSummary,
    topImprovementTitle,
    playstyleTitle,
    playstyleSubtitle,
    growthHeadline,
    nextBreakthroughLabel,
    meaningfulImpact: {
      valueDeathRate: valRate,
      avgValueDeaths: player.avgValueDeaths,
      avgCostlyDeaths: player.avgCostlyDeaths,
      avgTotalDeaths: player.avgDeaths,
      effectiveDamageRatio: effRatio,
      valueDeathTitle,
      valueDeathSummary,
      effectiveDamageTitle,
      effectiveDamageSummary,
    },
    coreMetrics,
    radarAxes,
    strengths: strengths.slice(0, 3),
    growthOpportunities,
    winCount: winEntries.length,
    lossCount: lossEntries.length,
    winFormula,
    reboundCue,
    winLossRows,
    topDeathZones,
    recentLogs,
  };
}

