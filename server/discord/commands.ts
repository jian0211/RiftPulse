import {
  ChatInputCommandInteraction,
  EmbedBuilder,
  Guild,
  GuildMember,
  Message,
  MessageFlags,
  REST,
  Routes,
  SlashCommandBuilder,
  VoiceBasedChannel,
} from 'discord.js';
import {
  getDefaultLcuAutoRecord,
  getDiscordGuildId,
  getGeminiApiKey,
  getRiotApiKey,
} from '../config/env.ts';
import {
  authorizeRosterLinkAction,
  canManageSettings,
  canUseBot,
  GuildCooldownTracker,
  isGuildAllowed,
} from './auth.ts';
import { buildCommsReviewEmbed, generateCommsReviewForSession } from './commsReviewer.ts';
import type { LocalLcuWatcher } from './lcuWatcher.ts';
import {
  DEFAULT_TEAM_ID,
  getActiveTeamRoster,
  getDiscordMemberLinkByMemberKey,
  getGuildSettings,
  getLatestVoiceSession,
  getVoiceSession,
  listDiscordMemberLinks,
  upsertDiscordMemberLink,
  upsertGuildSettings,
} from './store.ts';
import type { GuildVoiceRecorder } from './voiceRecorder.ts';

export interface BotCommandContext {
  activeRecorders: Map<string, GuildVoiceRecorder>;
  cooldowns: GuildCooldownTracker;
  getLcuWatcher: () => LocalLcuWatcher | null;
  startRecordingCore: (params: {
    guild: Guild;
    voiceChannel: VoiceBasedChannel;
    textChannelId: string;
    startedByDiscordId: string;
    triggerLabel: string;
  }) => Promise<
    { ok: true; embed: EmbedBuilder; sessionId: string } | { ok: false; reason: string }
  >;
  stopRecordingAndBuildReview: (params: {
    guildId: string;
    delayBeforeRiotSyncMs?: number;
  }) => Promise<
    | { ok: true; embed: EmbedBuilder; sessionId: string }
    | { ok: false; reason: string; sessionId?: string }
  >;
}

const REC_START_COOLDOWN_MS = 10_000;
const REVIEW_COOLDOWN_MS = 20_000;

export function buildSlashCommands() {
  const { roster } = getActiveTeamRoster(DEFAULT_TEAM_ID);
  const rosterChoices = roster.slice(0, 25).map((m) => ({
    name: `${m.displayName} (${m.gameName}#${m.tagLine})`,
    value: m.memberKey,
  }));

  const linkCommand = new SlashCommandBuilder()
    .setName('link')
    .setDescription('내 디스코드 계정을 RiftPulse 팀 로스터와 연결합니다.')
    .addStringOption((opt) =>
      opt
        .setName('member')
        .setDescription('연결할 팀원(Riot ID)을 선택하세요')
        .setRequired(true)
        .addChoices(...rosterChoices)
    )
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('(선택) 다른 팀원의 디스코드 계정을 대신 연결할 때 지정')
        .setRequired(false)
    );

  const linksCommand = new SlashCommandBuilder()
    .setName('links')
    .setDescription('현재 디스코드 ↔ RiftPulse 로스터 연결 현황을 확인합니다.');

  const recCommand = new SlashCommandBuilder()
    .setName('rec')
    .setDescription('디스코드 보이스 기록을 시작하거나 종료하고 3분 회고를 생성합니다.')
    .addSubcommand((sub) =>
      sub
        .setName('start')
        .setDescription('현재 음성 채널에 입장해 무음으로 팀 콜 기록을 시작합니다.')
    )
    .addSubcommand((sub) =>
      sub
        .setName('stop')
        .setDescription('보이스 기록을 종료하고 3분 회고 카드를 생성합니다.')
    );

  const reviewCommand = new SlashCommandBuilder()
    .setName('review')
    .setDescription('최근(또는 지정한) 보이스 세션의 3분 회고를 Riot 전적과 다시 매칭해 생성합니다.')
    .addStringOption((opt) =>
      opt
        .setName('session_id')
        .setDescription('(선택) 특정 세션 ID (비워두면 가장 최근 세션)')
        .setRequired(false)
    );

  const autoCommand = new SlashCommandBuilder()
    .setName('auto')
    .setDescription('롤 클라이언트(LCU) 게임 시작/종료 자동 녹음 모드를 켜거나 끕니다.')
    .addBooleanOption((opt) =>
      opt
        .setName('enabled')
        .setDescription('true: 인게임 자동 시작/종료 켜기, false: 수동 모드')
        .setRequired(true)
    );

  const statusCommand = new SlashCommandBuilder()
    .setName('status')
    .setDescription('RiftPulse 커뮤니케이션 AI 봇의 상태와 설정을 확인합니다.');

  return [
    linkCommand,
    linksCommand,
    recCommand,
    reviewCommand,
    autoCommand,
    statusCommand,
  ].map((c) => c.toJSON());
}

export async function registerSlashCommands(token: string, applicationId: string): Promise<void> {
  const rest = new REST({ version: '10' }).setToken(token);
  const commands = buildSlashCommands();
  const guildId = getDiscordGuildId();

  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(applicationId, guildId), {
      body: commands,
    });
    console.log(`[Discord Bot] 길드(${guildId}) 슬래시 명령어 ${commands.length}개 즉시 등록 완료`);
  } else {
    await rest.put(Routes.applicationCommands(applicationId), {
      body: commands,
    });
    console.log(
      `[Discord Bot] 전역 슬래시 명령어 ${commands.length}개 등록 완료 (반영까지 최대 1시간 소요 가능; 빠른 테스트는 .env에 DISCORD_GUILD_ID 설정 권장)`
    );
  }
}

export function buildStatusEmbed(ctx: BotCommandContext, guildId?: string): EmbedBuilder {
  const active = guildId ? ctx.activeRecorders.get(guildId) : undefined;
  const links = listDiscordMemberLinks(DEFAULT_TEAM_ID);
  const { roster } = getActiveTeamRoster(DEFAULT_TEAM_ID);
  const lcuWatcher = ctx.getLcuWatcher();
  const autoEnabled = guildId
    ? getGuildSettings(guildId).autoRecordEnabled
    : getDefaultLcuAutoRecord();

  const aiKeySource = process.env.DISCORD_AI_API_KEY?.trim()
    ? 'DISCORD_AI_API_KEY (별도 무료 키)'
    : getGeminiApiKey()
      ? 'GEMINI_API_KEY (공용 키 폴백)'
      : '❌ 미설정';

  const riotStatus = getRiotApiKey() ? '✅ 연결됨' : '⚠️ 미설정 (보이스 단독 회고)';

  const lcuStatus = lcuWatcher?.isConnected()
    ? `✅ 롤 클라이언트 감지됨 (상태: ${lcuWatcher.getLastPhase() || 'Lobby'})`
    : '⚪ 롤 클라이언트 미감지 (로컬에서 롤 실행 시 자동 연결)';

  const autoStatus = autoEnabled
    ? '✅ 켜짐 (인게임 진입 시 자동 시작 · 종료 시 자동 회고)'
    : '⚪ 꺼짐 (수동 제어)';

  const recStatus = active
    ? `🔴 기록 중 — **${active.getStats().voiceChannelName}** (변환됨 ${active.getStats().transcribedCount}건 / 대기 ${active.getStats().pendingCount}건)`
    : '⚪ 대기 중 (`/rec start` 또는 `!시작`)';

  return new EmbedBuilder()
    .setColor(active ? 0xef4444 : 0x10b981)
    .setTitle('🤖 RiftPulse 커뮤니케이션 AI 봇 상태')
    .addFields(
      { name: '녹음 상태', value: recStatus },
      { name: 'LCU 로컬 연동', value: lcuStatus },
      { name: '자동 녹음 모드', value: autoStatus },
      {
        name: '로스터 연결',
        value: `${links.length} / ${roster.length}명 (미연결 시 닉네임 자동 추론)`,
        inline: true,
      },
      { name: 'AI / STT 키', value: aiKeySource, inline: true },
      { name: 'Riot API', value: riotStatus, inline: true }
    )
    .setFooter({ text: '채팅 단축키: !시작 · !종료 · !회고 · !상태 · !자동켜기 · !자동끄기' });
}

export async function handleSlashCommand(
  interaction: ChatInputCommandInteraction,
  ctx: BotCommandContext
): Promise<void> {
  if (!isGuildAllowed(interaction.guildId)) {
    await interaction.reply({
      content: '⚠️ 허용되지 않은 디스코드 서버입니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const callerMember = interaction.member as GuildMember | null;
  if (!canUseBot(callerMember)) {
    await interaction.reply({
      content: '⚠️ 허용된 팀원만 이 명령어를 사용할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  try {
    switch (interaction.commandName) {
      case 'link':
        await handleLink(interaction);
        break;
      case 'links':
        await handleLinks(interaction);
        break;
      case 'rec': {
        const sub = interaction.options.getSubcommand();
        if (sub === 'start') {
          await handleRecStart(interaction, ctx);
        } else if (sub === 'stop') {
          await handleRecStop(interaction, ctx);
        }
        break;
      }
      case 'review':
        await handleReview(interaction, ctx);
        break;
      case 'auto':
        await handleAuto(interaction);
        break;
      case 'status':
        await interaction.reply({
          embeds: [buildStatusEmbed(ctx, interaction.guild?.id)],
          flags: MessageFlags.Ephemeral,
        });
        break;
    }
  } catch (err) {
    console.error(`[Discord Bot] 명령어 /${interaction.commandName} 처리 오류:`, err);
    const safeMsg = '❌ 명령어 처리 중 오류가 발생했습니다. 로컬 콘솔 로그를 확인해 주세요.';
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content: safeMsg }).catch(() => {});
    } else {
      await interaction
        .reply({ content: safeMsg, flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }
}

async function handleLink(interaction: ChatInputCommandInteraction): Promise<void> {
  const memberKey = interaction.options.getString('member', true);
  const targetUser = interaction.options.getUser('user') ?? interaction.user;
  const callerMember = interaction.member as GuildMember | null;

  const { roster } = getActiveTeamRoster(DEFAULT_TEAM_ID);
  const matched = roster.find((m) => m.memberKey === memberKey);

  if (!matched) {
    await interaction.reply({
      content: `로스터에서 \`${memberKey}\`를 찾지 못했습니다.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const existingSlotOwner = getDiscordMemberLinkByMemberKey(matched.memberKey, DEFAULT_TEAM_ID);
  const auth = authorizeRosterLinkAction({
    caller: callerMember,
    targetUserId: targetUser.id,
    existingSlotOwnerDiscordId: existingSlotOwner?.discordUserId ?? null,
  });

  if (!auth.allowed) {
    await interaction.reply({
      content: auth.reason,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  upsertDiscordMemberLink({
    discordUserId: targetUser.id,
    memberKey: matched.memberKey,
    discordUsername: targetUser.username,
    teamId: DEFAULT_TEAM_ID,
  });

  await interaction.reply({
    content: `✅ <@${targetUser.id}> 님을 **${matched.displayName}** (\`${matched.gameName}#${matched.tagLine}\`) 로스터와 연결했습니다!`,
  });
}

async function handleLinks(interaction: ChatInputCommandInteraction): Promise<void> {
  const { roster } = getActiveTeamRoster(DEFAULT_TEAM_ID);
  const links = listDiscordMemberLinks(DEFAULT_TEAM_ID);
  const linkByMemberKey = new Map(links.map((l) => [l.memberKey, l]));

  const lines = roster.map((m) => {
    const link = linkByMemberKey.get(m.memberKey);
    if (link) {
      return `• **${m.displayName}** (\`${m.gameName}#${m.tagLine}\`) ↔ <@${link.discordUserId}>`;
    }
    return `• **${m.displayName}** (\`${m.gameName}#${m.tagLine}\`) ↔ _미연결 (닉네임 자동 추론)_`;
  });

  const embed = new EmbedBuilder()
    .setColor(0x6366f1)
    .setTitle('🔗 RiftPulse 로스터 ↔ 디스코드 연결 현황')
    .setDescription(lines.join('\n'))
    .setFooter({ text: '관리자는 /link member:... user:@팀원 으로 대신 연결할 수 있어요!' });

  await interaction.reply({ embeds: [embed] });
}

async function handleRecStart(
  interaction: ChatInputCommandInteraction,
  ctx: BotCommandContext
): Promise<void> {
  if (!interaction.guild || !interaction.member) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const cd = ctx.cooldowns.checkAndMark(interaction.guild.id, 'rec-start', REC_START_COOLDOWN_MS);
  if (!cd.allowed) {
    await interaction.reply({
      content: `⏳ 녹음 시작 요청이 너무 빠릅니다. ${cd.retryAfterSec}초 후 다시 시도해 주세요.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const member = interaction.member as GuildMember;
  const voiceChannel = member.voice?.channel;
  if (!voiceChannel) {
    await interaction.reply({
      content: '먼저 게임할 **디스코드 음성 채널**에 입장한 뒤 `/rec start`를 실행해 주세요!',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply();

  const res = await ctx.startRecordingCore({
    guild: interaction.guild,
    voiceChannel,
    textChannelId: interaction.channelId,
    startedByDiscordId: interaction.user.id,
    triggerLabel: '수동 시작',
  });

  if (res.ok) {
    await interaction.editReply({ embeds: [res.embed] });
  } else {
    await interaction.editReply({ content: res.reason });
  }
}

async function handleRecStop(
  interaction: ChatInputCommandInteraction,
  ctx: BotCommandContext
): Promise<void> {
  if (!interaction.guild) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (!ctx.activeRecorders.has(interaction.guild.id)) {
    await interaction.reply({
      content: '현재 진행 중인 보이스 기록이 없습니다. (`/rec start` 또는 `!시작`으로 먼저 시작해 주세요)',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply();
  await interaction.editReply({
    content:
      '⏳ 보이스 기록을 종료했습니다. 남은 음성을 텍스트로 정리하고 Riot 매치 타임라인과 매칭하는 중이에요… (약 10~30초 소요)',
  });

  const res = await ctx.stopRecordingAndBuildReview({ guildId: interaction.guild.id });
  if (res.ok) {
    await interaction.editReply({
      content: '✅ **고생하셨습니다! 방금 판 3분 보이스 회고 도착했어요 👇**',
      embeds: [res.embed],
    });
  } else {
    await interaction.editReply({ content: res.reason });
  }
}

async function handleReview(
  interaction: ChatInputCommandInteraction,
  ctx: BotCommandContext
): Promise<void> {
  if (!interaction.guild) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const cd = ctx.cooldowns.checkAndMark(interaction.guild.id, 'review', REVIEW_COOLDOWN_MS);
  if (!cd.allowed) {
    await interaction.reply({
      content: `⏳ 회고 재생성 요청이 너무 빠릅니다. ${cd.retryAfterSec}초 후 다시 시도해 주세요.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const sessionIdArg = interaction.options.getString('session_id')?.trim();
  const session = sessionIdArg
    ? getVoiceSession(sessionIdArg)
    : getLatestVoiceSession(interaction.guild.id);

  // Security: ensure the requested session belongs to this Discord server
  if (!session || session.guildId !== interaction.guild.id) {
    await interaction.reply({
      content:
        '이 서버에서 회고할 보이스 세션을 찾지 못했습니다. 먼저 `/rec start` ~ `/rec stop`으로 한 판 기록해 주세요!',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (ctx.activeRecorders.get(interaction.guild.id)?.session.id === session.id) {
    await interaction.reply({
      content: '아직 녹음 중인 세션입니다! 먼저 `/rec stop` 또는 `!종료`로 종료해 주세요.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply();

  try {
    const review = await generateCommsReviewForSession(session, { trySyncRiot: true });
    const embed = buildCommsReviewEmbed(review);
    await interaction.editReply({
      content: '🔄 **최신 Riot 전적과 다시 매칭한 3분 보이스 회고입니다!**',
      embeds: [embed],
    });
  } catch (err) {
    console.error('[Discord Bot] /review 회고 재생성 오류:', err);
    await interaction.editReply({
      content: '❌ 회고 재생성 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요. (상세 로그: 로컬 콘솔)',
    });
  }
}

async function handleAuto(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const callerMember = interaction.member as GuildMember | null;
  if (!canManageSettings(callerMember)) {
    await interaction.reply({
      content:
        '⚠️ 자동 녹음 설정은 서버 관리자 또는 `DISCORD_ALLOWED_USER_IDS`에 등록된 관리자만 변경할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const enabled = interaction.options.getBoolean('enabled', true);
  upsertGuildSettings(interaction.guild.id, {
    autoRecordEnabled: enabled,
    textChannelId: interaction.channelId,
  });

  await interaction.reply({
    content: enabled
      ? '✅ **LCU 자동 녹음 모드를 켰습니다!** 이제 롤 게임이 시작되면 자동으로 보이스 기록을 시작하고, 끝나면 이 채널에 3분 회고를 올려드릴게요.'
      : '⚪ **LCU 자동 녹음 모드를 껐습니다.** 필요할 때 `/rec start` 또는 `!시작`으로 수동 실행해 주세요.',
  });
}

export async function handleChatShortcut(message: Message, ctx: BotCommandContext): Promise<void> {
  if (message.author.bot || !message.guild) return;
  if (!isGuildAllowed(message.guild.id)) return;

  const text = message.content.trim().toLowerCase();
  if (!text.startsWith('!')) return;

  const isKnownShortcut = [
    '!시작',
    '!녹음',
    '!start',
    '!종료',
    '!끝',
    '!stop',
    '!회고',
    '!review',
    '!상태',
    '!status',
    '!자동켜기',
    '!자동끄기',
  ].includes(text);
  if (!isKnownShortcut) return;

  if (!canUseBot(message.member)) {
    await message.reply('⚠️ 허용된 팀원만 이 명령어를 사용할 수 있습니다.');
    return;
  }

  if (text === '!시작' || text === '!녹음' || text === '!start') {
    const cd = ctx.cooldowns.checkAndMark(message.guild.id, 'rec-start', REC_START_COOLDOWN_MS);
    if (!cd.allowed) {
      await message.reply(`⏳ 녹음 시작 요청이 너무 빠릅니다. ${cd.retryAfterSec}초 후 다시 시도해 주세요.`);
      return;
    }

    const voiceChannel = message.member?.voice?.channel;
    if (!voiceChannel) {
      await message.reply('먼저 **음성 채널**에 들어가신 뒤 `!시작`을 입력해 주세요!');
      return;
    }
    const res = await ctx.startRecordingCore({
      guild: message.guild,
      voiceChannel,
      textChannelId: message.channelId,
      startedByDiscordId: message.author.id,
      triggerLabel: '채팅 명령',
    });
    if (res.ok) {
      await message.reply({ embeds: [res.embed] });
    } else {
      await message.reply(res.reason);
    }
    return;
  }

  if (text === '!종료' || text === '!끝' || text === '!stop') {
    if (!ctx.activeRecorders.has(message.guild.id)) {
      await message.reply('현재 진행 중인 보이스 기록이 없습니다. (`!시작`으로 먼저 켜주세요)');
      return;
    }
    const statusMsg = await message.reply(
      '⏳ 보이스 기록을 종료했어요! 남은 음성을 정리하고 Riot 전적과 매칭 중입니다… (약 10~30초)'
    );
    const res = await ctx.stopRecordingAndBuildReview({ guildId: message.guild.id });
    if (res.ok) {
      await statusMsg.edit({
        content: '✅ **고생하셨습니다! 방금 판 3분 보이스 회고 도착했어요 👇**',
        embeds: [res.embed],
      });
    } else {
      await statusMsg.edit({ content: res.reason });
    }
    return;
  }

  if (text === '!회고' || text === '!review') {
    const cd = ctx.cooldowns.checkAndMark(message.guild.id, 'review', REVIEW_COOLDOWN_MS);
    if (!cd.allowed) {
      await message.reply(`⏳ 회고 재생성 요청이 너무 빠릅니다. ${cd.retryAfterSec}초 후 다시 시도해 주세요.`);
      return;
    }

    const session = getLatestVoiceSession(message.guild.id);
    if (!session) {
      await message.reply('회고할 보이스 기록이 아직 없어요! 먼저 `!시작` ~ `!종료`로 한 판 기록해 주세요.');
      return;
    }
    if (ctx.activeRecorders.get(message.guild.id)?.session.id === session.id) {
      await message.reply('아직 기록 중이에요! 먼저 `!종료`로 끝내주세요.');
      return;
    }
    const statusMsg = await message.reply('🔄 최신 Riot 전적과 다시 매칭해서 3분 회고를 만들고 있어요…');
    try {
      const review = await generateCommsReviewForSession(session, { trySyncRiot: true });
      await statusMsg.edit({
        content: '🔄 **최신 Riot 전적과 다시 매칭한 3분 보이스 회고입니다!**',
        embeds: [buildCommsReviewEmbed(review)],
      });
    } catch (err) {
      console.error('[Discord Bot] !회고 재생성 오류:', err);
      await statusMsg.edit({
        content: '❌ 회고 재생성 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요. (상세 로그: 로컬 콘솔)',
      });
    }
    return;
  }

  if (text === '!상태' || text === '!status') {
    await message.reply({ embeds: [buildStatusEmbed(ctx, message.guild.id)] });
    return;
  }

  if (text === '!자동켜기') {
    if (!canManageSettings(message.member)) {
      await message.reply(
        '⚠️ 자동 녹음 설정은 서버 관리자 또는 `DISCORD_ALLOWED_USER_IDS`에 등록된 관리자만 변경할 수 있습니다.'
      );
      return;
    }
    upsertGuildSettings(message.guild.id, {
      autoRecordEnabled: true,
      textChannelId: message.channelId,
    });
    await message.reply(
      '✅ **LCU 자동 녹음 모드를 켰습니다!** 이제 롤 게임이 시작되면 자동으로 기록하고, 끝나면 이 채널에 3분 회고를 올려드릴게요.'
    );
    return;
  }

  if (text === '!자동끄기') {
    if (!canManageSettings(message.member)) {
      await message.reply(
        '⚠️ 자동 녹음 설정은 서버 관리자 또는 `DISCORD_ALLOWED_USER_IDS`에 등록된 관리자만 변경할 수 있습니다.'
      );
      return;
    }
    upsertGuildSettings(message.guild.id, { autoRecordEnabled: false });
    await message.reply('⚪ **LCU 자동 녹음 모드를 껐습니다.** 필요할 때 `!시작`으로 켜주세요.');
  }
}
