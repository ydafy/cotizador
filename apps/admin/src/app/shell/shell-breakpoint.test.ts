import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// CSS cannot read a variable inside @media, so shell.css writes the width of
// `breakpoint.wide` and this test ties it to the token (packages/design-tokens,
// tokens.json, "breakpoint"). Below that width the side navigation is a rail.
const tokensCss = readFileSync(
  Bun.resolveSync('@cotizador/design-tokens/tokens.css', import.meta.dir),
  'utf8',
);
const shellCss = readFileSync(join(import.meta.dir, 'shell.css'), 'utf8');

describe('the icon rail breakpoint', () => {
  test('is the width of the breakpoint.wide token', () => {
    const wide = /--breakpoint-wide:\s*(\d+)px;/.exec(tokensCss)?.[1];
    expect(wide).toBeDefined();
    const queries = [...shellCss.matchAll(/@media\s*\(([^)]*)\)/g)].map(
      ([, query]) => query?.trim(),
    );
    expect(queries).toEqual([`width < ${wide}px`]);
  });
});
