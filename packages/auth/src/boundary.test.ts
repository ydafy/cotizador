import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

// Both apps import this package, so it must not reach into either of them or
// into React Native (odd/tasks/admin-auth.md, S4).
const dir = import.meta.dir;
const sources = readdirSync(dir).filter(
  (file) => file.endsWith('.ts') && !file.endsWith('.test.ts'),
);
const manifest = z
  .object({ exports: z.record(z.string(), z.string()) })
  .parse(JSON.parse(readFileSync(join(dir, '..', 'package.json'), 'utf8')));

describe('packages/auth boundary', () => {
  test.each(sources)(
    '%s imports nothing from an app or React Native',
    (file) => {
      expect(readFileSync(join(dir, file), 'utf8')).not.toMatch(
        /from '(@\/|react-native|expo|@sentry)/,
      );
    },
  );

  test('exports every source module', () => {
    for (const file of sources) {
      expect(manifest.exports[`./${file.replace(/\.ts$/, '')}`]).toBe(
        `./src/${file}`,
      );
    }
  });
});
