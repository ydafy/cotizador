import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// The app runs on Hermes, not on Bun. Bun has the ES2023 "change array by
// copy" methods, Hermes does not, so a call to one passes every unit test and
// crashes the app on the device ("undefined is not a function"). Oxlint's
// unicorn/no-array-sort suggests `toSorted`, which is how one got in.
const MISSING_ON_HERMES = /\.(toSorted|toReversed|toSpliced)\(/;

const SOURCE_ROOT = join(import.meta.dir, '..');

const appSources = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return appSources(path);
    }
    const isSource = /\.tsx?$/.test(entry.name);
    const isTest = /\.test\.tsx?$/.test(entry.name);
    return isSource && !isTest ? [path] : [];
  });

describe('app code uses only what Hermes runs', () => {
  test('no array method that Hermes lacks', () => {
    const offenders = appSources(SOURCE_ROOT).flatMap((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          MISSING_ON_HERMES.test(line)
            ? [`${relative(SOURCE_ROOT, path)}:${index + 1}`]
            : [],
        ),
    );
    expect(offenders).toEqual([]);
  });
});
