import { afterEach, describe, expect, test } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { StatusRun } from './database-env';
import { parseArgs, runWorktreeEnv, type FileOps } from './worktree-env';

const URL = 'http://127.0.0.1:24321';
const KEY = 'sb_publishable_localtestkey';
const STATUS: StatusRun = {
  exitCode: 0,
  stdout: JSON.stringify({
    API_URL: URL,
    PUBLISHABLE_KEY: KEY,
    SECRET_KEY: 'sb_secret_mustnotbeprinted',
  }),
  stderr: '',
};
const EXAMPLE = '.env.example';
const LOCAL = '.env.local';

const ADMIN_EXAMPLE = [
  '# Admin panel',
  'VITE_APP_ENV=local',
  'VITE_SUPABASE_URL=',
  'VITE_SUPABASE_PUBLISHABLE_KEY=',
  '',
  'VITE_SENTRY_DSN=',
  '',
].join('\n');
const MOBILE_EXAMPLE = [
  'EXPO_PUBLIC_APP_ENV=local',
  'EXPO_PUBLIC_SUPABASE_URL=',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=',
  'EXPO_PUBLIC_SENTRY_DSN=',
  '',
].join('\n');
// The main checkout points at its own stack; those values must not be copied.
const MAIN_ADMIN = [
  'VITE_APP_ENV=local-main',
  'VITE_SUPABASE_URL=http://127.0.0.1:54321',
  'VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_mainkey',
  'VITE_SENTRY_DSN=https://admin-dsn@sentry.example/1',
  '',
].join('\r\n');
const MAIN_MOBILE = [
  'EXPO_PUBLIC_APP_ENV=local-main',
  'EXPO_PUBLIC_SENTRY_DSN=https://mobile-dsn@sentry.example/2',
  '',
].join('\n');

const HEADER = [
  '# Written by bun run worktree:env from .env.example, this worktree',
  "# stack's URL and publishable key, and the main checkout's other values.",
  '# Run it again with --force after you switch branches or recreate the stack.',
];
const ADMIN_FILE = [
  ...HEADER,
  'VITE_APP_ENV=local-main',
  `VITE_SUPABASE_URL=${URL}`,
  `VITE_SUPABASE_PUBLISHABLE_KEY=${KEY}`,
  'VITE_SENTRY_DSN=https://admin-dsn@sentry.example/1',
  '',
].join('\n');
const MOBILE_FILE = [
  ...HEADER,
  'EXPO_PUBLIC_APP_ENV=local-main',
  `EXPO_PUBLIC_SUPABASE_URL=${URL}`,
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${KEY}`,
  'EXPO_PUBLIC_SENTRY_DSN=https://mobile-dsn@sentry.example/2',
  '',
].join('\n');
const PHONE_NOTE =
  "note: on a physical phone, replace 127.0.0.1 in apps/mobile/.env.local with this computer's LAN address";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function checkout(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'worktree-env-'));
  dirs.push(dir);
  for (const app of ['admin', 'mobile'])
    mkdirSync(join(dir, 'apps', app), { recursive: true });
  for (const [path, text] of Object.entries(files))
    writeFileSync(join(dir, path), text);
  return dir;
}

const examples = {
  [`apps/admin/${EXAMPLE}`]: ADMIN_EXAMPLE,
  [`apps/mobile/${EXAMPLE}`]: MOBILE_EXAMPLE,
};
const mainFiles = {
  [`apps/admin/${LOCAL}`]: MAIN_ADMIN,
  [`apps/mobile/${LOCAL}`]: MAIN_MOBILE,
};

const read = (root: string, app: string) => {
  const path = join(root, 'apps', app, LOCAL);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};

const run = (
  root: string,
  mainRoot: string,
  options: {
    force?: boolean;
    status?: StatusRun | (() => StatusRun);
    env?: Record<string, string | undefined>;
    files?: FileOps;
  } = {},
) =>
  runWorktreeEnv({
    root,
    mainRoot,
    force: options.force ?? false,
    env: options.env,
    files: options.files,
    status: () => {
      const status = options.status ?? STATUS;
      return typeof status === 'function' ? status() : status;
    },
  });

describe('worktree:env', () => {
  test("writes each app's file from its example, this stack, and the main checkout", () => {
    const root = checkout(examples);
    const main = checkout(mainFiles);
    expect(run(root, main)).toEqual({
      exitCode: 0,
      stdout: [
        'wrote apps/admin/.env.local',
        'wrote apps/mobile/.env.local',
        PHONE_NOTE,
        '',
      ].join('\n'),
      stderr: '',
    });
    expect(read(root, 'admin')).toBe(ADMIN_FILE);
    expect(read(root, 'mobile')).toBe(MOBILE_FILE);
  });

  test('never prints a value', () => {
    const root = checkout(examples);
    const { stdout, stderr } = run(root, checkout(mainFiles));
    for (const value of [
      URL,
      KEY,
      'mustnotbeprinted',
      'local-main',
      'sentry.example',
    ])
      expect(`${stdout}${stderr}`).not.toContain(value);
  });

  test('leaves a variable empty and names it when the main checkout lacks it', () => {
    const root = checkout(examples);
    const main = checkout({ [`apps/admin/${LOCAL}`]: MAIN_ADMIN });
    expect(run(root, main)).toEqual({
      exitCode: 0,
      stdout: [
        'wrote apps/admin/.env.local',
        'wrote apps/mobile/.env.local',
        'left empty in apps/mobile/.env.local: EXPO_PUBLIC_APP_ENV, EXPO_PUBLIC_SENTRY_DSN (the main checkout has no apps/mobile/.env.local)',
        PHONE_NOTE,
        '',
      ].join('\n'),
      stderr: '',
    });
    expect(read(root, 'mobile')).toBe(
      [
        ...HEADER,
        'EXPO_PUBLIC_APP_ENV=',
        `EXPO_PUBLIC_SUPABASE_URL=${URL}`,
        `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${KEY}`,
        'EXPO_PUBLIC_SENTRY_DSN=',
        '',
      ].join('\n'),
    );

    const partial = checkout({
      ...mainFiles,
      [`apps/admin/${LOCAL}`]: 'VITE_APP_ENV=local-main\n',
    });
    expect(run(checkout(examples), partial).stdout).toBe(
      [
        'wrote apps/admin/.env.local',
        "left empty in apps/admin/.env.local: VITE_SENTRY_DSN (not in the main checkout's apps/admin/.env.local)",
        'wrote apps/mobile/.env.local',
        PHONE_NOTE,
        '',
      ].join('\n'),
    );
  });

  test('refuses and writes nothing when a file exists, unless --force', () => {
    const root = checkout({
      ...examples,
      [`apps/mobile/${LOCAL}`]: 'MY_EDIT=1\n',
    });
    const main = checkout(mainFiles);
    expect(run(root, main)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'refused: apps/mobile/.env.local already exists. Add --force to replace it.\n',
    });
    expect(read(root, 'admin')).toBeNull();
    expect(read(root, 'mobile')).toBe('MY_EDIT=1\n');

    expect(run(root, main, { force: true }).exitCode).toBe(0);
    expect(read(root, 'admin')).toBe(ADMIN_FILE);
    expect(read(root, 'mobile')).toBe(MOBILE_FILE);
  });

  test('in the main checkout, --force keeps its own non-Supabase values', () => {
    const root = checkout({ ...examples, ...mainFiles });
    expect(run(root, root, { force: true }).exitCode).toBe(0);
    expect(read(root, 'admin')).toBe(ADMIN_FILE);
    expect(read(root, 'mobile')).toBe(MOBILE_FILE);
  });

  test('--force names the variables it drops, never their values', () => {
    const root = checkout({
      ...examples,
      [`apps/admin/${LOCAL}`]: 'VITE_APP_ENV=old\n',
      [`apps/mobile/${LOCAL}`]:
        '# my note\nMY_EDIT=edit-value\nEXPO_PUBLIC_APP_ENV=old\nOTHER=other-value\n',
    });
    const outcome = run(root, checkout(mainFiles), { force: true });
    expect(outcome).toEqual({
      exitCode: 0,
      stdout: [
        'wrote apps/admin/.env.local',
        'wrote apps/mobile/.env.local',
        'dropped from apps/mobile/.env.local: MY_EDIT, OTHER (not in apps/mobile/.env.example)',
        PHONE_NOTE,
        '',
      ].join('\n'),
      stderr: '',
    });
    expect(outcome.stdout).not.toContain('value');
    expect(read(root, 'mobile')).toBe(MOBILE_FILE);
    expect(readdirSync(join(root, 'apps', 'mobile')).toSorted()).toEqual([
      EXAMPLE,
      LOCAL,
    ]);
  });

  test('in the main checkout, --force names its own variables that it drops', () => {
    const root = checkout({
      ...examples,
      ...mainFiles,
      [`apps/admin/${LOCAL}`]: `${MAIN_ADMIN}LOCAL_ONLY=x\r\n`,
    });
    expect(run(root, root, { force: true }).stdout).toBe(
      [
        'wrote apps/admin/.env.local',
        'dropped from apps/admin/.env.local: LOCAL_ONLY (not in apps/admin/.env.example)',
        'wrote apps/mobile/.env.local',
        PHONE_NOTE,
        '',
      ].join('\n'),
    );
  });

  test('a failed write changes no file and leaves no temporary file', () => {
    const root = checkout({
      ...examples,
      [`apps/admin/${LOCAL}`]: 'ADMIN_OLD=1\n',
      [`apps/mobile/${LOCAL}`]: 'MOBILE_OLD=1\n',
    });
    const outcome = run(root, checkout(mainFiles), {
      force: true,
      files: {
        write: (path, text) => {
          if (path.includes('mobile')) throw new Error('disk full');
          writeFileSync(path, text);
        },
        rename: renameSync,
        remove: (path) => rmSync(path, { force: true }),
      },
    });
    expect(outcome).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'failed to write apps/mobile/.env.local: disk full. No file was changed.\n',
    });
    expect(read(root, 'admin')).toBe('ADMIN_OLD=1\n');
    expect(read(root, 'mobile')).toBe('MOBILE_OLD=1\n');
    for (const app of ['admin', 'mobile'])
      expect(readdirSync(join(root, 'apps', app)).toSorted()).toEqual([
        EXAMPLE,
        LOCAL,
      ]);
  });

  test('a failed rename names the files already replaced and leaves no temporary file', () => {
    const root = checkout({
      ...examples,
      [`apps/mobile/${LOCAL}`]: 'MOBILE_OLD=1\n',
    });
    const outcome = run(root, checkout(mainFiles), {
      force: true,
      files: {
        write: writeFileSync,
        rename: (from, to) => {
          if (to.includes('mobile')) throw new Error('file is locked');
          renameSync(from, to);
        },
        remove: (path) => rmSync(path, { force: true }),
      },
    });
    expect(outcome).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'failed to replace apps/mobile/.env.local: file is locked. Already replaced: apps/admin/.env.local. Run it again with --force.\n',
    });
    expect(read(root, 'admin')).toBe(ADMIN_FILE);
    expect(read(root, 'mobile')).toBe('MOBILE_OLD=1\n');
    expect(readdirSync(join(root, 'apps', 'mobile')).toSorted()).toEqual([
      EXAMPLE,
      LOCAL,
    ]);
  });

  test('refuses and writes nothing when the stack is not running', () => {
    const root = checkout(examples);
    expect(
      run(root, checkout(mainFiles), {
        status: { exitCode: 1, stdout: '', stderr: 'no stack running' },
      }),
    ).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'supabase status failed (exit 1). Start the stack first: bun run db:start\nno stack running\n',
    });
    expect(read(root, 'admin')).toBeNull();
    expect(read(root, 'mobile')).toBeNull();
  });

  test('refuses and writes nothing with the classic stack', () => {
    const root = checkout(examples);
    expect(
      run(root, checkout(mainFiles), {
        env: { SUPABASE_EXPERIMENTAL_STACK: '0' },
      }),
    ).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'bun run db:env and bun run worktree:env need stack mode, and SUPABASE_EXPERIMENTAL_STACK=0 selects the classic stack. Run unset SUPABASE_EXPERIMENTAL_STACK first, or run supabase status to see the classic stack values.\n',
    });
    expect(read(root, 'admin')).toBeNull();
    expect(read(root, 'mobile')).toBeNull();
  });

  test('says nothing was written when the stack answers with a remote URL', () => {
    const root = checkout(examples);
    expect(
      run(root, checkout(mainFiles), {
        status: {
          exitCode: 0,
          stdout: JSON.stringify({
            API_URL: 'https://remote.example',
            PUBLISHABLE_KEY: KEY,
          }),
          stderr: '',
        },
      }),
    ).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        'API_URL is not a local address (https://remote.example); nothing was written.\n',
    });
    expect(read(root, 'admin')).toBeNull();
  });

  test('refuses and writes nothing when an example file is missing', () => {
    const root = checkout({ [`apps/admin/${EXAMPLE}`]: ADMIN_EXAMPLE });
    expect(run(root, checkout(mainFiles))).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: 'refused: apps/mobile/.env.example not found\n',
    });
    expect(read(root, 'admin')).toBeNull();
  });
});

describe('parseArgs', () => {
  test('accepts no argument or --force, and rejects anything else', () => {
    expect(parseArgs([])).toEqual({ force: false });
    expect(parseArgs(['--force'])).toEqual({ force: true });
    expect(parseArgs(['--yes'])).toBe(
      'Unknown argument: --yes. Usage: bun run worktree:env [--force]',
    );
  });
});
