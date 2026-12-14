import { afterAll, describe, expect, test } from 'bun:test';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(import.meta.dir, 'run-harnesses.ts');
const scratch = mkdtempSync(join(tmpdir(), 'run-harnesses-'));
let dirCount = 0;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// A folder of harnesses; each one appends its name to run.log, then exits with its code.
function folder(harnesses: Record<string, number>, extra: string[] = []) {
  const dir = join(scratch, `case-${dirCount++}`);
  mkdirSync(dir);
  const log = join(dir, 'run.log').replaceAll('\\', '/');
  for (const [name, code] of Object.entries(harnesses)) {
    writeFileSync(
      join(dir, name),
      `import { appendFileSync } from 'node:fs';\nappendFileSync('${log}', '${name}\\n');\nprocess.exit(${code});\n`,
    );
  }
  for (const name of extra) writeFileSync(join(dir, name), 'throw 1;\n');
  return dir;
}

function run(dir: string) {
  const result = Bun.spawnSync(['bun', SCRIPT, dir]);
  let log = '';
  try {
    log = readFileSync(join(dir, 'run.log'), 'utf8');
  } catch {
    // No harness ran.
  }
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
    ran: log.split('\n').filter(Boolean),
  };
}

describe('run-harnesses', () => {
  test('exits 0 when there is no harness', () => {
    const dir = folder({}, ['README.md', 'helper.ts']);
    expect(run(dir)).toEqual({
      exitCode: 0,
      stdout: 'No harnesses to run.\n',
      stderr: '',
      ran: [],
    });
  });

  test('runs every harness in name order and exits 0 when all pass', () => {
    const dir = folder(
      { 'b-quote.harness.ts': 0, 'a-approval.harness.ts': 0 },
      ['run-harnesses.test.ts'],
    );
    expect(run(dir)).toEqual({
      exitCode: 0,
      stdout:
        'Harness a-approval.harness.ts passed.\nHarness b-quote.harness.ts passed.\n',
      stderr: '',
      ran: ['a-approval.harness.ts', 'b-quote.harness.ts'],
    });
  });

  test('stops at the first failing harness and exits 1', () => {
    const dir = folder({
      'a.harness.ts': 0,
      'b.harness.ts': 3,
      'c.harness.ts': 0,
    });
    expect(run(dir)).toEqual({
      exitCode: 1,
      stdout: 'Harness a.harness.ts passed.\n',
      stderr: 'Harness b.harness.ts failed (exit 3).\n',
      ran: ['a.harness.ts', 'b.harness.ts'],
    });
  });
});
