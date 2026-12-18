// Guard for public.app_versions (odd/tasks/min-app-version.md, S5): no migration
// or seed sets a minimum supported version above the version in
// apps/mobile/app.json. Such a minimum would lock out every installed app,
// because no build that meets it exists. Checked by min-app-version.test.ts.

export type SqlSource = { path: string; sql: string };

const VERSION_LITERAL = /'(\d+)\.(\d+)\.(\d+)'/g;
// A statement that starts by writing app_versions, with or without the schema
// and the quotes that generated migrations add.
const WRITES_APP_VERSIONS =
  /^\s*(?:insert\s+into|update(?:\s+only)?)\s+(?:"?public"?\s*\.\s*)?"?app_versions"?(?![\w"])/i;
const WHERE_CLAUSE = /\bwhere\b[\s\S]*$/i;

const parse = (version: string): [number, number, number] => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) throw new RangeError(`Not a version: "${version}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const isAbove = (
  version: [number, number, number],
  reference: [number, number, number],
): boolean => {
  for (let part = 0; part < 3; part += 1) {
    const difference = version[part]! - reference[part]!;
    if (difference !== 0) return difference > 0;
  }
  return false;
};

// Every `'major.minor.patch'` literal that a statement starting with
// `insert into app_versions` or `update app_versions` sets, so the literals of
// a `where` clause do not count. It reads SQL as text: it removes `--` and
// `/* */` comments and splits statements on `;` without parsing string
// literals, so a `--` or `;` inside a string can make it fail when nothing is
// wrong. It does not read inside a `do $$ ... $$` block, so docs/go-live.md
// asks for a plain update.
export function findMinimumsAboveAppVersion(input: {
  appVersion: string;
  sources: SqlSource[];
}): string[] {
  const appVersion = parse(input.appVersion);
  const problems: string[] = [];
  for (const source of input.sources) {
    const statements = source.sql
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/--[^\n]*/g, '')
      .split(';');
    for (const statement of statements) {
      if (!WRITES_APP_VERSIONS.test(statement)) continue;
      const written = /^\s*update/i.test(statement)
        ? statement.replace(WHERE_CLAUSE, '')
        : statement;
      for (const [, major, minor, patch] of written.matchAll(VERSION_LITERAL)) {
        const minimum: [number, number, number] = [
          Number(major),
          Number(minor),
          Number(patch),
        ];
        if (isAbove(minimum, appVersion)) {
          problems.push(
            `${source.path}: minimum ${minimum.join('.')} is above the app version ${input.appVersion} (apps/mobile/app.json)`,
          );
        }
      }
    }
  }
  return problems;
}

// `expo.version` of apps/mobile/app.json, the version the next store build gets.
export function readAppVersion(appJson: string): string {
  const app: unknown = JSON.parse(appJson);
  const expo =
    typeof app === 'object' && app !== null && 'expo' in app
      ? app.expo
      : undefined;
  const version =
    typeof expo === 'object' && expo !== null && 'version' in expo
      ? expo.version
      : undefined;
  if (typeof version !== 'string') {
    throw new Error('apps/mobile/app.json has no expo.version');
  }
  return version;
}
