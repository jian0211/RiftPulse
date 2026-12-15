import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type AnalyzedMatch,
  type GoldTimelinePoint,
  type LatestMatchLaneRow,
  type LatestMatchReport,
  ROLE_LABELS,
  ROLES,
  type RosterMember,
} from '../../../shared/model/index.ts';
import { buildLatestNextGamePromise, buildLatestPlayerCoachings } from './latestMatchCoaching.ts';
import { getMatchTeamImpact, type MatchTeamImpact } from './matchImpact.ts';

interface GoldTurningPoint {
  peakLeadGold: number;
  peakLeadMinute: number;
  turningPointMinute: number | null;
  turningPointLabel: string;
}

function scanGoldTimelineExtremes(timeline: GoldTimelinePoint[]) {
  let peakLeadGold = 0;
  let peakLeadMinute = 0;
  let minDeficitGold = 0;
  let minDeficitMinute = 0;
  let maxSwingMinute: number | null = null;
  let maxSwingAbs = 0;
  let maxSwingDelta = 0;

  for (let i = 0; i < timeline.length; i++) {
    const pt = timeline[i];
    if (!pt) continue;
    if (pt.teamGoldDiff > peakLeadGold) {
      peakLeadGold = pt.teamGoldDiff;
      peakLeadMinute = pt.minute;
    }
    if (pt.teamGoldDiff < minDeficitGold) {
      minDeficitGold = pt.teamGoldDiff;
      minDeficitMinute = pt.minute;
    }
    const prev = i >= 2 ? timeline[i - 2] : undefined;
    if (!prev || pt.minute < 10) continue;
    const delta = pt.teamGoldDiff - prev.teamGoldDiff;
    if (Math.abs(delta) > maxSwingAbs) {
      maxSwingAbs = Math.abs(delta);
      maxSwingDelta = delta;
      maxSwingMinute = pt.minute;
    }
  }

  return {
    peakLeadGold,
    peakLeadMinute,
    minDeficitGold,
    minDeficitMinute,
    maxSwingMinute,
    maxSwingDelta,
  };
}

function detectGoldTurningPoint(match: AnalyzedMatch): GoldTurningPoint {
  const {
    peakLeadGold,
    peakLeadMinute,
    minDeficitGold,
    minDeficitMinute,
    maxSwingMinute,
    maxSwingDelta,
  } = scanGoldTimelineExtremes(match.goldTimeline);

  const turningPointMinute: number | null = match.throwPoint?.minute ?? maxSwingMinute;
  let turningPointLabel = '경기 중반 주도권 분기점';
  if (match.throwPoint) {
    turningPointLabel = `${match.throwPoint.minute}분 역전 분기점 (${match.throwPoint.summary})`;
  } else if (match.win && minDeficitGold <= -1500 && maxSwingMinute !== null) {
    turningPointLabel = `${maxSwingMinute}분 역전 전환점 (${minDeficitMinute}분 ${formatSigned(minDeficitGold)}G 열세에서 반등)`;
  } else if (maxSwingMinute !== null) {
    turningPointLabel = `${maxSwingMinute}분 결정적 스윙 (2분간 ${formatSigned(maxSwingDelta)}G 변동)`;
  }

  return { peakLeadGold, peakLeadMinute, turningPointMinute, turningPointLabel };
}

function buildLaneRows(match: AnalyzedMatch): LatestMatchLaneRow[] {
  return ROLES.map((r) => {
    const p = match.players.find((pl) => pl.role === r);
    if (!p) {
      return {
        role: r,
        memberKey: null,
        displayName: ROLE_LABELS[r],
        championName: '-',
        goldDiff10: 0,
        csDiff10: 0,
        goldDiff15: 0,
        csDiff15: 0,
        xpDiff15: 0,
        soloKills: 0,
        firstBloodInvolved: false,
        turretPlates: 0,
        sideStatus: 'even' as const,
        sideLabel: '균형',
      };
    }
    const sideStatus: 'strong' | 'weak' | 'even' =
      p.goldDiff15 >= 400 || p.csDiff15 >= 10
        ? 'strong'
        : p.goldDiff15 <= -400 || p.csDiff15 <= -10
          ? 'weak'
          : 'even';
    const sideLabel =
      sideStatus === 'strong'
        ? '강사이드 (우위)'
        : sideStatus === 'weak'
          ? '약사이드 (열세)'
          : '반반 균형';
    return {
      role: r,
      memberKey: p.memberKey,
      displayName: p.displayName,
      championName: p.championName,
      goldDiff10: p.goldDiff10,
      csDiff10: p.csDiff10,
      goldDiff15: p.goldDiff15,
      csDiff15: p.csDiff15,
      xpDiff15: p.xpDiff15,
      soloKills: p.soloKills ?? 0,
      firstBloodInvolved: Boolean(p.firstBloodInvolved),
      turretPlates: p.turretPlates,
      sideStatus,
      sideLabel,
    };
  });
}

function buildRootCauseLines(params: {
  match: AnalyzedMatch;
  impact: MatchTeamImpact;
  objSecured: number;
  objTotal: number;
  objSecureRate: number;
  objNumAdvCount: number;
  objJoinTrackedLen: number;
  objNumAdvRate: number | null;
  peakLeadMinute: number;
  peakLeadGold: number;
  strongSideSummary: string;
  weakSideSummary: string;
}): string[] {
  const {
    match,
    impact,
    objSecured,
    objTotal,
    objSecureRate,
    objNumAdvCount,
    objJoinTrackedLen,
    objNumAdvRate,
    peakLeadMinute,
    peakLeadGold,
    strongSideSummary,
    weakSideSummary,
  } = params;

  if (match.win) {
    return [
      `① 라인 구도: 15분 팀 골드 ${formatSigned(match.goldDiff15)}G — ${strongSideSummary}.`,
      objNumAdvRate !== null
        ? `② 오브젝트 선합류: 주요 오브젝트 ${objSecured}/${objTotal} 확보(${objSecureRate}%) · 합류 인원 우세 ${objNumAdvRate}% (${objNumAdvCount}/${objJoinTrackedLen}).`
        : `② 오브젝트 주도권: 주요 오브젝트 ${objSecured}/${objTotal} 확보(${objSecureRate}%) · 오브젝트 직전 데스 ${impact.totalPreObjDeaths}회 억제.`,
      `③ 교전 실속: 팀 킬 직결 유효 딜 ${impact.effectiveDamageRatio}% · 가치 있는 데스 ${impact.valueDeathRate}% (고립사 ${impact.totalIsolatedDeaths}회 억제).`,
    ];
  }

  const firstLine = match.throwPoint
    ? `① 치명적 분기점: ${peakLeadMinute}분 최대 +${peakLeadGold.toLocaleString()}G까지 앞섰으나 ${match.throwPoint.summary}으로 흐름을 넘겨줬습니다.`
    : `① 초반 라인전: 15분 팀 골드 ${formatSigned(match.goldDiff15)}G — ${weakSideSummary}.`;

  return [
    firstLine,
    `② 데스 손실: 단독 고립사 ${impact.totalIsolatedDeaths}회 · 오브젝트 45초 전 데스 ${impact.totalPreObjDeaths}회가 상대 스노우볼을 열었습니다.`,
    objNumAdvRate !== null
      ? `③ 오브젝트 열세: 주요 오브젝트 확보 ${objSecured}/${objTotal}(${objSecureRate}%) · 합류 인원 우세 ${objNumAdvRate}%에 그쳤습니다.`
      : `③ 오브젝트 열세: 주요 오브젝트 확보 ${objSecured}/${objTotal}(${objSecureRate}%)에 그쳤습니다.`,
  ];
}

export function computeLatestMatchReport(
  match: AnalyzedMatch,
  _roster: RosterMember[]
): LatestMatchReport {
  const impact = getMatchTeamImpact(match);
  const objTotal = match.objectiveWindows.length;
  const objSecured = match.objectiveWindows.filter((o) => o.securedByUs).length;
  const objSecureRate = objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0;
  const objJoinTracked = match.objectiveWindows.filter(
    (o) => typeof o.allyNearCount === 'number' && typeof o.enemyNearCount === 'number'
  );
  const objNumAdvCount = objJoinTracked.filter(
    (o) => (o.allyNearCount ?? 0) >= (o.enemyNearCount ?? 0)
  ).length;
  const objNumAdvRate =
    objJoinTracked.length > 0 ? Math.round((objNumAdvCount / objJoinTracked.length) * 100) : null;

  const { peakLeadGold, peakLeadMinute, turningPointMinute, turningPointLabel } =
    detectGoldTurningPoint(match);

  const laneRows = buildLaneRows(match);
  const sortedLanes = [...laneRows].sort((a, b) => b.goldDiff15 - a.goldDiff15);
  const topStrong = sortedLanes[0];
  const topWeak = sortedLanes[sortedLanes.length - 1];

  const strongSideSummary =
    topStrong && topStrong.goldDiff15 >= 350
      ? `강사이드: ${ROLE_LABELS[topStrong.role]} ${topStrong.displayName}(${topStrong.championName}) 15분 ${formatSigned(topStrong.goldDiff15)}G · CS ${formatSigned(topStrong.csDiff15)}`
      : '뚜렷한 초반 압도 라인 없이 전 라인 비등하게 출발';
  const weakSideSummary =
    topWeak && topWeak.goldDiff15 <= -350
      ? `약사이드: ${ROLE_LABELS[topWeak.role]} ${topWeak.displayName}(${topWeak.championName}) 15분 ${formatSigned(topWeak.goldDiff15)}G · CS ${formatSigned(topWeak.csDiff15)}`
      : '크게 밀린 약사이드 없이 초반 균형 방어 성공';

  const verdictHeadline = match.win
    ? match.goldDiff15 >= 500
      ? `초반 15분 ${formatSigned(match.goldDiff15)}G 리드를 오브젝트(${objSecured}/${objTotal})로 굳힌 승리`
      : `초반 ${formatSigned(match.goldDiff15)}G 열세를 중후반 교전(유효 딜 ${impact.effectiveDamageRatio}%)으로 뒤집은 역전승`
    : match.throwPoint
      ? `${peakLeadMinute}분 +${peakLeadGold.toLocaleString()}G 리드에서 ${match.throwPoint.minute}분 분기점으로 내준 아쉬운 패배`
      : `15분 ${formatSigned(match.goldDiff15)}G 출발 속 고립사 ${impact.totalIsolatedDeaths}회 · 오브젝트 확보 ${objSecureRate}% 열세 패배`;

  return {
    match,
    verdictHeadline,
    rootCauseLines: buildRootCauseLines({
      match,
      impact,
      objSecured,
      objTotal,
      objSecureRate,
      objNumAdvCount,
      objJoinTrackedLen: objJoinTracked.length,
      objNumAdvRate,
      peakLeadMinute,
      peakLeadGold,
      strongSideSummary,
      weakSideSummary,
    }),
    turningPointMinute,
    turningPointLabel,
    peakLeadGold,
    peakLeadMinute,
    laneRows,
    strongSideSummary,
    weakSideSummary,
    playerCoachings: buildLatestPlayerCoachings(match.players),
    nextGamePromise: buildLatestNextGamePromise(match, impact),
  };
}
