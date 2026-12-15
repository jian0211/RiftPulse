import { formatSigned } from '../../../shared/lib/index.ts';
import type { MemberCoachingPoint, PlayerAggregate, Role } from '../../../shared/model/index.ts';

export type WeaknessCandidate = MemberCoachingPoint & { priority: number };

function addAdcCandidates(player: PlayerAggregate, candidates: WeaknessCandidate[]): void {
  if (player.avgTeamfightSurvivalRate < 60 || player.avgDeaths >= 5.2) {
    candidates.push({
      key: 'role_adc_survival',
      category: '원딜 기본 의무 · 한타 생존율 부족',
      title: `원딜 한타 생존율 ${player.avgTeamfightSurvivalRate}% · 평균 ${player.avgDeaths}데스로 딜 유지력 급감`,
      evidence: `한타 생존율 ${player.avgTeamfightSurvivalRate}% (목표 ≥ 60%) · 손해 데스 ${player.avgCostlyDeaths}회 · 유효 딜 ${player.avgEffectiveDamageRatio}%`,
      potentialMessage:
        '원딜은 끝까지 살아남아 후반 포탑·바론 딜을 넣어야 합니다. 상대 암살자·이니시에이터 핵심 스킬이 빠지기 전 사거리 안으로 먼저 진입하는 습관을 반드시 고쳐야 합니다.',
      nextStepAction: {
        metricKey: 'fatal_deaths',
        difficulty: 'medium',
        title: `${player.displayName}(원딜) 한타 생존율 60%+ · 평균 데스 4회 이하`,
        currentValue: `생존율 ${player.avgTeamfightSurvivalRate}% (${player.avgDeaths}데스)`,
        goalValue: '생존율 60%+ / 4데스 이하',
        howToExecute:
          '교전 개시 후 2초 동안 상대 주요 CC·돌진기가 빠진 것을 확인한 뒤 앞무빙합니다.',
      },
      priority: 95 + (60 - player.avgTeamfightSurvivalRate),
    });
  }
  if (player.avgCspm > 0 && player.avgCspm < 7.0) {
    candidates.push({
      key: 'role_adc_cspm',
      category: '원딜 기본 의무 · CS 수급 부족',
      title: `원딜 분당 CS ${player.avgCspm}(기본 의무 7.2+)로 2~3코어 타이밍이 지연됨`,
      evidence: `CSPM ${player.avgCspm} · GPM ${player.avgGpm}G`,
      potentialMessage:
        '교전 합류 이후 미드 웨이브와 정글 캠프 수급이 끊기면서 원딜 핵심 파워 스파이크가 늦어집니다. 15분 이후 미드 라인 정리 → 오브젝트 합류 루틴을 고정해야 합니다.',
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
    candidates.push({
      key: 'role_adc_turret',
      category: '원딜 운영 · 포탑 철거 전환 부족',
      title: `원딜 평균 포탑 딜 ${player.avgTurretDamage.toLocaleString()}로 교전 승리 후 철거 전환이 약함`,
      evidence: `포탑 딜 ${player.avgTurretDamage.toLocaleString()} (권장 3,500+) · 방패 ${player.avgTurretPlates}개`,
      potentialMessage:
        '킬을 낸 직후 추격전이나 귀환에 시간을 쓰면서 포탑 압박이 부족합니다. 원딜이 살아남은 교전 직후에는 반드시 미드/사이드 포탑 1개 이상을 깎는 콜을 먼저 외쳐야 합니다.',
      nextStepAction: {
        metricKey: 'lead_conversion_throw',
        difficulty: 'easy',
        title: `${player.displayName}(원딜) 교전 승리 직후 포탑 딜 3,500+ 확보`,
        currentValue: `포탑 딜 ${player.avgTurretDamage.toLocaleString()}`,
        goalValue: '경기당 3,500 이상',
        howToExecute:
          '한타 승리 직후 남은 적 1명 추격 대신 가장 가까운 포탑 타격을 최우선 콜합니다.',
      },
      priority: 86,
    });
  }
}

function addSupCandidates(player: PlayerAggregate, candidates: WeaknessCandidate[]): void {
  if (player.avgVspm < 1.65) {
    candidates.push({
      key: 'role_sup_vision',
      category: '서폿 기본 의무 · 시야 장악(VSPM) 부족',
      title: `서폿 분당 시야 점수(VSPM ${player.avgVspm})가 기본 의무(1.80+)에 미달`,
      evidence: `VSPM ${player.avgVspm}/분 (기본 의무 ≥ 1.80) · 적 와드 제거 ${player.avgWardsCleared}개`,
      potentialMessage:
        '서폿의 기본 의무인 VSPM과 와드 제거가 밀리면 팀 전체의 오브젝트 선합류 각이 좁아집니다. 서폿 퀘스트 직후 렌즈 교체와 정글 동반 시야 장악을 선행해야 합니다.',
      nextStepAction: {
        metricKey: 'vision_habits',
        difficulty: 'easy',
        title: `${player.displayName}(서폿) 분당 시야 점수(VSPM) 1.80+ 달성`,
        currentValue: `VSPM ${player.avgVspm}/분`,
        goalValue: 'VSPM 1.80+/분',
        howToExecute:
          '서폿 퀘스트 완료 직후 렌즈 교체하고 오브젝트 50초 전 정글과 함께 둥지 주변 와드를 제거합니다.',
      },
      priority: 96 + (1.8 - player.avgVspm) * 18,
    });
  }
  if (player.avgCostlyDeaths >= 2.2 || player.avgIsolatedDeaths >= 1.2) {
    candidates.push({
      key: 'role_sup_facecheck',
      category: '서폿 기본 의무 · 단독 시야 페이스체크 사망',
      title: `서폿 손해 데스 ${player.avgCostlyDeaths}회 · 고립사 ${player.avgIsolatedDeaths}회`,
      evidence: `손해 데스 ${player.avgCostlyDeaths}회 · 고립사 ${player.avgIsolatedDeaths}회 · 직전 데스 ${player.avgPreObjectiveDeaths}회`,
      potentialMessage:
        '서폿이 와드를 박으려다 혼자 어두운 부시에 들어가 끊기면 팀의 이니시·시야 축이 동시에 사라집니다. 정글·미드 1명과 동행하지 않으면 강가 부시에 단독 진입하지 말아야 합니다.',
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
}

function addJugCandidates(player: PlayerAggregate, candidates: WeaknessCandidate[]): void {
  if (player.avgObjectiveDamage > 0 && player.avgObjectiveDamage < 18000) {
    candidates.push({
      key: 'role_jug_obj',
      category: '정글 기본 의무 · 오브젝트 주도권 부족',
      title: `정글 오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}(기본 의무 22k)로 오브젝트 설계 약함`,
      evidence: `오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()} · 오브젝트 직전 데스 ${player.avgPreObjectiveDeaths}회`,
      potentialMessage:
        '자유랭크에서 정글러의 오브젝트 주도권이 약해지면 강사이드 우위가 승리로 환전되지 않습니다. 유리한 라인 웨이브가 박히는 타이밍에 유충·용 선합류를 과감하게 콜해야 합니다.',
      nextStepAction: {
        metricKey: 'early_skirmish_join',
        difficulty: 'medium',
        title: `${player.displayName}(정글) 유충·드래곤 50초 전 선합류 동선 설계`,
        currentValue: `오브젝트 딜 ${player.avgObjectiveDamage.toLocaleString()}`,
        goalValue: '22k+ 및 수적 우세 선합류',
        howToExecute:
          '첫 유충(6분)·드래곤 생성 50초 전 강사이드 쪽 캠프를 비우고 아군과 먼저 모입니다.',
      },
      priority: 95,
    });
  }
  if (player.avgKp < 55) {
    candidates.push({
      key: 'role_jug_kp',
      category: '정글 기본 의무 · 교전 관여율 저조',
      title: `정글 킬 관여율 ${player.avgKp}%로 초반·중반 팀 교전 개입이 부족함`,
      evidence: `KP ${player.avgKp}% (정글 기본 의무 ≥ 55%)`,
      potentialMessage:
        '풀캠프 위주로 돌다 팀 소규모 교전 타이밍을 놓치는 구간이 보입니다. 강사이드 웨이브가 밀릴 때 캠프 1개를 미루고 먼저 커버·다이브 각을 열어줘야 합니다.',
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
}

function addSoloLaneCandidates(
  player: PlayerAggregate,
  roleLabel: string,
  candidates: WeaknessCandidate[]
): void {
  if (player.avgGoldDiff15 < -250 || player.avgCsDiff15 < -5) {
    candidates.push({
      key: 'role_solo_lane',
      category: `${roleLabel} 기본 의무 · 초반 15분 열세`,
      title: `${roleLabel} 15분 평균 ${formatSigned(player.avgGoldDiff15)}G · CS ${formatSigned(player.avgCsDiff15, 1)}로 초반 주도권 열세`,
      evidence: `10분 ${formatSigned(player.avgGoldDiff10)}G → 15분 ${formatSigned(player.avgGoldDiff15)}G · CSPM ${player.avgCspm}`,
      potentialMessage:
        '초반 라인전에서 밀린 상태로 중반에 들어가면 팀이 강사이드 운영을 설계하기 어렵습니다. 상대가 강한 매치업에서는 킬 욕심을 버리고 15분 CS·골드 손실을 방어하는 것이 최우선입니다.',
      nextStepAction: {
        metricKey: 'lane_diff_15',
        difficulty: 'medium',
        title: `${player.displayName}(${roleLabel}) 15분 맞라이너 CS 격차 -6 · 골드 -350G 이내 방어`,
        currentValue: `15분 ${formatSigned(player.avgGoldDiff15)}G / CS ${formatSigned(player.avgCsDiff15, 1)}`,
        goalValue: '15분 ≥ -350G / CS ≥ -6',
        howToExecute:
          '초반 불리한 상성에서 무리한 딜교환을 끊고 웨이브 받아먹기와 갱킹 회피에 집중합니다.',
      },
      priority: 94 + Math.min(20, Math.abs(player.avgGoldDiff15) / 50),
    });
  }
  if (player.avgEffectiveDamageRatio < 50 && player.avgDamagePerGold < 1.0) {
    candidates.push({
      key: 'role_solo_effdmg',
      category: `${roleLabel} 딜 효율 · 킬 결정력 보강`,
      title: `킬 직결 유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x로 낮음`,
      evidence: `유효 딜 ${player.avgEffectiveDamageRatio}% · 딜 효율 ${player.avgDamagePerGold}x · KP ${player.avgKp}%`,
      potentialMessage:
        '성장 골드 대비 실제 킬로 이어지는 교전 임팩트가 부족합니다. 사이드에서 단순 딜교환만 반복하기보다 아군 CC·이니시 타이밍에 핵심 딜러를 노리는 합류각을 잡아야 합니다.',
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

export function addRoleSpecificWeaknesses(
  player: PlayerAggregate,
  role: Role,
  roleLabel: string,
  candidates: WeaknessCandidate[]
): void {
  if (role === 'ADC') addAdcCandidates(player, candidates);
  else if (role === 'SUP') addSupCandidates(player, candidates);
  else if (role === 'JUG') addJugCandidates(player, candidates);
  else addSoloLaneCandidates(player, roleLabel, candidates);
}
