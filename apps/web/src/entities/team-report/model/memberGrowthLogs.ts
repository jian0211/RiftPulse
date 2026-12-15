import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type AnalyzedMatch,
  type MemberRecentMatchLog,
  type MemberWinLossCompareRow,
  type PlayerMatchMetrics,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { getZoneSafetyTip } from './memberGrowthAxes.ts';
import type { MemberWinLossStats } from './memberGrowthWeaknesses.ts';

export interface MemberMatchEntry {
  match: AnalyzedMatch;
  me: PlayerMatchMetrics;
}

function avgOf(
  list: MemberMatchEntry[],
  fn: (x: MemberMatchEntry) => number,
  decimals = 1
): number {
  if (list.length === 0) return 0;
  const val = list.reduce((s, x) => s + fn(x), 0) / list.length;
  return Number(val.toFixed(decimals));
}

function calcKda(list: MemberMatchEntry[]): number {
  if (list.length === 0) return 0;
  const k = list.reduce((s, x) => s + x.me.kills, 0);
  const d = list.reduce((s, x) => s + x.me.deaths, 0);
  const a = list.reduce((s, x) => s + x.me.assists, 0);
  return Number(((k + a) / Math.max(1, d)).toFixed(2));
}

export function computeMemberWinLossStats(
  winEntries: MemberMatchEntry[],
  lossEntries: MemberMatchEntry[]
): MemberWinLossStats {
  return {
    hasW: winEntries.length > 0,
    hasL: lossEntries.length > 0,
    wKda: calcKda(winEntries),
    lKda: calcKda(lossEntries),
    wG15: Math.round(avgOf(winEntries, (x) => x.me.goldDiff15, 0)),
    lG15: Math.round(avgOf(lossEntries, (x) => x.me.goldDiff15, 0)),
    wCs15: avgOf(winEntries, (x) => x.me.csDiff15, 1),
    lCs15: avgOf(lossEntries, (x) => x.me.csDiff15, 1),
    wIso: avgOf(winEntries, (x) => x.me.isolatedDeaths, 1),
    lIso: avgOf(lossEntries, (x) => x.me.isolatedDeaths, 1),
    wPreObj: avgOf(winEntries, (x) => x.me.preObjectiveDeaths, 1),
    lPreObj: avgOf(lossEntries, (x) => x.me.preObjectiveDeaths, 1),
    wKp: Math.round(avgOf(winEntries, (x) => x.me.killParticipation, 0)),
    lKp: Math.round(avgOf(lossEntries, (x) => x.me.killParticipation, 0)),
    wCspm: avgOf(winEntries, (x) => x.me.cspm ?? 0, 1),
    lCspm: avgOf(lossEntries, (x) => x.me.cspm ?? 0, 1),
  };
}

function makeCompareRow(
  label: string,
  hasW: boolean,
  hasL: boolean,
  winValue: string,
  lossValue: string,
  insightWhenBoth: string,
  fallbackInsight: string
): MemberWinLossCompareRow {
  return {
    label,
    winValue: hasW ? winValue : '-',
    lossValue: hasL ? lossValue : '-',
    insight: hasW && hasL ? insightWhenBoth : fallbackInsight,
  };
}

export function buildMemberWinLossRows(wl: MemberWinLossStats): MemberWinLossCompareRow[] {
  const { hasW, hasL } = wl;
  return [
    makeCompareRow(
      '평균 KDA',
      hasW,
      hasL,
      String(wl.wKda),
      String(wl.lKda),
      wl.wKda >= wl.lKda + 1.2
        ? `패배 판 KDA가 ${wl.lKda}까지 급락 — 불리할 때 데스 관리가 핵심 과제`
        : '승패 간 KDA 편차가 작음',
      '승패 표본 누적 중'
    ),
    makeCompareRow(
      '15분 맞라이너 골드',
      hasW,
      hasL,
      `${formatSigned(wl.wG15)}G`,
      `${formatSigned(wl.lG15)}G`,
      wl.wG15 - wl.lG15 >= 500
        ? `패배 판 초반 손실(${formatSigned(wl.lG15)}G)이 승패에 직접 영향`
        : '초반 라인전보다 중반 운영에서 승부가 갈림',
      '15분 라인전 추이'
    ),
    makeCompareRow(
      '분당 CS (CSPM)',
      hasW && wl.wCspm > 0,
      hasL && wl.lCspm > 0,
      String(wl.wCspm),
      String(wl.lCspm),
      wl.wCspm - wl.lCspm >= 0.7
        ? `패배 판 파밍 템포(${wl.lCspm})가 급감 — 중반 웨이브 수급 유지 필요`
        : '승패 무관하게 파밍 템포 유지',
      '분당 파밍 효율'
    ),
    makeCompareRow(
      '경기당 고립사',
      hasW,
      hasL,
      `${wl.wIso}회`,
      `${wl.lIso}회`,
      wl.lIso > wl.wIso + 0.5
        ? `패배 판 고립사가 +${(wl.lIso - wl.wIso).toFixed(1)}회 증가 — 단독 사이드 자제 필수`
        : '포지셔닝 기복이 크지 않음',
      '단독 고립 데스 빈도'
    ),
    makeCompareRow(
      '오브젝트 직전 데스',
      hasW,
      hasL,
      `${wl.wPreObj}회`,
      `${wl.lPreObj}회`,
      wl.lPreObj > wl.wPreObj + 0.3
        ? `패배 판에서 용·바론 직전 사망(${wl.lPreObj}회)이 치명타로 작용`
        : '오브젝트 직전 생존은 안정적',
      '오브젝트 직전 생존력'
    ),
    makeCompareRow(
      '킬 관여율 (KP%)',
      hasW,
      hasL,
      `${wl.wKp}%`,
      `${wl.lKp}%`,
      wl.wKp >= wl.lKp + 8
        ? `패배 판 KP가 ${wl.lKp}%로 하락 — 불리할수록 본대 합류 속도 개선 필요`
        : '교전 합류 비중이 일정함',
      '팀 교전 참여 비중'
    ),
  ];
}

function buildWinGrowthNote(me: PlayerMatchMetrics): string {
  if (me.goldDiff15 >= 600) {
    return `15분 ${formatSigned(me.goldDiff15)}G 주도권 확보 · 팀 스노우볼 견인`;
  }
  if (me.killParticipation >= 70 && me.isolatedDeaths === 0) {
    return `KP ${me.killParticipation}% · 고립사 0회로 안정적인 교전 캐리`;
  }
  if ((me.damageDealtToObjectives ?? 0) >= 15000 || (me.damageDealtToTurrets ?? 0) >= 4500) {
    return '오브젝트·포탑 철거 기여가 돋보인 실속 승리';
  }
  if (me.preObjectiveDeaths >= 1 || me.isolatedDeaths >= 2) {
    return `승리했으나 고립사 ${me.isolatedDeaths}회·오브젝트 전 데스 ${me.preObjectiveDeaths}회는 보완 필요`;
  }
  return `유효 딜 ${me.effectiveDamageRatio ?? 55}% · 한타 생존 ${me.teamfightSurvivalRate ?? 55}% · ${ROLE_LABELS[me.role]} 역할 안정 수행`;
}

function buildLossGrowthNote(me: PlayerMatchMetrics): string {
  const issues: string[] = [];
  if (me.goldDiff15 <= -500) issues.push(`15분 ${formatSigned(me.goldDiff15)}G 열세`);
  if (me.preObjectiveDeaths >= 1) issues.push(`오브젝트 직전 ${me.preObjectiveDeaths}데스`);
  if (me.isolatedDeaths >= 2) issues.push(`고립사 ${me.isolatedDeaths}회`);
  if ((me.teamfightSurvivalRate ?? 60) < 50) {
    issues.push(`한타 생존 ${me.teamfightSurvivalRate}% 저조`);
  }
  if (me.role === 'SUP' && me.vspm < 1.35) {
    issues.push(`서폿 VSPM ${me.vspm.toFixed(2)} 저조`);
  }
  if (issues.length > 0) return `개선 필요: ${issues.slice(0, 3).join(' · ')}`;
  if (me.goldDiff15 >= 300) {
    return `초반 ${formatSigned(me.goldDiff15)}G 우위였으나 중반 이후 팀 합류·마무리 전환 실패`;
  }
  return `KP ${me.killParticipation}% · 유효 딜 ${me.effectiveDamageRatio ?? 48}% — 교전 영향력 확대 필요`;
}

export function buildMemberRecentLogs(entries: MemberMatchEntry[]): MemberRecentMatchLog[] {
  return entries.slice(0, 12).map(({ match, me }) => ({
    matchId: match.matchId,
    gameCreation: match.gameCreation,
    gameDurationSec: match.gameDurationSec,
    win: match.win,
    role: me.role,
    championName: me.championName,
    kills: me.kills,
    deaths: me.deaths,
    assists: me.assists,
    goldDiff15: me.goldDiff15,
    csDiff15: me.csDiff15,
    controlWardsBought: me.controlWardsBought,
    isolatedDeaths: me.isolatedDeaths,
    preObjectiveDeaths: me.preObjectiveDeaths,
    goldHoardMinutes: me.goldHoardMinutes,
    damagePerGoldRatio: me.damagePerGoldRatio,
    killParticipation: me.killParticipation,
    growthNote: match.win ? buildWinGrowthNote(me) : buildLossGrowthNote(me),
  }));
}

export function collectTopDeathZones(matches: AnalyzedMatch[], memberKey: string) {
  const zoneMap = new Map<string, number>();
  for (const m of matches) {
    for (const d of m.deathEvents) {
      if (d.victimMemberKey === memberKey) {
        zoneMap.set(d.zoneLabel, (zoneMap.get(d.zoneLabel) || 0) + 1);
      }
    }
  }
  return Array.from(zoneMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([zoneLabel, count]) => ({ zoneLabel, count, tip: getZoneSafetyTip(zoneLabel) }));
}
