import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The pgTAP guards in supabase/tests/database/ check only the schemas their
// `pg_temp.guarded_schemas()` lists. pgTAP runs each file in its own transaction and
// connection, so each guard file defines that list itself; this test keeps every copy
// equal to the schemas the Data API exposes in supabase/config.jsonc.

const ROOT = join(import.meta.dir, '..', '..');
const TESTS = join(ROOT, 'supabase', 'tests', 'database');

// Schemas that Supabase owns and fills itself. Our migrations never create objects in
// them, so the guards skip them.
const SUPABASE_SCHEMAS = ['graphql_public'];

const GUARD_FILES = [
  'extensions_schema.test.sql',
  'relation_privileges.test.sql',
  'rls_enabled.test.sql',
  'security_definer_functions.test.sql',
];

function exposedSchemas(): string[] {
  const config: unknown = Bun.JSONC.parse(
    readFileSync(join(ROOT, 'supabase', 'config.jsonc'), 'utf8'),
  );
  const api =
    typeof config === 'object' && config !== null && 'api' in config
      ? config.api
      : undefined;
  const schemas =
    typeof api === 'object' && api !== null && 'schemas' in api
      ? api.schemas
      : undefined;
  if (!Array.isArray(schemas) || !schemas.every((s) => typeof s === 'string')) {
    throw new Error(
      'supabase/config.jsonc: api.schemas must be a list of strings',
    );
  }
  return schemas
    .filter((schema) => !SUPABASE_SCHEMAS.includes(schema))
    .toSorted();
}

// Reads the array literal in the first `pg_temp.guarded_schemas()` definition.
function guardedSchemas(file: string): string[] | undefined {
  const sql = readFileSync(join(TESTS, file), 'utf8');
  const match =
    /create function pg_temp\.guarded_schemas\(\)[\s\S]*?\$\$\s*select array\[([^\]]*)\]/.exec(
      sql,
    );
  if (!match) return undefined;
  return [...(match[1] ?? '').matchAll(/'([^']+)'/g)]
    .map((m) => m[1] ?? '')
    .toSorted();
}

describe('guarded schemas', () => {
  test('config.jsonc exposes at least one schema to guard', () => {
    expect(exposedSchemas().length).toBeGreaterThan(0);
  });

  for (const file of GUARD_FILES) {
    test(`${file} guards every schema the Data API exposes`, () => {
      expect(guardedSchemas(file)).toEqual(exposedSchemas());
    });
  }
});
