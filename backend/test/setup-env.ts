import path from 'node:path';
import { existsSync } from 'node:fs';

process.env.NODE_ENV = 'test';
const file = path.resolve(__dirname, '../.env.test');
if (existsSync(file)) process.loadEnvFile(file);
else if (!process.env.DATABASE_URL) throw new Error('backend/.env.test (or DATABASE_URL) is required for tests');
