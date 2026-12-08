/**
 * Loads backend/.env for local runs (Node >= 20.12). In containers, variables come from the environment
 * and no file is present. Real environment variables always win over the file.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.cwd(), '.env');
if (process.env.NODE_ENV !== 'test' && existsSync(file) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(file);
}
