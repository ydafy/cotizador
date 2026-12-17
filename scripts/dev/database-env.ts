// `bun run db:env` prints the Supabase URL and publishable key of this worktree's
// local stack, as one block per app, for the maintainer to paste into each app's
// local env file. In stack mode every worktree and branch gets its own ports and
// keys (supabase/config.jsonc), so the values cannot be hardcoded. It prints instead
// of writing because agents may not write env files.
// Only the publishable key is printed, never the secret key or the legacy anon
// and service_role JWT keys that `supabase status` also reports. The apps read it
// as `*_SUPABASE_PUBLISHABLE_KEY` (issue #51).
import { join } from 'node:path';

// Stack mode only: the classic stack (SUPABASE_EXPERIMENTAL_STACK=0) rejects
// `--env` and uses the CLI's default ports. Without `--output-format json` the CLI
// prints JSON to an agent but KEY='value' lines to a terminal.
export const STATUS_COMMAND = [
  'supabase',
  'status',
  '--env',
  '--output-format',
  'json',
];
// An unresponsive Docker daemon would otherwise hang `supabase status`.
export const STATUS_TIMEOUT_MS = 60_000;
const PUBLISHABLE_PREFIX = 'sb_publishable_';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export interface StatusRun {
  exitCode: number;
  stdout: string;
  stderr: string;
  /** The CLI was killed after STATUS_TIMEOUT_MS. */
  timedOut?: boolean;
}

/** The environment variables that choose the stack mode. */
export type StackEnv = Record<string, string | undefined>;

export interface Outcome {
  exitCode: 0 | 1;
  stdout: string;
  stderr: string;
}

const fail = (message: string): Outcome => ({
  exitCode: 1,
  stdout: '',
  stderr: `${message}\n`,
});

const missing = (name: string) =>
  fail(`supabase status printed no ${name}. Is the stack fully started?`);

function parseStatus(text: string): Record<string, string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  if (parsed === null || typeof parsed !== 'object') return {};
  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

function isLocalUrl(value: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
}

export interface LocalStack {
  url: string;
  key: string;
}

// Reads and checks this worktree's stack: `bun run db:env` and
// `bun run worktree:env` both use it, so they refuse with the same messages.
export function readLocalStack(
  status: () => StatusRun,
  env: StackEnv = {},
): LocalStack | Outcome {
  if (env.SUPABASE_EXPERIMENTAL_STACK === '0') {
    return fail(
      'bun run db:env and bun run worktree:env need stack mode, and SUPABASE_EXPERIMENTAL_STACK=0 selects the classic stack. Run unset SUPABASE_EXPERIMENTAL_STACK first, or run supabase status to see the classic stack values.',
    );
  }
  let result: StatusRun;
  try {
    result = status();
  } catch (error) {
    // Bun.spawnSync throws when `supabase` is not on PATH.
    return fail(
      `supabase status failed (could not start supabase). Is the Supabase CLI installed?\n${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (result.timedOut) {
    return fail(
      `supabase status did not answer within ${STATUS_TIMEOUT_MS / 1000} seconds. Is Docker running? Start it and run the command again.`,
    );
  }
  if (result.exitCode !== 0) {
    return fail(
      `supabase status failed (exit ${result.exitCode}). Start the stack first: bun run db:start\n${result.stderr.trim()}`,
    );
  }

  const values = parseStatus(result.stdout);
  const url = values.API_URL;
  if (!url) return missing('API_URL');
  const key = values.PUBLISHABLE_KEY;
  if (!key) return missing('PUBLISHABLE_KEY');
  if (!key.startsWith(PUBLISHABLE_PREFIX)) {
    return fail(
      `PUBLISHABLE_KEY does not start with ${PUBLISHABLE_PREFIX}; nothing was printed.`,
    );
  }
  if (!isLocalUrl(url)) {
    return fail(
      `API_URL is not a local address (${url}); nothing was printed.`,
    );
  }
  return { url, key };
}

/** Runs STATUS_COMMAND in `cwd`, killing it after STATUS_TIMEOUT_MS. */
export function runStatus(cwd: string): StatusRun {
  const run = Bun.spawnSync(STATUS_COMMAND, {
    cwd,
    timeout: STATUS_TIMEOUT_MS,
  });
  return {
    exitCode: run.exitCode,
    stdout: run.stdout.toString(),
    stderr: run.stderr.toString(),
    timedOut: run.exitedDueToTimeout === true,
  };
}

export function runDatabaseEnv(
  status: () => StatusRun,
  env: StackEnv = {},
): Outcome {
  const stack = readLocalStack(status, env);
  if ('exitCode' in stack) return stack;
  const { url, key } = stack;

  return {
    exitCode: 0,
    stdout: `# Local Supabase stack of this worktree. Paste each block into that app's
# local env file (Vite and Expo both read .env.local), replacing the old lines.
# The ports stay the same for this worktree and branch: run it again after you
# switch branches or recreate the stack.

# apps/admin
VITE_SUPABASE_URL=${url}
VITE_SUPABASE_PUBLISHABLE_KEY=${key}

# apps/mobile (on a physical phone, replace 127.0.0.1 with this computer's LAN address)
EXPO_PUBLIC_SUPABASE_URL=${url}
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}
`,
    stderr: '',
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 0) {
    process.stderr.write(
      `Unknown argument: ${args[0]}. Usage: database-env.ts\n`,
    );
    process.exit(1);
  }
  const root = join(import.meta.dir, '..', '..');
  const outcome = runDatabaseEnv(() => runStatus(root), process.env);
  process.stdout.write(outcome.stdout);
  process.stderr.write(outcome.stderr);
  process.exit(outcome.exitCode);
}
