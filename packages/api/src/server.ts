import { loadEnv } from './config/env.js';
import { createApp } from './app.js';
import { prisma } from './config/database.js';
import { importFutureWaterChangesAsSchedules } from './modules/tpa-schedule/tpa-import.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const imported = await importFutureWaterChangesAsSchedules(prisma);
  const app = await createApp();
  const host = env.NODE_ENV === 'test' ? '127.0.0.1' : '0.0.0.0';
  await app.listen({ port: env.PORT, host });
  if (imported > 0) {
    app.log.info(`TPAs futuras importadas para a agenda: ${imported}`);
  }
  app.log.info(`API escutando em http://${host}:${env.PORT}`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
