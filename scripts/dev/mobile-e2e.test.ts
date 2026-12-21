import type { SQL } from 'bun';
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  APP_ID,
  checkMaestro,
  emulators,
  MAESTRO_VERSION,
  main,
  type Io,
  type RunResult,
  seedLocal,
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
        quoteCompany: 'Maestro e2e cotizacion',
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
    // The seller flow signs in with +525500000001, the owner flow with
    // +525500000002, and the seller quote flow with +525500000003, each with
    // its own company.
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
      'maestro --device emulator-5554 test apps/mobile/.maestro --format junit --output apps/mobile/.maestro/report.xml -e PHONE=5500000001 -e CODE=111111 -e COMPANY=Maestro e2e -e OWNER_PHONE=5500000002 -e OWNER_CODE=222222 -e OWNER_COMPANY=Maestro e2e planta -e QUOTE_PHONE=5500000003 -e QUOTE_CODE=333333 -e QUOTE_COMPANY=Maestro e2e cotizacion -e QUOTE_MIX_DESIGN=Mezcla e2e 250 -e QUOTE_ARCHIVED_MIX_DESIGN=Mezcla e2e archivada',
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

describe('flows', () => {
  const FLOWS = join(import.meta.dir, '..', '..', 'apps', 'mobile', '.maestro');

  it('reads only the variables the test command passes or the flow declares', async () => {
    const fake = fakeIo();
    await main(['test'], fake.io);
    const passed = new Set(
      (fake.calls.at(-1)?.cmd ?? []).flatMap((arg, i, cmd) =>
        cmd[i - 1] === '-e' ? [arg.split('=')[0] ?? ''] : [],
      ),
    );
    const files = readdirSync(FLOWS).filter(
      (file) => file.endsWith('.yaml') && file !== 'config.yaml',
    );
    expect(files).toContain('seller-quote.yaml');
    for (const file of files) {
      const flow = readFileSync(join(FLOWS, file), 'utf8');
      const declared = new Set(
        [...flow.matchAll(/^ {2}([A-Z_]+):/gm)].map((match) => match[1]),
      );
      for (const [, name] of flow.matchAll(/\$\{([A-Z_]+)\}/g)) {
        expect(passed.has(name ?? '') || declared.has(name)).toBe(true);
      }
    }
  });

  it('signs in to the seller quote with the third test number and picks the seeded mix design', () => {
    const flow = readFileSync(join(FLOWS, 'seller-quote.yaml'), 'utf8');
    expect(flow).toContain('- inputText: ${QUOTE_PHONE}');
    expect(flow).toContain('- inputText: ${QUOTE_CODE}');
    expect(flow).toContain('text: ${QUOTE_COMPANY}');
    expect(flow).toContain('text: ${QUOTE_MIX_DESIGN}');
    expect(flow).toContain('text: ${QUOTE_ARCHIVED_MIX_DESIGN}');
  });
});

// A stand-in for Bun's SQL tag: records each query with its values, answers
// the account checks with `existing`, and gives each new company an id.
// The fake answers only the tagged template and close() that seedLocal uses.
function isSqlFake(value: unknown): value is SQL {
  return typeof value === 'function' && 'close' in value;
}

function fakeSql(existing: Record<string, number> = {}) {
  const queries: { text: string; values: unknown[] }[] = [];
  let closed = 0;
  let companies = 0;
  const tag = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('$').replace(/\s+/g, ' ').trim();
    queries.push({ text, values });
    if (text.startsWith('select count(*)')) {
      return [{ n: existing[String(values[0])] ?? 0 }];
    }
    if (text.startsWith('insert into public.companies')) {
      companies += 1;
      return [{ id: `company-${companies}` }];
    }
    return [];
  };
  const sql = Object.assign(tag, {
    close: async () => {
      closed += 1;
    },
  });
  return {
    connect: (url: string) => {
      expect(url).toBe(DB_URL);
      if (!isSqlFake(sql)) {
        throw new Error(
          'the fake SQL client must be a tagged template function',
        );
      }
      return sql;
    },
    queries,
    closed: () => closed,
    starting: (prefix: string) =>
      queries.filter((query) => query.text.startsWith(prefix)),
  };
}

const DB_URL = 'postgresql://postgres:postgres@127.0.0.1:21566/postgres';

describe('seedLocal', () => {
  it("seeds each flow's company and invitation, and the seller quote's active and archived mix designs", async () => {
    const db = fakeSql();
    const seeded = await seedLocal(DB_URL, db.connect);
    expect(seeded).toMatchObject({
      company: 'Maestro e2e',
      ownerCompany: 'Maestro e2e planta',
      quoteCompany: 'Maestro e2e cotizacion',
    });
    expect(
      db.starting('insert into public.companies').map((q) => q.values),
    ).toEqual([
      ['Maestro e2e'],
      ['Maestro e2e planta'],
      ['Maestro e2e cotizacion'],
    ]);
    expect(
      db.starting('insert into public.invitations').map((q) => q.values),
    ).toEqual([
      ['company-1', '+525500000001', 'Ana Maestro', 'seller'],
      ['company-2', '+525500000002', 'Olga Maestro', 'owner'],
      ['company-3', '+525500000003', 'Sara Maestro', 'seller'],
    ]);
    expect(
      db.starting('insert into public.mix_designs').map((q) => q.values),
    ).toEqual([
      ['company-3', 'Mezcla e2e 250', 250, '14', '19', false],
      ['company-3', 'Mezcla e2e archivada', 200, '10', '19', true],
    ]);
    expect(db.closed()).toBe(0);
    await seeded.cleanUp();
    expect(db.closed()).toBe(1);
  });

  it("deletes the seller quote's mix designs before its company, as it does for every flow", async () => {
    const db = fakeSql();
    const seeded = await seedLocal(DB_URL, db.connect);
    const before = db.queries.length;
    await seeded.cleanUp();
    const deletes = db.queries
      .slice(before)
      .filter(
        (query) =>
          query.values.includes('company-3') ||
          query.values.includes('525500000003'),
      )
      .map((query) => query.text);
    expect(deletes).toEqual([
      'delete from public.mix_design_lines where company_id = $',
      'delete from public.mix_designs where company_id = $',
      'delete from public.materials where company_id = $',
      'delete from public.memberships where company_id = $',
      'delete from public.invitations where company_id = $',
      'delete from auth.users where phone = $',
      'delete from public.companies where id = $',
    ]);
  });

  it('refuses to seed when the seller quote number already has an account or a pending invitation', async () => {
    const existingRows: Record<string, number>[] = [
      { '525500000003': 1 },
      { '+525500000003': 1 },
    ];
    for (const existing of existingRows) {
      const db = fakeSql(existing);
      const failure = await seedLocal(DB_URL, db.connect).then(
        () => null,
        (error: unknown) => error,
      );
      expect(failure).toEqual(
        new Error(
          'An auth user or pending invitation for +525500000003 exists on the local stack; remove it first, or run bun run db:reset.',
        ),
      );
      expect(db.starting('insert')).toEqual([]);
      expect(db.closed()).toBe(1);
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
