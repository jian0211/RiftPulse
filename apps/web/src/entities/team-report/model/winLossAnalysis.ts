import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  AnalyzedMatch,
  WinLossCommonAnalysis,
  WinLossMetricCompareRow,
  WinLossPatternItem,
} from '../../../shared/model/index.ts';
import { type MatchSubsetSummary, summarizeMatchSubset } from './winLossSubset.ts';

function fmtNumAdv(v: number | null): string {
  return v === null ? '-' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}명`;
}

function ifPresent(has: boolean, value: string): string {
  return has ? value : '-';
}

function getAverageObjNumDiff(m: AnalyzedMatch): number | null {
  const objs = m.objectiveWindows.filter(
    (x) => typeof x.allyNearCount === 'number' && typeof x.enemyNearCount === 'number'
  );
  if (objs.length === 0) return null;
  const totalDiff = objs.reduce(
    (s, x) => s + ((x.allyNearCount || 0) - (x.enemyNearCount || 0)),
    0
  );
  return totalDiff / objs.length;
}

function getAverageTfSurvival(m: AnalyzedMatch): number | null {
  const vals = m.players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  if (vals.length === 0) return null;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

function buildMetricComparisons(
  w: MatchSubsetSummary,
  l: MatchSubsetSummary
): WinLossMetricCompareRow[] {
  const hasW = w.n > 0;
  const hasL = l.n > 0;
  const hasBoth = hasW && hasL;
  const preObjDiff = l.avgPreObj - w.avgPreObj;
  const objNumDelta =
    hasBoth && w.avgObjNumAdv !== null && l.avgObjNumAdv !== null
      ? `격차 ${formatSigned(Number((w.avgObjNumAdv - l.avgObjNumAdv).toFixed(2)), 2)}명`
      : '-';

  return [
    {
      label: '① 15분 팀 골드 격차',
      winValue: ifPresent(hasW, `${formatSigned(w.avgGold15)}G`),
      lossValue: ifPresent(hasL, `${formatSigned(l.avgGold15)}G`),
      deltaNote: ifPresent(hasBoth, `격차 ${formatSigned(w.avgGold15 - l.avgGold15)}G`),
    },
    {
      label: '② 오브젝트 합류 인원 우세',
      winValue: ifPresent(hasW, `${fmtNumAdv(w.avgObjNumAdv)} (확보 ${w.objSecureRate}%)`),
      lossValue: ifPresent(hasL, `${fmtNumAdv(l.avgObjNumAdv)} (확보 ${l.objSecureRate}%)`),
      deltaNote: objNumDelta,
    },
    {
      label: '③ 오브젝트 직전 데스',
      winValue: ifPresent(hasW, `${w.avgPreObj}회`),
      lossValue: ifPresent(hasL, `${l.avgPreObj}회`),
      deltaNote: ifPresent(
        hasBoth,
        `패배 시 ${preObjDiff >= 0 ? '+' : ''}${Number(preObjDiff.toFixed(1))}회`
      ),
    },
    {
      label: '③ 손해 데스 · 고립사',
      winValue: ifPresent(hasW, `손해 ${w.avgCostly} · 고립 ${w.avgIso}회`),
      lossValue: ifPresent(hasL, `손해 ${l.avgCostly} · 고립 ${l.avgIso}회`),
      deltaNote: ifPresent(hasBoth, `패배 시 고립 +${Number((l.avgIso - w.avgIso).toFixed(1))}회`),
    },
    {
      label: '④ 팀 한타 생존율',
      winValue: ifPresent(hasW, `${w.avgTfSurvival}%`),
      lossValue: ifPresent(hasL, `${l.avgTfSurvival}%`),
      deltaNote: ifPresent(hasBoth, `격차 ${formatSigned(w.avgTfSurvival - l.avgTfSurvival)}%p`),
    },
    {
      label: '④ 킬 직결 유효 딜',
      winValue: ifPresent(hasW, `${w.avgEffDmg}%`),
      lossValue: ifPresent(hasL, `${l.avgEffDmg}%`),
      deltaNote: ifPresent(hasBoth, `격차 ${formatSigned(w.avgEffDmg - l.avgEffDmg)}%p`),
    },
  ];
}

function buildWinCommonPatterns(
  winMatches: AnalyzedMatch[],
  w: MatchSubsetSummary,
  l: MatchSubsetSummary
): WinLossPatternItem[] {
  if (w.n === 0) return [];
  const hasL = l.n > 0;
  const patterns: WinLossPatternItem[] = [];

  const wObjNumGames = winMatches.filter((m) => {
    const diff = getAverageObjNumDiff(m);
    return diff !== null && diff >= 0;
  }).length;
  if (wObjNumGames > 0) {
    const pct = Math.round((wObjNumGames / w.n) * 100);
    patterns.push({
      key: 'win_obj_num_adv',
      category: '② 오브젝트 합류 우세',
      headline: '오브젝트 싸움 전 먼저 인원을 모아 수적 우세 조건으로 확보함',
      winAvg: `인원차 ${fmtNumAdv(w.avgObjNumAdv)} · 확보 ${w.objSecureRate}%`,
      lossAvg: hasL
        ? `인원차 ${fmtNumAdv(l.avgObjNumAdv)} · 확보 ${l.objSecureRate}%`
        : '패배 데이터 없음',
      frequencyLabel: `승리 ${w.n}경기 중 ${wObjNumGames}경기 공통 (${pct}%)`,
      detail:
        '승리한 판에서는 용·유충·바론 생성 전 아군이 먼저 합류해 수적 우위에서 교전을 열었습니다.',
      gapScore: pct + Math.max(0, w.objSecureRate - l.objSecureRate),
    });
  }

  const wSurvGames = winMatches.filter((m) => {
    const avg = getAverageTfSurvival(m);
    return avg !== null && avg >= 60;
  }).length;
  if (wSurvGames > 0) {
    const pct = Math.round((wSurvGames / w.n) * 100);
    patterns.push({
      key: 'win_tf_survival',
      category: '④ 한타 생존 · 마무리',
      headline: '한타 생존율 60% 이상을 지켜내며 포탑·오브젝트 철거로 연결함',
      winAvg: `생존율 ${w.avgTfSurvival}% · 유효 딜 ${w.avgEffDmg}%`,
      lossAvg: hasL ? `생존율 ${l.avgTfSurvival}% · 유효 딜 ${l.avgEffDmg}%` : '패배 데이터 없음',
      frequencyLabel: `승리 ${w.n}경기 중 ${wSurvGames}경기 공통 (${pct}%)`,
      detail:
        '교전 승리 후 아군이 살아남아 포탑과 바론으로 게임을 닫는 패턴이 확실히 나타났습니다.',
      gapScore: pct + Math.max(0, w.avgTfSurvival - l.avgTfSurvival),
    });
  }

  const wCleanRiskGames = winMatches.filter(
    (m) => m.players.reduce((s, p) => s + p.preObjectiveDeaths, 0) <= 4
  ).length;
  if (wCleanRiskGames > 0) {
    const pct = Math.round((wCleanRiskGames / w.n) * 100);
    patterns.push({
      key: 'win_risk_control',
      category: '③ 리스크 관리',
      headline: '오브젝트 직전 데스를 4회 이하로 억제해 5인 합류 구도를 유지함',
      winAvg: `직전 데스 ${w.avgPreObj}회 · 손해 데스 ${w.avgCostly}회`,
      lossAvg: hasL
        ? `직전 데스 ${l.avgPreObj}회 · 손해 데스 ${l.avgCostly}회`
        : '패배 데이터 없음',
      frequencyLabel: `승리 ${w.n}경기 중 ${wCleanRiskGames}경기 공통 (${pct}%)`,
      detail: '중요한 오브젝트 직전 잘림을 막아 수적 열세 없이 한타를 설계했습니다.',
      gapScore: pct + Math.max(0, (l.avgPreObj - w.avgPreObj) * 18),
    });
  }

  const wEarlyGames = winMatches.filter((m) => m.goldDiff15 >= 0).length;
  if (wEarlyGames > 0) {
    const pct = Math.round((wEarlyGames / w.n) * 100);
    patterns.push({
      key: 'win_early_foundation',
      category: '① 초반 기반',
      headline: '15분 골드 0G 이상으로 초반 주도권을 잃지 않고 중반에 진입함',
      winAvg: `15분 ${formatSigned(w.avgGold15)}G · 14분 데스 ${w.avgEarlyDeaths14m}회`,
      lossAvg: hasL
        ? `15분 ${formatSigned(l.avgGold15)}G · 14분 데스 ${l.avgEarlyDeaths14m}회`
        : '패배 데이터 없음',
      frequencyLabel: `승리 ${w.n}경기 중 ${wEarlyGames}경기 공통 (${pct}%)`,
      detail:
        '초반 라인전에서 무너지지 않고 굴릴 힘을 지켜낸 경기에서 압도적인 승률을 기록했습니다.',
      gapScore: pct + (hasL ? Math.max(0, (w.avgGold15 - l.avgGold15) / 45) : 20),
    });
  }

  return patterns.sort((a, b) => b.gapScore - a.gapScore).slice(0, 4);
}

function addSecondaryLossPatterns(
  lossMatches: AnalyzedMatch[],
  w: MatchSubsetSummary,
  l: MatchSubsetSummary,
  patterns: WinLossPatternItem[]
): void {
  const hasW = w.n > 0;
  const lIsoGames = lossMatches.filter(
    (m) => m.players.reduce((s, p) => s + p.isolatedDeaths, 0) >= 5
  ).length;
  if (lIsoGames > 0) {
    const pct = Math.round((lIsoGames / l.n) * 100);
    patterns.push({
      key: 'loss_isolated_deaths',
      category: '③ 고립사 누적',
      headline: `${l.topDeathZone} 주변에서 아군 이탈 단독 고립사가 반복됨`,
      winAvg: hasW ? `경기당 ${w.avgIso}회` : '승리 데이터 없음',
      lossAvg: `경기당 ${l.avgIso}회`,
      frequencyLabel: `패배 ${l.n}경기 중 ${lIsoGames}경기 반복 (${pct}%)`,
      detail: `패배 경기 고립사 최다: ${l.topIsoVictims}. 상대 시야가 사라졌을 때 사이드 1웨이브 욕심을 줄여야 합니다.`,
      gapScore: pct + Math.max(0, (l.avgIso - w.avgIso) * 12),
    });
  }

  if (l.throwCount > 0) {
    const pct = Math.round((l.throwCount / l.n) * 100);
    patterns.push({
      key: 'loss_throw_point',
      category: '중반 역전패 분기',
      headline: '초반에 유리하던 경기를 중반 한 번의 무리한 교전으로 뒤집힘',
      winAvg: hasW ? `급락 분기 ${w.throwCount}회` : '승리 데이터 없음',
      lossAvg: `급락 분기 ${l.throwCount}회`,
      frequencyLabel: `패배 ${l.n}경기 중 ${l.throwCount}경기 반복 (${pct}%)`,
      detail:
        '초반 리드 상태에서 시야 없는 선진입이나 오브젝트 직전 잘림으로 흐름을 넘겨주었습니다.',
      gapScore: pct + 40,
    });
  }
}

function buildLossCommonPatterns(
  lossMatches: AnalyzedMatch[],
  w: MatchSubsetSummary,
  l: MatchSubsetSummary
): WinLossPatternItem[] {
  if (l.n === 0) return [];
  const hasW = w.n > 0;
  const patterns: WinLossPatternItem[] = [];

  const lPreObjGames = lossMatches.filter(
    (m) => m.players.reduce((s, p) => s + p.preObjectiveDeaths, 0) > 4
  ).length;
  if (lPreObjGames > 0) {
    const pct = Math.round((lPreObjGames / l.n) * 100);
    patterns.push({
      key: 'loss_pre_obj_deaths',
      category: '③ 리스크 관리 미달',
      headline: '오브젝트 직전 데스가 5회 이상 누적되며 한타·오브젝트를 연쇄 헌납함',
      winAvg: hasW ? `경기당 ${w.avgPreObj}회` : '승리 데이터 없음',
      lossAvg: `경기당 ${l.avgPreObj}회`,
      frequencyLabel: `패배 ${l.n}경기 중 ${lPreObjGames}경기 반복 (${pct}%)`,
      detail: `패배 경기 주요 피격: ${l.topPreObjVictims}. 오브젝트 1분 전 단독 시야 체크 금지 콜이 최우선입니다.`,
      gapScore: pct + Math.max(0, (l.avgPreObj - w.avgPreObj) * 22),
    });
  }

  const lObjNumLossGames = lossMatches.filter((m) => {
    const diff = getAverageObjNumDiff(m);
    return diff !== null && diff < 0;
  }).length;
  if (lObjNumLossGames > 0) {
    const pct = Math.round((lObjNumLossGames / l.n) * 100);
    patterns.push({
      key: 'loss_obj_num_disadv',
      category: '② 오브젝트 합류 열세',
      headline: '오브젝트 생성 시 합류 인원이 상대보다 부족해 수적 열세 싸움이 반복됨',
      winAvg: hasW
        ? `인원차 ${fmtNumAdv(w.avgObjNumAdv)} · 확보 ${w.objSecureRate}%`
        : '승리 데이터 없음',
      lossAvg: `인원차 ${fmtNumAdv(l.avgObjNumAdv)} · 확보 ${l.objSecureRate}%`,
      frequencyLabel: `패배 ${l.n}경기 중 ${lObjNumLossGames}경기 반복 (${pct}%)`,
      detail:
        '오브젝트 40~60초 전 웨이브 정리 후 먼저 합류하거나, 인원 열세 시 과감히 교환하는 판단이 필요합니다.',
      gapScore: pct + Math.max(0, w.objSecureRate - l.objSecureRate),
    });
  }

  const lLowSurvGames = lossMatches.filter((m) => {
    const avg = getAverageTfSurvival(m);
    return avg !== null && avg < 55;
  }).length;
  if (lLowSurvGames > 0) {
    const pct = Math.round((lLowSurvGames / l.n) * 100);
    patterns.push({
      key: 'loss_tf_survival',
      category: '④ 한타 생존율 하락',
      headline: '팀 한타 생존율이 55% 미만으로 떨어지며 교전 후 오브젝트를 내줌',
      winAvg: hasW ? `생존율 ${w.avgTfSurvival}% · 유효 딜 ${w.avgEffDmg}%` : '승리 데이터 없음',
      lossAvg: `생존율 ${l.avgTfSurvival}% · 유효 딜 ${l.avgEffDmg}%`,
      frequencyLabel: `패배 ${l.n}경기 중 ${lLowSurvGames}경기 반복 (${pct}%)`,
      detail: '무리한 선진입이나 진형 붕괴로 딜러진이 먼저 쓰러져 한타 지속력을 잃었습니다.',
      gapScore: pct + Math.max(0, w.avgTfSurvival - l.avgTfSurvival),
    });
  }

  addSecondaryLossPatterns(lossMatches, w, l, patterns);
  return patterns.sort((a, b) => b.gapScore - a.gapScore).slice(0, 4);
}

export function computeWinLossCommonAnalysis(matches: AnalyzedMatch[]): WinLossCommonAnalysis {
  const winMatches = matches.filter((m) => m.win);
  const lossMatches = matches.filter((m) => !m.win);

  const w = summarizeMatchSubset(winMatches);
  const l = summarizeMatchSubset(lossMatches);

  return {
    winCount: w.n,
    lossCount: l.n,
    winCommonPatterns: buildWinCommonPatterns(winMatches, w, l),
    lossCommonPatterns: buildLossCommonPatterns(lossMatches, w, l),
    metricComparisons: buildMetricComparisons(w, l),
  };
}
