// `bun run worktree:env` writes each app's local env file in this worktree (#61).
// The variable names come from the app's .env.example, so that file stays the one
// list of variables. The Supabase URL and publishable key come from this worktree's
// stack, read as `bun run db:env` reads it, because every worktree and branch has
// its own ports and keys. Every other value comes from the same file in the main
// checkout, or stays empty with a notice. None of these values is secret, but the
// command still prints only file and variable names, never a value.
// The maintainer runs it by hand: agents may not write env files.
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import {
  readLocalStack,
  runStatus,
  type Outcome,
  type StackEnv,
  type StatusRun,
} from './database-env';

const APPS = ['apps/admin', 'apps/mobile'];
const EXAMPLE = '.env.example';
const LOCAL = '.env.local';
// Each file is written next to its target first, then renamed into place.
const TEMP_SUFFIX = '.worktree-env.tmp';
const USAGE = 'Usage: bun run worktree:env [--force]';
const HEADER = [
  '# Written by bun run worktree:env from .env.example, this worktree',
  "# stack's URL and publishable key, and the main checkout's other values.",
  '# Run it again with --force after you switch branches or recreate the stack.',
];
const PHONE_NOTE =
  "note: on a physical phone, replace 127.0.0.1 in apps/mobile/.env.local with this computer's LAN address";

/** The file operations that write the targets, replaceable in tests. */
export interface FileOps {
  write: (path: string, text: string) => void;
  rename: (from: string, to: string) => void;
  remove: (path: string) => void;
}

const NODE_FILES: FileOps = {
  write: writeFileSync,
  rename: renameSync,
  remove: (path) => rmSync(path, { force: true }),
};

export interface WorktreeEnvOptions {
  /** The checkout to write into. */
  root: string;
  /** The main checkout, whose files give the values that are not Supabase's. */
  mainRoot: string;
  force: boolean;
  status: () => StatusRun;
  /** The environment that chooses the stack mode. */
  env?: StackEnv;
  files?: FileOps;
}

const fail = (message: string): Outcome => ({
  exitCode: 1,
  stdout: '',
  stderr: `${message}\n`,
});

export function parseArgs(args: string[]): { force: boolean } | string {
  let force = false;
  for (const arg of args) {
    if (arg === '--force') force = true;
    else return `Unknown argument: ${arg}. ${USAGE}`;
  }
  return { force };
}

const lines = (text: string) => text.split(/\r?\n/);

/** The variable names of an env file, in file order, without comments. */
function exampleNames(text: string): string[] {
  const names: string[] = [];
  for (const line of lines(text)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const equals = trimmed.indexOf('=');
    if (equals <= 0) continue;
    names.push(trimmed.slice(0, equals).trim());
  }
  return names;
}

/** Each NAME=value of an env file, with the value as written. */
function envValues(text: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const line of lines(text)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const equals = trimmed.indexOf('=');
    if (equals <= 0) continue;
    values.set(trimmed.slice(0, equals).trim(), trimmed.slice(equals + 1));
  }
  return values;
}

interface Plan {
  target: string;
  relative: string;
  text: string;
  notices: string[];
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export function runWorktreeEnv(options: WorktreeEnvOptions): Outcome {
  const stack = readLocalStack(options.status, options.env);
  // db:env shares these refusals; this command writes instead of printing.
  if ('exitCode' in stack)
    return {
      ...stack,
      stderr: stack.stderr.replace(
        'nothing was printed.',
        'nothing was written.',
      ),
    };

  // Check everything and read the main checkout's files before writing anything:
  // in the main checkout itself, `root` and `mainRoot` are the same folder.
  const plans: Plan[] = [];
  for (const app of APPS) {
    const examplePath = join(options.root, app, EXAMPLE);
    if (!existsSync(examplePath))
      return fail(`refused: ${app}/${EXAMPLE} not found`);
    const relative = `${app}/${LOCAL}`;
    const target = join(options.root, app, LOCAL);
    if (!options.force && existsSync(target))
      return fail(
        `refused: ${relative} already exists. Add --force to replace it.`,
      );

    const mainPath = join(options.mainRoot, app, LOCAL);
    const mainFound = existsSync(mainPath);
    const main = mainFound
      ? envValues(readFileSync(mainPath, 'utf8'))
      : new Map<string, string>();

    const names = exampleNames(readFileSync(examplePath, 'utf8'));
    // --force replaces the whole file: name what it loses, never a value.
    const dropped = existsSync(target)
      ? [...envValues(readFileSync(target, 'utf8')).keys()].filter(
          (name) => !names.includes(name),
        )
      : [];
    const empty: string[] = [];
    const body = names.map((name) => {
      if (name.endsWith('SUPABASE_URL')) return `${name}=${stack.url}`;
      if (name.endsWith('SUPABASE_PUBLISHABLE_KEY'))
        return `${name}=${stack.key}`;
      const value = main.get(name) ?? '';
      if (value === '') empty.push(name);
      return `${name}=${value}`;
    });

    const reason = mainFound
      ? `not in the main checkout's ${relative}`
      : `the main checkout has no ${relative}`;
    const notices: string[] = [];
    if (dropped.length > 0)
      notices.push(
        `dropped from ${relative}: ${dropped.join(', ')} (not in ${app}/${EXAMPLE})`,
      );
    if (empty.length > 0)
      notices.push(
        `left empty in ${relative}: ${empty.join(', ')} (${reason})`,
      );
    plans.push({
      target,
      relative,
      text: [...HEADER, ...body, ''].join('\n'),
      notices,
    });
  }

  // Write every file next to its target before replacing any target, so a
  // failed write changes nothing.
  const files = options.files ?? NODE_FILES;
  const removeTemps = (from: Plan[]) => {
    for (const plan of from) {
      try {
        files.remove(plan.target + TEMP_SUFFIX);
      } catch {
        // A temporary file that cannot be removed does not change the target.
      }
    }
  };
  for (const plan of plans) {
    try {
      files.write(plan.target + TEMP_SUFFIX, plan.text);
    } catch (error) {
      removeTemps(plans);
      return fail(
        `failed to write ${plan.relative}: ${messageOf(error)}. No file was changed.`,
      );
    }
  }
  const replaced: string[] = [];
  for (const [index, plan] of plans.entries()) {
    try {
      files.rename(plan.target + TEMP_SUFFIX, plan.target);
    } catch (error) {
      removeTemps(plans.slice(index));
      return fail(
        `failed to replace ${plan.relative}: ${messageOf(error)}. Already replaced: ${replaced.join(', ') || 'none'}. Run it again with --force.`,
      );
    }
    replaced.push(plan.relative);
  }

  const out: string[] = [];
  for (const plan of plans) out.push(`wrote ${plan.relative}`, ...plan.notices);
  out.push(PHONE_NOTE);
  return { exitCode: 0, stdout: `${out.join('\n')}\n`, stderr: '' };
}

/** The main checkout is the first worktree that git lists. */
function findMainRoot(root: string): string | null {
  const run = Bun.spawnSync(['git', 'worktree', 'list', '--porcelain'], {
    cwd: root,
  });
  if (run.exitCode !== 0) return null;
  const first = lines(run.stdout.toString()).find((line) =>
    line.startsWith('worktree '),
  );
  return first ? first.slice('worktree '.length) : null;
}

if (import.meta.main) {
  const parsed = parseArgs(process.argv.slice(2));
  if (typeof parsed === 'string') {
    process.stderr.write(`${parsed}\n`);
    process.exit(1);
  }
  const root = join(import.meta.dir, '..', '..');
  const mainRoot = findMainRoot(root);
  if (mainRoot === null) {
    process.stderr.write(
      'git worktree list failed, so the main checkout is unknown.\n',
    );
    process.exit(1);
  }
  const outcome = runWorktreeEnv({
    root,
    mainRoot,
    force: parsed.force,
    status: () => runStatus(root),
    env: process.env,
  });
  process.stdout.write(outcome.stdout);
  process.stderr.write(outcome.stderr);
  process.exit(outcome.exitCode);
}
