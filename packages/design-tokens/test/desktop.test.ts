// The admin's desktop layout values from design/admin-desktop (#167) live in
// tokens.css only. The mobile module keeps exactly the groups it had, so a
// desktop token cannot change the phone app.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as mobile from '../generated/tokens';

const css = readFileSync(
  join(import.meta.dir, '..', 'generated', 'tokens.css'),
  'utf8',
);

/** Declarations of one prefix as `{ '--name': 'value' }`, light block only. */
function declarations(prefix: string): Record<string, string> {
  const light = css.slice(0, css.indexOf('@media'));
  return Object.fromEntries(
    [
      ...light.matchAll(new RegExp(`(--${prefix}-[\\w-]+):\\s*([^;]+);`, 'g')),
    ].map((match) => [match[1] ?? '', match[2]?.trim() ?? '']),
  );
}

test('the side navigation is full from 1280 px and an icon rail below', () => {
  expect(declarations('breakpoint')).toEqual({ '--breakpoint-wide': '1280px' });
});

test('layout sizes equal the shared block of the artboards', () => {
  expect(declarations('layout')).toEqual({
    '--layout-header-height': '56px',
    '--layout-nav-width': '232px',
    '--layout-rail-width': '72px',
    '--layout-content-max-width': '1200px',
    '--layout-drawer-width': '480px',
    '--layout-dialog-width': '560px',
    '--layout-table-row-height': '52px',
  });
});

test('the mobile module exports only the phone groups', () => {
  expect(Object.keys(mobile).toSorted()).toEqual([
    'borderWidth',
    'chamfer',
    'colors',
    'fontFamily',
    'space',
    'typography',
  ]);
});
