import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

// Both apps import this package, so it must not reach into either of them or
// into React Native (odd/tasks/share-costs-contracts.md, S2).
const dir = import.meta.dir;
// The modules, and the Spanish copy as JSON (S4).
const files = readdirSync(dir).filter((file) => !file.endsWith('.test.ts'));
const sources = files.filter((file) => file.endsWith('.ts'));
const manifest = z
  .object({ exports: z.record(z.string(), z.string()) })
  .parse(JSON.parse(readFileSync(join(dir, '..', 'package.json'), 'utf8')));

// An app alias, React Native, Expo or Sentry, or a relative path that leaves
// src/ (the folder is flat, so every local import starts with './').
const FORBIDDEN_SPECIFIER = /^(@\/|react-native|expo|@sentry|\.\.\/)/;
const FROM_CLAUSE = /\bfrom\s*['"]([^'"]+)['"]/g;
const transpiler = new Bun.Transpiler({ loader: 'ts' });

/**
 * Every module a source names. The transpiler finds the runtime ones (bare
 * imports, re-exports, `import()` and `require`) but drops type-only imports,
 * so the `from` clauses of the text are added too.
 */
const specifiers = (source: string): string[] => [
  ...transpiler.scanImports(source).map(({ path }) => path),
  ...Array.from(source.matchAll(FROM_CLAUSE), ([, path = '']) => path),
];

const importsForbidden = (source: string): boolean =>
  specifiers(source).some((path) => FORBIDDEN_SPECIFIER.test(path));

describe('importsForbidden', () => {
  test.each([
    "import { x } from '@/shared/env';",
    'import { x } from "react-native";',
    "import type { AppSupabaseClient } from '../../../apps/mobile/src/shared/supabase/types';",
    'import { x } from "../../apps/admin/src/shared/env";',
    "import 'react-native';",
    "const m = await import('expo-secure-store');",
    "const m = require('@sentry/react-native');",
    "export { x } from '../../apps/mobile/src/shared/env';",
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

describe('packages/costs boundary', () => {
  test.each(sources)(
    '%s imports nothing from an app or React Native',
    (file) => {
      expect(importsForbidden(readFileSync(join(dir, file), 'utf8'))).toBe(
        false,
      );
    },
  );

  test('exports every source module and the copy, and nothing else', () => {
    expect(files).toContain('es-MX.json');
    // A module drops its extension in the subpath. The JSON keeps it.
    expect(manifest.exports).toEqual(
      Object.fromEntries(
        files.map((file) => [
          `./${file.replace(/\.ts$/, '')}`,
          `./src/${file}`,
        ]),
      ),
    );
  });
});
