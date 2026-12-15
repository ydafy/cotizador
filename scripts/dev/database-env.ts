// `bun run db:env` prints the Supabase URL and publishable key of this worktree's
// local stack, as one block per app, for the maintainer to paste into each app's
// local env file. In stack mode every worktree gets its own ports and keys
// (supabase/config.jsonc), so the values cannot be hardcoded. It prints instead
// of writing because agents may not write env files.
// Only the publishable key is printed, never the secret key or the legacy anon
// and service_role JWT keys that `supabase status` also reports. Until the apps
// rename their variable (issue #51), the publishable key goes in `*_ANON_KEY`;
// supabase-js accepts either.
import { join } from 'node:path';

// `--env` prints flat JSON in stack mode; the classic stack
// (SUPABASE_EXPERIMENTAL_STACK=0) prints KEY="value" lines.
const STATUS_COMMAND = ['supabase', 'status', '--env'];
const PUBLISHABLE_PREFIX = 'sb_publishable_';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export interface StatusRun {
  exitCode: number;
  stdout: string;
  stderr: string;
}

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
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed !== null && typeof parsed === 'object') {
        return Object.fromEntries(
          Object.entries(parsed).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        );
      }
    } catch {
      return {};
    }
    return {};
  }
  const values: Record<string, string> = {};
  for (const line of trimmed.split(/\r?\n/)) {
    const [, name, value] = /^\s*([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line) ?? [];
    if (name !== undefined && value !== undefined) {
      values[name] = value.trim().replace(/^"(.*)"$/, '$1');
    }
  }
  return values;
}

function isLocalUrl(value: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
}

export function runDatabaseEnv(status: () => StatusRun): Outcome {
  let result: StatusRun;
  try {
    result = status();
  } catch (error) {
    // Bun.spawnSync throws when `supabase` is not on PATH.
    return fail(
      `supabase status failed (could not start supabase). Is the Supabase CLI installed?\n${error instanceof Error ? error.message : String(error)}`,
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

  return {
    exitCode: 0,
    stdout: `# Local Supabase stack of this worktree. Paste each block into that app's
# local env file (Vite and Expo both read .env.local), replacing the old lines.
# The ports stay the same for this worktree, so this is needed once per worktree.

# apps/admin
VITE_SUPABASE_URL=${url}
VITE_SUPABASE_ANON_KEY=${key}

# apps/mobile (on a physical phone, replace 127.0.0.1 with this computer's LAN address)
EXPO_PUBLIC_SUPABASE_URL=${url}
EXPO_PUBLIC_SUPABASE_ANON_KEY=${key}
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
  const outcome = runDatabaseEnv(() => {
    const run = Bun.spawnSync(STATUS_COMMAND, { cwd: root });
    return {
      exitCode: run.exitCode,
      stdout: run.stdout.toString(),
      stderr: run.stderr.toString(),
    };
  });
  process.stdout.write(outcome.stdout);
  process.stderr.write(outcome.stderr);
  process.exit(outcome.exitCode);
}
