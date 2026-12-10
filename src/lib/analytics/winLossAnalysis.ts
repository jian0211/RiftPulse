import type {
  AnalyzedMatch,
  WinLossCommonAnalysis,
  WinLossMetricCompareRow,
  WinLossPatternItem,
} from '../../types/analytics.ts';
import { formatSigned } from './formatters.ts';

function summarizeMatchSubset(list: AnalyzedMatch[]) {
  const n = list.length;
  if (n === 0) {
    return {
      n: 0,
      avgGold15: 0,
      avgCw: 0,
      objVisionRate: 0,
      objSecureRate: 0,
      avgObjWards: 0,
      avgIso: 0,
      avgPreObj: 0,
      skirmishWr: 0,
      avgSkJoin: 0,
      avgHoard: 0,
      throwCount: 0,
      topDeathZone: '-',
      topPreObjVictims: '-',
      topIsoVictims: '-',
    };
  }

  let gold15Sum = 0;
  let cwSum = 0;
  let objTotal = 0;
  let objPrep = 0;
  let objSecured = 0;
  let objWards = 0;
  let isoSum = 0;
  let preObjSum = 0;
  let skTotal = 0;
  let skWins = 0;
  let skAllies = 0;
  let hoardSum = 0;
  let throwCount = 0;

  const zoneCounts = new Map<string, number>();
  const preObjByPlayer = new Map<string, number>();
  const isoByPlayer = new Map<string, number>();

  for (const m of list) {
    gold15Sum += m.goldDiff15;
    if (m.throwPoint) throwCount += 1;
    for (const p of m.players) {
      cwSum += p.controlWardsBought;
      isoSum += p.isolatedDeaths;
      preObjSum += p.preObjectiveDeaths;
      hoardSum += p.goldHoardMinutes;
      if (p.preObjectiveDeaths > 0) {
        preObjByPlayer.set(
          p.displayName,
          (preObjByPlayer.get(p.displayName) || 0) + p.preObjectiveDeaths
        );
      }
      if (p.isolatedDeaths > 0) {
        isoByPlayer.set(
          p.displayName,
          (isoByPlayer.get(p.displayName) || 0) + p.isolatedDeaths
        );
      }
    }
    for (const w of m.objectiveWindows) {
      objTotal += 1;
      if (w.allyWardsPlaced60s >= 2 || w.allyWardsCleared60s >= 2) objPrep += 1;
      if (w.securedByUs) objSecured += 1;
      objWards += w.allyWardsPlaced60s;
    }
    for (const sk of m.earlySkirmishes) {
      skTotal += 1;
      if (sk.wonSkirmish) skWins += 1;
      skAllies += sk.allyParticipants;
    }
    for (const d of m.deathEvents) {
      if (d.isIsolated || d.nearObjective) {
        zoneCounts.set(d.zoneLabel, (zoneCounts.get(d.zoneLabel) || 0) + 1);
      }
    }
  }

  const topDeathZone =
    Array.from(zoneCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    '강가 · 오브젝트 주변';
  const formatTopNames = (map: Map<string, number>) => {
    const sorted = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2);
    if (sorted.length === 0) return '-';
    return sorted.map(([name, cnt]) => `${name} ${cnt}회`).join(', ');
  };

  return {
    n,
    avgGold15: Math.round(gold15Sum / n),
    avgCw: Number((cwSum / n).toFixed(1)),
    objVisionRate: objTotal > 0 ? Math.round((objPrep / objTotal) * 100) : 0,
    objSecureRate: objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : 0,
    avgObjWards: objTotal > 0 ? Number((objWards / objTotal).toFixed(1)) : 0,
    avgIso: Number((isoSum / n).toFixed(1)),
    avgPreObj: Number((preObjSum / n).toFixed(1)),
    skirmishWr: skTotal > 0 ? Math.round((skWins / skTotal) * 100) : 0,
    avgSkJoin: skTotal > 0 ? Number((skAllies / skTotal).toFixed(1)) : 0,
    avgHoard: Number((hoardSum / n).toFixed(1)),
    throwCount,
    topDeathZone,
    topPreObjVictims: formatTopNames(preObjByPlayer),
    topIsoVictims: formatTopNames(isoByPlayer),
  };
}

export function computeWinLossCommonAnalysis(
  matches: AnalyzedMatch[]
): WinLossCommonAnalysis {
  const winMatches = matches.filter((m) => m.win);
  const lossMatches = matches.filter((m) => !m.win);

  const w = summarizeMatchSubset(winMatches);
  const l = summarizeMatchSubset(lossMatches);

  const hasW = w.n > 0;
  const hasL = l.n > 0;

  const metricComparisons: WinLossMetricCompareRow[] = [
    {
      label: '15분 팀 골드 격차',
      winValue: hasW ? `${formatSigned(w.avgGold15)}G` : '-',
      lossValue: hasL ? `${formatSigned(l.avgGold15)}G` : '-',
      deltaNote:
        hasW && hasL ? `격차 ${formatSigned(w.avgGold15 - l.avgGold15)}G` : '-',
    },
    {
      label: '오브젝트 60초 전 시야 선점',
      winValue: hasW ? `${w.objVisionRate}%` : '-',
      lossValue: hasL ? `${l.objVisionRate}%` : '-',
      deltaNote:
        hasW && hasL ? `격차 ${formatSigned(w.objVisionRate - l.objVisionRate)}%p` : '-',
    },
    {
      label: '경기당 오브젝트 직전 데스',
      winValue: hasW ? `${w.avgPreObj}회` : '-',
      lossValue: hasL ? `${l.avgPreObj}회` : '-',
      deltaNote:
        hasW && hasL
          ? `패배 시 +${Number((l.avgPreObj - w.avgPreObj).toFixed(1))}회`
          : '-',
    },
    {
      label: '경기당 단독 고립사',
      winValue: hasW ? `${w.avgIso}회` : '-',
      lossValue: hasL ? `${l.avgIso}회` : '-',
      deltaNote:
        hasW && hasL
          ? `패배 시 +${Number((l.avgIso - w.avgIso).toFixed(1))}회`
          : '-',
    },
    {
      label: '경기당 팀 제어와드',
      winValue: hasW ? `${w.avgCw}개` : '-',
      lossValue: hasL ? `${l.avgCw}개` : '-',
      deltaNote:
        hasW && hasL
          ? `승리 시 +${Number((w.avgCw - l.avgCw).toFixed(1))}개`
          : '-',
    },
    {
      label: '15분 전 소규모 교전 승률',
      winValue: hasW ? `${w.skirmishWr}%` : '-',
      lossValue: hasL ? `${l.skirmishWr}%` : '-',
      deltaNote:
        hasW && hasL
          ? `합류 ${w.avgSkJoin}명 vs ${l.avgSkJoin}명`
          : '-',
    },
  ];

  const winCommonPatterns: WinLossPatternItem[] = [];
  const lossCommonPatterns: WinLossPatternItem[] = [];

  if (hasW) {
    // 1. Objective pre-vision dominance in wins
    const wObjGoodGames = winMatches.filter((m) => {
      const tot = m.objectiveWindows.length;
      if (tot === 0) return false;
      const prep = m.objectiveWindows.filter(
        (x) => x.allyWardsPlaced60s >= 2 || x.allyWardsCleared60s >= 2
      ).length;
      return prep / tot >= 0.7;
    }).length;
    if (wObjGoodGames > 0) {
      const pct = Math.round((wObjGoodGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_obj_vision',
        category: '오브젝트 시야 선점',
        headline: '오브젝트 60초 전 시야를 먼저 잡고 용·바론을 독식함',
        winAvg: `시야 선점 ${w.objVisionRate}% · 확보 ${w.objSecureRate}%`,
        lossAvg: hasL
          ? `시야 선점 ${l.objVisionRate}% · 확보 ${l.objSecureRate}%`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wObjGoodGames}경기 공통 (${pct}%)`,
        detail: `승리한 판에서는 오브젝트 직전 평균 와드 ${w.avgObjWards}개를 먼저 깔아 한타 구도를 유리하게 열었습니다.`,
        gapScore: pct + Math.max(0, w.objVisionRate - l.objVisionRate),
      });
    }

    // 2. Early skirmish faster join & win rate in wins
    const wSkGoodGames = winMatches.filter((m) => {
      if (m.earlySkirmishes.length === 0) return false;
      const sw = m.earlySkirmishes.filter((s) => s.wonSkirmish).length;
      return sw / m.earlySkirmishes.length >= 0.6;
    }).length;
    if (wSkGoodGames > 0) {
      const pct = Math.round((wSkGoodGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_early_skirmish',
        category: '초반 교전 합류',
        headline: '15분 전 소규모 교전에서 먼저 합류해 수적 우위를 점함',
        winAvg: `승률 ${w.skirmishWr}% · 평균 ${w.avgSkJoin}명 합류`,
        lossAvg: hasL
          ? `승률 ${l.skirmishWr}% · 평균 ${l.avgSkJoin}명 합류`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wSkGoodGames}경기 공통 (${pct}%)`,
        detail: `초반 강가·유충 교전에 3명 이상 빠르게 붙어 초반 주도권과 오브젝트를 함께 챙겼습니다.`,
        gapScore: pct + Math.max(0, w.skirmishWr - l.skirmishWr),
      });
    }

    // 3. Clean positioning (0 pre-objective fatal deaths) in wins
    const wCleanPosGames = winMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.preObjectiveDeaths, 0) === 0
    ).length;
    if (wCleanPosGames > 0) {
      const pct = Math.round((wCleanPosGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_zero_pre_obj',
        category: '생존 · 턴 관리',
        headline: '오브젝트 45초 전 치명적 데스 없이 5인 합류 구도를 유지함',
        winAvg: `직전 데스 ${w.avgPreObj}회 · 고립사 ${w.avgIso}회`,
        lossAvg: hasL
          ? `직전 데스 ${l.avgPreObj}회 · 고립사 ${l.avgIso}회`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wCleanPosGames}경기 공통 (${pct}%)`,
        detail: `중요한 오브젝트 타이밍에 아무도 먼저 잘리지 않아 수적 열세 없이 한타를 설계했습니다.`,
        gapScore: pct + Math.max(0, (l.avgPreObj - w.avgPreObj) * 20),
      });
    }

    // 4. Strong 15m lead & zero throw snowball in wins
    const wLeadCleanGames = winMatches.filter(
      (m) => m.goldDiff15 >= 1000 && !m.throwPoint
    ).length;
    if (wLeadCleanGames > 0) {
      const pct = Math.round((wLeadCleanGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_clean_snowball',
        category: '라인전 · 굳히기',
        headline: '15분 골드 리드를 잡은 뒤 무리하지 않고 끝까지 굳힘',
        winAvg: `15분 ${formatSigned(w.avgGold15)}G · 급락 ${w.throwCount}회`,
        lossAvg: hasL
          ? `15분 ${formatSigned(l.avgGold15)}G · 급락 ${l.throwCount}회`
          : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wLeadCleanGames}경기 공통 (${pct}%)`,
        detail: `15분 시점 우위를 확보한 판에서는 무리한 선진입 없이 제어와드(${w.avgCw}개)로 시야를 조이며 마무리했습니다.`,
        gapScore: pct + (hasL ? Math.max(0, (w.avgGold15 - l.avgGold15) / 40) : 20),
      });
    }

    // 5. Consistent control ward investment in wins
    const wCwGames = winMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.controlWardsBought, 0) >= 12
    ).length;
    if (wCwGames > 0) {
      const pct = Math.round((wCwGames / w.n) * 100);
      winCommonPatterns.push({
        key: 'win_control_wards',
        category: '팀 시야 투자',
        headline: '팀원 전체가 제어와드를 꾸준히 투자해 맵 장악력을 유지함',
        winAvg: `경기당 ${w.avgCw}개 구매`,
        lossAvg: hasL ? `경기당 ${l.avgCw}개 구매` : '패배 데이터 없음',
        frequencyLabel: `승리 ${w.n}경기 중 ${wCwGames}경기 공통 (${pct}%)`,
        detail: `승리 경기에서는 서폿뿐 아니라 라이너·정글도 제어와드에 동참해 상대 기습을 원천 차단했습니다.`,
        gapScore: pct + Math.max(0, (w.avgCw - l.avgCw) * 8),
      });
    }
  }

  if (hasL) {
    // 1. Pre-objective fatal deaths repeated in losses
    const lPreObjGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.preObjectiveDeaths, 0) >= 2
    ).length;
    if (lPreObjGames > 0) {
      const pct = Math.round((lPreObjGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_pre_obj_deaths',
        category: '치명적 데스 반복',
        headline: '오브젝트 45초 전 먼저 잘리며 한타·오브젝트를 연쇄 헌납함',
        winAvg: hasW ? `경기당 ${w.avgPreObj}회` : '승리 데이터 없음',
        lossAvg: `경기당 ${l.avgPreObj}회`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lPreObjGames}경기 반복 (${pct}%)`,
        detail: `패배 경기 주요 피격: ${l.topPreObjVictims}. 오브젝트 1분 전 합류 콜만 지켜도 가장 크게 줄일 수 있는 실수입니다.`,
        gapScore: pct + Math.max(0, (l.avgPreObj - w.avgPreObj) * 25),
      });
    }

    // 2. Objective 60s pre-vision deficit repeated in losses
    const lObjPoorGames = lossMatches.filter((m) => {
      const tot = m.objectiveWindows.length;
      if (tot === 0) return false;
      const prep = m.objectiveWindows.filter(
        (x) => x.allyWardsPlaced60s >= 2 || x.allyWardsCleared60s >= 2
      ).length;
      return prep / tot <= 0.5;
    }).length;
    if (lObjPoorGames > 0) {
      const pct = Math.round((lObjPoorGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_obj_vision',
        category: '오브젝트 시야 실수',
        headline: '오브젝트 60초 전 시야를 먼저 못 잡아 어두운 강가에 후진입함',
        winAvg: hasW
          ? `선점 ${w.objVisionRate}% · 와드 ${w.avgObjWards}개`
          : '승리 데이터 없음',
        lossAvg: `선점 ${l.objVisionRate}% · 와드 ${l.avgObjWards}개`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lObjPoorGames}경기 반복 (${pct}%)`,
        detail: `패배한 판의 오브젝트 확보율은 ${l.objSecureRate}%에 그쳤습니다. 오브젝트 75초 전 정글·서폿 동시 귀환이 핵심입니다.`,
        gapScore: pct + Math.max(0, w.objVisionRate - l.objVisionRate),
      });
    }

    // 3. Isolated deaths clustering in vulnerable zones
    const lIsoGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.isolatedDeaths, 0) >= 5
    ).length;
    if (lIsoGames > 0) {
      const pct = Math.round((lIsoGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_isolated_deaths',
        category: '고립사 패턴',
        headline: `${l.topDeathZone} 주변에서 아군 이탈 단독 고립사가 반복됨`,
        winAvg: hasW ? `경기당 ${w.avgIso}회` : '승리 데이터 없음',
        lossAvg: `경기당 ${l.avgIso}회`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lIsoGames}경기 반복 (${pct}%)`,
        detail: `패배 경기 고립사 최다: ${l.topIsoVictims}. 상대 시야가 사라졌을 때 사이드 1웨이브 욕심을 줄여야 합니다.`,
        gapScore: pct + Math.max(0, (l.avgIso - w.avgIso) * 12),
      });
    }

    // 4. Mid-game Throw Point (losing won leads)
    if (l.throwCount > 0) {
      const pct = Math.round((l.throwCount / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_throw_point',
        category: '중반 역전패 분기',
        headline: '초반에 유리하던 경기를 중반 한 번의 무리한 교전으로 뒤집힘',
        winAvg: hasW ? `급락 분기 ${w.throwCount}회` : '승리 데이터 없음',
        lossAvg: `급락 분기 ${l.throwCount}회`,
        frequencyLabel: `패배 ${l.n}경기 중 ${l.throwCount}경기 반복 (${pct}%)`,
        detail: `패배 경기 평균 15분 골드가 ${formatSigned(l.avgGold15)}G인데도 중반 바론·용 앞 무리한 진입으로 리드를 내줬습니다.`,
        gapScore: pct + 45,
      });
    }

    // 5. Low control ward purchase in losses
    const lLowCwGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.controlWardsBought, 0) <= 9
    ).length;
    if (lLowCwGames > 0) {
      const pct = Math.round((lLowCwGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_control_wards',
        category: '시야 투자 부족',
        headline: '패배한 판에서 팀 전체 제어와드 구매량이 절반 수준으로 급감함',
        winAvg: hasW ? `경기당 ${w.avgCw}개` : '승리 데이터 없음',
        lossAvg: `경기당 ${l.avgCw}개`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lLowCwGames}경기 반복 (${pct}%)`,
        detail: `불리해질수록 제어와드를 안 사는 악순환이 시야 암흑과 연쇄 고립사로 이어졌습니다.`,
        gapScore: pct + Math.max(0, (w.avgCw - l.avgCw) * 10),
      });
    }

    // 6. Early skirmish join deficit in losses
    const lSkLossGames = lossMatches.filter((m) => {
      if (m.earlySkirmishes.length === 0) return false;
      const sw = m.earlySkirmishes.filter((s) => s.wonSkirmish).length;
      return sw / m.earlySkirmishes.length <= 0.4;
    }).length;
    if (lSkLossGames > 0) {
      const pct = Math.round((lSkLossGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_early_skirmish',
        category: '초반 교전 열세',
        headline: '15분 전 소규모 교전에서 합류 인원이 밀리며 초반 흐름을 넘겨줌',
        winAvg: hasW
          ? `승률 ${w.skirmishWr}% (${w.avgSkJoin}명 합류)`
          : '승리 데이터 없음',
        lossAvg: `승률 ${l.skirmishWr}% (${l.avgSkJoin}명 합류)`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lSkLossGames}경기 반복 (${pct}%)`,
        detail: `라인 주도권이 없는 상태에서 정글·서폿이 먼저 강가 교전을 열며 수적 열세(2 vs 3)가 반복됐습니다.`,
        gapScore: pct + Math.max(0, w.skirmishWr - l.skirmishWr),
      });
    }

    // 7. Gold hoarding increase in losses
    const lHoardGames = lossMatches.filter(
      (m) => m.players.reduce((s, p) => s + p.goldHoardMinutes, 0) >= 12
    ).length;
    if (lHoardGames > 0) {
      const pct = Math.round((lHoardGames / l.n) * 100);
      lossCommonPatterns.push({
        key: 'loss_gold_hoard',
        category: '귀환 지연(골드 묵히기)',
        headline: '1,300G+를 들고 귀환을 미루다 아이템 차이로 한타에서 밀림',
        winAvg: hasW ? `팀 합산 ${w.avgHoard}분` : '승리 데이터 없음',
        lossAvg: `팀 합산 ${l.avgHoard}분`,
        frequencyLabel: `패배 ${l.n}경기 중 ${lHoardGames}경기 반복 (${pct}%)`,
        detail: `패배한 판에서 골드 묵히기가 크게 증가했습니다. 큰 교전·오브젝트 1분 전에는 무조건 귀환해 골드를 소비하세요.`,
        gapScore: pct + Math.max(0, (l.avgHoard - w.avgHoard) * 5),
      });
    }
  }

  return {
    winCount: w.n,
    lossCount: l.n,
    winCommonPatterns: winCommonPatterns
      .sort((a, b) => b.gapScore - a.gapScore)
      .slice(0, 4),
    lossCommonPatterns: lossCommonPatterns
      .sort((a, b) => b.gapScore - a.gapScore)
      .slice(0, 4),
    metricComparisons,
  };
}

