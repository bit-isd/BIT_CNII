#!/usr/bin/env node
/**
 * One-off release task (Docker "migrate" service, or `npm run release` on a server):
 *   1. resolve DATABASE_URL (also from DBASE_* variables),
 *   2. apply pending Prisma migrations,
 *   3. run the idempotent seed (roles, permissions, reference lists, event, first Super Administrator).
 * Safe to run on every deployment.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env');
if (require('node:fs').existsSync(envFile) && typeof process.loadEnvFile === 'function') process.loadEnvFile(envFile);
const { resolveDatabaseUrl } = require(path.join(root, 'dist-seed/src/common/env.js'));

const url = resolveDatabaseUrl(process.env);
if (!url) {
  console.error('DATABASE_URL (or DBASE_USER, DBASE_PASSWORD, DBASE_NAME, DBASE_HOST) is required.');
  process.exit(1);
}
process.env.DATABASE_URL = url;

const prismaBin = path.join(root, 'node_modules/prisma/build/index.js');
const migrate = spawnSync(process.execPath, [prismaBin, 'migrate', 'deploy'], { cwd: root, stdio: 'inherit', env: process.env });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

if (process.argv.includes('--no-seed')) process.exit(0);
const seed = spawnSync(process.execPath, [path.join(root, 'dist-seed/prisma/seed.js')], { cwd: root, stdio: 'inherit', env: process.env });
process.exit(seed.status ?? 1);
