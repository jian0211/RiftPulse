import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_COACH_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
const DEFAULT_STT_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;
const DEFAULT_REVIEW_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;
const DEFAULT_STORY_FEEDBACK_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
] as const;

function parseCsvList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getServerHost(): string {
  if (process.env.HOST?.trim()) return process.env.HOST.trim();
  return isProductionEnv() || Boolean(process.env.K_SERVICE) ? '0.0.0.0' : '127.0.0.1';
}

export function getServerPort(): number {
  const raw = Number(process.env.PORT);
  return Number.isFinite(raw) && raw > 0 ? raw : 3000;
}

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function getAdminApiToken(): string | null {
  return process.env.ADMIN_API_TOKEN?.trim() || null;
}

export function getRiotApiKey(): string | null {
  return process.env.RIOT_API_KEY?.trim() || null;
}

export function getGeminiApiKey(): string | null {
  return process.env.GEMINI_API_KEY?.trim() || null;
}

export function getDiscordBotToken(): string | null {
  return process.env.DISCORD_BOT_TOKEN?.trim() || null;
}

export function getDiscordAiApiKey(): string | null {
  return process.env.DISCORD_AI_API_KEY?.trim() || getGeminiApiKey();
}

export function getDiscordGuildId(): string | null {
  return process.env.DISCORD_GUILD_ID?.trim() || null;
}

export function getDiscordTextChannelId(): string | null {
  return process.env.DISCORD_TEXT_CHANNEL_ID?.trim() || null;
}

export function getDiscordAllowedUserIds(): Set<string> | null {
  const ids = parseCsvList(process.env.DISCORD_ALLOWED_USER_IDS);
  return ids.length > 0 ? new Set(ids) : null;
}

export function isDiscordBotDisabled(): boolean {
  return process.env.DISABLE_DISCORD_BOT?.trim().toLowerCase() === 'true';
}

export function getDefaultLcuAutoRecord(): boolean {
  return process.env.LCU_AUTO_RECORD?.trim().toLowerCase() !== 'false';
}

export function getLcuLockfilePath(): string | null {
  return process.env.LCU_LOCKFILE_PATH?.trim() || null;
}

export function allowTmpDbFallback(): boolean {
  return process.env.ALLOW_TMP_DB_FALLBACK?.trim().toLowerCase() === 'true';
}

export function includePrivateSnapshotFields(): boolean {
  return process.env.INCLUDE_PRIVATE_SNAPSHOT_FIELDS?.trim().toLowerCase() === 'true';
}

export function getCoachModels(): readonly string[] {
  const custom = parseCsvList(process.env.COACH_MODELS);
  return custom.length > 0 ? custom : DEFAULT_COACH_MODELS;
}

export function getSttModels(): readonly string[] {
  const custom = parseCsvList(process.env.DISCORD_STT_MODELS);
  return custom.length > 0 ? custom : DEFAULT_STT_MODELS;
}

export function getReviewModels(): readonly string[] {
  const custom = parseCsvList(process.env.DISCORD_REVIEW_MODELS);
  return custom.length > 0 ? custom : DEFAULT_REVIEW_MODELS;
}

export function getStoryFeedbackModels(): readonly string[] {
  const custom = parseCsvList(process.env.STORY_FEEDBACK_MODELS);
  return custom.length > 0 ? custom : DEFAULT_STORY_FEEDBACK_MODELS;
}

export function getAllowedOrigins(port: number): Set<string> {
  const origins = new Set<string>([
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    `http://[::1]:${port}`,
  ]);

  const candidates = [
    process.env.APP_URL?.trim(),
    ...parseCsvList(process.env.ALLOWED_ORIGINS),
  ].filter((v): v is string => Boolean(v));

  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      origins.add(parsed.origin);
    } catch {
      // Ignore malformed URLs in optional env vars
    }
  }

  return origins;
}

export function getAllowedHosts(port: number): Set<string> {
  const hosts = new Set<string>([
    `localhost:${port}`,
    `127.0.0.1:${port}`,
    `[::1]:${port}`,
    'localhost',
    '127.0.0.1',
  ]);

  for (const origin of getAllowedOrigins(port)) {
    try {
      const parsed = new URL(origin);
      hosts.add(parsed.host);
    } catch {
      // Ignore
    }
  }

  return hosts;
}
