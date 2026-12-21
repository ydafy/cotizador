// Maestro end-to-end tests of the mobile app (odd/tasks/mobile-e2e-maestro.md).
//
// `bun run mobile:e2e:build` builds the `e2e` profile of apps/mobile/eas.json
// on EAS: a release APK of the e2e variant (APP_VARIANT=e2e, see
// apps/mobile/app.config.ts) with the JavaScript bundled in. It waits for the
// build, downloads the APK, and installs it on the running emulator. EAS
// builds on Linux: on Windows, the Android native build of every C++ library
// fails, because CMake repeats the long path of Bun's package store and passes
// 260 characters. The app calls http://127.0.0.1:54321 with the Supabase CLI's
// local publishable key, which is the same on every machine, so one build
// serves every worktree and branch. Rebuild after a change to the app.
//
// `bun run test:mobile-e2e` checks the tools and that the stack's publishable
// key matches the build's, then forwards the emulator's port 54321 to the
// stack's port with `adb reverse`, turns off animations and stylus handwriting
// (its dialog hides the screen), seeds a company and invitation per flow
// account (two sellers and an owner) and the quote seller's mix designs, runs every flow in apps/mobile/.maestro
// with a JUnit report, and deletes the seeded rows and what the flows created
// whether the flows passed or not. It prints no key.
import { SQL } from 'bun';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  readLocalStack,
  STATUS_COMMAND,
  type LocalStack,
} from './database-env';

export const MAESTRO_VERSION = '2.13.0';
export const APP_ID = 'mx.cotizador.app.e2e';
const REPO_ROOT = join(import.meta.dir, '..', '..');
const MOBILE = join(REPO_ROOT, 'apps', 'mobile');
const EAS_JSON = 'apps/mobile/eas.json';
const FLOWS = 'apps/mobile/.maestro';
const REPORT = `${FLOWS}/report.xml`;
/** The port the e2e build calls on the emulator; adb reverse forwards it. */
const DEVICE_PORT = '54321';
// Test numbers of supabase/config.jsonc (auth.sms.test_otp), typed as a user
// types them, with their fixed codes. Each signs in to its own company: the
// seller flow (sign-in.yaml), the owner flow (setup-wizard.yaml), and the
// seller quote flow (seller-quote.yaml).
const PHONE = { typed: '5500000001', e164: '+525500000001', code: '111111' };
const COMPANY = 'Maestro e2e';
const OWNER_PHONE = {
  typed: '5500000002',
  e164: '+525500000002',
  code: '222222',
};
const OWNER_COMPANY = 'Maestro e2e planta';
const QUOTE_PHONE = {
  typed: '5500000003',
  e164: '+525500000003',
  code: '333333',
};
const QUOTE_COMPANY = 'Maestro e2e cotizacion';
// The seller quote flow picks the active mix design and checks that the
// archived one stays out of the picker. ASCII names, as Maestro gets them on
// its command line.
const QUOTE_MIX_DESIGNS = [
  {
    name: 'Mezcla e2e 250',
    strengthKgCm2: 250,
    slumpCm: '14',
    maxAggregateSizeMm: '19',
    archived: false,
  },
  {
    name: 'Mezcla e2e archivada',
    strengthKgCm2: 200,
    slumpCm: '10',
    maxAggregateSizeMm: '19',
    archived: true,
  },
] as const;
const [QUOTE_MIX_DESIGN, QUOTE_ARCHIVED_MIX_DESIGN] = QUOTE_MIX_DESIGNS;
const STATUS_TIMEOUT_MS = 60_000;
const MAESTRO_TIMEOUT_MS = 15 * 60_000;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export const USAGE = 'usage: bun scripts/dev/mobile-e2e.ts build|test\n';

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  /** Show the command's output as it runs instead of capturing it. */
  stream?: boolean;
  timeoutMs?: number;
  cwd?: string;
}

export interface Seeded {
  /** The seller's company. */
  company: string;
  /** The owner's company, where the setup wizard flow adds a material. */
  ownerCompany: string;
  /** The quote seller's company, which has the seeded mix designs. */
  quoteCompany: string;
  cleanUp: () => Promise<void>;
}

export interface Io {
  run: (cmd: string[], options?: RunOptions) => RunResult;
  /** Reads a file by its path from the repository root. */
  readFile: (path: string) => Promise<string>;
  /** Downloads a URL to a temporary file and returns its path. */
  download: (url: string) => Promise<string>;
  /** Deletes a file that download returned, with its temporary folder. */
  discard: (path: string) => Promise<void>;
  seed: (dbUrl: string) => Promise<Seeded>;
  out: (s: string) => void;
  err: (s: string) => void;
}

/** Undefined when the pinned Maestro answers, else the step that installs it. */
export function checkMaestro(result: RunResult): string | undefined {
  if (result.exitCode === 0 && result.stdout.trim() === MAESTRO_VERSION) {
    return undefined;
  }
  return `Maestro ${MAESTRO_VERSION} is needed: download maestro.zip from https://github.com/mobile-dev-inc/maestro/releases/tag/cli-${MAESTRO_VERSION}, extract it to C:\\maestro, and add C:\\maestro\\bin to PATH (docs/mobile-e2e.md).`;
}

/** The serials of the emulators that `adb devices` reports as ready. */
export function emulators(adbDevices: string): string[] {
  return adbDevices
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([serial, state]) =>
        serial?.startsWith('emulator-') === true && state === 'device',
    )
    .map(([serial]) => serial ?? '');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function field(value: unknown, ...path: (string | number)[]): unknown {
  let current = value;
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = Object.entries(current).find(
      ([name]) => name === String(key),
    )?.[1];
  }
  return current;
}

function isLocal(url: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

type Stack = LocalStack & { dbUrl: string; port: string };

function readStack(io: Io): Stack | string {
  let status: RunResult | undefined;
  const stack = readLocalStack(() => {
    status = io.run(STATUS_COMMAND, { timeoutMs: STATUS_TIMEOUT_MS });
    return status;
  }, process.env);
  if ('exitCode' in stack) return stack.stderr.trim();
  const dbUrl = field(parseJson(status?.stdout ?? ''), 'DB_URL');
  if (typeof dbUrl !== 'string' || !isLocal(dbUrl)) {
    return 'supabase status printed no local DB_URL. Is the stack fully started?';
  }
  return { ...stack, dbUrl, port: new URL(stack.url).port };
}

function oneEmulator(io: Io): string {
  const devices = io.run(['adb', 'devices']);
  if (devices.exitCode !== 0) {
    throw new Error(
      `adb devices failed (exit ${devices.exitCode}): ${devices.stderr.trim()}`,
    );
  }
  const serials = emulators(devices.stdout);
  if (serials.length === 0) {
    throw new Error(
      'No Android emulator is running. Start one from Android Studio (Device Manager), or run: emulator -avd <name>',
    );
  }
  return serials[0] ?? '';
}

function fail(io: Io, message: string): 1 {
  io.err(`mobile-e2e: ${message}\n`);
  return 1;
}

async function build(io: Io): Promise<number> {
  const device = oneEmulator(io);
  const result = io.run(
    [
      'bunx',
      'eas-cli',
      'build',
      '--platform',
      'android',
      '--profile',
      'e2e',
      '--non-interactive',
      '--wait',
      '--json',
    ],
    { cwd: MOBILE },
  );
  const url = field(parseJson(result.stdout), 0, 'artifacts', 'buildUrl');
  if (result.exitCode !== 0 || typeof url !== 'string') {
    return fail(
      io,
      `the EAS build of the e2e profile failed or named no APK (exit ${result.exitCode}). Its logs are on expo.dev.\n${result.stderr.trim()}`,
    );
  }
  const apk = await io.download(url);
  let install: RunResult;
  try {
    install = io.run(['adb', '-s', device, 'install', '-r', apk]);
  } finally {
    await io.discard(apk);
  }
  if (install.exitCode !== 0) {
    return fail(io, `adb install failed.\n${install.stderr.trim()}`);
  }
  io.out(`mobile-e2e: installed ${APP_ID} on ${device}\n`);
  return 0;
}

async function test(io: Io): Promise<number> {
  const maestro = checkMaestro(io.run(['maestro', '--version']));
  if (maestro) return fail(io, maestro);
  const device = oneEmulator(io);
  const stack = readStack(io);
  if (typeof stack === 'string') return fail(io, stack);
  const adb = (...args: string[]) => io.run(['adb', '-s', device, ...args]);
  const installed = adb('shell', 'pm', 'list', 'packages', APP_ID);
  if (installed.exitCode !== 0) {
    return fail(
      io,
      `adb shell pm list packages failed (exit ${installed.exitCode}): ${installed.stderr.trim()}`,
    );
  }
  if (!installed.stdout.split(/\r?\n/).includes(`package:${APP_ID}`)) {
    return fail(
      io,
      `${APP_ID} is not installed on ${device}. Build it first: bun run mobile:e2e:build`,
    );
  }
  const builtKey = field(
    parseJson(await io.readFile(EAS_JSON)),
    'build',
    'e2e',
    'env',
    'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  );
  if (builtKey !== stack.key) {
    return fail(
      io,
      `The stack's publishable key differs from the e2e profile in ${EAS_JSON}, so the app could not sign in. Set the profile's key to the one bun run db:env prints, then run bun run mobile:e2e:build.`,
    );
  }
  const setup = [
    ['reverse', `tcp:${DEVICE_PORT}`, `tcp:${stack.port}`],
    ['shell', 'settings', 'put', 'global', 'window_animation_scale', '0'],
    ['shell', 'settings', 'put', 'global', 'transition_animation_scale', '0'],
    ['shell', 'settings', 'put', 'global', 'animator_duration_scale', '0'],
    ['shell', 'settings', 'put', 'secure', 'stylus_handwriting_enabled', '0'],
  ];
  for (const args of setup) {
    const result = adb(...args);
    if (result.exitCode !== 0) {
      return fail(io, `adb ${args.join(' ')} failed.\n${result.stderr.trim()}`);
    }
  }

  const seeded = await io.seed(stack.dbUrl);
  try {
    const result = io.run(
      [
        'maestro',
        '--device',
        device,
        'test',
        FLOWS,
        '--format',
        'junit',
        '--output',
        REPORT,
        '-e',
        `PHONE=${PHONE.typed}`,
        '-e',
        `CODE=${PHONE.code}`,
        '-e',
        `COMPANY=${seeded.company}`,
        '-e',
        `OWNER_PHONE=${OWNER_PHONE.typed}`,
        '-e',
        `OWNER_CODE=${OWNER_PHONE.code}`,
        '-e',
        `OWNER_COMPANY=${seeded.ownerCompany}`,
        '-e',
        `QUOTE_PHONE=${QUOTE_PHONE.typed}`,
        '-e',
        `QUOTE_CODE=${QUOTE_PHONE.code}`,
        '-e',
        `QUOTE_COMPANY=${seeded.quoteCompany}`,
        '-e',
        `QUOTE_MIX_DESIGN=${QUOTE_MIX_DESIGN.name}`,
        '-e',
        `QUOTE_ARCHIVED_MIX_DESIGN=${QUOTE_ARCHIVED_MIX_DESIGN.name}`,
      ],
      // A hung Maestro is killed, so the seeded rows are still deleted.
      { stream: true, timeoutMs: MAESTRO_TIMEOUT_MS },
    );
    if (result.exitCode !== 0) {
      return fail(
        io,
        `Maestro flows failed. Report: ${REPORT}; screenshots and logs: the .maestro folder of your home folder`,
      );
    }
    io.out(`mobile-e2e: every flow passed. Report: ${REPORT}\n`);
    return 0;
  } finally {
    await seeded.cleanUp();
  }
}

export async function main(argv: string[], io: Io): Promise<number> {
  const [command] = argv;
  if (argv.length !== 1 || (command !== 'build' && command !== 'test')) {
    io.err(USAGE);
    return 2;
  }
  try {
    return command === 'build' ? await build(io) : await test(io);
  } catch (error) {
    return fail(io, error instanceof Error ? error.message : String(error));
  }
}

// Creates a company and an invitation per flow account as `postgres` on the
// local stack, as apps/mobile/scripts/sign-in.harness.ts and
// mix-designs.harness.ts do: a seller's for sign-in.yaml, the owner's for
// setup-wizard.yaml, and a seller's for seller-quote.yaml, whose company also
// gets an active and an archived mix design. A mix design needs no line to be
// listed, so the seed writes none. Afterwards it deletes them, the
// memberships, the auth users, the seeded mix designs, and what the owner flow
// created (materials, and mix designs with their lines, as
// mix-designs.harness.ts does). The owner flow enters no price,
// because a price row is history that even `postgres` cannot delete. It
// refuses to start when a test number already has an account or a pending
// invitation, instead of deleting rows it did not create.
export async function seedLocal(
  dbUrl: string,
  connect: (url: string) => SQL = (url) => new SQL(url),
): Promise<Seeded> {
  const sql = connect(dbUrl);
  const accounts = [
    {
      phone: PHONE.e164,
      company: COMPANY,
      name: 'Ana Maestro',
      role: 'seller',
    },
    {
      phone: OWNER_PHONE.e164,
      company: OWNER_COMPANY,
      name: 'Olga Maestro',
      role: 'owner',
    },
    {
      phone: QUOTE_PHONE.e164,
      company: QUOTE_COMPANY,
      name: 'Sara Maestro',
      role: 'seller',
      mixDesigns: QUOTE_MIX_DESIGNS,
    },
  ] as const;
  for (const { phone } of accounts) {
    const [users] = await sql`
      select count(*)::int as n from auth.users where phone = ${phone.slice(1)}`;
    const [pending] = await sql`
      select count(*)::int as n from public.invitations
      where phone_e164 = ${phone} and status = 'pending'`;
    if (users.n !== 0 || pending.n !== 0) {
      await sql.close();
      throw new Error(
        `An auth user or pending invitation for ${phone} exists on the local stack; remove it first, or run bun run db:reset.`,
      );
    }
  }
  const created: { companyId: string; phone: string }[] = [];
  // Every delete runs even when an earlier one fails, and the first error is
  // thrown after the connection closes.
  const cleanUp = async () => {
    const deletes = created.flatMap(({ companyId, phone }) => [
      () =>
        sql`delete from public.mix_design_lines where company_id = ${companyId}`,
      () => sql`delete from public.mix_designs where company_id = ${companyId}`,
      () => sql`delete from public.materials where company_id = ${companyId}`,
      () => sql`delete from public.memberships where company_id = ${companyId}`,
      () => sql`delete from public.invitations where company_id = ${companyId}`,
      () => sql`delete from auth.users where phone = ${phone.slice(1)}`,
      () => sql`delete from public.companies where id = ${companyId}`,
    ]);
    const errors: unknown[] = [];
    for (const run of deletes) {
      try {
        await run();
      } catch (error) {
        errors.push(error);
      }
    }
    await sql.close();
    if (errors.length > 0) throw errors[0];
  };
  try {
    for (const account of accounts) {
      const { phone, company: name, name: displayName, role } = account;
      const [company] = await sql`
        insert into public.companies (name) values (${name}) returning id`;
      created.push({ companyId: company.id, phone });
      await sql`
        insert into public.invitations (company_id, phone_e164, display_name, role)
        values (${company.id}, ${phone}, ${displayName}, ${role})`;
      const mixDesigns = 'mixDesigns' in account ? account.mixDesigns : [];
      for (const design of mixDesigns) {
        await sql`
          insert into public.mix_designs
            (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, archived_at)
          values (
            ${company.id}, ${design.name}, ${design.strengthKgCm2},
            ${design.slumpCm}, ${design.maxAggregateSizeMm},
            case when ${design.archived} then now() end
          )`;
      }
    }
  } catch (error) {
    await cleanUp();
    throw error;
  }
  return {
    company: COMPANY,
    ownerCompany: OWNER_COMPANY,
    quoteCompany: QUOTE_COMPANY,
    cleanUp,
  };
}

export function spawn(cmd: string[], options: RunOptions = {}): RunResult {
  let run: ReturnType<typeof Bun.spawnSync>;
  try {
    run = Bun.spawnSync(cmd, {
      cwd: options.cwd,
      // The pinned version is on purpose; Maestro's update banner is noise here.
      env: { ...process.env, MAESTRO_DISABLE_UPDATE_CHECK: 'true' },
      stdin: 'ignore',
      stdout: options.stream ? 'inherit' : 'pipe',
      stderr: options.stream ? 'inherit' : 'pipe',
      timeout: options.timeoutMs,
    });
  } catch (error) {
    // Bun throws when the command is not on PATH. A failed result lets each
    // check name the step that installs the tool.
    return {
      exitCode: 127,
      stdout: '',
      stderr: `could not start ${cmd[0] ?? ''}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  return {
    exitCode: run.exitCode ?? 1,
    stdout: run.stdout?.toString() ?? '',
    stderr: run.stderr?.toString() ?? '',
  };
}

async function download(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`downloading the APK failed (HTTP ${response.status}).`);
  }
  const file = join(mkdtempSync(join(tmpdir(), 'mobile-e2e-')), 'e2e.apk');
  await Bun.write(file, response);
  return file;
}

if (import.meta.main) {
  process.exit(
    await main(process.argv.slice(2), {
      run: spawn,
      readFile: async (path) => Bun.file(join(REPO_ROOT, path)).text(),
      download,
      discard: async (path) => {
        rmSync(dirname(path), { recursive: true, force: true });
      },
      seed: seedLocal,
      out: (s) => process.stdout.write(s),
      err: (s) => process.stderr.write(s),
    }),
  );
}
