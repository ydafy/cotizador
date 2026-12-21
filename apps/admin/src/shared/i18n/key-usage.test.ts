import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import esMX from './locales/es-MX.json';

// A `t('a.b')` call whose key is missing shows the raw key to the user. The scan
// matches literal calls only; a dynamic key must be typed against the locale
// (src/shared/i18n/i18next.d.ts), so the typecheck covers it.
const SRC_ROOT = join(import.meta.dir, '..', '..');
const KEY_CALL = /\bt\(\s*(['"])([\w.]+)\1/g;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });

const isRecord = (node: unknown): node is Record<string, unknown> =>
  typeof node === 'object' && node !== null;

const lookup = (key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) => (isRecord(node) ? node[part] : undefined),
      esMX,
    );

describe('es-MX strings', () => {
  test('every literal t() key exists in es-MX', () => {
    const missing: string[] = [];
    let scanned = 0;
    for (const file of sourceFiles(SRC_ROOT)) {
      const rel = relative(SRC_ROOT, file).split(sep).join('/');
      for (const match of readFileSync(file, 'utf8').matchAll(KEY_CALL)) {
        scanned += 1;
        const key = match[2] ?? '';
        if (typeof lookup(key) !== 'string') {
          missing.push(`${rel} ${key}`);
        }
      }
    }
    // An empty scan means the pattern or the directory walk broke.
    expect(scanned).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  // odd/tasks/admin-auth.md, S2: sign-in reads exactly as in the mobile app.
  test("the auth strings are the mobile app's, unchanged", () => {
    const mobile: unknown = JSON.parse(
      readFileSync(
        join(
          SRC_ROOT,
          '..',
          '..',
          'mobile',
          'src',
          'shared',
          'i18n',
          'locales',
          'es-MX.json',
        ),
        'utf8',
      ),
    );
    expect(isRecord(mobile) ? mobile.auth : undefined).toEqual(esMX.auth);
  });

  test('no string in es-MX is empty', () => {
    const empty: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string') {
        if (node.trim() === '') {
          empty.push(path);
        }
        return;
      }
      if (!isRecord(node)) {
        return;
      }
      for (const [key, value] of Object.entries(node)) {
        walk(value, path ? `${path}.${key}` : key);
      }
    };
    walk(esMX, '');
    expect(empty).toEqual([]);
  });
});
