import { describe, expect, it } from 'vitest';
import { createDiscordDatabase } from '../server/discord/discordDb.ts';
import {
  DEFAULT_TEAM_ID,
  getDiscordMemberLink,
  getDiscordMemberLinkByMemberKey,
  getGuildSettings,
  upsertDiscordMemberLink,
  upsertGuildSettings,
} from '../server/discord/store.ts';

describe('Discord local DB schema, unique roster slots & guild_settings persistence', () => {
  it('enforces unique member_key ownership per team and reassigns cleanly', () => {
    const conn = createDiscordDatabase(':memory:');
    try {
      upsertDiscordMemberLink(
        {
          discordUserId: 'discord-u1',
          memberKey: '우유할배#KR1',
          discordUsername: 'u1',
          teamId: DEFAULT_TEAM_ID,
        },
        conn
      );

      expect(getDiscordMemberLinkByMemberKey('우유할배#KR1', DEFAULT_TEAM_ID, conn)?.discordUserId).toBe(
        'discord-u1'
      );

      // Reassigning the same memberKey to another user transfers ownership without duplicates
      upsertDiscordMemberLink(
        {
          discordUserId: 'discord-u2',
          memberKey: '우유할배#KR1',
          discordUsername: 'u2',
          teamId: DEFAULT_TEAM_ID,
        },
        conn
      );

      expect(getDiscordMemberLink('discord-u1', conn)).toBeNull();
      expect(getDiscordMemberLinkByMemberKey('우유할배#KR1', DEFAULT_TEAM_ID, conn)?.discordUserId).toBe(
        'discord-u2'
      );
    } finally {
      conn.close();
    }
  });

  it('persists guild autoRecordEnabled and textChannelId across reads', () => {
    const conn = createDiscordDatabase(':memory:');
    try {
      const initial = getGuildSettings('guild-1', conn);
      expect(initial.autoRecordEnabled).toBe(true);
      expect(initial.textChannelId).toBeNull();

      upsertGuildSettings(
        'guild-1',
        { autoRecordEnabled: false, textChannelId: 'chan-99' },
        conn
      );

      const loaded = getGuildSettings('guild-1', conn);
      expect(loaded.autoRecordEnabled).toBe(false);
      expect(loaded.textChannelId).toBe('chan-99');
    } finally {
      conn.close();
    }
  });
});
