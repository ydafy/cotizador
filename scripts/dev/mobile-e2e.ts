// Maestro end-to-end tests of the mobile app (odd/tasks/mobile-e2e-maestro.md).
//
// `bun run mobile:e2e:build` builds the e2e variant (APP_VARIANT=e2e, see
// apps/mobile/app.config.ts) as a release APK, with the JavaScript bundled in,
// for the emulator's ABI, and installs it on the running emulator. The app
// calls http://127.0.0.1:54321, and `adb reverse` forwards that port to the
// running stack's own port, so one build serves every worktree and branch. The
// publishable key comes from `supabase status` (the CLI's local keys are the
// same on every machine) and reaches the build as an environment variable,
// never through an env file, which agents may not write. Rebuild after a change
// to the app. On Windows the Android native build fails past 260 characters per
// path, so the command refuses a repository path longer than 32.
//
// `bun run test:mobile-e2e` checks the tools, then forwards the stack's port to
// the emulator with `adb reverse`, turns
// off animations and stylus handwriting (its dialog hides the screen), seeds
// the flow's company and invitation, runs every flow in apps/mobile/.maestro
// with a JUnit report, and deletes the seeded rows whether the flows passed or
// not. It prints no key.
import { SQL } from 'bun';
import { join } from 'node:path';

import {
  readLocalStack,
  STATUS_COMMAND,
  type LocalStack,
} from './database-env';

export interface Options {
  repoRoot: string;
  platform: string;
}

export const MAESTRO_VERSION = '2.13.0';
export const APP_ID = 'mx.cotizador.app.e2e';
const FLOWS = 'apps/mobile/.maestro';
const REPORT = `${FLOWS}/report.xml`;
// A test number of supabase/config.jsonc (auth.sms.test_otp), typed as a user
// types it, and its fixed code.
const PHONE = { typed: '5500000001', e164: '+525500000001', code: '111111' };
const COMPANY = 'Maestro e2e';
const STATUS_TIMEOUT_MS = 60_000;
/** The port the e2e build calls on the emulator; adb reverse forwards it. */
const DEVICE_PORT = '54321';
// The longest native build path is the repository path plus 228 characters
// (CMake inside Bun's node_modules/.bun store), and ninja stops at 260.
const MAX_WINDOWS_ROOT = 32;
const MOBILE_PACKAGE = 'apps/mobile/package.json';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export const USAGE = 'usage: bun scripts/dev/mobile-e2e.ts build|test\n';

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  env?: Record<string, string>;
  /** Show the command's output as it runs instead of capturing it. */
  stream?: boolean;
  timeoutMs?: number;
  cwd?: string;
}

export interface Seeded {
  company: string;
  cleanUp: () => Promise<void>;
}

export interface Io {
  run: (cmd: string[], options?: RunOptions) => RunResult;
  seed: (dbUrl: string) => Promise<Seeded>;
  /** Saves a file and returns what puts it back. */
  keepFile: (path: string) => Promise<() => Promise<void>>;
  out: (s: string) => void;
  err: (s: string) => void;
}

/** The build environment of the e2e variant: the fixed local URL and the publishable key only. */
export function buildEnv(key: string, abi: string): Record<string, string> {
  return {
    APP_VARIANT: 'e2e',
    EXPO_PUBLIC_APP_ENV: 'local',
    EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DEVICE_PORT}`,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    // Only the emulator's ABI: a quarter of the native build.
    ORG_GRADLE_PROJECT_reactNativeArchitectures: abi,
    // The release build would upload source maps to Sentry otherwise.
    SENTRY_DISABLE_AUTO_UPLOAD: 'true',
  };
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

function parseJson(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null
      ? Object.fromEntries(Object.entries(value))
      : {};
  } catch {
    return {};
  }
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
  const dbUrl = parseJson(status?.stdout ?? '')['DB_URL'];
  if (typeof dbUrl !== 'string' || !isLocal(dbUrl)) {
    return 'supabase status printed no local DB_URL. Is the stack fully started?';
  }
  return { ...stack, dbUrl, port: new URL(stack.url).port };
}

function oneEmulator(io: Io): string {
  const serials = emulators(io.run(['adb', 'devices']).stdout);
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

async function build(io: Io, options: Options): Promise<number> {
  const root = options.repoRoot;
  if (options.platform === 'win32' && root.length > MAX_WINDOWS_ROOT) {
    return fail(
      io,
      `The repository path ${root} has ${root.length} characters; the Android native build on Windows needs at most ${MAX_WINDOWS_ROOT}. Build from a worktree with a short path, such as: git worktree add C:\\dev\\e2e <branch> (docs/mobile-e2e.md).`,
    );
  }
  const device = oneEmulator(io);
  const abi = io
    .run(['adb', '-s', device, 'shell', 'getprop', 'ro.product.cpu.abi'])
    .stdout.trim();
  if (abi === '') {
    return fail(io, `adb could not read the ABI of ${device}.`);
  }
  const stack = readStack(io);
  if (typeof stack === 'string') return fail(io, stack);
  const env = buildEnv(stack.key, abi);
  const cwd = join(root, 'apps', 'mobile');
  const steps = [
    [
      'bunx',
      'expo',
      'prebuild',
      '--platform',
      'android',
      '--clean',
      '--no-install',
    ],
    [
      'bunx',
      'expo',
      'run:android',
      '--variant',
      'release',
      '--no-bundler',
      '--device',
      device,
    ],
  ];
  // Prebuild rewrites the android and ios scripts of the app's package.json.
  const restore = await io.keepFile(MOBILE_PACKAGE);
  try {
    for (const step of steps) {
      const result = io.run(step, { env, stream: true, cwd });
      if (result.exitCode !== 0) {
        return fail(io, `${step.join(' ')} failed (exit ${result.exitCode}).`);
      }
    }
  } finally {
    await restore();
  }
  io.out(`mobile-e2e: installed ${APP_ID} on ${device} (${abi})\n`);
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
  if (!installed.stdout.split(/\r?\n/).includes(`package:${APP_ID}`)) {
    return fail(
      io,
      `${APP_ID} is not installed on ${device}. Build it first: bun run mobile:e2e:build`,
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
      ],
      { stream: true },
    );
    if (result.exitCode !== 0) {
      return fail(
        io,
        `Maestro flows failed. Report: ${REPORT}; screenshots and logs: ~/.maestro/tests`,
      );
    }
    io.out(`mobile-e2e: every flow passed. Report: ${REPORT}\n`);
    return 0;
  } finally {
    await seeded.cleanUp();
  }
}

export async function main(
  argv: string[],
  io: Io,
  options: Partial<Options> = {},
): Promise<number> {
  const [command] = argv;
  if (argv.length !== 1 || (command !== 'build' && command !== 'test')) {
    io.err(USAGE);
    return 2;
  }
  try {
    return command === 'build'
      ? await build(io, {
          repoRoot: options.repoRoot ?? join(import.meta.dir, '..', '..'),
          platform: options.platform ?? process.platform,
        })
      : await test(io);
  } catch (error) {
    return fail(io, error instanceof Error ? error.message : String(error));
  }
}

// Creates the flow's company and the seller's invitation as `postgres` on the
// local stack, as apps/mobile/scripts/sign-in.harness.ts does, and deletes
// them, the membership and the auth user afterwards. It refuses to start when
// the test number already has an account or a pending invitation, instead of
// deleting rows it did not create.
async function seedLocal(dbUrl: string): Promise<Seeded> {
  const sql = new SQL(dbUrl);
  const phone = PHONE.e164;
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
  const [company] = await sql`
    insert into public.companies (name) values (${COMPANY}) returning id`;
  const companyId: string = company.id;
  await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${companyId}, ${phone}, 'Ana Maestro', 'seller')`;
  return {
    company: COMPANY,
    cleanUp: async () => {
      try {
        await sql`delete from public.memberships where company_id = ${companyId}`;
        await sql`delete from public.invitations where company_id = ${companyId}`;
        await sql`delete from auth.users where phone = ${phone.slice(1)}`;
        await sql`delete from public.companies where id = ${companyId}`;
      } finally {
        await sql.close();
      }
    },
  };
}

function spawn(cmd: string[], options: RunOptions = {}): RunResult {
  const run = Bun.spawnSync(cmd, {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    stdin: 'ignore',
    stdout: options.stream ? 'inherit' : 'pipe',
    stderr: options.stream ? 'inherit' : 'pipe',
    timeout: options.timeoutMs,
  });
  return {
    exitCode: run.exitCode ?? 1,
    stdout: run.stdout?.toString() ?? '',
    stderr: run.stderr?.toString() ?? '',
  };
}

if (import.meta.main) {
  process.exit(
    await main(process.argv.slice(2), {
      run: spawn,
      seed: seedLocal,
      keepFile: async (path) => {
        const file = join(import.meta.dir, '..', '..', path);
        const saved = await Bun.file(file).text();
        return async () => {
          await Bun.write(file, saved);
        };
      },
      out: (s) => process.stdout.write(s),
      err: (s) => process.stderr.write(s),
    }),
  );
}
