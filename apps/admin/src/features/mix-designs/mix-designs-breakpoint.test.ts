import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// CSS cannot read a variable inside @media, so mix-designs.css writes the
// width of `breakpoint.wide` and this test ties it to the token, as the
// shell's does (src/app/shell/shell-breakpoint.test.ts).
test('the materials beside the recipe get narrower at the breakpoint.wide token', () => {
  const tokensCss = readFileSync(
    Bun.resolveSync('@cotizador/design-tokens/tokens.css', import.meta.dir),
    'utf8',
  );
  const css = readFileSync(join(import.meta.dir, 'mix-designs.css'), 'utf8');
  const wide = /--breakpoint-wide:\s*(\d+)px;/.exec(tokensCss)?.[1];
  expect(wide).toBeDefined();
  expect(
    [...css.matchAll(/@media\s*\(([^)]*)\)/g)].map(([, query]) => query),
  ).toEqual([`width < ${wide}px`]);
});
