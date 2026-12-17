import { describe, expect, test } from 'bun:test';

import { runDatabaseEnv, STATUS_COMMAND } from './database-env';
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
# The ports stay the same for this worktree and branch: run it again after you
# switch branches or recreate the stack.

# apps/admin
VITE_SUPABASE_URL=http://127.0.0.1:24321
VITE_SUPABASE_PUBLISHABLE_KEY=${PUBLISHABLE}

# apps/mobile (on a physical phone, replace 127.0.0.1 with this computer's LAN address)
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:24321
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUBLISHABLE}
`;

describe('printing the env blocks', () => {
  test('prints the URL and publishable key for each app from the stack JSON', () => {
    expect(run({ stdout: STATUS_JSON })).toEqual({
      exitCode: 0,
      stdout: EXPECTED_STDOUT,
      stderr: '',
    });
  });

  test('asks the CLI for JSON, which a terminal would otherwise get as text', () => {
    expect(STATUS_COMMAND).toEqual([
      'supabase',
      'status',
      '--env',
      '--output-format',
      'json',
    ]);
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

  test('the classic stack is selected, before running the CLI', () => {
    let called = false;
    const outcome = runDatabaseEnv(
      () => {
        called = true;
        return { exitCode: 0, stdout: STATUS_JSON, stderr: '' };
      },
      { SUPABASE_EXPERIMENTAL_STACK: '0' },
    );
    expect(outcome).toEqual(
      fails(
        'bun run db:env and bun run worktree:env need stack mode, and SUPABASE_EXPERIMENTAL_STACK=0 selects the classic stack. Run unset SUPABASE_EXPERIMENTAL_STACK first, or run supabase status to see the classic stack values.\n',
      ),
    );
    expect(called).toBe(false);
  });

  test('any other SUPABASE_EXPERIMENTAL_STACK value keeps stack mode', () => {
    expect(
      runDatabaseEnv(() => ({ exitCode: 0, stdout: STATUS_JSON, stderr: '' }), {
        SUPABASE_EXPERIMENTAL_STACK: '1',
      }).stdout,
    ).toBe(EXPECTED_STDOUT);
  });

  test('supabase status does not answer in time', () => {
    expect(run({ exitCode: 1, timedOut: true, stderr: 'partial' })).toEqual(
      fails(
        'supabase status did not answer within 60 seconds. Is Docker running? Start it and run the command again.\n',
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

const status = (url: string, key = PUBLISHABLE) =>
  run({ stdout: JSON.stringify({ API_URL: url, PUBLISHABLE_KEY: key }) });

describe('the local address check', () => {
  test('accepts localhost and [::1]', () => {
    for (const url of ['http://localhost:24321', 'http://[::1]:24321']) {
      expect(status(url).exitCode).toBe(0);
    }
  });

  for (const url of [
    'http://127.0.0.1.evil.com:24321',
    'http://localhost@evil.com',
    'http://evil.com#@127.0.0.1',
    'http://0.0.0.0:24321',
    'not a url',
  ]) {
    test(`refuses ${url}`, () => {
      expect(status(url)).toEqual(
        fails(
          `API_URL is not a local address (${url}); nothing was printed.\n`,
        ),
      );
    });
  }

  test('refuses the KEY=value text a terminal gets without JSON', () => {
    expect(
      run({
        stdout: `API_URL='http://127.0.0.1:24321'\nPUBLISHABLE_KEY='${PUBLISHABLE}'\n`,
      }),
    ).toEqual(
      fails(
        'supabase status printed no API_URL. Is the stack fully started?\n',
      ),
    );
  });

  test('never echoes a secret key given as the publishable key', () => {
    const { stdout, stderr } = status(
      'http://127.0.0.1:24321',
      'sb_secret_leak',
    );
    expect(`${stdout}${stderr}`).not.toContain('leak');
  });
});
