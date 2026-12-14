import { Type } from '@google/genai';
import { formatSigned } from '../../../src/lib/analyticsEngine.ts';
import { resolveChampionArchetype } from '../../../src/lib/championArchetypes.ts';
import {
  buildStoryBeats,
  formatBeatForAiPrompt,
  formatStoryClock,
} from '../../../src/lib/storyBeats.ts';
import {
  buildParticipantsMetaFromMatch,
  buildStoryChapterBindings,
  formatChapterVisionContextForAiPrompt,
} from '../../../src/lib/vision/storyVisionBridge.ts';
import {
  buildVisionDatasetFromAnalyzedMatch,
  parseRiotTimelineToVisionDataset,
} from '../../../src/lib/vision/visionAnalyzer.ts';
import type { RiotMatchTimelineRaw, VisionSide } from '../../../src/lib/vision/visionTypes.ts';
import { ANALYSIS_PRINCIPLES_AGENT_RULES } from '@riftpulse/server/adapters/coach';
import {
  ROLE_LABELS,
  type AnalyzedMatch,
  type MatchStoryFeedbackBundle,
  type StoryMomentEvidenceItem,
  type StoryMomentFeedback,
} from '../../../src/types/analytics.ts';
import { getStoryFeedbackModels } from '../../config/env.ts';
import { getRawMatchTimeline } from '../../db/repositories/matchRepo.ts';
import {
  CoachAgentError,
  generateWithRetryMeta,
  getGeminiClient,
  handleGeminiError,
} from './client.ts';

function parseClockToSec(clock: string, fallbackSec: number): number {
  const m = String(clock || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackSec;
  return Number(m[1]) * 60 + Number(m[2]);
}

function clampWindowSec(sec: number, centerSec: number): number {
  const minSec = Math.max(0, centerSec - 30);
  const maxSec = centerSec + 30;
  return Math.max(minSec, Math.min(maxSec, Math.round(sec)));
}

export async function generateMatchStoryFeedback(params: {
  match: AnalyzedMatch;
}): Promise<MatchStoryFeedbackBundle> {
  const ai = getGeminiClient();
  const { match } = params;

  const beats = buildStoryBeats(match);
  if (beats.length === 0) {
    throw new CoachAgentError(
      400,
      'NO_STORY_BEATS',
      '이 경기에 분석할 오브젝트·교전 전환점 모먼트가 없습니다.'
    );
  }

  const durMin = Math.round(match.gameDurationSec / 60);
  const allyComp = match.players
    .map(
      (p) =>
        `${ROLE_LABELS[p.role]} ${p.displayName}(${p.championName} · ${resolveChampionArchetype(p.championName, p.role).shortTag})`
    )
    .join(', ');
  const enemyComp = (match.enemies || [])
    .map(
      (e) =>
        `${ROLE_LABELS[e.role]} ${e.championName}(${resolveChampionArchetype(e.championName, e.role).shortTag})`
    )
    .join(', ');

  const perspectiveSide: VisionSide = match.ourTeamId === 200 ? 'RED' : 'BLUE';
  let rawTimeline: RiotMatchTimelineRaw | null = null;
  try {
    const cached = getRawMatchTimeline(match.matchId);
    if (cached && typeof cached === 'object') {
      rawTimeline = cached as RiotMatchTimelineRaw;
    }
  } catch {
    rawTimeline = null;
  }

  const visionDataset = rawTimeline
    ? parseRiotTimelineToVisionDataset(rawTimeline, {
        perspectiveSide,
        mode: 'synced_full',
        title: match.matchId,
        matchId: match.matchId,
        participantsMeta: buildParticipantsMetaFromMatch(match, rawTimeline),
      })
    : buildVisionDatasetFromAnalyzedMatch(match, perspectiveSide);

  const chapterBindings = buildStoryChapterBindings(beats, visionDataset);
  const beatBlocks = beats
    .map((b, i) => {
      const baseBlock = formatBeatForAiPrompt(match, b, i);
      const chapter = chapterBindings[i];
      const visionBlock = chapter
        ? formatChapterVisionContextForAiPrompt(chapter, visionDataset)
        : '';
      return visionBlock ? `${baseBlock}\n${visionBlock}` : baseBlock;
    })
    .join('\n\n');

  const prompt = [
    `아래는 자유랭크 5:5 단일 경기의 시간순 핵심 전환점 ${beats.length}개 모먼트와 각 순간의 Riot 타임라인 관측 데이터(10명 위치/거리/레벨/코어템, 합류 인원 우세, 초 단위 킬·와드·오브젝트 로그, 데스 피해 분해, 그리고 15분 전환점 기준 3대 시야 의도 진단)입니다.`,
    `각 모먼트마다 팀이 지도를 보면서 바로 납득하고 회고할 수 있도록, **추측이 아닌 실제 타임라인 근거에 기반한 상세 전술 피드백**을 작성해 주세요.`,
    ``,
    `[경기 기본 정보]`,
    `- 결과: ${match.win ? '승리' : '패배'} (${durMin}분) | 15분 골드차: ${formatSigned(match.goldDiff15)}G`,
    `- 15분 전환점(Phase Shift): ${visionDataset.phaseShift.triggerLabel} | 시야 의도 달성률: 국경선 ${visionDataset.intentScores.border.score}% · 어둠 ${visionDataset.intentScores.darkness.score}% · 예고편 ${visionDataset.intentScores.preview.score}%`,
    `- 아군 조합: ${allyComp}`,
    enemyComp ? `- 상대 조합: ${enemyComp}` : '',
    match.throwPoint ? `- 역전 분기점: ${match.throwPoint.summary}` : '',
    ``,
    `[시간순 모먼트 텔레메트리 (${beats.length}개)]`,
    beatBlocks,
    ``,
    `[엄격한 작성 규칙]`,
    `1. 반드시 위 ${beats.length}개 모먼트 전부에 대해 moments 배열을 정확히 ${beats.length}개 작성하고, 각 항목의 beatId는 입력에 주어진 beatId 문자열을 그대로 복사하세요.`,
    `2. 제공된 데이터에 없는 사실(예: 기록되지 않은 킬, 임의의 스킬 적중 여부, 소환사 주문/궁극기 쿨다운, 보이스 콜 내용)을 절대 지어내지 마세요.`,
    `3. 각 모먼트는 다음 3가지 핵심 질문에 반드시 근거 수치·시각·챔피언명을 인용해 답하세요:`,
    `   - [fightTriggerAnalysis] 교전 발발 근거: 왜 이 싸움/데스가 열렸는가? (선픽/선데스 시각·당사자, 또는 선행 킬 없이 오브젝트 버스트/대치로 열렸는지 명시)`,
    `   - [objectiveCallVerdict] 오브젝트/교전 판단: 용·유충·바론을 치거나 싸우는 게 맞았는가? (3인+ 선합류·합류 인원 우세, 평균 레벨·코어템, 웨이브 주도권, 이탈자 거리 근거로 "칠 만한 근거 충분" vs "무리한 시도·반대편 교환 권장" 판정 — 미사용 골드/단순 와드 개수는 근거 금지)`,
    `   - [visionTimingVerdict] 시야 의도 및 타이밍: 15분 전환점 이전에는 초반 점 시야(갱킹 방어/첫 합류) 관점으로, 15분 전환점 이후에는 반드시 3대 시야 의도(국경선 시야·어둠 시야·예고편 시야)와 3대 안티패턴(뒷북 와딩·턴 없는 단독 작업·둥지 안쪽 와딩) 및 T-30s 스냅샷 근거를 인용해 진단하세요.`,
    `4. [turningPointClock]: 해당 모먼트의 ±30초 범위 안에서 판단이 갈린 가장 결정적인 실제 시각("MM:SS")을 적으세요.`,
    `5. [evidenceList]: 위 판단을 내린 결정적 팩트 근거 2~4개를 타임스탬프("MM:SS")와 함께 짧고 명확하게 인용하세요.`,
    `6. [retroQuestions]: Riot API 데이터만으로는 확인할 수 없는 변수(점멸·텔포·궁 쿨다운, 당시 팀 콜, 진입 사인 등)는 단정 짓지 말고, 팀 회고 때 서로 물어볼 질문 1~2개로 적으세요.`,
    `7. 한국어로 자연스럽고 간결하되, 코치가 리플레이를 함께 보며 짚어주듯 구체적으로 작성하세요.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const models = getStoryFeedbackModels();
    const { result: response, modelUsed } = await generateWithRetryMeta(
      (model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: `당신은 리그 오브 레전드 팀 전술 분석관입니다. Riot 타임라인에서 실제로 관측된 팩트(시각, 합류 인원 우세, 거리, 레벨, 코어템, 웨이브 주도권, 15분+ 3대 시야 의도, 킬 로그, 피해 분해)만을 근거로 교전 발발 원인, 오브젝트 시도 타당성, 시야 장악 의도를 날카롭고 투명하게 분석합니다. 노이즈 지표(미사용 골드, 단순 60초 와드 개수)를 감점 근거로 삼지 않으며 데이터에 없는 사실은 회고 질문으로 분리합니다.\n\n${ANALYSIS_PRINCIPLES_AGENT_RULES}`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallFlowSummary: {
                  type: Type.STRING,
                  description:
                    '경기 전체의 시간순 전환점 흐름을 2~3문장으로 압축한 총평',
                },
                moments: {
                  type: Type.ARRAY,
                  description: `입력된 ${beats.length}개 모먼트에 대한 1:1 상세 전술 피드백`,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      beatId: { type: Type.STRING },
                      verdictTone: {
                        type: Type.STRING,
                        enum: ['good', 'mixed', 'regret'],
                      },
                      verdictBadge: {
                        type: Type.STRING,
                        description: '짧은 판정 배지 (예: "무리한 용 시도 · 선시야 누락")',
                      },
                      headline: {
                        type: Type.STRING,
                        description: '이 순간의 핵심 결론 1문장',
                      },
                      fightTriggerAnalysis: {
                        type: Type.STRING,
                        description: '교전 발발 근거 (왜 싸움/데스가 시작됐는지)',
                      },
                      objectiveCallVerdict: {
                        type: Type.STRING,
                        description: '오브젝트/교전 판단 (치는 게 맞았는지/싸우는 게 맞았는지 근거 포함)',
                      },
                      visionTimingVerdict: {
                        type: Type.STRING,
                        description: '시야 장악 타이밍 유무 및 근거',
                      },
                      turningPointClock: {
                        type: Type.STRING,
                        description: '분기 시점 MM:SS (예: "14:18")',
                      },
                      betterAlternative: {
                        type: Type.STRING,
                        description: '해당 분기 시점에서의 구체적 대안 선택지 (잘한 장면이면 유지할 포인트)',
                      },
                      evidenceList: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            timestamp: { type: Type.STRING },
                            category: {
                              type: Type.STRING,
                              enum: ['trigger', 'objective', 'vision', 'combat', 'positioning'],
                            },
                            fact: { type: Type.STRING },
                          },
                          required: ['timestamp', 'category', 'fact'],
                        },
                      },
                      retroQuestions: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      nextTimeCall: {
                        type: Type.STRING,
                        description: '다음 판에 바로 쓸 수 있는 1줄 보이스 콜',
                      },
                    },
                    required: [
                      'beatId',
                      'verdictTone',
                      'verdictBadge',
                      'headline',
                      'fightTriggerAnalysis',
                      'objectiveCallVerdict',
                      'visionTimingVerdict',
                      'turningPointClock',
                      'betterAlternative',
                      'evidenceList',
                      'retroQuestions',
                      'nextTimeCall',
                    ],
                  },
                },
              },
              required: ['overallFlowSummary', 'moments'],
            },
          },
        }),
      models
    );

    const rawText = response.text?.trim() || '{}';
    const parsed = JSON.parse(rawText) as {
      overallFlowSummary?: string;
      moments?: Array<Partial<StoryMomentFeedback>>;
    };

    const rawMoments = Array.isArray(parsed.moments) ? parsed.moments : [];
    const byId = new Map<string, Partial<StoryMomentFeedback>>();
    rawMoments.forEach((m) => {
      if (m.beatId) byId.set(String(m.beatId), m);
    });

    const normalizedMoments: StoryMomentFeedback[] = beats.map((beat, idx) => {
      const m = byId.get(beat.id) || rawMoments[idx] || {};
      const tone: 'good' | 'mixed' | 'regret' =
        m.verdictTone === 'good' || m.verdictTone === 'mixed' || m.verdictTone === 'regret'
          ? m.verdictTone
          : beat.tone === 'lime'
            ? 'good'
            : beat.tone === 'warn'
              ? 'mixed'
              : 'regret';

      const parsedTurningSec = parseClockToSec(
        String(m.turningPointClock || beat.clock),
        beat.timestampSec
      );
      const turningPointSec = clampWindowSec(parsedTurningSec, beat.timestampSec);
      const turningPointClock = formatStoryClock(turningPointSec);

      const rawEvidence = Array.isArray(m.evidenceList) ? m.evidenceList : [];
      const evidenceList: StoryMomentEvidenceItem[] = rawEvidence
        .slice(0, 5)
        .map((ev) => {
          const tsStr = String(ev?.timestamp || beat.clock);
          const evSec = parseClockToSec(tsStr, beat.timestampSec);
          const cat =
            ev?.category === 'trigger' ||
            ev?.category === 'objective' ||
            ev?.category === 'vision' ||
            ev?.category === 'combat' ||
            ev?.category === 'positioning'
              ? ev.category
              : 'trigger';
          return {
            timestamp: tsStr,
            timestampSec: evSec,
            category: cat,
            fact: String(ev?.fact || '').trim(),
          };
        })
        .filter((ev) => ev.fact.length > 0);

      const retroQuestions = Array.isArray(m.retroQuestions)
        ? m.retroQuestions.map((q) => String(q || '').trim()).filter(Boolean).slice(0, 3)
        : [];

      return {
        beatId: beat.id,
        clock: beat.clock,
        verdictTone: tone,
        verdictBadge: String(m.verdictBadge || beat.badge).trim(),
        headline: String(m.headline || beat.title).trim(),
        fightTriggerAnalysis: String(m.fightTriggerAnalysis || '').trim(),
        objectiveCallVerdict: String(m.objectiveCallVerdict || '').trim(),
        visionTimingVerdict: String(m.visionTimingVerdict || '').trim(),
        turningPointClock,
        turningPointSec,
        betterAlternative: String(m.betterAlternative || '').trim(),
        evidenceList,
        retroQuestions,
        nextTimeCall: String(m.nextTimeCall || '').trim(),
      };
    });

    return {
      matchId: match.matchId,
      modelUsed,
      overallFlowSummary: String(
        parsed.overallFlowSummary ||
          '시간순 핵심 전환점의 교전 발발 근거, 오브젝트 판단, 시야 타이밍 분석이 완료되었습니다.'
      ).trim(),
      moments: normalizedMoments,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleGeminiError(err);
  }
}
