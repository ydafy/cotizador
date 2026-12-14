// The `coderabbit-gate` required check (.github/workflows/coderabbit-gate.yml,
// odd/tasks/setup.md T6b). A pull request that changes a critical path passes
// only once a completed CodeRabbit review covers its current head commit. Any
// other pull request passes at once.
//
// What the gate trusts:
// - CodeRabbit's `CodeRabbit` check run (`reviews.review_progress`, on by
//   default). A finished review ends `success` with a summary that starts with
//   REVIEW_COMPLETED and links the pull request; a rate-limited run ends
//   `neutral` and a skipped one `skipped`, so neither counts. CodeRabbit's own
//   check passes in those cases, which is why this gate exists.
// - The base branch's .coderabbit.yaml for the excluded paths, never the pull
//   request's copy: a pull request could exclude its own changes.
// - A review of an older commit of the pull request covers the head when the
//   pull request's own diff, without the excluded paths, has the same
//   `git patch-id` at both: a merge of the base or a change to a generated file
//   needs no new review. A review that started before the base branch changed
//   (retargeted or force-pushed) does not count.
// - The workflow and this script as the pull request has them. A pull request
//   that edits them can pass itself; both paths are critical, so the maintainer
//   reads that diff before merging.
//
// Usage: bun scripts/ci/coderabbit-gate.ts --pr <number> --head <sha> --base <ref>
//   Reads the pull request through gh (GH_REPO, GH_TOKEN) and git. <ref> is the
//   base branch as git knows it, such as origin/main. Needs full history.
// Exit code 0 passes, 1 waits for a review, 2 is a usage, git or API error.

import { parseArgs } from 'node:util';

// Globs as Bun.Glob reads them. A path with an `/auth/` folder is critical too.
export const CRITICAL_PATHS = [
  // Database, RLS and grants.
  'supabase/**',
  // CI, deploys and the checks they run.
  '.github/**',
  'scripts/ci/**',
  // Money.
  'packages/pricing/**',
  // Review and agent rules.
  '.coderabbit.yaml',
  '**/AGENTS.md',
];

const CODERABBIT_APP = 'coderabbitai';
const CHECK_NAME = 'CodeRabbit';
const REVIEW_COMPLETED = 'Result: Success - Review completed';
const NOT_CRITICAL = 'not a critical pull request: no CodeRabbit review needed';
const NOTHING_TO_REVIEW =
  'every change is in .coderabbit.yaml path_filters: nothing for CodeRabbit to review';
const USAGE =
  'usage: bun scripts/ci/coderabbit-gate.ts --pr <number> --head <sha> --base <ref>';

const globs = CRITICAL_PATHS.map((pattern) => new Bun.Glob(pattern));

export function isCriticalPath(path: string): boolean {
  return (
    `/${path}`.includes('/auth/') || globs.some((glob) => glob.match(path))
  );
}

// A check run from `commits/<sha>/check-runs`, with the fields the gate reads.
export type CheckRun = {
  id: number;
  name: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  started_at?: string | null;
  app: { slug: string } | null;
  output: { title: string | null; summary: string | null };
};

export type GateState = {
  pr: number;
  headSha: string;
  // Paths the pull request changes against its base, old and new names of a move.
  files: string[];
  // CodeRabbit check runs on the pull request's commits, newest first.
  checkRuns: CheckRun[];
  // patchIdAt() of the head and of each reviewed commit; '' is an empty diff.
  patchIds: Record<string, string>;
  // When the pull request's base last changed, or null.
  baseChangedAt?: string | null;
};

export type GateResult = { exitCode: 0 | 1; lines: string[] };

// The check runs of a commit hold the reviews of every pull request with that
// head; only CodeRabbit's link in the summary tells them apart.
function linksPullRequest(run: CheckRun, pr: number): boolean {
  const summary = run.output.summary ?? '';
  return [`/pull/${pr}?`, `/pull/${pr})`].some((link) =>
    summary.includes(link),
  );
}

function isCompletedReview(run: CheckRun): boolean {
  return (
    run.app?.slug === CODERABBIT_APP &&
    run.name === CHECK_NAME &&
    run.status === 'completed' &&
    run.conclusion === 'success' &&
    (run.output.summary ?? '').startsWith(REVIEW_COMPLETED)
  );
}

// The commits whose completed review counts, and why each other one does not.
function coveringReviews(state: GateState) {
  const changed = state.baseChangedAt ?? null;
  const reviewed = new Set<string>();
  const notes = new Map<string, string>();
  for (const run of state.checkRuns.filter(isCompletedReview)) {
    const sha = run.head_sha;
    if (!linksPullRequest(run, state.pr))
      notes.set(
        sha,
        `CodeRabbit's review on ${sha} does not link this pull request`,
      );
    else if (
      changed !== null &&
      !(run.started_at && Date.parse(run.started_at) > Date.parse(changed))
    )
      notes.set(
        sha,
        `CodeRabbit reviewed ${sha} before the pull request's base changed at ${changed}`,
      );
    else reviewed.add(sha);
  }
  for (const sha of reviewed) notes.delete(sha);
  return { reviewed: [...reviewed], notes: [...notes.values()] };
}

export function decideGate(state: GateState): GateResult {
  const { headSha: head, patchIds } = state;
  if (!state.files.some(isCriticalPath))
    return { exitCode: 0, lines: [NOT_CRITICAL] };
  const headId = patchIds[head];
  if (headId === '') return { exitCode: 0, lines: [NOTHING_TO_REVIEW] };

  const { reviewed, notes } = coveringReviews(state);
  if (reviewed.includes(head))
    return { exitCode: 0, lines: [`CodeRabbit reviewed ${head}`] };
  const same =
    headId === undefined
      ? undefined
      : reviewed.find((sha) => patchIds[sha] === headId);
  if (same)
    return {
      exitCode: 0,
      lines: [
        `CodeRabbit reviewed ${same}, and the pull request's changes are the same at ${head}`,
      ],
    };

  const latest = state.checkRuns.find((run) => run.head_sha === head);
  const lines = [...notes];
  lines.push(
    latest && latest.conclusion === null
      ? `a CodeRabbit review of ${head} is in progress; this check re-runs when it finishes`
      : `waiting for a CodeRabbit review of ${head}; after fixing its findings, comment \`@coderabbitai review\``,
  );
  if (latest) {
    const title = latest.output.title ? ` (${latest.output.title})` : '';
    lines.push(
      `latest CodeRabbit run on ${head}: ${latest.conclusion ?? latest.status}${title}`,
    );
  }
  return { exitCode: 1, lines };
}

// The paths CodeRabbit never reviews: the `!` entries of reviews.path_filters.
export function reviewExcludes(configText: string): string[] {
  const config: unknown = Bun.YAML.parse(configText);
  const reviews = isRecord(config) ? config.reviews : undefined;
  const filters = isRecord(reviews) ? reviews.path_filters : undefined;
  if (!Array.isArray(filters)) return [];
  return filters
    .filter(
      (filter): filter is string =>
        typeof filter === 'string' && filter.startsWith('!'),
    )
    .map((filter) => filter.slice(1));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// A run without these fields cannot be a completed review, so it is dropped.
function isCheckRun(value: unknown): value is CheckRun {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    typeof value.head_sha === 'string' &&
    typeof value.status === 'string' &&
    (value.conclusion === null || typeof value.conclusion === 'string') &&
    (value.app === null || isRecord(value.app)) &&
    isRecord(value.output)
  );
}

export type Exec = (args: string[]) => {
  exitCode: number;
  stdout: string;
  stderr: string;
};

// Without the variables a Git hook exports (the pre-push hook runs the tests),
// so git uses the repository at `cwd`.
const GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);

function spawn(command: string, cwd: string, stdin?: Uint8Array): Exec {
  return (args) => {
    const result = Bun.spawnSync([command, ...args], {
      cwd,
      env: GIT_ENV,
      stdin: stdin ?? 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });
    return {
      exitCode: result.exitCode,
      stdout: result.stdout.toString(),
      stderr: result.stderr.toString(),
    };
  };
}

function must(result: ReturnType<Exec>, what: string): string {
  if (result.exitCode !== 0)
    throw new Error(`${what} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

function mergeBase(cwd: string, base: string, sha: string): string {
  return must(
    spawn('git', cwd)(['merge-base', base, sha]),
    'git merge-base',
  ).trim();
}

// The paths the pull request changes against its base. -z keeps a non-ASCII
// path unquoted, so it still matches its glob.
export function changedFiles(cwd: string, base: string, head: string) {
  return must(
    spawn(
      'git',
      cwd,
    )([
      'diff',
      '-z',
      '--name-only',
      '--no-renames',
      mergeBase(cwd, base, head),
      head,
    ]),
    'git diff',
  )
    .split('\0')
    .filter(Boolean);
}

// The base branch's exclusions; a base without the file excludes nothing.
function reviewExcludesAt(cwd: string, base: string): string[] {
  const config = spawn('git', cwd)(['show', `${base}:.coderabbit.yaml`]);
  return config.exitCode === 0 ? reviewExcludes(config.stdout) : [];
}

// The stable patch id of the pull request's own diff at `sha` (merge base to
// `sha`, without the excluded paths), or '' for an empty diff. Without context
// lines, a merge of the base keeps it; whitespace counts (`--verbatim`). A text
// diff hides a binary file's content, so the blob ids of binary changes are
// hashed in.
export function patchIdAt(
  cwd: string,
  base: string,
  sha: string,
  excludes: string[],
): string {
  const git = spawn('git', cwd);
  const range = [
    '--no-renames',
    mergeBase(cwd, base, sha),
    sha,
    '--',
    '.',
    ...excludes.map((path) => `:(exclude,glob)${path}`),
  ];
  const diff = Bun.spawnSync(
    ['git', 'diff', '--no-color', '--no-ext-diff', '-U0', ...range],
    { cwd, env: GIT_ENV, stdout: 'pipe', stderr: 'pipe' },
  );
  if (diff.exitCode !== 0)
    throw new Error(`git diff failed: ${diff.stderr.toString().trim()}`);
  const id = spawn('git', cwd, diff.stdout)(['patch-id', '--verbatim']);
  const textId = must(id, 'git patch-id').trim().split(/\s+/)[0] ?? '';
  // `--raw` lines read `:<mode> <mode> <old blob> <new blob> <status>\t<path>`;
  // `--numstat` shows `-\t-` for a binary file.
  const binary = new Set(
    must(git(['diff', '--numstat', '-z', ...range]), 'git diff --numstat')
      .split('\0')
      .filter((entry) => entry.startsWith('-\t-\t'))
      .map((entry) => entry.slice(4)),
  );
  if (binary.size === 0) return textId;
  const blobs = must(
    git(['diff', '--raw', '--no-abbrev', ...range]),
    'git diff --raw',
  )
    .split('\n')
    .filter((line) => binary.has(line.split('\t')[1] ?? ''));
  const hasher = new Bun.CryptoHasher('sha1');
  hasher.update([textId, ...blobs].join('\n'));
  return hasher.digest('hex');
}

// The newest base change of the pull request: a new base branch, or a force
// push to it.
const BASE_CHANGES = `query($owner: String!, $name: String!, $pr: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $pr) {
      timelineItems(last: 1, itemTypes: [BASE_REF_CHANGED_EVENT, BASE_REF_FORCE_PUSHED_EVENT]) {
        nodes {
          ... on BaseRefChangedEvent { createdAt }
          ... on BaseRefForcePushedEvent { createdAt }
        }
      }
    }
  }
}`;

function readBaseChange(gh: Exec, repo: string, pr: number): string | null {
  const [owner = '', name = ''] = repo.split('/');
  const at = must(
    gh([
      'api',
      'graphql',
      '-f',
      `query=${BASE_CHANGES}`,
      '-f',
      `owner=${owner}`,
      '-f',
      `name=${name}`,
      '-F',
      `pr=${pr}`,
      '--jq',
      '.data.repository.pullRequest.timelineItems.nodes[0].createdAt // ""',
    ]),
    'reading base changes',
  ).trim();
  return at === '' ? null : at;
}

function readRuns(gh: Exec, repo: string, sha: string): CheckRun[] {
  const body = must(
    gh([
      'api',
      `repos/${repo}/commits/${sha}/check-runs?check_name=${CHECK_NAME}&filter=all&per_page=100`,
    ]),
    `reading check runs of ${sha}`,
  );
  const parsed: unknown = JSON.parse(body);
  const runs = isRecord(parsed) ? parsed.check_runs : undefined;
  if (!Array.isArray(runs))
    throw new Error(`reading check runs of ${sha} failed: no check_runs`);
  return runs.filter(isCheckRun);
}

export type LiveOptions = {
  repo: string;
  pr: number;
  head: string;
  base: string;
};
export type LiveResult = {
  exitCode: 0 | 1 | 2;
  lines: string[];
  errors: string[];
};

// Reads the pull request through `gh` and git in `cwd`, and decides. The head's
// check runs come first; the other commits, newest first, only until one
// covers the head.
export function runLive(gh: Exec, cwd: string, opts: LiveOptions): LiveResult {
  try {
    const { repo, pr, head, base } = opts;
    const state: GateState = {
      pr,
      headSha: head,
      files: changedFiles(cwd, base, head),
      checkRuns: [],
      patchIds: {},
    };
    if (state.files.some(isCriticalPath)) {
      const excludes = reviewExcludesAt(cwd, base);
      state.patchIds[head] = patchIdAt(cwd, base, head, excludes);
      if (state.patchIds[head] !== '') {
        state.baseChangedAt = readBaseChange(gh, repo, pr);
        state.checkRuns.push(...readRuns(gh, repo, head));
        if (decideGate(state).exitCode !== 0) {
          const commits = must(
            gh([
              'api',
              '--paginate',
              `repos/${repo}/pulls/${pr}/commits`,
              '--jq',
              '.[].sha',
            ]),
            'reading commits',
          )
            .split('\n')
            .map((line) => line.trim())
            .filter((sha) => sha !== '' && sha !== head)
            .toReversed();
          for (const sha of commits) {
            const runs = readRuns(gh, repo, sha);
            state.checkRuns.push(...runs);
            // A commit dropped by a force push is no longer in the history.
            const exists =
              spawn('git', cwd)(['cat-file', '-e', `${sha}^{commit}`])
                .exitCode === 0;
            if (exists && runs.some(isCompletedReview))
              state.patchIds[sha] = patchIdAt(cwd, base, sha, excludes);
            if (decideGate(state).exitCode === 0) break;
          }
        }
      }
    }
    const result = decideGate(state);
    return { ...result, errors: [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, lines: [], errors: [message] };
  }
}

function main(): number {
  let values: Record<string, string | undefined>;
  try {
    ({ values } = parseArgs({
      args: process.argv.slice(2),
      options: {
        pr: { type: 'string' },
        head: { type: 'string' },
        base: { type: 'string' },
      },
    }));
  } catch {
    console.error(USAGE);
    return 2;
  }
  const { head, base } = values;
  const pr = Number(values.pr);
  if (head === undefined || base === undefined || !Number.isInteger(pr)) {
    console.error(USAGE);
    return 2;
  }
  const repo = process.env.GH_REPO;
  if (!repo) {
    console.error(`GH_REPO is required\n${USAGE}`);
    return 2;
  }
  const result = runLive(spawn('gh', process.cwd()), process.cwd(), {
    repo,
    pr,
    head,
    base,
  });
  for (const line of result.lines) console.log(line);
  for (const error of result.errors) console.error(error);
  return result.exitCode;
}

if (import.meta.main) process.exit(main());
