import type { KpiStatus } from '@riftpulse/domain';
import type { AnalyzedMatch } from '../../../shared/model/index.ts';
import { PILLAR_SHORT_LABELS } from './crossDiagnosisSpecs.ts';
import { clampPct, getMatchGoldDiff15, statusToLabel } from './kpiMathHelpers.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';

export function capTeamBaselinePct(raw: number, status: KpiStatus): number {
  const pct = clampPct(raw);
  if (status === 'warn') return Math.min(pct, 94);
  if (status === 'fail') return Math.min(pct, 75);
  return pct;
}

function buildMissingObjSetupRow(): KpiScorecardRow {
  return {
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
}

function fmtObjSliceRate(matches: AnalyzedMatch[]): string | null {
  const objs = matches.flatMap((m) => m.objectiveWindows || []);
  if (objs.length === 0) return null;
  return `확보 ${Math.round((objs.filter((o) => o.securedByUs).length / objs.length) * 100)}%`;
}

function resolveObjStatus(secureRate: number, gather3PlusRate: number | null): KpiStatus {
  if (secureRate >= 60 && (gather3PlusRate === null || gather3PlusRate >= 55)) return 'pass';
  if (secureRate >= 48 || (gather3PlusRate !== null && gather3PlusRate >= 45)) return 'warn';
  return 'fail';
}

export function evalObjSetupRow(
  matches: AnalyzedMatch[],
  wins: AnalyzedMatch[],
  losses: AnalyzedMatch[]
): KpiScorecardRow {
  const allObjs = matches.flatMap((m) => m.objectiveWindows || []);
  if (allObjs.length === 0) return buildMissingObjSetupRow();

  const secureRate = Math.round(
    (allObjs.filter((o) => o.securedByUs).length / allObjs.length) * 100
  );
  const objsWithNear = allObjs.filter((o) => typeof o.allyNearCount === 'number');
  const gather3PlusRate =
    objsWithNear.length > 0
      ? Math.round(
          (objsWithNear.filter((o) => (o.allyNearCount ?? 0) >= 3).length / objsWithNear.length) *
            100
        )
      : null;

  const matchesWithObjs = matches.filter((m) => (m.objectiveWindows || []).length > 0);
  const matchObjPassCount = matchesWithObjs.filter((m) => {
    const mObjs = m.objectiveWindows || [];
    return mObjs.filter((o) => o.securedByUs).length / mObjs.length >= 0.6;
  }).length;

  const status = resolveObjStatus(secureRate, gather3PlusRate);
  const rawPct =
    gather3PlusRate !== null
      ? (secureRate / 60) * 100 * 0.7 + (gather3PlusRate / 55) * 100 * 0.3
      : (secureRate / 60) * 100;

  return {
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
    winAvgDisplay: fmtObjSliceRate(wins),
    lossAvgDisplay: fmtObjSliceRate(losses),
    passRatePct:
      matchesWithObjs.length > 0
        ? Math.round((matchObjPassCount / matchesWithObjs.length) * 100)
        : null,
    baselinePct: capTeamBaselinePct(rawPct, status),
    status,
    statusLabel: statusToLabel(status),
    severityScore:
      status === 'fail'
        ? Math.min(98, 70 + Math.round(Math.max(0, 60 - secureRate) * 0.9))
        : status === 'warn'
          ? 50
          : 12,
    competencyId: 'objective_side',
    pillarId: 'objective',
    pillarLabel: PILLAR_SHORT_LABELS.objective,
    dataQuality: 'direct',
    measurementNote: `총 ${allObjs.length}회 오브젝트 윈도우 실측 (기둥 02 노이즈 필터 연계)`,
  };
}

function resolveLeadSummary(
  matchesCount: number,
  aheadMatches: AnalyzedMatch[],
  throwCount: number,
  throwRate: number,
  leadWinRate: number | null
): { status: KpiStatus; actualDisplay: string; positionContext: string } {
  if (aheadMatches.length === 0) {
    return {
      status: throwCount > 0 ? 'fail' : 'warn',
      actualDisplay: `15분 리드 0/${matchesCount}판 · Throw ${throwCount}회`,
      positionContext: '초반 리드를 잡은 경기 표본이 없어 리드 굳히기 검증 불가 (초반 개선 선행)',
    };
  }

  const rate = leadWinRate ?? 0;
  const status: KpiStatus =
    rate >= 75 && throwRate <= 15 ? 'pass' : rate >= 55 && throwRate <= 30 ? 'warn' : 'fail';
  const aheadWins = aheadMatches.filter((m) => m.win).length;
  return {
    status,
    actualDisplay: `리드 승률 ${leadWinRate}% (${aheadWins}/${aheadMatches.length}) · Throw ${throwRate}%`,
    positionContext: `15분 우세 ${aheadMatches.length}경기 중 역전패 ${
      aheadMatches.length - aheadWins
    }경기 · 급락(Throw) ${throwCount}회`,
  };
}

function fmtThrowRate(slice: AnalyzedMatch[]): string | null {
  if (slice.length === 0) return null;
  const count = slice.filter((m) => m.throwPoint !== null).length;
  return `Throw ${Math.round((count / slice.length) * 100)}%`;
}

export function evalLeadClosingRow(
  matches: AnalyzedMatch[],
  wins: AnalyzedMatch[],
  losses: AnalyzedMatch[]
): KpiScorecardRow {
  const aheadMatches = matches.filter((m) => getMatchGoldDiff15(m) >= 500);
  const throwMatches = matches.filter((m) => m.throwPoint !== null);
  const throwRate = Math.round((throwMatches.length / matches.length) * 100);
  const leadWinRate =
    aheadMatches.length > 0
      ? Math.round((aheadMatches.filter((m) => m.win).length / aheadMatches.length) * 100)
      : null;

  const summary = resolveLeadSummary(
    matches.length,
    aheadMatches,
    throwMatches.length,
    throwRate,
    leadWinRate
  );
  const throwOnlyPct = clampPct(
    throwRate <= 15 ? 100 + (15 - throwRate) * 2 : Math.max(0, 100 - (throwRate - 15) * 1.8)
  );
  const rawPct =
    aheadMatches.length > 0
      ? ((leadWinRate ?? 0) / 75) * 100 * 0.5 + throwOnlyPct * 0.5
      : 100 - throwRate * 1.2;

  return {
    id: 'team_lead_closing',
    group: 'team',
    label: '리드 굳히기 (우세 전환 · Throw 억제)',
    shortLabel: '리드 굳히기',
    baselineDisplay: '15분 리드 승률 ≥ 75% · Throw ≤ 15%',
    positionContext: summary.positionContext,
    actualDisplay: summary.actualDisplay,
    winAvgDisplay: fmtThrowRate(wins),
    lossAvgDisplay: fmtThrowRate(losses),
    passRatePct:
      aheadMatches.length > 0
        ? leadWinRate
        : Math.round(((matches.length - throwMatches.length) / matches.length) * 100),
    baselinePct: capTeamBaselinePct(rawPct, summary.status),
    status: summary.status,
    statusLabel: statusToLabel(summary.status),
    severityScore:
      summary.status === 'fail'
        ? Math.min(99, 72 + Math.round(throwRate * 0.6))
        : summary.status === 'warn'
          ? 49
          : 10,
    competencyId: 'death_control',
    pillarId: 'combat',
    pillarLabel: PILLAR_SHORT_LABELS.combat,
    dataQuality: 'direct',
    measurementNote: '15분 골드 우세 경기 승률(50%)과 Throw 억제율(50%) 동시 반영',
  };
}
