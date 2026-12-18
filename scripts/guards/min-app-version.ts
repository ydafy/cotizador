// Guard for public.app_versions (odd/tasks/min-app-version.md, S5): no migration
// or seed sets a minimum supported version above the version in
// apps/mobile/app.json. Such a minimum would lock out every installed app,
// because no build that meets it exists. Checked by min-app-version.test.ts.

export type SqlSource = { path: string; sql: string };

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
// A statement that starts by writing app_versions, with or without the schema
// and the quotes that generated migrations add.
const WRITES_APP_VERSIONS =
  /^\s*(?:insert\s+into|update(?:\s+only)?)\s+(?:"?public"?\s*\.\s*)?"?app_versions"?(?![\w"])/i;
// Stands for a string constant in a statement's code, which never holds it.
const STRING = '\u0000';
const DOLLAR_TAG = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/;
const IDENTIFIER_CHAR = /[A-Za-z0-9_$]/;

// A statement as its code, with comments removed and each string constant
// replaced by STRING, and the contents of those constants in order.
type Statement = { code: string; strings: string[] };

// Walks the SQL once, as PostgreSQL's lexer does for what this guard needs:
// single-quoted strings with '' escapes (and backslash escapes after E),
// dollar-quoted strings, double-quoted identifiers, `--` and nested `/* */`
// comments, and `;` that ends a statement only outside all of them.
const splitStatements = (sql: string): Statement[] => {
  const statements: Statement[] = [];
  let code = '';
  let strings: string[] = [];
  let at = 0;
  const previous = () => (at > 0 ? sql[at - 1]! : '');
  while (at < sql.length) {
    const char = sql[at]!;
    const next = sql[at + 1] ?? '';
    if (char === '-' && next === '-') {
      const end = sql.indexOf('\n', at);
      at = end === -1 ? sql.length : end;
      code += ' ';
    } else if (char === '/' && next === '*') {
      let depth = 0;
      while (at < sql.length) {
        if (sql.startsWith('/*', at)) {
          depth += 1;
          at += 2;
        } else if (sql.startsWith('*/', at)) {
          depth -= 1;
          at += 2;
          if (depth === 0) break;
        } else at += 1;
      }
      code += ' ';
    } else if (char === "'") {
      const escapes =
        /[eE]/.test(previous()) && !IDENTIFIER_CHAR.test(sql[at - 2] ?? '');
      let value = '';
      at += 1;
      while (at < sql.length) {
        const inner = sql[at]!;
        if (escapes && inner === '\\') {
          value += sql[at + 1] ?? '';
          at += 2;
        } else if (inner === "'" && sql[at + 1] === "'") {
          value += "'";
          at += 2;
        } else if (inner === "'") {
          at += 1;
          break;
        } else {
          value += inner;
          at += 1;
        }
      }
      strings.push(value);
      code += STRING;
    } else if (char === '"') {
      const end = sql.indexOf('"', at + 1);
      const stop = end === -1 ? sql.length : end + 1;
      code += sql.slice(at, stop);
      at = stop;
    } else if (
      char === '$' &&
      !IDENTIFIER_CHAR.test(previous()) &&
      DOLLAR_TAG.test(sql.slice(at))
    ) {
      const tag = DOLLAR_TAG.exec(sql.slice(at))![0];
      const end = sql.indexOf(tag, at + tag.length);
      const stop = end === -1 ? sql.length : end;
      strings.push(sql.slice(at + tag.length, stop));
      code += STRING;
      at = end === -1 ? sql.length : end + tag.length;
    } else if (char === ';') {
      statements.push({ code, strings });
      code = '';
      strings = [];
      at += 1;
    } else {
      code += char;
      at += 1;
    }
  }
  statements.push({ code, strings });
  return statements;
};

// The string constants before the `where` of an update at the top level, that
// is, outside parentheses and quoted identifiers. An insert keeps all of them.
const writtenStrings = ({ code, strings }: Statement): string[] => {
  if (!/^\s*update/i.test(code)) return strings;
  let depth = 0;
  let count = 0;
  for (let at = 0; at < code.length; at += 1) {
    const char = code[at]!;
    if (char === STRING) count += 1;
    else if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (char === '"') {
      const end = code.indexOf('"', at + 1);
      at = end === -1 ? code.length : end;
    } else if (
      depth === 0 &&
      /^where\b/i.test(code.slice(at, at + 6)) &&
      !IDENTIFIER_CHAR.test(code[at - 1] ?? '')
    )
      return strings.slice(0, count);
  }
  return strings;
};

const parse = (version: string): [number, number, number] => {
  const match = VERSION.exec(version.trim());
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

// Every string constant, single- or dollar-quoted, whose whole content is
// `major.minor.patch` and that a statement starting with `insert into
// app_versions` or `update app_versions` sets, so the constants of an update's
// `where` clause do not count. Comments and statements are found with
// splitStatements, so a `--` or `;` inside a string stays string content. A
// dollar-quoted body is a string, not SQL, so it does not read inside a
// `do $$ ... $$` block, and docs/go-live.md asks for a plain update.
export function findMinimumsAboveAppVersion(input: {
  appVersion: string;
  sources: SqlSource[];
}): string[] {
  const appVersion = parse(input.appVersion);
  const problems: string[] = [];
  for (const source of input.sources) {
    for (const statement of splitStatements(source.sql)) {
      if (!WRITES_APP_VERSIONS.test(statement.code)) continue;
      for (const value of writtenStrings(statement)) {
        const match = VERSION.exec(value);
        if (!match) continue;
        const minimum: [number, number, number] = [
          Number(match[1]),
          Number(match[2]),
          Number(match[3]),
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
