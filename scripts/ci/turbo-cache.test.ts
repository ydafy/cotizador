import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { beforeAll, describe, expect, test } from 'bun:test';

const ROOT = join(import.meta.dir, '..', '..');

interface Task {
  dependencies: string[];
  inputs: string[];
  cached: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The tasks of `turbo run --dry=json`, by id. */
const readPlan = (json: string): Map<string, Task> => {
  const plan: unknown = JSON.parse(json);
  const tasks = new Map<string, Task>();
  if (!isRecord(plan) || !Array.isArray(plan.tasks)) {
    throw new Error('turbo printed no plan');
  }
  for (const task of plan.tasks as unknown[]) {
    if (
      !isRecord(task) ||
      !isRecord(task.inputs) ||
      !isRecord(task.resolvedTaskDefinition) ||
      !Array.isArray(task.dependencies)
    ) {
      throw new Error('turbo planned a task this test cannot read');
    }
    tasks.set(String(task.taskId), {
      dependencies: task.dependencies.map(String),
      inputs: Object.keys(task.inputs),
      cached: task.resolvedTaskDefinition.cache !== false,
    });
  }
  return tasks;
};

// A task replays its last result while its hash stays the same, so a file it
// reads must be in the hash or a broken change passes `bun run check` (#233).
describe('turbo reruns a task when what it reads changes', () => {
  let tasks = new Map<string, Task>();
  const task = (id: string): Task => {
    const found = tasks.get(id);
    if (!found) {
      throw new Error(`turbo plans no task ${id}`);
    }
    return found;
  };

  beforeAll(() => {
    const run = spawnSync(
      process.execPath,
      ['x', 'turbo', 'run', 'lint', 'typecheck', 'test', '--dry=json'],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    if (run.status !== 0) {
      throw new Error(run.stderr);
    }
    tasks = readPlan(run.stdout);
  }, 60_000);

  test('a change in a package reaches the workspaces that use it', () => {
    for (const app of ['@cotizador/admin', '@cotizador/mobile']) {
      for (const name of ['lint', 'typecheck', 'test']) {
        expect(task(`${app}#${name}`).dependencies).toContain(`${app}#transit`);
      }
      expect(task(`${app}#transit`).dependencies).toContain(
        '@cotizador/auth#transit',
      );
    }
  });

  test('a test that reads a file of another folder has it as an input', () => {
    expect(task('@cotizador/admin#test').inputs).toContain(
      '../mobile/src/shared/i18n/locales/es-MX.json',
    );
    expect(task('@cotizador/design-tokens#test').inputs).toContain(
      '../../DESIGN.md',
    );
    const scripts = task('//#test').inputs;
    for (const file of [
      '.github/workflows/ci.yml',
      '.husky/pre-push',
      'apps/mobile/.maestro/sign-in.yaml',
      'supabase/config.jsonc',
      'turbo.json',
    ]) {
      expect(scripts).toContain(file);
    }
  });

  // They read paths all over the repository and take under a second.
  test('the repository guards run every time', () => {
    expect(task('//#test:guards').cached).toBe(false);
    expect(task('//#test').dependencies).toContain('//#test:guards');
  });
});
