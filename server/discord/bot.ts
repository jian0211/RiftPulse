import dotenv from 'dotenv';
import {
  ChannelType,
  ChatInputCommandInteraction,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  Guild,
  GuildMember,
  Message,
  MessageFlags,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  TextBasedChannel,
  VoiceBasedChannel,
} from 'discord.js';
import { buildCommsReviewEmbed, generateCommsReviewForSession } from './commsReviewer.ts';
import { LocalLcuWatcher } from './lcuWatcher.ts';
import {
  createVoiceSession,
  DEFAULT_TEAM_ID,
  getActiveTeamRoster,
  getDiscordMemberLink,
  getLatestVoiceSession,
  getVoiceSession,
  listDiscordMemberLinks,
  updateVoiceSession,
  upsertDiscordMemberLink,
} from './store.ts';
import { GeminiBatchSttProvider, getDiscordAiApiKey } from './stt.ts';
import { GuildVoiceRecorder } from './voiceRecorder.ts';

dotenv.config();

const activeRecorders = new Map<string, GuildVoiceRecorder>();
const sttProvider = new GeminiBatchSttProvider();

// Guild -> preferred text channel ID for automated (LCU) notifications & reviews
const guildTextChannelMap = new Map<string, string>();
let lcuAutoRecordEnabled = process.env.LCU_AUTO_RECORD?.trim().toLowerCase() !== 'false';
let lcuWatcher: LocalLcuWatcher | null = null;
let discordClientRef: Client | null = null;

function rememberTextChannel(guildId: string, channelId: string): void {
  guildTextChannelMap.set(guildId, channelId);
}

function getAllowedUserIds(): Set<string> | null {
  const raw = process.env.DISCORD_ALLOWED_USER_IDS?.trim();
  if (!raw) return null;
  const ids = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return ids.length > 0 ? new Set(ids) : null;
}

function isGuildAllowed(guildId: string | null | undefined): boolean {
  if (!guildId) return false;
  const allowedGuildId = process.env.DISCORD_GUILD_ID?.trim();
  if (!allowedGuildId) return true;
  return guildId === allowedGuildId;
}

function isServerAdmin(member: GuildMember | null | undefined): boolean {
  if (!member) return false;
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild)
  );
}

function canUseBot(member: GuildMember | null | undefined): boolean {
  if (!member) return false;
  const allowlist = getAllowedUserIds();
  if (!allowlist) return true;
  return allowlist.has(member.id) || isServerAdmin(member);
}

function canManageSettings(member: GuildMember | null | undefined): boolean {
  if (!member) return false;
  if (!canUseBot(member)) return false;
  if (isServerAdmin(member)) return true;

  const allowlist = getAllowedUserIds();
  if (allowlist && allowlist.has(member.id)) return true;

  // If no allowlist is configured, allow linked roster members (or anyone before first link is created)
  const existingLinks = listDiscordMemberLinks(DEFAULT_TEAM_ID);
  if (existingLinks.length === 0) return true;
  return Boolean(getDiscordMemberLink(member.id));
}

function buildSlashCommands() {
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

async function registerSlashCommands(token: string, applicationId: string): Promise<void> {
  const rest = new REST({ version: '10' }).setToken(token);
  const commands = buildSlashCommands();
  const guildId = process.env.DISCORD_GUILD_ID?.trim();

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

/**
 * Find the target guild, active voice channel, and output text channel for automated LCU triggers.
 */
async function resolveAutomationTarget(): Promise<{
  guild: Guild;
  voiceChannel: VoiceBasedChannel | null;
  textChannel: (TextBasedChannel & { send: Function }) | null;
} | null> {
  const client = discordClientRef;
  if (!client || !client.isReady()) return null;

  const preferredGuildId = process.env.DISCORD_GUILD_ID?.trim();
  const guild =
    (preferredGuildId ? client.guilds.cache.get(preferredGuildId) : undefined) ??
    client.guilds.cache.first();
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

  // Resolve text channel: remembered -> DISCORD_TEXT_CHANNEL_ID -> systemChannel -> first sendable text channel
  const rememberedId =
    guildTextChannelMap.get(guild.id) || process.env.DISCORD_TEXT_CHANNEL_ID?.trim();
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
    textChannel: textChannel && 'send' in textChannel ? (textChannel as TextBasedChannel & { send: Function }) : null,
  };
}

/**
 * Shared core helper: start voice recording in a given voice channel.
 */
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

  rememberTextChannel(params.guild.id, params.textChannelId);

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
          '• **프라이버시 안내**: 원본 음성은 텍스트 변환 직후 메모리에서 즉시 파기되며, 파일로 저장되지 않습니다.',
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

/**
 * Shared core helper: stop recording, flush STT, sync Riot match, and build 3-minute review embed.
 */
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

function buildStatusEmbed(guildId?: string): EmbedBuilder {
  const active = guildId ? activeRecorders.get(guildId) : undefined;
  const links = listDiscordMemberLinks(DEFAULT_TEAM_ID);
  const { roster } = getActiveTeamRoster(DEFAULT_TEAM_ID);

  const aiKeySource = process.env.DISCORD_AI_API_KEY?.trim()
    ? 'DISCORD_AI_API_KEY (별도 무료 키)'
    : process.env.GEMINI_API_KEY?.trim()
      ? 'GEMINI_API_KEY (공용 키 폴백)'
      : '❌ 미설정';

  const riotStatus = process.env.RIOT_API_KEY?.trim() ? '✅ 연결됨' : '⚠️ 미설정 (보이스 단독 회고)';

  const lcuStatus = lcuWatcher?.isConnected()
    ? `✅ 롤 클라이언트 감지됨 (상태: ${lcuWatcher.getLastPhase() || 'Lobby'})`
    : '⚪ 롤 클라이언트 미감지 (로컬에서 롤 실행 시 자동 연결)';

  const autoStatus = lcuAutoRecordEnabled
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
      { name: '로스터 연결', value: `${links.length} / ${roster.length}명 (미연결 시 닉네임 자동 추론)`, inline: true },
      { name: 'AI / STT 키', value: aiKeySource, inline: true },
      { name: 'Riot API', value: riotStatus, inline: true }
    )
    .setFooter({ text: '채팅 단축키: !시작 · !종료 · !회고 · !상태 · !자동켜기 · !자동끄기' });
}

// ---------------------------------------------------------------------------
// Slash Command Handlers
// ---------------------------------------------------------------------------

async function handleLink(interaction: ChatInputCommandInteraction): Promise<void> {
  const memberKey = interaction.options.getString('member', true);
  const targetUser = interaction.options.getUser('user') ?? interaction.user;
  const callerMember = interaction.member as GuildMember | null;

  if (targetUser.id !== interaction.user.id && !canManageSettings(callerMember)) {
    await interaction.reply({
      content: '⚠️ 다른 팀원의 계정을 대신 연결하려면 서버 관리자이거나 먼저 로스터에 연결된 팀원이어야 합니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const { roster } = getActiveTeamRoster(DEFAULT_TEAM_ID);
  const matched = roster.find((m) => m.memberKey === memberKey);

  if (!matched) {
    await interaction.reply({
      content: `로스터에서 \`${memberKey}\`를 찾지 못했습니다.`,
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
    .setFooter({ text: '혼자서도 /link member:... user:@팀원 으로 대신 연결할 수 있어요!' });

  await interaction.reply({ embeds: [embed] });
}

async function handleRecStart(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild || !interaction.member) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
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

  const res = await startRecordingCore({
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

async function handleRecStop(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (!activeRecorders.has(interaction.guild.id)) {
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

  const res = await stopRecordingAndBuildReview({ guildId: interaction.guild.id });
  if (res.ok) {
    await interaction.editReply({
      content: '✅ **고생하셨습니다! 방금 판 3분 보이스 회고 도착했어요 👇**',
      embeds: [res.embed],
    });
  } else {
    await interaction.editReply({ content: res.reason });
  }
}

async function handleReview(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild) {
    await interaction.reply({
      content: '서버(길드) 텍스트 채널에서만 사용할 수 있습니다.',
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
      content: '이 서버에서 회고할 보이스 세션을 찾지 못했습니다. 먼저 `/rec start` ~ `/rec stop`으로 한 판 기록해 주세요!',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (activeRecorders.get(interaction.guild.id)?.session.id === session.id) {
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
  const callerMember = interaction.member as GuildMember | null;
  if (!canManageSettings(callerMember)) {
    await interaction.reply({
      content: '⚠️ 자동 녹음 설정은 서버 관리자 또는 로스터에 연결된 팀원만 변경할 수 있습니다.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const enabled = interaction.options.getBoolean('enabled', true);
  lcuAutoRecordEnabled = enabled;
  if (interaction.guild) {
    rememberTextChannel(interaction.guild.id, interaction.channelId);
  }
  await interaction.reply({
    content: enabled
      ? '✅ **LCU 자동 녹음 모드를 켰습니다!** 이제 롤 게임이 시작되면 자동으로 보이스 기록을 시작하고, 끝나면 이 채널에 3분 회고를 올려드릴게요.'
      : '⚪ **LCU 자동 녹음 모드를 껐습니다.** 필요할 때 `/rec start` 또는 `!시작`으로 수동 실행해 주세요.',
  });
}

// ---------------------------------------------------------------------------
// Quick Discord Text Chat Shortcuts (!시작, !종료, !회고, !상태, !자동켜기/끄기)
// ---------------------------------------------------------------------------

async function handleChatShortcut(message: Message): Promise<void> {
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
    const voiceChannel = message.member?.voice?.channel;
    if (!voiceChannel) {
      await message.reply('먼저 **음성 채널**에 들어가신 뒤 `!시작`을 입력해 주세요!');
      return;
    }
    const res = await startRecordingCore({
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
    if (!activeRecorders.has(message.guild.id)) {
      await message.reply('현재 진행 중인 보이스 기록이 없습니다. (`!시작`으로 먼저 켜주세요)');
      return;
    }
    const statusMsg = await message.reply(
      '⏳ 보이스 기록을 종료했어요! 남은 음성을 정리하고 Riot 전적과 매칭 중입니다… (약 10~30초)'
    );
    const res = await stopRecordingAndBuildReview({ guildId: message.guild.id });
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
    const session = getLatestVoiceSession(message.guild.id);
    if (!session) {
      await message.reply('회고할 보이스 기록이 아직 없어요! 먼저 `!시작` ~ `!종료`로 한 판 기록해 주세요.');
      return;
    }
    if (activeRecorders.get(message.guild.id)?.session.id === session.id) {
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
    await message.reply({ embeds: [buildStatusEmbed(message.guild.id)] });
    return;
  }

  if (text === '!자동켜기') {
    if (!canManageSettings(message.member)) {
      await message.reply('⚠️ 자동 녹음 설정은 서버 관리자 또는 로스터에 연결된 팀원만 변경할 수 있습니다.');
      return;
    }
    lcuAutoRecordEnabled = true;
    rememberTextChannel(message.guild.id, message.channelId);
    await message.reply(
      '✅ **LCU 자동 녹음 모드를 켰습니다!** 이제 롤 게임이 시작되면 자동으로 기록하고, 끝나면 이 채널에 3분 회고를 올려드릴게요.'
    );
    return;
  }

  if (text === '!자동끄기') {
    if (!canManageSettings(message.member)) {
      await message.reply('⚠️ 자동 녹음 설정은 서버 관리자 또는 로스터에 연결된 팀원만 변경할 수 있습니다.');
      return;
    }
    lcuAutoRecordEnabled = false;
    await message.reply('⚪ **LCU 자동 녹음 모드를 껐습니다.** 필요할 때 `!시작`으로 켜주세요.');
  }
}

// ---------------------------------------------------------------------------
// Local LCU Watcher Wiring (Auto Start/Stop + LoL Client Chat Commands)
// ---------------------------------------------------------------------------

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
      if (!lcuAutoRecordEnabled) return;
      const target = await resolveAutomationTarget();
      if (!target || !target.voiceChannel || !target.textChannel) {
        console.log('[LCU Watcher] 게임 시작 감지됨 — 입장할 디스코드 음성 채널에 유저가 없어 자동 녹음을 건너뜁니다.');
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
      if (!lcuAutoRecordEnabled) return;
      const target = await resolveAutomationTarget();
      if (!target || !activeRecorders.has(target.guild.id)) return;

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
            content: '❌ 회고 재생성 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요. (상세 로그: 로컬 콘솔)',
          });
        }
      }
    },
  });

  lcuWatcher.start();
}

// ---------------------------------------------------------------------------
// Bot Bootstrap (with graceful MessageContent intent fallback)
// ---------------------------------------------------------------------------

function wireClientEvents(client: Client, token: string, enableChatShortcuts: boolean): void {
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
            await handleRecStart(interaction);
          } else if (sub === 'stop') {
            await handleRecStop(interaction);
          }
          break;
        }
        case 'review':
          await handleReview(interaction);
          break;
        case 'auto':
          await handleAuto(interaction);
          break;
        case 'status':
          await interaction.reply({
            embeds: [buildStatusEmbed(interaction.guild?.id)],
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
  });

  if (enableChatShortcuts) {
    client.on(Events.MessageCreate, (message) => {
      void handleChatShortcut(message).catch((err) => {
        console.error('[Discord Bot] 채팅 단축키 처리 오류:', err);
      });
    });
  }
}

export async function startDiscordBot(): Promise<Client> {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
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

  const shutdown = async () => {
    console.log('\n[Discord Bot] 안전하게 종료하는 중...');
    lcuWatcher?.stop();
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
  };

  process.once('SIGINT', () => {
    void shutdown().finally(() => process.exit(0));
  });
  process.once('SIGTERM', () => {
    void shutdown().finally(() => process.exit(0));
  });

  return client;
}

// Run directly when executed via `npm run bot` / `tsx server/discord/bot.ts`
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('bot.ts') || process.argv[1].endsWith('bot.js'));

if (isDirectRun) {
  startDiscordBot().catch((err) => {
    console.error('[Discord Bot] 시작 실패:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
