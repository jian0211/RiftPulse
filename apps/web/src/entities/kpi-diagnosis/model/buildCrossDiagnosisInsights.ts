import type { CrossDiagnosisPatternId, KpiId, KpiStatus } from '@riftpulse/domain';
import type { AnalyzedMatch } from '../../../shared/model/index.ts';
import { COMPETENCY_BLUEPRINTS, PILLAR_SHORT_LABELS } from './crossDiagnosisSpecs.ts';
import type { FiveCompetencyItem, PhaseTurnDiagnostic } from './crossDiagnosisTypes.ts';
import { DUAL_AXIS_PASS_CUTOFF } from './evaluateIndividualThreeLayer.ts';
import {
  avg,
  fmtSigned,
  getMatchGoldDiff15,
  statusToLabel,
  statusToPoints,
} from './kpiMathHelpers.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';

export function summarizeRows(rows: KpiScorecardRow[]) {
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

export function classifyCrossPattern(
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

export function buildCompetencyEvaluations(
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
      points.length === 0 ? 'missing' : scorePct >= 75 ? 'pass' : scorePct >= 48 ? 'warn' : 'fail';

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
      evidenceSummary: evidenceParts.length > 0 ? evidenceParts.join(' · ') : '표본 데이터 부족',
    };
  });
}

function buildEarlyPhase(matches: AnalyzedMatch[]): PhaseTurnDiagnostic {
  const avgGd15 = avg(matches.map(getMatchGoldDiff15));
  const avgEarlyDeaths = avg(
    matches.map((m) => (m.deathEvents || []).filter((d) => d.timestampSec <= 840).length)
  );
  const avgTeamTurretK = (
    avg(matches.map((m) => m.players.reduce((s, p) => s + (p.damageDealtToTurrets || 0), 0))) / 1000
  ).toFixed(1);
  const earlyStatus: KpiStatus =
    avgGd15 >= 0 && avgEarlyDeaths <= 10
      ? 'pass'
      : avgGd15 >= -900 && avgEarlyDeaths <= 12
        ? 'warn'
        : 'fail';

  return {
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
  };
}

function buildMidPhase(matches: AnalyzedMatch[]): PhaseTurnDiagnostic {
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

  return {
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
  };
}

function buildLatePhase(matches: AnalyzedMatch[]): PhaseTurnDiagnostic {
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

  return {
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
  };
}

export function buildPhaseBreakdowns(matches: AnalyzedMatch[]): PhaseTurnDiagnostic[] {
  if (matches.length === 0) return [];
  return [buildEarlyPhase(matches), buildMidPhase(matches), buildLatePhase(matches)];
}

export function buildDetailParagraphs(params: {
  patternId: CrossDiagnosisPatternId;
  targetLabel: string;
  axisBLabel: string;
  indAxisScore100: number;
  teamAxisScore100: number;
  wins: number;
  losses: number;
  winRate: number;
  individualKpis: KpiScorecardRow[];
  teamKpis: KpiScorecardRow[];
  weakestComp: FiveCompetencyItem | undefined;
}): string[] {
  const {
    patternId,
    targetLabel,
    axisBLabel,
    indAxisScore100,
    teamAxisScore100,
    wins,
    losses,
    winRate,
    individualKpis,
    teamKpis,
    weakestComp,
  } = params;
  const paragraphs: string[] = [];

  if (patternId === 'ind_high_team_low') {
    paragraphs.push(
      `[교차 진단 · 개인플레이 경향] ${targetLabel}의 개인 토탈 KPI(${indAxisScore100}점)는 70점 기준선을 넘겼으나, ${axisBLabel}(${teamAxisScore100}점)가 70점에 미달합니다. 라인전에서 만든 우위를 웨이브 정리 후 오브젝트 선합류·포탑 전환 '턴'으로 환원하는 속도를 높여야 합니다.`
    );
  } else if (patternId === 'team_high_ind_low') {
    paragraphs.push(
      `[교차 진단 · 희생·과합류] ${axisBLabel}(${teamAxisScore100}점)는 70점 이상으로 준수하지만 ${targetLabel}의 개인 토탈 KPI(${indAxisScore100}점)가 70점 미만입니다. 과도한 조기 합류나 로밍으로 본인 라인 CS·15분 격차·역할 기본기가 무너졌는지 점검해야 합니다.`
    );
  } else if (patternId === 'ideal_sync') {
    paragraphs.push(
      `[교차 진단 · 이상적 싱크] 개인 토탈 KPI(${indAxisScore100}점)와 ${axisBLabel}(${teamAxisScore100}점)가 모두 70점 기준선을 상회하고 있습니다. 현재 ${wins}승 ${losses}패(${winRate}%)의 승리를 만든 초반 턴 설계와 오브젝트 선점 루틴을 표준 패턴으로 고정하세요.`
    );
  } else {
    paragraphs.push(
      `[교차 진단 · 동시 교정] 개인 토탈 KPI(${indAxisScore100}점)와 ${axisBLabel}(${teamAxisScore100}점)가 모두 70점 기준선에 못 미칩니다. 복잡한 중후반 설계보다 '15분 격차 방어·고립 데스 억제·오브젝트 45초 전 3인 집결' 같은 기본 마지노선 회복이 최우선입니다.`
    );
  }

  if (!weakestComp) return paragraphs;

  const failedRows = [...individualKpis, ...teamKpis]
    .filter((r) => r.status === 'fail')
    .sort((a, b) => b.severityScore - a.severityScore);

  if (failedRows.length > 0) {
    paragraphs.push(
      `[최우선 누수 지점 · 5대 역량] 현재 가장 낮은 역량은 '${weakestComp.title}(${
        weakestComp.scorePct
      }%)'이며, 기준 미달 핵심 지표는 ${failedRows
        .slice(0, 3)
        .map((r) => `${r.shortLabel}(${r.actualDisplay})`)
        .join(', ')}입니다.`
    );
  } else {
    paragraphs.push(
      `[세부 점검 · 5대 역량] 치명적 미달 항목은 없으나 상대적으로 여유 폭이 좁은 '${weakestComp.title}(${weakestComp.scorePct}%)' 구간(${weakestComp.evidenceSummary})을 집중 관리하면 승률 안정성이 한 단계 올라갑니다.`
    );
  }

  return paragraphs;
}
