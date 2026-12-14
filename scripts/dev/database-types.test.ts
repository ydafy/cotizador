import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';

import { runDatabaseTypes, TYPES_PATH } from './database-types';
import type { TypesDeps } from './database-types';

const GENERATED = 'export type Database = { public: {} }\n';
const FIX_HINT =
  'Run `supabase db reset` and `bun run db:types`, then commit the file with its migration.';

interface Fake {
  deps: TypesDeps;
  written: string[];
}

function fake(options: {
  exitCode?: number;
  stdout?: string;
  committed?: string | null;
}): Fake {
  const written: string[] = [];
  return {
    written,
    deps: {
      generate: () => ({
        exitCode: options.exitCode ?? 0,
        stdout: options.stdout ?? GENERATED,
        stderr: options.exitCode ? 'connection refused' : '',
      }),
      // Stands in for Prettier: the result must be what gets compared and written.
      format: async (source) => `${source}// formatted\n`,
      readCommitted: () =>
        options.committed === undefined ? null : options.committed,
      writeCommitted: (content) => {
        written.push(content);
      },
    },
  };
}

const FORMATTED = `${GENERATED}// formatted\n`;

describe('check mode', () => {
  test('passes when the committed file matches the fresh generation', async () => {
    const { deps, written } = fake({ committed: FORMATTED });
    expect(await runDatabaseTypes('check', deps)).toEqual({
      exitCode: 0,
      stdout: `${TYPES_PATH} matches the local database.\n`,
      stderr: '',
    });
    expect(written).toEqual([]);
  });

  test('ignores CRLF line endings in the committed file', async () => {
    const { deps } = fake({ committed: FORMATTED.replaceAll('\n', '\r\n') });
    expect((await runDatabaseTypes('check', deps)).exitCode).toBe(0);
  });

  test('fails with the first different line when the file differs', async () => {
    const { deps, written } = fake({
      committed: 'export type Database = { old: {} }\n// formatted\n',
    });
    expect(await runDatabaseTypes('check', deps)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `${TYPES_PATH} does not match the local database (first difference at line 1).\n${FIX_HINT}\n`,
    });
    expect(written).toEqual([]);
  });

  test('fails when the committed file is missing', async () => {
    const { deps, written } = fake({ committed: null });
    expect(await runDatabaseTypes('check', deps)).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `${TYPES_PATH} is missing.\n${FIX_HINT}\n`,
    });
    expect(written).toEqual([]);
  });
});

describe('write mode', () => {
  test('writes the formatted generation', async () => {
    const { deps, written } = fake({ committed: 'stale' });
    expect(await runDatabaseTypes('write', deps)).toEqual({
      exitCode: 0,
      stdout: `Wrote ${TYPES_PATH}.\n`,
      stderr: '',
    });
    expect(written).toEqual([FORMATTED]);
  });
});

describe('generation failures, in both modes', () => {
  test.each(['write', 'check'] as const)(
    '%p: the generator exits non-zero',
    async (mode) => {
      const { deps, written } = fake({ exitCode: 1, committed: FORMATTED });
      expect(await runDatabaseTypes(mode, deps)).toEqual({
        exitCode: 1,
        stdout: '',
        stderr:
          'supabase gen types failed (exit 1). Is the local stack running (`bun run db:start`)?\nconnection refused\n',
      });
      expect(written).toEqual([]);
    },
  );

  // Bun.spawnSync throws instead of returning an exit code when `supabase` is not
  // on PATH.
  test.each(['write', 'check'] as const)(
    '%p: the generator cannot start',
    async (mode) => {
      const { deps, written } = fake({ committed: FORMATTED });
      deps.generate = () => {
        throw new Error('Executable not found in $PATH: "supabase"');
      };
      expect(await runDatabaseTypes(mode, deps)).toEqual({
        exitCode: 1,
        stdout: '',
        stderr:
          'supabase gen types failed (could not start supabase). Is the local stack running (`bun run db:start`)?\nExecutable not found in $PATH: "supabase"\n',
      });
      expect(written).toEqual([]);
    },
  );

  test.each(['write', 'check'] as const)(
    '%p: the generator prints no Database type',
    async (mode) => {
      const { deps, written } = fake({ stdout: '', committed: FORMATTED });
      expect(await runDatabaseTypes(mode, deps)).toEqual({
        exitCode: 1,
        stdout: '',
        stderr:
          'supabase gen types printed no `Database` type; nothing was compared or written.\n',
      });
      expect(written).toEqual([]);
    },
  );
});

describe('command line', () => {
  // An unknown flag must not fall back to writing: in CI it would pass without checking.
  test('rejects an unknown argument before generating', () => {
    const result = Bun.spawnSync([
      'bun',
      join(import.meta.dir, 'database-types.ts'),
      '--chek',
    ]);
    expect({
      exitCode: result.exitCode,
      stdout: result.stdout.toString(),
      stderr: result.stderr.toString(),
    }).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: 'Unknown argument: --chek. Usage: database-types.ts [--check]\n',
    });
  });
});
