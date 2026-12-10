import express from 'express';
import fs from 'fs';
import type http from 'http';
import path from 'path';
import {
  getDiscordBotToken,
  getServerHost,
  getServerPort,
  isDiscordBotDisabled,
  isProductionEnv,
} from './server/config/env.ts';
import { closeMainDatabase } from './server/db/mainDb.ts';
import { ensureFixedSquadTeam } from './server/db/repositories/index.ts';
import type { DiscordBotHandle } from './server/discord/bot.ts';
import {
  createCsrfOriginGuard,
  optionalAdminTokenGuard,
  securityHeaders,
} from './server/middleware/security.ts';
import { createApiRouter } from './server/routes/index.ts';
import { getLatestDdragonVersion } from './server/services/ddragonService.ts';

export function createApp(port = getServerPort()) {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createCsrfOriginGuard(port), optionalAdminTokenGuard, createApiRouter());
  return app;
}

async function startServer() {
  const host = getServerHost();
  const port = getServerPort();

  ensureFixedSquadTeam();
  // Warm up latest Riot Data Dragon patch version in background
  void getLatestDdragonVersion();

  const app = createApp(port);

  // Mount Vite dev server or production static files
  const isProd = isProductionEnv();
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let botHandle: DiscordBotHandle | null = null;
  let discordDbCleanup: (() => void) | null = null;

  const server: http.Server = app.listen(port, host, () => {
    console.log(`RiftPulse server running on http://${host}:${port}`);

    if (getDiscordBotToken() && !isDiscordBotDisabled()) {
      Promise.all([
        import('./server/discord/bot.ts'),
        import('./server/discord/discordDb.ts'),
      ])
        .then(async ([{ startDiscordBot }, { closeDiscordDatabase }]) => {
          discordDbCleanup = closeDiscordDatabase;
          botHandle = await startDiscordBot();
        })
        .catch((err) => {
          console.error(
            '[Discord Bot] 자동 시작 실패 (웹 대시보드는 정상 동작합니다):',
            err instanceof Error ? err.message : err
          );
        });
    }
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[RiftPulse] ${signal} 수신 — 서버와 리소스를 안전하게 종료합니다...`);

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

    if (botHandle) {
      await botHandle.stop().catch((err) => {
        console.warn('[Discord Bot] 종료 경고:', err);
      });
    }

    discordDbCleanup?.();
    closeMainDatabase();
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('[RiftPulse] 서버 시작 실패:', err);
    process.exit(1);
  });
}
