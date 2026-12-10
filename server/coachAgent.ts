import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { computeTeamAnalytics, formatSigned } from '../src/lib/analyticsEngine.ts';
import { formatKstDateTime } from '../src/lib/dateFormat.ts';
import {
  computeMemberRoleMastery,
  evaluateMatchRoleScorecards,
  formatMemberMasteryForPrompt,
  formatRoleScorecardForPrompt,
} from '../src/lib/roleBenchmarks.ts';
import { ROLE_LABELS, ROLES } from '../src/types/analytics.ts';
import type {
  AiCoachChatMessage,
  AiCoachReport,
  AiCoachTeamPhaseFeedback,
  AnalyzedMatch,
  DifficultyLevel,
  EnemyPlayerSlot,
  MatchCompEarlyAnalysis,
  MatchDeepReview,
  MatchFeedbackPoint,
  MatchObjectiveDeepReview,
  MatchPlayerDeepReview,
  Role,
  RosterMember,
} from '../src/types/analytics.ts';

const COACH_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

export class CoachAgentError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new CoachAgentError(
      503,
      'GEMINI_KEY_MISSING',
      '서버에 GEMINI_API_KEY가 설정되어 있지 않습니다. Settings > Secrets 패널에서 키를 확인해 주세요.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(err: unknown): never {
  if (err instanceof CoachAgentError) throw err;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    throw new CoachAgentError(
      403,
      'GEMINI_KEY_INVALID',
      'Gemini API 키가 유효하지 않거나 권한이 없습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.'
    );
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    throw new CoachAgentError(
      429,
      'GEMINI_RATE_LIMIT',
      'Gemini API 호출 한도에 도달했습니다. 잠시 후 다시 시도하거나 Settings > Secrets 패널에서 결제 키를 확인해 주세요.'
    );
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    throw new CoachAgentError(
      503,
      'GEMINI_OVERLOADED',
      '현재 Gemini AI 서버에 일시적으로 요청이 몰려 있습니다. 10~20초 후 다시 버튼을 눌러 시도해 주세요.'
    );
  }
  throw new CoachAgentError(
    502,
    'GEMINI_UPSTREAM_ERROR',
    `AI 감독 분석 요청 중 오류가 발생했습니다: ${msg.slice(0, 180)}`
  );
}

async function generateWithRetry<T>(fn: (model: string) => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let mIdx = 0; mIdx < COACH_MODELS.length; mIdx++) {
    const model = COACH_MODELS[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await fn(model);
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('DEADLINE_EXCEEDED');
        if (!isTransient) {
          throw err;
        }
        const isLastTryOverall =
          mIdx === COACH_MODELS.length - 1 && attempt === maxAttempts - 1;
        if (isLastTryOverall) {
          throw err;
        }
        await new Promise((res) => setTimeout(res, 1200 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

/**
 * Compiles up to 100 Ranked Flex 5v5 matches into a compact, data-dense coaching dossier
 * so the AI Head Coach can inspect macro trends, roster lineups, personal stats, and every individual match.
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
  const recentWindowSize = Math.min(15, Math.max(5, Math.floor(sorted.length / 3)));
  const recentSlice = sorted.slice(0, recentWindowSize);
  const earlierSlice = sorted.slice(recentWindowSize);
  const recentSummary = computeTeamAnalytics(recentSlice, roster);
  const earlierSummary =
    earlierSlice.length >= 3 ? computeTeamAnalytics(earlierSlice, roster) : null;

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

  // 6-member detailed statistical breakdown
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
        `  라인전(10/15분): G10 ${formatSigned(p.avgGoldDiff10)} / G15 ${formatSigned(p.avgGoldDiff15)} / CS15 ${formatSigned(p.avgCsDiff15, 1)} / XP15 ${formatSigned(p.avgXpDiff15)} / 방패 ${p.avgTurretPlates} / 솔로킬 ${p.avgSoloKills} / 퍼블관여 ${p.firstBloodRate}%`,
        `  성장·실속: CSPM ${p.avgCspm} / GPM ${p.avgGpm} / 귀환지연(1300G+) ${p.avgGoldHoardMinutes}분 / 유효딜 ${p.avgEffectiveDamageRatio}% / 딜효율 ${p.avgDamagePerGold}x / 가치데스 ${p.valueDeathRate}% (아쉬운데스 ${p.avgCostlyDeaths})`,
        `  오브젝트·제어: 오브젝트딜 ${p.avgObjectiveDamage.toLocaleString()} / 포탑딜 ${p.avgTurretDamage.toLocaleString()} / CC ${p.avgCcSeconds}초 / 피해경감 ${p.avgDamageMitigated.toLocaleString()} / 한타생존 ${p.avgTeamfightSurvivalRate}%`,
        `  시야·생존: 제어와드 ${p.avgControlWards}개(권장 ${p.expectedControlWards}) / VSPM ${p.avgVspm} / 고립사 ${p.avgIsolatedDeaths}회(${p.isolatedDeathRate}%) / 오브젝트전데스 ${p.avgPreObjectiveDeaths}회`,
        `  주력챔프: ${bestChamps || '없음'}${weakChamps ? ` | 저승률챔프: ${weakChamps}` : ''}`,
      ].join('\n');
    })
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
        `- ${o.label}: ${o.secured}/${o.total} 확보(${o.total > 0 ? Math.round((o.secured / o.total) * 100) : 0}%) · 60초전 와드 ${o.avgWards60s} / 제거 ${o.avgClears60s}`
    )
    .join('\n');

  // Compact per-match ledger for ALL up to 100 matches
  const matchLedger = sorted
    .map((m, i) => {
      const dateStr = formatKstDateTime(m.gameCreation);
      const durMin = Math.round(m.gameDurationSec / 60);
      const objSec = m.objectiveWindows.filter((o) => o.securedByUs).length;
      const objTot = m.objectiveWindows.length;
      const pLine = m.players
        .map(
          (p) =>
            `${ROLE_LABELS[p.role]}:${p.displayName}(${p.championName} ${p.kills}/${p.deaths}/${p.assists} g15:${formatSigned(p.goldDiff15)} cspm:${p.cspm ?? '-'} obj:${Math.round((p.damageDealtToObjectives ?? 0) / 1000)}k cc:${p.timeCCingOthers ?? '-'}s iso:${p.isolatedDeaths} preObj:${p.preObjectiveDeaths})`
        )
        .join(' | ');
      const throwTag = m.throwPoint ? ` THROW@${m.throwPoint.minute}m(-${m.throwPoint.dropGold}G)` : '';
      const missCount = m.missedOpportunities?.length ?? 0;
      const missTag = missCount > 0 ? ` MISS:${missCount}` : '';
      return `#${i + 1} ${dateStr} ${m.win ? 'WIN' : 'LOSS'} ${durMin}m ${m.matchedRosterCount}인큐 g15:${formatSigned(m.goldDiff15)}G obj:${objSec}/${objTot}${throwTag}${missTag} [${m.compTag}] :: ${pLine}`;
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

  return [
    `=== 우리 6인 고정팀 자유랭크 5:5 데이터 브리핑 (총 ${sorted.length}경기) ===`,
    `[팀 종합] ${fullSummary.totalMatches}판 ${fullSummary.wins}승 ${fullSummary.totalMatches - fullSummary.wins}패 (승률 ${fullSummary.winRate}%) | 평균 시간 ${Math.round(fullSummary.avgDurationSec / 60)}분 | 15분 골드 ${formatSigned(fullSummary.avgGoldDiff15)}G`,
    `[운영 핵심] 15분 리드(+500G+) 승률 ${fullSummary.leadConversionRate}% (${fullSummary.leadAt15Wins}/${fullSummary.leadAt15Count}) | 역전패(스로우) ${fullSummary.throwMatchesCount}판 | 오브젝트 60초 전 시야 ${fullSummary.objectiveVisionScoreRate}% | 오브젝트 확보 ${fullSummary.objectiveSecureRate}% | 초반 교전 승률 ${fullSummary.earlySkirmishWinRate}% (평균 합류 ${fullSummary.avgSkirmishAllyJoiners}명)`,
    earlierSummary
      ? `[시기별 추세] 최근 ${recentSlice.length}판 승률 ${recentSummary.winRate}% (15분골드 ${formatSigned(recentSummary.avgGoldDiff15)}G, 시야 ${recentSummary.objectiveVisionScoreRate}%) vs 이전 ${earlierSlice.length}판 승률 ${earlierSummary.winRate}% (15분골드 ${formatSigned(earlierSummary.avgGoldDiff15)}G, 시야 ${earlierSummary.objectiveVisionScoreRate}%)`
      : `[시기별 추세] 현재 총 ${sorted.length}경기 누적 중`,
    '',
    `[승리 vs 패배 핵심 지표 비교]`,
    fullSummary.winLossAnalysis.metricComparisons
      .map((r) => `- ${r.label}: 승 ${r.winValue} vs 패 ${r.lossValue} (${r.deltaNote})`)
      .join('\n'),
    '',
    `[오브젝트별 장악력]`,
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
    `[고정 6인 개인별 상세 지표]`,
    memberBlocks,
    '',
    `[고정 6인 포지션별 필수 성공 기준 누적 성적표 (표준 목표 + 상대 맞라이너 비교)]`,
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

const HEAD_COACH_SYSTEM_PROMPT = `당신은 LCK 프로팀 출신의 리그 오브 레전드 전담 수석 감독 겸 팀 코칭 매니저입니다.
고정 6인 자유랭크 5:5 팀의 실제 Riot Games API 경기 데이터(최대 100경기)를 받아 면밀하게 분석하고 코칭합니다.

반드시 지켜야 할 코칭 원칙:
1. 과도한 칭찬이나 뻔한 교과서 문구를 쓰지 마세요. 반드시 제공된 데이터 수치(승률, 15분 골드, 고립사, 오브젝트 전 데스, 유효 딜, 가치 데스, 오브젝트/포탑 딜, CC, CSPM, 놓친 오브젝트 턴, 특정 챔피언/라인업 등)를 직접 인용해 근거를 대세요.
2. 자유랭크 특성상 상대 라이너 티어 격차가 큰 비대칭 구도(강사이드/약사이드)가 자주 나온다는 점을 고려해, 개인 탓이 아닌 팀 운영·콜·밴픽·포지션별 맞춤 습관 교정 중심으로 현실적인 해법을 제시하세요.
3. 멤버별 피드백은 공동 기준이나 같은 문장 구조를 절대 복붙하지 마세요. 6명 각자의 주포지션·주력 챔피언·실제 수치에서 가장 뚜렷하게 갈리는 특징을 잡아, 6명의 bannerHeadline·playstyleTitle·strengths·criticalFixes가 서로 완전히 다른 관점과 어조로 읽히게 작성하세요.
4. 한국어로 명확하고 단호하면서도 팀이 실제로 성장하고 싶게 만드는 프로 감독의 어조로 답변하세요.`;

export async function generateHeadCoachReport(
  matches: AnalyzedMatch[],
  roster: RosterMember[]
): Promise<AiCoachReport> {
  const dossier = buildTeamCoachingDossier(matches, roster);
  const ai = getGeminiClient();
  const matchCount = Math.min(100, matches.length);

  try {
    const response = await generateWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: [
          `아래는 우리 6인 고정팀의 최근 자유랭크 5:5 실제 경기 데이터(${matchCount}경기)입니다.`,
          `수석 감독으로서 (1) 팀 전체 종합 리포트, (2) 5분 팀 브리핑용 핵심 요약·보이스 콜 3가지·초반/중반/후반 구간별 세분화 피드백(phaseFeedback), (3) 출전 기록이 있는 6인 각자의 개인 페이지에 바로 표시될 고유한 맞춤 코칭을 JSON 스키마에 맞춰 작성해 주세요.`,
          `중요 지침:`,
          `- 6명 멤버의 bannerHeadline은 "데이터 진단 · ..." 같은 동일한 머릿말이나 똑같은 패턴을 절대 반복하지 말고, 각 선수의 챔피언·수치·역할이 한눈에 드러나는 개성 있는 한 문장으로 작성하세요.`,
          `- 추상적인 일반론("와드 부족", "고립사 주의", "교전 집중")만 쓰지 말고, 각 강점/개선 과제에 실제 경기 날짜·시각 사례(matchExamples)와 다음 판 인게임에서 바로 실행할 구체적 행동 지침 2~3개(actionSteps: 라인 웨이브 선푸시·시야 타이밍·귀환/보유골드 정비·합류 거리 등)를 반드시 채우세요.`,
          `- 각 멤버의 코칭은 반드시 [고정 6인 포지션별 필수 성공 기준 누적 성적표]를 바탕으로 포지션 본연의 의무(예: 서폿 분당 시야·와드 제거 vs 상대 서폿, 미드 선합류 KP·화력 vs 상대 미드, 원딜 한타 생존·CS·딜효율, 정글 오브젝트·KP·선시야, 탑 15분 주도권·사이드 포탑·고립 억제)에서 충족률이 낮거나 상대 맞라이너에게 밀리는 핵심 항목을 정조준해 처방하세요.`,
          `- teamBriefing.phaseFeedback에는 early(초반 0~14분), mid(중반 14~25분), late(후반 25분+) 3개 구간 각각에 대해 실제 경기 사례 기반 잘한 점 2개(didWellPoints)와 고칠 점 2개(mustFixPoints)를 작성하세요.`,
          `- memberKey와 recommendedActions의 targetScope는 데이터에 적힌 정확한 memberKey(예: "옵세션#1019") 또는 팀 전체면 "TEAM"을 넣으세요.`,
          '',
          dossier,
        ].join('\n'),
        config: {
          systemInstruction: HEAD_COACH_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: '감독의 한 줄 총평 헤드라인 (수치와 팀 핵심 진단 포함)',
              },
              executiveSummary: {
                type: Type.STRING,
                description: '3~4문장 분량의 냉철하고 실질적인 수석 감독 총평',
              },
              teamIdentity: {
                type: Type.STRING,
                description: '현재 우리 팀의 플레이 스타일 정체성과 강점/약점 구조 요약 (2~3문장)',
              },
              trendAnalysis: {
                type: Type.STRING,
                description: '최근 경기 vs 이전 경기 흐름 변화 및 현재 폼 진단 (2~3문장)',
              },
              structuralWinFactors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '우리가 이기는 판의 구조적 승리 공식 3가지 (데이터 수치 필수 포함)',
              },
              structuralLossCauses: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '우리가 지는 판·역전패·놓친 턴의 구조적 핵심 원인 3가지 (데이터 수치 필수 포함)',
              },
              rosterAndDraftStrategy: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '6인 로스터 조합 시너지, 챔프폭, 밴픽 방향성 제안 3~4가지',
              },
              teamBriefing: {
                type: Type.OBJECT,
                description: '팀 코칭 5분 브리핑 페이지에 직접 표시될 AI 수석 감독 팀 브리핑',
                properties: {
                  bannerTitle: {
                    type: Type.STRING,
                    description: '5분 팀 브리핑 최상단에 걸릴 임팩트 있는 한 문장 진단',
                  },
                  bannerSummary: {
                    type: Type.STRING,
                    description: '팀 현재 상태와 다음 판 최우선 방향을 2~3문장으로 압축한 요약',
                  },
                  growthDirectionTag: {
                    type: Type.STRING,
                    description: '팀 최우선 교정 축 10자 이내 라벨 (예: 오브젝트 전 합류·시야)',
                  },
                  strengths: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        category: { type: Type.STRING },
                        title: { type: Type.STRING },
                        evidence: { type: Type.STRING, description: '실제 팀 수치 근거 (짧게)' },
                        detail: { type: Type.STRING, description: '유지·극대화 코칭 1~2문장' },
                        actionSteps: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: '이 강점을 다음 판에도 재현하기 위한 구체적 행동 지침 2~3개',
                        },
                        matchExamples: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: '실제 경기 날짜·상황 사례 1~2개 (예: 12/09 16:37 전령 5:4 합류)',
                        },
                      },
                      required: [
                        'category',
                        'title',
                        'evidence',
                        'detail',
                        'actionSteps',
                        'matchExamples',
                      ],
                    },
                    description: '팀 핵심 강점 2~3가지',
                  },
                  weaknesses: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        category: { type: Type.STRING },
                        title: { type: Type.STRING },
                        evidence: { type: Type.STRING, description: '실제 팀 수치 근거 (짧게)' },
                        detail: { type: Type.STRING, description: '솔직하고 구체적인 운영 교정 코칭 1~2문장' },
                        actionSteps: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: '시야·웨이브 선푸시·귀환/체력 정비·합류 타이밍 등 구체적 행동 지침 2~3개',
                        },
                        matchExamples: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: '실제 경기 날짜·상황 사례 1~2개',
                        },
                      },
                      required: [
                        'category',
                        'title',
                        'evidence',
                        'detail',
                        'actionSteps',
                        'matchExamples',
                      ],
                    },
                    description: '반드시 고쳐야 할 팀 핵심 약점 2~3가지',
                  },
                  voiceCallPromises: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        timingTag: { type: Type.STRING, description: '호출 타이밍 (예: 용 60초 전)' },
                        title: { type: Type.STRING, description: '약속 제목 (15자 내외)' },
                        voiceScript: { type: Type.STRING, description: '실제 인게임 보이스로 외칠 한 문장 대사' },
                        whyNow: { type: Type.STRING, description: '우리 팀 데이터상 왜 이 콜이 필요한지 1문장' },
                        goalValue: { type: Type.STRING, description: '구체적 달성 목표 수치' },
                        difficulty: { type: Type.STRING, description: '"easy" | "medium" | "hard"' },
                      },
                      required: ['timingTag', 'title', 'voiceScript', 'whyNow', 'goalValue', 'difficulty'],
                    },
                    description: '다음 판 인게임 팀 보이스 콜 약속 정확히 3가지',
                  },
                  phaseFeedback: {
                    type: Type.ARRAY,
                    description: '초반(early)·중반(mid)·후반(late) 3구간별 세분화 잘한 점/고칠 점',
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        phaseKey: { type: Type.STRING, description: '"early" | "mid" | "late"' },
                        phaseLabel: { type: Type.STRING, description: '"초반 라인전" | "중반 오브젝트·운영" | "후반 한타·마무리"' },
                        didWellPoints: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              timestamp: { type: Type.STRING, description: '실제 경기 날짜·구간 근거 (예: 12/09 6~14분)' },
                              topic: { type: Type.STRING, description: '영역 (예: 강사이드 설계, 선시야 장악)' },
                              observation: { type: Type.STRING, description: '실제 데이터 기반 잘한 상황 1문장' },
                              actionRule: { type: Type.STRING, description: '다음 판에도 유지할 구체적 행동 지침 1문장' },
                            },
                            required: ['timestamp', 'topic', 'observation', 'actionRule'],
                          },
                          description: '해당 구간 잘한 점 2개',
                        },
                        mustFixPoints: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              timestamp: { type: Type.STRING, description: '실제 경기 날짜·구간 근거' },
                              topic: { type: Type.STRING, description: '영역 (예: 웨이브 선푸시 누락, 귀환 타이밍 지연)' },
                              observation: { type: Type.STRING, description: '실제 데이터 기반 아쉬운 상황 1문장' },
                              actionRule: { type: Type.STRING, description: '다음 판에 즉시 바꿀 구체적 행동 지침 1문장' },
                            },
                            required: ['timestamp', 'topic', 'observation', 'actionRule'],
                          },
                          description: '해당 구간 고칠 점 2개',
                        },
                      },
                      required: ['phaseKey', 'phaseLabel', 'didWellPoints', 'mustFixPoints'],
                    },
                  },
                },
                required: [
                  'bannerTitle',
                  'bannerSummary',
                  'growthDirectionTag',
                  'strengths',
                  'weaknesses',
                  'voiceCallPromises',
                  'phaseFeedback',
                ],
              },
              playerPrescriptions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    memberKey: { type: Type.STRING, description: '데이터의 정확한 memberKey (예: 옵세션#1019)' },
                    memberName: { type: Type.STRING },
                    primaryRole: { type: Type.STRING },
                    grade: {
                      type: Type.STRING,
                      description: '팀 기여도 등급 (예: S, A+, A, B+, B, C+ 등)',
                    },
                    playstyleTitle: {
                      type: Type.STRING,
                      description: '이 멤버만의 개성 있는 플레이스타일 별칭 8~14자 (예: 교전 점화형 메이커, 후반 화력 집중 캐리)',
                    },
                    bannerHeadline: {
                      type: Type.STRING,
                      description: '개인 페이지 최상단 한마디: 이 멤버의 챔피언·특색·핵심 과제를 담은 고유한 1문장 (6명이 서로 겹치는 틀 금지)',
                    },
                    bannerSummary: {
                      type: Type.STRING,
                      description: '개인 페이지 최상단 2문장 요약: 실제 강점 수치와 가장 시급한 교정 포인트를 자연스럽게 연결',
                    },
                    keyStrength: {
                      type: Type.STRING,
                      description: '실제 수치 기반 핵심 강점 1문장',
                    },
                    criticalFix: {
                      type: Type.STRING,
                      description: '포지션·개인 데이터 기반 가장 먼저 고쳐야 할 약점 1~2문장 (솔직하고 명확하게)',
                    },
                    practiceDrill: {
                      type: Type.STRING,
                      description: '다음 5경기에서 바로 실행할 구체적 개인 훈련 과제 1문장',
                    },
                    strengths: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          category: { type: Type.STRING },
                          title: { type: Type.STRING },
                          evidence: { type: Type.STRING, description: '이 멤버의 실제 수치 근거' },
                          detail: { type: Type.STRING, description: '팀에 만드는 가치 설명 1~2문장' },
                          actionSteps: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: '이 강점을 매 판 재현할 구체적 습관 2개',
                          },
                          matchExamples: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: '이 강점이 드러난 실제 경기 날짜·챔피언 사례 1~2개',
                          },
                        },
                        required: [
                          'category',
                          'title',
                          'evidence',
                          'detail',
                          'actionSteps',
                          'matchExamples',
                        ],
                      },
                      description: '이 멤버만의 실제 강점 2개',
                    },
                    criticalFixes: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          category: { type: Type.STRING },
                          title: { type: Type.STRING },
                          evidence: { type: Type.STRING, description: '이 멤버의 실제 약점 수치 근거' },
                          detail: { type: Type.STRING, description: '왜 문제인지와 구체적 개선법 1~2문장' },
                          goalValue: { type: Type.STRING, description: '달성 목표 수치' },
                          howToExecute: { type: Type.STRING, description: '다음 판 인게임 실행 방법 1문장' },
                          difficulty: { type: Type.STRING, description: '"easy" | "medium" | "hard"' },
                          actionSteps: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: '라인 푸시·시야·귀환/보유골드·포지셔닝 등 실전 행동 지침 2~3개',
                          },
                          matchExamples: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: '이 문제가 발생한 실제 경기 날짜·상황 사례 1~2개',
                          },
                        },
                        required: [
                          'category',
                          'title',
                          'evidence',
                          'detail',
                          'goalValue',
                          'howToExecute',
                          'difficulty',
                          'actionSteps',
                          'matchExamples',
                        ],
                      },
                      description: '이 멤버가 가장 먼저 고쳐야 할 개인 맞춤 개선 과제 2개',
                    },
                    winFormula: {
                      type: Type.STRING,
                      description: '이 멤버가 이기는 판에서 나오는 핵심 승리 공식 1~2문장',
                    },
                    reboundCue: {
                      type: Type.STRING,
                      description: '이 멤버가 지는 판을 뒤집기 위해 바꿀 단 하나의 습관 1~2문장',
                    },
                  },
                  required: [
                    'memberKey',
                    'memberName',
                    'primaryRole',
                    'grade',
                    'playstyleTitle',
                    'bannerHeadline',
                    'bannerSummary',
                    'keyStrength',
                    'criticalFix',
                    'practiceDrill',
                    'strengths',
                    'criticalFixes',
                    'winFormula',
                    'reboundCue',
                  ],
                },
                description: '출전 기록이 있는 멤버 전원(최대 6인)의 개별 맞춤 처방 및 개인 페이지 코칭',
              },
              tenGameTrainingPlan: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '향후 10경기 단계별 팀 훈련 로드맵 3~4단계',
              },
              recommendedActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: '체크리스트에 바로 등록할 간결한 과제 제목' },
                    targetScope: { type: Type.STRING, description: '"TEAM" 또는 멤버의 정확한 memberKey' },
                    targetName: { type: Type.STRING, description: '"팀 전체" 또는 멤버 displayName' },
                    difficulty: { type: Type.STRING, description: '"easy" | "medium" | "hard"' },
                    goalValue: { type: Type.STRING, description: '구체적 수치 목표' },
                    howToExecute: { type: Type.STRING, description: '인게임 보이스 콜 또는 실행 방법' },
                  },
                  required: ['title', 'targetScope', 'targetName', 'difficulty', 'goalValue', 'howToExecute'],
                },
                description: '체크리스트에 원클릭 등록 가능한 핵심 팀/개인 과제 3~4개',
              },
            },
            required: [
              'headline',
              'executiveSummary',
              'teamIdentity',
              'trendAnalysis',
              'structuralWinFactors',
              'structuralLossCauses',
              'rosterAndDraftStrategy',
              'teamBriefing',
              'playerPrescriptions',
              'tenGameTrainingPlan',
              'recommendedActions',
            ],
          },
        },
      })
    );

    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new CoachAgentError(502, 'GEMINI_EMPTY', 'AI 감독 리포트 응답이 비어 있습니다. 다시 시도해 주세요.');
    }
    const parsed = JSON.parse(rawText) as Omit<AiCoachReport, 'id' | 'createdAt' | 'matchCount'>;
    const validDifficulties = new Set<DifficultyLevel>(['easy', 'medium', 'hard']);
    const normDiff = (d?: string): DifficultyLevel =>
      validDifficulties.has(d as DifficultyLevel) ? (d as DifficultyLevel) : 'medium';

    const matchRosterKey = (rawKey?: string, rawName?: string): string | undefined => {
      const k = (rawKey || '').trim();
      const n = (rawName || '').trim();
      const found = roster.find(
        (r) =>
          (k && (r.memberKey === k || r.displayName === k || r.gameName === k)) ||
          (n && (r.displayName === n || r.gameName === n || r.memberKey === n))
      );
      return found?.memberKey;
    };

    const normalizedPrescriptions = Array.isArray(parsed.playerPrescriptions)
      ? parsed.playerPrescriptions.slice(0, 6).map((p) => {
          const resolvedKey = matchRosterKey(p.memberKey, p.memberName);
          return {
            memberKey: resolvedKey || p.memberKey,
            memberName: String(p.memberName || ''),
            primaryRole: String(p.primaryRole || ''),
            grade: String(p.grade || 'B'),
            keyStrength: String(p.keyStrength || ''),
            criticalFix: String(p.criticalFix || ''),
            practiceDrill: String(p.practiceDrill || ''),
            playstyleTitle: p.playstyleTitle ? String(p.playstyleTitle) : undefined,
            bannerHeadline: p.bannerHeadline ? String(p.bannerHeadline) : undefined,
            bannerSummary: p.bannerSummary ? String(p.bannerSummary) : undefined,
            strengths: Array.isArray(p.strengths)
              ? p.strengths.slice(0, 3).map((s) => ({
                  category: String(s.category || '핵심 강점'),
                  title: String(s.title || ''),
                  evidence: String(s.evidence || ''),
                  detail: String(s.detail || ''),
                  actionSteps: Array.isArray(s.actionSteps)
                    ? s.actionSteps.slice(0, 3).map((x) => String(x)).filter(Boolean)
                    : undefined,
                  matchExamples: Array.isArray(s.matchExamples)
                    ? s.matchExamples.slice(0, 2).map((x) => String(x)).filter(Boolean)
                    : undefined,
                }))
              : undefined,
            criticalFixes: Array.isArray(p.criticalFixes)
              ? p.criticalFixes.slice(0, 3).map((f) => ({
                  category: String(f.category || '개선 과제'),
                  title: String(f.title || ''),
                  evidence: String(f.evidence || ''),
                  detail: String(f.detail || ''),
                  goalValue: String(f.goalValue || '다음 5판 연속 달성'),
                  howToExecute: String(f.howToExecute || ''),
                  difficulty: normDiff(f.difficulty),
                  actionSteps: Array.isArray(f.actionSteps)
                    ? f.actionSteps.slice(0, 3).map((x) => String(x)).filter(Boolean)
                    : undefined,
                  matchExamples: Array.isArray(f.matchExamples)
                    ? f.matchExamples.slice(0, 2).map((x) => String(x)).filter(Boolean)
                    : undefined,
                }))
              : undefined,
            winFormula: p.winFormula ? String(p.winFormula) : undefined,
            reboundCue: p.reboundCue ? String(p.reboundCue) : undefined,
          };
        })
      : [];

    const tb = parsed.teamBriefing;
    const normFeedbackPoints = (arr?: unknown): MatchFeedbackPoint[] =>
      Array.isArray(arr)
        ? arr
            .slice(0, 3)
            .map((item) => {
              const obj = item as Partial<MatchFeedbackPoint>;
              return {
                timestamp: String(obj.timestamp || '최근 경기'),
                topic: String(obj.topic || '운영 핵심'),
                observation: String(obj.observation || ''),
                actionRule: String(obj.actionRule || ''),
              };
            })
            .filter((x) => x.observation.length > 0)
        : [];

    const normalizedPhaseFeedback: AiCoachTeamPhaseFeedback[] | undefined = Array.isArray(
      tb?.phaseFeedback
    )
      ? tb.phaseFeedback
          .slice(0, 3)
          .map((pf) => {
            const pk: 'early' | 'mid' | 'late' =
              pf.phaseKey === 'early' || pf.phaseKey === 'mid' || pf.phaseKey === 'late'
                ? pf.phaseKey
                : 'mid';
            return {
              phaseKey: pk,
              phaseLabel:
                String(pf.phaseLabel || '') ||
                (pk === 'early'
                  ? '초반 라인전'
                  : pk === 'mid'
                    ? '중반 오브젝트·운영'
                    : '후반 한타·마무리'),
              didWellPoints: normFeedbackPoints(pf.didWellPoints),
              mustFixPoints: normFeedbackPoints(pf.mustFixPoints),
            };
          })
          .filter((pf) => pf.didWellPoints.length > 0 || pf.mustFixPoints.length > 0)
      : undefined;

    const normalizedTeamBriefing = tb
      ? {
          bannerTitle: String(tb.bannerTitle || parsed.headline || ''),
          bannerSummary: String(tb.bannerSummary || parsed.executiveSummary || ''),
          growthDirectionTag: String(tb.growthDirectionTag || '오브젝트 · 턴 전환'),
          strengths: Array.isArray(tb.strengths)
            ? tb.strengths.slice(0, 3).map((s) => ({
                category: String(s.category || '팀 강점'),
                title: String(s.title || ''),
                evidence: String(s.evidence || ''),
                detail: String(s.detail || ''),
                actionSteps: Array.isArray(s.actionSteps)
                  ? s.actionSteps.slice(0, 3).map((x) => String(x)).filter(Boolean)
                  : undefined,
                matchExamples: Array.isArray(s.matchExamples)
                  ? s.matchExamples.slice(0, 2).map((x) => String(x)).filter(Boolean)
                  : undefined,
              }))
            : [],
          weaknesses: Array.isArray(tb.weaknesses)
            ? tb.weaknesses.slice(0, 3).map((w) => ({
                category: String(w.category || '핵심 교정'),
                title: String(w.title || ''),
                evidence: String(w.evidence || ''),
                detail: String(w.detail || ''),
                actionSteps: Array.isArray(w.actionSteps)
                  ? w.actionSteps.slice(0, 3).map((x) => String(x)).filter(Boolean)
                  : undefined,
                matchExamples: Array.isArray(w.matchExamples)
                  ? w.matchExamples.slice(0, 2).map((x) => String(x)).filter(Boolean)
                  : undefined,
              }))
            : [],
          voiceCallPromises: Array.isArray(tb.voiceCallPromises)
            ? tb.voiceCallPromises.slice(0, 3).map((v) => ({
                timingTag: String(v.timingTag || '교전 · 오브젝트 전'),
                title: String(v.title || ''),
                voiceScript: String(v.voiceScript || ''),
                whyNow: String(v.whyNow || ''),
                goalValue: String(v.goalValue || '다음 5판 연속 실행'),
                difficulty: normDiff(v.difficulty),
              }))
            : [],
          phaseFeedback:
            normalizedPhaseFeedback && normalizedPhaseFeedback.length > 0
              ? normalizedPhaseFeedback
              : undefined,
        }
      : undefined;

    if (!normalizedTeamBriefing || normalizedPrescriptions.length === 0) {
      throw new CoachAgentError(
        502,
        'GEMINI_INCOMPLETE',
        'AI 감독 리포트가 일부 누락되어 반환되었습니다. 다시 시도해 주세요.'
      );
    }

    return {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      matchCount,
      headline: parsed.headline || `${matchCount}경기 종합 팀 코칭 리포트`,
      executiveSummary: parsed.executiveSummary || '',
      teamIdentity: parsed.teamIdentity || '',
      trendAnalysis: parsed.trendAnalysis || '',
      structuralWinFactors: Array.isArray(parsed.structuralWinFactors) ? parsed.structuralWinFactors.slice(0, 4) : [],
      structuralLossCauses: Array.isArray(parsed.structuralLossCauses) ? parsed.structuralLossCauses.slice(0, 4) : [],
      rosterAndDraftStrategy: Array.isArray(parsed.rosterAndDraftStrategy) ? parsed.rosterAndDraftStrategy.slice(0, 5) : [],
      playerPrescriptions: normalizedPrescriptions,
      tenGameTrainingPlan: Array.isArray(parsed.tenGameTrainingPlan) ? parsed.tenGameTrainingPlan.slice(0, 5) : [],
      recommendedActions: Array.isArray(parsed.recommendedActions)
        ? parsed.recommendedActions.slice(0, 5).map((a) => ({
            title: String(a.title || '').slice(0, 100),
            targetScope: matchRosterKey(a.targetScope, a.targetName) || String(a.targetScope || 'TEAM'),
            targetName: String(a.targetName || '팀 전체'),
            difficulty: normDiff(a.difficulty),
            goalValue: String(a.goalValue || '다음 5경기 연속 달성').slice(0, 80),
            howToExecute: String(a.howToExecute || '').slice(0, 260),
          }))
        : [],
      teamBriefing: normalizedTeamBriefing,
    };
  } catch (err) {
    handleGeminiError(err);
  }
}

export async function askHeadCoach(params: {
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  history: AiCoachChatMessage[];
  question: string;
}): Promise<string> {
  const dossier = buildTeamCoachingDossier(params.matches, params.roster);
  const ai = getGeminiClient();

  const recentHistory = params.history.slice(-10);
  const conversationText = recentHistory
    .map((m) => `${m.role === 'user' ? '팀원 질문' : '수석 감독 답변'}: ${m.content}`)
    .join('\n\n');

  const prompt = [
    conversationText ? `=== 이전 감독실 대화 맥락 ===\n${conversationText}\n` : '',
    `=== 현재 팀원 질문 ===`,
    params.question,
    '',
    `위 질문에 대해 제공된 ${Math.min(100, params.matches.length)}경기 실제 데이터를 직접 인용하여 간결하고 구조적으로 답변해 주세요. (핵심 결론 → 데이터 근거 → 다음 판 인게임 실행법 순서, 마크다운 목록 활용 가능)`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await generateWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: `${HEAD_COACH_SYSTEM_PROMPT}\n\n아래는 이 팀의 실제 누적 자유랭크 데이터입니다. 모든 답변은 반드시 이 데이터에 근거해야 하며 없는 기록을 지어내지 마세요.\n\n${dossier}`,
        },
      })
    );
    const text = (response.text || '').trim();
    if (!text) {
      throw new CoachAgentError(502, 'GEMINI_EMPTY', 'AI 감독의 답변을 받지 못했습니다. 다시 질문해 주세요.');
    }
    return text;
  } catch (err) {
    handleGeminiError(err);
  }
}

export async function generateMatchCompEarlyAnalysis(params: {
  match: AnalyzedMatch;
  enemies: EnemyPlayerSlot[];
  memberChampionPools?: Array<{ role: Role; displayName: string; poolSummary: string }>;
}): Promise<MatchCompEarlyAnalysis> {
  const ai = getGeminiClient();
  const { match, enemies, memberChampionPools } = params;

  const enemyByRole = new Map<Role, EnemyPlayerSlot>();
  enemies.forEach((e) => enemyByRole.set(e.role, e));
  const allyByRole = new Map(match.players.map((p) => [p.role, p]));

  const isBlue = match.ourTeamId === 100;
  const sideLabel = isBlue ? '블루 진영 (선픽 · B1 선점)' : '레드 진영 (후픽 · R5 카운터)';
  const durMin = Math.round(match.gameDurationSec / 60);

  const laneLines = ROLES.map((role) => {
    const ally = allyByRole.get(role);
    const enemy = enemyByRole.get(role);
    const allyDesc = ally
      ? `${ally.displayName} [${ally.championName}] (${ally.kills}/${ally.deaths}/${ally.assists}, 10분 골드 ${formatSigned(ally.goldDiff10)}G / CS ${formatSigned(ally.csDiff10)}, 15분 골드 ${formatSigned(ally.goldDiff15)}G / CS ${formatSigned(ally.csDiff15)}, 방패 ${ally.turretPlates}개, 솔킬 ${ally.soloKills ?? 0}, 고립사 ${ally.isolatedDeaths}, 오브젝트전 데스 ${ally.preObjectiveDeaths})`
      : '정보 없음';
    const enemyDesc = enemy
      ? `[${enemy.championName}] (${enemy.kills}/${enemy.deaths}/${enemy.assists})`
      : '[상대 정보 없음]';
    return `- ${ROLE_LABELS[role]} (${role}): 아군 ${allyDesc}  VS  상대 ${enemyDesc}`;
  }).join('\n');

  const allyBans = (match.bans || [])
    .filter((b) => b.teamId === match.ourTeamId)
    .map((b) => b.championName);
  const enemyBans = (match.bans || [])
    .filter((b) => b.teamId !== match.ourTeamId)
    .map((b) => b.championName);
  const banSection =
    allyBans.length > 0 || enemyBans.length > 0
      ? [
          `[실제 경기 밴(Ban) 기록]`,
          `- 우리 팀 밴: ${allyBans.length > 0 ? allyBans.join(', ') : '없음'}`,
          `- 상대 팀 밴: ${enemyBans.length > 0 ? enemyBans.join(', ') : '없음'}`,
        ].join('\n')
      : `[실제 경기 밴 기록]: 미수집 (진영과 10챔피언 구도 중심으로 밴픽 복기 시뮬레이션 진행)`;

  const poolSection =
    memberChampionPools && memberChampionPools.length > 0
      ? [
          `[우리 팀원 실제 주력 챔피언 풀 (대안 픽 What-If 추천 시 우선 참고)]`,
          ...memberChampionPools.map(
            (p) => `- ${ROLE_LABELS[p.role]} ${p.displayName}: ${p.poolSummary}`
          ),
        ].join('\n')
      : '';

  const allObjectives = (match.objectiveWindows || [])
    .map((o) => {
      const m = Math.floor(o.timestampSec / 60);
      const s = Math.floor(o.timestampSec % 60);
      return `${m}:${String(s).padStart(2, '0')} ${o.objectiveType} (${o.securedByUs ? '아군 확보' : '상대 확보'}, 합류 ${o.allyNearCount ?? 0}v${o.enemyNearCount ?? 0}, 60초전 와드 ${o.allyWardsPlaced60s})`;
    })
    .join(', ');

  const earlySkirmishDesc =
    match.earlySkirmishes.length > 0
      ? match.earlySkirmishes
          .slice(0, 5)
          .map((sk) => {
            const m = Math.floor(sk.timestampSec / 60);
            const s = Math.floor(sk.timestampSec % 60);
            return `${m}:${String(sk.timestampSec % 60).padStart(2, '0')} ${sk.locationZone} (${sk.allyParticipants}v${sk.enemyParticipants}, ${sk.killsForUs}:${sk.killsForEnemy})`;
          })
          .join(' / ')
      : '초반 15분 이내 대규모 교전 없음';

  const totalIsoDeaths = match.players.reduce((s, p) => s + (p.isolatedDeaths || 0), 0);
  const totalPreObjDeaths = match.players.reduce((s, p) => s + (p.preObjectiveDeaths || 0), 0);

  const prompt = [
    `아래는 우리 팀의 자유랭크 5:5 단일 경기 밴픽(10챔피언 + 밴)과 실제 경기 흐름 데이터입니다.`,
    `LCK 1군 밴픽 수석 코치이자 해설위원처럼, 실제 밴픽 화면을 중계하듯 스토리텔링하고 "이 조합으로 했어야만 한 플레이 vs 실제 실행 여부" 및 "더 좋았을 법한 조합(What-If 대안 픽)"까지 깊이 있게 분석해 주세요.`,
    ``,
    `[경기 개요]`,
    `- 진영: ${sideLabel} | 결과: ${match.win ? '승리' : '패배'} (${durMin}분) | 15분 팀 골드 격차: ${formatSigned(match.goldDiff15)}G`,
    `- 팀 고립 데스 합계: ${totalIsoDeaths}회 | 오브젝트 직전 데스 합계: ${totalPreObjDeaths}회`,
    `- 오브젝트 타임라인: ${allObjectives || '기록 없음'}`,
    `- 초반 교전: ${earlySkirmishDesc}`,
    match.throwPoint ? `- 역전 분기점: ${match.throwPoint.summary}` : '',
    ``,
    banSection,
    ``,
    `[5:5 라인별 매치업 및 실제 10분/15분 격차]`,
    laneLines,
    poolSection ? `\n${poolSection}` : '',
    ``,
    `작성 지침:`,
    `1. [draftStorySteps] 실제 LCK 밴픽 중계처럼 정확히 5단계로 스토리텔링하세요:`,
    `   - 1단계 (phaseLabel: "밴 페이즈", turnTag: "BAN 1~10"): 실제 밴 목록(없다면 핵심 견제 구도)을 짚으며 양 팀이 지우려 한 변수 해석`,
    `   - 2단계 (phaseLabel: "오프닝 · 선픽 구도", turnTag: "B1 · R1-R2"): 블루 선픽과 레드 1·2픽 맞대응의 의도(주도권·플렉스·바텀 시너지 등)`,
    `   - 3단계 (phaseLabel: "코어 조합 형성", turnTag: "B2-B3 · R3"): 양 팀의 조합 정체성(돌진/포킹/밸류/스플릿)이 굳어지는 핵심 시너지`,
    `   - 4단계 (phaseLabel: "승부수 · 후픽 카운터", turnTag: "B4-B5 · R4-R5"): 마지막 카운터 카드와 라인 상성 완성, 여기서 생긴 조합의 구멍 또는 승부수`,
    `   - 5단계 (phaseLabel: "최종 밴픽 판정", turnTag: "FINAL"): 게임 시계(누가 급한 팀인지), 실행 난이도, 승리 조건 총정리`,
    `   ※ highlightChampions에는 해당 단계에서 언급하는 챔피언의 정확한 영문 ID(예: "Ahri", "LeeSin", "KSante", "Nautilus")를 2~4개 넣으세요.`,
    `2. [mustDoPlays (정확히 3개) & mustAvoidPlays (정확히 2개)]:`,
    `   - 이 10개 챔피언 구도에서만 성립하는 "했어야만 한 플레이"와 "절대 피했어야 할 플레이"를 구체적으로 작성하고, 실제 경기 수치(15분 골드차, 오브젝트, 고립사 등)와 대조해 executionStatus(executed/partial/missed)와 actualEvidence를 채우세요.`,
    `3. [whatIfAlternatives (2~3개)]:`,
    `   - 우리 조합의 구멍(앞라인, 이니시, AP/AD 밸런스, 사거리, 상대 카운터 대응 등)을 가장 극적으로 메워줄 수 있었던 현실적인 대안 픽을 제안하세요.`,
    `   - suggestedChampion은 정확한 영문 챔피언 ID(예: "Nautilus", "Orianna", "Ornn", "Maokai")로 적고, 위 팀원 주력 챔피언 풀에 있는 챔프라면 rosterFitNote에 그 근거를 반드시 언급하세요.`,
    `4. [laneMatchupTips]: 반드시 TOP, JUG, MID, ADC, SUP 순서로 정확히 5개를 작성하세요.`,
    `5. 뻔한 일반론("CS를 잘 챙겨라", "와드를 박아라")은 절대 금지하고, 챔피언 스킬·사거리·레벨/코어 스파이크에 근거해 날카롭게 작성하세요.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await generateWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            '당신은 리그 오브 레전드 LCK 1군 밴픽 수석 코치 겸 해설위원입니다. 10챔피언 조합과 밴 기록을 보고 실제 밴픽 심리전을 생생하게 스토리텔링하며, 승리 조건(Must-Do/Must-Avoid), 실제 실행 대조, 그리고 더 좋았을 대안 픽(What-If)을 날카롭고 실전적인 한국어로 제시합니다.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: '이 5:5 밴픽 구도의 핵심을 압축한 1문장 헤드라인',
              },
              draftVerdictBadge: {
                type: Type.STRING,
                description: '짧은 밴픽 총평 배지 (예: "후반 밸류 우세 · 실행 난이도 높음")',
              },
              draftScoreAlly: {
                type: Type.INTEGER,
                description: '우리 팀 조합 완성도 점수 (50~95 사이 정수)',
              },
              draftScoreEnemy: {
                type: Type.INTEGER,
                description: '상대 팀 조합 완성도 점수 (50~95 사이 정수)',
              },
              executionDifficulty: {
                type: Type.STRING,
                description: 'low | medium | high',
              },
              executionDifficultyNote: {
                type: Type.STRING,
                description: '우리 조합 실행 난이도 해설 1문장',
              },
              allyCompIdentity: {
                type: Type.STRING,
                description: '우리 5챔피언 조합 콘셉트·핵심 시너지·강한 타이밍 (1~2문장)',
              },
              enemyCompIdentity: {
                type: Type.STRING,
                description: '상대 5챔피언 조합 콘셉트·위협 시너지·강한 타이밍 (1~2문장)',
              },
              earlyWinCondition: {
                type: Type.STRING,
                description: '1~14분 초반 승리 플랜 및 주도권 확보 방법 (2문장)',
              },
              actualVsPlanReview: {
                type: Type.STRING,
                description: '이상적 밴픽 플랜 대비 이번 경기 실제 흐름 평가 (1~2문장)',
              },
              junglePathingPlan: {
                type: Type.STRING,
                description: '아군 정글의 추천 첫 캠프~3/4렙 동선 및 첫 바위게·갱킹 방향 (2문장)',
              },
              strongSideTarget: {
                type: Type.STRING,
                description: '초반 힘을 실어야 할 강사이드 라인과 구체적 이득 목표 (1~2문장)',
              },
              weakSideSurvivalPlan: {
                type: Type.STRING,
                description: '약사이드가 버텨야 하는 웨이브·귀환·시야 운용법 (1~2문장)',
              },
              firstObjectivePlan: {
                type: Type.STRING,
                description: '첫 용(5분) vs 첫 공허 유충(6분) 우선순위 및 합류 콜 기준 (2문장)',
              },
              earlyDangerWatchouts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '1~14분 상대 조합에서 반드시 경계해야 할 핵심 위험 타이밍 2~3가지',
              },
              draftStorySteps: {
                type: Type.ARRAY,
                description: 'LCK 중계 스타일 5단계 밴픽 스토리텔링',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    phaseLabel: { type: Type.STRING },
                    turnTag: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    narrative: { type: Type.STRING },
                    highlightChampions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    tacticalNote: { type: Type.STRING },
                    tone: { type: Type.STRING, description: 'ally | enemy | neutral' },
                  },
                  required: [
                    'stepNumber',
                    'phaseLabel',
                    'turnTag',
                    'headline',
                    'narrative',
                    'highlightChampions',
                    'tacticalNote',
                    'tone',
                  ],
                },
              },
              mustDoPlays: {
                type: Type.ARRAY,
                description: '이 조합으로 반드시 했어야만 한 핵심 플레이 3가지',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    executionStatus: { type: Type.STRING, description: 'executed | partial | missed' },
                    actualEvidence: { type: Type.STRING },
                  },
                  required: ['title', 'detail', 'executionStatus', 'actualEvidence'],
                },
              },
              mustAvoidPlays: {
                type: Type.ARRAY,
                description: '이 조합으로 절대 피했어야 할 플레이 2가지',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    executionStatus: { type: Type.STRING, description: 'executed | partial | missed' },
                    actualEvidence: { type: Type.STRING },
                  },
                  required: ['title', 'detail', 'executionStatus', 'actualEvidence'],
                },
              },
              whatIfAlternatives: {
                type: Type.ARRAY,
                description: '더 좋았을 법한 대안 픽 2~3개',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING, description: 'TOP | JUG | MID | ADC | SUP' },
                    originalChampion: { type: Type.STRING },
                    suggestedChampion: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    impactSummary: { type: Type.STRING },
                    rosterFitNote: { type: Type.STRING },
                  },
                  required: [
                    'role',
                    'originalChampion',
                    'suggestedChampion',
                    'reason',
                    'impactSummary',
                  ],
                },
              },
              synergyPairs: {
                type: Type.ARRAY,
                description: '우리 조합의 핵심 시너지 페어 2개',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pairLabel: { type: Type.STRING },
                    champions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    note: { type: Type.STRING },
                  },
                  required: ['pairLabel', 'champions', 'note'],
                },
              },
              laneMatchupTips: {
                type: Type.ARRAY,
                description: 'TOP, JUG, MID, ADC, SUP 5개 라인별 1:1 초반 상성 팁',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING, description: 'TOP | JUG | MID | ADC | SUP' },
                    advantage: { type: Type.STRING, description: 'ally | even | enemy' },
                    advantageLabel: {
                      type: Type.STRING,
                      description: '짧은 상성 판정 (예: 초반 주도권, 6렙 전 열세, 반반 성장)',
                    },
                    earlyTip: {
                      type: Type.STRING,
                      description: '해당 1:1 매치업의 1~14분 실전 운영 팁 1문장 (스킬·웨이브·타이밍 중심)',
                    },
                  },
                  required: ['role', 'advantage', 'advantageLabel', 'earlyTip'],
                },
              },
            },
            required: [
              'headline',
              'draftVerdictBadge',
              'draftScoreAlly',
              'draftScoreEnemy',
              'executionDifficulty',
              'executionDifficultyNote',
              'allyCompIdentity',
              'enemyCompIdentity',
              'earlyWinCondition',
              'actualVsPlanReview',
              'junglePathingPlan',
              'strongSideTarget',
              'weakSideSurvivalPlan',
              'firstObjectivePlan',
              'earlyDangerWatchouts',
              'draftStorySteps',
              'mustDoPlays',
              'mustAvoidPlays',
              'whatIfAlternatives',
              'synergyPairs',
              'laneMatchupTips',
            ],
          },
        },
      })
    );

    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new CoachAgentError(502, 'GEMINI_EMPTY', '조합 분석 응답이 비어 있습니다. 다시 시도해 주세요.');
    }

    const normalizeRole = (raw?: string): Role | null => {
      const upper = String(raw || '').toUpperCase();
      if (upper === 'TOP') return 'TOP';
      if (upper === 'JUG' || upper === 'JUNGLE') return 'JUG';
      if (upper === 'MID' || upper === 'MIDDLE') return 'MID';
      if (upper === 'ADC' || upper === 'BOT' || upper === 'BOTTOM') return 'ADC';
      if (upper === 'SUP' || upper === 'SUPPORT' || upper === 'UTILITY') return 'SUP';
      return null;
    };

    interface RawLaneTip {
      role?: string;
      advantage?: string;
      advantageLabel?: string;
      earlyTip?: string;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parsed = JSON.parse(rawText) as Record<string, any>;

    const rawTipByRole = new Map<Role, RawLaneTip>();
    ((parsed.laneMatchupTips || []) as RawLaneTip[]).forEach((t) => {
      const r = normalizeRole(t.role);
      if (r) rawTipByRole.set(r, t);
    });

    const laneMatchupTips = ROLES.map((role) => {
      const tip = rawTipByRole.get(role);
      const allyChamp = allyByRole.get(role)?.championName || 'Unknown';
      const enemyChamp = enemyByRole.get(role)?.championName || 'Unknown';
      const adv =
        tip?.advantage === 'ally' || tip?.advantage === 'enemy' || tip?.advantage === 'even'
          ? tip.advantage
          : 'even';
      return {
        role,
        allyChampion: allyChamp,
        enemyChampion: enemyChamp,
        advantage: adv as 'ally' | 'even' | 'enemy',
        advantageLabel: String(
          tip?.advantageLabel ||
            (adv === 'ally' ? '초반 우세' : adv === 'enemy' ? '초반 열세' : '반반 구도')
        ),
        earlyTip: String(
          tip?.earlyTip || '초반 웨이브 주도권과 정글 위치에 맞춰 무리 없는 딜교환을 유지하세요.'
        ),
      };
    });

    const clampDraftScore = (v: unknown, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(40, Math.min(98, Math.round(n))) : fallback;
    };

    const execDiff =
      parsed.executionDifficulty === 'low' ||
      parsed.executionDifficulty === 'medium' ||
      parsed.executionDifficulty === 'high'
        ? parsed.executionDifficulty
        : 'medium';

    const normalizeStatus = (s: unknown): 'executed' | 'partial' | 'missed' =>
      s === 'executed' || s === 'partial' || s === 'missed' ? s : 'partial';

    const draftStorySteps = Array.isArray(parsed.draftStorySteps)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.draftStorySteps.slice(0, 6).map((st: any, i: number) => ({
          stepNumber: Number(st.stepNumber || i + 1),
          phaseLabel: String(st.phaseLabel || `단계 ${i + 1}`),
          turnTag: String(st.turnTag || `STEP ${i + 1}`),
          headline: String(st.headline || ''),
          narrative: String(st.narrative || ''),
          highlightChampions: Array.isArray(st.highlightChampions)
            ? st.highlightChampions.map((c: unknown) => String(c)).filter(Boolean)
            : [],
          tacticalNote: String(st.tacticalNote || ''),
          tone: (st.tone === 'ally' || st.tone === 'enemy' ? st.tone : 'neutral') as
            | 'ally'
            | 'enemy'
            | 'neutral',
        }))
      : [];

    const mustDoPlays = Array.isArray(parsed.mustDoPlays)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.mustDoPlays.slice(0, 4).map((p: any) => ({
          title: String(p.title || ''),
          detail: String(p.detail || ''),
          executionStatus: normalizeStatus(p.executionStatus),
          actualEvidence: String(p.actualEvidence || ''),
        }))
      : [];

    const mustAvoidPlays = Array.isArray(parsed.mustAvoidPlays)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.mustAvoidPlays.slice(0, 3).map((p: any) => ({
          title: String(p.title || ''),
          detail: String(p.detail || ''),
          executionStatus: normalizeStatus(p.executionStatus),
          actualEvidence: String(p.actualEvidence || ''),
        }))
      : [];

    const whatIfAlternatives = Array.isArray(parsed.whatIfAlternatives)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.whatIfAlternatives
          .slice(0, 3)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((w: any) => {
            const role = normalizeRole(w.role) || 'SUP';
            return {
              role,
              originalChampion: String(
                w.originalChampion || allyByRole.get(role)?.championName || 'Unknown'
              ),
              suggestedChampion: String(w.suggestedChampion || 'Nautilus'),
              reason: String(w.reason || ''),
              impactSummary: String(w.impactSummary || ''),
              rosterFitNote: w.rosterFitNote ? String(w.rosterFitNote) : undefined,
            };
          })
      : [];

    const synergyPairs = Array.isArray(parsed.synergyPairs)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.synergyPairs.slice(0, 3).map((sp: any) => ({
          pairLabel: String(sp.pairLabel || ''),
          champions: Array.isArray(sp.champions)
            ? sp.champions.map((c: unknown) => String(c)).filter(Boolean)
            : [],
          note: String(sp.note || ''),
        }))
      : [];

    return {
      matchId: match.matchId,
      createdAt: new Date().toISOString(),
      draftVersion: 2,
      headline: String(parsed.headline || '5:5 밴픽 & 조합 스토리텔링 분석'),
      draftVerdictBadge: String(parsed.draftVerdictBadge || '조합 밸런스 분석'),
      draftScoreAlly: clampDraftScore(parsed.draftScoreAlly, 75),
      draftScoreEnemy: clampDraftScore(parsed.draftScoreEnemy, 75),
      executionDifficulty: execDiff,
      executionDifficultyNote: String(parsed.executionDifficultyNote || ''),
      allyCompIdentity: String(parsed.allyCompIdentity || ''),
      enemyCompIdentity: String(parsed.enemyCompIdentity || ''),
      earlyWinCondition: String(parsed.earlyWinCondition || ''),
      actualVsPlanReview: String(parsed.actualVsPlanReview || ''),
      junglePathingPlan: String(parsed.junglePathingPlan || ''),
      strongSideTarget: String(parsed.strongSideTarget || ''),
      weakSideSurvivalPlan: String(parsed.weakSideSurvivalPlan || ''),
      firstObjectivePlan: String(parsed.firstObjectivePlan || ''),
      earlyDangerWatchouts: Array.isArray(parsed.earlyDangerWatchouts)
        ? parsed.earlyDangerWatchouts.slice(0, 3).map((s: unknown) => String(s))
        : [],
      laneMatchupTips,
      draftStorySteps,
      mustDoPlays,
      mustAvoidPlays,
      whatIfAlternatives,
      synergyPairs,
    };
  } catch (err) {
    handleGeminiError(err);
  }
}

/**
 * Generates a deeply grounded, timestamped single-match AI coaching review covering:
 * 1) Each of the 5 allied players (2-3 concrete didWell + 2-3 concrete mustFix items with exact timestamps & action rules)
 * 2) Each objective encounter's 4 situational phases (setup, convergence, execution, aftermath) + next-time voice call
 */
export async function generateMatchDeepReview(params: {
  match: AnalyzedMatch;
}): Promise<MatchDeepReview> {
  const ai = getGeminiClient();
  const { match } = params;

  const fmtClock = (sec: number) => {
    const s = Math.max(0, Math.round(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const OBJ_KR: Record<string, string> = {
    VOID_GRUB: '공허 유충',
    DRAGON: '드래곤',
    RIFT_HERALD: '협곡의 전령',
    BARON_NASHOR: '바론 내셔',
  };

  const enemyByRole = new Map<Role, EnemyPlayerSlot>();
  (match.enemies || []).forEach((e) => enemyByRole.set(e.role, e));

  const durMin = Math.round(match.gameDurationSec / 60);
  const sideLabel = match.ourTeamId === 100 ? '블루 진영' : '레드 진영';

  // Detailed per-player dossier including exact chronological deaths, unspent gold, ward & lane numbers
  const playerBlocks = match.players
    .map((p) => {
      const opp = enemyByRole.get(p.role);
      const myDeaths = match.deathEvents
        .filter(
          (d) =>
            (p.memberKey && d.victimMemberKey === p.memberKey) ||
            d.victimRole === p.role
        )
        .sort((a, b) => a.timestampSec - b.timestampSec);

      const deathLines =
        myDeaths.length > 0
          ? myDeaths
              .map((d) => {
                const tags = [
                  d.nearObjective ? `오브젝트(${OBJ_KR[d.objectiveType || ''] || '오브젝트'}) 직전` : '',
                  d.isIsolated ? '단독고립' : '',
                  d.deathQuality === 'value'
                    ? '가치교환'
                    : d.deathQuality === 'costly'
                      ? '무이득데스'
                      : '교환',
                  d.unspentGoldAtDeath && d.unspentGoldAtDeath >= 1000
                    ? `사망시 ${d.unspentGoldAtDeath.toLocaleString()}G 미귀환`
                    : '',
                ]
                  .filter(Boolean)
                  .join('/');
                const killerPart = d.killerChampion ? ` ← 상대 ${d.killerChampion}` : '';
                return `${fmtClock(d.timestampSec)} ${d.zoneLabel}${killerPart} [${tags}] (${d.tradeSummary || ''})`;
              })
              .join(' ; ')
          : '데스 0회';

      const hoardNote = p.peakGoldHoard
        ? `귀환지연 ${p.goldHoardMinutes}분(최대 ${p.peakGoldHoard.minute}분 시점 ${p.peakGoldHoard.gold.toLocaleString()}G 미귀환)`
        : `귀환지연 ${p.goldHoardMinutes}분`;

      const firstCoreStr = p.firstCoreSec
        ? `${fmtClock(p.firstCoreSec)} ${p.firstCoreItemName}`
        : '미집계';

      return [
        `- [${p.role}] ${p.displayName} (${p.championName} vs 상대 ${opp ? `${opp.championName} ${opp.kills}/${opp.deaths}/${opp.assists}` : '미상'}):`,
        `  KDA ${p.kills}/${p.deaths}/${p.assists} | KP ${p.killParticipation}% | 한타생존 ${p.teamfightSurvivalRate ?? '-'}% | 유효딜 ${p.effectiveDamageRatio ?? '-'}% | 딜효율 ${p.damagePerGoldRatio}x | 포탑딜 ${(p.damageDealtToTurrets ?? 0).toLocaleString()} | 오브젝트딜 ${(p.damageDealtToObjectives ?? 0).toLocaleString()} | CC ${p.timeCCingOthers ?? 0}초`,
        `  라인전: 10분 ${formatSigned(p.goldDiff10)}G(CS ${formatSigned(p.csDiff10)}) / 15분 ${formatSigned(p.goldDiff15)}G(CS ${formatSigned(p.csDiff15)}, XP ${formatSigned(p.xpDiff15)}) | 포탑방패 ${p.turretPlates}개 | 솔로킬 ${p.soloKills ?? 0} | CSPM ${p.cspm ?? '-'} | 1코어 ${firstCoreStr}`,
        `  시야·정비: 제어와드 ${p.controlWardsBought}개 | 와드설치 ${p.wardsPlaced} / 제거 ${p.wardsKilled} | VSPM ${p.vspm} | ${hoardNote}`,
        `  데스 타임라인: ${deathLines}`,
      ].join('\n');
    })
    .join('\n');

  // Detailed per-objective 4-phase & player-level dossier
  const objectiveBlocks = match.objectiveWindows
    .map((ow, idx) => {
      const label =
        ow.objectiveType === 'VOID_GRUB' && (ow.monsterCount || 1) > 1
          ? `${OBJ_KR[ow.objectiveType]} (${ow.allySecuredCount ?? 0}/${ow.monsterCount})`
          : OBJ_KR[ow.objectiveType] || ow.objectiveType;
      const pd = ow.playerDetails;
      return [
        `#${idx} [${fmtClock(ow.timestampSec)}] ${label} — 결과: ${ow.securedByUs ? '아군 확보' : '상대 상실'} (${ow.outcomeLabel || ''}) | 마무리: ${ow.aftermathLabel || ''}`,
        `  01 시야: 아군 ${ow.allyWardsPlaced60s}설치/${ow.allyWardsCleared60s}제거 vs 상대 ${ow.enemyWardsPlaced60s}설치 (${ow.setupPhase?.summary || ''})`,
        pd
          ? `     와드기여: ${pd.wardContributors.length > 0 ? pd.wardContributors.join(', ') : '없음'} | 둥지시야 0회: ${pd.zeroWardAllies.join(', ') || '없음'}`
          : '',
        pd ? `     웨이브 선푸시: ${pd.wavePushSummary}` : '',
        `  02 합류: 아군 ${ow.allyNearCount ?? '?'}명 vs 상대 ${ow.enemyNearCount ?? '?'}명 (${ow.convergencePhase?.summary || ''})`,
        pd
          ? `     합류: ${pd.allyNearNames.join(', ') || '미상'} | 멀리 잔류: ${pd.allyFarNotes.join(', ') || '없음'}`
          : '',
        pd && pd.unspentGoldHolders.length > 0
          ? `     미귀환 보유골드(정비 누락 의심): ${pd.unspentGoldHolders.join(', ')}`
          : '',
        pd && pd.prePickActors.length > 0
          ? `     직전 킬/데스 사건: ${pd.prePickActors.join(' / ')}`
          : '',
        `  03 결판: ${ow.executionPhase?.summary || ''}`,
        `  04 직후 마무리: ${ow.aftermathPhase?.summary || ''}${pd && pd.aftermathActors.length > 0 ? ` | 사건: ${pd.aftermathActors.join(' / ')}` : ''}`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const missBlocks = (match.missedOpportunities || [])
    .map((mo) => `- ${fmtClock(mo.timestampSec)} [${mo.typeLabel}] ${mo.situationEvidence}`)
    .join('\n');

  const roleScorecardBlocks = evaluateMatchRoleScorecards(match)
    .map((sc) => formatRoleScorecardForPrompt(sc))
    .join('\n');

  const prompt = [
    `아래는 우리 팀의 단일 자유랭크 5:5 경기 정밀 타임라인 도시에 및 포지션별 필수 성공 기준 성적표입니다.`,
    `LCK 1군 전담 코치로서 추상적인 1줄 일반론을 완전히 배제하고, 각 포지션이 반드시 수행해야 할 역할 기준(표준 목표 vs 상대 맞라이너 우열)과 실제 타임스탬프 팩트에 근거한 구체적 코칭을 작성해 주세요.`,
    ``,
    `[경기 개요]`,
    `- 날짜: ${formatKstDateTime(match.gameCreation)} | ${sideLabel} | 결과: ${match.win ? '승리' : '패배'} (${durMin}분) | 15분 골드 격차: ${formatSigned(match.goldDiff15)}G`,
    match.throwPoint ? `- 역전 분기점: ${match.throwPoint.summary}` : '',
    missBlocks ? `[놓친 턴/기회]\n${missBlocks}` : '',
    ``,
    `[포지션별 필수 성공 기준 & 상대 맞라이너 비교 성적표]`,
    roleScorecardBlocks,
    ``,
    `[아군 5인 상세 타임라인 기록]`,
    playerBlocks,
    ``,
    `[오브젝트 4단계 정밀 기록 (총 ${match.objectiveWindows.length}건, 인덱스 0~${Math.max(0, match.objectiveWindows.length - 1)})]`,
    objectiveBlocks || '오브젝트 기록 없음',
    ``,
    `필수 작성 규칙:`,
    `1. playerReviews는 아군 5명 전원(TOP, JUG, MID, ADC, SUP 순서)에 대해 작성하세요.`,
    `2. 각 선수의 didWellPoints는 정확히 2~3개, mustFixPoints는 정확히 2~3개로 세분화하되, 반드시 위 [포지션별 필수 성공 기준 성적표]에서 상대 맞라이너에게 우위였거나 표준을 충족한 역할 의무(잘한 점)와, 표준 미달이거나 표준은 채웠어도 상대 맞라이너에게 밀린 역할 의무(고칠 점 — 예: 서폿 VSPM 1.28 vs 상대 2.04, 미드 KP 열세, 원딜 한타 생존·CS 미달)를 핵심 근거로 연결하세요.`,
    `3. 모든 항목은 반드시 timestamp(예: "16:37 전령 직전", "22:55 바론 강가", "초반 6~10분"), topic(예: "서폿 시야 열세", "웨이브 선푸시", "귀환·보유골드 정비", "사이드 포탑 압박", "한타 생존·포지션"), observation(포지션 기준·상대 비교 수치와 실제 타임라인 근거 1~2문장), actionRule(다음 판 즉시 실행할 구체적 지침 1문장)을 채우세요.`,
    `4. "와드 부족", "고립사 주의", "CS 보강" 같은 뻔하고 추상적인 문장은 금지합니다. 반드시 '내 수치 vs 표준/상대 수치'와 '몇 분 어떤 상황(미귀환 골드·웨이브 밀림·둥지 와드 0회·선데스)'을 함께 짚어 쓰세요.`,
    `5. objectiveReviews는 위 오브젝트 기록 #0 ~ #${Math.max(0, match.objectiveWindows.length - 1)} 각각에 1:1 대응되게 작성하세요. 성공한 오브젝트는 어떤 사전 준비(선푸시·선시야·합류·포탑 전환) 덕분에 성공했는지와 재현법을, 실패한 오브젝트는 누가 시야·라인 푸시·귀환 정비·합류에서 무엇을 먼저 했어야 했는지를 구체적으로 짚어주세요.`,
  ]
    .filter(Boolean)
    .join('\n');

  const feedbackPointSchema = {
    type: Type.OBJECT,
    properties: {
      timestamp: {
        type: Type.STRING,
        description: '실제 경기 시각 또는 구간 근거 (예: 16:37 전령, 22:55 3용 직전, 초반 5~10분)',
      },
      topic: {
        type: Type.STRING,
        description: '세부 영역 2~8자 (예: 웨이브 선푸시, 시야 장악, 귀환·체력 정비, 합류 타이밍, 교전 포지션, 추격 절제)',
      },
      observation: {
        type: Type.STRING,
        description: '실제 타임라인 팩트에 근거한 구체적 상황 진단 (1~2문장)',
      },
      actionRule: {
        type: Type.STRING,
        description: '다음 판에 유지하거나 즉시 고칠 구체적 행동 지침 (1문장)',
      },
    },
    required: ['timestamp', 'topic', 'observation', 'actionRule'],
  };

  try {
    const response = await generateWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            '당신은 리그 오브 레전드 프로팀 수석 비디오 분석 코치입니다. 경기 타임라인의 시야, 웨이브 선푸시, 귀환·보유골드 정비, 합류 인원, 데스 시각을 정밀하게 읽어 선수별 잘한 점/고칠 점과 오브젝트 4단계 피드백을 구체적이고 날카로운 한국어로 작성합니다.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchHeadline: {
                type: Type.STRING,
                description: '이 경기의 승패를 가른 핵심 턴·원인을 압축한 1문장 총평',
              },
              playerReviews: {
                type: Type.ARRAY,
                description: '아군 5명 전원의 세분화 개인 복기',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING, description: 'TOP | JUG | MID | ADC | SUP' },
                    summaryHeadline: {
                      type: Type.STRING,
                      description: '이 선수의 이번 경기 핵심 평가 1문장',
                    },
                    didWellPoints: {
                      type: Type.ARRAY,
                      items: feedbackPointSchema,
                      description: '실제 타임스탬프 근거 기반 잘한 점 2~3개',
                    },
                    mustFixPoints: {
                      type: Type.ARRAY,
                      items: feedbackPointSchema,
                      description: '실제 타임스탬프 근거 기반 고칠 점 2~3개',
                    },
                  },
                  required: ['role', 'summaryHeadline', 'didWellPoints', 'mustFixPoints'],
                },
              },
              objectiveReviews: {
                type: Type.ARRAY,
                description: '각 오브젝트(#0..N-1)별 4단계 심층 복기',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    objectiveIndex: { type: Type.INTEGER, description: '0부터 시작하는 오브젝트 인덱스' },
                    tacticalVerdict: {
                      type: Type.STRING,
                      description: '이 오브젝트의 진짜 성공/실패 원인을 선수 행동 중심으로 짚은 1문장',
                    },
                    setupNote: {
                      type: Type.STRING,
                      description: '01 시야·자리잡기 단계 상세 코칭 (와드 기여/누락자, 라인 웨이브 선푸시 여부 포함)',
                    },
                    convergenceNote: {
                      type: Type.STRING,
                      description: '02 인원 합류·구도 단계 상세 코칭 (미합류 라인, 미귀환 골드 정비, 직전 선데스/선킬 포함)',
                    },
                    executionNote: {
                      type: Type.STRING,
                      description: '03 확보·결판 단계 상세 코칭 (성공 재현 요인 또는 상실 결정타)',
                    },
                    aftermathNote: {
                      type: Type.STRING,
                      description: '04 직후 마무리 단계 상세 코칭 (포탑 전환, 안전 이탈, 또는 무리한 추격 반납 평가)',
                    },
                    nextTimeCall: {
                      type: Type.STRING,
                      description: '다음 판 같은 오브젝트 45초 전 팀이 바로 써먹을 보이스 콜·행동 규칙 1문장',
                    },
                  },
                  required: [
                    'objectiveIndex',
                    'tacticalVerdict',
                    'setupNote',
                    'convergenceNote',
                    'executionNote',
                    'aftermathNote',
                    'nextTimeCall',
                  ],
                },
              },
            },
            required: ['matchHeadline', 'playerReviews', 'objectiveReviews'],
          },
        },
      })
    );

    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new CoachAgentError(502, 'GEMINI_EMPTY', '경기 심층 복기 응답이 비어 있습니다. 다시 시도해 주세요.');
    }

    interface RawPlayerReview {
      role?: string;
      summaryHeadline?: string;
      didWellPoints?: Partial<MatchFeedbackPoint>[];
      mustFixPoints?: Partial<MatchFeedbackPoint>[];
    }
    interface RawObjectiveReview {
      objectiveIndex?: number;
      tacticalVerdict?: string;
      setupNote?: string;
      convergenceNote?: string;
      executionNote?: string;
      aftermathNote?: string;
      nextTimeCall?: string;
    }

    const parsed = JSON.parse(rawText) as {
      matchHeadline?: string;
      playerReviews?: RawPlayerReview[];
      objectiveReviews?: RawObjectiveReview[];
    };

    const normalizeRole = (raw?: string): Role | null => {
      const upper = String(raw || '').toUpperCase();
      if (upper === 'TOP') return 'TOP';
      if (upper === 'JUG' || upper === 'JUNGLE') return 'JUG';
      if (upper === 'MID' || upper === 'MIDDLE') return 'MID';
      if (upper === 'ADC' || upper === 'BOT' || upper === 'BOTTOM') return 'ADC';
      if (upper === 'SUP' || upper === 'SUPPORT' || upper === 'UTILITY') return 'SUP';
      return null;
    };

    const normPoints = (arr?: Partial<MatchFeedbackPoint>[]): MatchFeedbackPoint[] =>
      Array.isArray(arr)
        ? arr
            .slice(0, 3)
            .map((pt) => ({
              timestamp: String(pt.timestamp || '경기 전반'),
              topic: String(pt.topic || '운영'),
              observation: String(pt.observation || ''),
              actionRule: String(pt.actionRule || ''),
            }))
            .filter((pt) => pt.observation.length > 0)
        : [];

    const rawPlayerByRole = new Map<Role, RawPlayerReview>();
    (parsed.playerReviews || []).forEach((pr) => {
      const r = normalizeRole(pr.role);
      if (r) rawPlayerByRole.set(r, pr);
    });

    const playerReviews: MatchPlayerDeepReview[] = match.players.map((p) => {
      const found = rawPlayerByRole.get(p.role);
      return {
        role: p.role,
        memberKey: p.memberKey,
        displayName: p.displayName,
        championName: p.championName,
        summaryHeadline: String(
          found?.summaryHeadline || `${p.championName} ${p.kills}/${p.deaths}/${p.assists} 타임라인 복기`
        ),
        didWellPoints: normPoints(found?.didWellPoints),
        mustFixPoints: normPoints(found?.mustFixPoints),
      };
    });

    const rawObjByIdx = new Map<number, RawObjectiveReview>();
    (parsed.objectiveReviews || []).forEach((or, i) => {
      const idx = typeof or.objectiveIndex === 'number' ? or.objectiveIndex : i;
      rawObjByIdx.set(idx, or);
    });

    const objectiveReviews: MatchObjectiveDeepReview[] = match.objectiveWindows.map((ow, idx) => {
      const found = rawObjByIdx.get(idx);
      return {
        objectiveIndex: idx,
        timestampSec: ow.timestampSec,
        tacticalVerdict: String(found?.tacticalVerdict || ow.executionPhase?.summary || ''),
        setupNote: String(found?.setupNote || ow.setupPhase?.summary || ''),
        convergenceNote: String(found?.convergenceNote || ow.convergencePhase?.summary || ''),
        executionNote: String(found?.executionNote || ow.executionPhase?.summary || ''),
        aftermathNote: String(found?.aftermathNote || ow.aftermathPhase?.summary || ''),
        nextTimeCall: String(found?.nextTimeCall || '오브젝트 50초 전 라인 선푸시 후 귀환·시야 합류 콜 맞추기'),
      };
    });

    return {
      matchId: match.matchId,
      createdAt: new Date().toISOString(),
      matchHeadline: String(parsed.matchHeadline || '타임라인 기반 경기 심층 복기'),
      playerReviews,
      objectiveReviews,
    };
  } catch (err) {
    handleGeminiError(err);
  }
}

