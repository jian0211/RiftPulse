import { ROLE_LABELS } from '../types/analytics.ts';
import type {
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  PlayerMatchMetrics,
  Role,
  RosterMember,
} from '../types/analytics.ts';
import type { WinPillarId } from './winPillars.ts';
import {
  buildDualAxisDiagnosis,
  buildIndividualThreeLayerScore,
  buildPersonalDualTopActions,
  buildPersonalTeamContributionScore,
  computeTeamScore100,
  DUAL_AXIS_PASS_CUTOFF,
  type DualAxisDiagnosis,
  type IndividualThreeLayerScore,
  type PersonalTeamContributionScore,
  type TeamScore100,
} from './dualAxisKpi.ts';

export * from './dualAxisKpi.ts';

export type KpiStatus = 'pass' | 'warn' | 'fail' | 'missing';

export type KpiHorizon = 'all' | 'recent10' | 'recent5' | 'single';

export type CompetencyId =
  | 'laning_wave'
  | 'map_vision'
  | 'objective_side'
  | 'combat_positioning'
  | 'death_control';

export type KpiId =
  | 'ind_gd_csd_15'
  | 'ind_cspm'
  | 'ind_solo_deaths'
  | 'ind_dmg_per_gold'
  | 'ind_vspm'
  | 'team_early_plates'
  | 'team_obj_setup'
  | 'team_kill_obj_conv'
  | 'team_vspm'
  | 'team_lead_closing';

export type CrossDiagnosisPatternId =
  | 'ideal_sync'
  | 'ind_high_team_low'
  | 'team_high_ind_low'
  | 'both_low';

export interface FiveCompetencyItem {
  id: CompetencyId;
  order: number;
  title: string;
  checkQuestion: string;
  mappedPillarIds: WinPillarId[];
  mappedPillarLabels: string[];
  mappedKpiIds: KpiId[];
  status: KpiStatus;
  statusLabel: string;
  scorePct: number;
  evidenceSummary: string;
}

export interface KpiScorecardRow {
  id: KpiId;
  group: 'individual' | 'team';
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  positionContext: string;
  actualDisplay: string;
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  passRatePct: number | null;
  /** Baseline 대비 정규화 달성도 (100 = 기준치 충족, 0~130 범위 클램프) */
  baselinePct: number | null;
  status: KpiStatus;
  statusLabel: '충족' | '주의' | '미달' | '누락';
  severityScore: number;
  competencyId: CompetencyId;
  pillarId: WinPillarId;
  pillarLabel: string;
  dataQuality: 'direct' | 'proxy' | 'missing';
  measurementNote: string;
}

export interface MemberCrossProfile {
  memberKey: string;
  displayName: string;
  primaryRole: Role | null;
  games: number;
  wins: number;
  winRate: number;
  indScorePct: number;
  teamScorePct: number;
  gap: number;
  patternId: CrossDiagnosisPatternId;
  patternLabel: string;
  keyLeakage: string;
}

export interface PhaseTurnDiagnostic {
  phaseKey: 'early' | 'mid' | 'late';
  phaseLabel: string;
  timeWindow: string;
  status: KpiStatus;
  statusLabel: string;
  evidence: string;
  diagnosis: string;
}

export interface TopActionItem {
  rank: 1 | 2 | 3;
  kpiId: KpiId;
  competencyId: CompetencyId;
  competencyLabel: string;
  pillarId: WinPillarId;
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  title: string;
  situation: string;
  problem: string;
  action: string;
  currentValue: string;
  goalValue: string;
}

export interface DataGapSuggestion {
  id: string;
  title: string;
  missingMetrics: string;
  whyNeeded: string;
  collectionHint: string;
}

export interface AvailableRoleSummary {
  role: Role;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

export interface KpiCrossDiagnosisReport {
  targetScope: string; // 'TEAM' or memberKey
  targetLabel: string;
  targetRole: Role | null;
  roleFilter: Role | 'ALL';
  availableRoles: AvailableRoleSummary[];
  horizon: KpiHorizon;
  horizonLabel: string;
  selectedMatchId: string | null;
  availableMatches: AnalyzedMatch[];
  scopedMatches: AnalyzedMatch[];
  matchCount: number;
  wins: number;
  losses: number;
  winRate: number;
  individualSummary: {
    pass: number;
    warn: number;
    fail: number;
    missing: number;
    scorePct: number;
  };
  teamSummary: {
    pass: number;
    warn: number;
    fail: number;
    missing: number;
    scorePct: number;
  };
  competencies: FiveCompetencyItem[];
  individualKpis: KpiScorecardRow[];
  teamKpis: KpiScorecardRow[];
  crossDiagnosis: {
    patternId: CrossDiagnosisPatternId;
    patternTitle: string;
    patternTag: string;
    headline: string;
    gapSummary: string;
    primaryCompetencyLabel: string;
    detailParagraphs: string[];
    phaseBreakdowns: PhaseTurnDiagnostic[];
    memberMatrix: MemberCrossProfile[];
  };
  topActions: TopActionItem[];
  individualTopActions: TopActionItem[];
  personalDualTopActions: TopActionItem[];
  teamScore100: TeamScore100;
  individualThreeLayer: IndividualThreeLayerScore | null;
  personalTeamContribution: PersonalTeamContributionScore | null;
  dualAxisVerdict: DualAxisDiagnosis | null;
  dataGapSuggestions: DataGapSuggestion[];
}

export const PILLAR_SHORT_LABELS: Record<WinPillarId, string> = {
  early: '기둥 01 · 초반 기반',
  objective: '기둥 02 · 오브젝트 설계',
  risk: '기둥 03 · 리스크 관리',
  combat: '기둥 04 · 전투 · 마무리',
};

export const COMPETENCY_BLUEPRINTS: Array<{
  id: CompetencyId;
  order: number;
  title: string;
  checkQuestion: string;
  mappedPillarIds: WinPillarId[];
  mappedKpiIds: KpiId[];
}> = [
  {
    id: 'laning_wave',
    order: 1,
    title: '라인전 및 웨이브 관리',
    checkQuestion:
      '단순 CS 수급을 넘어 프리징·빅웨이브 설계로 상대의 손실을 유도했는가?',
    mappedPillarIds: ['early'],
    mappedKpiIds: ['ind_gd_csd_15', 'ind_cspm', 'team_early_plates'],
  },
  {
    id: 'map_vision',
    order: 2,
    title: '맵 리딩과 시야 장악',
    checkQuestion:
      '상대 정글 동선을 추론하고, 교전 1분 전 핵심 길목에 시야를 선점했는가?',
    mappedPillarIds: ['objective', 'risk'],
    mappedKpiIds: ['ind_vspm', 'team_vspm'],
  },
  {
    id: 'objective_side',
    order: 3,
    title: '오브젝트 타이밍과 사이드 운영',
    checkQuestion:
      '주요 오브젝트 생성 40~60초 전 라인 주도권을 확보하고 텔레포트 유무에 맞춰 사이드를 운영했는가?',
    mappedPillarIds: ['objective'],
    mappedKpiIds: ['team_obj_setup', 'team_kill_obj_conv'],
  },
  {
    id: 'combat_positioning',
    order: 4,
    title: '교전 포지셔닝 및 스킬 배분',
    checkQuestion:
      '역할군에 맞는 거리를 유지하고, 상대 핵심 스킬이 빠진 타이밍에 맞춰 스킬을 배분했는가?',
    mappedPillarIds: ['combat'],
    mappedKpiIds: ['ind_dmg_per_gold', 'team_lead_closing'],
  },
  {
    id: 'death_control',
    order: 5,
    title: '데스 관리 (손해 최소화)',
    checkQuestion:
      '불리한 구도에서 무리한 교전을 피하고 경험치를 챙기며 다음 턴을 기약했는가?',
    mappedPillarIds: ['risk'],
    mappedKpiIds: ['ind_solo_deaths', 'team_lead_closing'],
  },
];

export interface KpiBaselineSpecItem {
  id: KpiId;
  group: 'individual' | 'team';
  name: string;
  baseline: string;
  flexibilityNote: string;
  competencyId: CompetencyId;
  pillarId: WinPillarId;
}

export const KPI_BASELINE_SPEC: KpiBaselineSpecItem[] = [
  {
    id: 'ind_gd_csd_15',
    group: 'individual',
    name: '15분 격차 (GD@15 / CSD@15)',
    baseline: '0 이상 (불리 상성 약 -300G / -10CS 이내 방어)',
    flexibilityNote: '서포터는 CS 격차 대신 15분 골드차 중심으로 탄력 해석',
    competencyId: 'laning_wave',
    pillarId: 'early',
  },
  {
    id: 'ind_cspm',
    group: 'individual',
    name: '분당 CS (CS/min)',
    baseline: '라이너 기준 평균 6.5 ~ 7.0개 이상',
    flexibilityNote: '정글은 캠프 효율(≥ 5.8) 탄력 적용, 서포터는 수급 의무 면제',
    competencyId: 'laning_wave',
    pillarId: 'early',
  },
  {
    id: 'ind_solo_deaths',
    group: 'individual',
    name: '솔로 데스 (Unassisted Deaths)',
    baseline: '게임당 1회 이하',
    flexibilityNote: '시야 없는 사이드 푸시·무리한 1:1 공짜 데스 억제 (현재 고립사 실측 기준)',
    competencyId: 'death_control',
    pillarId: 'risk',
  },
  {
    id: 'ind_dmg_per_gold',
    group: 'individual',
    name: '골드 대비 딜량 (DMG/Gold)',
    baseline: '딜러 포지션 기준 1.0 이상',
    flexibilityNote: '탱커·유틸 서포터 및 탱 정글은 역할군 특성에 맞춰 하한 탄력 해석',
    competencyId: 'combat_positioning',
    pillarId: 'combat',
  },
  {
    id: 'ind_vspm',
    group: 'individual',
    name: '분당 시야 점수 (개인 VSPM)',
    baseline: '라이너 1.0점 이상 / 정글·서포터 2.0점 이상',
    flexibilityNote: '9레벨 장신구 전환 및 교전 1분 전 핵심 길목 시야 선점 기준',
    competencyId: 'map_vision',
    pillarId: 'objective',
  },
  {
    id: 'team_early_plates',
    group: 'team',
    name: '초반 우위 · 포탑 압박',
    baseline: '15분 팀 골드차 ≥ +1,000G · 팀 포탑 철거 딜 ≥ 22k',
    flexibilityNote: '라인전 우세를 15분 골드 격차와 실제 포탑 철거 압박으로 환산했는지 점검',
    competencyId: 'laning_wave',
    pillarId: 'early',
  },
  {
    id: 'team_obj_setup',
    group: 'team',
    name: '오브젝트 선점 타이밍',
    baseline: '생성 30~45초 전 3인+ 집결 · 시야 장악 (확보율 ≥ 60%)',
    flexibilityNote: '기존 기둥 02의 합류 인원 우세 원칙과 연동해 판정',
    competencyId: 'objective_side',
    pillarId: 'objective',
  },
  {
    id: 'team_kill_obj_conv',
    group: 'team',
    name: '킬-오브젝트 전환율',
    baseline: '전환율 ≥ 65% · 미전환 기회 ≤ 0.8회/판',
    flexibilityNote: '단순 킬 추격 대신 오브젝트·포탑 후속 이득 연결 비율과 미전환 빈도 동시 측정',
    competencyId: 'objective_side',
    pillarId: 'combat',
  },
  {
    id: 'team_vspm',
    group: 'team',
    name: '팀 합산 시야 점수',
    baseline: '팀 전체 분당 시야 ≥ 6.5점 · 제어와드 ≥ 4인 분담',
    flexibilityNote: '5인 고정 큐 기준 서폿 단독 부담을 넘어 4인 이상 제어와드 분담 여부 병행 확인',
    competencyId: 'map_vision',
    pillarId: 'objective',
  },
  {
    id: 'team_lead_closing',
    group: 'team',
    name: '리드 굳히기',
    baseline: '15분 리드 승률 ≥ 75% · 급락(Throw) ≤ 15%',
    flexibilityNote: '15분 우세 경기 승률과 Throw 억제율을 동시에 반영해 점수 산출',
    competencyId: 'death_control',
    pillarId: 'combat',
  },
];

export const CROSS_DIAGNOSIS_RULES: Array<{
  id: CrossDiagnosisPatternId;
  axisTag: string;
  title: string;
  diagnosis: string;
  focusAction: string;
}> = [
  {
    id: 'ind_high_team_low',
    axisTag: '개인 KPI 우수 × 팀 KPI 부진',
    title: '턴 배분 지연 · 사이드 합류 괴리',
    diagnosis:
      '라인전과 개인 체급은 이겼으나 웨이브를 밀어놓고 쓰는 턴 배분이 늦었거나, 사이드 운영 중 합류 타이밍이 어긋나 팀이 수적 열세 교전을 반복했을 가능성이 높습니다.',
    focusAction:
      '오브젝트 생성 45~60초 전 웨이브 푸시 후 즉시 합류 콜을 맞춰 개인 우위를 팀 이득으로 전환합니다.',
  },
  {
    id: 'ideal_sync',
    axisTag: '개인 KPI 우수 × 팀 KPI 우수',
    title: '이상적 싱크 · 표준 승리 패턴',
    diagnosis:
      '개인 라인전·자원 효율과 팀 단위 오브젝트 선점·리드 굳히기가 맞물린 상태입니다.',
    focusAction:
      '현재 경기의 초반 웨이브 설계와 오브젝트 선집결 루틴을 팀의 표준 콜로 고정합니다.',
  },
  {
    id: 'both_low',
    axisTag: '개인 KPI 부진 × 팀 KPI 부진',
    title: '기본기 · 운영 동시 붕괴 (최우선 교정)',
    diagnosis:
      '개인 마지노선(15분 방어·고립사 억제)과 팀 합류·시야가 동시에 흔들려 스노우볼이 크게 벌어진 상태입니다.',
    focusAction:
      '복잡한 설계보다 15분 -300G 방어, 게임당 솔로 데스 1회 이하, 3인+ 선집결부터 우선 복구합니다.',
  },
  {
    id: 'team_high_ind_low',
    axisTag: '팀 KPI 우수 × 개인 KPI 부진',
    title: '과도한 로밍·조기 합류로 체급 저하',
    diagnosis:
      '팀 운영 호흡은 좋았으나 과도한 로밍이나 조기 합류로 본인 라인 미니언·경험치를 대량 손실해 중후반 체급이 무너진 상태일 가능성이 높습니다.',
    focusAction:
      '합류 전 최소 1웨이브 이상을 포탑에 밀어 넣은 뒤 이동하여 CS/min 6.5~7.0 마지노선을 지킵니다.',
  },
];

function clampPct(n: number): number {
  return Math.max(0, Math.min(140, Math.round(n)));
}

function alignPctWithStatus(rawPct: number, status: KpiStatus): number {
  const pct = clampPct(rawPct);
  if (status === 'pass') return Math.max(100, pct);
  if (status === 'warn') return Math.min(99, pct);
  if (status === 'fail') return Math.min(85, pct);
  return pct;
}

const HORIZON_LABELS: Record<KpiHorizon, string> = {
  all: '전체 누적',
  recent10: '최근 10경기',
  recent5: '최근 5경기',
  single: '단판 정밀 분석',
};

const LANER_ROLES: Role[] = ['TOP', 'MID', 'ADC'];
const VISION_CORE_ROLES: Role[] = ['JUG', 'SUP'];
const DEALER_ROLES: Role[] = ['TOP', 'MID', 'ADC'];

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((sum, n) => sum + n, 0) / nums.length;
}

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function fmtSigned(n: number, suffix = '', decimals = 0): string {
  const fixed = decimals > 0 ? n.toFixed(decimals) : `${Math.round(n)}`;
  return `${n > 0 ? '+' : ''}${fixed}${suffix}`;
}

function statusToLabel(status: KpiStatus): '충족' | '주의' | '미달' | '누락' {
  if (status === 'pass') return '충족';
  if (status === 'warn') return '주의';
  if (status === 'fail') return '미달';
  return '누락';
}

function statusToPoints(status: KpiStatus): number | null {
  if (status === 'pass') return 100;
  if (status === 'warn') return 58;
  if (status === 'fail') return 15;
  return null;
}

function getPrimaryRoleFromPlayers(players: PlayerMatchMetrics[]): Role | null {
  if (players.length === 0) return null;
  const counts: Record<Role, number> = { TOP: 0, JUG: 0, MID: 0, ADC: 0, SUP: 0 };
  for (const p of players) {
    counts[p.role] = (counts[p.role] || 0) + 1;
  }
  const sorted = (Object.keys(counts) as Role[]).sort((a, b) => counts[b] - counts[a]);
  return counts[sorted[0]] > 0 ? sorted[0] : null;
}

function getPlayerPlates(p: PlayerMatchMetrics): number {
  if (typeof p.turretPlatesTaken === 'number' && p.turretPlatesTaken > 0) {
    return p.turretPlatesTaken;
  }
  return p.turretPlates ?? 0;
}

function getMatchGoldDiff15(m: AnalyzedMatch): number {
  if (typeof m.goldDiff15 === 'number' && Number.isFinite(m.goldDiff15)) {
    return m.goldDiff15;
  }
  return m.goldTimeline?.find((pt) => pt.minute === 15)?.teamGoldDiff ?? 0;
}

function getMatchConversionStats(m: AnalyzedMatch) {
  const objs = m.objectiveWindows || [];
  const missed = (m.missedOpportunities || []).filter(
    (ev) => ev.type === 'POST_FIGHT_OBJ_MISS' || ev.type === 'POST_KILL_TURRET_WASTE'
  );
  let converted = 0;
  for (const o of objs) {
    if (
      o.securedByUs ||
      (o.afterTurretsTaken && o.afterTurretsTaken > 0) ||
      o.aftermathRating === 'snowball'
    ) {
      converted += 1;
    }
  }
  const totalChances = converted + missed.length;
  return {
    converted,
    missedCount: missed.length,
    totalChances,
    ratePct: totalChances > 0 ? Math.round((converted / totalChances) * 100) : null,
  };
}

function evaluateIndividualKpis(
  matches: AnalyzedMatch[],
  targetScope: string,
  targetRole: Role | null
): KpiScorecardRow[] {
  const isTeam = targetScope === 'TEAM';

  const selectPlayers = (m: AnalyzedMatch): PlayerMatchMetrics[] => {
    if (isTeam) {
      const squad = m.players.filter((p) => p.isSquadMember);
      return squad.length > 0 ? squad : m.players;
    }
    const found = m.players.find((p) => p.memberKey === targetScope);
    return found ? [found] : [];
  };

  const matchEntries = matches
    .map((m) => ({ match: m, players: selectPlayers(m) }))
    .filter((entry) => entry.players.length > 0);

  if (matchEntries.length === 0) {
    return buildMissingIndividualRows();
  }

  const winEntries = matchEntries.filter((e) => e.match.win);
  const lossEntries = matchEntries.filter((e) => !e.match.win);

  const allScopedPlayers = matchEntries.flatMap((e) => e.players);
  const distinctIndividualRoles = !isTeam
    ? Array.from(new Set(allScopedPlayers.map((p) => p.role)))
    : [];
  const isMixedIndividualRoles = !isTeam && distinctIndividualRoles.length > 1;

  // --------------------------------------------------------------------------
  // 1. GD@15 / CSD@15
  // --------------------------------------------------------------------------
  const evalGdCsdPlayer = (p: PlayerMatchMetrics): KpiStatus => {
    const isSup = p.role === 'SUP';
    if (isSup) {
      if (p.goldDiff15 >= 0) return 'pass';
      if (p.goldDiff15 >= -300) return 'warn';
      return 'fail';
    }
    if (p.goldDiff15 >= 0 && p.csDiff15 >= 0) return 'pass';
    if (p.goldDiff15 >= -300 && p.csDiff15 >= -10) return 'warn';
    return 'fail';
  };

  const gdCsdPool = (entries: typeof matchEntries) =>
    entries.flatMap((e) => {
      if (isTeam) {
        const laners = e.players.filter((p) => p.role !== 'SUP');
        return laners.length > 0 ? laners : e.players;
      }
      return e.players;
    });

  const allGdPlayers = gdCsdPool(matchEntries);
  const winGdPlayers = gdCsdPool(winEntries);
  const lossGdPlayers = gdCsdPool(lossEntries);

  const nonSupGdPlayers = allGdPlayers.filter((p) => p.role !== 'SUP');
  const winNonSupGdPlayers = winGdPlayers.filter((p) => p.role !== 'SUP');
  const lossNonSupGdPlayers = lossGdPlayers.filter((p) => p.role !== 'SUP');

  const avgGd15 = avg(allGdPlayers.map((p) => p.goldDiff15));
  const avgCsd15 =
    nonSupGdPlayers.length > 0
      ? avg(nonSupGdPlayers.map((p) => p.csDiff15))
      : avg(allGdPlayers.map((p) => p.csDiff15));

  const gdPassRate = Math.round(
    (allGdPlayers.filter((p) => evalGdCsdPlayer(p) === 'pass').length /
      Math.max(1, allGdPlayers.length)) *
      100
  );
  const isSupOnly = !isTeam && nonSupGdPlayers.length === 0;
  const gdStatus: KpiStatus = isSupOnly
    ? avgGd15 >= 0
      ? 'pass'
      : avgGd15 >= -300
        ? 'warn'
        : 'fail'
    : avgGd15 >= 0 && avgCsd15 >= 0
      ? 'pass'
      : avgGd15 >= -300 && avgCsd15 >= -10
        ? 'warn'
        : 'fail';

  const gdOnlyPct = clampPct(100 + avgGd15 / 15);
  const csdOnlyPct = clampPct(100 + avgCsd15 * 2.5);
  let gdBaselinePct = isSupOnly
    ? gdOnlyPct
    : Math.min(gdOnlyPct, Math.round((gdOnlyPct + csdOnlyPct) / 2));
  if (gdStatus === 'fail') {
    gdBaselinePct = Math.min(gdBaselinePct, 85);
  } else if (gdStatus === 'warn') {
    gdBaselinePct = Math.min(gdBaselinePct, 96);
  }

  const fmtGdCsdSlice = (slice: PlayerMatchMetrics[], nonSupSlice: PlayerMatchMetrics[]) => {
    const g = avg(slice.map((p) => p.goldDiff15));
    if (isSupOnly) return fmtSigned(g, 'G');
    const c = avg((nonSupSlice.length > 0 ? nonSupSlice : slice).map((p) => p.csDiff15));
    return `${fmtSigned(g, 'G')} / ${fmtSigned(c, 'CS', 1)}`;
  };

  const gdRow: KpiScorecardRow = {
    id: 'ind_gd_csd_15',
    group: 'individual',
    label: '15분 격차 (GD@15 / CSD@15)',
    shortLabel: '15분 격차',
    baselineDisplay: isSupOnly
      ? 'GD ≥ 0G (방어 -300G)'
      : '≥ 0G / 0CS (불리 상성 -300G / -10CS)',
    positionContext: isTeam
      ? '탑·정글·미드·원딜 평균 (서폿 CS 제외)'
      : isSupOnly
        ? '서포터 특성상 15분 골드차 중심 탄력 판정'
        : isMixedIndividualRoles
          ? '포지션별 탄력 적용 (서폿 판 CS 격차 제외)'
          : `${targetRole ? ROLE_LABELS[targetRole] : '개인'} 15분 맞라인 격차`,
    actualDisplay: isSupOnly
      ? `${fmtSigned(avgGd15, 'G')} (CS ${fmtSigned(avgCsd15)})`
      : `${fmtSigned(avgGd15, 'G')} / ${fmtSigned(avgCsd15, 'CS', 1)}`,
    winAvgDisplay:
      winGdPlayers.length > 0 ? fmtGdCsdSlice(winGdPlayers, winNonSupGdPlayers) : null,
    lossAvgDisplay:
      lossGdPlayers.length > 0 ? fmtGdCsdSlice(lossGdPlayers, lossNonSupGdPlayers) : null,
    passRatePct: gdPassRate,
    baselinePct: gdBaselinePct,
    status: gdStatus,
    statusLabel: statusToLabel(gdStatus),
    severityScore:
      gdStatus === 'fail'
        ? Math.min(98, 68 + Math.round(Math.max(0, -avgGd15) / 45 + Math.max(0, -avgCsd15)))
        : gdStatus === 'warn'
          ? 48
          : 12,
    competencyId: 'laning_wave',
    pillarId: 'early',
    pillarLabel: PILLAR_SHORT_LABELS.early,
    dataQuality: 'direct',
    measurementNote: 'Riot Timeline 15분 스냅샷 맞라인 실측',
  };

  // --------------------------------------------------------------------------
  // 2. CS/min (per-game role-aware; SUP excluded from mixed-role CS average)
  // --------------------------------------------------------------------------
  const cspmThreshOf = (role: Role) => (role === 'JUG' ? 5.8 : 6.5);

  const cspmPool = (entries: typeof matchEntries) =>
    entries
      .flatMap((e) => {
        if (isTeam) return e.players.filter((p) => LANER_ROLES.includes(p.role));
        if (isMixedIndividualRoles) {
          return e.players.filter((p) => p.role !== 'SUP');
        }
        return e.players;
      })
      .filter((p) => typeof p.cspm === 'number' && Number.isFinite(p.cspm));

  const allCsPlayers = cspmPool(matchEntries);
  const winCsPlayers = cspmPool(winEntries);
  const lossCsPlayers = cspmPool(lossEntries);

  const isSupOnlyCs = !isTeam && !isMixedIndividualRoles && targetRole === 'SUP';
  const isJugOnlyCs = !isTeam && !isMixedIndividualRoles && targetRole === 'JUG';
  const cspmPassThresh = isJugOnlyCs ? 5.8 : isSupOnlyCs ? 1.0 : 6.5;
  const cspmWarnThresh = isJugOnlyCs ? 5.2 : isSupOnlyCs ? 0.7 : 5.8;

  let cspmRow: KpiScorecardRow;
  if (allCsPlayers.length === 0) {
    cspmRow = {
      id: 'ind_cspm',
      group: 'individual',
      label: '분당 CS (CS/min)',
      shortLabel: '분당 CS',
      baselineDisplay: isSupOnlyCs
        ? '서포터 면제 (라이너 ≥ 6.5~7.0)'
        : '라이너 평균 ≥ 6.5 ~ 7.0',
      positionContext: isSupOnlyCs
        ? '서포터는 라인 CS 수급 의무 면제'
        : '라이너(탑·미드·원딜) 기준',
      actualDisplay: isSupOnlyCs ? '면제' : '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: isSupOnlyCs ? 100 : null,
      status: isSupOnlyCs ? 'pass' : 'missing',
      statusLabel: isSupOnlyCs ? '충족' : '누락',
      severityScore: isSupOnlyCs ? 10 : 0,
      competencyId: 'laning_wave',
      pillarId: 'early',
      pillarLabel: PILLAR_SHORT_LABELS.early,
      dataQuality: isSupOnlyCs ? 'direct' : 'missing',
      measurementNote: isSupOnlyCs
        ? '서포터 포지션은 CS 수급 의무 면제'
        : '표본 내 분당 CS 필드 미포함',
    };
  } else {
    const avgCspm = avg(allCsPlayers.map((p) => p.cspm ?? 0));
    const avgCsRatio = isMixedIndividualRoles
      ? avg(allCsPlayers.map((p) => (p.cspm ?? 0) / cspmThreshOf(p.role)))
      : avgCspm / Math.max(0.1, cspmPassThresh);
    const csPassRate = Math.round(
      (allCsPlayers.filter((p) => (p.cspm ?? 0) >= cspmThreshOf(p.role)).length /
        allCsPlayers.length) *
        100
    );
    const csStatus: KpiStatus = isSupOnlyCs
      ? 'pass'
      : isMixedIndividualRoles
        ? avgCsRatio >= 1.0
          ? 'pass'
          : avgCsRatio >= 0.89
            ? 'warn'
            : 'fail'
        : avgCspm >= cspmPassThresh
          ? 'pass'
          : avgCspm >= cspmWarnThresh
            ? 'warn'
            : 'fail';

    cspmRow = {
      id: 'ind_cspm',
      group: 'individual',
      label: '분당 CS (CS/min)',
      shortLabel: '분당 CS',
      baselineDisplay: isSupOnlyCs
        ? '서포터 면제 (라이너 ≥ 6.5~7.0)'
        : isJugOnlyCs
          ? '정글 탄력 ≥ 5.8 (라이너 ≥ 6.5~7.0)'
          : isMixedIndividualRoles
            ? '포지션별 탄력 (라이너 ≥ 6.5 · 정글 ≥ 5.8 · 서폿 면제)'
            : '라이너 ≥ 6.5 ~ 7.0',
      positionContext: isTeam
        ? '라이너 3포지션(탑·미드·원딜) 실측 평균'
        : isSupOnlyCs
          ? '서포터는 라인 CS 수급 의무 면제 (참고 표기)'
          : isJugOnlyCs
            ? '정글 캠프 수급 특성 반영 탄력 기준'
            : isMixedIndividualRoles
              ? `비서폿 ${allCsPlayers.length}판 포지션별 기준 적용`
              : `${targetRole ? ROLE_LABELS[targetRole] : '라이너'} 수급 효율`,
      actualDisplay: `${round2(avgCspm).toFixed(2)}/분`,
      winAvgDisplay:
        winCsPlayers.length > 0
          ? `${round2(avg(winCsPlayers.map((p) => p.cspm ?? 0))).toFixed(2)}/분`
          : null,
      lossAvgDisplay:
        lossCsPlayers.length > 0
          ? `${round2(avg(lossCsPlayers.map((p) => p.cspm ?? 0))).toFixed(2)}/분`
          : null,
      passRatePct: isSupOnlyCs ? null : csPassRate,
      baselinePct: isSupOnlyCs ? 100 : alignPctWithStatus(avgCsRatio * 100, csStatus),
      status: csStatus,
      statusLabel: statusToLabel(csStatus),
      severityScore:
        csStatus === 'fail'
          ? Math.min(92, 62 + Math.round(Math.max(0, 1 - avgCsRatio) * 100))
          : csStatus === 'warn'
            ? 44
            : 10,
      competencyId: 'laning_wave',
      pillarId: 'early',
      pillarLabel: PILLAR_SHORT_LABELS.early,
      dataQuality: 'direct',
      measurementNote: '전체 경기 시간 대비 미니언·중립 몬스터 CS/분 실측',
    };
  }

  // --------------------------------------------------------------------------
  // 3. 솔로 데스 (Unassisted / 고립사 기준)
  // --------------------------------------------------------------------------
  const allSoloPlayers = matchEntries.flatMap((e) => e.players);
  const winSoloPlayers = winEntries.flatMap((e) => e.players);
  const lossSoloPlayers = lossEntries.flatMap((e) => e.players);

  const avgIsoDeaths = avg(allSoloPlayers.map((p) => p.isolatedDeaths ?? 0));
  const soloPassRate = Math.round(
    (allSoloPlayers.filter((p) => (p.isolatedDeaths ?? 0) <= 1).length /
      Math.max(1, allSoloPlayers.length)) *
      100
  );
  const soloStatus: KpiStatus =
    avgIsoDeaths <= 1.0 ? 'pass' : avgIsoDeaths <= 1.6 ? 'warn' : 'fail';

  const soloRow: KpiScorecardRow = {
    id: 'ind_solo_deaths',
    group: 'individual',
    label: '솔로 데스 (고립사 기준)',
    shortLabel: '솔로·고립 데스',
    baselineDisplay: '게임당 ≤ 1.0회',
    positionContext: isTeam
      ? '팀원 1인당 경기 평균 고립 데스'
      : isMixedIndividualRoles
        ? '전체 경기 아군 미근접 고립사 평균'
        : `${targetRole ? ROLE_LABELS[targetRole] : '개인'} 경기당 아군 미근접 고립사`,
    actualDisplay: `${round2(avgIsoDeaths).toFixed(2)}회/판`,
    winAvgDisplay:
      winSoloPlayers.length > 0
        ? `${round2(avg(winSoloPlayers.map((p) => p.isolatedDeaths ?? 0))).toFixed(2)}회`
        : null,
    lossAvgDisplay:
      lossSoloPlayers.length > 0
        ? `${round2(avg(lossSoloPlayers.map((p) => p.isolatedDeaths ?? 0))).toFixed(2)}회`
        : null,
    passRatePct: soloPassRate,
    baselinePct: alignPctWithStatus(125 - avgIsoDeaths * 25, soloStatus),
    status: soloStatus,
    statusLabel: statusToLabel(soloStatus),
    severityScore:
      soloStatus === 'fail'
        ? Math.min(96, 66 + Math.round((avgIsoDeaths - 1.0) * 20))
        : soloStatus === 'warn'
          ? 52
          : 10,
    competencyId: 'death_control',
    pillarId: 'risk',
    pillarLabel: PILLAR_SHORT_LABELS.risk,
    dataQuality: 'proxy',
    measurementNote:
      '아군 지원 없는 고립사(isolatedDeaths) 실측 · 순수 1:1 단독 피격 로그는 보완 권장',
  };

  // --------------------------------------------------------------------------
  // 4. 골드 대비 딜량 (DMG/Gold) — per-game role-aware
  // --------------------------------------------------------------------------
  const dmgThreshOf = (role: Role) =>
    role === 'SUP' ? 0.65 : role === 'JUG' ? 0.85 : 1.0;

  const dmgPool = (entries: typeof matchEntries) =>
    entries.flatMap((e) =>
      isTeam ? e.players.filter((p) => DEALER_ROLES.includes(p.role)) : e.players
    );

  const allDmgPlayers = dmgPool(matchEntries);
  const winDmgPlayers = dmgPool(winEntries);
  const lossDmgPlayers = dmgPool(lossEntries);

  const avgDmgPerGold = avg(allDmgPlayers.map((p) => p.damagePerGoldRatio ?? 0));
  const avgDmgRatio = avg(
    allDmgPlayers.map((p) => (p.damagePerGoldRatio ?? 0) / dmgThreshOf(p.role))
  );
  const dmgPassRate = Math.round(
    (allDmgPlayers.filter(
      (p) => (p.damagePerGoldRatio ?? 0) >= dmgThreshOf(p.role)
    ).length /
      Math.max(1, allDmgPlayers.length)) *
      100
  );
  const dmgStatus: KpiStatus =
    avgDmgRatio >= 1.0 ? 'pass' : avgDmgRatio >= 0.85 ? 'warn' : 'fail';

  const dmgRow: KpiScorecardRow = {
    id: 'ind_dmg_per_gold',
    group: 'individual',
    label: '골드 대비 딜량 (DMG/Gold)',
    shortLabel: 'DMG/Gold',
    baselineDisplay: isMixedIndividualRoles
      ? '포지션별 탄력 (딜러 ≥ 1.0 · 정글 ≥ 0.85 · 서폿 ≥ 0.65)'
      : !isTeam && targetRole === 'SUP'
        ? '서폿 탄력 ≥ 0.65 (딜러 ≥ 1.0)'
        : !isTeam && targetRole === 'JUG'
          ? '정글 탄력 ≥ 0.85 (딜러 ≥ 1.0)'
          : '딜러 포지션 ≥ 1.00',
    positionContext: isTeam
      ? '딜러 라이너(탑·미드·원딜) 기준 평균'
      : isMixedIndividualRoles
        ? '경기별 포지션 기준 대비 화력 효율'
        : targetRole === 'SUP'
          ? '유틸/탱커 서포터 특성 반영 탄력 기준'
          : targetRole === 'JUG'
            ? '정글 역할군 특성 반영 탄력 기준'
            : '딜러 포지션 표준 화력 효율 기준',
    actualDisplay: `${round2(avgDmgPerGold).toFixed(2)}`,
    winAvgDisplay:
      winDmgPlayers.length > 0
        ? `${round2(avg(winDmgPlayers.map((p) => p.damagePerGoldRatio ?? 0))).toFixed(2)}`
        : null,
    lossAvgDisplay:
      lossDmgPlayers.length > 0
        ? `${round2(avg(lossDmgPlayers.map((p) => p.damagePerGoldRatio ?? 0))).toFixed(2)}`
        : null,
    passRatePct: dmgPassRate,
    baselinePct: alignPctWithStatus(avgDmgRatio * 100, dmgStatus),
    status: dmgStatus,
    statusLabel: statusToLabel(dmgStatus),
    severityScore:
      dmgStatus === 'fail'
        ? Math.min(90, 60 + Math.round(Math.max(0, 1.0 - avgDmgRatio) * 80))
        : dmgStatus === 'warn'
          ? 42
          : 10,
    competencyId: 'combat_positioning',
    pillarId: 'combat',
    pillarLabel: PILLAR_SHORT_LABELS.combat,
    dataQuality: 'direct',
    measurementNote: '챔피언 가한 피해량 ÷ 획득 골드 실측',
  };

  // --------------------------------------------------------------------------
  // 5. 분당 시야 점수 (개인 VSPM) — per-game role-aware
  // --------------------------------------------------------------------------
  const vspmThreshOf = (role: Role) => (VISION_CORE_ROLES.includes(role) ? 2.0 : 1.0);

  const allVspmPlayers = matchEntries.flatMap((e) => e.players);
  const winVspmPlayers = winEntries.flatMap((e) => e.players);
  const lossVspmPlayers = lossEntries.flatMap((e) => e.players);

  const vspmRatios = allVspmPlayers.map((p) => (p.vspm ?? 0) / vspmThreshOf(p.role));
  const avgVspmRatio = avg(vspmRatios);
  const avgVspmVal = avg(allVspmPlayers.map((p) => p.vspm ?? 0));
  const vspmPassRate = Math.round(
    (allVspmPlayers.filter((p) => (p.vspm ?? 0) >= vspmThreshOf(p.role)).length /
      Math.max(1, allVspmPlayers.length)) *
      100
  );

  const singleVspmTarget = targetRole ? vspmThreshOf(targetRole) : 1.0;
  const vspmStatus: KpiStatus =
    avgVspmRatio >= 1.0 ? 'pass' : avgVspmRatio >= 0.82 ? 'warn' : 'fail';

  const lanerVspm = avg(
    allVspmPlayers
      .filter((p) => !VISION_CORE_ROLES.includes(p.role))
      .map((p) => p.vspm ?? 0)
  );
  const coreVspm = avg(
    allVspmPlayers
      .filter((p) => VISION_CORE_ROLES.includes(p.role))
      .map((p) => p.vspm ?? 0)
  );

  const vspmRow: KpiScorecardRow = {
    id: 'ind_vspm',
    group: 'individual',
    label: '분당 시야 점수 (개인 VSPM)',
    shortLabel: '개인 시야/분',
    baselineDisplay:
      isTeam || isMixedIndividualRoles
        ? '라이너 ≥ 1.0 / 정글·서폿 ≥ 2.0'
        : `${targetRole ? ROLE_LABELS[targetRole] : '개인'} ≥ ${singleVspmTarget.toFixed(1)}점/분`,
    positionContext:
      isTeam || isMixedIndividualRoles
        ? `라이너 ${lanerVspm.toFixed(2)} · 정글/서폿 ${coreVspm.toFixed(2)}`
        : `${targetRole && VISION_CORE_ROLES.includes(targetRole) ? '시야 핵심 포지션(2.0)' : '라이너 포지션(1.0)'} 기준`,
    actualDisplay:
      isTeam || isMixedIndividualRoles
        ? `${avgVspmVal.toFixed(2)}점/분 (달성률 ${Math.round(avgVspmRatio * 100)}%)`
        : `${avgVspmVal.toFixed(2)}점/분`,
    winAvgDisplay:
      winVspmPlayers.length > 0
        ? `${avg(winVspmPlayers.map((p) => p.vspm ?? 0)).toFixed(2)}/분`
        : null,
    lossAvgDisplay:
      lossVspmPlayers.length > 0
        ? `${avg(lossVspmPlayers.map((p) => p.vspm ?? 0)).toFixed(2)}/분`
        : null,
    passRatePct: vspmPassRate,
    baselinePct: alignPctWithStatus(avgVspmRatio * 100, vspmStatus),
    status: vspmStatus,
    statusLabel: statusToLabel(vspmStatus),
    severityScore:
      vspmStatus === 'fail'
        ? Math.min(88, 58 + Math.round((1.0 - avgVspmRatio) * 70))
        : vspmStatus === 'warn'
          ? 40
          : 10,
    competencyId: 'map_vision',
    pillarId: 'objective',
    pillarLabel: PILLAR_SHORT_LABELS.objective,
    dataQuality: 'direct',
    measurementNote: '포지션별 기준(1.0 / 2.0) 대비 개인 VSPM 실측',
  };

  return [gdRow, cspmRow, soloRow, dmgRow, vspmRow];
}

function evaluateTeamKpis(matches: AnalyzedMatch[]): KpiScorecardRow[] {
  if (matches.length === 0) {
    return buildMissingTeamRows();
  }

  const wins = matches.filter((m) => m.win);
  const losses = matches.filter((m) => !m.win);

  // --------------------------------------------------------------------------
  // 1. 초반 우위 · 포탑 압박 (15분 팀 골드차 >= +1,000G & 팀 포탑 철거 >= 22k)
  // --------------------------------------------------------------------------
  const turretDmgOf = (m: AnalyzedMatch) =>
    m.players.reduce((sum, p) => sum + (p.damageDealtToTurrets || 0), 0);
  const fmtTeamK = (v: number) =>
    Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;

  const avgTeamGd15 = avg(matches.map(getMatchGoldDiff15));
  const avgTeamTurretDmg = avg(matches.map(turretDmgOf));
  const earlyPassRate = Math.round(
    (matches.filter(
      (m) => getMatchGoldDiff15(m) >= 1000 && turretDmgOf(m) >= 22000
    ).length /
      matches.length) *
      100
  );
  const plateStatus: KpiStatus =
    avgTeamGd15 >= 1000 && avgTeamTurretDmg >= 22000
      ? 'pass'
      : avgTeamGd15 >= 0 || avgTeamTurretDmg >= 18000
        ? 'warn'
        : 'fail';

  const gd15Pct = clampPct(100 + (avgTeamGd15 - 1000) / 35);
  const turretPct = clampPct((avgTeamTurretDmg / 22000) * 100);
  let earlyBaselinePct = clampPct(gd15Pct * 0.55 + turretPct * 0.45);
  if (plateStatus === 'warn') earlyBaselinePct = Math.min(earlyBaselinePct, 94);
  if (plateStatus === 'fail') earlyBaselinePct = Math.min(earlyBaselinePct, 75);

  const fmtEarlySlice = (slice: AnalyzedMatch[]) =>
    `${fmtSigned(avg(slice.map(getMatchGoldDiff15)), 'G')} · 포탑 ${fmtTeamK(
      avg(slice.map(turretDmgOf))
    )}`;

  const earlyPressureRow: KpiScorecardRow = {
    id: 'team_early_plates',
    group: 'team',
    label: '초반 우위 · 포탑 압박 (15분 골드차 · 포탑 철거)',
    shortLabel: '초반·포탑 압박',
    baselineDisplay: '15분 ≥ +1,000G · 포탑 ≥ 22k',
    positionContext: '15분 팀 골드 격차(55%) + 팀 합산 포탑 철거 화력(45%) 실측',
    actualDisplay: `${fmtSigned(avgTeamGd15, 'G')} · 포탑 ${fmtTeamK(avgTeamTurretDmg)}`,
    winAvgDisplay: wins.length > 0 ? fmtEarlySlice(wins) : null,
    lossAvgDisplay: losses.length > 0 ? fmtEarlySlice(losses) : null,
    passRatePct: earlyPassRate,
    baselinePct: earlyBaselinePct,
    status: plateStatus,
    statusLabel: statusToLabel(plateStatus),
    severityScore:
      plateStatus === 'fail'
        ? Math.min(92, 64 + Math.round(Math.max(0, 1000 - avgTeamGd15) / 100))
        : plateStatus === 'warn'
          ? 44
          : 10,
    competencyId: 'laning_wave',
    pillarId: 'early',
    pillarLabel: PILLAR_SHORT_LABELS.early,
    dataQuality: 'direct',
    measurementNote:
      'Riot 타임라인 15분 팀 골드차와 팀 합산 포탑 철거 딜 실측 (최근 패치 과다 집계되는 방패 수치 대체)',
  };

  // --------------------------------------------------------------------------
  // 2. 오브젝트 선점 타이밍 (생성 전 3인+ 집결 · 시야 · 확보율 >= 60%)
  // --------------------------------------------------------------------------
  const allObjs = matches.flatMap((m) => m.objectiveWindows || []);
  const winObjs = wins.flatMap((m) => m.objectiveWindows || []);
  const lossObjs = losses.flatMap((m) => m.objectiveWindows || []);

  let objSetupRow: KpiScorecardRow;
  if (allObjs.length === 0) {
    objSetupRow = {
      id: 'team_obj_setup',
      group: 'team',
      label: '오브젝트 선점 타이밍 (3인+ 집결 · 확보율)',
      shortLabel: '오브젝트 선점',
      baselineDisplay: '3인+ 집결 · 시야 선점 · 확보율 ≥ 60%',
      positionContext: '유충·드래곤·전령·바론 전체 오브젝트 창 기준',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'objective_side',
      pillarId: 'objective',
      pillarLabel: PILLAR_SHORT_LABELS.objective,
      dataQuality: 'missing',
      measurementNote: '표본 경기 내 오브젝트 타임라인 윈도우 없음',
    };
  } else {
    const secureRate = Math.round(
      (allObjs.filter((o) => o.securedByUs).length / allObjs.length) * 100
    );
    const objsWithNear = allObjs.filter((o) => typeof o.allyNearCount === 'number');
    const gather3PlusRate =
      objsWithNear.length > 0
        ? Math.round(
            (objsWithNear.filter((o) => (o.allyNearCount ?? 0) >= 3).length /
              objsWithNear.length) *
              100
          )
        : null;

    const matchObjPassCount = matches.filter((m) => {
      const mObjs = m.objectiveWindows || [];
      if (mObjs.length === 0) return false;
      const mSec = mObjs.filter((o) => o.securedByUs).length / mObjs.length;
      return mSec >= 0.6;
    }).length;
    const matchesWithObjs = matches.filter((m) => (m.objectiveWindows || []).length > 0).length;

    const objStatus: KpiStatus =
      secureRate >= 60 && (gather3PlusRate === null || gather3PlusRate >= 55)
        ? 'pass'
        : secureRate >= 48 || (gather3PlusRate !== null && gather3PlusRate >= 45)
          ? 'warn'
          : 'fail';

    const winSecRate =
      winObjs.length > 0
        ? Math.round((winObjs.filter((o) => o.securedByUs).length / winObjs.length) * 100)
        : null;
    const lossSecRate =
      lossObjs.length > 0
        ? Math.round((lossObjs.filter((o) => o.securedByUs).length / lossObjs.length) * 100)
        : null;

    let objBaselinePct =
      gather3PlusRate !== null
        ? clampPct((secureRate / 60) * 100 * 0.7 + (gather3PlusRate / 55) * 100 * 0.3)
        : clampPct((secureRate / 60) * 100);
    if (objStatus === 'warn') objBaselinePct = Math.min(objBaselinePct, 94);
    if (objStatus === 'fail') objBaselinePct = Math.min(objBaselinePct, 75);

    objSetupRow = {
      id: 'team_obj_setup',
      group: 'team',
      label: '오브젝트 선점 타이밍 (3인+ 집결 · 확보율)',
      shortLabel: '오브젝트 선점',
      baselineDisplay: '3인+ 선집결 · 확보율 ≥ 60%',
      positionContext:
        gather3PlusRate !== null
          ? `3인+ 집결률 ${gather3PlusRate}% · 단순 와드 수보다 선합류 인원 우세 병행 판정`
          : '오브젝트 확보율 기준',
      actualDisplay:
        gather3PlusRate !== null
          ? `확보 ${secureRate}% · 3인+ ${gather3PlusRate}%`
          : `확보 ${secureRate}%`,
      winAvgDisplay: winSecRate !== null ? `확보 ${winSecRate}%` : null,
      lossAvgDisplay: lossSecRate !== null ? `확보 ${lossSecRate}%` : null,
      passRatePct:
        matchesWithObjs > 0 ? Math.round((matchObjPassCount / matchesWithObjs) * 100) : null,
      baselinePct: objBaselinePct,
      status: objStatus,
      statusLabel: statusToLabel(objStatus),
      severityScore:
        objStatus === 'fail'
          ? Math.min(98, 70 + Math.round(Math.max(0, 60 - secureRate) * 0.9))
          : objStatus === 'warn'
            ? 50
            : 12,
      competencyId: 'objective_side',
      pillarId: 'objective',
      pillarLabel: PILLAR_SHORT_LABELS.objective,
      dataQuality: 'direct',
      measurementNote: `총 ${allObjs.length}회 오브젝트 윈도우 실측 (기둥 02 노이즈 필터 연계)`,
    };
  }

  // --------------------------------------------------------------------------
  // 3. 킬-오브젝트 전환율 (교전 승리 후 30초 내 포탑/오브젝트 전환)
  // --------------------------------------------------------------------------
  const convPerMatch = matches.map((m) => ({
    win: m.win,
    ...getMatchConversionStats(m),
  }));
  const totalConverted = convPerMatch.reduce((s, x) => s + x.converted, 0);
  const totalMissed = convPerMatch.reduce((s, x) => s + x.missedCount, 0);
  const totalChances = totalConverted + totalMissed;
  const avgMissedPerGame = avg(convPerMatch.map((x) => x.missedCount));

  let convRow: KpiScorecardRow;
  if (totalChances === 0) {
    convRow = {
      id: 'team_kill_obj_conv',
      group: 'team',
      label: '킬-오브젝트 전환율 (후속 이득 연결)',
      shortLabel: '킬-오브젝트 전환',
      baselineDisplay: '교전 승 후 30초 내 전환 ≥ 65%',
      positionContext: '오브젝트 후속 철거/스노우볼 및 미전환 기회 로그 기준',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'objective_side',
      pillarId: 'combat',
      pillarLabel: PILLAR_SHORT_LABELS.combat,
      dataQuality: 'missing',
      measurementNote: '교전 후 전환 집계 대상 이벤트 없음',
    };
  } else {
    const convRate = Math.round((totalConverted / totalChances) * 100);
    const winConv = convPerMatch.filter((x) => x.win);
    const lossConv = convPerMatch.filter((x) => !x.win);
    const calcGroupRate = (arr: typeof convPerMatch) => {
      const c = arr.reduce((s, x) => s + x.converted, 0);
      const t = arr.reduce((s, x) => s + x.totalChances, 0);
      return t > 0 ? `${Math.round((c / t) * 100)}%` : null;
    };

    const convStatus: KpiStatus =
      convRate >= 65 && avgMissedPerGame <= 0.8
        ? 'pass'
        : convRate >= 45
          ? 'warn'
          : 'fail';

    const convPassGames = convPerMatch.filter(
      (x) => x.ratePct !== null && x.ratePct >= 65
    ).length;
    const convEligibleGames = convPerMatch.filter((x) => x.ratePct !== null).length;

    const convOnlyPct = clampPct((convRate / 65) * 100);
    const missOnlyPct = clampPct(
      avgMissedPerGame <= 0.8
        ? 100 + (0.8 - avgMissedPerGame) * 35
        : Math.max(0, 100 - (avgMissedPerGame - 0.8) * 35)
    );
    let convBaselinePct = clampPct(convOnlyPct * 0.6 + missOnlyPct * 0.4);
    if (convStatus === 'warn') convBaselinePct = Math.min(convBaselinePct, 94);
    if (convStatus === 'fail') convBaselinePct = Math.min(convBaselinePct, 75);

    convRow = {
      id: 'team_kill_obj_conv',
      group: 'team',
      label: '킬-오브젝트 전환율 (후속 이득 연결)',
      shortLabel: '킬-오브젝트 전환',
      baselineDisplay: '전환율 ≥ 65% · 미전환 ≤ 0.8회/판',
      positionContext: `전환 ${totalConverted}회 vs 미전환 기회 ${totalMissed}회 (판당 ${avgMissedPerGame.toFixed(1)}회)`,
      actualDisplay: `${convRate}% (미전환 ${avgMissedPerGame.toFixed(1)}회/판)`,
      winAvgDisplay: calcGroupRate(winConv),
      lossAvgDisplay: calcGroupRate(lossConv),
      passRatePct:
        convEligibleGames > 0 ? Math.round((convPassGames / convEligibleGames) * 100) : null,
      baselinePct: convBaselinePct,
      status: convStatus,
      statusLabel: statusToLabel(convStatus),
      severityScore:
        convStatus === 'fail'
          ? Math.min(94, 65 + Math.round((65 - convRate) * 0.7))
          : convStatus === 'warn'
            ? 46
            : 10,
      competencyId: 'objective_side',
      pillarId: 'combat',
      pillarLabel: PILLAR_SHORT_LABELS.combat,
      dataQuality: 'proxy',
      measurementNote:
        '오브젝트 후속 전환율(60%)과 미전환 기회 빈도(40%) 동시 반영',
    };
  }

  // --------------------------------------------------------------------------
  // 4. 팀 합산 시야 점수 (5인 큐 기준: 팀 VSPM >= 6.5 + 제어와드 >= 4인 분담)
  // --------------------------------------------------------------------------
  const teamVspmOf = (m: AnalyzedMatch) =>
    m.players.reduce((sum, p) => sum + (p.vspm ?? 0), 0);
  const teamCwOf = (m: AnalyzedMatch) =>
    m.players.reduce((sum, p) => sum + (p.controlWardsBought ?? 0), 0);
  const cwBuyersOf = (m: AnalyzedMatch) =>
    m.players.filter((p) => (p.controlWardsBought ?? 0) >= 1).length;

  const avgTeamVspm = avg(matches.map(teamVspmOf));
  const avgTeamCw = avg(matches.map(teamCwOf));
  const avgCwBuyers = avg(matches.map(cwBuyersOf));
  const teamVspmPassRate = Math.round(
    (matches.filter((m) => teamVspmOf(m) >= 6.5 && cwBuyersOf(m) >= 4).length /
      matches.length) *
      100
  );
  const teamVspmStatus: KpiStatus =
    avgTeamVspm >= 6.5 && avgCwBuyers >= 4.0
      ? 'pass'
      : avgTeamVspm >= 5.5 && avgCwBuyers >= 3.0
        ? 'warn'
        : 'fail';

  const vspmOnlyPct = clampPct((avgTeamVspm / 6.5) * 100);
  const cwBuyerPct = clampPct((avgCwBuyers / 4.0) * 100);
  let teamVspmBaselinePct = clampPct(vspmOnlyPct * 0.75 + cwBuyerPct * 0.25);
  if (teamVspmStatus === 'warn') teamVspmBaselinePct = Math.min(teamVspmBaselinePct, 94);
  if (teamVspmStatus === 'fail') teamVspmBaselinePct = Math.min(teamVspmBaselinePct, 75);

  const teamVisionRow: KpiScorecardRow = {
    id: 'team_vspm',
    group: 'team',
    label: '팀 합산 시야 점수 (팀 VSPM · 제어와드 분담)',
    shortLabel: '팀 합산 시야',
    baselineDisplay: '팀 합산 ≥ 6.5점/분 · 제어와드 ≥ 4인 분담',
    positionContext: `경기당 제어와드 ${avgTeamCw.toFixed(1)}개 · 평균 ${avgCwBuyers.toFixed(1)}/5인 분담`,
    actualDisplay: `${avgTeamVspm.toFixed(2)}점/분 (${avgCwBuyers.toFixed(1)}인 분담)`,
    winAvgDisplay:
      wins.length > 0 ? `${avg(wins.map(teamVspmOf)).toFixed(2)}/분` : null,
    lossAvgDisplay:
      losses.length > 0 ? `${avg(losses.map(teamVspmOf)).toFixed(2)}/분` : null,
    passRatePct: teamVspmPassRate,
    baselinePct: teamVspmBaselinePct,
    status: teamVspmStatus,
    statusLabel: statusToLabel(teamVspmStatus),
    severityScore:
      teamVspmStatus === 'fail'
        ? Math.min(86, 58 + Math.round((6.5 - avgTeamVspm) * 18))
        : teamVspmStatus === 'warn'
          ? 38
          : 10,
    competencyId: 'map_vision',
    pillarId: 'objective',
    pillarLabel: PILLAR_SHORT_LABELS.objective,
    dataQuality: 'direct',
    measurementNote:
      '5인 고정 큐 실측 기준 팀 5인 VSPM 합산(75%)과 제어와드 분담 인원(25%) 병행 판정',
  };

  // --------------------------------------------------------------------------
  // 5. 리드 굳히기 (15분 리드 승률 & Throw 억제 — 15분 +500G 이상 리드 기준 통일)
  // --------------------------------------------------------------------------
  const aheadMatches = matches.filter((m) => getMatchGoldDiff15(m) >= 500);
  const throwMatches = matches.filter((m) => m.throwPoint !== null);
  const throwRate = Math.round((throwMatches.length / matches.length) * 100);
  const leadWinRate =
    aheadMatches.length > 0
      ? Math.round((aheadMatches.filter((m) => m.win).length / aheadMatches.length) * 100)
      : null;

  let leadStatus: KpiStatus;
  let leadActual: string;
  let leadContext: string;

  if (aheadMatches.length === 0) {
    leadStatus = throwMatches.length > 0 ? 'fail' : 'warn';
    leadActual = `15분 리드 0/${matches.length}판 · Throw ${throwMatches.length}회`;
    leadContext = '초반 리드를 잡은 경기 표본이 없어 리드 굳히기 검증 불가 (초반 개선 선행)';
  } else {
    leadStatus =
      (leadWinRate ?? 0) >= 75 && throwRate <= 15
        ? 'pass'
        : (leadWinRate ?? 0) >= 55 && throwRate <= 30
          ? 'warn'
          : 'fail';
    leadActual = `리드 승률 ${leadWinRate}% (${aheadMatches.filter((m) => m.win).length}/${aheadMatches.length}) · Throw ${throwRate}%`;
    leadContext = `15분 우세 ${aheadMatches.length}경기 중 역전패 ${
      aheadMatches.filter((m) => !m.win).length
    }경기 · 급락(Throw) ${throwMatches.length}회`;
  }

  const throwOnlyPct = clampPct(
    throwRate <= 15
      ? 100 + (15 - throwRate) * 2
      : Math.max(0, 100 - (throwRate - 15) * 1.8)
  );
  let leadBaselinePct =
    aheadMatches.length > 0
      ? clampPct(((leadWinRate ?? 0) / 75) * 100 * 0.5 + throwOnlyPct * 0.5)
      : clampPct(100 - throwRate * 1.2);
  if (leadStatus === 'warn') leadBaselinePct = Math.min(leadBaselinePct, 94);
  if (leadStatus === 'fail') leadBaselinePct = Math.min(leadBaselinePct, 75);

  const leadClosingRow: KpiScorecardRow = {
    id: 'team_lead_closing',
    group: 'team',
    label: '리드 굳히기 (우세 전환 · Throw 억제)',
    shortLabel: '리드 굳히기',
    baselineDisplay: '15분 리드 승률 ≥ 75% · Throw ≤ 15%',
    positionContext: leadContext,
    actualDisplay: leadActual,
    winAvgDisplay:
      wins.length > 0
        ? `Throw ${Math.round((wins.filter((m) => m.throwPoint !== null).length / wins.length) * 100)}%`
        : null,
    lossAvgDisplay:
      losses.length > 0
        ? `Throw ${Math.round(
            (losses.filter((m) => m.throwPoint !== null).length / losses.length) * 100
          )}%`
        : null,
    passRatePct:
      aheadMatches.length > 0
        ? leadWinRate
        : Math.round(((matches.length - throwMatches.length) / matches.length) * 100),
    baselinePct: leadBaselinePct,
    status: leadStatus,
    statusLabel: statusToLabel(leadStatus),
    severityScore:
      leadStatus === 'fail'
        ? Math.min(99, 72 + Math.round(throwRate * 0.6))
        : leadStatus === 'warn'
          ? 49
          : 10,
    competencyId: 'death_control',
    pillarId: 'combat',
    pillarLabel: PILLAR_SHORT_LABELS.combat,
    dataQuality: 'direct',
    measurementNote: '15분 골드 우세 경기 승률(50%)과 Throw 억제율(50%) 동시 반영',
  };

  return [earlyPressureRow, objSetupRow, convRow, teamVisionRow, leadClosingRow];
}

function summarizeRows(rows: KpiScorecardRow[]) {
  let pass = 0;
  let warn = 0;
  let fail = 0;
  let missing = 0;
  const pts: number[] = [];

  for (const r of rows) {
    if (r.status === 'pass') pass += 1;
    else if (r.status === 'warn') warn += 1;
    else if (r.status === 'fail') fail += 1;
    else missing += 1;
    const p = statusToPoints(r.status);
    if (p !== null) pts.push(p);
  }

  return {
    pass,
    warn,
    fail,
    missing,
    scorePct: pts.length > 0 ? Math.round(avg(pts)) : 0,
  };
}

function classifyCrossPattern(
  indScore100: number,
  teamScore100: number
): {
  id: CrossDiagnosisPatternId;
  title: string;
  tag: string;
} {
  const indGood = indScore100 >= DUAL_AXIS_PASS_CUTOFF;
  const teamGood = teamScore100 >= DUAL_AXIS_PASS_CUTOFF;

  if (indGood && teamGood) {
    return {
      id: 'ideal_sync',
      title: '개인 체급 × 팀 운영 이상적 싱크',
      tag: '개인 ≥ 70점 · 팀(기여) ≥ 70점',
    };
  }
  if (indGood && !teamGood) {
    return {
      id: 'ind_high_team_low',
      title: '개인플레이 경향 · 팀 이득 전환 정체 (턴 배분·합류 괴리)',
      tag: '개인 ≥ 70점 · 팀(기여) < 70점',
    };
  }
  if (!indGood && teamGood) {
    return {
      id: 'team_high_ind_low',
      title: '희생·과합류 · 개인 체급 저하 (조기 합류·로밍 과다)',
      tag: '개인 < 70점 · 팀(기여) ≥ 70점',
    };
  }
  return {
    id: 'both_low',
    title: '개인 체급 · 팀 운영 동시 교정 (최우선 기본기 복구)',
    tag: '개인 < 70점 · 팀(기여) < 70점',
  };
}

function buildCompetencyEvaluations(
  individualKpis: KpiScorecardRow[],
  teamKpis: KpiScorecardRow[]
): FiveCompetencyItem[] {
  const allMap = new Map<KpiId, KpiScorecardRow>(
    [...individualKpis, ...teamKpis].map((row) => [row.id, row])
  );

  return COMPETENCY_BLUEPRINTS.map((bp) => {
    const linked = bp.mappedKpiIds
      .map((id) => allMap.get(id))
      .filter((r): r is KpiScorecardRow => Boolean(r));
    const points = linked
      .map((r) => statusToPoints(r.status))
      .filter((n): n is number => n !== null);
    const scorePct = points.length > 0 ? Math.round(avg(points)) : 0;
    const status: KpiStatus =
      points.length === 0
        ? 'missing'
        : scorePct >= 75
          ? 'pass'
          : scorePct >= 48
            ? 'warn'
            : 'fail';

    const evidenceParts = linked
      .filter((r) => r.status !== 'missing')
      .map((r) => `${r.shortLabel} ${r.actualDisplay}`);

    return {
      id: bp.id,
      order: bp.order,
      title: bp.title,
      checkQuestion: bp.checkQuestion,
      mappedPillarIds: bp.mappedPillarIds,
      mappedPillarLabels: bp.mappedPillarIds.map((pid) => PILLAR_SHORT_LABELS[pid]),
      mappedKpiIds: bp.mappedKpiIds,
      status,
      statusLabel: statusToLabel(status),
      scorePct,
      evidenceSummary:
        evidenceParts.length > 0 ? evidenceParts.join(' · ') : '표본 데이터 부족',
    };
  });
}

function buildPhaseBreakdowns(matches: AnalyzedMatch[]): PhaseTurnDiagnostic[] {
  if (matches.length === 0) return [];

  const avgGd15 = avg(matches.map(getMatchGoldDiff15));
  const avgEarlyDeaths = avg(
    matches.map((m) => (m.deathEvents || []).filter((d) => d.timestampSec <= 840).length)
  );
  const avgTeamTurretK = (
    avg(matches.map((m) => m.players.reduce((s, p) => s + (p.damageDealtToTurrets || 0), 0))) /
    1000
  ).toFixed(1);
  const earlyStatus: KpiStatus =
    avgGd15 >= 0 && avgEarlyDeaths <= 10
      ? 'pass'
      : avgGd15 >= -900 && avgEarlyDeaths <= 12
        ? 'warn'
        : 'fail';

  const allObjs = matches.flatMap((m) => m.objectiveWindows || []);
  const objSecRate =
    allObjs.length > 0
      ? Math.round((allObjs.filter((o) => o.securedByUs).length / allObjs.length) * 100)
      : null;
  const avgPreObjDeaths = avg(
    matches.map((m) => m.players.reduce((s, p) => s + (p.preObjectiveDeaths ?? 0), 0))
  );
  const objsNear = allObjs.filter((o) => typeof o.allyNearCount === 'number');
  const avgNumAdv =
    objsNear.length > 0
      ? avg(objsNear.map((o) => (o.allyNearCount ?? 0) - (o.enemyNearCount ?? 0)))
      : null;
  const midStatus: KpiStatus =
    (objSecRate === null || objSecRate >= 60) && avgPreObjDeaths <= 4
      ? 'pass'
      : (objSecRate !== null && objSecRate >= 48) || avgPreObjDeaths <= 6
        ? 'warn'
        : 'fail';

  const ahead = matches.filter((m) => getMatchGoldDiff15(m) >= 500);
  const throwCount = matches.filter((m) => m.throwPoint !== null).length;
  const avgThrowMin =
    throwCount > 0
      ? Math.round(
          avg(
            matches
              .map((m) => m.throwPoint?.minute)
              .filter((min): min is number => typeof min === 'number')
          )
        )
      : null;
  const avgTfSurv = Math.round(
    avg(
      matches.flatMap((m) =>
        m.players
          .map((p) => p.teamfightSurvivalRate)
          .filter((v): v is number => typeof v === 'number')
      )
    )
  );
  const lateStatus: KpiStatus =
    throwCount / matches.length <= 0.15 && avgTfSurv >= 58
      ? 'pass'
      : throwCount / matches.length <= 0.3 && avgTfSurv >= 50
        ? 'warn'
        : 'fail';

  return [
    {
      phaseKey: 'early',
      phaseLabel: '초반 라인전 · 웨이브 주도권',
      timeWindow: '0~14분',
      status: earlyStatus,
      statusLabel: statusToLabel(earlyStatus),
      evidence: `15분 팀 골드 ${fmtSigned(avgGd15, 'G')} · 14분 전 데스 ${avgEarlyDeaths.toFixed(
        1
      )}회 · 팀 포탑 딜 ${avgTeamTurretK}k`,
      diagnosis:
        earlyStatus === 'pass'
          ? '초반 주도권과 골드 기반을 안정적으로 확보해 중반 오브젝트 선점 턴을 열었습니다.'
          : earlyStatus === 'warn'
            ? '초반 격차는 버텼으나 1차 포탑 압박이나 소규모 교전 데스가 1~2회씩 누적되어 주도권이 반감됐습니다.'
            : '14분 이전 잦은 교전 패배·골드 손실로 첫 용/유충 주도권 턴 자체를 상대에게 넘겨주는 흐름이 반복됩니다.',
    },
    {
      phaseKey: 'mid',
      phaseLabel: '중반 오브젝트 턴 · 합류',
      timeWindow: '14~25분',
      status: midStatus,
      statusLabel: statusToLabel(midStatus),
      evidence: `오브젝트 확보 ${objSecRate !== null ? `${objSecRate}%` : '없음'} · 합류 인원차 ${
        avgNumAdv !== null ? fmtSigned(avgNumAdv, '명', 2) : '-'
      } · 직전 데스 ${avgPreObjDeaths.toFixed(1)}회`,
      diagnosis:
        midStatus === 'pass'
          ? '오브젝트 40~60초 전 선합류와 인원 우세 설계가 작동해 중반 스노우볼을 안정적으로 굴렸습니다.'
          : midStatus === 'warn'
            ? '합류 타이밍이 간헐적으로 어긋나며 오브젝트 직전 잘림이 발생해 확보율이 60% 마지노선에 머물렀습니다.'
            : '오브젝트 생성 60초 전 시야 없는 단독 이동·합류 지연이 겹쳐 수적 열세 교전으로 주도권이 꺾였습니다.',
    },
    {
      phaseKey: 'late',
      phaseLabel: '후반 한타 · 리드 굳히기',
      timeWindow: '25분+',
      status: lateStatus,
      statusLabel: statusToLabel(lateStatus),
      evidence: `팀 한타 생존율 ${avgTfSurv || 0}% · 15분 리드 ${ahead.length}판 중 승 ${
        ahead.filter((m) => m.win).length
      }판 · Throw ${throwCount}회${avgThrowMin ? ` (평균 ${avgThrowMin}분)` : ''}`,
      diagnosis:
        lateStatus === 'pass'
          ? '한타 생존과 교전 후속 철거가 깔끔하게 연결되어 유리한 경기를 역전 없이 마무리했습니다.'
          : lateStatus === 'warn'
            ? '유리한 흐름에서 간헐적 과추격·시야 없는 바론/사이드 욕심으로 골드 격차가 흔들리는 구간이 있습니다.'
            : `평균 ${
                avgThrowMin ?? 24
              }분대 교전 패배 또는 무리한 오브젝트 시도로 우세 흐름이 급격히 뒤집히는 Throw 패턴이 확인됩니다.`,
    },
  ];
}

function buildTopActionItems(
  individualKpis: KpiScorecardRow[],
  teamKpis: KpiScorecardRow[],
  patternId: CrossDiagnosisPatternId | null,
  targetLabel: string
): TopActionItem[] {
  const allRows = [...individualKpis, ...teamKpis].filter((r) => r.status !== 'missing');
  const sorted = [...allRows].sort((a, b) => b.severityScore - a.severityScore);
  const top3 = sorted.slice(0, 3);

  const compTitleMap = new Map<CompetencyId, string>(
    COMPETENCY_BLUEPRINTS.map((b) => [b.id, b.title])
  );

  const makeItem = (row: KpiScorecardRow, rank: 1 | 2 | 3): TopActionItem => {
    const competencyLabel = compTitleMap.get(row.competencyId) || '운영 역량';
    const isPassing = row.status === 'pass';

    switch (row.id) {
      case 'ind_gd_csd_15':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'lane_diff_15',
          difficulty: 'medium',
          title: isPassing
            ? '15분 라인 우위 → 중반 첫 턴 전환 고정'
            : '15분 격차 -300G / -10CS 방어선 복구',
          situation: `0~14분 라인전 구간 (${targetLabel} 현재 ${row.actualDisplay}, 충족률 ${
            row.passRatePct ?? 0
          }%)`,
          problem: isPassing
            ? '라인전 격차는 기준치를 충족했으나, 우위를 14분 이후 오브젝트 턴으로 넘기는 전환 속도를 일정하게 유지해야 합니다.'
            : `15분 기준치(0G / 0CS, 불리 상성 -300G / -10CS) 대비 초반 손실이 누적되어 첫 전령·2용 교전 체급이 밀리고 있습니다.`,
          action: isPassing
            ? '13~14분 대포 웨이브를 먼저 밀어 넣은 뒤, 귀환 40초 전 미드·정글과 2용 시야 선점 턴을 고정으로 선언하세요.'
            : '불리한 상성에서는 1~2차 웨이브 3웨이브 크래시 후 당겨지는 구도에서 무리한 1:1 딜교를 멈추고, 6레벨 전 CS 손실 -10개 이내 방어를 1순위로 두세요.',
          currentValue: row.actualDisplay,
          goalValue: 'GD@15 ≥ 0G (불리 상성 -300G 이내)',
        };

      case 'ind_cspm':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'lane_diff_15',
          difficulty: 'easy',
          title:
            patternId === 'team_high_ind_low'
              ? '조기 합류·로밍 전 빅웨이브 정리 후 이동'
              : '중반(14~22분) 사이드 웨이브 누수 차단 (CS/min ≥ 6.5)',
          situation: `14분 이후 라인 스왑 및 합류 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
          problem:
            patternId === 'team_high_ind_low'
              ? '팀 운영 참여는 높지만 본인 라인 미니언을 정리하지 않은 조기 합류가 반복돼 분당 CS가 기준치(6.5~7.0) 아래로 떨어졌습니다.'
              : `분당 CS가 라이너 마지노선(6.5~7.0)에 미달하여 2코어 타이밍(18~20분) 화력 공백이 발생합니다.`,
          action:
            '교전·오브젝트 합류 전 반드시 근접 미니언 1웨이브 이상을 포탑에 박아 넣은 뒤 움직이고, 15분 이후 미드 대치 30초 이상 교착 시 즉시 사이드 웨이브를 수거하세요.',
          currentValue: row.actualDisplay,
          goalValue: '라이너 CS/min ≥ 6.5 ~ 7.0',
        };

      case 'ind_solo_deaths':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'fatal_deaths',
          difficulty: 'easy',
          title: '시야 없는 사이드·오브젝트 60초 전 고립 데스 ≤ 1.0회 억제',
          situation: `14분 이후 사이드 푸시 및 오브젝트 1분 전 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
          problem: `게임당 고립 데스가 기준치(≤ 1.0회)를 초과하여, 교환 이득 없는 공짜 데스가 상대 오브젝트·포탑 턴으로 직결되고 있습니다.`,
          action:
            '상대 정글·서폿 위치가 미니맵에서 5초 이상 사라졌거나 강가 와드가 0개인 상태에서는 2차 포탑 선 너머 사이드 푸시를 즉시 중단하고 아군 쪽 부시에서 경험치만 챙기세요.',
          currentValue: row.actualDisplay,
          goalValue: '게임당 고립·솔로 데스 ≤ 1.0회',
        };

      case 'ind_dmg_per_gold':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'gold_efficiency_kp',
          difficulty: 'medium',
          title: '획득 골드 대비 실질 교전 화력(DMG/Gold ≥ 1.0) 끌어올리기',
          situation: `15분 이후 중후반 한타 및 소규모 교전 (${targetLabel} 현재 ${row.actualDisplay})`,
          problem: `획득 골드 대비 챔피언 딜량 효율이 기준(1.0)에 못 미쳐, 자원을 투자한 코어 아이템 타이밍에 교전 영향력이 부족합니다.`,
          action:
            '상대 핵심 CC·돌진기 1개가 빠진 타이밍을 보이스로 확인한 뒤 2차 진입으로 딜 각을 열고, 오브젝트 교전 전 포킹·앞라인 타격으로 선제 체력 우위를 만드세요.',
          currentValue: row.actualDisplay,
          goalValue: 'DMG/Gold ≥ 1.00',
        };

      case 'ind_vspm':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'vision_habits',
          difficulty: 'easy',
          title: '교전 1분 전 핵심 길목 선시야 확보 (개인 VSPM 기준 충족)',
          situation: `오브젝트 생성 60초 전 및 라인전 5~14분 구간 (${targetLabel} 현재 ${row.actualDisplay})`,
          problem: `개인 분당 시야 점수가 포지션 기준(라이너 1.0 / 정글·서폿 2.0)에 미달해 상대 정글 동선 추론과 선공권 확보가 늦어집니다.`,
          action:
            '9레벨 직후 렌즈/망원경 전환을 고정하고, 오브젝트 60초 전 귀환 타이밍마다 인벤토리에 제어와드 1칸을 남겨 강가 입구·삼거리 1곳을 먼저 장악하세요.',
          currentValue: row.actualDisplay,
          goalValue: row.baselineDisplay,
        };

      case 'team_early_plates':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'lane_diff_15',
          difficulty: 'medium',
          title: '15분 골드 우위(+1,000G) 및 포탑 철거 화력(≥ 22k) 확보',
          situation: `6~15분 초반 라인전·유충·전령 턴 구간 (현재 팀 평균 ${row.actualDisplay})`,
          problem: `초반 골드 격차(+1,000G) 또는 팀 포탑 철거 화력(22k)이 기준에 미달해, 라인 주도권을 스노우볼 건물 이득으로 환산하지 못하고 있습니다.`,
          action:
            '6분 첫 유충 확보 또는 갱킹 성공 직후 즉시 귀환하지 말고, 2인 이상 함께 빅웨이브를 포탑에 박아 1차 포탑 체력을 확실히 깎은 뒤 턴을 종료하세요.',
          currentValue: row.actualDisplay,
          goalValue: '15분 ≥ +1,000G · 포탑 ≥ 22k',
        };

      case 'team_obj_setup':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'vision_habits',
          difficulty: 'medium',
          title: '오브젝트 45초 전 3인+ 선집결 콜로 확보율 60% 돌파',
          situation: `드래곤·유충·전령·바론 생성 45~60초 전 (현재 ${row.actualDisplay})`,
          problem:
            patternId === 'ind_high_team_low'
              ? '개인 체급은 우세하지만 사이드 웨이브 후 합류 턴이 어긋나 오브젝트 3인+ 선점과 확보율(60%)에서 손해를 보고 있습니다.'
              : `오브젝트 생성 전 선집결 인원과 확보율이 기준치(60%)에 미달해 불리한 구도에서 뒤늦게 진입하는 패턴이 반복됩니다.`,
          action:
            '오브젝트 60초 전 "미드 선푸시 → 45초 전 정글·서폿·미드 3인 강가 선점" 콜을 고정하고, 텔레포트가 없는 사이드 라이너는 50초 전 미리 웨이브를 밀고 도보 합류하세요.',
          currentValue: row.actualDisplay,
          goalValue: '3인+ 선집결 · 오브젝트 확보율 ≥ 60%',
        };

      case 'team_kill_obj_conv':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'early_skirmish_join',
          difficulty: 'easy',
          title: '교전 승리 직후 30초 내 포탑·오브젝트 즉시 전환 콜',
          situation: `소규모 교전·한타 승리 직후 30초 골든타임 (현재 ${row.actualDisplay})`,
          problem: `교전에서 이기고도 잔여 킬 추격이나 동시 귀환으로 시간을 소모해 포탑·드래곤·바론 전환 기회를 놓치고 있습니다.`,
          action:
            '2킬 이상 우위를 만든 순간 보이스로 "추격 중단 → 가장 가까운 포탑/오브젝트 1개 확정"을 3초 안에 선언하고, 이득 1개를 챙긴 직후 동시 귀환(리셋)하세요.',
          currentValue: row.actualDisplay,
          goalValue: '전환율 ≥ 65% · 미전환 ≤ 0.8회/판',
        };

      case 'team_vspm':
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'vision_habits',
          difficulty: 'easy',
          title: '팀 합산 분당 시야 6.5점 달성 및 4인 이상 제어와드 분담',
          situation: `15분 이후 중반 시야 대치 구간 (현재 ${row.actualDisplay})`,
          problem: `5인 고정 큐 기준 팀 합산 VSPM(6.5점) 또는 제어와드 4인 분담이 기준치에 못 미쳐 교전 전 강가·정글 진입로 시야가 비어 있습니다.`,
          action:
            '오브젝트 1분 전 귀환 시 정글·서폿 외 라이너 중 최소 2명이 제어와드를 추가 구매해 강가 진입로와 정글 입구를 동시에 밝히세요.',
          currentValue: row.actualDisplay,
          goalValue: '팀 VSPM ≥ 6.5 · ≥ 4인 분담',
        };

      case 'team_lead_closing':
      default:
        return {
          rank,
          kpiId: row.id,
          competencyId: row.competencyId,
          competencyLabel,
          pillarId: row.pillarId,
          metricKey: 'lead_conversion_throw',
          difficulty: 'hard',
          title: '우세 구간(20분+) 무리한 바론·5:5 강제 이니시 억제 (Throw 차단)',
          situation: `15분 이후 골드 우세 구간 (현재 ${row.actualDisplay})`,
          problem: `초중반 리드를 잡고도 시야 미확보 상태의 바론 트라이나 1인 잘림 후 연쇄 합류로 우세를 반납하는 Throw가 발생하고 있습니다.`,
          action:
            '골드 우세 시 바론 트라이 전 반드시 "상대 정글 위치 확인 + 상대 1인 이상 처치 또는 사이드 웨이브 동시 압박" 조건 2개 중 1개가 충족될 때만 오더를 내리세요.',
          currentValue: row.actualDisplay,
          goalValue: '15분 리드 승률 ≥ 75% · Throw ≤ 15%',
        };
    }
  };

  return top3.map((row, idx) => makeItem(row, (idx + 1) as 1 | 2 | 3));
}

function buildDataGapSuggestions(
  individualKpis: KpiScorecardRow[],
  teamKpis: KpiScorecardRow[]
): DataGapSuggestion[] {
  const suggestions: DataGapSuggestion[] = [];
  const allRows = [...individualKpis, ...teamKpis];

  const hasProxyPlates = allRows.some(
    (r) => r.id === 'team_early_plates' && r.dataQuality !== 'direct'
  );
  const hasProxyConv = allRows.some(
    (r) => r.id === 'team_kill_obj_conv' && r.dataQuality !== 'direct'
  );
  const hasProxySolo = allRows.some(
    (r) => r.id === 'ind_solo_deaths' && r.dataQuality !== 'direct'
  );

  if (hasProxyConv || hasProxyPlates) {
    suggestions.push({
      id: 'gap_kill_conversion_first_tower',
      title: '30초 킬-오브젝트 전환 타임스탬프 · 첫 포탑(First Tower) 플래그',
      missingMetrics: '교전 승리 후 30초 내 포탑/오브젝트 획득 로그 · firstTowerKill 여부',
      whyNeeded:
        '현재 초반 압박은 15분 골드차·포탑 피해량 실측으로, 킬-오브젝트 전환은 오브젝트 후속 창과 미전환 이벤트로 간접 측정하고 있습니다. 첫 포탑 플래그와 전체 킬 직후 30초 건물/오브젝트 이벤트 매칭을 추가하면 이득 전환율을 오차 없이 수치화할 수 있습니다.',
      collectionHint:
        'Riot Match-V5 participant.firstTowerKill 및 Timeline CHAMPION_KILL → BUILDING_KILL/ELITE_MONSTER_KILL(Δt ≤ 30s) 매핑 추가',
    });
  }

  if (hasProxySolo) {
    suggestions.push({
      id: 'gap_unassisted_tp_wave',
      title: '순수 1:1 솔로 피격(어시스트 0) · 텔레포트(TP) 사용 타임라인',
      missingMetrics: 'Unassisted Deaths(assistIds.length === 0) · 스펠 쿨다운/웨이브 프리징 로그',
      whyNeeded:
        '현재 솔로 데스는 아군 미근접 고립사(isolatedDeaths)로 대체 중이며, 사이드 운영 핵심인 텔레포트 유무와 웨이브 프리징 설계는 간접 추론에 의존합니다. 두 지표를 추가하면 "사이드 합류 지연 vs 무리한 1:1 교전"을 명확히 분리할 수 있습니다.',
      collectionHint:
        'Timeline CHAMPION_KILL 이벤트의 assistingParticipantIds 길이 집계 및 스펠 사용/사이드 웨이브 포지션 로깅 확장',
    });
  }

  return suggestions.slice(0, 2);
}

function buildMissingIndividualRows(): KpiScorecardRow[] {
  return [
    {
      id: 'ind_gd_csd_15',
      group: 'individual',
      label: '15분 격차 (GD@15 / CSD@15)',
      shortLabel: '15분 격차',
      baselineDisplay: '≥ 0G / 0CS (불리 상성 -300G / -10CS)',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'laning_wave',
      pillarId: 'early',
      pillarLabel: PILLAR_SHORT_LABELS.early,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'ind_cspm',
      group: 'individual',
      label: '분당 CS (CS/min)',
      shortLabel: '분당 CS',
      baselineDisplay: '라이너 ≥ 6.5 ~ 7.0',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'laning_wave',
      pillarId: 'early',
      pillarLabel: PILLAR_SHORT_LABELS.early,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'ind_solo_deaths',
      group: 'individual',
      label: '솔로 데스 (고립사 기준)',
      shortLabel: '솔로·고립 데스',
      baselineDisplay: '게임당 ≤ 1.0회',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'death_control',
      pillarId: 'risk',
      pillarLabel: PILLAR_SHORT_LABELS.risk,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'ind_dmg_per_gold',
      group: 'individual',
      label: '골드 대비 딜량 (DMG/Gold)',
      shortLabel: 'DMG/Gold',
      baselineDisplay: '딜러 포지션 ≥ 1.00',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'combat_positioning',
      pillarId: 'combat',
      pillarLabel: PILLAR_SHORT_LABELS.combat,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'ind_vspm',
      group: 'individual',
      label: '분당 시야 점수 (개인 VSPM)',
      shortLabel: '개인 시야/분',
      baselineDisplay: '라이너 ≥ 1.0 / 정글·서폿 ≥ 2.0',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'map_vision',
      pillarId: 'objective',
      pillarLabel: PILLAR_SHORT_LABELS.objective,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
  ];
}

function buildMissingTeamRows(): KpiScorecardRow[] {
  return [
    {
      id: 'team_early_plates',
      group: 'team',
      label: '초반 우위 · 포탑 압박 (15분 골드차 · 포탑 철거)',
      shortLabel: '초반·포탑 압박',
      baselineDisplay: '15분 ≥ +1,000G · 포탑 ≥ 22k',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'laning_wave',
      pillarId: 'early',
      pillarLabel: PILLAR_SHORT_LABELS.early,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'team_obj_setup',
      group: 'team',
      label: '오브젝트 선점 타이밍 (3인+ 집결 · 확보율)',
      shortLabel: '오브젝트 선점',
      baselineDisplay: '3인+ 선집결 · 확보율 ≥ 60%',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'objective_side',
      pillarId: 'objective',
      pillarLabel: PILLAR_SHORT_LABELS.objective,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'team_kill_obj_conv',
      group: 'team',
      label: '킬-오브젝트 전환율 (후속 이득 연결)',
      shortLabel: '킬-오브젝트 전환',
      baselineDisplay: '전환율 ≥ 65% · 미전환 ≤ 0.8회/판',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'objective_side',
      pillarId: 'combat',
      pillarLabel: PILLAR_SHORT_LABELS.combat,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'team_vspm',
      group: 'team',
      label: '팀 합산 시야 점수 (팀 VSPM · 제어와드 분담)',
      shortLabel: '팀 합산 시야',
      baselineDisplay: '팀 합산 ≥ 6.5점/분 · 제어와드 ≥ 4인 분담',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'map_vision',
      pillarId: 'objective',
      pillarLabel: PILLAR_SHORT_LABELS.objective,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
    {
      id: 'team_lead_closing',
      group: 'team',
      label: '리드 굳히기 (우세 전환 · Throw 억제)',
      shortLabel: '리드 굳히기',
      baselineDisplay: '15분 리드 승률 ≥ 75% · Throw ≤ 15%',
      positionContext: '표본 없음',
      actualDisplay: '누락',
      winAvgDisplay: null,
      lossAvgDisplay: null,
      passRatePct: null,
      baselinePct: null,
      status: 'missing',
      statusLabel: '누락',
      severityScore: 0,
      competencyId: 'death_control',
      pillarId: 'combat',
      pillarLabel: PILLAR_SHORT_LABELS.combat,
      dataQuality: 'missing',
      measurementNote: '분석 대상 경기가 없습니다.',
    },
  ];
}

export function computeKpiCrossDiagnosis(
  allMatches: AnalyzedMatch[],
  roster: RosterMember[],
  options: {
    targetScope?: string; // 'TEAM' or memberKey
    horizon?: KpiHorizon;
    selectedMatchId?: string | null;
    roleFilter?: Role | 'ALL';
  } = {}
): KpiCrossDiagnosisReport {
  const targetScope = options.targetScope || 'TEAM';
  const horizon: KpiHorizon = options.horizon || 'all';
  const requestedRoleFilter: Role | 'ALL' = options.roleFilter || 'ALL';
  const isTeam = targetScope === 'TEAM';

  const sortedMatches = [...allMatches].sort((a, b) => b.gameCreation - a.gameCreation);
  const memberAllMatches = isTeam
    ? sortedMatches
    : sortedMatches.filter((m) => m.players.some((p) => p.memberKey === targetScope));

  // Build available role counts from all of this member's matches (before role filtering)
  const roleCountMap = new Map<Role, { games: number; wins: number }>();
  if (!isTeam) {
    for (const m of memberAllMatches) {
      const p = m.players.find((pl) => pl.memberKey === targetScope);
      if (!p) continue;
      const cur = roleCountMap.get(p.role) || { games: 0, wins: 0 };
      cur.games += 1;
      if (m.win) cur.wins += 1;
      roleCountMap.set(p.role, cur);
    }
  }
  const availableRoles: AvailableRoleSummary[] = Array.from(roleCountMap.entries())
    .map(([role, stats]) => ({
      role,
      label: ROLE_LABELS[role],
      games: stats.games,
      wins: stats.wins,
      winRate: stats.games > 0 ? Math.round((stats.wins / stats.games) * 100) : 0,
    }))
    .sort((a, b) => b.games - a.games);

  const effectiveRoleFilter: Role | 'ALL' =
    !isTeam &&
    requestedRoleFilter !== 'ALL' &&
    availableRoles.some((r) => r.role === requestedRoleFilter)
      ? requestedRoleFilter
      : 'ALL';

  const availableMatches =
    !isTeam && effectiveRoleFilter !== 'ALL'
      ? memberAllMatches.filter((m) =>
          m.players.some(
            (p) => p.memberKey === targetScope && p.role === effectiveRoleFilter
          )
        )
      : memberAllMatches;

  let scopedMatches: AnalyzedMatch[];
  let resolvedMatchId: string | null = null;

  if (horizon === 'recent10') {
    scopedMatches = availableMatches.slice(0, 10);
  } else if (horizon === 'recent5') {
    scopedMatches = availableMatches.slice(0, 5);
  } else if (horizon === 'single') {
    const picked =
      (options.selectedMatchId
        ? availableMatches.find((m) => m.matchId === options.selectedMatchId)
        : null) || availableMatches[0];
    scopedMatches = picked ? [picked] : [];
    resolvedMatchId = picked ? picked.matchId : null;
  } else {
    scopedMatches = availableMatches;
  }

  const matchedMember = isTeam
    ? null
    : roster.find((r) => r.memberKey === targetScope) || null;

  const targetPlayers = isTeam
    ? []
    : scopedMatches
        .map((m) => m.players.find((p) => p.memberKey === targetScope))
        .filter((p): p is PlayerMatchMetrics => Boolean(p));

  const targetRole = isTeam
    ? null
    : effectiveRoleFilter !== 'ALL'
      ? effectiveRoleFilter
      : getPrimaryRoleFromPlayers(targetPlayers);
  const targetLabel = isTeam
    ? '팀 전체'
    : matchedMember?.displayName || targetPlayers[0]?.displayName || targetScope;

  const individualKpis = evaluateIndividualKpis(scopedMatches, targetScope, targetRole);
  const teamKpis = evaluateTeamKpis(scopedMatches);

  const individualSummary = summarizeRows(individualKpis);
  const teamSummary = summarizeRows(teamKpis);
  const competencies = buildCompetencyEvaluations(individualKpis, teamKpis);

  // Compute canonical 100-point Dual-Axis scores FIRST so crossDiagnosis & memberMatrix use the exact same 70-point Constitution!
  const teamScore100 = computeTeamScore100(teamKpis);
  const individualThreeLayer =
    scopedMatches.length > 0
      ? buildIndividualThreeLayerScore(
          scopedMatches,
          individualKpis,
          targetScope,
          targetRole
        )
      : null;
  const personalTeamContribution =
    scopedMatches.length > 0
      ? buildPersonalTeamContributionScore(scopedMatches, targetScope, targetRole)
      : null;
  const dualAxisVerdict = buildDualAxisDiagnosis(
    targetLabel,
    individualThreeLayer,
    personalTeamContribution
  );

  const indAxisScore100 = individualThreeLayer
    ? individualThreeLayer.totalScore
    : individualSummary.scorePct;
  const teamAxisScore100 =
    !isTeam && personalTeamContribution
      ? personalTeamContribution.totalScore
      : teamScore100.totalScore;

  const pattern = classifyCrossPattern(indAxisScore100, teamAxisScore100);

  // Build 6-member cross-diagnosis matrix over the same time window (horizon) using unified 3-Layer (Y) x Personal Contribution (X)
  const horizonMatchesForMatrix =
    horizon === 'recent10'
      ? sortedMatches.slice(0, 10)
      : horizon === 'recent5'
        ? sortedMatches.slice(0, 5)
        : horizon === 'single' && resolvedMatchId
          ? sortedMatches.filter((m) => m.matchId === resolvedMatchId)
          : sortedMatches;

  const memberMatrix: MemberCrossProfile[] = roster.map((member) => {
    const mMatches = horizonMatchesForMatrix.filter((m) =>
      m.players.some((p) => p.memberKey === member.memberKey)
    );
    const mPlayers = mMatches
      .map((m) => m.players.find((p) => p.memberKey === member.memberKey))
      .filter((p): p is PlayerMatchMetrics => Boolean(p));
    const pRole = getPrimaryRoleFromPlayers(mPlayers);
    const mIndRows = evaluateIndividualKpis(mMatches, member.memberKey, pRole);
    const mThreeLayer =
      mMatches.length > 0
        ? buildIndividualThreeLayerScore(mMatches, mIndRows, member.memberKey, pRole)
        : null;
    const mContrib =
      mMatches.length > 0
        ? buildPersonalTeamContributionScore(mMatches, member.memberKey, pRole)
        : null;
    const mIndScore = mThreeLayer ? mThreeLayer.totalScore : 0;
    const mContribScore = mContrib ? mContrib.totalScore : 0;
    const mPattern = classifyCrossPattern(mIndScore, mContribScore);
    const worstInd = mIndRows
      .filter((r) => r.status !== 'missing')
      .sort((a, b) => b.severityScore - a.severityScore)[0];
    const worstContrib = mContrib
      ? [...mContrib.rows].sort((a, b) => b.severityScore - a.severityScore)[0]
      : null;
    const keyLeakage =
      mMatches.length === 0
        ? '출전 기록 없음'
        : worstContrib && (!worstInd || worstContrib.severityScore > worstInd.severityScore)
          ? `${worstContrib.shortLabel} (${worstContrib.actualDisplay})`
          : worstInd
            ? `${worstInd.shortLabel} (${worstInd.actualDisplay})`
            : '기준 충족';
    const wins = mMatches.filter((m) => m.win).length;

    return {
      memberKey: member.memberKey,
      displayName: member.displayName,
      primaryRole: pRole,
      games: mMatches.length,
      wins,
      winRate: mMatches.length > 0 ? Math.round((wins / mMatches.length) * 100) : 0,
      indScorePct: mIndScore,
      teamScorePct: mContribScore,
      gap: mIndScore - mContribScore,
      patternId: mPattern.id,
      patternLabel:
        mPattern.id === 'ideal_sync'
          ? '이상적 싱크'
          : mPattern.id === 'ind_high_team_low'
            ? '개인플레이 경향'
            : mPattern.id === 'team_high_ind_low'
              ? '희생 · 과합류'
              : '동시 교정 필요',
      keyLeakage,
    };
  });

  const weakestComp =
    [...competencies]
      .filter((c) => c.status !== 'missing')
      .sort((a, b) => a.scorePct - b.scorePct)[0] || competencies[0];

  const wins = scopedMatches.filter((m) => m.win).length;
  const losses = scopedMatches.length - wins;
  const winRate =
    scopedMatches.length > 0 ? Math.round((wins / scopedMatches.length) * 100) : 0;

  const gapDelta = indAxisScore100 - teamAxisScore100;
  const axisBLabel = isTeam ? '팀 운영 KPI' : '본인 팀 기여 KPI';
  const gapSummary =
    scopedMatches.length === 0
      ? '선택된 필터에 해당하는 경기가 없습니다.'
      : `개인 토탈 ${indAxisScore100}점 vs ${axisBLabel} ${teamAxisScore100}점 (격차 ${fmtSigned(
          gapDelta,
          '점'
        )})`;

  const detailParagraphs: string[] = [];
  if (scopedMatches.length > 0) {
    if (pattern.id === 'ind_high_team_low') {
      detailParagraphs.push(
        `[교차 진단 · 개인플레이 경향] ${targetLabel}의 개인 토탈 KPI(${indAxisScore100}점)는 70점 기준선을 넘겼으나, ${axisBLabel}(${teamAxisScore100}점)가 70점에 미달합니다. 라인전에서 만든 우위를 웨이브 정리 후 오브젝트 선합류·포탑 전환 '턴'으로 환원하는 속도를 높여야 합니다.`
      );
    } else if (pattern.id === 'team_high_ind_low') {
      detailParagraphs.push(
        `[교차 진단 · 희생·과합류] ${axisBLabel}(${teamAxisScore100}점)는 70점 이상으로 준수하지만 ${targetLabel}의 개인 토탈 KPI(${indAxisScore100}점)가 70점 미만입니다. 과도한 조기 합류나 로밍으로 본인 라인 CS·15분 격차·역할 기본기가 무너졌는지 점검해야 합니다.`
      );
    } else if (pattern.id === 'ideal_sync') {
      detailParagraphs.push(
        `[교차 진단 · 이상적 싱크] 개인 토탈 KPI(${indAxisScore100}점)와 ${axisBLabel}(${teamAxisScore100}점)가 모두 70점 기준선을 상회하고 있습니다. 현재 ${wins}승 ${losses}패(${winRate}%)의 승리를 만든 초반 턴 설계와 오브젝트 선점 루틴을 표준 패턴으로 고정하세요.`
      );
    } else {
      detailParagraphs.push(
        `[교차 진단 · 동시 교정] 개인 토탈 KPI(${indAxisScore100}점)와 ${axisBLabel}(${teamAxisScore100}점)가 모두 70점 기준선에 못 미칩니다. 복잡한 중후반 설계보다 '15분 격차 방어·고립 데스 억제·오브젝트 45초 전 3인 집결' 같은 기본 마지노선 회복이 최우선입니다.`
      );
    }

    const failedRows = [...individualKpis, ...teamKpis]
      .filter((r) => r.status === 'fail')
      .sort((a, b) => b.severityScore - a.severityScore);
    if (failedRows.length > 0) {
      detailParagraphs.push(
        `[최우선 누수 지점 · 5대 역량] 현재 가장 낮은 역량은 '${weakestComp.title}(${
          weakestComp.scorePct
        }%)'이며, 기준 미달 핵심 지표는 ${failedRows
          .slice(0, 3)
          .map((r) => `${r.shortLabel}(${r.actualDisplay})`)
          .join(', ')}입니다.`
      );
    } else {
      detailParagraphs.push(
        `[세부 점검 · 5대 역량] 치명적 미달 항목은 없으나 상대적으로 여유 폭이 좁은 '${weakestComp.title}(${weakestComp.scorePct}%)' 구간(${weakestComp.evidenceSummary})을 집중 관리하면 승률 안정성이 한 단계 올라갑니다.`
      );
    }
  }

  const phaseBreakdowns = buildPhaseBreakdowns(scopedMatches);
  const topActions =
    scopedMatches.length > 0
      ? buildTopActionItems(individualKpis, teamKpis, pattern.id, targetLabel)
      : [];
  const individualTopActions =
    scopedMatches.length > 0
      ? buildTopActionItems(individualKpis, [], null, targetLabel)
      : [];
  const personalDualTopActions =
    scopedMatches.length > 0
      ? buildPersonalDualTopActions(
          individualTopActions,
          personalTeamContribution,
          dualAxisVerdict,
          targetLabel
        )
      : [];
  const dataGapSuggestions = buildDataGapSuggestions(individualKpis, teamKpis);

  return {
    targetScope,
    targetLabel,
    targetRole,
    roleFilter: effectiveRoleFilter,
    availableRoles,
    horizon,
    horizonLabel: HORIZON_LABELS[horizon],
    selectedMatchId: resolvedMatchId,
    availableMatches,
    scopedMatches,
    matchCount: scopedMatches.length,
    wins,
    losses,
    winRate,
    individualSummary,
    teamSummary,
    competencies,
    individualKpis,
    teamKpis,
    crossDiagnosis: {
      patternId: pattern.id,
      patternTitle: pattern.title,
      patternTag: pattern.tag,
      headline:
        scopedMatches.length === 0
          ? '선택된 조건의 경기 데이터가 없습니다'
          : `${targetLabel} (${HORIZON_LABELS[horizon]} · ${scopedMatches.length}경기): ${pattern.title}`,
      gapSummary,
      primaryCompetencyLabel: weakestComp ? weakestComp.title : '-',
      detailParagraphs,
      phaseBreakdowns,
      memberMatrix,
    },
    topActions,
    individualTopActions,
    personalDualTopActions,
    teamScore100,
    individualThreeLayer,
    personalTeamContribution,
    dualAxisVerdict,
    dataGapSuggestions,
  };
}

function resolveDominantRole(
  matches: AnalyzedMatch[],
  memberKey: string
): Role | null {
  const counts = new Map<Role, number>();
  for (const m of matches) {
    const p = m.players.find((pl) => pl.memberKey === memberKey);
    if (p) {
      counts.set(p.role, (counts.get(p.role) ?? 0) + 1);
    }
  }
  let best: Role | null = null;
  let bestCount = 0;
  for (const [r, c] of counts.entries()) {
    if (c > bestCount) {
      best = r;
      bestCount = c;
    }
  }
  return best;
}

/**
 * Lightweight canonical 3-Layer (40+30+30) Personal Total KPI evaluator for any match subset.
 * Ensures IndividualView, LatestMatchView, RoleMatchupCard, and AI Dossier share exact 100-pt scores & S~D grades.
 */
export function evaluateMemberThreeLayerForMatches(
  matches: AnalyzedMatch[],
  memberKey: string | null,
  role?: Role | null
): IndividualThreeLayerScore | null {
  if (matches.length === 0) return null;
  const scoped = memberKey
    ? matches.filter((m) =>
        m.players.some(
          (p) => p.memberKey === memberKey && (!role || p.role === role)
        )
      )
    : matches;
  if (scoped.length === 0) return null;
  const targetRole = role ?? (memberKey ? resolveDominantRole(scoped, memberKey) : null);
  const indRows = evaluateIndividualKpis(scoped, memberKey ?? 'TEAM', targetRole);
  return buildIndividualThreeLayerScore(scoped, indRows, memberKey ?? 'TEAM', targetRole);
}

/**
 * Lightweight canonical Personal Team Contribution (5x20 = 100pt) evaluator for any match subset.
 */
export function evaluateMemberContributionForMatches(
  matches: AnalyzedMatch[],
  memberKey: string,
  role?: Role | null
): PersonalTeamContributionScore | null {
  if (matches.length === 0) return null;
  const scoped = matches.filter((m) =>
    m.players.some((p) => p.memberKey === memberKey && (!role || p.role === role))
  );
  if (scoped.length === 0) return null;
  const targetRole = role ?? resolveDominantRole(scoped, memberKey);
  return buildPersonalTeamContributionScore(scoped, memberKey, targetRole);
}

