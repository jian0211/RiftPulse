import { GoogleGenAI, Type } from '@google/genai';
import type { AudioSegmentInput, SttProvider, TranscribedSegment } from './types.ts';
import {
  createSilence16kMono,
  encodePcm16kMonoToWav,
  pcm16kMonoDurationMs,
  wipeAudioBuffer,
} from './wavUtils.ts';

/**
 * Free-tier capable Google AI Studio models for speech-to-text, in priority order.
 * - gemini-3.5-transcribe: Dedicated STT model (Free Tier eligible)
 * - gemini-3.8-flash / gemini-3.5-flash-lite: Multimodal fallback (Free Tier eligible)
 */
const STT_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;

const LOL_KOREAN_GLOSSARY = [
  '노플', '노텔', '노궁', '노스펠', '점멸', '텔', '텔포', '귀환', '집',
  '용', '드래곤', '유충', '전령', '아타칸', '바론', '장로',
  '탑', '정글', '미드', '원딜', '서폿', '바텀', '사이드', '미아',
  '갱', '역갱', '로밍', '다이브', '이니시', '한타', '포킹', '낚시', '부쉬',
  '와드', '제어와드', '핑와', '렌즈', '시야', '라인전', '웨이브', '프리징', '스플릿',
  '짤림', '어그로', '핑퐁', '카운터정글', '카정', '오브젝트', '스마', '강타',
].join(', ');

export function getDiscordAiApiKey(): string | null {
  return process.env.DISCORD_AI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || null;
}

export function getDiscordGeminiClient(): GoogleGenAI {
  const apiKey = getDiscordAiApiKey();
  if (!apiKey) {
    throw new Error(
      'DISCORD_AI_API_KEY(또는 GEMINI_API_KEY)가 설정되어 있지 않습니다. .env 파일을 확인해 주세요.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface BatchGroup {
  discordUserId: string;
  memberKey: string | null;
  speakerName: string;
  segments: AudioSegmentInput[];
}

/**
 * Group incoming audio segments by speaker and cap each merged WAV to ~45 seconds
 * so we stay well within Google AI Studio Free Tier RPM limits.
 */
function groupSegmentsForBatch(segments: AudioSegmentInput[], maxGroupMs = 45_000): BatchGroup[] {
  const bySpeaker = new Map<string, AudioSegmentInput[]>();
  for (const seg of segments) {
    const list = bySpeaker.get(seg.discordUserId) ?? [];
    list.push(seg);
    bySpeaker.set(seg.discordUserId, list);
  }

  const groups: BatchGroup[] = [];
  for (const [, list] of bySpeaker) {
    list.sort((a, b) => a.startedAt - b.startedAt);
    let current: AudioSegmentInput[] = [];
    let currentMs = 0;

    for (const seg of list) {
      const segMs = pcm16kMonoDurationMs(seg.pcm16kMono);
      if (current.length > 0 && currentMs + segMs > maxGroupMs) {
        groups.push({
          discordUserId: current[0].discordUserId,
          memberKey: current[0].memberKey,
          speakerName: current[0].speakerName,
          segments: current,
        });
        current = [];
        currentMs = 0;
      }
      current.push(seg);
      currentMs += segMs;
    }

    if (current.length > 0) {
      groups.push({
        discordUserId: current[0].discordUserId,
        memberKey: current[0].memberKey,
        speakerName: current[0].speakerName,
        segments: current,
      });
    }
  }

  return groups;
}

/**
 * Gemini Batch STT Provider.
 * - Uses DISCORD_AI_API_KEY (Free Tier Google AI Studio key) or falls back to GEMINI_API_KEY.
 * - Merges short per-speaker segments with 400ms silence markers and transcribes in batch.
 * - Immediately wipes all raw PCM/WAV buffers in memory once transcription finishes.
 */
export class GeminiBatchSttProvider implements SttProvider {
  readonly name = 'gemini-free-batch';

  async transcribeBatch(segments: AudioSegmentInput[]): Promise<TranscribedSegment[]> {
    if (segments.length === 0) return [];

    const ai = getDiscordGeminiClient();
    const groups = groupSegmentsForBatch(segments);
    const results: TranscribedSegment[] = [];

    try {
      for (let gIdx = 0; gIdx < groups.length; gIdx++) {
        const group = groups[gIdx];
        const transcribed = await this.transcribeSpeakerGroup(ai, group);
        results.push(...transcribed);

        // Gentle pacing between batch calls to respect Free Tier RPM
        if (gIdx < groups.length - 1) {
          await sleep(1200);
        }
      }
    } finally {
      // Strictly wipe all raw audio buffers from memory immediately after STT
      for (const seg of segments) {
        wipeAudioBuffer(seg.pcm16kMono);
      }
    }

    return results.sort((a, b) => a.startedAt - b.startedAt);
  }

  private async transcribeSpeakerGroup(
    ai: GoogleGenAI,
    group: BatchGroup
  ): Promise<TranscribedSegment[]> {
    const gapBuffer = createSilence16kMono(400);
    const pcmParts: Buffer[] = [];
    const timelineHints: Array<{ idx: number; startSec: number; endSec: number }> = [];

    let cursorMs = 0;
    for (let i = 0; i < group.segments.length; i++) {
      const seg = group.segments[i];
      const durMs = pcm16kMonoDurationMs(seg.pcm16kMono);
      timelineHints.push({
        idx: i,
        startSec: Number((cursorMs / 1000).toFixed(1)),
        endSec: Number(((cursorMs + durMs) / 1000).toFixed(1)),
      });
      pcmParts.push(seg.pcm16kMono);
      cursorMs += durMs;
      if (i < group.segments.length - 1) {
        pcmParts.push(gapBuffer);
        cursorMs += 400;
      }
    }

    const mergedPcm = Buffer.concat(pcmParts);
    const wavBuffer = encodePcm16kMonoToWav(mergedPcm);
    const audioBase64 = wavBuffer.toString('base64');

    try {
      const prompt = [
        `리그 오브 레전드(LoL) 5인 팀 디스코드 음성 녹음(화자: ${group.speakerName})을 한국어 텍스트로 정확히 받아쓰기 해주세요.`,
        `자주 등장하는 롤 용어 참고: ${LOL_KOREAN_GLOSSARY}`,
        `아래 ${group.segments.length}개 구간(초 단위)이 0.4초 무음으로 이어져 있습니다:`,
        ...timelineHints.map((h) => `- index ${h.idx}: ${h.startSec}s ~ ${h.endSec}s`),
        `규칙:`,
        `1. 각 구간(index)에 들리는 실제 한국어 발화만 그대로 적고, 추측하거나 지어내지 마세요.`,
        `2. 잡음/숨소리/무의미한 추임새만 있는 구간은 빈 문자열("")로 반환하세요.`,
        `3. JSON 배열 형식으로만 응답하세요.`,
      ].join('\n');

      const parsedItems = await this.callGeminiSttWithFallback(ai, prompt, audioBase64);
      const textByIndex = new Map<number, string>();
      for (const item of parsedItems) {
        if (typeof item.index === 'number' && typeof item.text === 'string') {
          textByIndex.set(item.index, item.text.trim());
        }
      }

      const out: TranscribedSegment[] = [];
      for (let i = 0; i < group.segments.length; i++) {
        const seg = group.segments[i];
        const text = textByIndex.get(i) ?? '';
        if (!text) continue;
        out.push({
          discordUserId: seg.discordUserId,
          memberKey: seg.memberKey,
          speakerName: seg.speakerName,
          startedAt: seg.startedAt,
          endedAt: seg.endedAt,
          durationMs: Math.max(0, seg.endedAt - seg.startedAt),
          text,
        });
      }
      return out;
    } finally {
      wipeAudioBuffer(mergedPcm);
      wipeAudioBuffer(wavBuffer);
    }
  }

  private async callGeminiSttWithFallback(
    ai: GoogleGenAI,
    prompt: string,
    audioBase64: string
  ): Promise<Array<{ index: number; text: string }>> {
    let lastErr: unknown;

    for (const model of STT_MODELS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  {
                    inlineData: {
                      mimeType: 'audio/wav',
                      data: audioBase64,
                    },
                  },
                ],
              },
            ],
            config: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    index: { type: Type.INTEGER },
                    text: { type: Type.STRING },
                  },
                  required: ['index', 'text'],
                },
              },
            },
          });

          const rawText = response.text?.trim();
          if (!rawText) return [];
          const parsed = JSON.parse(rawText) as Array<{ index: number; text: string }>;
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isRateLimit = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
          const isNotFound = msg.includes('404') || msg.includes('NOT_FOUND');
          const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE');

          if (isNotFound) {
            // Try next fallback model immediately
            break;
          }
          if ((isRateLimit || isTransient) && attempt === 0) {
            await sleep(isRateLimit ? 4000 : 1500);
            continue;
          }
          break;
        }
      }
    }

    console.error('[Discord STT] 모든 무료 모델 호출 실패:', lastErr);
    return [];
  }
}
