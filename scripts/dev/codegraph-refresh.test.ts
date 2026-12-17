import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

// Runs scripts/dev/codegraph-refresh.sh and the Husky hooks that call it in a
// scratch repository, with a fake `codegraph` first on PATH that logs its
// arguments. Spawning git and sh is slow on a loaded Windows machine.
setDefaultTimeout(30_000);

const REPO_ROOT = resolve(import.meta.dir, '..', '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'dev', 'codegraph-refresh.sh');
const HUSKY = join(REPO_ROOT, '.husky');
const scratch = mkdtempSync(join(tmpdir(), 'codegraph-refresh-'));
let count = 0;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// The caller's environment without GIT_* variables: a hook of a linked
// worktree exports GIT_DIR, and a git command that inherits it would act on
// this repository instead of the scratch one.
function baseEnv(): { env: Record<string, string>; path: string } {
  const env: Record<string, string> = {};
  let path = '';
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key.startsWith('GIT_')) continue;
    if (key.toUpperCase() === 'PATH') path = value;
    else env[key] = value;
  }
  return { env, path };
}

function pathWithoutCodegraph(path: string): string {
  return path
    .split(delimiter)
    .filter(
      (dir) =>
        dir &&
        !['codegraph', 'codegraph.cmd', 'codegraph.exe'].some((name) =>
          existsSync(join(dir, name)),
        ),
    )
    .join(delimiter);
}

function setup(options: { codegraph: boolean }) {
  const dir = join(scratch, `case-${count++}`);
  const repo = join(dir, 'repo');
  mkdirSync(repo, { recursive: true });
  const { env, path } = baseEnv();
  Bun.spawnSync(['git', 'init', '-q'], { cwd: repo, env });
  const toplevel = Bun.spawnSync(['git', 'rev-parse', '--show-toplevel'], {
    cwd: repo,
    env,
  })
    .stdout.toString()
    .trim();

  const log = join(dir, 'calls.log');
  let searchPath = pathWithoutCodegraph(path);
  if (options.codegraph) {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(
      join(bin, 'codegraph'),
      '#!/bin/sh\necho "$*" >> "$CODEGRAPH_FAKE_LOG"\n',
    );
    chmodSync(join(bin, 'codegraph'), 0o755);
    searchPath = `${bin}${delimiter}${searchPath}`;
  }
  env.PATH = searchPath;
  env.CODEGRAPH_FAKE_LOG = log;
  return { repo, toplevel, env, log };
}

function run(args: string[], cwd: string, env: Record<string, string>) {
  // Husky runs each hook with `sh -e`.
  const result = Bun.spawnSync(['sh', '-e', ...args], {
    cwd,
    env,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

// The fake runs in the background, so wait for its log line.
async function calls(log: string, waitMs: number): Promise<string[]> {
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline && !existsSync(log)) await Bun.sleep(50);
  if (!existsSync(log)) return [];
  await Bun.sleep(100);
  return readFileSync(log, 'utf8').split('\n').filter(Boolean);
}

describe('scripts/dev/codegraph-refresh.sh', () => {
  test('builds the index in the background when the worktree has none', async () => {
    const { repo, toplevel, env, log } = setup({ codegraph: true });

    expect(run([SCRIPT], repo, env)).toEqual({
      exitCode: 0,
      stdout: '',
      stderr: '',
    });
    expect(await calls(log, 5_000)).toEqual([`init -y ${toplevel}`]);
  });

  test('does nothing and stays silent when the worktree has an index', async () => {
    const { repo, env, log } = setup({ codegraph: true });
    mkdirSync(join(repo, '.codegraph'));
    writeFileSync(join(repo, '.codegraph', 'codegraph.db'), '');

    expect(run([SCRIPT], repo, env)).toEqual({
      exitCode: 0,
      stdout: '',
      stderr: '',
    });
    expect(await calls(log, 1_000)).toEqual([]);
  });

  test('builds the index when .codegraph exists without its database', async () => {
    const { repo, toplevel, env, log } = setup({ codegraph: true });
    mkdirSync(join(repo, '.codegraph'));

    run([SCRIPT], repo, env);

    expect(await calls(log, 5_000)).toEqual([`init -y ${toplevel}`]);
  });

  test('does nothing and stays silent when codegraph is not installed', () => {
    const { repo, env } = setup({ codegraph: false });

    expect(run([SCRIPT], repo, env)).toEqual({
      exitCode: 0,
      stdout: '',
      stderr: '',
    });
    expect(existsSync(join(repo, '.codegraph'))).toBe(false);
  });
});

describe('Git hooks build the CodeGraph index', () => {
  test.each([
    ['post-checkout', ['aaa', 'bbb', '1']],
    ['post-merge', ['0']],
    ['post-commit', []],
    ['post-rewrite', ['rebase']],
  ])('%s builds a missing index', async (hook, args) => {
    const { repo, toplevel, env, log } = setup({ codegraph: true });

    expect(run([join(HUSKY, hook), ...args], repo, env)).toEqual({
      exitCode: 0,
      stdout: '',
      stderr: '',
    });
    expect(await calls(log, 5_000)).toEqual([`init -y ${toplevel}`]);
  });

  test('post-checkout skips file checkouts', async () => {
    const { repo, env, log } = setup({ codegraph: true });

    expect(
      run([join(HUSKY, 'post-checkout'), 'aaa', 'aaa', '0'], repo, env),
    ).toEqual({ exitCode: 0, stdout: '', stderr: '' });
    expect(await calls(log, 1_000)).toEqual([]);
  });

  test('a hook stays silent when codegraph is not installed', () => {
    const { repo, env } = setup({ codegraph: false });

    expect(run([join(HUSKY, 'post-commit')], repo, env)).toEqual({
      exitCode: 0,
      stdout: '',
      stderr: '',
    });
  });
});
