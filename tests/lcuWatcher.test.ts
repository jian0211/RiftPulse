import { describe, expect, it, vi } from 'vitest';
import { LocalLcuWatcher, type LockfileCredentials } from '../server/discord/lcuWatcher.ts';

const MOCK_CREDS: LockfileCredentials = {
  processName: 'LeagueClient',
  pid: 1234,
  port: 54321,
  password: 'secret',
  protocol: 'https',
};

describe('LocalLcuWatcher concurrency & fail-closed chat checks', () => {
  it('prevents overlapping poll execution while slow onGameEnd is running', async () => {
    let phase = 'InProgress';
    let releaseGameEnd!: () => void;
    const gameEndBlockingPromise = new Promise<void>((resolve) => {
      releaseGameEnd = resolve;
    });

    const onGameStart = vi.fn();
    const onGameEnd = vi.fn(async () => {
      await gameEndBlockingPromise;
    });
    const onChatCommand = vi.fn();

    const getJson = vi.fn(async (_creds: LockfileCredentials, endpoint: string) => {
      if (endpoint === '/lol-gameflow/v1/gameflow-phase') return phase;
      if (endpoint === '/lol-chat/v1/me') return { pid: 'local-pid', summonerId: 1 };
      if (endpoint === '/lol-chat/v1/conversations') return [];
      return null;
    });

    const watcher = new LocalLcuWatcher(
      { onGameStart, onGameEnd, onChatCommand },
      { readLockfile: () => MOCK_CREDS, getJson: getJson as never }
    );

    // First poll detects InProgress -> onGameStart
    await watcher.poll();
    expect(onGameStart).toHaveBeenCalledTimes(1);

    // Transition to EndOfGame, fire 3 concurrent polls while onGameEnd is awaiting
    phase = 'EndOfGame';
    const p1 = watcher.poll();
    const p2 = watcher.poll();
    const p3 = watcher.poll();

    // Yield microtasks so p1 enters onGameEnd
    await Promise.resolve();
    releaseGameEnd();
    await Promise.all([p1, p2, p3]);

    expect(onGameEnd).toHaveBeenCalledTimes(1);
    // getJson should not have been called for p2/p3 while p1 held isPolling
    const phaseCalls = getJson.mock.calls.filter(
      ([, ep]) => ep === '/lol-gameflow/v1/gameflow-phase'
    );
    expect(phaseCalls.length).toBe(2);
  });

  it('ignores chat commands sent by other players and accepts only local user commands', async () => {
    const onChatCommand = vi.fn();
    let messages: Array<{ id: string; body: string; timestamp: string; type: string; fromPid?: string }> = [
      { id: 'old-1', body: '!시작', timestamp: '1', type: 'chat', fromPid: 'local-pid' },
    ];

    const getJson = vi.fn(async (_creds: LockfileCredentials, endpoint: string) => {
      if (endpoint === '/lol-gameflow/v1/gameflow-phase') return 'Lobby';
      if (endpoint === '/lol-chat/v1/me') return { pid: 'local-pid', summonerId: 1 };
      if (endpoint === '/lol-chat/v1/conversations') return [{ id: 'conv-1', type: 'party' }];
      if (endpoint === '/lol-chat/v1/conversations/conv-1/messages') return messages;
      return null;
    });

    const watcher = new LocalLcuWatcher(
      { onGameStart: vi.fn(), onGameEnd: vi.fn(), onChatCommand },
      { readLockfile: () => MOCK_CREDS, getJson: getJson as never }
    );

    // Bootstrap poll ignores historical messages
    await watcher.poll();
    expect(onChatCommand).not.toHaveBeenCalled();

    // Another party member sends !시작 -> ignored; local user sends !종료 -> executed
    messages = [
      ...messages,
      { id: 'm-other', body: '!시작', timestamp: '2', type: 'chat', fromPid: 'other-pid' },
      { id: 'm-local', body: '!종료', timestamp: '3', type: 'chat', fromPid: 'local-pid' },
    ];
    await watcher.poll();
    expect(onChatCommand).toHaveBeenCalledTimes(1);
    expect(onChatCommand).toHaveBeenCalledWith('stop', '!종료');
  });
});
