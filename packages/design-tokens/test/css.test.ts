// The admin reads generated/tokens.css: light values in :root, and in the dark
// media query every color role with its dark value and nothing else.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { colors } from '../generated/tokens';

const css = readFileSync(
  join(import.meta.dir, '..', 'generated', 'tokens.css'),
  'utf8',
);
const DARK_QUERY = '@media (prefers-color-scheme: dark)';

/** Declarations as `{ '--name': 'value' }`, from one block of the file. */
function declarations(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [
      match[1] ?? '',
      match[2]?.trim() ?? '',
    ]),
  );
}

function variable(role: string): string {
  return `--color-${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** plugin-css writes lowercase and may shorten (#fff); compare as #RRGGBB. */
function hex(value: string | undefined): string | undefined {
  if (!value) return value;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  const full = short
    ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
    : value;
  return full.toUpperCase();
}

const darkStart = css.indexOf(DARK_QUERY);
const light = declarations(css.slice(0, darkStart));
const dark = declarations(css.slice(darkStart));
const roles = Object.keys(colors.light);

test('the file has one light :root and one dark media query', () => {
  expect(darkStart).toBeGreaterThan(0);
  expect(css.indexOf(DARK_QUERY, darkStart + 1)).toBe(-1);
  expect(css.slice(0, darkStart)).toContain('color-scheme: light dark;');
});

test.each(['light', 'dark'] as const)(
  '%s: every color role has its value',
  (mode) => {
    const block = mode === 'light' ? light : dark;
    for (const [role, value] of Object.entries(colors[mode])) {
      expect({ role, value: hex(block[variable(role)]) }).toEqual({
        role,
        value,
      });
    }
  },
);

test('the dark block holds only the color roles', () => {
  expect(Object.keys(dark).toSorted()).toEqual(roles.map(variable).toSorted());
});
