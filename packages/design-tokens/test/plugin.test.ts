// The TS theme plugin must fail loudly, or follow tokens.json, whenever its
// output could silently differ from the CSS that plugin-css writes.
// Each case builds a changed copy of tokens.json through TOKENS_SOURCE.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const packageDir = join(import.meta.dir, '..');
const scratch = mkdtempSync(join(tmpdir(), 'design-tokens-plugin-'));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Json = Record<string, unknown>;

function isJson(value: unknown): value is Json {
  return typeof value === 'object' && value !== null;
}

/** Walks object keys and array indexes, failing on a missing step. */
function at(value: unknown, ...path: (string | number)[]): Json {
  let current = value;
  for (const step of path) {
    if (!isJson(current))
      throw new Error(`tokens.json has no ${path.join('.')}`);
    current = current[step];
  }
  if (!isJson(current)) throw new Error(`tokens.json has no ${path.join('.')}`);
  return current;
}

function tokens(): Json {
  return at(JSON.parse(readFileSync(join(packageDir, 'tokens.json'), 'utf8')));
}

const BASE = ['resolutionOrder', 0, 'sources', 0];
const LIGHT_ACCENT = [
  'resolutionOrder',
  1,
  'contexts',
  'light',
  0,
  'color',
  'accent',
  '$value',
];

function build(name: string, source: Json) {
  const dir = join(scratch, name);
  const sourcePath = join(scratch, `${name}.json`);
  writeFileSync(sourcePath, JSON.stringify(source));
  const result = Bun.spawnSync([process.execPath, 'x', 'tz', 'build'], {
    cwd: packageDir,
    env: { ...process.env, TOKENS_SOURCE: sourcePath, TOKENS_OUT_DIR: dir },
  });
  return {
    exitCode: result.exitCode,
    output: result.stdout.toString() + result.stderr.toString(),
    dir,
  };
}

test('a hex that disagrees with its components fails the build', () => {
  const source = tokens();
  at(source, ...LIGHT_ACCENT).hex = '#FF0000';
  const result = build('hex-mismatch', source);
  expect(result.exitCode).not.toBe(0);
  expect(result.output).toContain('color.accent');
  expect(result.output).toContain('components');
}, 60_000);

test('a translucent color fails the build', () => {
  const source = tokens();
  at(source, ...LIGHT_ACCENT).alpha = 0.5;
  const result = build('alpha', source);
  expect(result.exitCode).not.toBe(0);
  expect(result.output).toContain('color.accent');
  expect(result.output).toContain('alpha');
}, 60_000);

test('an em dimension outside typography fails the build and names it', () => {
  const source = tokens();
  at(source, ...BASE, 'space', 'xs').$value = { value: 0.25, unit: 'em' };
  const result = build('em-space', source);
  expect(result.exitCode).not.toBe(0);
  expect(result.output).toContain('space.xs');
}, 60_000);

test('a new base group reaches the TS theme', () => {
  const source = tokens();
  at(source, ...BASE).radius = {
    $type: 'dimension',
    none: { $value: { value: 0, unit: 'px' } },
  };
  const result = build('new-group', source);
  expect(result.exitCode).toBe(0);
  expect(readFileSync(join(result.dir, 'tokens.ts'), 'utf8')).toContain(
    'export const radius = {',
  );
}, 60_000);

test('the desktop groups reach the CSS but not the TS theme', () => {
  const source = tokens();
  for (const name of ['breakpoint', 'layout']) {
    at(source, ...BASE)[name] = {
      $type: 'dimension',
      probe: { $value: { value: 1, unit: 'px' } },
    };
  }
  const result = build('desktop-groups', source);
  expect(result.exitCode).toBe(0);
  const ts = readFileSync(join(result.dir, 'tokens.ts'), 'utf8');
  expect(ts).not.toContain('export const breakpoint');
  expect(ts).not.toContain('export const layout');
  const css = readFileSync(join(result.dir, 'tokens.css'), 'utf8');
  expect(css).toContain('--breakpoint-probe: 1px;');
  expect(css).toContain('--layout-probe: 1px;');
}, 60_000);
