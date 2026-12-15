import type { KpiStatus } from '@riftpulse/domain';
import {
  type AnalyzedMatch,
  type PlayerMatchMetrics,
  ROLE_LABELS,
  type Role,
} from '../../../shared/model/index.ts';
import { PILLAR_SHORT_LABELS } from './crossDiagnosisSpecs.ts';
import {
  evalCspmRow,
  evalGdCsdRow,
  type IndividualEvalCtx,
  type MatchPlayerEntry,
} from './evalIndividualLaningKpis.ts';
import { alignPctWithStatus, avg, round2, statusToLabel } from './kpiMathHelpers.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';
import { buildMissingIndividualRows } from './missingKpiRows.ts';

const VISION_CORE_ROLES: Role[] = ['JUG', 'SUP'];
const DEALER_ROLES: Role[] = ['TOP', 'MID', 'ADC'];

function evalSoloDeathsRow(ctx: IndividualEvalCtx): KpiScorecardRow {
  const allSolo = ctx.matchEntries.flatMap((e) => e.players);
  const winSolo = ctx.winEntries.flatMap((e) => e.players);
  const lossSolo = ctx.lossEntries.flatMap((e) => e.players);

  const avgIsoDeaths = avg(allSolo.map((p) => p.isolatedDeaths ?? 0));
  const soloPassRate = Math.round(
    (allSolo.filter((p) => (p.isolatedDeaths ?? 0) <= 1).length / Math.max(1, allSolo.length)) * 100
  );
  const soloStatus: KpiStatus =
    avgIsoDeaths <= 1.0 ? 'pass' : avgIsoDeaths <= 1.6 ? 'warn' : 'fail';

  const positionContext = ctx.isTeam
    ? '팀원 1인당 경기 평균 고립 데스'
    : ctx.isMixedIndividualRoles
      ? '전체 경기 아군 미근접 고립사 평균'
      : `${ctx.targetRole ? ROLE_LABELS[ctx.targetRole] : '개인'} 경기당 아군 미근접 고립사`;

  return {
    id: 'ind_solo_deaths',
    group: 'individual',
    label: '솔로 데스 (고립사 기준)',
    shortLabel: '솔로·고립 데스',
    baselineDisplay: '게임당 ≤ 1.0회',
    positionContext,
    actualDisplay: `${round2(avgIsoDeaths).toFixed(2)}회/판`,
    winAvgDisplay:
      winSolo.length > 0
        ? `${round2(avg(winSolo.map((p) => p.isolatedDeaths ?? 0))).toFixed(2)}회`
        : null,
    lossAvgDisplay:
      lossSolo.length > 0
        ? `${round2(avg(lossSolo.map((p) => p.isolatedDeaths ?? 0))).toFixed(2)}회`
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
}

function resolveDmgMeta(ctx: IndividualEvalCtx): {
  baselineDisplay: string;
  positionContext: string;
} {
  if (ctx.isTeam) {
    return {
      baselineDisplay: '딜러 포지션 ≥ 1.00',
      positionContext: '딜러 라이너(탑·미드·원딜) 기준 평균',
    };
  }
  if (ctx.isMixedIndividualRoles) {
    return {
      baselineDisplay: '포지션별 탄력 (딜러 ≥ 1.0 · 정글 ≥ 0.85 · 서폿 ≥ 0.65)',
      positionContext: '경기별 포지션 기준 대비 화력 효율',
    };
  }
  if (ctx.targetRole === 'SUP') {
    return {
      baselineDisplay: '서폿 탄력 ≥ 0.65 (딜러 ≥ 1.0)',
      positionContext: '유틸/탱커 서포터 특성 반영 탄력 기준',
    };
  }
  if (ctx.targetRole === 'JUG') {
    return {
      baselineDisplay: '정글 탄력 ≥ 0.85 (딜러 ≥ 1.0)',
      positionContext: '정글 역할군 특성 반영 탄력 기준',
    };
  }
  return {
    baselineDisplay: '딜러 포지션 ≥ 1.00',
    positionContext: '딜러 포지션 표준 화력 효율 기준',
  };
}

function evalDmgPerGoldRow(ctx: IndividualEvalCtx): KpiScorecardRow {
  const dmgThreshOf = (role: Role) => (role === 'SUP' ? 0.65 : role === 'JUG' ? 0.85 : 1.0);
  const pickPool = (entries: MatchPlayerEntry[]) =>
    entries.flatMap((e) =>
      ctx.isTeam ? e.players.filter((p) => DEALER_ROLES.includes(p.role)) : e.players
    );

  const allDmg = pickPool(ctx.matchEntries);
  const winDmg = pickPool(ctx.winEntries);
  const lossDmg = pickPool(ctx.lossEntries);

  const avgDmgPerGold = avg(allDmg.map((p) => p.damagePerGoldRatio ?? 0));
  const avgDmgRatio = avg(allDmg.map((p) => (p.damagePerGoldRatio ?? 0) / dmgThreshOf(p.role)));
  const dmgPassRate = Math.round(
    (allDmg.filter((p) => (p.damagePerGoldRatio ?? 0) >= dmgThreshOf(p.role)).length /
      Math.max(1, allDmg.length)) *
      100
  );
  const dmgStatus: KpiStatus = avgDmgRatio >= 1.0 ? 'pass' : avgDmgRatio >= 0.85 ? 'warn' : 'fail';
  const meta = resolveDmgMeta(ctx);

  return {
    id: 'ind_dmg_per_gold',
    group: 'individual',
    label: '골드 대비 딜량 (DMG/Gold)',
    shortLabel: 'DMG/Gold',
    baselineDisplay: meta.baselineDisplay,
    positionContext: meta.positionContext,
    actualDisplay: `${round2(avgDmgPerGold).toFixed(2)}`,
    winAvgDisplay:
      winDmg.length > 0
        ? `${round2(avg(winDmg.map((p) => p.damagePerGoldRatio ?? 0))).toFixed(2)}`
        : null,
    lossAvgDisplay:
      lossDmg.length > 0
        ? `${round2(avg(lossDmg.map((p) => p.damagePerGoldRatio ?? 0))).toFixed(2)}`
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
}

function resolveVspmDisplays(
  ctx: IndividualEvalCtx,
  allVspm: PlayerMatchMetrics[],
  avgVspmVal: number,
  avgVspmRatio: number
): { baselineDisplay: string; positionContext: string; actualDisplay: string } {
  const multiMode = ctx.isTeam || ctx.isMixedIndividualRoles;
  if (multiMode) {
    const lanerVspm = avg(
      allVspm.filter((p) => !VISION_CORE_ROLES.includes(p.role)).map((p) => p.vspm ?? 0)
    );
    const coreVspm = avg(
      allVspm.filter((p) => VISION_CORE_ROLES.includes(p.role)).map((p) => p.vspm ?? 0)
    );
    return {
      baselineDisplay: '라이너 ≥ 1.0 / 정글·서폿 ≥ 2.0',
      positionContext: `라이너 ${lanerVspm.toFixed(2)} · 정글/서폿 ${coreVspm.toFixed(2)}`,
      actualDisplay: `${avgVspmVal.toFixed(2)}점/분 (달성률 ${Math.round(avgVspmRatio * 100)}%)`,
    };
  }

  const isCore = Boolean(ctx.targetRole && VISION_CORE_ROLES.includes(ctx.targetRole));
  const singleTarget = isCore ? 2.0 : 1.0;
  return {
    baselineDisplay: `${ctx.targetRole ? ROLE_LABELS[ctx.targetRole] : '개인'} ≥ ${singleTarget.toFixed(1)}점/분`,
    positionContext: isCore ? '시야 핵심 포지션(2.0) 기준' : '라이너 포지션(1.0) 기준',
    actualDisplay: `${avgVspmVal.toFixed(2)}점/분`,
  };
}

function evalVspmRow(ctx: IndividualEvalCtx): KpiScorecardRow {
  const vspmThreshOf = (role: Role) => (VISION_CORE_ROLES.includes(role) ? 2.0 : 1.0);
  const allVspm = ctx.matchEntries.flatMap((e) => e.players);
  const winVspm = ctx.winEntries.flatMap((e) => e.players);
  const lossVspm = ctx.lossEntries.flatMap((e) => e.players);

  const avgVspmRatio = avg(allVspm.map((p) => (p.vspm ?? 0) / vspmThreshOf(p.role)));
  const avgVspmVal = avg(allVspm.map((p) => p.vspm ?? 0));
  const vspmPassRate = Math.round(
    (allVspm.filter((p) => (p.vspm ?? 0) >= vspmThreshOf(p.role)).length /
      Math.max(1, allVspm.length)) *
      100
  );
  const vspmStatus: KpiStatus =
    avgVspmRatio >= 1.0 ? 'pass' : avgVspmRatio >= 0.82 ? 'warn' : 'fail';
  const displays = resolveVspmDisplays(ctx, allVspm, avgVspmVal, avgVspmRatio);

  return {
    id: 'ind_vspm',
    group: 'individual',
    label: '분당 시야 점수 (개인 VSPM)',
    shortLabel: '개인 시야/분',
    baselineDisplay: displays.baselineDisplay,
    positionContext: displays.positionContext,
    actualDisplay: displays.actualDisplay,
    winAvgDisplay:
      winVspm.length > 0 ? `${avg(winVspm.map((p) => p.vspm ?? 0)).toFixed(2)}/분` : null,
    lossAvgDisplay:
      lossVspm.length > 0 ? `${avg(lossVspm.map((p) => p.vspm ?? 0)).toFixed(2)}/분` : null,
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
}

export function evaluateIndividualKpis(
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
  if (matchEntries.length === 0) return buildMissingIndividualRows();

  const allScopedPlayers = matchEntries.flatMap((e) => e.players);
  const distinctRoles = !isTeam ? Array.from(new Set(allScopedPlayers.map((p) => p.role))) : [];

  const ctx: IndividualEvalCtx = {
    isTeam,
    targetRole,
    isMixedIndividualRoles: !isTeam && distinctRoles.length > 1,
    matchEntries,
    winEntries: matchEntries.filter((e) => e.match.win),
    lossEntries: matchEntries.filter((e) => !e.match.win),
  };

  return [
    evalGdCsdRow(ctx),
    evalCspmRow(ctx),
    evalSoloDeathsRow(ctx),
    evalDmgPerGoldRow(ctx),
    evalVspmRow(ctx),
  ];
}
