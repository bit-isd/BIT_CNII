/**
 * API server for the Playwright end-to-end suite (frontend/e2e).
 * Uses the isolated test database from .env.test, resets it, seeds reference data and
 * one account per built-in role, then listens on E2E_API_PORT (default 3199).
 * Never point this at a real database: it truncates every table.
 */
import './setup-env';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { execSync } from 'node:child_process';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';
import { createUserWithRole, resetDatabase } from './helpers';

const port = Number(process.env.E2E_API_PORT ?? 3199);
const web = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5174';
process.env.PORT = String(port);
process.env.FRONTEND_URL = web;
process.env.PUBLIC_APP_URL = web;

async function main() {
  if (!/_test\b/.test(process.env.DATABASE_URL ?? '')) throw new Error('Refusing to run: DATABASE_URL is not a *_test database');
  execSync('npx prisma migrate deploy', { stdio: 'ignore', env: process.env });
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] });
  configureApp(app);
  const prisma = app.get(PrismaService);
  await resetDatabase(prisma);
  for (const role of ['Registration Officer', 'Content Manager', 'Event Administrator', 'Data Analyst', 'Viewer']) {
    await createUserWithRole(prisma, role, `${role.toLowerCase().replace(/\s+/g, '.')}@test.local`);
  }
  await app.listen(port, '127.0.0.1');
  // eslint-disable-next-line no-console
  console.log(`E2E API ready on :${port}`);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
