// The `controls-guard` required check (.github/workflows/controls-guard.yml,
// issue #47). Agents merge their own pull requests, except one that changes a
// control (CI, a Git hook, a required check, lint, type check and format rules,
// agent instructions): the maintainer approves it (docs/reviews.md). A pull
// request that changes a control path passes only with the `maintainer-approved`
// label, which only the maintainer adds. Any other pull request passes at once.
// A new push removes the label (the workflow does it before this script runs),
// so the label approves the exact diff that merges.
//
// Agents use the maintainer's own GitHub token, so GitHub cannot tell who
// added the label: this stops a mistaken agent, not a deliberate one. Revisit
// with a separate agent identity (Selene #970).
//
// Usage:
//   bun scripts/ci/controls-guard.ts --pr <number>
//     Reads the pull request's changed paths, labels and the package.json files
//     at its base and head commits through gh (GH_REPO, GH_TOKEN), and decides.
//     It only reads: it never adds, removes or creates a label.
//   bun scripts/ci/controls-guard.ts --input <state.json>
//     Decides from a saved GuardState.
// Exit code 0 passes, 1 waits for the maintainer's label, 2 is a usage or API
// error.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

// Vendor skills, installed with the `skills` CLI and pinned in skills-lock.json.
// They are controls; our own skills are not (OWN_SKILLS).
const VENDOR_SKILLS = ['.agents/skills/pr-review-discipline/**'];

// Changing any of these paths changes a control. Globs as Bun.Glob reads them.
// A package.json counts only through its control fields (MANIFEST_FIELDS), so
// it is not here.
export const CONTROL_PATHS = [
  // Workflows, templates and every other GitHub setting in the repository.
  '.github/**',
  // Git hooks.
  '.husky/**',
  // CI scripts, this guard included, and the repository guards.
  'scripts/ci/**',
  'scripts/guards/**',
  // What the pre-push hook runs before the tests: the CodeRabbit CLI record.
  'scripts/dev/review-local.ts',
  // What the required `database` job in ci.yml runs: `bun run db:types:check`
  // and `bun run verify:harnesses`.
  'scripts/dev/database-types.ts',
  'scripts/verify/run-harnesses.ts',
  // Each harness runs as its own process in that job, so it is a gate too.
  'scripts/verify/*.harness.ts',
  // CodeRabbit's review rules, which the coderabbit-gate check relies on.
  '.coderabbit.yaml',
  // Lint rules, root and nested configs.
  '**/oxlint.config.*',
  '**/.oxlintrc*',
  // Type check rules, and the shared TypeScript and tool configs.
  '**/tsconfig*.json',
  'tooling/**',
  // Format rules.
  '**/.prettierrc*',
  '**/prettier.config.*',
  '**/.prettierignore',
  // The tasks `bun run check` runs, and package-level overrides of them.
  '**/turbo.json',
  '**/turbo.jsonc',
  // Migration lint rules (`bun run db:lint:migrations`).
  '.squawk.toml',
  // End-to-end tests (`bun run test:e2e`).
  'playwright.config.ts',
  // EAS workflows that build and release the mobile app.
  'apps/mobile/.eas/workflows/**',
  // Bun settings, such as the minimum age of a package version.
  'bunfig.toml',
  // npm settings, which Bun also reads, such as the registry it installs from.
  '**/.npmrc',
  // Renovate's update rules, such as which updates merge on their own.
  'renovate.json',
  // Agent instructions and the rules in them.
  '**/AGENTS.md',
  // Agent definitions (the pr-reviewer subagent) and harness settings.
  '.pi/**',
  // Other agents' instructions, and Claude Code settings, whose hooks run
  // commands.
  '**/CLAUDE.md',
  '**/CLAUDE.local.md',
  '**/.claude/**',
  // Claude Code's project MCP servers, which start commands.
  '**/.mcp.json',
  // lint-staged's own config files, which name the commands every commit runs.
  // lint-staged also reads the lint-staged key of package.yaml and package.yml.
  '**/.lintstagedrc*',
  '**/lint-staged.config.*',
  '**/package.yaml',
  '**/package.yml',
  // The vendor skill pr-reviewer runs, and its pin.
  'skills-lock.json',
  ...VENDOR_SKILLS,
  // Patches of dependencies, which `patchedDependencies` applies at install
  // time. `bun patch` writes them to the root `patches` folder, but the field
  // can point at a patch file anywhere.
  '**/*.patch',
];

// Patterns that match no tracked file today, kept so a new file of that kind
// is a control from its first pull request. Each needs a reason.
export const EMPTY_CONTROL_PATHS: Record<string, string> = {
  '**/.oxlintrc*':
    'Oxlint also reads .oxlintrc.json; the repository uses oxlint.config.ts',
  '**/prettier.config.*':
    'Prettier also reads prettier.config.*; the repository uses .prettierrc.js',
  '**/turbo.jsonc':
    'Turborepo also reads turbo.jsonc; the repository uses turbo.json',
  '**/.npmrc':
    'Bun reads .npmrc, which can change the registry; the repository has none',
  '**/CLAUDE.md':
    'other agents read CLAUDE.md like AGENTS.md; the repository has none',
  '**/CLAUDE.local.md':
    'Claude Code reads CLAUDE.local.md like CLAUDE.md; the repository has none',
  '**/.claude/**':
    'Claude Code settings can define hooks that run commands; the repository has none',
  '**/.mcp.json':
    'Claude Code starts the MCP servers that .mcp.json names; the repository has none',
  '**/.lintstagedrc*':
    'lint-staged also reads .lintstagedrc*; the repository uses the lint-staged field of package.json',
  '**/lint-staged.config.*':
    'lint-staged also reads lint-staged.config.*; the repository uses the lint-staged field of package.json',
  '**/package.yaml':
    'lint-staged reads the lint-staged key of package.yaml; the repository has none',
  '**/package.yml':
    'lint-staged reads the lint-staged key of package.yml; the repository has none',
  '**/*.patch':
    '`patchedDependencies` applies these patches; the repository has none yet',
};

// Our own skills are not controls, even their AGENTS.md files.
const OWN_SKILLS = ['.agents/skills/**'];

// Left out on purpose, with the reason; docs/reviews.md points here. A path
// named in CONTROL_PATHS, such as scripts/dev/review-local.ts, still counts.
export const LEFT_OUT: Record<string, string> = {
  '**/.gitignore':
    'Prettier reads it, but it changes often and the risk is low',
  '.editorconfig':
    'Prettier reads it, but it changes often and the risk is low',
  '.gitattributes':
    'Prettier reads it, but it changes often and the risk is low',
  'supabase/config.jsonc': 'already a coderabbit-gate critical path',
  'apps/mobile/eas.json': 'app build config, not enforcement',
  'scripts/dev/**':
    'developer tools that a required check runs only as tests; review-local.ts and database-types.ts are controls',
  'scripts/verify/**':
    'the README and tests of the harness runner; the runner and the harnesses are controls',
};

const LABEL = 'maintainer-approved';
const NO_CONTROL = 'no control path changed: no maintainer approval needed';
const APPROVED = `changes a control path and has the ${LABEL} label`;
// The package.json fields that are controls. `prettier` is a Prettier config,
// which Prettier reads before its config files. The others decide what an
// install runs and fetches: `trustedDependencies` lets a dependency run its
// lifecycle scripts, `overrides` and `resolutions` replace a dependency's
// version, and `patchedDependencies` patches its code.
const MANIFEST_FIELDS = [
  'scripts',
  'lint-staged',
  'prettier',
  'trustedDependencies',
  'overrides',
  'resolutions',
  'patchedDependencies',
];
// The changed fields of a package.json side that is not a JSON object: the
// guard cannot tell what it runs, so it counts as a change.
export const NOT_A_JSON_OBJECT = 'not-a-json-object';
// The control fields of a package.json that changed, or NOT_A_JSON_OBJECT.
export type ManifestChange = string[] | typeof NOT_A_JSON_OBJECT;
const USAGE = [
  'usage: bun scripts/ci/controls-guard.ts --pr <number>',
  '       bun scripts/ci/controls-guard.ts --input <state.json>',
].join('\n');

const globs = (patterns: string[]) =>
  patterns.map((pattern) => new Bun.Glob(pattern));
const controlGlobs = globs(CONTROL_PATHS);
const vendorGlobs = globs(VENDOR_SKILLS);
const ownSkillGlobs = globs(OWN_SKILLS);
const matches = (list: Bun.Glob[], path: string) =>
  list.some((glob) => glob.match(path));

// Files that make a tool run commands or change installed code, wherever they
// live. The own-skills exclusion below is for the skills' documents only, so
// it never applies to these. Each is also in CONTROL_PATHS.
export const COMMAND_PATHS = [
  '**/*.patch',
  '**/.npmrc',
  '**/.claude/**',
  '**/.mcp.json',
  '**/.lintstagedrc*',
  '**/lint-staged.config.*',
  '**/package.yaml',
  '**/package.yml',
];
const commandGlobs = globs(COMMAND_PATHS);

export function isControlPath(path: string): boolean {
  if (matches(vendorGlobs, path)) return true;
  if (matches(commandGlobs, path)) return true;
  if (matches(ownSkillGlobs, path)) return false;
  return matches(controlGlobs, path);
}

function isPackageJson(path: string): boolean {
  return path === 'package.json' || path.endsWith('/package.json');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// A package.json side as an object: {} when the file does not exist, and
// undefined when it is not a JSON object.
function readManifest(
  text: string | null,
): Record<string, unknown> | undefined {
  if (text === null) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

// The control fields (MANIFEST_FIELDS) of a package.json that differ between
// the base and the head, compared deeply and without regard to key order.
// null is a side where the file does not exist, so an added or deleted file
// counts when the other side has a control field. A side that is not a JSON
// object gives NOT_A_JSON_OBJECT.
function changedManifestFields(
  base: string | null,
  head: string | null,
): ManifestChange {
  const before = readManifest(base);
  const after = readManifest(head);
  if (before === undefined || after === undefined) return NOT_A_JSON_OBJECT;
  return MANIFEST_FIELDS.filter(
    (field) => !Bun.deepEquals(before[field], after[field]),
  );
}

// Whether a package.json change touches a control (changedManifestFields).
export function manifestControlChanged(
  base: string | null,
  head: string | null,
): boolean {
  const fields = changedManifestFields(base, head);
  return fields === NOT_A_JSON_OBJECT || fields.length > 0;
}

export type GuardState = {
  pr: number;
  // Paths the pull request changes, old and new names of a move.
  files: string[];
  labels: string[];
  // The package.json paths whose control fields changed.
  manifestControls?: string[];
  // The control fields that changed, per path, or NOT_A_JSON_OBJECT. A path
  // missing here, or with no field named, gets a generic line.
  manifestFields?: Record<string, ManifestChange>;
  headSha?: string;
  // Read only when a control changed and the label is on the pull request.
  approval?: Approval;
};

// The label approves the head only when the maintainer added it after GitHub
// first saw the head commit: run order cannot make an old label pass a push.
export type Approval = {
  headSha: string;
  // The earliest check suite of the head. Commit dates are set by the
  // committer, so they are not used.
  headSeenAt: string;
  // The newest `labeled` event for the label, or null when there is none.
  labeledAt: string | null;
  // The newest `base_ref_changed` event, or null when the base never changed.
  baseChangedAt?: string | null;
};

export type GuardResult = { exitCode: 0 | 1; lines: string[] };

export function decideGuard(state: GuardState): GuardResult {
  const manifests = state.manifestControls ?? [];
  const lines = [
    ...new Set([
      ...state.files
        .filter((path) => isControlPath(path) || manifests.includes(path))
        .map((path) => controlLine(path, manifests, state.manifestFields)),
      ...manifests.map((path) =>
        controlLine(path, manifests, state.manifestFields),
      ),
    ]),
  ];
  if (lines.length === 0) return { exitCode: 0, lines: [NO_CONTROL] };
  const { pr, approval } = state;
  if (state.labels.includes(LABEL)) {
    const labeledAt = approval?.labeledAt;
    const afterHead =
      labeledAt != null && isAfter(labeledAt, approval?.headSeenAt ?? '');
    const baseChangedAt = approval?.baseChangedAt ?? null;
    const afterBase =
      baseChangedAt === null ||
      (labeledAt != null && isAfter(labeledAt, baseChangedAt));
    if (afterHead && afterBase) return { exitCode: 0, lines: [APPROVED] };
    lines.push(
      afterHead
        ? `the ${LABEL} label predates the latest change of the base branch: after reviewing the pull request against its new base, run \`gh pr edit ${pr} --remove-label ${LABEL}\`, then add it again`
        : labeledAt && approval
          ? `the ${LABEL} label predates the head commit ${approval.headSha.slice(0, 7)}: after reviewing the latest push, run \`gh pr edit ${pr} --remove-label ${LABEL}\`, then add it again`
          : `found no event that added the ${LABEL} label: remove it and add it again after reviewing the latest push`,
    );
  }
  return {
    exitCode: 1,
    lines: [
      ...lines,
      `waiting for the maintainer's approval: the maintainer reviews this pull request and runs \`gh pr edit ${state.pr} --add-label ${LABEL}\``,
    ],
  };
}

const isAfter = (a: string, b: string) => Date.parse(a) > Date.parse(b);

function controlLine(
  path: string,
  manifests: string[],
  fields: Record<string, ManifestChange> = {},
): string {
  if (!manifests.includes(path) || isControlPath(path))
    return `control path: ${path}`;
  const changed = Object.hasOwn(fields, path) ? fields[path] : undefined;
  const reason =
    changed === NOT_A_JSON_OBJECT
      ? 'not a JSON object'
      : changed === undefined || changed.length === 0
        ? 'a control field changed'
        : `${changed.join(', ')} changed`;
  return `control path: ${path} (${reason})`;
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isManifestChangeRecord = (
  value: unknown,
): value is Record<string, ManifestChange> =>
  isRecord(value) &&
  Object.values(value).every(
    (change) => change === NOT_A_JSON_OBJECT || isStringArray(change),
  );

// A saved state from --input, checked before it is trusted.
export function parseGuardState(value: unknown): GuardState {
  if (
    !isRecord(value) ||
    typeof value.pr !== 'number' ||
    !Number.isInteger(value.pr) ||
    !isStringArray(value.files) ||
    !isStringArray(value.labels) ||
    !(
      value.manifestControls === undefined ||
      isStringArray(value.manifestControls)
    ) ||
    !(
      value.manifestFields === undefined ||
      isManifestChangeRecord(value.manifestFields)
    ) ||
    !(value.approval === undefined || isApproval(value.approval))
  )
    throw new Error(
      `the state needs pr (an integer), files and labels (string arrays), and optional manifestControls (a string array), manifestFields (by path, a string array or "${NOT_A_JSON_OBJECT}") and approval`,
    );
  return {
    pr: value.pr,
    files: value.files,
    labels: value.labels,
    manifestControls: value.manifestControls,
    manifestFields: value.manifestFields,
    approval: value.approval,
  };
}

function isApproval(value: unknown): value is Approval {
  return (
    isRecord(value) &&
    typeof value.headSha === 'string' &&
    typeof value.headSeenAt === 'string' &&
    (value.labeledAt === null || typeof value.labeledAt === 'string') &&
    (value.baseChangedAt === undefined ||
      value.baseChangedAt === null ||
      typeof value.baseChangedAt === 'string')
  );
}

export type Exec = (args: string[]) => {
  exitCode: number;
  stdout: string;
  stderr: string;
};

function must(result: ReturnType<Exec>, what: string): string {
  if (result.exitCode !== 0)
    throw new Error(`${what} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

type PullRequest = {
  changedFiles: number;
  labels: string[];
  baseSha: string;
  headSha: string;
};

function parsePull(text: string): PullRequest {
  const pull: unknown = JSON.parse(text);
  if (
    isRecord(pull) &&
    typeof pull.changed_files === 'number' &&
    Array.isArray(pull.labels) &&
    isRecord(pull.base) &&
    typeof pull.base.sha === 'string' &&
    isRecord(pull.head) &&
    typeof pull.head.sha === 'string'
  ) {
    const labels = pull.labels.map((label: unknown) =>
      isRecord(label) && typeof label.name === 'string' ? label.name : '',
    );
    return {
      changedFiles: pull.changed_files,
      labels,
      baseSha: pull.base.sha,
      headSha: pull.head.sha,
    };
  }
  throw new Error('reading the pull request failed: unexpected response');
}

type FileEntry = { name: string; previous: string | null; status: string };

function parseFileEntry(line: string): FileEntry {
  const entry: unknown = JSON.parse(line);
  if (
    Array.isArray(entry) &&
    typeof entry[0] === 'string' &&
    (entry[1] === null || typeof entry[1] === 'string') &&
    typeof entry[2] === 'string'
  )
    return { name: entry[0], previous: entry[1], status: entry[2] };
  throw new Error('reading the changed files failed: unexpected response');
}

// A file's text at a commit, through the contents API: the workflow never
// checks out the pull request's code.
function readFileAt(gh: Exec, repo: string, path: string, sha: string) {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return must(
    gh([
      'api',
      '-H',
      'Accept: application/vnd.github.raw+json',
      `repos/${repo}/contents/${encoded}?ref=${sha}`,
    ]),
    `reading ${path} at ${sha}`,
  );
}

// The package.json paths of the pull request whose control fields changed,
// and those fields per path. The base side is the old name of a move, and is
// absent for an added or copied file; the head side is absent for a removed
// file.
function readManifestControls(
  gh: Exec,
  repo: string,
  pull: PullRequest,
  entries: FileEntry[],
): { controls: string[]; fields: Record<string, ManifestChange> } {
  const controls: string[] = [];
  const fields: Record<string, ManifestChange> = {};
  for (const { name, previous, status } of entries) {
    const basePath =
      status === 'added' || status === 'copied' ? null : (previous ?? name);
    const headPath = status === 'removed' ? null : name;
    const baseManifest =
      basePath !== null && isPackageJson(basePath) ? basePath : null;
    const headManifest =
      headPath !== null && isPackageJson(headPath) ? headPath : null;
    if (baseManifest === null && headManifest === null) continue;
    const before =
      baseManifest === null
        ? null
        : readFileAt(gh, repo, baseManifest, pull.baseSha);
    const after =
      headManifest === null
        ? null
        : readFileAt(gh, repo, headManifest, pull.headSha);
    const changed = changedManifestFields(before, after);
    if (changed !== NOT_A_JSON_OBJECT && changed.length === 0) continue;
    for (const path of [headManifest, baseManifest])
      if (path !== null && !controls.includes(path)) {
        controls.push(path);
        fields[path] = changed;
      }
  }
  return { controls, fields };
}

// The pull request's changed paths, labels and package.json controls, from
// the API.
export function readPullRequest(
  gh: Exec,
  repo: string,
  pr: number,
): GuardState {
  const pull = parsePull(
    must(gh(['api', `repos/${repo}/pulls/${pr}`]), 'reading the pull request'),
  );
  // One JSON array per file, so a path with a newline stays one path.
  const entries = must(
    gh([
      'api',
      '--paginate',
      `repos/${repo}/pulls/${pr}/files`,
      '--jq',
      '.[] | [.filename, .previous_filename, .status] | tojson',
    ]),
    'reading the changed files',
  )
    .split('\n')
    .filter(Boolean)
    .map(parseFileEntry);
  // The API lists at most 3000 files; a path it leaves out could be a control.
  if (entries.length < pull.changedFiles)
    throw new Error(
      `the API listed ${entries.length} of the ${pull.changedFiles} files the pull request changes; a maintainer checks it by hand`,
    );
  const files = entries.flatMap(({ name, previous }) =>
    previous ? [name, previous] : [name],
  );
  const manifests = readManifestControls(gh, repo, pull, entries);
  return {
    pr,
    files,
    labels: pull.labels,
    manifestControls: manifests.controls,
    manifestFields: manifests.fields,
    headSha: pull.headSha,
  };
}

// The newest `labeled` event for the label, the newest base change, and the
// earliest check suite of the head commit. No check suite fails closed: GitHub always makes one for
// the push that runs this check.
function readApproval(
  gh: Exec,
  repo: string,
  pr: number,
  headSha: string,
): Approval {
  const times = (args: string[], what: string) =>
    must(gh(['api', '--paginate', ...args]), what)
      .split('\n')
      .filter(Boolean)
      .toSorted((a, b) => Date.parse(a) - Date.parse(b));
  const events = must(
    gh([
      'api',
      '--paginate',
      `repos/${repo}/issues/${pr}/events`,
      '--jq',
      `.[] | select((.event == "labeled" and .label.name == "${LABEL}") or .event == "base_ref_changed") | "\\(.event) \\(.created_at)"`,
    ]),
    'reading the label events',
  )
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(' '));
  const newest = (event: string) =>
    events
      .filter(([name]) => name === event)
      .map(([, at = '']) => at)
      .toSorted((a, b) => Date.parse(a) - Date.parse(b))
      .at(-1) ?? null;
  const what = `reading the check suites of ${headSha}`;
  const [headSeenAt] = times(
    [
      `repos/${repo}/commits/${headSha}/check-suites`,
      '--jq',
      '.check_suites[].created_at',
    ],
    what,
  );
  if (headSeenAt === undefined) throw new Error(`${what} failed: none found`);
  return {
    headSha,
    headSeenAt,
    labeledAt: newest('labeled'),
    baseChangedAt: newest('base_ref_changed'),
  };
}

export type LiveResult = {
  exitCode: 0 | 1 | 2;
  lines: string[];
  errors: string[];
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function runLive(
  gh: Exec,
  opts: { repo: string; pr: number },
): LiveResult {
  try {
    const state = readPullRequest(gh, opts.repo, opts.pr);
    if (
      state.headSha &&
      state.labels.includes(LABEL) &&
      decideGuard(state).exitCode === 1
    )
      state.approval = readApproval(gh, opts.repo, opts.pr, state.headSha);
    const result = decideGuard(state);
    return { ...result, errors: [] };
  } catch (error) {
    return { exitCode: 2, lines: [], errors: [errorMessage(error)] };
  }
}

const gh: Exec = (args) => {
  const run = Bun.spawnSync(['gh', ...args], {
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: run.exitCode,
    stdout: run.stdout.toString(),
    stderr: run.stderr.toString(),
  };
};

function main(): number {
  let values: { input?: string; pr?: string };
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({
      args: process.argv.slice(2),
      allowPositionals: true,
      options: { input: { type: 'string' }, pr: { type: 'string' } },
    }));
  } catch {
    console.error(USAGE);
    return 2;
  }
  const { input, pr } = values;
  if (positionals.length > 0 || (input === undefined) === (pr === undefined)) {
    console.error(USAGE);
    return 2;
  }
  let result: LiveResult;
  if (pr !== undefined) {
    const repo = process.env.GH_REPO;
    const number = Number(pr);
    if (!repo || !Number.isInteger(number)) {
      console.error(`GH_REPO and a numeric --pr are required\n${USAGE}`);
      return 2;
    }
    result = runLive(gh, { repo, pr: number });
  } else {
    try {
      const state = parseGuardState(
        JSON.parse(readFileSync(String(input), 'utf8')),
      );
      result = { ...decideGuard(state), errors: [] };
    } catch (error) {
      result = { exitCode: 2, lines: [], errors: [errorMessage(error)] };
    }
  }
  for (const line of result.lines) console.log(line);
  for (const error of result.errors) console.error(error);
  return result.exitCode;
}

if (import.meta.main) process.exit(main());
