import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { seed } from '../prisma/seed';
import { hashPassword } from '../src/common/password';
import { PrismaService } from '../src/prisma/prisma.service';

export const API = '/api/v1';
export const STRONG_PASSWORD = 'Str0ng!Passw0rd#2026';

export interface TestContext {
  app: NestExpressApplication;
  http: App;
  prisma: PrismaService;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.init();
  return { app, http: app.getHttpServer(), prisma: app.get(PrismaService) };
}

/** Wipe all data (TRUNCATE bypasses the audit-log row triggers) and re-seed. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await seed(prisma, () => undefined);
}

export interface Agent {
  get: (url: string) => request.Test;
  post: (url: string) => request.Test;
  patch: (url: string) => request.Test;
  put: (url: string) => request.Test;
  delete: (url: string) => request.Test;
  csrf: string;
  cookie: string[];
}

/** Log in and return helpers that send the session cookie and CSRF header. */
export async function login(http: App, email: string, password: string): Promise<Agent> {
  const res = await request(http).post(`${API}/auth/login`).send({ email, password }).expect(200);
  const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const csrf = res.body.data.csrfToken as string;
  const wrap = (t: request.Test) => t.set('Cookie', cookie).set('X-CSRF-Token', csrf);
  return {
    get: (u) => wrap(request(http).get(API + u)),
    post: (u) => wrap(request(http).post(API + u)),
    patch: (u) => wrap(request(http).patch(API + u)),
    put: (u) => wrap(request(http).put(API + u)),
    delete: (u) => wrap(request(http).delete(API + u)),
    csrf,
    cookie,
  };
}

/** Create an active admin user holding the named role (no password change required). */
export async function createUserWithRole(prisma: PrismaClient, roleName: string, email: string): Promise<{ id: string; email: string }> {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const user = await prisma.user.create({
    data: {
      email,
      fullName: `${roleName} Tester`,
      passwordHash: await hashPassword(STRONG_PASSWORD),
      roles: { create: { roleId: role.id } },
    },
  });
  return { id: user.id, email: user.email };
}

export async function loginAs(ctx: TestContext, roleName: string): Promise<Agent> {
  const email = `${roleName.toLowerCase().replace(/\s+/g, '.')}@test.local`;
  const existing = await ctx.prisma.user.findUnique({ where: { email } });
  if (!existing) await createUserWithRole(ctx.prisma, roleName, email);
  return login(ctx.http, email, STRONG_PASSWORD);
}

export async function superAdmin(ctx: TestContext): Promise<Agent> {
  return login(ctx.http, process.env.ADMIN_EMAIL!, process.env.ADMIN_INITIAL_PASSWORD!);
}

export interface FormOptions {
  titles: { id: string; label: string; requiresDetail: boolean }[];
  sectors: { id: string; label: string; requiresDetail: boolean }[];
  lgas: { id: string; label: string }[];
  organisations: { id: string; label: string; group: string }[];
  designations: string[];
}

export async function formOptions(http: App): Promise<FormOptions> {
  const res = await request(http).get(`${API}/public/registration/options`).expect(200);
  return res.body.data;
}

let counter = 0;
export function participantBody(opts: FormOptions, overrides: Record<string, unknown> = {}) {
  counter++;
  const n = String(counter).padStart(4, '0');
  return {
    titleId: opts.titles.find((t) => t.label === 'Dr.')!.id,
    firstName: 'Adaeze',
    lastName: `Tester${String.fromCharCode(65 + (counter % 26))}`,
    designation: 'Director of ICT',
    email: `person${n}.${Date.now()}@example.gov.ng`,
    phone: `0803${String(1000000 + counter).slice(-7)}`,
    sectorId: opts.sectors[0].id,
    organisationName: 'Ministry of Communications',
    lgaId: opts.lgas[0].id,
    privacyAccepted: true,
    ...overrides,
  };
}

export function register(http: App, body: Record<string, unknown>): request.Test {
  return request(http).post(`${API}/public/registration`).send(body);
}
