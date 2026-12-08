import { hash, verify, Algorithm } from '@node-rs/argon2';

/** Argon2id with OWASP-recommended parameters (19 MiB memory, 2 iterations, 1 lane). */
const OPTIONS = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, OPTIONS);
}

export async function verifyPassword(hashed: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashed, plain);
  } catch {
    return false;
  }
}

/** A dummy hash used to equalise timing when the account does not exist. */
let dummy: Promise<string> | undefined;
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword('dummy-password-for-timing-equalisation');
  return dummy;
}

/** Password policy: at least 12 characters with upper, lower, digit and symbol. */
export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 12 characters and include upper-case, lower-case, a number and a symbol.';

export function isStrongPassword(pw: string): boolean {
  return (
    pw.length >= 12 && pw.length <= 128 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)
  );
}
