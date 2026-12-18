import { describe, expect, it } from 'bun:test';

import {
  APP_ID,
  buildEnv,
  checkMaestro,
  emulators,
  MAESTRO_VERSION,
  main,
  type Io,
  type RunResult,
} from './mobile-e2e';

const STATUS = JSON.stringify({
  API_URL: 'http://127.0.0.1:24529',
  DB_URL: 'postgresql://postgres:postgres@127.0.0.1:21566/postgres',
  PUBLISHABLE_KEY: 'sb_publishable_local',
  SECRET_KEY: 'sb_secret_never',
});

const ok = (stdout = ''): RunResult => ({ exitCode: 0, stdout, stderr: '' });

type Answers = Record<string, RunResult>;

// Answers each command by its first words and records every call.
function fakeIo(answers: Answers = {}) {
  const calls: { cmd: string[]; env?: Record<string, string> }[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const seeded: string[] = [];
  const restored: string[] = [];
  const cleaned: string[] = [];
  const defaults: Answers = {
    'maestro --version': ok(`${MAESTRO_VERSION}\n`),
    'adb devices': ok('List of devices attached\nemulator-5554\tdevice\n\n'),
    'supabase status': ok(STATUS),
    'adb -s emulator-5554 shell pm list packages': ok(`package:${APP_ID}\n`),
    'adb -s emulator-5554 shell getprop ro.product.cpu.abi': ok('x86_64\n'),
    'maestro test': ok(),
  };
  const io: Io = {
    run: (cmd, options) => {
      calls.push({ cmd, env: options?.env });
      const line = cmd.join(' ');
      const key = Object.keys({ ...defaults, ...answers })
        .filter((prefix) => line.startsWith(prefix))
        .toSorted((a, b) => b.length - a.length)[0];
      return key ? (answers[key] ?? defaults[key] ?? ok()) : ok();
    },
    seed: async (dbUrl) => {
      seeded.push(dbUrl);
      return {
        company: 'Maestro e2e',
        cleanUp: async () => {
          cleaned.push(dbUrl);
        },
      };
    },
    keepFile: async (path) => async () => {
      restored.push(path);
    },
    out: (s) => out.push(s),
    err: (s) => err.push(s),
  };
  return {
    io,
    calls,
    seeded,
    cleaned,
    restored,
    stdout: () => out.join(''),
    stderr: () => err.join(''),
    lines: () => calls.map((call) => call.cmd.join(' ')),
  };
}

describe('buildEnv', () => {
  it('builds the e2e variant for the emulator ABI against the fixed local port, with the publishable key only', () => {
    expect(buildEnv('sb_publishable_x', 'x86_64')).toEqual({
      APP_VARIANT: 'e2e',
      EXPO_PUBLIC_APP_ENV: 'local',
      // adb reverse forwards this port to the running stack's own port.
      EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
      SENTRY_DISABLE_AUTO_UPLOAD: 'true',
      ORG_GRADLE_PROJECT_reactNativeArchitectures: 'x86_64',
    });
  });
});

describe('checkMaestro', () => {
  it('accepts the pinned version', () => {
    expect(checkMaestro(ok(`${MAESTRO_VERSION}\n`))).toBeUndefined();
  });

  it('names the pinned version and where to get it when Maestro is missing or another version', () => {
    for (const result of [
      { exitCode: 1, stdout: '', stderr: 'not found' },
      ok('2.14.0\n'),
    ]) {
      expect(checkMaestro(result)).toBe(
        `Maestro ${MAESTRO_VERSION} is needed: download maestro.zip from https://github.com/mobile-dev-inc/maestro/releases/tag/cli-${MAESTRO_VERSION}, extract it to C:\\maestro, and add C:\\maestro\\bin to PATH (docs/mobile-e2e.md).`,
      );
    }
  });
});

describe('emulators', () => {
  it('lists the emulators that adb reports as ready', () => {
    expect(
      emulators(
        'List of devices attached\nemulator-5554\tdevice\nemulator-5556\toffline\nR58M\tdevice\n',
      ),
    ).toEqual(['emulator-5554']);
  });
});

describe('main test', () => {
  it('prepares the emulator, seeds, runs the flows with a JUnit report, and cleans up', async () => {
    const fake = fakeIo();
    expect(await main(['test'], fake.io)).toBe(0);
    expect(fake.lines()).toEqual([
      'maestro --version',
      'adb devices',
      'supabase status --env --output-format json',
      `adb -s emulator-5554 shell pm list packages ${APP_ID}`,
      'adb -s emulator-5554 reverse tcp:54321 tcp:24529',
      'adb -s emulator-5554 shell settings put global window_animation_scale 0',
      'adb -s emulator-5554 shell settings put global transition_animation_scale 0',
      'adb -s emulator-5554 shell settings put global animator_duration_scale 0',
      'adb -s emulator-5554 shell settings put secure stylus_handwriting_enabled 0',
      'maestro --device emulator-5554 test apps/mobile/.maestro --format junit --output apps/mobile/.maestro/report.xml -e PHONE=5500000001 -e CODE=111111 -e COMPANY=Maestro e2e',
    ]);
    expect(fake.seeded).toEqual([
      'postgresql://postgres:postgres@127.0.0.1:21566/postgres',
    ]);
    expect(fake.cleaned).toHaveLength(1);
    expect(fake.stdout() + fake.stderr()).not.toContain('sb_secret_never');
  });

  it('cleans up and fails when a flow fails', async () => {
    const fake = fakeIo({
      'maestro --device': { exitCode: 1, stdout: '', stderr: 'flow failed' },
    });
    expect(await main(['test'], fake.io)).toBe(1);
    expect(fake.cleaned).toHaveLength(1);
    expect(fake.stderr()).toContain('Maestro flows failed');
  });

  it('stops before touching the emulator or the data when a tool is missing', async () => {
    const cases: [Answers, string][] = [
      [
        { 'maestro --version': { exitCode: 1, stdout: '', stderr: '' } },
        `Maestro ${MAESTRO_VERSION} is needed`,
      ],
      [
        { 'adb devices': ok('List of devices attached\n\n') },
        'No Android emulator is running',
      ],
      [
        { 'supabase status': { exitCode: 1, stdout: '', stderr: 'down' } },
        'bun run db:start',
      ],
      [
        { 'adb -s emulator-5554 shell pm list packages': ok('') },
        'bun run mobile:e2e:build',
      ],
    ];
    for (const [answers, message] of cases) {
      const fake = fakeIo(answers);
      expect(await main(['test'], fake.io)).toBe(1);
      expect(fake.stderr()).toContain(message);
      expect(fake.seeded).toEqual([]);
      expect(fake.lines().some((line) => line.includes('reverse'))).toBe(false);
    }
  });
});

describe('main build', () => {
  it('prebuilds and installs the release variant with the stack values in the environment', async () => {
    const fake = fakeIo();
    expect(await main(['build'], fake.io, { repoRoot: 'C:\\dev\\e2e' })).toBe(
      0,
    );
    expect(fake.lines()).toEqual([
      'adb devices',
      'adb -s emulator-5554 shell getprop ro.product.cpu.abi',
      'supabase status --env --output-format json',
      'bunx expo prebuild --platform android --clean --no-install',
      'bunx expo run:android --variant release --no-bundler --device emulator-5554',
    ]);
    const env = buildEnv('sb_publishable_local', 'x86_64');
    expect(fake.calls[3]?.env).toEqual(env);
    expect(fake.calls[4]?.env).toEqual(env);
    expect(fake.restored).toEqual(['apps/mobile/package.json']);
  });

  it('refuses a repository path too long for the native build on Windows, before it builds', async () => {
    const fake = fakeIo();
    const root = 'C:\\dev\\cotizador-worktrees\\controls-guard-hardening';
    expect(
      await main(['build'], fake.io, { repoRoot: root, platform: 'win32' }),
    ).toBe(1);
    expect(fake.stderr()).toContain(
      `The repository path ${root} has 51 characters; the Android native build on Windows needs at most 32.`,
    );
    expect(fake.stderr()).toContain('git worktree add C:\\dev\\e2e');
    expect(fake.calls).toEqual([]);
  });

  it('accepts a long repository path outside Windows', async () => {
    const fake = fakeIo();
    const root = '/home/runner/work/cotizador/cotizador-with-a-long-name';
    expect(
      await main(['build'], fake.io, { repoRoot: root, platform: 'linux' }),
    ).toBe(0);
  });
});

describe('main usage', () => {
  it('prints the usage and exits 2 without build or test', async () => {
    const fake = fakeIo();
    expect(await main([], fake.io)).toBe(2);
    expect(fake.stderr()).toContain('usage: bun scripts/dev/mobile-e2e.ts');
    expect(fake.calls).toEqual([]);
  });
});
