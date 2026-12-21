import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { readE2eStack } from './stack';

const ROOT = join(import.meta.dirname, '..', '..');
const SEED = join('e2e', 'admin-auth', 'seed.ts');

const runSeed = (command: 'seed' | 'clean', env: Record<string, string>) => {
  const run = spawnSync('bun', [SEED, command], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 60_000,
  });
  if (run.status !== 0) {
    throw new Error(
      `admin sign-in e2e: bun ${SEED} ${command} failed (exit ${String(run.status)}).\n${(run.stderr ?? '').trim()}`,
    );
  }
  return run.stdout ?? '';
};

const companyIdOf = (stdout: string): string => {
  const parsed: unknown = JSON.parse(stdout);
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'companyId' in parsed &&
    typeof parsed.companyId === 'string'
  ) {
    return parsed.companyId;
  }
  throw new Error(`admin sign-in e2e: the seed printed no company id.`);
};

/**
 * Seeds the company and its invitations before the specs, and returns the
 * teardown, which Playwright runs after them whether they passed or failed:
 * it deletes the seeded rows and the auth users the specs created (seed.ts).
 */
export default function globalSetup(): () => void {
  const { dbUrl } = readE2eStack();
  const companyId = companyIdOf(runSeed('seed', { E2E_DB_URL: dbUrl }));
  return () => {
    runSeed('clean', { E2E_DB_URL: dbUrl, E2E_COMPANY_ID: companyId });
  };
}
