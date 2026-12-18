import { describe, expect, it } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  findMinimumsAboveAppVersion,
  readAppVersion,
  type SqlSource,
} from './min-app-version';

const root = join(import.meta.dir, '..', '..');

const check = (appVersion: string, sql: string, path = 'm.sql') =>
  findMinimumsAboveAppVersion({ appVersion, sources: [{ path, sql }] });

describe('minimum app version guard (probes)', () => {
  it('reads only what a write to app_versions sets', () => {
    for (const sql of [
      // reads app_versions but writes another table
      "insert into public.other select platform from public.app_versions where min_version = '9.0.0';",
      // a version in the where clause is not a minimum
      "update public.app_versions set min_version = null where min_version = '9.0.0';",
      // block comments are not SQL
      "/* update public.app_versions set min_version = '9.0.0'; */ select 1;",
    ])
      expect(check('0.1.0', sql)).toEqual([]);
  });

  it('reads an update with ONLY', () => {
    expect(
      check(
        '0.1.0',
        "UPDATE ONLY public.app_versions SET min_version = '0.2.0';",
      ),
    ).toEqual([
      'm.sql: minimum 0.2.0 is above the app version 0.1.0 (apps/mobile/app.json)',
    ]);
  });

  it('reads the quoted names that generated migrations use', () => {
    expect(
      check(
        '0.1.0',
        `INSERT INTO "public"."app_versions" (platform, min_version) VALUES ('ios', '0.2.0');`,
      ),
    ).toEqual([
      'm.sql: minimum 0.2.0 is above the app version 0.1.0 (apps/mobile/app.json)',
    ]);
  });

  it('reports a minimum above the app version, with its file', () => {
    expect(
      check(
        '0.1.0',
        "update public.app_versions set min_version = '0.2.0' where platform = 'android';",
        'supabase/migrations/20270101000000_raise_minimum.sql',
      ),
    ).toEqual([
      'supabase/migrations/20270101000000_raise_minimum.sql: minimum 0.2.0 is above the app version 0.1.0 (apps/mobile/app.json)',
    ]);
  });

  it('compares each part as a number, not as text', () => {
    expect(
      check('1.9.0', "update public.app_versions set min_version = '1.10.0';"),
    ).toEqual([
      'm.sql: minimum 1.10.0 is above the app version 1.9.0 (apps/mobile/app.json)',
    ]);
    expect(
      check('1.10.0', "update public.app_versions set min_version = '1.9.0';"),
    ).toEqual([]);
  });

  it('passes a minimum equal to the app version or below it', () => {
    expect(
      check(
        '0.1.0',
        "insert into public.app_versions (platform, min_version) values ('android', '0.1.0'), ('ios', '0.0.9');",
      ),
    ).toEqual([]);
  });

  it('passes a null minimum', () => {
    expect(
      check(
        '0.1.0',
        "insert into public.app_versions (platform, min_version) values ('android', null);",
      ),
    ).toEqual([]);
  });

  it('reads every statement that writes app_versions, in every source', () => {
    expect(
      findMinimumsAboveAppVersion({
        appVersion: '1.0.0',
        sources: [
          {
            path: 'a.sql',
            sql: "insert into public.app_versions (platform, min_version)\nvalues ('android', '2.0.0');\n",
          },
          {
            path: 'b.sql',
            sql: "update app_versions\nset min_version = '1.0.1'\nwhere platform = 'ios';",
          },
        ],
      }),
    ).toEqual([
      'a.sql: minimum 2.0.0 is above the app version 1.0.0 (apps/mobile/app.json)',
      'b.sql: minimum 1.0.1 is above the app version 1.0.0 (apps/mobile/app.json)',
    ]);
  });

  it('keeps a comment marker inside a string as string content', () => {
    const update =
      "update public.app_versions set min_version = '2.0.0' where platform = 'android';";
    for (const comment of [
      "comment on table public.app_versions is 'Global versions -- one row per platform';",
      "comment on table public.app_versions is 'Global versions, one row per platform';",
    ])
      expect(check('1.0.0', `${comment}\n${update}`)).toEqual([
        'm.sql: minimum 2.0.0 is above the app version 1.0.0 (apps/mobile/app.json)',
      ]);
  });

  it('reads a dollar-quoted minimum', () => {
    for (const literal of ['$$2.0.0$$', '$v$2.0.0$v$'])
      expect(
        check(
          '1.0.0',
          `update public.app_versions set min_version = ${literal} where platform = 'android';`,
        ),
      ).toEqual([
        'm.sql: minimum 2.0.0 is above the app version 1.0.0 (apps/mobile/app.json)',
      ]);
    expect(
      check(
        '1.0.0',
        "update public.app_versions set min_version = $$1.0.0$$ where platform = 'android';",
      ),
    ).toEqual([]);
  });

  it('does not split a statement on a semicolon inside a string', () => {
    expect(
      check(
        '1.0.0',
        "insert into public.releases (note) values ('a; update public.app_versions set min_version = ''9.0.0''');",
      ),
    ).toEqual([]);
    expect(
      check(
        '1.0.0',
        "insert into public.app_versions (platform, min_version, note) values ('android', '2.0.0', 'x; y');",
      ),
    ).toEqual([
      'm.sql: minimum 2.0.0 is above the app version 1.0.0 (apps/mobile/app.json)',
    ]);
  });

  it('ignores versions in statements about other tables and in comments', () => {
    expect(
      check(
        '0.1.0',
        [
          "-- update public.app_versions set min_version = '9.0.0';",
          "insert into public.releases (version) values ('9.0.0');",
        ].join('\n'),
      ),
    ).toEqual([]);
  });
});

describe('app version (probes)', () => {
  it('reads expo.version from app.json', () => {
    expect(readAppVersion('{"expo": {"version": "0.1.0"}}')).toBe('0.1.0');
  });

  it('throws when app.json has no expo.version', () => {
    expect(() => readAppVersion('{"expo": {}}')).toThrow(
      'apps/mobile/app.json has no expo.version',
    );
  });
});

describe('minimum app version guard (repository)', () => {
  it('sets no minimum above the version in apps/mobile/app.json', () => {
    const appVersion = readAppVersion(
      readFileSync(join(root, 'apps/mobile/app.json'), 'utf8'),
    );
    const migrations = join(root, 'supabase/migrations');
    const sources: SqlSource[] = readdirSync(migrations)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => ({
        path: `supabase/migrations/${name}`,
        sql: readFileSync(join(migrations, name), 'utf8'),
      }));
    const seed = join(root, 'supabase/seed.sql');
    if (existsSync(seed)) {
      sources.push({
        path: 'supabase/seed.sql',
        sql: readFileSync(seed, 'utf8'),
      });
    }
    expect(findMinimumsAboveAppVersion({ appVersion, sources })).toEqual([]);
  });
});
