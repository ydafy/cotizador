import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import {
  readLocalStack,
  STATUS_COMMAND,
  STATUS_TIMEOUT_MS,
  type LocalStack,
} from '../../scripts/dev/database-env';

const ROOT = join(import.meta.dirname, '..', '..');
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export interface E2eStack extends LocalStack {
  /** The database, for the seed, as `postgres`. */
  dbUrl: string;
}

const isLocal = (value: string) => {
  try {
    return LOCAL_HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
};

const dbUrlOf = (stdout: string): unknown => {
  try {
    const parsed: unknown = JSON.parse(stdout);
    return typeof parsed === 'object' && parsed !== null && 'DB_URL' in parsed
      ? parsed.DB_URL
      : undefined;
  } catch {
    return undefined;
  }
};

/**
 * This worktree's local stack, from `supabase status`, with the checks of
 * `bun run db:env` (scripts/dev/database-env.ts) and a local DB_URL. Playwright
 * runs this under Node, so it starts the CLI with child_process. Throws with
 * the step to take when the stack is not running.
 */
export function readE2eStack(): E2eStack {
  let stdout = '';
  const stack = readLocalStack(() => {
    const [command = 'supabase', ...args] = STATUS_COMMAND;
    const run = spawnSync(command, args, {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: STATUS_TIMEOUT_MS,
    });
    if (run.error && !('code' in run.error && run.error.code === 'ETIMEDOUT')) {
      throw run.error;
    }
    stdout = run.stdout ?? '';
    return {
      exitCode: run.status ?? 1,
      stdout,
      stderr: run.stderr ?? '',
      timedOut: run.signal !== null && run.status === null,
    };
  }, process.env);
  if ('exitCode' in stack) {
    throw new Error(`admin sign-in e2e: ${stack.stderr.trim()}`);
  }
  const dbUrl = dbUrlOf(stdout);
  if (typeof dbUrl !== 'string' || !isLocal(dbUrl)) {
    throw new Error(
      'admin sign-in e2e: supabase status printed no local DB_URL. Is the stack fully started?',
    );
  }
  return { ...stack, dbUrl };
}
