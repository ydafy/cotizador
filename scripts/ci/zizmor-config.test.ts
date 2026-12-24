import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'bun:test';

const GITHUB_DIR = join(import.meta.dir, '..', '..', '.github');
const WORKFLOWS_DIR = join(GITHUB_DIR, 'workflows');

// The triggers that zizmor's dangerous-triggers rule reports.
const DANGEROUS_TRIGGERS = [
  'issue_comment',
  'pull_request_target',
  'workflow_run',
];

const workflowFiles = readdirSync(WORKFLOWS_DIR).filter((file) =>
  /\.ya?ml$/.test(file),
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The value at a path of keys in a YAML file, or undefined. */
function readYaml(path: string, ...keys: string[]): unknown {
  let value: unknown = Bun.YAML.parse(readFileSync(path, 'utf8'));
  for (const key of keys) {
    value = isRecord(value) ? value[key] : undefined;
  }
  return value;
}

function dangerousTriggers(file: string): string[] {
  const on = readYaml(join(WORKFLOWS_DIR, file), 'on');
  const triggers = isRecord(on) ? Object.keys(on) : [on].flat();
  return DANGEROUS_TRIGGERS.filter((trigger) => triggers.includes(trigger));
}

describe('zizmor', () => {
  // An exception, in the file or inline, hides every dangerous trigger of its
  // workflow, also one added later. This list is what each one accepts (#253).
  test('each dangerous-triggers exception covers only the trigger it explains', () => {
    const ignored = readYaml(
      join(GITHUB_DIR, 'zizmor.yml'),
      'rules',
      'dangerous-triggers',
      'ignore',
    );
    if (!Array.isArray(ignored)) throw new Error('zizmor.yml has no list');
    const accepted = ignored.map(String);
    expect(
      Object.fromEntries(
        accepted.map((file) => [file, dangerousTriggers(file)]),
      ),
    ).toEqual({
      'controls-guard.yml': ['pull_request_target'],
      'deploy-admin.yml': ['workflow_run'],
      'deploy-staging.yml': ['workflow_run'],
      'main-failure-alert.yml': ['workflow_run'],
    });
  });

  test('no workflow hides a dangerous trigger with an inline comment', () => {
    const inline = workflowFiles.filter((file) =>
      /zizmor:\s*ignore\[[^\]]*dangerous-triggers/.test(
        readFileSync(join(WORKFLOWS_DIR, file), 'utf8'),
      ),
    );
    expect(inline).toEqual([]);
  });

  // A name that matches no workflow watches nothing, and GitHub does not say so.
  test('main-failure-alert watches it, and every name it watches exists', () => {
    const watched = readYaml(
      join(WORKFLOWS_DIR, 'main-failure-alert.yml'),
      'on',
      'workflow_run',
      'workflows',
    );
    const names = workflowFiles.map((file) =>
      readYaml(join(WORKFLOWS_DIR, file), 'name'),
    );
    expect(watched).toContain('zizmor');
    expect(names).toEqual(expect.arrayContaining([watched].flat()));
  });
});
