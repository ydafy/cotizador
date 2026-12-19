import { describe, expect, it } from 'bun:test';

import {
  APP_ID,
  checkMaestro,
  emulators,
  MAESTRO_VERSION,
  main,
  type Io,
  type RunResult,
  spawn,
} from './mobile-e2e';

const KEY = 'sb_publishable_local';
const STATUS = JSON.stringify({
  API_URL: 'http://127.0.0.1:24529',
  DB_URL: 'postgresql://postgres:postgres@127.0.0.1:21566/postgres',
  PUBLISHABLE_KEY: KEY,
  SECRET_KEY: 'sb_secret_never',
});
const EAS_JSON = JSON.stringify({
  build: {
    e2e: { env: { EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: KEY } },
  },
});
const BUILD_JSON = JSON.stringify([
  { artifacts: { buildUrl: 'https://expo.dev/artifacts/eas/app.apk' } },
]);

const ok = (stdout = ''): RunResult => ({ exitCode: 0, stdout, stderr: '' });

type Answers = Record<string, RunResult>;

// Answers each command by its longest matching prefix and records every call.
function fakeIo(answers: Answers = {}, easJson = EAS_JSON) {
  const calls: { cmd: string[]; cwd?: string; timeoutMs?: number }[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const seeded: string[] = [];
  const cleaned: string[] = [];
  const downloaded: string[] = [];
  const discarded: string[] = [];
  const defaults: Answers = {
    'maestro --version': ok(`${MAESTRO_VERSION}\n`),
    'adb devices': ok('List of devices attached\nemulator-5554\tdevice\n\n'),
    'supabase status': ok(STATUS),
    'adb -s emulator-5554 shell pm list packages': ok(`package:${APP_ID}\n`),
    'bunx eas-cli build': ok(BUILD_JSON),
  };
  const all = { ...defaults, ...answers };
  const io: Io = {
    run: (cmd, options) => {
      calls.push({ cmd, cwd: options?.cwd, timeoutMs: options?.timeoutMs });
      const line = cmd.join(' ');
      const key = Object.keys(all)
        .filter((prefix) => line.startsWith(prefix))
        .toSorted((a, b) => b.length - a.length)[0];
      return key ? (all[key] ?? ok()) : ok();
    },
    readFile: async () => easJson,
    download: async (url) => {
      downloaded.push(url);
      return 'C:/tmp/e2e.apk';
    },
    discard: async (path) => {
      discarded.push(path);
    },
    seed: async (dbUrl) => {
      seeded.push(dbUrl);
      return {
        company: 'Maestro e2e',
        ownerCompany: 'Maestro e2e planta',
        cleanUp: async () => {
          cleaned.push(dbUrl);
        },
      };
    },
    out: (s) => out.push(s),
    err: (s) => err.push(s),
  };
  return {
    io,
    calls,
    seeded,
    cleaned,
    downloaded,
    discarded,
    stdout: () => out.join(''),
    stderr: () => err.join(''),
    lines: () => calls.map((call) => call.cmd.join(' ')),
  };
}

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

describe('main build', () => {
  it('builds the e2e profile on EAS, downloads the APK, and installs it on the emulator', async () => {
    const fake = fakeIo();
    expect(await main(['build'], fake.io)).toBe(0);
    expect(fake.lines()).toEqual([
      'adb devices',
      'bunx eas-cli build --platform android --profile e2e --non-interactive --wait --json',
      'adb -s emulator-5554 install -r C:/tmp/e2e.apk',
    ]);
    expect(fake.calls[1]?.cwd).toEndWith('mobile');
    expect(fake.downloaded).toEqual(['https://expo.dev/artifacts/eas/app.apk']);
    expect(fake.discarded).toEqual(['C:/tmp/e2e.apk']);
    expect(fake.stdout()).toContain(`installed ${APP_ID} on emulator-5554`);
  });

  it('stops without installing when the EAS build fails or names no APK', async () => {
    for (const answer of [
      { exitCode: 1, stdout: '', stderr: 'build failed' },
      ok('[]'),
    ]) {
      const fake = fakeIo({ 'bunx eas-cli build': answer });
      expect(await main(['build'], fake.io)).toBe(1);
      expect(fake.stderr()).toContain('the EAS build of the e2e profile');
      expect(fake.downloaded).toEqual([]);
      expect(fake.lines().some((line) => line.includes('install'))).toBe(false);
    }
  });
});

describe('main test', () => {
  it('prepares the emulator, seeds, runs the flows with a JUnit report, and cleans up', async () => {
    // The seller flow signs in with +525500000001 and the owner flow with
    // +525500000002, each with its own company.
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
      'maestro --device emulator-5554 test apps/mobile/.maestro --format junit --output apps/mobile/.maestro/report.xml -e PHONE=5500000001 -e CODE=111111 -e COMPANY=Maestro e2e -e OWNER_PHONE=5500000002 -e OWNER_CODE=222222 -e OWNER_COMPANY=Maestro e2e planta',
    ]);
    expect(fake.seeded).toEqual([
      'postgresql://postgres:postgres@127.0.0.1:21566/postgres',
    ]);
    expect(fake.cleaned).toHaveLength(1);
    expect(fake.stdout() + fake.stderr()).not.toContain('sb_secret_never');
    // A hung Maestro is killed, so the seeded rows are still deleted.
    expect(fake.calls.at(-1)?.timeoutMs).toBe(15 * 60_000);
  });

  it('cleans up and fails when a flow fails', async () => {
    const fake = fakeIo({
      'maestro --device': { exitCode: 1, stdout: '', stderr: 'flow failed' },
    });
    expect(await main(['test'], fake.io)).toBe(1);
    expect(fake.cleaned).toHaveLength(1);
    expect(fake.stderr()).toContain('Maestro flows failed');
  });

  it('stops before touching the emulator or the data when a tool is missing or the build does not match the stack', async () => {
    const cases: [Answers, string, string][] = [
      [
        { 'maestro --version': { exitCode: 1, stdout: '', stderr: '' } },
        `Maestro ${MAESTRO_VERSION} is needed`,
        EAS_JSON,
      ],
      [
        { 'adb devices': ok('List of devices attached\n\n') },
        'No Android emulator is running',
        EAS_JSON,
      ],
      [
        { 'supabase status': { exitCode: 1, stdout: '', stderr: 'down' } },
        'bun run db:start',
        EAS_JSON,
      ],
      [
        { 'adb -s emulator-5554 shell pm list packages': ok('') },
        'bun run mobile:e2e:build',
        EAS_JSON,
      ],
      [
        {},
        "The stack's publishable key differs from the e2e profile in apps/mobile/eas.json",
        JSON.stringify({ build: { e2e: { env: {} } } }),
      ],
    ];
    for (const [answers, message, easJson] of cases) {
      const fake = fakeIo(answers, easJson);
      expect(await main(['test'], fake.io)).toBe(1);
      expect(fake.stderr()).toContain(message);
      expect(fake.seeded).toEqual([]);
      expect(fake.lines().some((line) => line.includes('reverse'))).toBe(false);
    }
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

describe('spawn', () => {
  it('returns a failed result instead of throwing when the command is not on PATH', () => {
    const result = spawn(['mobile-e2e-no-such-command']);
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain(
      'could not start mobile-e2e-no-such-command',
    );
  });
});

describe('main build cleanup', () => {
  it('deletes the downloaded APK when adb install fails', async () => {
    const fake = fakeIo({
      'adb -s emulator-5554 install': {
        exitCode: 1,
        stdout: '',
        stderr: 'no space',
      },
    });
    expect(await main(['build'], fake.io)).toBe(1);
    expect(fake.stderr()).toContain('adb install failed');
    expect(fake.discarded).toEqual(['C:/tmp/e2e.apk']);
  });
});

describe('adb failures', () => {
  it('names the adb error instead of a missing emulator or app', async () => {
    const cases: [Answers, string][] = [
      [
        {
          'adb devices': {
            exitCode: 1,
            stdout: '',
            stderr: 'daemon not running',
          },
        },
        'adb devices failed (exit 1): daemon not running',
      ],
      [
        {
          'adb -s emulator-5554 shell pm list packages': {
            exitCode: 1,
            stdout: '',
            stderr: 'device offline',
          },
        },
        'adb shell pm list packages failed (exit 1): device offline',
      ],
    ];
    for (const [answers, message] of cases) {
      const fake = fakeIo(answers);
      expect(await main(['test'], fake.io)).toBe(1);
      expect(fake.stderr()).toContain(message);
      expect(fake.stderr()).not.toContain('No Android emulator is running');
      expect(fake.stderr()).not.toContain('is not installed');
      expect(fake.seeded).toEqual([]);
    }
  });
});
