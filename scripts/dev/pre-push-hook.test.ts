import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

// Runs .husky/pre-push with fake `bun` and `bunx` first on PATH; each fake
// prints its arguments. `bun` exits with the code the test gives it.
setDefaultTimeout(30_000);

const HOOK = resolve(import.meta.dir, '..', '..', '.husky', 'pre-push');
const scratch = mkdtempSync(join(tmpdir(), 'pre-push-hook-'));
let count = 0;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function runHook(bunExitCode: number) {
  const bin = join(scratch, `bin-${count++}`);
  mkdirSync(bin);
  for (const [name, code] of [
    ['bun', bunExitCode],
    ['bunx', 0],
  ] as const) {
    writeFileSync(
      join(bin, name),
      `#!/bin/sh\necho "${name} $*"\nexit ${code}\n`,
    );
    chmodSync(join(bin, name), 0o755);
  }
  const env: Record<string, string> = {};
  let path = '';
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key.startsWith('GIT_')) continue;
    if (key.toUpperCase() === 'PATH') path = value;
    else env[key] = value;
  }
  env.PATH = `${bin}${delimiter}${path}`;
  // Husky runs each hook with `sh -e`.
  const run = Bun.spawnSync(['sh', '-e', HOOK], {
    cwd: scratch,
    env,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: run.exitCode,
    stdout: run.stdout.toString(),
    stderr: run.stderr.toString(),
  };
}

describe('.husky/pre-push', () => {
  test('checks the CodeRabbit CLI stamp first, then runs the affected tests', () => {
    expect(runHook(0)).toEqual({
      exitCode: 0,
      stdout:
        'bun scripts/dev/review-local.ts --pre-push\nbunx turbo run test --affected\n',
      stderr: '',
    });
  });

  test('stops the push without running the tests when the check refuses', () => {
    expect(runHook(1)).toEqual({
      exitCode: 1,
      stdout: 'bun scripts/dev/review-local.ts --pre-push\n',
      stderr: '',
    });
  });
});
