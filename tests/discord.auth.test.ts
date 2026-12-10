import { PermissionFlagsBits } from 'discord.js';
import { afterEach, describe, expect, it } from 'vitest';
import {
  authorizeRosterLinkAction,
  canManageSettings,
  GuildCooldownTracker,
  isGuildAllowed,
  type MinimalMemberAuth,
} from '../server/discord/auth.ts';

function makeMember(id: string, admin = false): MinimalMemberAuth {
  return {
    id,
    permissions: {
      has: (perm: bigint) => admin && perm === PermissionFlagsBits.Administrator,
    },
  };
}

describe('Discord RBAC & privilege escalation prevention', () => {
  afterEach(() => {
    delete process.env.DISCORD_ALLOWED_USER_IDS;
    delete process.env.DISCORD_GUILD_ID;
  });

  it('prevents unprivileged members from managing settings even without allowlist', () => {
    const regularUser = makeMember('user-regular', false);
    const adminUser = makeMember('user-admin', true);

    expect(canManageSettings(regularUser)).toBe(false);
    expect(canManageSettings(adminUser)).toBe(true);
  });

  it('grants manage permissions to explicitly allowlisted users', () => {
    process.env.DISCORD_ALLOWED_USER_IDS = 'user-trusted,user-lead';
    expect(canManageSettings(makeMember('user-trusted', false))).toBe(true);
    expect(canManageSettings(makeMember('user-outsider', false))).toBe(false);
  });

  it('blocks non-managers from hijacking an already-claimed roster slot or linking others', () => {
    const regular = makeMember('user-1', false);
    const admin = makeMember('admin-1', true);

    // Self-linking an empty slot is allowed
    expect(
      authorizeRosterLinkAction({
        caller: regular,
        targetUserId: 'user-1',
        existingSlotOwnerDiscordId: null,
      }).allowed
    ).toBe(true);

    // Self-linking an already occupied slot is DENIED
    expect(
      authorizeRosterLinkAction({
        caller: regular,
        targetUserId: 'user-1',
        existingSlotOwnerDiscordId: 'user-owner',
      }).allowed
    ).toBe(false);

    // Linking another user as regular member is DENIED
    expect(
      authorizeRosterLinkAction({
        caller: regular,
        targetUserId: 'user-2',
        existingSlotOwnerDiscordId: null,
      }).allowed
    ).toBe(false);

    // Admin can reassign an occupied slot for another user
    expect(
      authorizeRosterLinkAction({
        caller: admin,
        targetUserId: 'user-2',
        existingSlotOwnerDiscordId: 'user-owner',
      }).allowed
    ).toBe(true);
  });

  it('enforces DISCORD_GUILD_ID restriction when configured', () => {
    process.env.DISCORD_GUILD_ID = 'guild-team-1';
    expect(isGuildAllowed('guild-team-1')).toBe(true);
    expect(isGuildAllowed('guild-other')).toBe(false);
    expect(isGuildAllowed(null)).toBe(false);
  });

  it('enforces per-guild cooldowns', () => {
    const tracker = new GuildCooldownTracker();
    expect(tracker.checkAndMark('g1', 'review', 10_000, 1000).allowed).toBe(true);
    const blocked = tracker.checkAndMark('g1', 'review', 10_000, 3000);
    expect(blocked.allowed).toBe(false);
    expect(tracker.checkAndMark('g1', 'review', 10_000, 11_500).allowed).toBe(true);
  });
});
