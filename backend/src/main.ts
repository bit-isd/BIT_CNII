import './load-env';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { env } from './common/env';

async function main() {
  const e = env(); // fail fast on invalid configuration
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: e.NODE_ENV === 'production' ? ['log', 'warn', 'error'] : ['log', 'warn', 'error', 'debug'],
  });
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(e.PORT, '0.0.0.0');
  Logger.log(`API listening on :${e.PORT} (${e.NODE_ENV})${e.ENABLE_SWAGGER ? ' — docs at /api/docs' : ''}`, 'Bootstrap');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
