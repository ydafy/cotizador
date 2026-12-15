// Guard for the agent instruction files and the docs: every repository path and
// `bun run` script they cite must exist, so a rename or a moved script cannot
// leave agents or readers following a dead reference. Checked by
// agent-instructions.test.ts.
import { readFileSync } from 'node:fs';
import { posix, join } from 'node:path';

export type InstructionFile = { path: string; text: string };
export type ScriptReference = { workspace: string; script: string };

// Cited paths that are not in the repository. Each needs a reason, and the test
// fails when no instruction file cites it anymore.
export const NOT_IN_REPO: Record<string, string> = {
  'C:/dev/cotizador': 'main checkout on the maintainer machine',
  'C:/dev/cotizador-worktrees/': 'worktree parent on the maintainer machine',
  'cotizador-worktrees/': 'worktree parent, next to the main checkout',
  '%LOCALAPPDATA%/PowerToys': 'per-user PowerToys install folder',
  '.git/worktrees': 'Git worktree registrations, never tracked',
  '.codegraph/': 'local CodeGraph index, gitignored',
  '.codegraph/codegraph.db': 'database of the local CodeGraph index',
  'origin/main': 'Git remote-tracking branch',
  '.coderabbit.yml': 'example of a CodeRabbit file the CLI must not read',
  'Bun.lock': 'example of a path in another case than bun.lock',
  'decision-log.md': 'a file the ADR says this repository does not have',
  '0008-short-title.md': 'example name for a new ADR',
  'quote-card.tsx': 'example of a kebab-case file name',
  'shared/': 'folder of the feature layout for new app code',
};

const PATH_EXTENSION =
  /\.(md|ts|tsx|js|json|jsonc|toml|ya?ml|sql|lock|bru|sh|ps1)$/;
// Placeholders (`<feature>`), shell syntax, and assignments are not paths.
const NOT_A_PATH = /:\/\/|^@|[<>{}$='"]|^\.\w+$/;

const trimPunctuation = (token: string) =>
  token.replace(/^\(+/, '').replace(/[,.;:)]+$/, '');

export function extractPathReferences(markdown: string): string[] {
  const references: string[] = [];
  for (const [, span = ''] of markdown.matchAll(/`([^`\n]+)`/g)) {
    const tokens = span.trim().split(/\s+/);
    if (tokens.length === 1) {
      const token = trimPunctuation(tokens[0] ?? '');
      if (
        (token.includes('/') || PATH_EXTENSION.test(token)) &&
        !NOT_A_PATH.test(token)
      ) {
        references.push(token);
      }
      continue;
    }
    // Inside a command, only a token with a directory is a path claim; the
    // caller keeps those that start at a top-level repository entry.
    for (const raw of tokens) {
      const token = trimPunctuation(raw);
      if (token.includes('/') && !NOT_A_PATH.test(token)) {
        references.push(`${COMMAND_MARK}${token}`);
      }
    }
  }
  for (const [, target = ''] of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (!NOT_A_PATH.test(target) && !target.startsWith('#')) {
      references.push(target.split('#')[0] ?? '');
    }
  }
  return references;
}

const COMMAND_MARK = '\0';

export function extractScriptReferences(markdown: string): ScriptReference[] {
  const references: ScriptReference[] = [];
  const pattern = /\bbun run (?:--filter[ =](\S+) )?([A-Za-z0-9:_.-]+)/g;
  for (const [, filter, script = ''] of markdown.matchAll(pattern)) {
    if (filter?.includes('<')) continue;
    references.push({
      workspace: filter ?? '',
      script: script.replace(/\.+$/, ''),
    });
  }
  return references;
}

export function findBrokenReferences(input: {
  files: InstructionFile[];
  repoFiles: string[];
  scripts: Map<string, Set<string>>;
  notInRepo: Record<string, string>;
}): string[] {
  const files = new Set(input.repoFiles);
  const directories = new Set<string>();
  for (const file of input.repoFiles) {
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++) {
      directories.add(parts.slice(0, i).join('/'));
    }
  }
  const topLevel = new Set(input.repoFiles.map((file) => file.split('/')[0]));
  const basenameCounts = new Map<string, number>();
  for (const file of input.repoFiles) {
    const name = posix.basename(file);
    basenameCounts.set(name, (basenameCounts.get(name) ?? 0) + 1);
  }

  const exists = (candidate: string) => {
    const path = posix.normalize(candidate).replace(/\/$/, '');
    if (path.includes('*')) {
      const glob = new Bun.Glob(path);
      return [...files, ...directories].some((entry) => glob.match(entry));
    }
    return files.has(path) || directories.has(path);
  };

  const problems: string[] = [];
  for (const file of input.files) {
    const directory = posix.dirname(file.path);
    for (const reference of extractPathReferences(file.text)) {
      const inCommand = reference.startsWith(COMMAND_MARK);
      const path = inCommand ? reference.slice(1) : reference;
      if (path in input.notInRepo) continue;
      if (inCommand && !topLevel.has(path.split('/')[0])) continue;
      // A leading slash is an app route (`/privacidad`) unless it starts at a
      // top-level repository entry; then it is a root path such as `/docs/x.md`.
      if (path.startsWith('/')) {
        if (!topLevel.has(path.split('/')[1])) continue;
        if (!exists(path.slice(1))) {
          problems.push(`${file.path}: path \`${path}\` does not exist`);
        }
        continue;
      }
      // A `./` or `../` path resolves only from the citing file. Other paths
      // resolve from the repository root or from the citing file.
      const relative = path.startsWith('./') || path.startsWith('../');
      const bases = relative ? [directory] : ['', directory];
      if (bases.some((base) => exists(posix.join(base, path)))) continue;
      // Docs name a file by itself (`app.json`) when the context says where it
      // lives. That is a valid citation only while exactly one file has that
      // name; a second one makes it ambiguous and a rename makes it dead.
      if (!path.includes('/') && basenameCounts.get(path) === 1) continue;
      problems.push(`${file.path}: path \`${path}\` does not exist`);
    }
    for (const { workspace, script } of extractScriptReferences(file.text)) {
      const label = workspace === '' ? 'the root' : `the ${workspace}`;
      if (!input.scripts.get(workspace)?.has(script)) {
        problems.push(
          `${file.path}: script \`${script}\` is not in ${label} package.json`,
        );
      }
    }
  }
  return [...new Set(problems)];
}

export function findStaleAllowlistEntries(
  files: InstructionFile[],
  notInRepo: Record<string, string>,
): string[] {
  const cited = new Set(
    files.flatMap((file) =>
      extractPathReferences(file.text).map((reference) =>
        reference.replace(COMMAND_MARK, ''),
      ),
    ),
  );
  return Object.keys(notInRepo).filter((path) => !cited.has(path));
}

export function readLineBudget(markdown: string): number | undefined {
  // This repository's note says "this file"; the short form is Selene's.
  const match = /Keep (?:this file|it) at most (\d+) lines/.exec(markdown);
  return match ? Number(match[1]) : undefined;
}

export function countLines(text: string): number {
  return text.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

// Anthropic's guidance for always-loaded instruction files.
const MAX_LINE_BUDGET = 200;

export function checkLineBudget(markdown: string): string | undefined {
  const budget = readLineBudget(markdown);
  if (budget === undefined) return 'no "Keep this file at most N lines" note';
  if (budget > MAX_LINE_BUDGET) {
    return `the budget of ${budget} lines is over the ${MAX_LINE_BUDGET}-line maximum`;
  }
  const lines = countLines(markdown);
  if (lines > budget) return `${lines} lines, over the budget of ${budget}`;
  return undefined;
}

// Tracked and untracked-but-not-ignored files, so a gitignored path counts as
// missing here exactly as it is missing in CI.
export function listRepoFiles(root: string): string[] {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith('GIT_')) env[key] = value;
  }
  const result = Bun.spawnSync(
    ['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, env },
  );
  if (result.exitCode !== 0) {
    throw new Error(`git ls-files failed: ${result.stderr.toString()}`);
  }
  return result.stdout.toString().split('\0').filter(Boolean);
}

// Every AGENTS.md, every Markdown file of our own skills (the ones under
// .agents/skills that the skills CLI does not manage, see skills-lock.json),
// and every Markdown file under docs/, subfolders included.
export function collectInstructionFiles(
  root: string,
  repoFiles: string[],
): InstructionFile[] {
  const lock = JSON.parse(readFileSync(join(root, 'skills-lock.json'), 'utf8'));
  const vendor = new Set(Object.keys(lock.skills));
  return repoFiles
    .filter((file) => {
      if (/^docs\/.+\.md$/.test(file)) return true;
      if (file === 'AGENTS.md' || file.endsWith('/AGENTS.md')) {
        return !file.startsWith('.agents/');
      }
      const skill = /^\.agents\/skills\/([^/]+)\/.+\.md$/.exec(file);
      return skill?.[1] !== undefined && !vendor.has(skill[1]);
    })
    .toSorted()
    .map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
}

type Manifest = { name?: string; scripts?: string[]; workspaces?: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Scripts by workspace: '' is the root package.json, the rest by package name.
export function readWorkspaceScripts(root: string): Map<string, Set<string>> {
  const read = (path: string): Manifest => {
    const parsed: unknown = JSON.parse(readFileSync(join(root, path), 'utf8'));
    if (!isRecord(parsed)) return {};
    const { name, scripts, workspaces } = parsed;
    return {
      name: typeof name === 'string' ? name : undefined,
      scripts: isRecord(scripts) ? Object.keys(scripts) : [],
      workspaces: Array.isArray(workspaces)
        ? workspaces.filter((item) => typeof item === 'string')
        : [],
    };
  };
  const rootManifest = read('package.json');
  const scripts = new Map([['', new Set(rootManifest.scripts)]]);
  for (const pattern of rootManifest.workspaces ?? []) {
    for (const path of new Bun.Glob(`${pattern}/package.json`).scanSync(root)) {
      const manifest = read(path);
      if (manifest.name) {
        scripts.set(manifest.name, new Set(manifest.scripts));
      }
    }
  }
  return scripts;
}
