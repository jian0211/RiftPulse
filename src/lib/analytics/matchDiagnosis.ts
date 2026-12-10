import { ROLE_LABELS, ROLES } from '../../types/analytics.ts';
import type {
  AnalyzedMatch,
  LatestMatchLaneRow,
  LatestMatchPlayerCoaching,
  LatestMatchReport,
  MatchDiagnosis,
  MatchDriverFactor,
  Role,
  RosterMember,
} from '../../types/analytics.ts';
import { evaluateMatchFourPillars } from '../winPillars.ts';
import { formatSigned } from './formatters.ts';

export function analyzeMatchDrivers(match: AnalyzedMatch): MatchDiagnosis {
  const positives: MatchDriverFactor[] = [];
  const negatives: MatchDriverFactor[] = [];

  const players = match.players || [];
  const isolatedDeathsTotal = players.reduce((s, p) => s + p.isolatedDeaths, 0);
  const preObjDeathsTotal = players.reduce((s, p) => s + p.preObjectiveDeaths, 0);
  const survVals = players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  const avgTfSurv =
    survVals.length > 0
      ? Math.round(survVals.reduce((s, v) => s + v, 0) / survVals.length)
      : 55;

  const sortedByGold15 = [...players].sort((a, b) => b.goldDiff15 - a.goldDiff15);
  const bestLaner = sortedByGold15[0] || null;
  const worstLaner = sortedByGold15[sortedByGold15.length - 1] || null;

  // 1. Mid-game Throw Point or Snowball Control
  if (!match.win && match.throwPoint) {
    negatives.push({
      key: 'throw_point',
      category: '중반 역전 분기',
      headline: `${match.throwPoint.minute}분대 유리하던 리드를 한 번에 상실함`,
      evidence: `최대 +${match.throwPoint.peakLeadGold.toLocaleString()}G 우세에서 -${match.throwPoint.dropGold.toLocaleString()}G 급락 (${match.throwPoint.summary})`,
      impact: 'negative',
      weight: 99,
    });
  } else if (match.win && match.goldDiff15 >= 1200 && !match.throwPoint) {
    positives.push({
      key: 'clean_snowball',
      category: '① 초반 기반 · 굳히기',
      headline: '15분 리드를 역전 위기 없이 안정적으로 굳힘',
      evidence: `15분 ${formatSigned(match.goldDiff15)}G 리드 확보 후 급락 분기(Throw Point) 0회로 승리`,
      impact: 'positive',
      weight: 91,
    });
  } else if (match.win && match.goldDiff15 <= -500) {
    positives.push({
      key: 'comeback_win',
      category: '중후반 역전',
      headline: '초반 골드 열세를 중후반 운영과 한타 집중력으로 뒤집음',
      evidence: `15분 ${formatSigned(match.goldDiff15)}G 열세에서 후반 오브젝트·한타 승리로 역전`,
      impact: 'positive',
      weight: 93,
    });
  }

  // 2. 15m Laning Dominance / Deficit (Pillar 1)
  if (match.goldDiff15 >= 900 && bestLaner) {
    positives.push({
      key: 'early_lane_lead',
      category: '① 초반 기반',
      headline: `15분 라인전 주도권 확보 (${ROLE_LABELS[bestLaner.role]} ${bestLaner.displayName} 선도)`,
      evidence: `팀 15분 ${formatSigned(match.goldDiff15)}G · ${bestLaner.displayName}(${bestLaner.championName}) ${formatSigned(bestLaner.goldDiff15)}G / CS ${formatSigned(bestLaner.csDiff15)}`,
      impact: 'positive',
      weight: 87,
    });
  } else if (match.goldDiff15 <= -700 && worstLaner) {
    negatives.push({
      key: 'early_lane_deficit',
      category: '① 초반 기반',
      headline: `초반 15분 라인전 열세로 맵 주도권 상실`,
      evidence: `팀 15분 ${formatSigned(match.goldDiff15)}G · ${worstLaner.displayName}(${ROLE_LABELS[worstLaner.role]} · ${worstLaner.championName}) ${formatSigned(worstLaner.goldDiff15)}G / CS ${formatSigned(worstLaner.csDiff15)}`,
      impact: 'negative',
      weight: 88,
    });
  } else if (worstLaner && worstLaner.goldDiff15 <= -350) {
    negatives.push({
      key: 'single_lane_gap',
      category: '① 라인전 격차',
      headline: `${ROLE_LABELS[worstLaner.role]} 구간 초반 격차 허용`,
      evidence: `${worstLaner.displayName}(${worstLaner.championName}) 15분 ${formatSigned(worstLaner.goldDiff15)}G · CS ${formatSigned(worstLaner.csDiff15)}`,
      impact: match.win ? 'warning' : 'negative',
      weight: 76,
    });
  }

  // 3. Pillar 2: Objective Numerical Advantage & Secure Rate (replaces excluded 60s ward count)
  const totalObj = match.objectiveWindows.length;
  if (totalObj > 0) {
    const securedObj = match.objectiveWindows.filter((w) => w.securedByUs).length;
    const avgNumAdv = Number(
      (
        match.objectiveWindows.reduce(
          (s, w) => s + ((w.allyNearCount || 0) - (w.enemyNearCount || 0)),
          0
        ) / totalObj
      ).toFixed(2)
    );
    const numAdvDisplay = `${avgNumAdv >= 0 ? '+' : ''}${avgNumAdv.toFixed(1)}명`;
    const secureRate = securedObj / totalObj;

    if (secureRate >= 0.6 && avgNumAdv >= 0) {
      positives.push({
        key: 'objective_control',
        category: '② 오브젝트 설계',
        headline: '오브젝트 합류 인원 우세로 주요 오브젝트 장악',
        evidence: `오브젝트 ${securedObj}/${totalObj} 확보 · 평균 합류 인원차 ${numAdvDisplay}`,
        impact: 'positive',
        weight: 90,
      });
    } else if (secureRate <= 0.5 || avgNumAdv < 0) {
      negatives.push({
        key: 'objective_num_disadv',
        category: '② 오브젝트 설계',
        headline: '오브젝트 선합류 인원 열세로 용·바론 주도권 헌납',
        evidence: `오브젝트 ${securedObj}/${totalObj} 확보 · 평균 합류 인원차 ${numAdvDisplay}`,
        impact: 'negative',
        weight: 92,
      });
    }
  }

  // 4. Pillar 3: Fatal Deaths (Pre-Objective & Isolated)
  if (preObjDeathsTotal > 4) {
    const victims = players
      .filter((p) => p.preObjectiveDeaths > 0)
      .sort((a, b) => b.preObjectiveDeaths - a.preObjectiveDeaths)
      .slice(0, 2)
      .map((p) => `${p.displayName} ${p.preObjectiveDeaths}회`)
      .join(', ');
    negatives.push({
      key: 'pre_obj_deaths',
      category: '③ 리스크 관리',
      headline: '오브젝트 직전 치명적 데스 누적으로 한타·오브젝트 연쇄 손실',
      evidence: `오브젝트 직전 데스 총 ${preObjDeathsTotal}회 (${victims})`,
      impact: 'negative',
      weight: 95,
    });
  }

  if (isolatedDeathsTotal >= 4) {
    const zoneCount = new Map<string, number>();
    match.deathEvents
      .filter((d) => d.isIsolated)
      .forEach((d) =>
        zoneCount.set(d.zoneLabel, (zoneCount.get(d.zoneLabel) || 0) + 1)
      );
    const topZone =
      Array.from(zoneCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      '사이드 구간';
    const topVictims = players
      .filter((p) => p.isolatedDeaths > 0)
      .sort((a, b) => b.isolatedDeaths - a.isolatedDeaths)
      .slice(0, 2)
      .map((p) => `${p.displayName} ${p.isolatedDeaths}회`)
      .join(', ');
    negatives.push({
      key: 'isolated_deaths',
      category: '③ 고립사 누적',
      headline: `${topZone} 중심의 단독 고립사가 누적되며 운영 템포 단절`,
      evidence: `경기 내 고립사 총 ${isolatedDeathsTotal}회 (${topVictims})`,
      impact: match.win ? 'warning' : 'negative',
      weight: 85,
    });
  } else if (preObjDeathsTotal <= 4 && isolatedDeathsTotal <= 3) {
    positives.push({
      key: 'clean_positioning',
      category: '③ 리스크 관리',
      headline: '오브젝트 직전 데스 억제로 안정적 교전 구도 유지',
      evidence: `오브젝트 직전 데스 ${preObjDeathsTotal}회 (목표 ≤ 4) · 전체 고립사 ${isolatedDeathsTotal}회 억제`,
      impact: 'positive',
      weight: 82,
    });
  }

  // 5. Early 15m Skirmish Join & Win Rate
  const skTotal = match.earlySkirmishes.length;
  if (skTotal > 0) {
    const skWins = match.earlySkirmishes.filter((s) => s.wonSkirmish).length;
    const avgAllies = Number(
      (
        match.earlySkirmishes.reduce((s, e) => s + e.allyParticipants, 0) /
        skTotal
      ).toFixed(1)
    );
    const avgEnemies = Number(
      (
        match.earlySkirmishes.reduce((s, e) => s + e.enemyParticipants, 0) /
        skTotal
      ).toFixed(1)
    );
    if (skWins / skTotal >= 0.6) {
      positives.push({
        key: 'early_skirmish_win',
        category: '초반 교전 합류',
        headline: '15분 전 소규모 교전 빠른 합류로 초반 기세 장악',
        evidence: `초반 교전 ${skWins}/${skTotal}승 · 평균 아군 ${avgAllies}명 합류 (상대 ${avgEnemies}명)`,
        impact: 'positive',
        weight: 84,
      });
    } else if (skWins / skTotal <= 0.4) {
      negatives.push({
        key: 'early_skirmish_loss',
        category: '초반 교전 합류',
        headline: '15분 전 소규모 교전 합류 열세 및 교전 패배',
        evidence: `초반 교전 ${skWins}/${skTotal}승 · 평균 아군 ${avgAllies}명 vs 상대 ${avgEnemies}명`,
        impact: 'negative',
        weight: 83,
      });
    }
  }

  // 6. Pillar 4: Teamfight Survival & Closing (replaces excluded control ward count & gold hoard)
  if (avgTfSurv >= 60) {
    positives.push({
      key: 'strong_tf_survival',
      category: '④ 전투 · 마무리',
      headline: `팀 한타 생존율 ${avgTfSurv}%로 교전 승리 후 철거 전환 안정`,
      evidence: `팀 평균 한타 생존율 ${avgTfSurv}% (목표 ≥ 60%)`,
      impact: 'positive',
      weight: 81,
    });
  } else if (avgTfSurv < 50) {
    negatives.push({
      key: 'low_tf_survival',
      category: '④ 전투 · 마무리',
      headline: `팀 한타 생존율 ${avgTfSurv}% 저조로 교전 후 마무리 실패`,
      evidence: `팀 평균 한타 생존율 ${avgTfSurv}% (목표 ≥ 60%)`,
      impact: match.win ? 'warning' : 'negative',
      weight: 84,
    });
  }

  // 7. Key Carry Performance Highlight
  const topCarry = [...players].sort((a, b) => {
    const scoreA =
      a.damagePerGoldRatio * 35 +
      a.killParticipation * 0.65 +
      ((a.kills + a.assists) / Math.max(1, a.deaths)) * 5;
    const scoreB =
      b.damagePerGoldRatio * 35 +
      b.killParticipation * 0.65 +
      ((b.kills + b.assists) / Math.max(1, b.deaths)) * 5;
    return scoreB - scoreA;
  })[0];

  if (topCarry) {
    positives.push({
      key: 'key_carry',
      category: '핵심 활약',
      headline: `${topCarry.displayName}(${topCarry.championName}) 중심의 높은 전투 기여`,
      evidence: `KDA ${topCarry.kills}/${topCarry.deaths}/${topCarry.assists} · KP ${topCarry.killParticipation}% · 골드 대비 딜효율 ${topCarry.damagePerGoldRatio}x`,
      impact: 'positive',
      weight: 80,
    });
  }

  positives.sort((a, b) => b.weight - a.weight);
  negatives.sort((a, b) => b.weight - a.weight);

  const primaryFactors = match.win
    ? positives.slice(0, 3)
    : negatives.slice(0, 3);
  const watchOutOrHighlight = match.win
    ? negatives[0] || null
    : positives[0] || null;

  let verdictLabel = match.win ? '안정적 운영 승리' : '중반 운영 열세 패배';
  if (match.win) {
    if (match.goldDiff15 >= 1500 && !match.throwPoint) {
      verdictLabel = '초반 주도권 + 오브젝트 완승';
    } else if (match.goldDiff15 <= -500) {
      verdictLabel = '초반 열세 극복 역전승';
    } else {
      verdictLabel = '시야·교전 우위 승리';
    }
  } else {
    if (match.throwPoint) {
      verdictLabel = '중반 리드 상실 역전패';
    } else if (preObjDeathsTotal >= 2) {
      verdictLabel = '오브젝트 직전 데스·시야 열세 패배';
    } else if (match.goldDiff15 <= -700) {
      verdictLabel = '초반 라인전·교전 열세 패배';
    }
  }

  const topDriver = primaryFactors[0];
  const summaryLine = match.win
    ? topDriver
      ? `${topDriver.headline} 흐름이 승리를 견인했습니다.`
      : '전반적인 팀 합과 안정적인 운영으로 승리했습니다.'
    : topDriver
      ? `${topDriver.headline} 요인이 패배의 가장 큰 분기점으로 작용했습니다.`
      : '중반 이후 시야와 교전 구도에서 밀리며 패배했습니다.';

  const cueSource = negatives[0];
  let nextGameCue =
    '현재 선합류 템포와 한타 생존율을 유지하며 다음 판 오브젝트 50초 전 합류 콜을 동일하게 가져가세요.';
  if (cueSource) {
    if (cueSource.key === 'throw_point') {
      nextGameCue =
        '유리할 때 단독 진입을 멈추고, 오브젝트 1분 전 5인이 먼저 합류해 수적 우세 조건에서만 한타를 여세요.';
    } else if (cueSource.key === 'pre_obj_deaths') {
      nextGameCue =
        '용·바론 1분 전에는 사이드 단독 푸시와 어두운 정글 체크를 중단하고 본대와 합류해 직전 데스를 4회 이하로 억제하세요.';
    } else if (cueSource.key === 'objective_num_disadv') {
      nextGameCue =
        '오브젝트 생성 40~60초 전 라인 정리 후 먼저 합류해 인원 우세를 만들고, 인원 열세면 과감히 반대편 교환을 선택하세요.';
    } else if (cueSource.key === 'low_tf_survival') {
      nextGameCue =
        '무리한 선진입과 과추격을 줄여 한타 생존율 60% 이상을 지키고, 승리 직후 포탑·바론으로 즉시 전환하세요.';
    } else if (cueSource.key === 'isolated_deaths') {
      nextGameCue =
        '상대 정글·서폿 위치가 미니맵에서 사라지면 즉시 2차 포탑 선까지 한 박자 물러나세요.';
    } else if (cueSource.key === 'early_skirmish_loss') {
      nextGameCue =
        '15분 전 강가 교전 직전 양쪽 라인 선푸시 여부를 먼저 콜하고 수적 우위일 때만 싸우세요.';
    } else if (cueSource.key === 'early_lane_deficit' || cueSource.key === 'single_lane_gap') {
      nextGameCue =
        '초반 상성이 불리한 라인은 무리한 딜교 대신 14분 전 데스를 억제하며 경험치·CS 손실을 최소화하세요.';
    }
  }

  return {
    verdictLabel,
    summaryLine,
    primaryFactors,
    watchOutOrHighlight,
    nextGameCue,
  };
}


export function getGoldAtMinute(match: AnalyzedMatch, targetMin: number): number {
  if (!match.goldTimeline || match.goldTimeline.length === 0) {
    return match.goldDiff15;
  }
  let closest = match.goldTimeline[0];
  let bestDist = Math.abs(closest.minute - targetMin);
  for (const pt of match.goldTimeline) {
    const dist = Math.abs(pt.minute - targetMin);
    if (dist < bestDist) {
      closest = pt;
      bestDist = dist;
    }
  }
  return closest.teamGoldDiff;
}

export function getMatchTeamImpact(match: AnalyzedMatch): {
  valueDeaths: number;
  totalDeaths: number;
  valueDeathRate: number;
  effectiveDamageRatio: number;
  totalIsolatedDeaths: number;
  totalPreObjDeaths: number;
} {
  let valueDeaths = 0;
  let totalDeaths = 0;
  let effSum = 0;
  let effCount = 0;
  let totalIsolatedDeaths = 0;
  let totalPreObjDeaths = 0;

  for (const p of match.players) {
    const pDeaths = Math.max(0, p.totalDeaths ?? p.deaths ?? 0);
    totalDeaths += pDeaths;
    totalIsolatedDeaths += p.isolatedDeaths || 0;
    totalPreObjDeaths += p.preObjectiveDeaths || 0;
    if (typeof p.valueDeaths === 'number') {
      valueDeaths += p.valueDeaths;
    }
    if (typeof p.effectiveDamageRatio === 'number' && p.effectiveDamageRatio > 0) {
      effSum += p.effectiveDamageRatio;
      effCount += 1;
    }
  }

  if (valueDeaths === 0 && match.deathEvents.length > 0) {
    valueDeaths = match.deathEvents.filter((d) => d.deathQuality === 'value').length;
  }

  const valueDeathRate =
    totalDeaths > 0 ? Math.round((valueDeaths / totalDeaths) * 100) : 0;
  const effectiveDamageRatio = effCount > 0 ? Math.round(effSum / effCount) : 54;

  return {
    valueDeaths,
    totalDeaths,
    valueDeathRate,
    effectiveDamageRatio,
    totalIsolatedDeaths,
    totalPreObjDeaths,
  };
}


export function computeLatestMatchReport(
  match: AnalyzedMatch,
  _roster: RosterMember[]
): LatestMatchReport {
  const impact = getMatchTeamImpact(match);
  const objTotal = match.objectiveWindows.length;
  const objSecured = match.objectiveWindows.filter((o) => o.securedByUs).length;
  const objPrepared = match.objectiveWindows.filter(
    (o) => o.allyWardsPlaced60s + o.allyWardsCleared60s >= 2
  ).length;
  const objVisionRate = objTotal > 0 ? Math.round((objPrepared / objTotal) * 100) : 0;
  const objSecureRate = objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0;
  const objJoinTracked = match.objectiveWindows.filter(
    (o) => typeof o.allyNearCount === 'number' && typeof o.enemyNearCount === 'number'
  );
  const objNumAdvCount = objJoinTracked.filter(
    (o) => (o.allyNearCount ?? 0) >= (o.enemyNearCount ?? 0)
  ).length;
  const objNumAdvRate =
    objJoinTracked.length > 0 ? Math.round((objNumAdvCount / objJoinTracked.length) * 100) : null;

  // Peak lead & turning point detection
  let peakLeadGold = 0;
  let peakLeadMinute = 0;
  let minDeficitGold = 0;
  let minDeficitMinute = 0;
  let maxSwingMinute: number | null = null;
  let maxSwingAbs = 0;
  let maxSwingDelta = 0;

  for (let i = 0; i < match.goldTimeline.length; i++) {
    const pt = match.goldTimeline[i];
    if (pt.teamGoldDiff > peakLeadGold) {
      peakLeadGold = pt.teamGoldDiff;
      peakLeadMinute = pt.minute;
    }
    if (pt.teamGoldDiff < minDeficitGold) {
      minDeficitGold = pt.teamGoldDiff;
      minDeficitMinute = pt.minute;
    }
    if (i >= 2) {
      const prev = match.goldTimeline[i - 2];
      const delta = pt.teamGoldDiff - prev.teamGoldDiff;
      if (Math.abs(delta) > maxSwingAbs && pt.minute >= 10) {
        maxSwingAbs = Math.abs(delta);
        maxSwingDelta = delta;
        maxSwingMinute = pt.minute;
      }
    }
  }

  let turningPointMinute: number | null = match.throwPoint?.minute ?? maxSwingMinute;
  let turningPointLabel = '경기 중반 주도권 분기점';
  if (match.throwPoint) {
    turningPointLabel = `${match.throwPoint.minute}분 역전 분기점 (${match.throwPoint.summary})`;
  } else if (match.win && minDeficitGold <= -1500 && maxSwingMinute !== null) {
    turningPointLabel = `${maxSwingMinute}분 역전 전환점 (${minDeficitMinute}분 ${formatSigned(minDeficitGold)}G 열세에서 반등)`;
  } else if (maxSwingMinute !== null) {
    turningPointLabel = `${maxSwingMinute}분 결정적 스윙 (2분간 ${formatSigned(maxSwingDelta)}G 변동)`;
  }

  // 5-Lane 15m Matchup & Strong/Weak-Side Judgment
  const laneRows: LatestMatchLaneRow[] = ROLES.map((r) => {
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

  // 3-Line Win/Loss Root Cause Summary
  const verdictHeadline = match.win
    ? match.goldDiff15 >= 500
      ? `초반 15분 ${formatSigned(match.goldDiff15)}G 리드를 오브젝트(${objSecured}/${objTotal})로 굳힌 승리`
      : `초반 ${formatSigned(match.goldDiff15)}G 열세를 중후반 교전(유효 딜 ${impact.effectiveDamageRatio}%)으로 뒤집은 역전승`
    : match.throwPoint
      ? `${peakLeadMinute}분 +${peakLeadGold.toLocaleString()}G 리드에서 ${match.throwPoint.minute}분 분기점으로 내준 아쉬운 패배`
      : `15분 ${formatSigned(match.goldDiff15)}G 출발 속 고립사 ${impact.totalIsolatedDeaths}회 · 오브젝트 확보 ${objSecureRate}% 열세 패배`;

  const rootCauseLines: string[] = [];
  if (match.win) {
    rootCauseLines.push(
      `① 라인 구도: 15분 팀 골드 ${formatSigned(match.goldDiff15)}G — ${strongSideSummary}.`
    );
    rootCauseLines.push(
      objNumAdvRate !== null
        ? `② 오브젝트 선합류: 주요 오브젝트 ${objSecured}/${objTotal} 확보(${objSecureRate}%) · 합류 인원 우세 ${objNumAdvRate}% (${objNumAdvCount}/${objJoinTracked.length}).`
        : `② 오브젝트 주도권: 주요 오브젝트 ${objSecured}/${objTotal} 확보(${objSecureRate}%) · 오브젝트 직전 데스 ${impact.totalPreObjDeaths}회 억제.`
    );
    rootCauseLines.push(
      `③ 교전 실속: 팀 킬 직결 유효 딜 ${impact.effectiveDamageRatio}% · 가치 있는 데스 ${impact.valueDeathRate}% (고립사 ${impact.totalIsolatedDeaths}회 억제).`
    );
  } else {
    if (match.throwPoint) {
      rootCauseLines.push(
        `① 치명적 분기점: ${peakLeadMinute}분 최대 +${peakLeadGold.toLocaleString()}G까지 앞섰으나 ${match.throwPoint.summary}으로 흐름을 넘겨줬습니다.`
      );
    } else {
      rootCauseLines.push(
        `① 초반 라인전: 15분 팀 골드 ${formatSigned(match.goldDiff15)}G — ${weakSideSummary}.`
      );
    }
    rootCauseLines.push(
      `② 데스 손실: 단독 고립사 ${impact.totalIsolatedDeaths}회 · 오브젝트 45초 전 데스 ${impact.totalPreObjDeaths}회가 상대 스노우볼을 열었습니다.`
    );
    rootCauseLines.push(
      objNumAdvRate !== null
        ? `③ 오브젝트 열세: 주요 오브젝트 확보 ${objSecured}/${objTotal}(${objSecureRate}%) · 합류 인원 우세 ${objNumAdvRate}%에 그쳤습니다.`
        : `③ 오브젝트 열세: 주요 오브젝트 확보 ${objSecured}/${objTotal}(${objSecureRate}%)에 그쳤습니다.`
    );
  }

  // 5-Player Honest 1-Line Did Well + 1-Line Must Fix Coaching
  const playerCoachings: LatestMatchPlayerCoaching[] = match.players.map((p) => {
    const objDmg = p.damageDealtToObjectives ?? 0;
    const turDmg = p.damageDealtToTurrets ?? 0;
    const ccSec = p.timeCCingOthers ?? 0;
    const cspm = p.cspm ?? 0;
    const effDmg = p.effectiveDamageRatio ?? 52;
    const valD = p.valueDeaths ?? 0;
    const surv = p.teamfightSurvivalRate ?? 55;

    // 1-Line Did Well
    let didWell = '';
    if (p.goldDiff15 >= 500) {
      didWell = `15분 맞라이너 대비 ${formatSigned(p.goldDiff15)}G · CS ${formatSigned(p.csDiff15)} 우위로 초반 강사이드를 열어줌.`;
    } else if (p.role === 'JUG' && objDmg >= 15000) {
      didWell = `오브젝트 딜 ${objDmg.toLocaleString()} · KP ${p.killParticipation}%로 오브젝트와 교전 중심을 잘 잡음.`;
    } else if (p.role === 'SUP' && (p.vspm >= 1.8 || ccSec >= 35)) {
      didWell = `VSPM ${p.vspm.toFixed(2)} · CC ${ccSec}초 · KP ${p.killParticipation}%로 팀 시야와 교전 각을 만듦.`;
    } else if (effDmg >= 55 || p.damagePerGoldRatio >= 1.15) {
      didWell = `킬 직결 유효 딜 ${effDmg}% · 딜 효율 ${p.damagePerGoldRatio}x로 거품 없는 교전 화력을 발휘함.`;
    } else if (valD >= 2 && p.deaths > 0 && valD / p.deaths >= 0.45) {
      didWell = `전체 ${p.deaths}데스 중 ${valD}회가 아군 이득으로 이어진 가치 있는 어그로·교환 기여.`;
    } else if (p.isolatedDeaths === 0 && p.preObjectiveDeaths === 0) {
      didWell = `단독 고립사·오브젝트 직전 데스 0회로 기본 포지셔닝 안정감을 지킴.`;
    } else if (turDmg >= 4000) {
      didWell = `포탑 딜 ${turDmg.toLocaleString()}로 오브젝트·철거 압박에 실질적으로 기여함.`;
    } else {
      didWell = `KP ${p.killParticipation}% · ${p.kills}/${p.deaths}/${p.assists}로 팀 교전에 꾸준히 합류함.`;
    }

    // 1-Line Must Fix (strictly aligned to 2-layer duties & 4 Win Pillars — NO noise metrics)
    let mustFix = '';
    if (p.preObjectiveDeaths >= 1) {
      mustFix = `오브젝트 직전 사망 ${p.preObjectiveDeaths}회 — 용·바론 1분 전 단독 시야 체크·전진 금지.`;
    } else if (p.isolatedDeaths >= 2) {
      mustFix = `단독 고립사 ${p.isolatedDeaths}회 — 상대 미아 시 사이드 1웨이브 욕심 버리고 후퇴 필요.`;
    } else if (p.goldDiff15 <= -600) {
      mustFix = `15분 ${formatSigned(p.goldDiff15)}G(CS ${formatSigned(p.csDiff15)}) 열세 — 초반 무리한 딜교환 줄이고 경험치·CS 방어 우선.`;
    } else if (p.role === 'ADC' && (p.deaths >= 6 || surv < 50)) {
      mustFix = `원딜 한타 생존율 ${surv}% (${p.deaths}데스) — 상대 진입기 빠진 뒤 딜 포지션 잡기 필수.`;
    } else if (p.role === 'SUP' && p.vspm < 1.35) {
      mustFix = `서폿 VSPM ${p.vspm.toFixed(2)} 저조 (기본 의무 ≥ 1.80) — 서폿 퀘스트 후 렌즈 전환과 오브젝트 주변 와드 제거 강화.`;
    } else if (p.role !== 'SUP' && cspm > 0 && cspm < 5.8) {
      mustFix = `분당 CS ${cspm} 저조 — 중반 의미 없는 대치 줄이고 사이드·미드 웨이브 수급 유지 필요.`;
    } else if (surv < 50) {
      mustFix = `한타 생존율 ${surv}% 저조 — 무리한 선진입·잔존 추격을 줄여 교전 후 오브젝트 전환 인원 확보.`;
    } else if (p.killParticipation < 45) {
      mustFix = `킬 관여율 ${p.killParticipation}%로 저조 — 강사이드·오브젝트 턴 합류 타이밍 15초 앞당기기.`;
    } else {
      mustFix = `큰 실수는 없었으나 다음 판 유효 딜(${effDmg}%)·포탑 철거(${turDmg.toLocaleString()}) 전환을 한 단계 끌어올릴 여지 있음.`;
    }

    return {
      memberKey: p.memberKey,
      displayName: p.displayName,
      role: p.role,
      championName: p.championName,
      kills: p.kills,
      deaths: p.deaths,
      assists: p.assists,
      goldDiff15: p.goldDiff15,
      csDiff15: p.csDiff15,
      cspm,
      effectiveDamageRatio: effDmg,
      valueDeaths: valD,
      totalDeaths: p.totalDeaths,
      damageDealtToObjectives: objDmg,
      damageDealtToTurrets: turDmg,
      timeCCingOthers: ccSec,
      teamfightSurvivalRate: surv,
      didWell,
      mustFix,
    };
  });

  // Single Next-Game Promise directly derived from THIS match's 4-Pillar evaluation
  const fourPillars = evaluateMatchFourPillars(match);
  const failedPillar =
    fourPillars.pillars.find((p) => p.status === 'fail') ||
    fourPillars.pillars.find((p) => p.status === 'warn') ||
    null;

  let nextGamePromise: LatestMatchReport['nextGamePromise'];
  if (failedPillar?.id === 'risk' || match.throwPoint) {
    nextGamePromise = {
      timingTag: '③ 리스크 관리 · 오브젝트 1분 전',
      title: '오브젝트 1분 전 단독 시야 체크 금지 · 팀 직전 데스 4회 이하 억제',
      voiceScript:
        '“용/바론 1분 전이다! 아무도 혼자 부시·사이드 나가지 말고 5명 같이 동선 묶어 움직이자!”',
      whyNow: `이 경기 ③ 리스크 관리 기둥 미달 (오브젝트 직전 데스 ${impact.totalPreObjDeaths}회${match.throwPoint ? ` · ${match.throwPoint.minute}분 역전 분기` : ''}).`,
      currentValue: `직전 데스 ${impact.totalPreObjDeaths}회`,
      goalValue: '다음 판 팀 합산 ≤ 4회',
      metricKey: 'fatal_deaths',
      difficulty: 'easy',
    };
  } else if (failedPillar?.id === 'objective') {
    nextGamePromise = {
      timingTag: '② 오브젝트 설계 · 40~60초 전',
      title: '오브젝트 50초 전 웨이브 정리 후 수적 우세 선합류 (인원 열세 시 교환)',
      voiceScript:
        '“오브젝트 50초 남았어! 라인 먼저 밀고 상대보다 먼저 4명 모여서 인원 우세 잡고 시작하자!”',
      whyNow: `이 경기 ② 오브젝트 설계 기둥 미달 (${failedPillar.primaryValueDisplay} · ${failedPillar.secondaryDetail}).`,
      currentValue: failedPillar.secondaryDetail,
      goalValue: '합류 인원 우세(아군 ≥ 상대) · 확보율 ≥ 50%',
      metricKey: 'early_skirmish_join',
      difficulty: 'easy',
    };
  } else if (failedPillar?.id === 'combat') {
    nextGamePromise = {
      timingTag: '④ 전투 · 마무리 (12분+ 한타)',
      title: '한타 생존율 60%+ 유지 및 교전 승리 직후 포탑·바론 즉시 전환',
      voiceScript:
        '“무리하게 1명 더 쫓지 말고 살아서 나와! 바로 미드 포탑·오브젝트로 돌리자!”',
      whyNow: `이 경기 ④ 전투·마무리 기둥 미달 (${failedPillar.primaryValueDisplay} · ${failedPillar.secondaryDetail}).`,
      currentValue: `생존율 ${failedPillar.primaryValueDisplay}`,
      goalValue: '팀 한타 생존율 ≥ 60%',
      metricKey: 'gold_efficiency_kp',
      difficulty: 'medium',
    };
  } else if (failedPillar?.id === 'early') {
    nextGamePromise = {
      timingTag: '① 초반 기반 · 0~14분',
      title: '14분 전 팀 데스 10회 이하 억제 · 불리한 라인 경험치/CS 손실 최소화',
      voiceScript:
        '“무리한 킬각 잡지 말고 14분까지 안 터지게 버티자! 유리한 강사이드 턴만 확실히 굴려!”',
      whyNow: `이 경기 ① 초반 기반 기둥 미달 (15분 ${formatSigned(match.goldDiff15)}G · ${failedPillar.secondaryDetail}).`,
      currentValue: `15분 ${formatSigned(match.goldDiff15)}G`,
      goalValue: '15분 ≥ 0G · 14분 전 데스 ≤ 10',
      metricKey: 'lane_diff_15',
      difficulty: 'medium',
    };
  } else {
    nextGamePromise = {
      timingTag: '4대 기둥 4/4 충족 · 패턴 고정',
      title: '초반 기반 → 50초 전 선합류 → 한타 생존 60%+ 팀 승리 루틴 유지',
      voiceScript:
        '“방금 판 템포 그대로 가자! 오브젝트 50초 전 선합류랑 한타 생존 후 포탑 전환 유지!”',
      whyNow: `이 경기 4대 기둥 ${fourPillars.passCount}/4 충족 — 이상적인 승리 패턴을 다음 판에도 재현하세요.`,
      currentValue: `4대 기둥 ${fourPillars.passCount}/4 충족`,
      goalValue: '연속 3/4 이상 충족 유지',
      metricKey: 'early_skirmish_join',
      difficulty: 'easy',
    };
  }

  return {
    match,
    verdictHeadline,
    rootCauseLines,
    turningPointMinute,
    turningPointLabel,
    peakLeadGold,
    peakLeadMinute,
    laneRows,
    strongSideSummary,
    weakSideSummary,
    playerCoachings,
    nextGamePromise,
  };
}





