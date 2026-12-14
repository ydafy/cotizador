// `bun run db:types` writes packages/db-types/src/database.types.ts from the local
// database, so the types match supabase/migrations/ and never a remote project.
// Run it after `bun run db:reset`. The generator prints unformatted TypeScript, so
// the output goes through the repository's Prettier first.
// `bun run db:types:check` (`--check`) compares instead of writing and exits 1
// when the committed file differs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { format, resolveConfig } from 'prettier';

export const TYPES_PATH = 'packages/db-types/src/database.types.ts';
// Local is the CLI's default target; `--local` is deprecated in CLI 3.
const GENERATE_COMMAND = [
  'supabase',
  'gen',
  'types',
  'typescript',
  '--schema',
  'public',
];
const FIX_HINT =
  'Run `supabase db reset` and `bun run db:types`, then commit the file with its migration.';

export type Mode = 'write' | 'check';

export interface TypesDeps {
  generate: () => { exitCode: number; stdout: string; stderr: string };
  format: (source: string) => Promise<string>;
  readCommitted: () => string | null;
  writeCommitted: (content: string) => void;
}

export interface Outcome {
  exitCode: 0 | 1;
  stdout: string;
  stderr: string;
}

const ok = (message: string): Outcome => ({
  exitCode: 0,
  stdout: `${message}\n`,
  stderr: '',
});
const fail = (message: string): Outcome => ({
  exitCode: 1,
  stdout: '',
  stderr: `${message}\n`,
});

function firstDifferentLine(a: string, b: string): number {
  const left = a.split('\n');
  const right = b.split('\n');
  let index = 0;
  while (index < left.length && left[index] === right[index]) index += 1;
  return index + 1;
}

export async function runDatabaseTypes(
  mode: Mode,
  deps: TypesDeps,
): Promise<Outcome> {
  let generated: ReturnType<TypesDeps['generate']>;
  try {
    generated = deps.generate();
  } catch (error) {
    // Bun.spawnSync throws instead of returning an exit code when `supabase` is
    // not on PATH.
    return fail(
      `supabase gen types failed (could not start supabase). Is the local stack running (\`bun run db:start\`)?\n${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (generated.exitCode !== 0) {
    return fail(
      `supabase gen types failed (exit ${generated.exitCode}). Is the local stack running (\`bun run db:start\`)?\n${generated.stderr.trimEnd()}`,
    );
  }
  if (!generated.stdout.includes('export type Database')) {
    return fail(
      'supabase gen types printed no `Database` type; nothing was compared or written.',
    );
  }

  const formatted = await deps.format(generated.stdout);
  if (mode === 'write') {
    deps.writeCommitted(formatted);
    return ok(`Wrote ${TYPES_PATH}.`);
  }

  const committed = deps.readCommitted()?.replaceAll('\r\n', '\n');
  if (committed === undefined) {
    return fail(`${TYPES_PATH} is missing.\n${FIX_HINT}`);
  }
  if (committed !== formatted) {
    const line = firstDifferentLine(committed, formatted);
    return fail(
      `${TYPES_PATH} does not match the local database (first difference at line ${line}).\n${FIX_HINT}`,
    );
  }
  return ok(`${TYPES_PATH} matches the local database.`);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const unknown = args.find((arg) => arg !== '--check');
  if (unknown !== undefined) {
    process.stderr.write(
      `Unknown argument: ${unknown}. Usage: database-types.ts [--check]\n`,
    );
    process.exit(1);
  }

  const root = join(import.meta.dir, '..', '..');
  const typesFile = join(root, TYPES_PATH);
  const outcome = await runDatabaseTypes(
    args.includes('--check') ? 'check' : 'write',
    {
      generate: () => {
        const run = Bun.spawnSync(GENERATE_COMMAND, { cwd: root });
        return {
          exitCode: run.exitCode,
          stdout: run.stdout.toString(),
          stderr: run.stderr.toString(),
        };
      },
      format: async (source) => {
        const config = await resolveConfig(typesFile);
        return format(source, { ...config, filepath: typesFile });
      },
      readCommitted: () => {
        try {
          return readFileSync(typesFile, 'utf8');
        } catch {
          return null;
        }
      },
      writeCommitted: (content) => writeFileSync(typesFile, content),
    },
  );
  process.stdout.write(outcome.stdout);
  process.stderr.write(outcome.stderr);
  process.exit(outcome.exitCode);
}
