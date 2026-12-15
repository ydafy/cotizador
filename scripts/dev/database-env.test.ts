import { describe, expect, test } from 'bun:test';

import { runDatabaseEnv } from './database-env';
import type { StatusRun } from './database-env';

const PUBLISHABLE = 'sb_publishable_localtestkey';
const STATUS_JSON = JSON.stringify({
  API_URL: 'http://127.0.0.1:24321',
  DB_URL: 'postgresql://postgres:postgres@127.0.0.1:24322/postgres',
  PUBLISHABLE_KEY: PUBLISHABLE,
  SECRET_KEY: 'sb_secret_mustnotbeprinted',
  ANON_KEY: 'legacy.jwt.mustnotbeprinted',
  SERVICE_ROLE_KEY: 'legacy.service.mustnotbeprinted',
});

const run = (result: Partial<StatusRun> | (() => StatusRun)) =>
  runDatabaseEnv(() =>
    typeof result === 'function'
      ? result()
      : { exitCode: 0, stdout: '', stderr: '', ...result },
  );

const EXPECTED_STDOUT = `# Local Supabase stack of this worktree. Paste each block into that app's
# local env file (Vite and Expo both read .env.local), replacing the old lines.
# The ports stay the same for this worktree, so this is needed once per worktree.

# apps/admin
VITE_SUPABASE_URL=http://127.0.0.1:24321
VITE_SUPABASE_ANON_KEY=${PUBLISHABLE}

# apps/mobile (on a physical phone, replace 127.0.0.1 with this computer's LAN address)
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:24321
EXPO_PUBLIC_SUPABASE_ANON_KEY=${PUBLISHABLE}
`;

describe('printing the env blocks', () => {
  test('prints the URL and publishable key for each app from the stack JSON', () => {
    expect(run({ stdout: STATUS_JSON })).toEqual({
      exitCode: 0,
      stdout: EXPECTED_STDOUT,
      stderr: '',
    });
  });

  test('reads KEY="value" lines when the stack mode is off', () => {
    const lines = `API_URL="http://127.0.0.1:55321"\nPUBLISHABLE_KEY="${PUBLISHABLE}"\nSECRET_KEY="sb_secret_x"\n`;
    expect(run({ stdout: lines }).stdout).toBe(
      EXPECTED_STDOUT.replaceAll('24321', '55321'),
    );
  });

  test('never prints the secret or legacy JWT keys', () => {
    const { stdout, stderr } = run({ stdout: STATUS_JSON });
    expect(`${stdout}${stderr}`).not.toContain('mustnotbeprinted');
  });
});

const fails = (stderr: string) => ({
  exitCode: 1 as const,
  stdout: '',
  stderr,
});

describe('refusals', () => {
  test('the stack is not running', () => {
    expect(
      run({
        exitCode: 1,
        stderr: 'No managed stack exists for the selected project.',
      }),
    ).toEqual(
      fails(
        'supabase status failed (exit 1). Start the stack first: bun run db:start\nNo managed stack exists for the selected project.\n',
      ),
    );
  });

  test('the supabase CLI cannot start', () => {
    expect(
      run(() => {
        throw new Error('Executable not found in $PATH: "supabase"');
      }),
    ).toEqual(
      fails(
        'supabase status failed (could not start supabase). Is the Supabase CLI installed?\nExecutable not found in $PATH: "supabase"\n',
      ),
    );
  });

  test('a value is missing', () => {
    expect(
      run({ stdout: JSON.stringify({ API_URL: 'http://127.0.0.1:24321' }) }),
    ).toEqual(
      fails(
        'supabase status printed no PUBLISHABLE_KEY. Is the stack fully started?\n',
      ),
    );
  });

  test('the key is not a publishable key', () => {
    expect(
      run({
        stdout: JSON.stringify({
          API_URL: 'http://127.0.0.1:24321',
          PUBLISHABLE_KEY: 'sb_secret_wrong',
        }),
      }),
    ).toEqual(
      fails(
        'PUBLISHABLE_KEY does not start with sb_publishable_; nothing was printed.\n',
      ),
    );
  });

  test('the API URL is not local', () => {
    expect(
      run({
        stdout: JSON.stringify({
          API_URL: 'https://abc.supabase.co',
          PUBLISHABLE_KEY: PUBLISHABLE,
        }),
      }),
    ).toEqual(
      fails(
        'API_URL is not a local address (https://abc.supabase.co); nothing was printed.\n',
      ),
    );
  });

  test('the output is neither JSON nor KEY=value lines', () => {
    expect(run({ stdout: '' })).toEqual(
      fails(
        'supabase status printed no API_URL. Is the stack fully started?\n',
      ),
    );
  });
});
