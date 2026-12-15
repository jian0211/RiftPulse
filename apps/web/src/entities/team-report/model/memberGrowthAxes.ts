import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type MemberCoachingPoint,
  type MemberRadarAxis,
  type PlayerAggregate,
  ROLES,
  type Role,
} from '../../../shared/model/index.ts';

export interface PlayerFiveAxes {
  laning: number;
  vision: number;
  survivability: number;
  tempo: number;
  impact: number;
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

function clampScore(val: number): number {
  return Math.max(22, Math.min(98, Math.round(val)));
}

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

export function computePlayerFiveAxes(p: PlayerAggregate): PlayerFiveAxes {
  const laning = clampScore(58 + p.avgGoldDiff15 / 35 + p.avgCsDiff15 * 0.85 + p.avgXpDiff15 / 120);

  const vspmBase = roleWeightedBaseline(p, ROLE_VSPM_BASE);
  const clearBase = roleWeightedBaseline(p, ROLE_WARD_CLEAR_BASE);
  const vspmRatio = vspmBase > 0 ? p.avgVspm / vspmBase : 1;
  const clearRatio = clearBase > 0 ? p.avgWardsCleared / clearBase : 1;
  const vision = clampScore(
    58 +
      Math.max(-0.8, Math.min(0.9, vspmRatio - 1)) * 32 +
      Math.max(-0.8, Math.min(0.9, clearRatio - 1)) * 18
  );

  const survivability = clampScore(
    58 +
      (p.avgTeamfightSurvivalRate - 58) * 1.1 -
      (p.avgIsolatedDeaths - 2.0) * 10 -
      (p.avgPreObjectiveDeaths - 0.9) * 14 -
      (p.avgCostlyDeaths - 2.3) * 5
  );

  const cspmBase = roleWeightedBaseline(p, ROLE_CSPM_BASE);
  const tempo =
    p.primaryRole === 'SUP'
      ? clampScore(50 + (p.avgKp - 52) * 1.0 + (p.avgCcSeconds - 30) * 0.45)
      : clampScore(
          54 +
            (p.avgCspm - cspmBase) * 10 +
            Math.min(14, (p.avgTurretDamage + p.avgObjectiveDamage) / 1400)
        );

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

export function getZoneSafetyTip(zoneLabel: string): string {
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

export function buildRadarAxes(
  player: PlayerAggregate,
  playerAxes: PlayerFiveAxes,
  activeMembers: PlayerAggregate[]
): MemberRadarAxis[] {
  const teamAxesList = activeMembers.map((m) => computePlayerFiveAxes(m));
  const avgAxis = (k: keyof PlayerFiveAxes) =>
    teamAxesList.length > 0
      ? Math.round(teamAxesList.reduce((s, a) => s + a[k], 0) / teamAxesList.length)
      : 60;

  return [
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
}

const PLAYSTYLE_BY_AXIS: Record<string, { title: string; subtitle: string }> = {
  '라인전 주도력': {
    title: '초반 주도권 선도형 · 라인전 강자',
    subtitle:
      '초반 15분 라인전부터 상대보다 한 발 앞서 성장하며 팀에 스노우볼 출발점을 만들어주는 스타일입니다.',
  },
  '시야 기여도': {
    title: '맵 장악 설계형 · 시야 리더',
    subtitle:
      '높은 분당 시야 점수와 와드 제거로 팀원들이 자신 있게 한타를 열 수 있도록 판을 깔아주는 스타일입니다.',
  },
  '생존 · 안정성': {
    title: '안정적 흐름 유지형 · 신뢰할 수 있는 축',
    subtitle:
      '한타 생존율과 오브젝트 직전 안정성이 높아 결정적인 타이밍마다 팀의 축을 지켜내는 스타일입니다.',
  },
  '성장 · 철거 템포': {
    title: '성장·운영 템포형 · 전환 스페셜리스트',
    subtitle:
      '안정적인 CS 수급과 교전 후 포탑·오브젝트 전환 속도로 팀 운영에 힘을 싣는 스타일입니다.',
  },
  '교전 · 전환': {
    title: '한타 화력 전환형 · 클러치 플레이메이커',
    subtitle:
      '투자받은 골드 이상의 유효 딜·탱킹·교전 기여를 뽑아내며 한타에서 존재감을 확실히 보여주는 스타일입니다.',
  },
};

export function resolvePlaystyleArchetype(topAxis: MemberRadarAxis): {
  playstyleTitle: string;
  playstyleSubtitle: string;
} {
  const matched = PLAYSTYLE_BY_AXIS[topAxis.axis];
  if (matched) {
    return { playstyleTitle: matched.title, playstyleSubtitle: matched.subtitle };
  }
  return {
    playstyleTitle: '균형 잡힌 팀 올라운더',
    playstyleSubtitle:
      '특정 영역에 치우치지 않고 팀 조합에 맞춰 안정적으로 빈틈을 메워주는 유연한 플레이어입니다.',
  };
}

function addSecondaryStrengths(
  player: PlayerAggregate,
  playerAxes: PlayerFiveAxes,
  candidates: Array<MemberCoachingPoint & { score: number }>
): void {
  if (player.avgTurretDamage >= 3500 || player.avgObjectiveDamage >= 15000) {
    candidates.push({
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
    candidates.push({
      key: 'str_frontline',
      category: '앞라인 헌신도',
      title: '팀의 딜각을 열어주는 든든한 앞라인 피해 흡수력',
      evidence: `팀 내 피해 흡수 비중 ${player.avgTankShare}% · KP ${player.avgKp}%`,
      potentialMessage:
        '한타 구도에서 앞선을 든든하게 버텨줘 팀 딜러진이 편하게 화력을 쏟을 수 있게 만드는 귀중한 강점입니다.',
      score: 76,
    });
  }

  const bestChamp = [...player.champions].sort(
    (a, b) => b.winRate - a.winRate || b.games - a.games
  )[0];
  if (bestChamp && bestChamp.games >= 1) {
    candidates.push({
      key: 'str_champ',
      category: '주력 챔피언 숙련도',
      title: `${bestChamp.championName} 픽에서 드러나는 높은 경기 이해도와 잠재력`,
      evidence: `${bestChamp.championName} ${bestChamp.games}경기 · 승률 ${bestChamp.winRate}% · KDA ${bestChamp.kda}`,
      potentialMessage:
        '익숙한 주력 챔피언을 잡았을 때 안정적인 경기력이 나오고 있습니다. 비슷한 역할군의 2~3챔프 풀로 확장하면 밴픽 대응력이 크게 올라갑니다.',
      score: 68 + (bestChamp.winRate >= 50 ? 8 : 0),
    });
  }

  if (candidates.length < 2) {
    candidates.push({
      key: 'str_flexibility',
      category: '팀 기여 · 유연성',
      title: `${player.roleSummary} 포지션에서 꾸준히 팀과 호흡을 맞추는 성장 기반`,
      evidence: `최근 ${player.games}경기 출전 · 평균 KDA ${player.avgKda} · KP ${player.avgKp}%`,
      potentialMessage:
        '팀과 함께 경기를 소화하며 데이터를 쌓아가고 있는 단계입니다. 작은 습관 1~2개만 고정하면 지표 전반이 빠르게 상승할 잠재력이 큽니다.',
      score: 62,
    });
  }
}

export function buildMemberStrengths(
  player: PlayerAggregate,
  playerAxes: PlayerFiveAxes
): MemberCoachingPoint[] {
  const candidates: Array<MemberCoachingPoint & { score: number }> = [];

  if (player.avgGoldDiff15 >= 120 || player.avgCsDiff15 >= 3) {
    candidates.push({
      key: 'str_laning',
      category: '초반 라인전 강점',
      title: '초반 15분부터 상대를 앞서는 확실한 라인전 기본기',
      evidence: `15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)} · 방패 ${player.avgTurretPlates}개`,
      potentialMessage:
        '이미 초반 주도권을 잡는 능력이 탄탄합니다. 이 리드를 첫 유충·드래곤 선합류로 연결하면 팀 전체 승률을 끌어올리는 핵심 엔진이 됩니다.',
      score: playerAxes.laning + 12,
    });
  }

  if (
    player.avgDamagePerGold >= 1.05 ||
    player.avgEffectiveDamageRatio >= 54 ||
    player.avgKp >= 65
  ) {
    candidates.push({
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
    candidates.push({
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
    candidates.push({
      key: 'str_survival',
      category: '한타 생존 · 리스크 억제',
      title: '한타 생존과 오브젝트 직전 자리 지키기가 탄탄한 안정성',
      evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% · 고립사 ${player.avgIsolatedDeaths}회 · 직전 데스 ${player.avgPreObjectiveDeaths}회`,
      potentialMessage:
        '결정적인 타이밍에 먼저 잘리지 않고 교전에서 살아남아 포탑·바론으로 게임을 마무리하는 힘이 큽니다.',
      score: playerAxes.survivability + 8,
    });
  }

  addSecondaryStrengths(player, playerAxes, candidates);

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _s, ...rest }) => rest);
}
