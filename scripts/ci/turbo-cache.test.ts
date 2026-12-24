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
    const planned = [...tasks].filter(
      ([id]) => !id.startsWith('//') && !id.endsWith('#transit'),
    );
    expect(planned.length).toBeGreaterThan(0);
    for (const [id, { dependencies }] of planned) {
      expect(dependencies).toContain(`${id.split('#')[0]}#transit`);
    }
    for (const app of ['@cotizador/admin', '@cotizador/mobile']) {
      expect(task(`${app}#transit`).dependencies).toContain(
        '@cotizador/auth#transit',
      );
    }
  });

  test('a test that reads a file of another folder has it as an input', () => {
    expect(task('@cotizador/admin#test').inputs).toContain(
      '../mobile/src/shared/i18n/locales/es-MX.json',
    );
    for (const file of ['../../DESIGN.md', '../../.prettierrc.js']) {
      expect(task('@cotizador/design-tokens#test').inputs).toContain(file);
    }
    expect(task('//#typecheck').inputs).toContain('playwright.auth.config.ts');
    const scripts = task('//#test').inputs;
    for (const file of [
      '.github/workflows/ci.yml',
      '.husky/pre-push',
      'apps/mobile/.maestro/sign-in.yaml',
      'supabase/config.jsonc',
      'supabase/tests/database/extensions_schema.test.sql',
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
