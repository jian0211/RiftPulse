import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type MemberCoachingPoint,
  type MemberRadarAxis,
  type PlayerAggregate,
  ROLE_LABELS,
  type Role,
} from '../../../shared/model/index.ts';
import { addRoleSpecificWeaknesses, type WeaknessCandidate } from './memberGrowthRoleWeaknesses.ts';

export interface MemberWinLossStats {
  hasW: boolean;
  hasL: boolean;
  wKda: number;
  lKda: number;
  wG15: number;
  lG15: number;
  wCs15: number;
  lCs15: number;
  wIso: number;
  lIso: number;
  wPreObj: number;
  lPreObj: number;
  wKp: number;
  lKp: number;
  wCspm: number;
  lCspm: number;
}

function addWinLossCollapseCandidate(
  player: PlayerAggregate,
  roleLabel: string,
  wl: MemberWinLossStats,
  topDeathZones: Array<{ zoneLabel: string; count: number; tip: string }>,
  candidates: WeaknessCandidate[]
): void {
  if (!wl.hasW || !wl.hasL) return;

  const g15Drop = wl.wG15 - wl.lG15;
  const isoSpike = wl.lIso - wl.wIso;
  const preObjSpike = wl.lPreObj - wl.wPreObj;
  const kpDrop = wl.wKp - wl.lKp;

  if (preObjSpike >= 0.5 && wl.lPreObj >= 0.7) {
    candidates.push({
      key: 'ind_wl_preobj',
      category: '승패 분기 · 오브젝트 직전 사망',
      title: `${player.displayName}님 패배 판에서 오브젝트 직전 데스가 급증(${wl.wPreObj}→${wl.lPreObj}회)`,
      evidence: `승리 판 ${wl.wPreObj}회 vs 패배 판 ${wl.lPreObj}회 · ${roleLabel} 핵심 타이밍 이탈`,
      potentialMessage:
        '이긴 판에서는 오브젝트 직전 자리를 지켰지만, 진 판에서는 용·바론 직전에 먼저 끊기며 4:5 한타를 강요했습니다. 60초 카운트다운이 뜨면 사이드 파밍·시야 단독 확인을 즉시 중단해야 합니다.',
      nextStepAction: {
        metricKey: 'fatal_deaths',
        difficulty: 'medium',
        title: `${player.displayName} 오브젝트 직전 사망 ${wl.lPreObj}→0.2회 이하로 차단`,
        currentValue: `패배 판 ${wl.lPreObj}회`,
        goalValue: '경기당 0.2회 이하',
        howToExecute: '오브젝트 60초 전에는 무조건 본대와 합류해 단독 전진을 멈춥니다.',
      },
      priority: 102 + preObjSpike * 20,
    });
  } else if (g15Drop >= 650 && wl.lG15 <= -350) {
    candidates.push({
      key: 'ind_wl_lane_collapse',
      category: `${roleLabel} 라인전 기복 · 초반 붕괴`,
      title: `패배 판 초반 15분 격차가 ${formatSigned(wl.lG15)}G(CS ${formatSigned(wl.lCs15, 1)})까지 크게 무너짐`,
      evidence: `승리 판 15분 ${formatSigned(wl.wG15)}G vs 패배 판 ${formatSigned(wl.lG15)}G (격차 ${g15Drop}G)`,
      potentialMessage:
        '유리한 매치업에서는 확실히 리드하지만, 불리한 상대를 만났을 때 손실을 최소화하지 못하고 15분 만에 격차가 벌어집니다. 밀리는 판에서는 킬각 대신 타워 앞 경험치·CS 유지로 데스를 끊는 운영이 시급합니다.',
      nextStepAction: {
        metricKey: 'lane_diff_15',
        difficulty: 'medium',
        title: `${player.displayName} 불리한 매치업 15분 골드 손실 -400G 이내 방어`,
        currentValue: `패배 판 ${formatSigned(wl.lG15)}G`,
        goalValue: '불리 시 -400G 이내 방어',
        howToExecute:
          '초반 1데스 이후 맞딜을 중단하고 정글 반대편 턴을 기다리며 웨이브만 수급합니다.',
      },
      priority: 98 + Math.min(25, g15Drop / 60),
    });
  } else if (isoSpike >= 0.8 && wl.lIso >= 1.4) {
    const topZone = topDeathZones[0];
    candidates.push({
      key: 'ind_wl_iso_spike',
      category: '승패 분기 · 단독 고립사 급증',
      title: `패배 판 단독 고립사 ${wl.lIso}회${topZone ? ` (특히 '${topZone.zoneLabel}' 반복)` : ''}`,
      evidence: `승리 판 ${wl.wIso}회 vs 패배 판 ${wl.lIso}회 · 전체 데스 중 고립사 ${player.isolatedDeathRate}%`,
      potentialMessage: `${player.displayName}님은 불리할 때 혼자 라인을 밀거나 어두운 구역에 들어갔다 잘리는 패턴이 승패를 직접 가르고 있습니다.${topZone ? ` 특히 '${topZone.zoneLabel}' 구역에서 ${topZone.count}회 사망이 집중됐습니다.` : ''}`,
      nextStepAction: {
        metricKey: 'fatal_deaths',
        difficulty: 'medium',
        title: `${player.displayName} '${topZone?.zoneLabel || '사이드'}' 단독 고립사 1회 이하 제한`,
        currentValue: `패배 판 ${wl.lIso}회`,
        goalValue: '경기당 1.0회 이하',
        howToExecute:
          '상대 핵심 2명이 미니맵에서 사라지면 웨이브 1개를 포기하고 2차 포탑 선까지 후퇴합니다.',
      },
      priority: 97 + isoSpike * 15,
    });
  } else if (kpDrop >= 12 && wl.lKp < 52) {
    candidates.push({
      key: 'ind_wl_kp_drop',
      category: `${roleLabel} 합류 단절 · 팀 교전 누락`,
      title: `패배 판 킬 관여율이 ${wl.wKp}%→${wl.lKp}%로 급락하며 팀 교전에서 이탈`,
      evidence: `승리 판 KP ${wl.wKp}% vs 패배 판 KP ${wl.lKp}% (차이 -${kpDrop}%p)`,
      potentialMessage:
        '이길 때는 팀 교전 중심에 서지만, 밀리는 판에서는 사이드 파밍이나 늦은 합류로 팀 싸움에 참여하지 못하는 경향이 뚜렷합니다. 2용·전령 타이밍 40초 전 미리 합류 동선을 잡아야 합니다.',
      nextStepAction: {
        metricKey: 'early_skirmish_join',
        difficulty: 'medium',
        title: `${player.displayName} 불리한 판에서도 주요 교전 KP 58% 이상 유지`,
        currentValue: `패배 판 KP ${wl.lKp}%`,
        goalValue: 'KP 58% 이상',
        howToExecute:
          '오브젝트 40초 전 사이드 웨이브를 끝까지 밀지 말고 본대 합류 핑에 맞춰 이동합니다.',
      },
      priority: 93 + kpDrop * 0.8,
    });
  }
}

export function buildMemberGrowthOpportunities(params: {
  player: PlayerAggregate;
  role: Role;
  wl: MemberWinLossStats;
  topDeathZones: Array<{ zoneLabel: string; count: number; tip: string }>;
  lowestAxis: MemberRadarAxis;
}): MemberCoachingPoint[] {
  const { player, role, wl, topDeathZones, lowestAxis } = params;
  const roleLabel = ROLE_LABELS[role];
  const candidates: WeaknessCandidate[] = [];

  addWinLossCollapseCandidate(player, roleLabel, wl, topDeathZones, candidates);
  addRoleSpecificWeaknesses(player, role, roleLabel, candidates);

  const strugglingChamp = player.champions.find((c) => c.games >= 2 && c.winRate <= 35);
  if (strugglingChamp) {
    candidates.push({
      key: `ind_weak_champ_${strugglingChamp.championName}`,
      category: '챔피언 풀 점검 · 저승률 픽',
      title: `${strugglingChamp.championName} 선택 시 승률 ${strugglingChamp.winRate}% (${strugglingChamp.games}판 · KDA ${strugglingChamp.kda})로 고전 중`,
      evidence: `${strugglingChamp.championName} ${strugglingChamp.games}전 ${strugglingChamp.wins}승 (${strugglingChamp.winRate}%)`,
      potentialMessage:
        '자유랭크 팀 조합과 맞지 않거나 숙련도 리스크가 수치로 드러난 픽입니다. 승률이 검증된 주력 픽 위주로 좁히고, 해당 픽은 확실한 후픽 카운터 구도에서만 꺼내는 것이 승률에 유리합니다.',
      nextStepAction: {
        metricKey: 'champ_pool_synergy',
        difficulty: 'easy',
        title: `${player.displayName} 자유랭크 주력 2~3챔프 집중 (${strugglingChamp.championName} 후픽 제한)`,
        currentValue: `${strugglingChamp.championName} 승률 ${strugglingChamp.winRate}%`,
        goalValue: '검증된 주력 픽 위주 밴픽',
        howToExecute:
          '선픽 상황에서는 팀 조합 안정성이 검증된 고승률 주력 챔피언을 우선 선택합니다.',
      },
      priority: 87 + strugglingChamp.games * 4,
    });
  }

  if (
    player.avgTeamfightSurvivalRate < 55 &&
    !candidates.some((g) => g.key === 'role_adc_survival')
  ) {
    candidates.push({
      key: 'ind_tf_survival',
      category: '④ 한타 생존율 보강',
      title: `한타 생존율이 ${player.avgTeamfightSurvivalRate}%로 낮아 교전 후 오브젝트 전환력이 떨어짐`,
      evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% (목표 ≥ 60%) · 손해 데스 ${player.avgCostlyDeaths}회`,
      potentialMessage:
        '교전에서 먼저 끊기면 이긴 한타도 포탑·바론으로 이어가지 못합니다. 상대 핵심 진입 스킬을 확인한 뒤 한 박자 안전한 포지션을 잡는 습관이 중요합니다.',
      nextStepAction: {
        metricKey: 'fatal_deaths',
        difficulty: 'medium',
        title: `${player.displayName} 한타 생존율 ${player.avgTeamfightSurvivalRate}%→60%+ 끌어올리기`,
        currentValue: `생존율 ${player.avgTeamfightSurvivalRate}%`,
        goalValue: '한타 생존율 60%+',
        howToExecute:
          '한타 초반 무리한 추격과 선진입을 줄이고 아군 본대 사거리 안에서 딜·CC를 연계합니다.',
      },
      priority: 86 + (60 - player.avgTeamfightSurvivalRate),
    });
  }

  if (candidates.length < 2) {
    const topZone = topDeathZones[0];
    candidates.push({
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

  return candidates
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3)
    .map(({ priority: _p, ...rest }) => rest);
}
