import { execSync } from 'node:child_process';
import path from 'node:path';

/** Apply migrations to the test database once per run. */
export default async function globalSetup() {
  require('./setup-env');
  const url = process.env.DATABASE_URL ?? '';
  if (!/test/i.test(url)) throw new Error(`Refusing to run tests against a non-test database: ${url.replace(/:[^:@/]+@/, ':***@')}`);
  execSync('npx prisma migrate deploy', { cwd: path.resolve(__dirname, '..'), stdio: 'inherit', env: process.env });
}
