import { PermissionFlagsBits, type GuildMember } from 'discord.js';
import { getDiscordAllowedUserIds, getDiscordGuildId } from '../config/env.ts';

export interface MinimalMemberAuth {
  id: string;
  permissions?: {
    has: (perm: bigint) => boolean;
  };
}

export function isGuildAllowed(guildId: string | null | undefined): boolean {
  if (!guildId) return false;
  const allowedGuildId = getDiscordGuildId();
  if (!allowedGuildId) return true;
  return guildId === allowedGuildId;
}

export function isServerAdmin(member: MinimalMemberAuth | GuildMember | null | undefined): boolean {
  if (!member?.permissions) return false;
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild)
  );
}

export function canUseBot(member: MinimalMemberAuth | GuildMember | null | undefined): boolean {
  if (!member) return false;
  const allowlist = getDiscordAllowedUserIds();
  if (!allowlist) return true;
  return allowlist.has(member.id) || isServerAdmin(member);
}

/**
 * Only server administrators or explicitly allowlisted users may manage bot settings
 * (/auto, /link for other users, or reassigning already-claimed roster slots).
 * Prevents self-link privilege escalation by unprivileged guild members.
 */
export function canManageSettings(
  member: MinimalMemberAuth | GuildMember | null | undefined
): boolean {
  if (!member) return false;
  if (!canUseBot(member)) return false;
  if (isServerAdmin(member)) return true;

  const allowlist = getDiscordAllowedUserIds();
  return Boolean(allowlist && allowlist.has(member.id));
}

export function authorizeRosterLinkAction(params: {
  caller: MinimalMemberAuth | GuildMember | null | undefined;
  targetUserId: string;
  existingSlotOwnerDiscordId: string | null;
}): { allowed: true } | { allowed: false; reason: string } {
  const { caller, targetUserId, existingSlotOwnerDiscordId } = params;
  if (!caller || !canUseBot(caller)) {
    return { allowed: false, reason: '⚠️ 허용된 팀원만 이 명령어를 사용할 수 있습니다.' };
  }

  const isManager = canManageSettings(caller);
  const isSelf = caller.id === targetUserId;

  if (!isSelf && !isManager) {
    return {
      allowed: false,
      reason:
        '⚠️ 다른 팀원의 계정을 대신 연결하려면 서버 관리자이거나 `DISCORD_ALLOWED_USER_IDS`에 등록되어 있어야 합니다.',
    };
  }

  if (
    existingSlotOwnerDiscordId &&
    existingSlotOwnerDiscordId !== targetUserId &&
    !isManager
  ) {
    return {
      allowed: false,
      reason:
        '⚠️ 이미 다른 팀원이 연결한 로스터 슬롯입니다. 변경이 필요하면 서버 관리자에게 요청해 주세요.',
    };
  }

  return { allowed: true };
}

export class GuildCooldownTracker {
  private readonly lastUsed = new Map<string, number>();

  checkAndMark(
    guildId: string,
    action: string,
    cooldownMs: number,
    now = Date.now()
  ): { allowed: true } | { allowed: false; retryAfterSec: number } {
    const key = `${guildId}:${action}`;
    const prev = this.lastUsed.get(key);
    if (prev !== undefined) {
      const elapsed = now - prev;
      if (elapsed < cooldownMs) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000)),
        };
      }
    }
    this.lastUsed.set(key, now);
    return { allowed: true };
  }
}
