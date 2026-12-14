import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// ADR 0006: components use theme tokens only. Raw colors live in src/shared/theme/.
const SRC_ROOT = join(import.meta.dir, '..', '..');
const THEME_PREFIX = 'shared/theme/';

const HEX_LITERAL = /['"`](#[0-9a-fA-F]{3,8})['"`]/g;
const FUNCTIONAL_LITERAL = /['"`]((?:rgb|hsl)a?\([^)]*\))['"`]/gi;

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

describe('raw colors stay in the theme', () => {
  test('no hex or rgb/hsl color literal outside src/shared/theme/', () => {
    const offenders: string[] = [];
    let scanned = 0;

    for (const file of sourceFiles(SRC_ROOT)) {
      const rel = relative(SRC_ROOT, file).split(sep).join('/');
      if (rel.startsWith(THEME_PREFIX)) {
        continue;
      }
      scanned += 1;
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          for (const [, color] of line.matchAll(HEX_LITERAL)) {
            offenders.push(`${rel}:${index + 1} ${color}`);
          }
          for (const [, color] of line.matchAll(FUNCTIONAL_LITERAL)) {
            offenders.push(`${rel}:${index + 1} ${color}`);
          }
        });
    }

    // An empty scan means the directory walk broke.
    expect(scanned).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });
});
