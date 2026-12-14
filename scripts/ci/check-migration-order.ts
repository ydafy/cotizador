// Fails when a pull request adds a migration whose timestamp is not newer than
// every migration on the base branch (odd/tasks/setup.md, S9). Supabase applies
// migrations in timestamp order and skips none on a remote: an older timestamp
// merged after a newer one is either never applied or applied out of order.
// CI runs `bun scripts/ci/check-migration-order.ts --base HEAD^1` on the pull
// request's merge commit, whose first parent is the base branch as it is now.
// Exits 1 with one line per migration on stderr, 2 on a usage or git error.

const DIR = 'supabase/migrations';
const MIGRATION = /^supabase\/migrations\/[^/]+\.sql$/;
const TIMESTAMP = /^(\d{14})_/;
const USAGE =
  'migration-order: usage: bun scripts/ci/check-migration-order.ts --base <commit>';

interface Outcome {
  exitCode: 0 | 1 | 2;
  stdout: string[];
  stderr: string[];
}

class GitSpawnError extends Error {}

/**
 * The migration paths git prints, or git's error message. Paths come unquoted
 * and NUL-separated, so a non-ASCII or newline in a name reaches the check as is.
 * Throws GitSpawnError when git cannot be started.
 */
function gitMigrations(
  args: string[],
): { paths: string[] } | { error: string } {
  let result;
  try {
    result = Bun.spawnSync(['git', '-c', 'core.quotePath=false', ...args], {
      stdout: 'pipe',
      stderr: 'pipe',
    });
  } catch (error) {
    throw new GitSpawnError(
      error instanceof Error ? error.message : String(error),
    );
  }
  if (result.exitCode !== 0) return { error: result.stderr.toString().trim() };
  return {
    paths: result.stdout
      .toString()
      .split('\0')
      .filter((path) => MIGRATION.test(path)),
  };
}

const timestampOf = (path: string) =>
  TIMESTAMP.exec(path.slice(DIR.length + 1))?.[1];

const plural = (count: number) =>
  `${count} new migration${count === 1 ? '' : 's'}`;

export function checkOrder(base: string[], added: string[]): Outcome {
  if (added.length === 0)
    return {
      exitCode: 0,
      stdout: ['migration-order: no new migrations.'],
      stderr: [],
    };
  const newest = base
    .map(timestampOf)
    .filter((stamp) => stamp !== undefined)
    .toSorted()
    .at(-1);
  const errors = added.toSorted().flatMap((path) => {
    const stamp = timestampOf(path);
    if (stamp === undefined)
      return [
        `migration-order: ${path} does not start with a 14-digit timestamp and an underscore.`,
      ];
    if (newest !== undefined && stamp <= newest)
      return [
        `migration-order: ${path} has timestamp ${stamp}, not newer than ${newest}, the newest migration on the base branch. ` +
          'Rename it with a newer timestamp (`supabase migration new` writes one).',
      ];
    return [];
  });
  if (errors.length > 0) return { exitCode: 1, stdout: [], stderr: errors };
  return {
    exitCode: 0,
    stdout: [
      newest === undefined
        ? `migration-order: ${plural(added.length)}, none on the base branch.`
        : `migration-order: ${plural(added.length)} ${added.length === 1 ? 'is' : 'are'} newer than ${newest}.`,
    ],
    stderr: [],
  };
}

function main(args: string[]): Outcome {
  const [flag, base, ...rest] = args;
  if (flag !== '--base' || base === undefined || rest.length > 0)
    return { exitCode: 2, stdout: [], stderr: [USAGE] };
  try {
    return compare(base);
  } catch (error) {
    if (!(error instanceof GitSpawnError)) throw error;
    return {
      exitCode: 2,
      stdout: [],
      stderr: [`migration-order: could not start git: ${error.message}`],
    };
  }
}

function compare(base: string): Outcome {
  const onBase = gitMigrations([
    'ls-tree',
    '-z',
    '--name-only',
    base,
    '--',
    `${DIR}/`,
  ]);
  if ('error' in onBase)
    return {
      exitCode: 2,
      stdout: [],
      stderr: [
        `migration-order: git could not read the base commit ${base}: ${onBase.error}`,
      ],
    };
  // --no-renames lists a migration that git would pair with a deleted file as added.
  const added = gitMigrations([
    'diff',
    '-z',
    '--name-only',
    '--diff-filter=A',
    '--no-renames',
    base,
    'HEAD',
    '--',
    DIR,
  ]);
  if ('error' in added)
    return {
      exitCode: 2,
      stdout: [],
      stderr: [`migration-order: git diff failed: ${added.error}`],
    };
  return checkOrder(onBase.paths, added.paths);
}

if (import.meta.main) {
  const outcome = main(process.argv.slice(2));
  for (const line of outcome.stdout) console.log(line);
  for (const line of outcome.stderr) console.error(line);
  process.exit(outcome.exitCode);
}
