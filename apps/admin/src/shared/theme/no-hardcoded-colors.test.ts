import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// ADR 0006: components and styles use the CSS variables of tokens.css only.
// tokens.css is the one file with raw colors, so T7 can generate it.
const APP_ROOT = join(import.meta.dir, '..', '..', '..');
const TOKENS_FILE = 'src/shared/theme/tokens.css';

// In a script: a quoted hex literal. In CSS or HTML: a hex after a property
// colon, so an id selector such as `#root` does not count.
const SCRIPT_HEX = /['"`](#[0-9a-fA-F]{3,8})['"`]/g;
const STYLE_HEX = /:[^;{}]*?(#[0-9a-fA-F]{3,8})\b/g;
const FUNCTIONAL = /\b((?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([^)]*\))/gi;

/** The raw colors in one file's text. */
const findRawColors = (fileName: string, text: string): string[] => {
  const hex = /\.(?:css|html)$/.test(fileName) ? STYLE_HEX : SCRIPT_HEX;
  return text
    .split('\n')
    .flatMap((line, index) =>
      [...line.matchAll(hex), ...line.matchAll(FUNCTIONAL)].map(
        ([, color]) => `${fileName}:${index + 1} ${color}`,
      ),
    );
};

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(?:tsx?|css)$/.test(entry.name) &&
      !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });

describe('raw colors stay in tokens.css', () => {
  test('the matcher finds hex and functional colors and skips selectors', () => {
    expect(findRawColors('a.tsx', "const c = '#FFC20E';")).toEqual([
      'a.tsx:1 #FFC20E',
    ]);
    expect(findRawColors('a.css', '#root { color: #fff; }')).toEqual([
      'a.css:1 #fff',
    ]);
    expect(
      findRawColors('a.css', '.x { background: rgb(0 0 0 / 50%); }'),
    ).toEqual(['a.css:1 rgb(0 0 0 / 50%)']);
    expect(
      findRawColors('a.css', '.x { color: var(--color-accent); }'),
    ).toEqual([]);
  });

  test('no raw color outside src/shared/theme/tokens.css', () => {
    const files = [
      join(APP_ROOT, 'index.html'),
      ...sourceFiles(join(APP_ROOT, 'src')),
    ];
    const offenders: string[] = [];
    let scanned = 0;
    for (const file of files) {
      const rel = relative(APP_ROOT, file).split(sep).join('/');
      if (rel === TOKENS_FILE) {
        continue;
      }
      scanned += 1;
      offenders.push(...findRawColors(rel, readFileSync(file, 'utf8')));
    }
    // An empty scan means the directory walk broke.
    expect(scanned).toBeGreaterThan(1);
    expect(offenders).toEqual([]);
  });
});
