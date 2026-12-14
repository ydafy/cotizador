// DESIGN.md at the repository root mirrors tokens.json for agents. This test
// lints it with the format's own linter and compares its tokens with the
// generated module (which the drift test ties to tokens.json), so the two
// cannot drift apart.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { lint } from '@google/design.md/linter';

import { colors, fontFamily, space, typography } from '../generated/tokens';

const designMdPath = join(import.meta.dir, '..', '..', '..', 'DESIGN.md');
const report = lint(readFileSync(designMdPath, 'utf8'), {
  filePath: designMdPath,
});
const { designSystem } = report;

test('designmd lint finds no errors', () => {
  const errors = report.findings.filter((f) => f.severity === 'error');
  expect(errors).toEqual([]);
  expect(report.summary.errors).toBe(0);
});

describe('colors match tokens.json', () => {
  for (const [mode, roles] of Object.entries(colors)) {
    test(mode, () => {
      const prefix = `${mode}.`;
      const parsed = Object.fromEntries(
        [...designSystem.colors]
          .filter(([name]) => name.startsWith(prefix))
          .map(([name, color]) => [
            name.slice(prefix.length),
            color.hex.toUpperCase(),
          ]),
      );
      expect(parsed).toEqual({ ...roles });
    });
  }
});

describe('typography matches tokens.json', () => {
  test('same variants', () => {
    expect([...designSystem.typography.keys()].toSorted()).toEqual(
      Object.keys(typography).toSorted(),
    );
  });

  for (const [name, token] of Object.entries(typography)) {
    test(name, () => {
      const parsed = designSystem.typography.get(name);
      const fontSize = parsed?.fontSize?.value ?? Number.NaN;
      const letterSpacing = parsed?.letterSpacing;
      const lineHeight = parsed?.lineHeight;
      expect({
        fontFamily: parsed?.fontFamily,
        fontSize: parsed?.fontSize,
        fontWeight: parsed?.fontWeight,
        // The generated module holds lineHeight and letterSpacing in px.
        lineHeight:
          lineHeight?.unit === 'px'
            ? lineHeight.value
            : Math.round((lineHeight?.value ?? Number.NaN) * fontSize),
        letterSpacing:
          letterSpacing?.unit === 'em'
            ? Math.round(letterSpacing.value * fontSize * 100) / 100
            : letterSpacing?.value,
      }).toEqual({
        fontFamily: fontFamily[token.fontFamily][0],
        fontSize: { type: 'dimension', value: token.fontSize, unit: 'px' },
        fontWeight: token.fontWeight,
        lineHeight: token.lineHeight,
        letterSpacing: token.letterSpacing,
      });
    });
  }
});

test('spacing matches space', () => {
  const parsed = Object.fromEntries(
    [...designSystem.spacing].map(([name, size]) => [
      name,
      `${size.value}${size.unit}`,
    ]),
  );
  expect(parsed).toEqual(
    Object.fromEntries(
      Object.entries(space).map(([name, px]) => [name, `${px}px`]),
    ),
  );
});
