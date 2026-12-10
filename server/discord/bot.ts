import {
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  Guild,
  Message,
  TextBasedChannel,
  VoiceBasedChannel,
} from 'discord.js';
import {
  getDiscordBotToken,
  getDiscordGuildId,
  getDiscordTextChannelId,
} from '../config/env.ts';
import { closeMainDatabase } from '../db/mainDb.ts';
import { GuildCooldownTracker } from './auth.ts';
import {
  type BotCommandContext,
  handleChatShortcut,
  handleSlashCommand,
  registerSlashCommands,
} from './commands.ts';
import { buildCommsReviewEmbed, generateCommsReviewForSession } from './commsReviewer.ts';
import { closeDiscordDatabase } from './discordDb.ts';
import { LocalLcuWatcher } from './lcuWatcher.ts';
import {
  createVoiceSession,
  DEFAULT_TEAM_ID,
  getGuildSettings,
  getLatestVoiceSession,
  getVoiceSession,
  listDiscordMemberLinks,
  updateVoiceSession,
  upsertGuildSettings,
} from './store.ts';
import { GeminiBatchSttProvider, getDiscordAiApiKey } from './stt.ts';
import { GuildVoiceRecorder } from './voiceRecorder.ts';

export interface DiscordBotHandle {
  client: Client;
  stop: () => Promise<void>;
}

const activeRecorders = new Map<string, GuildVoiceRecorder>();
const cooldowns = new GuildCooldownTracker();
const sttProvider = new GeminiBatchSttProvider();

let lcuWatcher: LocalLcuWatcher | null = null;
let discordClientRef: Client | null = null;

/**
 * Find the target guild, active voice channel, and output text channel for automated LCU triggers.
 * Fail-closed: if the bot belongs to multiple guilds and DISCORD_GUILD_ID is not configured, refuse automation.
 */
async function resolveAutomationTarget(): Promise<{
  guild: Guild;
  voiceChannel: VoiceBasedChannel | null;
  textChannel: (TextBasedChannel & { send: Function }) | null;
} | null> {
  const client = discordClientRef;
  if (!client || !client.isReady()) return null;

  const preferredGuildId = getDiscordGuildId();
  let guild: Guild | undefined;

  if (preferredGuildId) {
    guild = client.guilds.cache.get(preferredGuildId);
  } else if (client.guilds.cache.size === 1) {
    guild = client.guilds.cache.first();
  } else if (client.guilds.cache.size > 1) {
    console.warn(
      '[LCU Watcher] 봇이 여러 디스코드 서버에 가입되어 있어 보안을 위해 자동 녹음을 건너뜁니다. .env에 DISCORD_GUILD_ID를 지정해 주세요.'
    );
    return null;
  }

  if (!guild) return null;

  // Find voice channel with the most non-bot humans (preferring linked roster members)
  const linkedUserIds = new Set(
    listDiscordMemberLinks(DEFAULT_TEAM_ID).map((l) => l.discordUserId)
  );
  let bestVoice: VoiceBasedChannel | null = null;
  let bestScore = 0;

  for (const ch of guild.channels.cache.values()) {
    if (!ch.isVoiceBased()) continue;
    const humans = ch.members.filter((m) => !m.user.bot);
    if (humans.size === 0) continue;
    const linkedCount = humans.filter((m) => linkedUserIds.has(m.id)).size;
    const score = humans.size + linkedCount * 2;
    if (score > bestScore) {
      bestScore = score;
      bestVoice = ch;
    }
  }

  // Resolve text channel: persisted guild setting -> DISCORD_TEXT_CHANNEL_ID -> systemChannel -> first sendable text channel
  const persistedSettings = getGuildSettings(guild.id);
  const rememberedId = persistedSettings.textChannelId || getDiscordTextChannelId();
  let textChannel: TextBasedChannel | null = null;
  if (rememberedId) {
    const ch = guild.channels.cache.get(rememberedId);
    if (ch && ch.isTextBased() && 'send' in ch) {
      textChannel = ch;
    }
  }
  if (!textChannel && guild.systemChannel) {
    textChannel = guild.systemChannel;
  }
  if (!textChannel) {
    const fallback = guild.channels.cache.find(
      (ch) => ch.type === ChannelType.GuildText && 'send' in ch
    );
    if (fallback && fallback.isTextBased()) {
      textChannel = fallback;
    }
  }

  return {
    guild,
    voiceChannel: bestVoice,
    textChannel:
      textChannel && 'send' in textChannel
        ? (textChannel as TextBasedChannel & { send: Function })
        : null,
  };
}

async function startRecordingCore(params: {
  guild: Guild;
  voiceChannel: VoiceBasedChannel;
  textChannelId: string;
  startedByDiscordId: string;
  triggerLabel: string;
}): Promise<{ ok: true; embed: EmbedBuilder; sessionId: string } | { ok: false; reason: string }> {
  if (!getDiscordAiApiKey()) {
    return {
      ok: false,
      reason:
        '⚠️ `.env`에 `DISCORD_AI_API_KEY` (또는 `GEMINI_API_KEY`)가 설정되어 있지 않아 음성 변환을 시작할 수 없습니다.',
    };
  }

  const existing = activeRecorders.get(params.guild.id);
  if (existing) {
    const stats = existing.getStats();
    return {
      ok: false,
      reason: `이미 **${stats.voiceChannelName}** 채널에서 기록 중입니다! (\`/rec stop\` 또는 \`!종료\`로 마칠 수 있어요)`,
    };
  }

  upsertGuildSettings(params.guild.id, { textChannelId: params.textChannelId });

  const session = createVoiceSession({
    guildId: params.guild.id,
    voiceChannelId: params.voiceChannel.id,
    textChannelId: params.textChannelId,
    startedByDiscordId: params.startedByDiscordId,
    teamId: DEFAULT_TEAM_ID,
  });

  const recorder = new GuildVoiceRecorder({
    session,
    guild: params.guild,
    voiceChannel: params.voiceChannel,
    sttProvider,
    onUnexpectedDisconnect: (disconnectedSessionId) => {
      if (activeRecorders.get(params.guild.id)?.session.id === disconnectedSessionId) {
        activeRecorders.delete(params.guild.id);
      }
      updateVoiceSession(disconnectedSessionId, { endedAt: Date.now(), status: 'failed' });
    },
  });

  try {
    await recorder.start();
    activeRecorders.set(params.guild.id, recorder);

    const embed = new EmbedBuilder()
      .setColor(0xef4444)
      .setTitle(`🔴 RiftPulse 보이스 기록 시작 (${params.triggerLabel})`)
      .setDescription(
        [
          `**${params.voiceChannel.name}** 채널에 조용히 입장했습니다. 인게임 중에는 방해하지 않고 콜만 기록할게요!`,
          '',
          '• **프라이버시 안내**: 원본 음성은 로컬 파일로 저장되지 않으며, 텍스트 변환(STT)을 위해 Google Gemini API로 일시 전송된 뒤 즉시 폐기됩니다.',
          '• 게임이 끝나면 **`/rec stop`** 또는 채팅창에 **`!종료`**를 입력해 주세요. (LCU 자동 모드 켜짐 시 자동 종료!)',
        ].join('\n')
      )
      .setFooter({ text: `세션 ID: ${session.id} | STT: ${sttProvider.name}` });

    return { ok: true, embed, sessionId: session.id };
  } catch (err) {
    console.error('[Discord Bot] 음성 채널 입장 오류:', err);
    updateVoiceSession(session.id, { status: 'failed', endedAt: Date.now() });
    return {
      ok: false,
      reason:
        '❌ 음성 채널 입장에 실패했습니다. 봇에 음성 채널 연결/말하기 권한이 있는지 확인해 주세요. (자세한 내용은 로컬 콘솔 로그 확인)',
    };
  }
}

async function stopRecordingAndBuildReview(params: {
  guildId: string;
  delayBeforeRiotSyncMs?: number;
}): Promise<
  | { ok: true; embed: EmbedBuilder; sessionId: string }
  | { ok: false; reason: string; sessionId?: string }
> {
  const recorder = activeRecorders.get(params.guildId);
  if (!recorder) {
    return {
      ok: false,
      reason: '현재 진행 중인 보이스 기록이 없습니다. (`/rec start` 또는 `!시작`으로 먼저 시작해 주세요)',
    };
  }

  activeRecorders.delete(params.guildId);
  const session = recorder.session;
  const endedAt = Date.now();
  updateVoiceSession(session.id, { endedAt, status: 'transcribing' });

  try {
    await recorder.stop();
    if (params.delayBeforeRiotSyncMs && params.delayBeforeRiotSyncMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, params.delayBeforeRiotSyncMs));
    }

    const updatedSession = getVoiceSession(session.id) ?? { ...session, endedAt };
    const review = await generateCommsReviewForSession(updatedSession, { trySyncRiot: true });
    const embed = buildCommsReviewEmbed(review);
    return { ok: true, embed, sessionId: session.id };
  } catch (err) {
    console.error('[Discord Bot] 3분 회고 생성 오류:', err);
    updateVoiceSession(session.id, { status: 'failed' });
    return {
      ok: false,
      sessionId: session.id,
      reason:
        '❌ 3분 회고 생성 중 일시적인 오류가 발생했습니다. 대화 기록은 로컬 DB에 안전하게 저장되어 있으니 잠시 후 `/review` 또는 `!회고`로 다시 시도해 주세요! (상세 로그: 로컬 콘솔)',
    };
  }
}

function startLcuAutomation(): void {
  if (lcuWatcher) return;
  lcuWatcher = new LocalLcuWatcher({
    onConnectionChange: (connected) => {
      if (connected) {
        console.log('[LCU Watcher] 로컬 롤 클라이언트 감지됨 (읽기 전용 연동 활성화)');
      } else {
        console.log('[LCU Watcher] 롤 클라이언트 연결 대기 중...');
      }
    },
    onGameStart: async () => {
      const target = await resolveAutomationTarget();
      if (!target) return;
      if (!getGuildSettings(target.guild.id).autoRecordEnabled) return;
      if (!target.voiceChannel || !target.textChannel) {
        console.log(
          '[LCU Watcher] 게임 시작 감지됨 — 입장할 디스코드 음성 채널에 유저가 없어 자동 녹음을 건너뜁니다.'
        );
        return;
      }
      if (activeRecorders.has(target.guild.id)) return;

      const res = await startRecordingCore({
        guild: target.guild,
        voiceChannel: target.voiceChannel,
        textChannelId: target.textChannel.id,
        startedByDiscordId: 'lcu-auto',
        triggerLabel: 'LCU 자동 감지',
      });
      if (res.ok) {
        await target.textChannel.send({ embeds: [res.embed] });
      }
    },
    onGameEnd: async () => {
      const target = await resolveAutomationTarget();
      if (!target || !activeRecorders.has(target.guild.id)) return;
      if (!getGuildSettings(target.guild.id).autoRecordEnabled) return;

      let statusMsg: Message | null = null;
      if (target.textChannel) {
        statusMsg = await target.textChannel.send(
          '🏁 롤 게임 종료를 감지했어요! 보이스를 정리하고 Riot 전적이 반영되는 대로 3분 회고를 올려드릴게요…'
        );
      }

      const res = await stopRecordingAndBuildReview({
        guildId: target.guild.id,
        delayBeforeRiotSyncMs: 8000,
      });

      if (res.ok) {
        if (statusMsg) {
          await statusMsg.edit({
            content: '✅ **고생하셨습니다! 방금 판 3분 보이스 회고 도착했어요 👇**',
            embeds: [res.embed],
          });
        } else if (target.textChannel) {
          await target.textChannel.send({
            content: '✅ **고생하셨습니다! 방금 판 3분 보이스 회고 도착했어요 👇**',
            embeds: [res.embed],
          });
        }
      } else if (statusMsg) {
        await statusMsg.edit({ content: res.reason });
      }
    },
    onChatCommand: async (cmd) => {
      const target = await resolveAutomationTarget();
      if (!target || !target.textChannel) return;

      if (cmd === 'start') {
        if (!target.voiceChannel) {
          await target.textChannel.send(
            '⚠️ 롤 클라이언트에서 `!시작`을 감지했지만, 디스코드 음성 채널에 계신 팀원이 없어 입장하지 못했어요!'
          );
          return;
        }
        const res = await startRecordingCore({
          guild: target.guild,
          voiceChannel: target.voiceChannel,
          textChannelId: target.textChannel.id,
          startedByDiscordId: 'lcu-chat',
          triggerLabel: '롤 채팅 명령',
        });
        if (res.ok) {
          await target.textChannel.send({ embeds: [res.embed] });
        } else {
          await target.textChannel.send(res.reason);
        }
      } else if (cmd === 'stop') {
        if (!activeRecorders.has(target.guild.id)) return;
        const statusMsg = await target.textChannel.send(
          '⏳ 롤 클라이언트 `!종료` 명령을 감지했어요! 3분 보이스 회고를 정리 중입니다…'
        );
        const res = await stopRecordingAndBuildReview({ guildId: target.guild.id });
        if (res.ok) {
          await statusMsg.edit({
            content: '✅ **고생하셨습니다! 방금 판 3분 보이스 회고 도착했어요 👇**',
            embeds: [res.embed],
          });
        } else {
          await statusMsg.edit({ content: res.reason });
        }
      } else if (cmd === 'review') {
        const session = getLatestVoiceSession(target.guild.id);
        if (!session) return;
        const statusMsg = await target.textChannel.send(
          '🔄 롤 클라이언트 `!회고` 명령을 감지했어요! 최신 Riot 전적과 매칭 중입니다…'
        );
        try {
          const review = await generateCommsReviewForSession(session, { trySyncRiot: true });
          await statusMsg.edit({
            content: '🔄 **최신 Riot 전적과 다시 매칭한 3분 보이스 회고입니다!**',
            embeds: [buildCommsReviewEmbed(review)],
          });
        } catch (err) {
          console.error('[Discord Bot] LCU !회고 재생성 오류:', err);
          await statusMsg.edit({
            content:
              '❌ 회고 재생성 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요. (상세 로그: 로컬 콘솔)',
          });
        }
      }
    },
  });

  lcuWatcher.start();
}

function createCommandContext(): BotCommandContext {
  return {
    activeRecorders,
    cooldowns,
    getLcuWatcher: () => lcuWatcher,
    startRecordingCore,
    stopRecordingAndBuildReview,
  };
}

function wireClientEvents(client: Client, token: string, enableChatShortcuts: boolean): void {
  const ctx = createCommandContext();

  client.once(Events.ClientReady, async (readyClient) => {
    discordClientRef = readyClient;
    console.log(
      `[Discord Bot] 로그인 완료: ${readyClient.user.tag} (채팅 단축키 !시작/!종료: ${enableChatShortcuts ? '활성화' : '비활성화'})`
    );
    try {
      await registerSlashCommands(token, readyClient.user.id);
    } catch (err) {
      console.error('[Discord Bot] 슬래시 명령어 등록 실패:', err);
    }
    startLcuAutomation();
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    await handleSlashCommand(interaction, ctx);
  });

  if (enableChatShortcuts) {
    client.on(Events.MessageCreate, (message) => {
      void handleChatShortcut(message, ctx).catch((err) => {
        console.error('[Discord Bot] 채팅 단축키 처리 오류:', err);
      });
    });
  }
}

export async function startDiscordBot(): Promise<DiscordBotHandle> {
  const token = getDiscordBotToken();
  if (!token) {
    throw new Error(
      'DISCORD_BOT_TOKEN이 설정되어 있지 않습니다. .env 파일에 DISCORD_BOT_TOKEN을 추가해 주세요.'
    );
  }

  let client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });
  wireClientEvents(client, token, true);

  try {
    await client.login(token);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('disallowed intents')) {
      console.warn(
        '[Discord Bot] Message Content Intent가 Discord Developer Portal에서 꺼져 있어 슬래시 명령어 전용 모드로 재연결합니다. (!시작 채팅 단축키를 쓰려면 Developer Portal > Bot > Message Content Intent를 켜주세요.)'
      );
      client.destroy();
      client = new Client({
        intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
      });
      wireClientEvents(client, token, false);
      await client.login(token);
    } else {
      throw err;
    }
  }

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    console.log('[Discord Bot] 안전하게 종료하는 중...');
    lcuWatcher?.stop();
    lcuWatcher = null;
    for (const [guildId, recorder] of activeRecorders.entries()) {
      activeRecorders.delete(guildId);
      try {
        await recorder.stop();
        updateVoiceSession(recorder.session.id, { endedAt: Date.now(), status: 'completed' });
      } catch (err) {
        console.warn('[Discord Bot] 종료 중 녹음 정리 경고:', err);
      }
    }
    client.destroy();
    discordClientRef = null;
  };

  return { client, stop };
}

// Run directly when executed via `npm run bot` / `tsx server/discord/bot.ts`
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('bot.ts') || process.argv[1].endsWith('bot.js'));

if (isDirectRun) {
  startDiscordBot()
    .then((handle) => {
      const shutdown = async () => {
        await handle.stop();
        closeDiscordDatabase();
        closeMainDatabase();
        process.exit(0);
      };
      process.once('SIGINT', () => void shutdown());
      process.once('SIGTERM', () => void shutdown());
    })
    .catch((err) => {
      console.error('[Discord Bot] 시작 실패:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
