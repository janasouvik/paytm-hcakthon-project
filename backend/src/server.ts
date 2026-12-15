import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { ensureDemoSeeded } from './seed/seedService';

async function bootstrap() {
  await connectDatabase();
  await ensureDemoSeeded();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[server] VyaparIQ API listening on http://localhost:${env.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
