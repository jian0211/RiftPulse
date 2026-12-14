import { Type } from '@google/genai';
import { formatSigned } from '../../../src/lib/analyticsEngine.ts';
import { resolveChampionArchetype } from '../../../src/lib/championArchetypes.ts';
import { formatKstDateTime } from '../../../src/lib/dateFormat.ts';
import { evaluateMatchRoleScorecards } from '../../../src/lib/roleBenchmarks.ts';
import {
  classifyDualAxis70,
  computeKpiCrossDiagnosis,
  evaluateMemberContributionForMatches,
  evaluateMemberThreeLayerForMatches,
} from '../../../src/lib/kpiCrossDiagnosis.ts';
import {
  ANALYSIS_PRINCIPLES_AGENT_RULES,
  formatFourPillarsForPrompt,
  formatRoleScorecardForPrompt,
} from '@riftpulse/server/adapters/coach';
import {
  evaluateDiagnosticQuadrant,
  evaluateMatchFourPillars,
} from '../../../src/lib/winPillars.ts';
import { ROLE_LABELS, ROLES } from '../../../src/types/analytics.ts';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  MatchCompEarlyAnalysis,
  MatchDeepReview,
  MatchFeedbackPoint,
  MatchObjectiveDeepReview,
  MatchPlayerDeepReview,
  Role,
} from '../../../src/types/analytics.ts';
import {
  CoachAgentError,
  generateWithRetry,
  getGeminiClient,
  handleGeminiError,
} from './client.ts';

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
  const fourPillars = evaluateMatchFourPillars(match);

  const laneLines = ROLES.map((role) => {
    const ally = allyByRole.get(role);
    const enemy = enemyByRole.get(role);
    const allyArch = ally ? resolveChampionArchetype(ally.championName, role).label : '';
    const enemyArch = enemy ? resolveChampionArchetype(enemy.championName, role).label : '';
    const allyDesc = ally
      ? `${ally.displayName} [${ally.championName} · ${allyArch}] (${ally.kills}/${ally.deaths}/${ally.assists}, 10분 골드 ${formatSigned(ally.goldDiff10)}G / CS ${formatSigned(ally.csDiff10)}, 15분 골드 ${formatSigned(ally.goldDiff15)}G / CS ${formatSigned(ally.csDiff15)}, 포탑딜 ${((ally.damageDealtToTurrets ?? 0) / 1000).toFixed(1)}k, 솔킬 ${ally.soloKills ?? 0}, 고립사 ${ally.isolatedDeaths}, 오브젝트전 데스 ${ally.preObjectiveDeaths})`
      : '정보 없음';
    const enemyDesc = enemy
      ? `[${enemy.championName} · ${enemyArch}] (${enemy.kills}/${enemy.deaths}/${enemy.assists})`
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
      const adv = (o.allyNearCount ?? 0) - (o.enemyNearCount ?? 0);
      return `${m}:${String(s).padStart(2, '0')} ${o.objectiveType} (${o.securedByUs ? '아군 확보' : '상대 확보'}, 합류 ${o.allyNearCount ?? 0}v${o.enemyNearCount ?? 0} [${adv >= 0 ? '+' : ''}${adv}])`;
    })
    .join(', ');

  const earlySkirmishDesc =
    match.earlySkirmishes.length > 0
      ? match.earlySkirmishes
          .slice(0, 5)
          .map((sk) => {
            const m = Math.floor(sk.timestampSec / 60);
            return `${m}:${String(sk.timestampSec % 60).padStart(2, '0')} ${sk.locationZone} (${sk.allyParticipants}v${sk.enemyParticipants}, ${sk.killsForUs}:${sk.killsForEnemy})`;
          })
          .join(' / ')
      : '초반 15분 이내 대규모 교전 없음';

  const totalIsoDeaths = match.players.reduce((s, p) => s + (p.isolatedDeaths || 0), 0);
  const totalPreObjDeaths = match.players.reduce((s, p) => s + (p.preObjectiveDeaths || 0), 0);

  const prompt = [
    `아래는 우리 팀의 자유랭크 5:5 단일 경기 밴픽(10챔피언 + 아키타입 + 밴)과 실제 경기 흐름 및 4대 승리 기둥 판정 데이터입니다.`,
    `LCK 1군 밴픽 수석 코치이자 해설위원처럼, 실제 밴픽 화면을 중계하듯 스토리텔링하고 "이 조합으로 했어야만 한 플레이 vs 실제 실행 여부" 및 "더 좋았을 법한 조합(What-If 대안 픽)"까지 깊이 있게 분석해 주세요.`,
    ``,
    `[경기 개요]`,
    `- 진영: ${sideLabel} | 결과: ${match.win ? '승리' : '패배'} (${durMin}분) | 15분 팀 골드 격차: ${formatSigned(match.goldDiff15)}G`,
    `- 팀 고립 데스 합계: ${totalIsoDeaths}회 | 오브젝트 직전 데스 합계: ${totalPreObjDeaths}회`,
    `- 오브젝트 타임라인: ${allObjectives || '기록 없음'}`,
    `- 초반 교전: ${earlySkirmishDesc}`,
    match.throwPoint ? `- 역전 분기점: ${match.throwPoint.summary}` : '',
    ``,
    formatFourPillarsForPrompt(fourPillars),
    ``,
    banSection,
    ``,
    `[5:5 라인별 매치업·아키타입 및 실제 10분/15분 격차]`,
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
    `   - 이 10개 챔피언·아키타입 구도에서만 성립하는 "했어야만 한 플레이"와 "절대 피했어야 할 플레이"를 구체적으로 작성하고, 실제 경기의 4대 승리 기둥 수치(15분 골드차, 오브젝트 합류 인원차, 직전 데스, 한타 생존율)와 대조해 executionStatus(executed/partial/missed)와 actualEvidence를 채우세요.`,
    `3. [whatIfAlternatives (2~3개)]:`,
    `   - 우리 조합의 구멍(앞라인, 이니시, AP/AD 밸런스, 사거리, 상대 카운터 대응 등)을 가장 극적으로 메워줄 수 있었던 현실적인 대안 픽을 제안하세요.`,
    `   - suggestedChampion은 정확한 영문 챔피언 ID(예: "Nautilus", "Orianna", "Ornn", "Maokai")로 적고, 위 팀원 주력 챔피언 풀에 있는 챔프라면 rosterFitNote에 그 근거를 반드시 언급하세요.`,
    `4. [laneMatchupTips]: 반드시 TOP, JUG, MID, ADC, SUP 순서로 정확히 5개를 작성하세요.`,
    `5. 뻔한 일반론("CS를 잘 챙겨라", "와드를 박아라")과 노이즈 지표(60초 전 와드 개수, 귀환 지연 골드, 제어와드 구매 수, 퍼블 관여율)는 절대 금지하고, 챔피언 스킬·아키타입·사거리·레벨/코어 스파이크·오브젝트 합류 타이밍에 근거해 날카롭게 작성하세요.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await generateWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: `당신은 리그 오브 레전드 LCK 1군 밴픽 수석 코치 겸 해설위원입니다. 10챔피언 조합·아키타입과 밴 기록을 보고 실제 밴픽 심리전을 생생하게 스토리텔링하며, 승리 조건(Must-Do/Must-Avoid), 실제 4대 승리 기둥 실행 대조, 그리고 더 좋았을 대안 픽(What-If)을 날카롭고 실전적인 한국어로 제시합니다.\n\n${ANALYSIS_PRINCIPLES_AGENT_RULES}`,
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
  const fourPillars = evaluateMatchFourPillars(match);
  const scorecards = evaluateMatchRoleScorecards(match);

  // Detailed per-player dossier (aligned with 4 Win Pillars & Noise Filter — excluding goldHoard & controlWardsBought)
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
                      ? '손해데스'
                      : '교환',
                ]
                  .filter(Boolean)
                  .join('/');
                const killerPart = d.killerChampion ? ` ← 상대 ${d.killerChampion}` : '';
                return `${fmtClock(d.timestampSec)} ${d.zoneLabel}${killerPart} [${tags}] (${d.tradeSummary || ''})`;
              })
              .join(' ; ')
          : '데스 0회';

      const firstCoreStr = p.firstCoreSec
        ? `${fmtClock(p.firstCoreSec)} ${p.firstCoreItemName}`
        : '미집계';

      return [
        `- [${p.role}] ${p.displayName} (${p.championName} vs 상대 ${opp ? `${opp.championName} ${opp.kills}/${opp.deaths}/${opp.assists}` : '미상'}):`,
        `  KDA ${p.kills}/${p.deaths}/${p.assists} | KP ${p.killParticipation}% | 한타생존 ${p.teamfightSurvivalRate ?? '-'}% | 유효딜 ${p.effectiveDamageRatio ?? '-'}% | 딜효율 ${p.damagePerGoldRatio}x | 포탑딜 ${(p.damageDealtToTurrets ?? 0).toLocaleString()} | 오브젝트딜 ${(p.damageDealtToObjectives ?? 0).toLocaleString()} | CC ${p.timeCCingOthers ?? 0}초`,
        `  라인전: 10분 ${formatSigned(p.goldDiff10)}G(CS ${formatSigned(p.csDiff10)}) / 15분 ${formatSigned(p.goldDiff15)}G(CS ${formatSigned(p.csDiff15)}, XP ${formatSigned(p.xpDiff15)}) | 솔로킬 ${p.soloKills ?? 0} | CSPM ${p.cspm ?? '-'} | 1코어 ${firstCoreStr}`,
        `  시야·리스크: VSPM ${p.vspm} | 와드설치 ${p.wardsPlaced} / 제거 ${p.wardsKilled} | 고립사 ${p.isolatedDeaths}회 | 오브젝트전데스 ${p.preObjectiveDeaths}회`,
        `  데스 타임라인: ${deathLines}`,
      ].join('\n');
    })
    .join('\n');

  // Detailed per-objective 4-phase & player-level dossier (focused on convergence numerical advantage & wave priority, not 60s ward count or unspent gold)
  const objectiveBlocks = match.objectiveWindows
    .map((ow, idx) => {
      const label =
        ow.objectiveType === 'VOID_GRUB' && (ow.monsterCount || 1) > 1
          ? `${OBJ_KR[ow.objectiveType]} (${ow.allySecuredCount ?? 0}/${ow.monsterCount})`
          : OBJ_KR[ow.objectiveType] || ow.objectiveType;
      const pd = ow.playerDetails;
      const numAdv =
        ow.allyNearCount !== undefined && ow.enemyNearCount !== undefined
          ? ow.allyNearCount - ow.enemyNearCount
          : null;
      return [
        `#${idx} [${fmtClock(ow.timestampSec)}] ${label} — 결과: ${ow.securedByUs ? '아군 확보' : '상대 상실'} (${ow.outcomeLabel || ''}) | 마무리: ${ow.aftermathLabel || ''}`,
        `  01 사전 준비·라인 주도권: ${pd ? pd.wavePushSummary : ow.setupPhase?.summary || ''}`,
        `  02 합류 인원 우세: 아군 ${ow.allyNearCount ?? '?'}명 vs 상대 ${ow.enemyNearCount ?? '?'}명${numAdv !== null ? ` (인원차 ${numAdv >= 0 ? '+' : ''}${numAdv})` : ''} (${ow.convergencePhase?.summary || ''})`,
        pd
          ? `     합류: ${pd.allyNearNames.join(', ') || '미상'} | 멀리 잔류: ${pd.allyFarNotes.join(', ') || '없음'}`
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

  const matchKpi = computeKpiCrossDiagnosis([match], [], {
    targetScope: 'TEAM',
    horizon: 'single',
    selectedMatchId: match.matchId,
  });
  const teamKpiSummaryBlock = [
    `[단판 팀 운영 KPI 5종 (100점 · S~D): ${matchKpi.teamScore100.totalScore}점 (${matchKpi.teamScore100.grade} · ${matchKpi.teamScore100.statusLabel}) | 교차 판정: ${matchKpi.crossDiagnosis.patternTitle}]`,
    ...matchKpi.teamKpis.map(
      (r) =>
        `- ${r.shortLabel}: ${r.actualDisplay} (${Math.round(matchKpi.teamScore100.itemPoints[r.id] ?? 0)}/20점 · ${r.statusLabel})`
    ),
  ].join('\n');

  const dualAxisPatternLabels: Record<string, string> = {
    ideal_sync: '이상적 싱크(≥70×≥70)',
    solo_play: '체급 우수·연계 부족(≥70×<70)',
    over_sacrifice: '헌신형·체급 저하(<70×≥70)',
    both_low: '동시 보강(<70×<70)',
  };

  const roleScorecardBlocks = scorecards
    .map((sc) => {
      const player = match.players.find((pl) => pl.role === sc.role);
      const tl = player
        ? evaluateMemberThreeLayerForMatches([match], player.memberKey || null, player.role)
        : null;
      const contrib =
        player && player.memberKey
          ? evaluateMemberContributionForMatches([match], player.memberKey, player.role)
          : null;
      const dualTag =
        tl && contrib
          ? ` | 개인 토탈 3계층 ${tl.totalScore}점(${tl.grade}${tl.gradeCapped ? ' Guardrail B상한' : ''} · 공통${tl.commonScore}/40+역할${tl.roleScore}/30+성향${tl.archetypeScore}/30) × 본인 팀 기여 ${contrib.totalScore}점(${contrib.grade}) → 70점 4사분면: ${dualAxisPatternLabels[classifyDualAxis70(tl.totalScore, contrib.totalScore)]}`
          : '';
      const q = evaluateDiagnosticQuadrant(fourPillars, {
        ...sc,
        totalScore: tl?.totalScore ?? sc.totalScore,
        grade: tl?.grade ?? sc.grade,
      });
      return `${formatRoleScorecardForPrompt(sc)}${dualTag}\n  → [진단: ${q.title} (${q.badge})] ${q.nextAction}`;
    })
    .join('\n');

  const prompt = [
    `아래는 우리 팀의 단일 자유랭크 5:5 경기 정밀 타임라인 도시에, 단일 평가 기준서(팀 운영 KPI 5종 100점 + 개인 토탈 3계층 40+30+30 + 본인 팀 기여 5종 100점 + 70점 4사분면) 성적표입니다.`,
    `LCK 1군 전담 코치로서 추상적인 1줄 일반론과 노이즈 지표(60초 전 와드 단순 개수, 골드 미사용 시간/미사용 골드, 단순 제어와드 구매 수, 퍼블 단독 판정, 시즌 2026 왜곡 포탑 방패)를 완전히 배제하고, 단일 평가 기준서 수치와 실제 타임스탬프 팩트에 근거한 구체적 코칭을 작성해 주세요.`,
    ``,
    `[경기 개요]`,
    `- 날짜: ${formatKstDateTime(match.gameCreation)} | ${sideLabel} | 결과: ${match.win ? '승리' : '패배'} (${durMin}분) | 15분 골드 격차: ${formatSigned(match.goldDiff15)}G`,
    match.throwPoint ? `- 역전 분기점: ${match.throwPoint.summary}` : '',
    missBlocks ? `[놓친 턴/기회]\n${missBlocks}` : '',
    ``,
    teamKpiSummaryBlock,
    ``,
    formatFourPillarsForPrompt(fourPillars),
    ``,
    `[개인 토탈 3계층(40+30+30 · S~D) × 본인 팀 기여(5×20) & 70점 4사분면 성적표]`,
    roleScorecardBlocks,
    ``,
    `[아군 5인 상세 타임라인 기록]`,
    playerBlocks,
    ``,
    `[오브젝트 4단계 정밀 기록 (총 ${match.objectiveWindows.length}건, 인덱스 0~${Math.max(0, match.objectiveWindows.length - 1)})]`,
    objectiveBlocks || '오브젝트 기록 없음',
    ``,
    `필수 작성 규칙:`,
    `1. playerReviews는 아군 5명 전원(TOP, JUG, MID, ADC, SUP 순서)에 대해 작성하세요. 등급은 반드시 S, A, B, C, D 5단계만 사용하세요.`,
    `2. 각 선수의 didWellPoints는 정확히 2~3개, mustFixPoints는 정확히 2~3개로 세분화하되, 반드시 [개인 토탈 3계층 × 본인 팀 기여 · 70점 4사분면]을 근거로 연결하세요. Guardrail(B 상한)이 발동한 선수는 L1 공통+L2 역할 미달 항목을 최우선 고칠 점으로 짚으세요.`,
    `3. 모든 항목은 반드시 timestamp(예: "16:37 전령 직전", "22:55 바론 강가", "초반 6~10분"), topic(예: "오브젝트 3인+ 선합류", "웨이브 선푸시", "직전 데스 억제", "킬-오브젝트 전환", "한타 생존·포지션", "팀 시야 분담"), observation(실측 수치·목표 기준과 타임라인 근거 1~2문장), actionRule(다음 판 즉시 실행할 구체적 지침 1문장)을 채우세요.`,
    `4. "와드 부족", "고립사 주의", "CS 보강" 같은 뻔한 문장 및 노이즈/왜곡 지표(60초 전 와드 단순 개수, 골드 미사용 시간/미사용 골드, 단순 제어와드 구매 수, 퍼블 단독 판정, 포탑 방패 수)는 절대 금지합니다.`,
    `5. objectiveReviews는 위 오브젝트 기록 #0 ~ #${Math.max(0, match.objectiveWindows.length - 1)} 각각에 1:1 대응되게 작성하세요. 성공한 오브젝트는 어떤 사전 준비(웨이브 선푸시·3인+ 선합류 인원 우세·직전 픽·포탑 전환) 덕분에 성공했는지와 재현법을, 실패한 오브젝트는 누가 웨이브 선푸시·3인+ 선합류·직전 데스 방지에서 무엇을 먼저 했어야 했는지를 구체적으로 짚어주세요.`,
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
        description: '세부 영역 2~8자 (예: 웨이브 선푸시, 오브젝트 선합류, 직전 데스 억제, 한타 포지션, 아키타입 특화, 추격 절제)',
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
          systemInstruction: `당신은 리그 오브 레전드 프로팀 수석 비디오 분석 코치입니다. 경기 타임라인의 4대 승리 기둥(15분 골드차, 오브젝트 합류 인원 우세, 직전/손해 데스 억제, 한타 생존·유효 딜)과 2계층 개인 역할 성적표(기본 의무 60 + 아키타입 특화 40, Guardrail B 상한) 및 2×2 진단 사분면을 정밀하게 읽어 선수별 잘한 점/고칠 점과 오브젝트 4단계 피드백을 구체적이고 날카로운 한국어로 작성합니다.\n\n${ANALYSIS_PRINCIPLES_AGENT_RULES}`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchHeadline: {
                type: Type.STRING,
                description: '이 경기의 승패를 가른 핵심 4대 기둥·턴·원인을 압축한 1문장 총평',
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
                      description: '이 선수의 이번 경기 핵심 평가 1문장 (2계층 등급·2×2 사분면 맥락 반영)',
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
                      description: '이 오브젝트의 진짜 성공/실패 원인을 합류 인원 우세·선수 행동 중심으로 짚은 1문장',
                    },
                    setupNote: {
                      type: Type.STRING,
                      description: '01 사전 준비·라인 주도권 단계 상세 코칭 (라인 웨이브 선푸시·자리잡기 중심, 60초 전 와드 단순 개수 감점 금지)',
                    },
                    convergenceNote: {
                      type: Type.STRING,
                      description: '02 합류 인원 우세·구도 단계 상세 코칭 (아군 vs 상대 인원차, 미합류 라인, 직전 선데스/선킬 포함)',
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

