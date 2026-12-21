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

// An app alias, React Native, Expo or Sentry, or a relative path that leaves
// src/ (the folder is flat, so every local import starts with './').
const FORBIDDEN_IMPORT = /from ['"](@\/|react-native|expo|@sentry|\.\.\/)/;

const importsForbidden = (source: string): boolean =>
  FORBIDDEN_IMPORT.test(source);

describe('importsForbidden', () => {
  test.each([
    "import { x } from '@/shared/env';",
    'import { x } from "react-native";',
    "import type { AppSupabaseClient } from '../../../apps/mobile/src/shared/supabase/types';",
    'import { x } from "../../apps/admin/src/shared/env";',
  ])('rejects %s', (source) => {
    expect(importsForbidden(source)).toBe(true);
  });

  test.each([
    "import { parseCode } from './otp-code';",
    'import { z } from "zod";',
    "import type { Database } from '@cotizador/db-types';",
  ])('accepts %s', (source) => {
    expect(importsForbidden(source)).toBe(false);
  });
});

describe('packages/auth boundary', () => {
  test.each(sources)(
    '%s imports nothing from an app or React Native',
    (file) => {
      expect(importsForbidden(readFileSync(join(dir, file), 'utf8'))).toBe(
        false,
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
