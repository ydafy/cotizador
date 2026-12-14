// `bun run review:local` (odd/tasks/setup.md, T6b; docs/reviews.md). Runs the
// CodeRabbit CLI on the committed branch against origin/main and, when the
// review completes, stamps the branch's diff in `<git common dir>/coderabbit-cli/`.
// The CLI has its own quota, so a pull request that arrives already reviewed
// spends fewer of the pull request reviews shared with the maintainer's other
// repository.
//
// With --pre-push (first line of .husky/pre-push) it refuses a push that
// changes a critical path without a stamp for the pushed diff: a rule in
// AGENTS.md alone gets skipped. CODERABBIT_CLI_SKIP="<reason>" bypasses it.
//
// The diff is the one coderabbit-gate compares (diffIdAt): the changes against
// origin/main without the .coderabbit.yaml exclusions. A merge of main that
// touches other paths keeps the stamp.
//
// Rounds: when a stamp exists for an earlier commit of the branch, the review
// covers only the commits since that commit (--base-commit; CLI 0.9.9 or later
// accepts a commit that is not pushed). From round 3 it runs no CLI review and
// prints the CODERABBIT_CLI_SKIP push.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

import {
  changedFiles,
  diffIdAt,
  isCriticalPath,
  reviewExcludesAt,
  reviewIncludesAt,
} from '../ci/coderabbit-gate';

export type CliResult = { exitCode: number; stdout: string; stderr: string };

export type Deps = {
  cwd: string;
  // Runs `coderabbit <args>` in `cwd`; throws when the binary cannot start.
  runCli: (args: string[], cwd: string) => CliResult;
  // Git's pre-push lines; read only with --pre-push.
  stdin: () => string;
  env: Record<string, string | undefined>;
  out: (line: string) => void;
  err: (line: string) => void;
  now?: () => Date;
};

const BASE = 'origin/main';
// --committed: the stamp is for the committed diff, so the CLI must not read
// working-copy edits.
const CLI_ARGS = ['review', '--agent', '--committed', '--base', BASE];
// The CLI also ends with `complete` when it skipped the review; only this
// status counts.
const REVIEW_COMPLETED = 'review_completed';
const ROUND_CAP = 2;
const ZERO_SHA = /^0+$/;
const MAX_LISTED = 5;
const PREFIX = 'review-local:';
const HELP = [
  'usage: bun run review:local          review the committed branch against origin/main with the CodeRabbit CLI and stamp its diff',
  '       bun scripts/dev/review-local.ts --pre-push   check the refs Git pushes (stdin); run by .husky/pre-push',
  'CODERABBIT_CLI_SKIP="<reason>" skips the pre-push check and prints the reason. See docs/reviews.md.',
];
const BYPASS = [
  'If `coderabbit doctor` fails or the CLI quota is spent (`coderabbit usage --agent`), push with:',
  '  CODERABBIT_CLI_SKIP="<reason>" git push',
];
// changedFiles compares with the local origin/main: a stale one counts main's
// newer critical files as the branch's.
const STALE_BASE =
  'The paths come from a comparison with origin/main; if it is behind, run `git fetch origin main` and push again.';
const CAP = (round: number) => [
  `${PREFIX} CLI round ${round} of this branch is past the cap of ${ROUND_CAP} rounds (docs/reviews.md); fix only critical or major findings, file the others as an issue, then push with:`,
  `  CODERABBIT_CLI_SKIP="CLI round cap: round ${round}: <what the fix changes>" git push`,
];

// Hooks export GIT_DIR and friends: git must use the repository at cwd.
const GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);

function git(cwd: string, args: string[]): string {
  const run = Bun.spawnSync(['git', ...args], {
    cwd,
    env: GIT_ENV,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (run.exitCode !== 0)
    throw new Error(`git ${args[0]} failed: ${run.stderr.toString().trim()}`);
  return run.stdout.toString().trim();
}

function gitLines(cwd: string, args: string[]): string[] {
  return git(cwd, args)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function fingerprintOf(cwd: string, sha: string): string {
  return diffIdAt(cwd, BASE, sha, reviewExcludesAt(cwd, BASE));
}

// The changed paths that the branch's own .coderabbit.yaml leaves out and
// origin/main's does not: a new exclusion, or a positive filter, which limits
// the review to the paths it matches. The CLI reads the branch's config, so it
// would skip them while the fingerprint, which uses origin/main's exclusions,
// covers them. CodeRabbit matches path_filters without case (icase) and the
// fingerprint does not, so even origin/main's own exclusions skip a path that
// differs from them only in case.
function skippedByBranchConfig(cwd: string, head: string): string[] {
  const base = reviewExcludesAt(cwd, BASE);
  const extra = reviewExcludesAt(cwd, head).filter(
    (path) => !base.includes(path),
  );
  const includes = reviewIncludesAt(cwd, head);
  const mergeBase = git(cwd, ['merge-base', BASE, head]);
  const changed = (paths: string[], excludes: string[], magic: string) =>
    git(cwd, [
      'diff',
      '-z',
      '--name-only',
      '--no-renames',
      mergeBase,
      head,
      '--',
      ...paths,
      ...excludes.map((path) => `:(exclude,${magic})${path}`),
    ])
      .split('\0')
      .filter(Boolean);
  const reviewed = new Set(
    changed(
      includes.length === 0
        ? ['.']
        : includes.map((path) => `:(glob,icase)${path}`),
      [...base, ...extra],
      'glob,icase',
    ),
  );
  return changed(['.'], base, 'glob').filter((path) => !reviewed.has(path));
}

function stampDir(cwd: string): string {
  return join(
    resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir'])),
    'coderabbit-cli',
  );
}

type Stamp = { fingerprint: string; head?: unknown; round?: unknown };

// A stamp counts only when it parses and names the fingerprint it is filed
// under: a truncated or foreign file lets no push through.
function readStamp(dir: string, fingerprint: string): Stamp | undefined {
  const path = join(dir, `${fingerprint}.json`);
  if (!existsSync(path)) return undefined;
  try {
    const stamp: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (
      typeof stamp !== 'object' ||
      stamp === null ||
      !('fingerprint' in stamp) ||
      stamp.fingerprint !== fingerprint
    )
      return undefined;
    return {
      fingerprint,
      head: 'head' in stamp ? stamp.head : undefined,
      round: 'round' in stamp ? stamp.round : undefined,
    };
  } catch {
    return undefined;
  }
}

type Prior = {
  head: string;
  fingerprint: string;
  round: number;
  distance: number;
};

// The stamp of a commit of this branch (HEAD or an ancestor not on
// origin/main) closest to `head`; on equal distance the higher round wins.
function priorStamp(cwd: string, head: string): Prior | undefined {
  const dir = stampDir(cwd);
  if (!existsSync(dir)) return undefined;
  const branch = new Set(gitLines(cwd, ['rev-list', head, `^${BASE}`]));
  let best: Prior | undefined;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const stamp = readStamp(dir, name.slice(0, -'.json'.length));
    const stampHead = stamp?.head;
    if (!stamp || typeof stampHead !== 'string' || !branch.has(stampHead))
      continue;
    const stored = stamp?.round;
    const round =
      typeof stored === 'number' && Number.isInteger(stored) && stored > 0
        ? stored
        : 1;
    const distance =
      stampHead === head
        ? 0
        : Number(git(cwd, ['rev-list', '--count', `${stampHead}..${head}`]));
    if (
      best &&
      (best.distance < distance ||
        (best.distance === distance && best.round >= round))
    )
      continue;
    best = {
      head: stampHead,
      fingerprint: stamp.fingerprint,
      round,
      distance,
    };
  }
  return best;
}

type CliEvent = {
  type?: string;
  status?: string;
  outcome?: string;
  message?: string;
  severity?: string;
  title?: string;
  // The full text of a finding, as the CLI reports it (Markdown).
  comment?: string;
  fileName?: string;
  startLine?: number;
  endLine?: number;
};

// The CLI's --agent output: one JSON event per line, among plain text lines
// such as tips, which are ignored. The first real run, with CLI 0.9.9
// (2026-12-14), matched this format: `finding` events with the fields above
// and a final `complete` event with status `review_completed`.
function parseEvents(stdout: string): CliEvent[] {
  const events: CliEvent[] = [];
  for (const line of stdout.split('\n')) {
    const text = line.trim();
    if (!text.startsWith('{')) continue;
    try {
      const event: unknown = JSON.parse(text);
      if (typeof event === 'object' && event !== null) events.push(event);
    } catch {
      // Not an event.
    }
  }
  return events;
}

function formatFinding(finding: CliEvent): string {
  const { startLine: start, endLine: end } = finding;
  const lines =
    start === undefined
      ? ''
      : end === undefined || end === start
        ? `:${start}`
        : `:${start}-${end}`;
  return `[${finding.severity ?? 'unknown'}] ${finding.fileName ?? '?'}${lines} ${finding.title ?? ''}`.trimEnd();
}

// Write and rename, so an interrupted run never leaves a partial file. The
// temporary name does not end in .json, so priorStamp skips it.
function writeAtomic(path: string, text: string) {
  const partial = `${path}.${process.pid}.tmp`;
  writeFileSync(partial, text);
  renameSync(partial, path);
}

function review(deps: Deps): number {
  const { cwd, out, err } = deps;
  if (git(cwd, ['status', '--porcelain', '--untracked-files=no']) !== '') {
    err(
      `${PREFIX} tracked files have uncommitted changes; commit them first, because the stamp must match the committed diff`,
    );
    return 1;
  }
  const head = git(cwd, ['rev-parse', 'HEAD']);
  const fingerprint = fingerprintOf(cwd, head);
  if (fingerprint === '') {
    out(`${PREFIX} no changes against ${BASE}: nothing to review`);
    return 0;
  }
  const dir = stampDir(cwd);
  if (readStamp(dir, fingerprint)) {
    out(
      `${PREFIX} the diff of ${head} (${fingerprint}) already has a CodeRabbit CLI review`,
    );
    return 0;
  }

  const prior = priorStamp(cwd, head);
  const round = prior ? prior.round + 1 : 1;
  if (round > ROUND_CAP) {
    CAP(round).forEach((line) => err(line));
    return 1;
  }
  // With --committed the CLI reads its config from HEAD, and without
  // .coderabbit.yaml it uses the next name it finds (.coderabbit.yml, ...),
  // whose filters this script never reads.
  if (
    Bun.spawnSync(['git', 'cat-file', '-e', `${head}:.coderabbit.yaml`], {
      cwd,
      env: GIT_ENV,
      stdin: 'ignore',
    }).exitCode !== 0
  ) {
    err(
      `${PREFIX} the branch has no .coderabbit.yaml, so the CodeRabbit CLI would use another configuration that review:local does not check, and the stamp could cover paths it skips`,
    );
    err('Keep .coderabbit.yaml on the branch, or push without a CLI review:');
    err('  CODERABBIT_CLI_SKIP="<reason>" git push');
    return 1;
  }
  // Git pathspecs do not expand braces, but CodeRabbit's matcher does: a
  // branch filter such as `!auth/{check,role}.ts` would skip paths the
  // comparison below cannot see, so braces are refused instead of matched.
  const braced = [
    ...reviewExcludesAt(cwd, head).map((path) => `!${path}`),
    ...reviewIncludesAt(cwd, head),
  ].filter((pattern) => /[{}]/.test(pattern));
  if (braced.length > 0) {
    err(
      `${PREFIX} the branch's .coderabbit.yaml has path filters with braces, which review:local cannot match the way CodeRabbit does, so the stamp could cover paths the CLI skips:`,
    );
    braced.forEach((pattern) => err(`  ${pattern}`));
    err('Write each pattern without braces, or push without a CLI review:');
    err('  CODERABBIT_CLI_SKIP="<reason>" git push');
    return 1;
  }
  const skipped = skippedByBranchConfig(cwd, head);
  if (skipped.length > 0) {
    err(
      `${PREFIX} the CodeRabbit CLI would skip changed paths that the stamp would cover, because the branch's .coderabbit.yaml filters them out (CodeRabbit matches filters without case):`,
    );
    skipped.slice(0, MAX_LISTED).forEach((path) => err(`  ${path}`));
    if (skipped.length > MAX_LISTED)
      err(`  and ${skipped.length - MAX_LISTED} more`);
    err(
      "Move the filter change to its own pull request or fix the path's case, or push without a CLI review:",
    );
    err('  CODERABBIT_CLI_SKIP="<reason>" git push');
    return 1;
  }
  // After a merge commit the commits since the stamp include main's.
  const merges = prior
    ? gitLines(cwd, ['rev-list', '--merges', `${prior.head}..${head}`])
    : [];
  // The commits since the stamp miss what the stamp left out: a stamped head
  // whose diff now has another fingerprint, because origin/main's exclusions
  // changed, needs the whole diff reviewed.
  const covered =
    prior !== undefined &&
    prior.head !== head &&
    fingerprintOf(cwd, prior.head) === prior.fingerprint;
  const baseCommit =
    prior && prior.head !== head && merges.length === 0 && covered
      ? prior.head
      : undefined;
  if (baseCommit !== undefined)
    out(
      `${PREFIX} incremental review (round ${round}) of the commits since ${baseCommit}`,
    );
  else
    out(
      `${PREFIX} full review (round ${round}): ${
        !prior
          ? 'no stamp from an earlier commit of this branch'
          : prior.head === head
            ? 'origin/main moved and changed the diff, HEAD did not'
            : merges.length > 0
              ? `merge commit since ${prior.head}`
              : `the stamp of ${prior.head} covers another diff than ${prior.head} has now, so origin/main's exclusions changed`
      }`,
    );
  const args =
    baseCommit === undefined
      ? CLI_ARGS
      : ['review', '--agent', '--committed', '--base-commit', baseCommit];

  out(
    `${PREFIX} running coderabbit ${args.join(' ')} on ${head} (${fingerprint})`,
  );
  let result: CliResult;
  try {
    result = deps.runCli(args, cwd);
  } catch (error) {
    err(`${PREFIX} coderabbit could not start (${message(error)})`);
    BYPASS.forEach((line) => err(line));
    return 1;
  }
  const events = parseEvents(result.stdout);
  const complete = events.find((event) => event.type === 'complete');
  // The CLI can end with outcome failed, such as when it cannot read the
  // --base-commit from the remote.
  const failed = complete?.outcome === 'failed';
  if (!complete || failed || result.exitCode !== 0) {
    for (const event of events)
      if (event.type === 'error')
        err(`coderabbit: ${event.message ?? 'unknown error'}`);
    if (failed && complete.message) err(`coderabbit: ${complete.message}`);
    const stderr = result.stderr.trim();
    if (stderr !== '') err(`coderabbit: ${stderr}`);
    if (result.exitCode !== 0)
      err(`${PREFIX} coderabbit exited with code ${result.exitCode}`);
    err(
      `${PREFIX} the CodeRabbit CLI review did not complete; no stamp written`,
    );
    return 1;
  }
  if (complete.status !== REVIEW_COMPLETED) {
    err(
      `${PREFIX} the CodeRabbit CLI ended with status "${String(complete.status)}", not "${REVIEW_COMPLETED}"; no stamp written`,
    );
    return 1;
  }

  const findings = events.filter((event) => event.type === 'finding');
  findings.forEach((finding) => out(formatFinding(finding)));
  out(
    `${PREFIX} ${findings.length} finding${findings.length === 1 ? '' : 's'}`,
  );

  // The stamp counts only for the diff the CLI saw: a new commit or a fetch
  // of origin/main during the run can change it.
  const after = git(cwd, ['rev-parse', 'HEAD']);
  const afterFingerprint = fingerprintOf(cwd, after);
  if (afterFingerprint !== fingerprint) {
    err(
      after !== head
        ? `${PREFIX} HEAD changed while the CLI ran (${head} -> ${after}); no stamp written, run it again`
        : `${PREFIX} the comparison with origin/main changed while the CLI ran (${fingerprint} -> ${afterFingerprint}); no stamp written, run it again`,
    );
    return 1;
  }
  mkdirSync(dir, { recursive: true });
  // The one-line summaries are often not enough to fix or answer a finding,
  // and the CLI output is gone after the run. The file ends in .md, so
  // priorStamp never reads it as a stamp.
  const details = join(dir, `${fingerprint}.findings.md`);
  if (findings.length === 0) rmSync(details, { force: true });
  else {
    writeAtomic(
      details,
      [
        `# CodeRabbit CLI findings for ${head} (${fingerprint})`,
        '',
        ...findings.flatMap((finding) => [
          `## ${formatFinding(finding)}`,
          '',
          finding.comment?.trim() || '(no detail in the CLI output)',
          '',
        ]),
      ].join('\n'),
    );
    out(`${PREFIX} full text of the findings: ${details}`);
  }
  writeAtomic(
    join(dir, `${fingerprint}.json`),
    `${JSON.stringify(
      {
        fingerprint,
        head,
        round,
        mode: baseCommit === undefined ? 'full' : 'incremental',
        ...(baseCommit === undefined ? {} : { baseCommit }),
        findings: findings.length,
        reviewedAt: (deps.now?.() ?? new Date()).toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  out(`${PREFIX} stamp written for ${fingerprint} (round ${round})`);
  return 0;
}

// Git's pre-push stdin: `<local ref> <local sha> <remote ref> <remote sha>`
// per ref. No lines means Git pushes nothing (up to date, or every ref
// rejected), so there is nothing to check.
function prePush(deps: Deps): number {
  const { cwd, out, err } = deps;
  const skip = deps.env.CODERABBIT_CLI_SKIP?.trim();
  if (skip) {
    out(`${PREFIX} CODERABBIT_CLI_SKIP: ${skip}; CodeRabbit CLI check skipped`);
    return 0;
  }
  let refused = false;
  let refs = 0;
  try {
    for (const line of deps.stdin().split('\n')) {
      const [localRef, localSha, remoteRef] = line.trim().split(/\s+/);
      if (!localRef || !localSha || !remoteRef) continue;
      refs += 1;
      const branch = localRef.replace(/^refs\/heads\//, '');
      if (ZERO_SHA.test(localSha)) {
        out(`${PREFIX} ${remoteRef}: deletion, nothing to review`);
        continue;
      }
      const critical = changedFiles(cwd, BASE, localSha).filter(isCriticalPath);
      if (critical.length === 0) {
        out(`${PREFIX} ${branch}: no critical path changed`);
        continue;
      }
      const fingerprint = fingerprintOf(cwd, localSha);
      if (fingerprint === '') {
        out(`${PREFIX} ${branch}: nothing for CodeRabbit to review`);
        continue;
      }
      if (readStamp(stampDir(cwd), fingerprint)) {
        out(
          `${PREFIX} ${branch}: CodeRabbit CLI reviewed this diff (${fingerprint})`,
        );
        continue;
      }
      refused = true;
      err(
        `${PREFIX} ${branch} changes critical paths without a CodeRabbit CLI review of its diff (${fingerprint}):`,
      );
      critical.slice(0, MAX_LISTED).forEach((path) => err(`  ${path}`));
      if (critical.length > MAX_LISTED)
        err(`  and ${critical.length - MAX_LISTED} more`);
      // Past the cap, review:local would refuse too.
      const round = (priorStamp(cwd, localSha)?.round ?? 0) + 1;
      if (round > ROUND_CAP) CAP(round).forEach((cap) => err(cap));
      else if (localSha !== git(cwd, ['rev-parse', 'HEAD'])) {
        // review:local reviews HEAD, not the pushed ref.
        err('Check it out and review it with:');
        err(`  git checkout ${branch}`);
        err('  bun run review:local');
      } else {
        err('Review it with:');
        err('  bun run review:local');
      }
      err(STALE_BASE);
      BYPASS.forEach((bypass) => err(bypass));
    }
  } catch (error) {
    err(`${PREFIX} ${message(error)}`);
    BYPASS.forEach((line) => err(line));
    return 1;
  }
  if (refs === 0) out(`${PREFIX} git sent no refs: nothing is pushed`);
  return refused ? 1 : 0;
}

export function main(argv: string[], deps: Deps): number {
  if (argv.length === 1 && argv[0] === '--help') {
    HELP.forEach((line) => deps.out(line));
    return 0;
  }
  if (argv.length === 1 && argv[0] === '--pre-push') return prePush(deps);
  if (argv.length > 0) {
    HELP.forEach((line) => deps.err(line));
    return 2;
  }
  try {
    return review(deps);
  } catch (error) {
    deps.err(`${PREFIX} ${message(error)}`);
    return 1;
  }
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const stdin = argv.includes('--pre-push') ? await Bun.stdin.text() : '';
  const code = main(argv, {
    cwd: process.cwd(),
    runCli: (args, cwd) => {
      const run = Bun.spawnSync(['coderabbit', ...args], {
        cwd,
        env: GIT_ENV,
        stdin: 'ignore',
        stdout: 'pipe',
        stderr: 'pipe',
      });
      return {
        exitCode: run.exitCode,
        stdout: run.stdout.toString(),
        stderr: run.stderr.toString(),
      };
    },
    stdin: () => stdin,
    env: process.env,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  });
  process.exit(code);
}
