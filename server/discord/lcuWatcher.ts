import fs from 'fs';
import https from 'https';
import os from 'os';
import path from 'path';
import { getLcuLockfilePath } from '../config/env.ts';

export type LcuGameflowPhase =
  | 'None'
  | 'Lobby'
  | 'Matchmaking'
  | 'CheckedIntoTournament'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'GameStart'
  | 'FailedToLaunch'
  | 'InProgress'
  | 'Reconnect'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame'
  | 'TerminatedInError'
  | string;

export type LcuChatCommandType = 'start' | 'stop' | 'review';

export interface LockfileCredentials {
  processName: string;
  pid: number;
  port: number;
  password: string;
  protocol: string;
}

interface LcuConversation {
  id: string;
  type: string; // 'customGame' | 'championSelect' | 'postGame' | 'party' | 'chat'
}

interface LcuChatMessage {
  id: string;
  body: string;
  timestamp: string;
  type: string;
  fromPid?: string;
  fromSummonerId?: number;
}

interface LcuChatMe {
  pid?: string;
  summonerId?: number;
}

export interface LcuWatcherCallbacks {
  onGameStart: () => void | Promise<void>;
  onGameEnd: () => void | Promise<void>;
  onChatCommand: (cmd: LcuChatCommandType, rawBody: string) => void | Promise<void>;
  onConnectionChange?: (connected: boolean) => void;
}

export interface LcuWatcherDeps {
  readLockfile?: () => LockfileCredentials | null;
  getJson?: <T>(creds: LockfileCredentials, endpoint: string) => Promise<T | null>;
  pollIntervalMs?: number;
}

const DEFAULT_POLL_INTERVAL_MS = 3500;
const MAX_LCU_RESPONSE_BYTES = 1024 * 1024; // 1MB cap on local LCU JSON payloads
const END_PHASES = new Set<string>(['PreEndOfGame', 'EndOfGame', 'WaitingForStats']);

function getCandidateLockfilePaths(): string[] {
  const candidates: string[] = [];
  const envPath = getLcuLockfilePath();
  if (envPath) {
    candidates.push(envPath);
  }

  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Riot Games\\League of Legends\\lockfile',
      'D:\\Riot Games\\League of Legends\\lockfile',
      'E:\\Riot Games\\League of Legends\\lockfile',
      path.join(process.env.LOCALAPPDATA || '', 'Riot Games', 'League of Legends', 'lockfile')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/League of Legends.app/Contents/LoL/lockfile',
      path.join(os.homedir(), 'Applications', 'League of Legends.app', 'Contents', 'LoL', 'lockfile')
    );
  }

  return candidates.filter(Boolean);
}

function defaultReadLockfile(): LockfileCredentials | null {
  for (const filePath of getCandidateLockfilePaths()) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8').trim();
      const parts = raw.split(':');
      if (parts.length < 5) continue;
      const port = Number(parts[2]);
      if (!Number.isFinite(port) || port <= 0) continue;
      return {
        processName: parts[0],
        pid: Number(parts[1]),
        port,
        password: parts[3],
        protocol: parts[4] || 'https',
      };
    } catch {
      // Lockfile may be temporarily locked or inaccessible; try next candidate
    }
  }
  return null;
}

/**
 * Strictly local (127.0.0.1) Read-Only GET request against the League Client Update (LCU) API.
 */
function defaultLcuGetJson<T>(creds: LockfileCredentials, endpoint: string): Promise<T | null> {
  return new Promise((resolve) => {
    const auth = Buffer.from(`riot:${creds.password}`).toString('base64');
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: creds.port,
        path: endpoint,
        method: 'GET',
        rejectUnauthorized: false, // LCU uses a local Riot self-signed certificate on 127.0.0.1
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: 'application/json',
        },
        timeout: 2500,
      },
      (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let overflowed = false;
        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_LCU_RESPONSE_BYTES) {
            overflowed = true;
            req.destroy();
            resolve(null);
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (overflowed) return;
          try {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve(JSON.parse(text) as T);
          } catch {
            resolve(null);
          }
        });
      }
    );

    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.end();
  });
}

function parseLcuChatCommand(body: string): LcuChatCommandType | null {
  const normalized = body.trim().toLowerCase();
  if (normalized === '!시작' || normalized === '!녹음' || normalized === '!start') {
    return 'start';
  }
  if (normalized === '!종료' || normalized === '!끝' || normalized === '!stop') {
    return 'stop';
  }
  if (normalized === '!회고' || normalized === '!review') {
    return 'review';
  }
  return null;
}

/**
 * Watches the local League of Legends Client (LCU) in Read-Only mode:
 * 1. Detects gameflow phase transitions (InProgress -> auto start, EndOfGame -> auto stop & review)
 * 2. Detects quick chat commands (!시작, !종료, !회고) typed in LoL Lobby / Party / Champ Select chat
 * Uses a strict re-entrancy guard (isPolling) so slow callbacks never overlap across timer ticks.
 */
export class LocalLcuWatcher {
  private readonly callbacks: LcuWatcherCallbacks;
  private readonly readLockfileFn: () => LockfileCredentials | null;
  private readonly getJsonFn: <T>(creds: LockfileCredentials, endpoint: string) => Promise<T | null>;
  private readonly pollIntervalMs: number;
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private connected = false;
  private lastPhase: LcuGameflowPhase | null = null;
  private wasInProgress = false;
  private readonly seenMessageIds = new Set<string>();
  private chatBootstrapped = false;
  private localUserPid: string | null = null;
  private localSummonerId: number | null = null;

  constructor(callbacks: LcuWatcherCallbacks, deps: LcuWatcherDeps = {}) {
    this.callbacks = callbacks;
    this.readLockfileFn = deps.readLockfile ?? defaultReadLockfile;
    this.getJsonFn = deps.getJson ?? defaultLcuGetJson;
    this.pollIntervalMs = deps.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getLastPhase(): LcuGameflowPhase | null {
    return this.lastPhase;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.poll();
    }, this.pollIntervalMs);
    this.timer.unref?.();
    void this.poll();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private setConnected(next: boolean): void {
    if (this.connected !== next) {
      this.connected = next;
      this.callbacks.onConnectionChange?.(next);
      if (!next) {
        this.lastPhase = null;
        this.chatBootstrapped = false;
        this.localUserPid = null;
        this.localSummonerId = null;
      }
    }
  }

  async poll(): Promise<void> {
    if (this.isPolling) return;
    this.isPolling = true;
    try {
      const creds = this.readLockfileFn();
      if (!creds) {
        this.setConnected(false);
        return;
      }

      const phase = await this.getJsonFn<LcuGameflowPhase>(
        creds,
        '/lol-gameflow/v1/gameflow-phase'
      );
      if (typeof phase !== 'string') {
        this.setConnected(false);
        return;
      }

      this.setConnected(true);

      // 1. Detect game start / end transitions
      if (phase !== this.lastPhase) {
        const prev = this.lastPhase;
        this.lastPhase = phase;

        if (phase === 'InProgress' && !this.wasInProgress) {
          this.wasInProgress = true;
          try {
            await this.callbacks.onGameStart();
          } catch (err) {
            console.error('[LCU Watcher] onGameStart 오류:', err);
          }
        } else if (END_PHASES.has(phase) && (this.wasInProgress || prev === 'InProgress')) {
          this.wasInProgress = false;
          try {
            await this.callbacks.onGameEnd();
          } catch (err) {
            console.error('[LCU Watcher] onGameEnd 오류:', err);
          }
        } else if (phase === 'None' || phase === 'Lobby') {
          this.wasInProgress = false;
        }
      }

      // 2. Poll LoL Client Lobby / Party / ChampSelect chat for quick commands (Read-Only, local player only)
      await this.pollClientChatCommands(creds);
    } finally {
      this.isPolling = false;
    }
  }

  private async ensureLocalChatIdentity(creds: LockfileCredentials): Promise<boolean> {
    if (this.localUserPid || this.localSummonerId !== null) {
      return true;
    }
    const me = await this.getJsonFn<LcuChatMe>(creds, '/lol-chat/v1/me');
    if (!me) return false;
    if (typeof me.pid === 'string' && me.pid.trim()) {
      this.localUserPid = me.pid.trim();
    }
    if (typeof me.summonerId === 'number' && Number.isFinite(me.summonerId)) {
      this.localSummonerId = me.summonerId;
    }
    return Boolean(this.localUserPid || this.localSummonerId !== null);
  }

  private isAuthoredByLocalUser(msg: LcuChatMessage): boolean {
    if (this.localUserPid && msg.fromPid) {
      return msg.fromPid === this.localUserPid;
    }
    if (this.localSummonerId !== null && typeof msg.fromSummonerId === 'number') {
      return msg.fromSummonerId === this.localSummonerId;
    }
    // Fail-closed: never execute commands if sender identity cannot be verified as local user
    return false;
  }

  private async pollClientChatCommands(creds: LockfileCredentials): Promise<void> {
    const hasIdentity = await this.ensureLocalChatIdentity(creds);
    if (!hasIdentity) return;

    const conversations = await this.getJsonFn<LcuConversation[]>(
      creds,
      '/lol-chat/v1/conversations'
    );
    if (!Array.isArray(conversations) || conversations.length === 0) return;

    const targetConvs = conversations.filter((c) =>
      ['party', 'championSelect', 'customGame', 'postGame'].includes(c.type)
    );

    for (const conv of targetConvs) {
      const messages = await this.getJsonFn<LcuChatMessage[]>(
        creds,
        `/lol-chat/v1/conversations/${encodeURIComponent(conv.id)}/messages`
      );
      if (!Array.isArray(messages)) continue;

      for (const msg of messages) {
        if (!msg.id || this.seenMessageIds.has(msg.id)) continue;
        this.seenMessageIds.add(msg.id);

        // On first poll after connecting, mark historical messages as seen without triggering
        if (!this.chatBootstrapped) continue;

        // Security: only accept commands authored by the local League client user
        if (!this.isAuthoredByLocalUser(msg)) continue;

        const cmd = parseLcuChatCommand(msg.body || '');
        if (cmd) {
          try {
            await this.callbacks.onChatCommand(cmd, msg.body);
          } catch (err) {
            console.error('[LCU Watcher] onChatCommand 오류:', err);
          }
        }
      }
    }

    this.chatBootstrapped = true;

    // Prevent unbounded growth of seen message IDs
    if (this.seenMessageIds.size > 500) {
      const recent = Array.from(this.seenMessageIds).slice(-250);
      this.seenMessageIds.clear();
      for (const id of recent) this.seenMessageIds.add(id);
    }
  }
}
