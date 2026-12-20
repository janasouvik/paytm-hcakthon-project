import { Server } from 'http';
import { createApp } from './app';
import {
  connectDatabaseWithRetry,
  disconnectDatabase,
  setOnDatabaseReady,
} from './config/db';
import { env } from './config/env';
import { ensureDemoSeeded } from './seed/seedService';

let server: Server | null = null;
let seededOnConnect = false;
let shuttingDown = false;

async function handleDatabaseReady(): Promise<void> {
  if (seededOnConnect) return;
  seededOnConnect = true;
  try {
    await ensureDemoSeeded();
    console.log('[seed] Demo dataset verified');
  } catch (err) {
    seededOnConnect = false;
    console.error('[seed] Failed to ensure demo data:', err instanceof Error ? err.message : err);
  }
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] Received ${signal}, shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[server] Forced exit after graceful shutdown timeout');
    process.exit(1);
  }, 8000);
  forceExitTimer.unref();

  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDatabase();
    clearTimeout(forceExitTimer);
    console.log('[server] Shutdown complete');
    process.exit(0);
  } catch (err) {
    console.error('[server] Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[process] Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[process] Uncaught exception:', err);
  void shutdown('uncaughtException');
});

async function bootstrap() {
  if (!env.CLERK_SECRET_KEY) {
    console.warn('[auth] CLERK_SECRET_KEY is not set; protected endpoints will reject Clerk tokens.');
  }

  setOnDatabaseReady(handleDatabaseReady);

  const app = createApp();
  server = app.listen(env.PORT, () => {
    console.log(`[server] VyaparIQ API listening on http://localhost:${env.PORT}`);
  });

  const connected = await connectDatabaseWithRetry();
  if (!connected) {
    console.warn(
      '[server] HTTP server is running in degraded mode (MongoDB disconnected). /api/health/ready will return 503 until MongoDB connects.'
    );
  }
}

bootstrap().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});