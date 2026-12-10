import {
  EndBehaviorType,
  entersState,
  joinVoiceChannel,
  VoiceConnection,
  VoiceConnectionStatus,
} from '@discordjs/voice';
import type { Guild, VoiceBasedChannel } from 'discord.js';
import prism from 'prism-media';
import {
  getActiveTeamRoster,
  getDiscordMemberLink,
  insertVoiceUtterances,
} from './store.ts';
import type { AudioSegmentInput, SttProvider, VoiceSession } from './types.ts';
import {
  BYTES_PER_SAMPLE,
  computePcmRms,
  DISCORD_CHANNELS,
  DISCORD_SAMPLE_RATE,
  downsample48kStereoTo16kMono,
  pcm16kMonoDurationMs,
  wipeAudioBuffer,
} from './wavUtils.ts';

const MIN_UTTERANCE_MS = 450;
const MIN_RMS_THRESHOLD = 0.008;
const SILENCE_END_MS = 750;
const FLUSH_INTERVAL_MS = 90_000;
const MAX_PENDING_SEGMENTS = 18;
// Bound single continuous utterance to 25 seconds of 48kHz stereo 16-bit PCM (~4.8MB) to prevent OOM on hot mics
const MAX_SEGMENT_DURATION_MS = 25_000;
const MAX_SEGMENT_RAW_BYTES = Math.round(
  (DISCORD_SAMPLE_RATE * DISCORD_CHANNELS * BYTES_PER_SAMPLE * MAX_SEGMENT_DURATION_MS) / 1000
);
// Bound queued 16kHz mono PCM across all speakers before forcing an immediate STT flush
const MAX_PENDING_BYTES = 15 * 1024 * 1024;

export interface ActiveRecordingStats {
  sessionId: string;
  voiceChannelName: string;
  startedAt: number;
  transcribedCount: number;
  pendingCount: number;
}

export class GuildVoiceRecorder {
  readonly session: VoiceSession;
  private readonly guild: Guild;
  private readonly voiceChannel: VoiceBasedChannel;
  private readonly sttProvider: SttProvider;
  private readonly onUnexpectedDisconnect?: (sessionId: string) => void | Promise<void>;
  private connection: VoiceConnection | null = null;
  private readonly activeStreams = new Set<string>();
  private pendingSegments: AudioSegmentInput[] = [];
  private pendingBytes = 0;
  private flushTimer: NodeJS.Timeout | null = null;
  private flushChain: Promise<void> = Promise.resolve();
  private transcribedCount = 0;
  private stopped = false;

  constructor(params: {
    session: VoiceSession;
    guild: Guild;
    voiceChannel: VoiceBasedChannel;
    sttProvider: SttProvider;
    onUnexpectedDisconnect?: (sessionId: string) => void | Promise<void>;
  }) {
    this.session = params.session;
    this.guild = params.guild;
    this.voiceChannel = params.voiceChannel;
    this.sttProvider = params.sttProvider;
    this.onUnexpectedDisconnect = params.onUnexpectedDisconnect;
  }

  getStats(): ActiveRecordingStats {
    return {
      sessionId: this.session.id,
      voiceChannelName: this.voiceChannel.name,
      startedAt: this.session.startedAt,
      transcribedCount: this.transcribedCount,
      pendingCount: this.pendingSegments.length,
    };
  }

  async start(): Promise<void> {
    const connection = joinVoiceChannel({
      channelId: this.voiceChannel.id,
      guildId: this.guild.id,
      adapterCreator: this.guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: true,
    });
    this.connection = connection;

    await entersState(connection, VoiceConnectionStatus.Ready, 15_000);

    // Handle transient network drops or channel kicks so zombie recorders never linger
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      if (this.stopped) return;
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        if (this.stopped) return;
        console.warn(
          `[Discord Voice] 음성 연결이 끊겨 세션을 정리합니다 (${this.session.id})`
        );
        await this.stop().catch(() => {});
        await this.onUnexpectedDisconnect?.(this.session.id);
      }
    });

    const receiver = connection.receiver;
    receiver.speaking.on('start', (userId) => {
      if (this.stopped) return;
      this.subscribeToUser(userId);
    });

    this.flushTimer = setInterval(() => {
      if (!this.stopped && this.pendingSegments.length > 0) {
        this.scheduleFlush();
      }
    }, FLUSH_INTERVAL_MS);
    this.flushTimer.unref?.();
  }

  private resolveSpeaker(discordUserId: string): {
    memberKey: string | null;
    speakerName: string;
  } {
    const { roster } = getActiveTeamRoster(this.session.teamId);
    const link = getDiscordMemberLink(discordUserId);
    if (link) {
      const rosterMember = roster.find((m) => m.memberKey === link.memberKey);
      return {
        memberKey: link.memberKey,
        speakerName: rosterMember?.displayName || link.memberKey.split('#')[0],
      };
    }

    const guildMember = this.guild.members.cache.get(discordUserId);
    const candidates = [
      guildMember?.displayName,
      guildMember?.user.globalName,
      guildMember?.user.username,
    ]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.toLowerCase().replace(/\s+/g, ''));

    // Auto-match by nickname substring against RiftPulse roster (no /link needed if names overlap)
    if (candidates.length > 0) {
      for (const member of roster) {
        const targets = [member.displayName, member.gameName]
          .filter(Boolean)
          .map((v) => v.toLowerCase().replace(/\s+/g, ''));

        const matched = candidates.some((cand) =>
          targets.some(
            (t) =>
              cand === t ||
              (cand.length >= 2 && t.includes(cand)) ||
              (t.length >= 2 && cand.includes(t))
          )
        );
        if (matched) {
          return {
            memberKey: member.memberKey,
            speakerName: member.displayName,
          };
        }
      }
    }

    const fallbackName =
      guildMember?.displayName || guildMember?.user.username || `유저(${discordUserId.slice(-4)})`;
    return {
      memberKey: null,
      speakerName: fallbackName,
    };
  }

  private pushBufferedChunks(
    userId: string,
    pcmChunks: Buffer[],
    startedAt: number,
    endedAt: number
  ): void {
    if (pcmChunks.length === 0) return;

    const rawPcm48k = Buffer.concat(pcmChunks);
    for (const chunk of pcmChunks) {
      wipeAudioBuffer(chunk);
    }
    pcmChunks.length = 0;

    const pcm16kMono = downsample48kStereoTo16kMono(rawPcm48k);
    wipeAudioBuffer(rawPcm48k);

    const durMs = pcm16kMonoDurationMs(pcm16kMono);
    const rms = computePcmRms(pcm16kMono);

    if (durMs < MIN_UTTERANCE_MS || rms < MIN_RMS_THRESHOLD) {
      wipeAudioBuffer(pcm16kMono);
      return;
    }

    const { memberKey, speakerName } = this.resolveSpeaker(userId);
    this.pendingSegments.push({
      discordUserId: userId,
      memberKey,
      speakerName,
      startedAt,
      endedAt,
      pcm16kMono,
    });
    this.pendingBytes += pcm16kMono.length;

    if (
      this.pendingSegments.length >= MAX_PENDING_SEGMENTS ||
      this.pendingBytes >= MAX_PENDING_BYTES
    ) {
      this.scheduleFlush();
    }
  }

  private subscribeToUser(userId: string): void {
    if (!this.connection || this.activeStreams.has(userId)) return;

    // Ignore bots (including self)
    const member = this.guild.members.cache.get(userId);
    if (member?.user.bot) return;

    this.activeStreams.add(userId);
    let segmentStartedAt = Date.now();
    const pcmChunks: Buffer[] = [];
    let accumulatedRawBytes = 0;

    const opusStream = this.connection.receiver.subscribe(userId, {
      end: {
        behavior: EndBehaviorType.AfterSilence,
        duration: SILENCE_END_MS,
      },
    });

    const decoder = new prism.opus.Decoder({
      rate: DISCORD_SAMPLE_RATE,
      channels: DISCORD_CHANNELS,
      frameSize: 960,
    });

    opusStream.pipe(decoder);

    decoder.on('data', (chunk: Buffer) => {
      pcmChunks.push(chunk);
      accumulatedRawBytes += chunk.length;

      // Prevent unbounded memory growth when a speaker has a hot mic with continuous noise
      if (accumulatedRawBytes >= MAX_SEGMENT_RAW_BYTES) {
        const splitAt = Date.now();
        this.pushBufferedChunks(userId, pcmChunks, segmentStartedAt, splitAt);
        accumulatedRawBytes = 0;
        segmentStartedAt = splitAt;
      }
    });

    const finalize = () => {
      this.activeStreams.delete(userId);
      const endedAt = Date.now();
      this.pushBufferedChunks(userId, pcmChunks, segmentStartedAt, endedAt);
      accumulatedRawBytes = 0;
    };

    decoder.once('end', finalize);
    decoder.once('error', (err) => {
      console.warn(`[Discord Voice] Opus 디코더 경고 (${userId}):`, err.message);
      for (const c of pcmChunks) wipeAudioBuffer(c);
      pcmChunks.length = 0;
      accumulatedRawBytes = 0;
      this.activeStreams.delete(userId);
    });
    opusStream.once('error', (err) => {
      console.warn(`[Discord Voice] Opus 스트림 경고 (${userId}):`, err.message);
      this.activeStreams.delete(userId);
    });
  }

  private scheduleFlush(): Promise<void> {
    const batch = this.pendingSegments;
    if (batch.length === 0) return this.flushChain;
    this.pendingSegments = [];
    this.pendingBytes = 0;

    this.flushChain = this.flushChain
      .then(async () => {
        try {
          const transcribed = await this.sttProvider.transcribeBatch(batch);
          if (transcribed.length > 0) {
            insertVoiceUtterances(this.session.id, transcribed);
            this.transcribedCount += transcribed.length;
          }
        } catch (err) {
          console.error('[Discord Voice] STT 배치 처리 중 오류:', err);
        } finally {
          // Defense-in-depth: ensure all audio buffers are wiped even on error
          for (const seg of batch) {
            wipeAudioBuffer(seg.pcm16kMono);
          }
        }
      })
      .catch((err) => {
        console.error('[Discord Voice] Flush 체인 오류:', err);
      });

    return this.flushChain;
  }

  /**
   * Leave voice channel, wait for all queued audio batches to finish STT,
   * and guarantee all raw audio buffers are wiped.
   */
  async stop(): Promise<{ transcribedCount: number }> {
    if (this.stopped) {
      await this.flushChain;
      return { transcribedCount: this.transcribedCount };
    }
    this.stopped = true;

    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }

    if (this.connection) {
      try {
        this.connection.destroy();
      } catch {
        // Ignore already-destroyed connection
      }
      this.connection = null;
    }

    // Small grace delay so active decoder 'end' events push their final segment
    await new Promise((resolve) => setTimeout(resolve, 350));

    await this.scheduleFlush();
    await this.flushChain;

    // Wipe any stray buffers if anything remained
    for (const seg of this.pendingSegments) {
      wipeAudioBuffer(seg.pcm16kMono);
    }
    this.pendingSegments = [];
    this.pendingBytes = 0;

    return { transcribedCount: this.transcribedCount };
  }
}
