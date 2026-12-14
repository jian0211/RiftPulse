import { computeTeamAnalytics, formatSigned } from '../../../src/lib/analyticsEngine.ts';
import { formatKstDateTime } from '../../../src/lib/dateFormat.ts';
import { computeMemberRoleMastery } from '../../../src/lib/roleBenchmarks.ts';
import {
  classifyDualAxis70,
  computeKpiCrossDiagnosis,
  computeTeamKpiWinEvidence,
  evaluateMemberContributionForMatches,
  evaluateMemberThreeLayerForMatches,
} from '../../../src/lib/kpiCrossDiagnosis.ts';
import {
  formatMemberMasteryForPrompt,
  formatTeamPillarEvidenceForPrompt,
} from '@riftpulse/server/adapters/coach';
import {
  computeMemberQuadrantDistribution,
  computeTeamFourPillarSummary,
  computeTeamPillarEvidence,
  evaluateMatchFourPillars,
} from '../../../src/lib/winPillars.ts';
import { ROLE_LABELS } from '../../../src/types/analytics.ts';
import type { AnalyzedMatch, RosterMember } from '../../../src/types/analytics.ts';

/**
 * Compiles up to 100 Ranked Flex 5v5 matches into a compact, data-dense coaching dossier
 * aligned with RiftPulse's 4 Win Pillars, 2-Layer Role Benchmarks, 2x2 Diagnostic Quadrant,
 * and Noise Filter rules.
 */
export function buildTeamCoachingDossier(
  matches: AnalyzedMatch[],
  roster: RosterMember[]
): string {
  const sorted = [...matches]
    .sort((a, b) => b.gameCreation - a.gameCreation)
    .slice(0, 100);

  if (sorted.length === 0) {
    return '저장된 자유랭크 경기가 0건입니다.';
  }

  const fullSummary = computeTeamAnalytics(sorted, roster);
  const fullFourPillars = computeTeamFourPillarSummary(sorted);
  const recentWindowSize = Math.min(15, Math.max(5, Math.floor(sorted.length / 3)));
  const recentSlice = sorted.slice(0, recentWindowSize);
  const earlierSlice = sorted.slice(recentWindowSize);
  const recentSummary = computeTeamAnalytics(recentSlice, roster);
  const recentFourPillars = computeTeamFourPillarSummary(recentSlice);
  const earlierSummary =
    earlierSlice.length >= 3 ? computeTeamAnalytics(earlierSlice, roster) : null;
  const earlierFourPillars =
    earlierSlice.length >= 3 ? computeTeamFourPillarSummary(earlierSlice) : null;

  const teamPillarEvidenceBlock = formatTeamPillarEvidenceForPrompt(
    computeTeamPillarEvidence(sorted),
    fullFourPillars
  );
  const teamKpiReport = computeKpiCrossDiagnosis(sorted, roster, {
    targetScope: 'TEAM',
    horizon: 'all',
  });
  const teamKpiWinEvidence = computeTeamKpiWinEvidence(sorted);
  const winEvidenceMap = new Map(teamKpiWinEvidence.map((e) => [e.kpiId, e]));

  const teamKpiLines = teamKpiReport.teamKpis
    .map((r) => {
      const ev = winEvidenceMap.get(r.id);
      const pts = Math.round(teamKpiReport.teamScore100.itemPoints[r.id] ?? 0);
      const evStr =
        ev && ev.metWinRate !== null && ev.missWinRate !== null
          ? ` | DB승률: 충족 ${ev.metWinRate}%(${ev.metSample}판) vs 미달 ${ev.missWinRate}%(${ev.missSample}판)`
          : '';
      return `- ${r.shortLabel}: ${r.actualDisplay} (${pts}/20점 · ${r.statusLabel})${evStr}`;
    })
    .join('\n');

  const dualAxisPatternNames: Record<string, string> = {
    ideal_sync: '이상적 싱크 (≥70 × ≥70)',
    solo_play: '체급 우수 · 팀 연계 부족 (≥70 × <70)',
    over_sacrifice: '헌신형 · 개인 체급 저하 (<70 × ≥70)',
    both_low: '체급·팀 기여 동시 보강 (<70 × <70)',
  };

  const memberDualAxisLines = roster
    .map((r) => {
      const tl = evaluateMemberThreeLayerForMatches(sorted, r.memberKey);
      const contrib = evaluateMemberContributionForMatches(sorted, r.memberKey);
      if (!tl || !contrib) return null;
      const pattern = classifyDualAxis70(tl.totalScore, contrib.totalScore);
      const capTag = tl.gradeCapped ? ' [Guardrail B상한]' : '';
      const primaryRole = fullSummary.memberAggregates[r.memberKey]?.primaryRole;
      return `- ${r.displayName} (${primaryRole ? ROLE_LABELS[primaryRole] : '-'}): 개인 토탈 ${tl.totalScore}점(${tl.grade}${capTag} · 공통${tl.commonScore}/40+역할${tl.roleScore}/30+성향${tl.archetypeScore}/30) × 본인 팀 기여 ${contrib.totalScore}점(${contrib.grade}) → 70점 4사분면: ${dualAxisPatternNames[pattern]}`;
    })
    .filter((line): line is string => Boolean(line))
    .join('\n');

  // 5-man lineup combinations
  const lineupMap = new Map<string, { games: number; wins: number; gold15Sum: number }>();
  sorted.forEach((m) => {
    const names = m.players
      .filter((p) => p.isSquadMember)
      .map((p) => `${p.displayName}(${ROLE_LABELS[p.role]})`)
      .sort()
      .join(' + ');
    if (!names) return;
    const prev = lineupMap.get(names) || { games: 0, wins: 0, gold15Sum: 0 };
    prev.games += 1;
    if (m.win) prev.wins += 1;
    prev.gold15Sum += m.goldDiff15;
    lineupMap.set(names, prev);
  });
  const topLineups = Array.from(lineupMap.entries())
    .sort((a, b) => b[1].games - a[1].games)
    .slice(0, 6)
    .map(
      ([lineup, st]) =>
        `- ${lineup}: ${st.games}판 ${st.wins}승(${Math.round((st.wins / st.games) * 100)}%) | 평균 15분 골드 ${formatSigned(Math.round(st.gold15Sum / st.games))}G`
    )
    .join('\n');

  // 6-member detailed statistical breakdown (excluding noise metrics: goldHoard, controlWardsBought, firstBloodRate)
  const memberBlocks = fullSummary.memberOrder
    .map((mk) => {
      const p = fullSummary.memberAggregates[mk];
      if (!p || p.games === 0) {
        return `- ${p?.displayName || mk}: 출전 0경기`;
      }
      const bestChamps = p.champions
        .slice(0, 4)
        .map((c) => `${c.championName}(${c.games}판 ${c.winRate}% KDA ${c.kda})`)
        .join(', ');
      const weakChamps = p.champions
        .filter((c) => c.games >= 2 && c.winRate < 45)
        .slice(0, 2)
        .map((c) => `${c.championName}(${c.games}판 ${c.winRate}%)`)
        .join(', ');

      return [
        `- ${p.displayName} [key:${p.memberKey} | 주포지션:${p.primaryRole ? ROLE_LABELS[p.primaryRole] : '-'} (${p.roleSummary})]:`,
        `  전적 ${p.games}판 ${p.wins}승(${p.winRate}%) | KDA ${p.avgKda} (${p.avgKills}/${p.avgDeaths}/${p.avgAssists}) | KP ${p.avgKp}%`,
        `  라인전(10/15분): G10 ${formatSigned(p.avgGoldDiff10)} / G15 ${formatSigned(p.avgGoldDiff15)} / CS15 ${formatSigned(p.avgCsDiff15, 1)} / XP15 ${formatSigned(p.avgXpDiff15)} / 포탑딜 ${(p.avgTurretDamage / 1000).toFixed(1)}k / 솔로킬 ${p.avgSoloKills}`,
        `  성장·전투: CSPM ${p.avgCspm} / GPM ${p.avgGpm} / 유효딜 ${p.avgEffectiveDamageRatio}% / 딜효율 ${p.avgDamagePerGold}x / 가치데스 ${p.valueDeathRate}% (손해데스 ${p.avgCostlyDeaths})`,
        `  오브젝트·제어: 오브젝트딜 ${p.avgObjectiveDamage.toLocaleString()} / 포탑딜 ${p.avgTurretDamage.toLocaleString()} / CC ${p.avgCcSeconds}초 / 피해경감 ${p.avgDamageMitigated.toLocaleString()} / 한타생존 ${p.avgTeamfightSurvivalRate}%`,
        `  시야·리스크: VSPM ${p.avgVspm} / 와드제거 ${p.avgWardsCleared} / 고립사 ${p.avgIsolatedDeaths}회(${p.isolatedDeathRate}%) / 오브젝트전데스 ${p.avgPreObjectiveDeaths}회`,
        `  주력챔프: ${bestChamps || '없음'}${weakChamps ? ` | 저승률챔프: ${weakChamps}` : ''}`,
      ].join('\n');
    })
    .join('\n');

  // 2x2 Diagnostic Quadrant distribution per roster member
  const quadrantBlocks = roster
    .map((r) => {
      const q = computeMemberQuadrantDistribution(sorted, r.memberKey);
      if (q.totalGames === 0) return null;
      const capTag = q.guardrailCapCount > 0 ? ` | Guardrail(B상한) ${q.guardrailCapCount}회` : '';
      return `- ${r.displayName} (${q.totalGames}판): 완벽한승리 ${q.counts.perfect}(${q.rates.perfect}%) · 고군분투 ${q.counts.ace_loss}(${q.rates.ace_loss}%) · 팀운영편승 ${q.counts.bus_ride}(${q.rates.bus_ride}%) · 연쇄붕괴 ${q.counts.collapse}(${q.rates.collapse}%)${capTag} → 주된 패턴: ${q.dominantQuadrant.title}`;
    })
    .filter((line): line is string => Boolean(line))
    .join('\n');

  const duoLines = fullSummary.duoSynergies
    .slice(0, 8)
    .map(
      (d) =>
        `- ${d.pairLabel}: ${d.games}판 ${d.wins}승(${d.winRate}%) · 합산KP ${d.avgCombinedKp}%`
    )
    .join('\n');

  const compLines = fullSummary.compSynergies
    .slice(0, 5)
    .map((c) => `- ${c.compTag}: ${c.games}판 ${c.wins}승(${c.winRate}%)`)
    .join('\n');

  const zoneLines = fullSummary.vulnerableZones
    .slice(0, 5)
    .map(
      (z) =>
        `- ${z.zoneLabel}: ${z.count}데스 (고립 ${z.isolatedCount} · 오브젝트전 ${z.preObjectiveCount} · 최다 ${z.topVictim} · 평균 ${z.avgMinute}분)`
    )
    .join('\n');

  const objLines = fullSummary.objectiveBreakdown
    .map(
      (o) =>
        `- ${o.label}: ${o.secured}/${o.total} 확보(${o.total > 0 ? Math.round((o.secured / o.total) * 100) : 0}%) · 평균 합류 인원차 ${typeof o.avgNumAdv === 'number' ? `${formatSigned(o.avgNumAdv, 2)}명` : '-'} · 우세 합류율 ${o.numAdvRate ?? 0}%`
    )
    .join('\n');

  // Compact per-match ledger for ALL up to 100 matches
  const matchLedger = sorted
    .map((m, i) => {
      const dateStr = formatKstDateTime(m.gameCreation);
      const durMin = Math.round(m.gameDurationSec / 60);
      const objSec = m.objectiveWindows.filter((o) => o.securedByUs).length;
      const objTot = m.objectiveWindows.length;
      const fp = evaluateMatchFourPillars(m);
      const pLine = m.players
        .map(
          (p) =>
            `${ROLE_LABELS[p.role]}:${p.displayName}(${p.championName} ${p.kills}/${p.deaths}/${p.assists} g15:${formatSigned(p.goldDiff15)} cspm:${p.cspm ?? '-'} obj:${Math.round((p.damageDealtToObjectives ?? 0) / 1000)}k cc:${p.timeCCingOthers ?? '-'}s iso:${p.isolatedDeaths} preObj:${p.preObjectiveDeaths})`
        )
        .join(' | ');
      const throwTag = m.throwPoint ? ` THROW@${m.throwPoint.minute}m(-${m.throwPoint.dropGold}G)` : '';
      const missCount = m.missedOpportunities?.length ?? 0;
      const missTag = missCount > 0 ? ` MISS:${missCount}` : '';
      return `#${i + 1} ${dateStr} ${m.win ? 'WIN' : 'LOSS'} ${durMin}m ${m.matchedRosterCount}인큐 기둥:${fp.passCount}/4 g15:${formatSigned(m.goldDiff15)}G obj:${objSec}/${objTot}${throwTag}${missTag} [${m.compTag}] :: ${pLine}`;
    })
    .join('\n');

  // Missed opportunity (turn waste) summary & representative logs
  const analyzedForMiss = sorted.filter((m) => Array.isArray(m.missedOpportunities));
  const allMisses = analyzedForMiss.flatMap((m) => {
    const dateStr = formatKstDateTime(m.gameCreation);
    return (m.missedOpportunities || []).map((mo) => ({
      ...mo,
      dateStr,
      win: m.win,
    }));
  });
  const missCountByType = new Map<string, number>();
  allMisses.forEach((mo) => {
    missCountByType.set(mo.typeLabel, (missCountByType.get(mo.typeLabel) || 0) + 1);
  });
  const missBreakdownLines = Array.from(missCountByType.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, cnt]) => `- ${label}: ${cnt}회`)
    .join('\n');
  const recentMissSamples = allMisses
    .slice(0, 12)
    .map((mo) => {
      const mm = Math.floor(mo.timestampSec / 60);
      const ss = String(mo.timestampSec % 60).padStart(2, '0');
      return `- [${mo.dateStr} ${mo.win ? '승' : '패'} ${mm}:${ss} · ${mo.typeLabel} · ${mo.targetLabel}] ${mo.situationEvidence}`;
    })
    .join('\n');

  const phasedObjs = sorted.flatMap((m) =>
    m.objectiveWindows
      .filter((ow) => Boolean(ow.outcomeLabel))
      .map((ow) => ({ ...ow, matchWin: m.win }))
  );
  const successOutcomeCounts = new Map<string, number>();
  const failOutcomeCounts = new Map<string, number>();
  let overchaseThrows = 0;
  let cleanOrSnowball = 0;
  phasedObjs.forEach((o) => {
    if (o.securedByUs) {
      successOutcomeCounts.set(
        o.outcomeLabel!,
        (successOutcomeCounts.get(o.outcomeLabel!) || 0) + 1
      );
      if (o.aftermathRating === 'overchase_throw') overchaseThrows += 1;
      else if (o.aftermathRating === 'snowball' || o.aftermathRating === 'clean_reset') {
        cleanOrSnowball += 1;
      }
    } else {
      failOutcomeCounts.set(
        o.outcomeLabel!,
        (failOutcomeCounts.get(o.outcomeLabel!) || 0) + 1
      );
    }
  });
  const objectivePhaseSummaryLine =
    phasedObjs.length > 0
      ? [
          `[오브젝트 성공 공식 vs 실패 원인 (${phasedObjs.length}건 상황 4단계 분석)]`,
          `- 성공 공식: ${Array.from(successOutcomeCounts.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}건`).join(' / ') || '없음'}`,
          `- 실패 원인: ${Array.from(failOutcomeCounts.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}건`).join(' / ') || '없음'}`,
          `- 확보 직후 마무리: 깔끔한 전환·이탈 ${cleanOrSnowball}건 vs 확보 후 무리한 추격 반납 ${overchaseThrows}건`,
        ].join('\n')
      : '';

  const fmtNumAdv = (v: number | null | undefined) =>
    typeof v === 'number' ? `${formatSigned(v, 2)}명` : '-';

  return [
    `=== 우리 6인 고정팀 자유랭크 5:5 데이터 브리핑 (총 ${sorted.length}경기) ===`,
    `[팀 종합] ${fullSummary.totalMatches}판 ${fullSummary.wins}승 ${fullSummary.totalMatches - fullSummary.wins}패 (승률 ${fullSummary.winRate}%) | 평균 시간 ${Math.round(fullSummary.avgDurationSec / 60)}분 | 15분 골드 ${formatSigned(fullSummary.avgGoldDiff15)}G | 4대 기둥 3개↑ 충족률 ${fullFourPillars.threePlusRate}%`,
    `[운영 핵심 (4대 기둥 기준)] 15분 리드(+500G+) 승률 ${fullSummary.leadConversionRate}% (${fullSummary.leadAt15Wins}/${fullSummary.leadAt15Count}) | 역전패(스로우) ${fullSummary.throwMatchesCount}판 | 오브젝트 확보 ${fullSummary.objectiveSecureRate}% (평균 합류 인원차 ${fmtNumAdv(fullFourPillars.avgObjNumAdv)}) | 오브젝트 직전 데스 ${fullFourPillars.avgPreObjDeaths}회 | 팀 한타 생존율 ${fullFourPillars.avgTfSurvival}% | 초반 교전 승률 ${fullSummary.earlySkirmishWinRate}% (평균 합류 ${fullSummary.avgSkirmishAllyJoiners}명)`,
    earlierSummary && earlierFourPillars
      ? `[시기별 추세] 최근 ${recentSlice.length}판 승률 ${recentSummary.winRate}% (기둥3+ ${recentFourPillars.threePlusRate}%, 15분골드 ${formatSigned(recentSummary.avgGoldDiff15)}G, 합류차 ${fmtNumAdv(recentFourPillars.avgObjNumAdv)}, 직전데스 ${recentFourPillars.avgPreObjDeaths}회, 한타생존 ${recentFourPillars.avgTfSurvival}%) vs 이전 ${earlierSlice.length}판 승률 ${earlierSummary.winRate}% (기둥3+ ${earlierFourPillars.threePlusRate}%, 15분골드 ${formatSigned(earlierSummary.avgGoldDiff15)}G, 합류차 ${fmtNumAdv(earlierFourPillars.avgObjNumAdv)}, 직전데스 ${earlierFourPillars.avgPreObjDeaths}회, 한타생존 ${earlierFourPillars.avgTfSurvival}%)`
      : `[시기별 추세] 현재 총 ${sorted.length}경기 누적 중`,
    '',
    `[단일 평가 기준서 · 2축 KPI 실측 성적표 (팀 운영 100점 × 개인 토탈 3계층 100점 · 70점 4사분면 · S~D 5단계)]`,
    `- 팀 운영 KPI 5종: ${teamKpiReport.teamScore100.totalScore}점 (${teamKpiReport.teamScore100.grade} · ${teamKpiReport.teamScore100.statusLabel}) | 팀 평균 개인 토탈: ${teamKpiReport.individualThreeLayer?.totalScore ?? '-'}점 (${teamKpiReport.individualThreeLayer?.grade ?? '-'}) | 교차 판정: ${teamKpiReport.crossDiagnosis.patternTitle}`,
    teamKpiLines,
    `[고정 6인 2축 KPI 실측 (개인 토탈 3계층 40+30+30 × 본인 팀 기여 5×20 · 70점 4사분면)]`,
    memberDualAxisLines || '- 데이터 없음',
    '',
    teamPillarEvidenceBlock,
    '',
    `[승리 vs 패배 핵심 지표 비교 (4대 기둥 기준)]`,
    fullSummary.winLossAnalysis.metricComparisons
      .map((r) => `- ${r.label}: 승 ${r.winValue} vs 패 ${r.lossValue} (${r.deltaNote})`)
      .join('\n'),
    '',
    `[오브젝트별 장악력 (확보율 · 합류 인원 우세)]`,
    objLines,
    objectivePhaseSummaryLine ? `\n${objectivePhaseSummaryLine}` : '',
    '',
    `[아쉬운 판단 · 놓친 오브젝트/포탑 기회 분석 (${analyzedForMiss.length}경기 중 총 ${allMisses.length}건, 경기당 ${analyzedForMiss.length > 0 ? (allMisses.length / analyzedForMiss.length).toFixed(1) : '0.0'}건)]`,
    missBreakdownLines || '- 포착된 놓친 기회 없음',
    recentMissSamples ? `최근 대표 놓친 기회 사례:\n${recentMissSamples}` : '',
    '',
    `[취약 사망 구역 TOP 5]`,
    zoneLines || '- 데이터 없음',
    '',
    `[조합 스타일별 승률]`,
    compLines || '- 데이터 없음',
    '',
    `[로스터 5인 라인업별 성적]`,
    topLineups || '- 데이터 없음',
    '',
    `[듀오 시너지 TOP 8]`,
    duoLines || '- 데이터 없음',
    '',
    `[고정 6인 2×2 진단 사분면 분포 (팀 4대 기둥 × 개인 2계층)]`,
    quadrantBlocks || '- 데이터 없음',
    '',
    `[고정 6인 개인별 상세 지표]`,
    memberBlocks,
    '',
    `[고정 6인 2계층 역할 수행 누적 성적표 (기본 의무 60점 + 아키타입 특화 40점 · Guardrail B 상한)]`,
    roster
      .map((r) => computeMemberRoleMastery(sorted, r.memberKey))
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((m) => formatMemberMasteryForPrompt(m))
      .join('\n') || '- 데이터 없음',
    '',
    `[전체 ${sorted.length}경기 개별 로그 (최신순)]`,
    matchLedger,
  ].join('\n');
}
