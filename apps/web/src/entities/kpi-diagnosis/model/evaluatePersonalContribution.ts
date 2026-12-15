import { baselinePctToPoints, type KpiStatus, type PersonalContribKpiId } from '@riftpulse/domain';
import { type AnalyzedMatch, ROLE_LABELS, type Role } from '../../../shared/model/index.ts';
import type {
  AppearanceSample,
  PersonalTeamContributionRow,
  PersonalTeamContributionScore,
} from './crossDiagnosisTypes.ts';
import {
  alignPctWithStatus,
  avg,
  clamp,
  collectAppearances,
  fmtK,
  statusToLabel,
} from './kpiMathHelpers.ts';
import { presentScoreBand } from './presentScoreBand.ts';

interface ContribContext {
  apps: AppearanceSample[];
  winApps: AppearanceSample[];
  lossApps: AppearanceSample[];
  isMixedRoles: boolean;
  singleRole: Role;
}

const kpTargetOf = (r: Role) => (r === 'JUG' || r === 'SUP' ? 62 : r === 'TOP' ? 45 : 55);
const visShareTargetOf = (r: Role) => (r === 'SUP' ? 16 : r === 'JUG' ? 13 : r === 'TOP' ? 5 : 7);
const convTargetOf = (r: Role) => {
  if (r === 'JUG') return 22000;
  if (r === 'ADC') return 12000;
  if (r === 'TOP') return 9000;
  if (r === 'MID') return 8000;
  return 2000;
};

function makeContribRow(params: {
  id: PersonalContribKpiId;
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  actualDisplay: string;
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  baselinePct: number;
  passRatePct: number;
  status: KpiStatus;
  note: string;
}): PersonalTeamContributionRow {
  const alignedPct = alignPctWithStatus(params.baselinePct, params.status);
  const pts = Math.round(baselinePctToPoints(alignedPct, 20) * 10) / 10;
  const baseSeverity = params.status === 'fail' ? 60 : params.status === 'warn' ? 30 : 5;
  const severityScore = baseSeverity + Math.max(0, 100 - alignedPct) * 0.4;

  return {
    id: params.id,
    label: params.label,
    shortLabel: params.shortLabel,
    baselineDisplay: params.baselineDisplay,
    actualDisplay: params.actualDisplay,
    winAvgDisplay: params.winAvgDisplay,
    lossAvgDisplay: params.lossAvgDisplay,
    points: pts,
    maxPoints: 20,
    baselinePct: alignedPct,
    passRatePct: params.passRatePct,
    status: params.status,
    statusLabel: statusToLabel(params.status),
    severityScore,
    note: params.note,
  };
}

function evalPreObjSurvivalRow(ctx: ContribContext): PersonalTeamContributionRow {
  const preObjOf = (a: AppearanceSample) => a.player.preObjectiveDeaths || 0;
  const preObjAvg = avg(ctx.apps.map(preObjOf));
  const passRatePct = Math.round(
    (ctx.apps.filter((a) => preObjOf(a) <= 1).length / ctx.apps.length) * 100
  );
  const rawPct =
    preObjAvg <= 0.7 ? 100 + (0.7 - preObjAvg) * 55 : Math.max(0, 100 - (preObjAvg - 0.7) * 55);
  const status: KpiStatus = preObjAvg <= 0.7 ? 'pass' : preObjAvg <= 1.3 ? 'warn' : 'fail';

  return makeContribRow({
    id: 'contrib_pre_obj_survival',
    label: '오브젝트 직전 생존 (60초 전 데스 억제)',
    shortLabel: '오브젝트 직전 생존',
    baselineDisplay: '≤ 0.7회/판',
    actualDisplay: `${preObjAvg.toFixed(1)}회/판`,
    winAvgDisplay: ctx.winApps.length > 0 ? `${avg(ctx.winApps.map(preObjOf)).toFixed(1)}회` : null,
    lossAvgDisplay:
      ctx.lossApps.length > 0 ? `${avg(ctx.lossApps.map(preObjOf)).toFixed(1)}회` : null,
    baselinePct: clamp(Math.round(rawPct), 0, 140),
    passRatePct,
    status,
    note: '용·전령·바론 60초 전 잘림을 막아 팀이 5:5로 턴을 설계할 수 있게 지킨 지표입니다.',
  });
}

function evalKpJoinRow(ctx: ContribContext): PersonalTeamContributionRow {
  const kpOf = (a: AppearanceSample) => a.player.killParticipation || 0;
  const kpAvg = avg(ctx.apps.map(kpOf));
  const kpRatioAvg = avg(ctx.apps.map((a) => kpOf(a) / kpTargetOf(a.player.role)));
  const passRatePct = Math.round(
    (ctx.apps.filter((a) => kpOf(a) >= kpTargetOf(a.player.role)).length / ctx.apps.length) * 100
  );
  const kpPct = clamp(Math.round(kpRatioAvg * 100), 0, 140);
  const status: KpiStatus = kpRatioAvg >= 1.0 ? 'pass' : kpRatioAvg >= 0.82 ? 'warn' : 'fail';

  return makeContribRow({
    id: 'contrib_kp_join',
    label: '팀 교전 · 킬 관여율 (KP)',
    shortLabel: '교전 관여율(KP)',
    baselineDisplay: ctx.isMixedRoles
      ? '포지션별 기준 (탑 45% · 미드/원딜 55% · 정글/서폿 62%)'
      : `${ROLE_LABELS[ctx.singleRole]} ≥ ${kpTargetOf(ctx.singleRole)}%`,
    actualDisplay: ctx.isMixedRoles
      ? `${Math.round(kpAvg)}% (달성률 ${kpPct}%)`
      : `${Math.round(kpAvg)}%`,
    winAvgDisplay: ctx.winApps.length > 0 ? `${Math.round(avg(ctx.winApps.map(kpOf)))}%` : null,
    lossAvgDisplay: ctx.lossApps.length > 0 ? `${Math.round(avg(ctx.lossApps.map(kpOf)))}%` : null,
    baselinePct: kpPct,
    passRatePct,
    status,
    note: '혼자 사이드만 돌지 않고 팀 교전에 실제 합류해 킬·어시스트를 만든 비중입니다.',
  });
}

function evalVisionShareRow(ctx: ContribContext): PersonalTeamContributionRow {
  const visShareVal = (a: AppearanceSample) =>
    (a.player.controlWardsBought || 0) + (a.player.wardsKilled || 0);
  const visShareAvg = avg(ctx.apps.map(visShareVal));
  const visShareRatioAvg = avg(
    ctx.apps.map((a) => visShareVal(a) / visShareTargetOf(a.player.role))
  );
  const passRatePct = Math.round(
    (ctx.apps.filter((a) => visShareVal(a) >= visShareTargetOf(a.player.role)).length /
      ctx.apps.length) *
      100
  );
  const visSharePct = clamp(Math.round(visShareRatioAvg * 100), 0, 140);
  const status: KpiStatus =
    visShareRatioAvg >= 1.0 ? 'pass' : visShareRatioAvg >= 0.7 ? 'warn' : 'fail';
  const avgCw = avg(ctx.apps.map((a) => a.player.controlWardsBought || 0)).toFixed(1);
  const avgWk = avg(ctx.apps.map((a) => a.player.wardsKilled || 0)).toFixed(1);

  return makeContribRow({
    id: 'contrib_vision_share',
    label: '팀 제어와드 · 와드 제거 분담',
    shortLabel: '제어·제거 분담',
    baselineDisplay: ctx.isMixedRoles
      ? '포지션별 기준 (탑 5 · 미드/원딜 7 · 정글 13 · 서폿 16)'
      : `${ROLE_LABELS[ctx.singleRole]} ≥ ${visShareTargetOf(ctx.singleRole)}회/판`,
    actualDisplay: `${visShareAvg.toFixed(1)}회 (제어 ${avgCw} · 제거 ${avgWk})`,
    winAvgDisplay:
      ctx.winApps.length > 0 ? `${avg(ctx.winApps.map(visShareVal)).toFixed(1)}회` : null,
    lossAvgDisplay:
      ctx.lossApps.length > 0 ? `${avg(ctx.lossApps.map(visShareVal)).toFixed(1)}회` : null,
    baselinePct: visSharePct,
    passRatePct,
    status,
    note: '제어와드 구매와 적 와드 제거를 통해 5인 큐 팀 시야 장악 부담을 분담한 기여도입니다.',
  });
}

function evalObjTurretConvRow(ctx: ContribContext): PersonalTeamContributionRow {
  const convVal = (a: AppearanceSample) => a.player.damageDealtToObjectives || 0;
  const convAvg = avg(ctx.apps.map(convVal));
  const convRatioAvg = avg(ctx.apps.map((a) => convVal(a) / convTargetOf(a.player.role)));
  const passRatePct = Math.round(
    (ctx.apps.filter((a) => convVal(a) >= convTargetOf(a.player.role)).length / ctx.apps.length) *
      100
  );
  const convPct = clamp(Math.round(convRatioAvg * 100), 0, 140);
  const status: KpiStatus = convRatioAvg >= 1.0 ? 'pass' : convRatioAvg >= 0.72 ? 'warn' : 'fail';

  return makeContribRow({
    id: 'contrib_obj_turret_conv',
    label: '오브젝트 · 포탑 전환 기여',
    shortLabel: '오브젝트·포탑 전환',
    baselineDisplay: ctx.isMixedRoles
      ? '포지션별 기준 (정글 22k · 원딜 12k · 탑 9k · 미드 8k · 서폿 2k)'
      : `${ROLE_LABELS[ctx.singleRole]} ≥ ${fmtK(convTargetOf(ctx.singleRole))}`,
    actualDisplay: ctx.isMixedRoles ? `${fmtK(convAvg)} (달성률 ${convPct}%)` : fmtK(convAvg),
    winAvgDisplay: ctx.winApps.length > 0 ? fmtK(avg(ctx.winApps.map(convVal))) : null,
    lossAvgDisplay: ctx.lossApps.length > 0 ? fmtK(avg(ctx.lossApps.map(convVal))) : null,
    baselinePct: convPct,
    passRatePct,
    status,
    note: '개인 성장을 드래곤·바론·포탑 철거 등 팀 승리 목표로 환원한 순수 오브젝트·포탑 화력입니다(포탑 딜 중복 합산 제거).',
  });
}

function evalTfSurvivalRow(ctx: ContribContext): PersonalTeamContributionRow {
  const tfTarget = 58;
  const tfOf = (a: AppearanceSample) => a.player.teamfightSurvivalRate ?? 55;
  const tfAvg = avg(ctx.apps.map(tfOf));
  const passRatePct = Math.round(
    (ctx.apps.filter((a) => tfOf(a) >= tfTarget).length / ctx.apps.length) * 100
  );
  const rawPct =
    tfAvg >= tfTarget
      ? 100 + ((tfAvg - tfTarget) / 10) * 40
      : Math.max(0, ((tfAvg - 38) / 20) * 100);
  const status: KpiStatus = tfAvg >= tfTarget ? 'pass' : tfAvg >= 50 ? 'warn' : 'fail';

  return makeContribRow({
    id: 'contrib_tf_survival',
    label: '한타 생존 · 지속 기여 (12분+)',
    shortLabel: '한타 생존율',
    baselineDisplay: `≥ ${tfTarget}%`,
    actualDisplay: `${Math.round(tfAvg)}%`,
    winAvgDisplay: ctx.winApps.length > 0 ? `${Math.round(avg(ctx.winApps.map(tfOf)))}%` : null,
    lossAvgDisplay: ctx.lossApps.length > 0 ? `${Math.round(avg(ctx.lossApps.map(tfOf)))}%` : null,
    baselinePct: clamp(Math.round(rawPct), 0, 140),
    passRatePct,
    status,
    note: '중후반 다수 교전에서 살아남아 후속 오브젝트·포탑 턴까지 이어간 지속 기여율입니다.',
  });
}

export function buildPersonalTeamContributionScore(
  scopedMatches: AnalyzedMatch[],
  targetScope: string,
  targetRole: Role | null
): PersonalTeamContributionScore | null {
  const apps = collectAppearances(scopedMatches, targetScope);
  if (apps.length === 0) return null;

  const distinctRoles = Array.from(new Set(apps.map((a) => a.player.role)));
  const firstRole = distinctRoles[0];
  const ctx: ContribContext = {
    apps,
    winApps: apps.filter((a) => a.match.win),
    lossApps: apps.filter((a) => !a.match.win),
    isMixedRoles: distinctRoles.length > 1,
    singleRole: distinctRoles.length === 1 && firstRole ? firstRole : targetRole || 'MID',
  };

  const rows: PersonalTeamContributionRow[] = [
    evalPreObjSurvivalRow(ctx),
    evalKpJoinRow(ctx),
    evalVisionShareRow(ctx),
    evalObjTurretConvRow(ctx),
    evalTfSurvivalRow(ctx),
  ];

  const totalScore = clamp(Math.round(rows.reduce((s, r) => s + r.points, 0)), 0, 100);
  const band = presentScoreBand(totalScore);

  return {
    totalScore: band.score,
    grade: band.grade,
    statusLabel: band.statusLabel,
    pass: rows.filter((r) => r.status === 'pass').length,
    warn: rows.filter((r) => r.status === 'warn').length,
    fail: rows.filter((r) => r.status === 'fail').length,
    rows,
  };
}
