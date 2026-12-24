// Removes a finished worktree under <main checkout>-worktrees/<name>: the
// folder, its registration, and its local branch when that branch is merged
// into origin/main. Run it from the main checkout. Without --yes it only
// prints the plan. See docs/worktrees.md.
//
//   bun run worktree:clean <name>          plan only
//   bun run worktree:clean <name> --yes    do it
//   add --discard-ignored                  also delete ignored files at risk
//   bun run worktree:clean --stale-stacks [--yes]   only the stale stacks
//
// Before it moves the worktree, it destroys every Supabase stack whose
// project root is the worktree (`supabase stack destroy`, which deletes the
// stack's local data). --stale-stacks destroys the stacks of this repository
// (the main checkout or a folder under <main checkout>-worktrees) that are
// not running and whose branch is not checked out in their folder. It never
// runs `supabase stack prune`, which spans every project on the machine.
// When the Supabase CLI or Docker does not answer, it refuses.
//
// It refuses uncommitted or untracked work, the branch of an open pull
// request, a detached HEAD outside origin/main, the main checkout, and a
// folder outside <main checkout>-worktrees/. It also refuses ignored files
// that exist only in the worktree, unless --discard-ignored: it skips
// regenerable output, links, and files byte-identical to the main checkout's
// copy, walks ignored folders file by file up to WALK_BUDGET entries, and
// prints only paths. Git follows an ignored link (a junction on Windows) and
// deletes its target's files, so the command unlinks such links before
// `git worktree remove`, and recreates them if it moves the worktree back. It first moves the worktree with
// `git worktree move` to <main checkout>-worktrees/.trash/<name>-<hash>, so a
// folder a process holds is refused before anything is deleted, then runs
// `git worktree remove` there. A folder in .trash/ that git dropped but could
// not delete is a leftover: every run deletes it, with a warning, and only
// warns when it cannot. A worktree still registered in .trash/ under the
// target's trash name is removed there when the target is gone. Every other
// folder without a registration is refused. It also refuses when the link
// scan cannot finish within WALK_BUDGET entries, even with --discard-ignored.
//
// When the move fails with --yes because a process holds the folder, it finds
// those processes with PowerToys File Locksmith, climbs from each one only
// through parents that also hold it, and closes those trees with
// `taskkill /T /F`, printing every process in them. It closes nothing when
// one of them is this command, one of its ancestors, or a Windows system
// process. It waits for them to exit, then tries the move up to 3 times.
// Without --yes the plan lists them. Without File Locksmith it fails as
// before.
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

export const USAGE = [
  'usage: bun run worktree:clean <name> [--yes] [--discard-ignored]',
  '       bun run worktree:clean --stale-stacks [--yes]',
].join('\n');

const HELP = `${USAGE}

Removes the worktree <main checkout>-worktrees/<name> (a name, or a path to it),
prunes its registration, and deletes its local branch when the branch is merged
into origin/main (checked after git fetch). It moves the worktree to
<main checkout>-worktrees/.trash/ before removing it, so a folder that a
terminal, editor or agent session holds is refused before anything is deleted.
Folders left in .trash/ by a removal that stopped halfway are deleted on the
next run, and a worktree left registered there is removed when you name it
again. Without --yes it prints the plan. Run it from the main checkout.

It refuses to delete ignored files that exist only in the worktree, such as
a local environment file edited there, and lists their paths. It skips
regenerable output (node_modules, .turbo, dist, test reports, the native
projects apps/mobile/android and apps/mobile/ios, logs and the like), links,
and files byte-identical to the main checkout's copy, and checks ignored
folders file by file. --discard-ignored deletes them anyway, with a warning.
It unlinks ignored links before the removal, because git would delete the
files of their targets, and recreates them if it moves the worktree back.
When it cannot check every link within 2000 entries, it refuses even with
--discard-ignored: delete the folders it names by hand.

Before the move, it destroys every Supabase stack whose project root is the
worktree, one per branch used there, with supabase stack destroy --stack <id>
--yes. Rows added by hand are lost for good:
bun run db:reset rebuilds only what the migrations create.
If a stack cannot be destroyed, it stops before the move, and the stacks it
already destroyed stay destroyed. When the Supabase CLI or Docker does not
answer, it refuses and changes nothing.

--stale-stacks lists the Supabase stacks of this repository, whose project
root is the main checkout or a folder under <main checkout>-worktrees. It
keeps the stack of each branch checked out in its folder and every running
stack, and prints why and whether a checked-out one runs. With --yes it
destroys the others with their local data. It never runs
supabase stack prune, which destroys stacks of every project on the machine.

With --yes, when the move fails because a process holds the folder, it closes
the process trees that hold it, found with PowerToys File Locksmith, prints
every process in them, waits for them to exit, and tries the move again, up
to 3 times. It climbs from each process only through parents that also hold
the folder. Closing a tree force-closes all its child processes, even those
that do not hold the folder, such as the tools of an agent session. It closes
processes only for the worktree you name, never for a folder left in .trash/.
It closes nothing when one of them is this command, one of its ancestors, or a
Windows system process. Without --yes the plan lists them. Without File
Locksmith it fails as before.
See docs/worktrees.md.
`;

export interface Worktree {
  path: string;
  head: string;
  branch: string | null;
}

export interface CleanInput {
  /** Absolute target path with forward slashes */
  target: string;
  mainRoot: string;
  currentRoot: string;
  worktrees: Worktree[];
  /**
   * Entries under trashDir(mainRoot) that are not registered worktrees: what
   * a removal that stopped halfway left, after git checked it.
   */
  leftovers: string[];
  /** The folder exists on disk */
  present: boolean;
  /**
   * The folder at the target's place in the trash exists on disk. Read only
   * when the target is gone and unregistered and a worktree is registered
   * there: a removal that stopped after the move.
   */
  trashedPresent?: boolean;
  /** `git status --porcelain` lines, or null when git could not read them */
  status: string[] | null;
  headMerged: boolean;
  branchMerged: boolean;
  /** Open pull request numbers of the branch, or the error of gh */
  openPullRequests: number[] | string;
  /**
   * Ignored files and folders that exist only in the worktree, relative to
   * it; the error of git when it could not list them
   */
  ignored: string[] | string;
  /** --discard-ignored: delete the ignored files at risk */
  discardIgnored: boolean;
  /** Ignored links in the worktree, relative to it: unlinked before removal */
  links: string[];
  /**
   * Where the link scan did not finish within WALK_BUDGET entries or could
   * not read a folder: ignored folders relative to the worktree, or the
   * worktree itself when git could not list the ignored files. Git may follow
   * a link there that the command never found, so the removal is refused.
   */
  unscanned: string[];
  /**
   * The Supabase stacks whose project root is the worktree, destroyed before
   * the move; why they could not be read when the CLI or Docker failed
   */
  stacks: Stack[] | string;
}

/** A stack as `supabase stack list --output-format json` reports it. */
export interface Stack {
  id: string;
  /** As the CLI prints it: with backslashes on Windows */
  projectRoot: string;
  branch: string | null;
  /** The CLI reached its owner, or Docker runs one of its containers */
  running: boolean;
}

export interface CleanPlan {
  blockers: string[];
  warnings: string[];
  steps: string[];
}

export type ParsedArgs =
  | { kind: 'run'; target: string; apply: boolean; discardIgnored: boolean }
  | { kind: 'stale-stacks'; apply: boolean }
  | { kind: 'help' }
  | { kind: 'error'; message: string };

export function parseArgs(args: string[]): ParsedArgs {
  let apply = false;
  let discardIgnored = false;
  let staleStacks = false;
  const targets: string[] = [];
  for (const arg of args) {
    if (arg === '--help' || arg === '-h') return { kind: 'help' };
    if (arg === '--yes') apply = true;
    else if (arg === '--discard-ignored') discardIgnored = true;
    else if (arg === '--stale-stacks') staleStacks = true;
    else if (arg.startsWith('-'))
      return { kind: 'error', message: `unknown option: ${arg}` };
    else targets.push(arg);
  }
  if (staleStacks)
    return targets.length > 0 || discardIgnored
      ? {
          kind: 'error',
          message:
            '--stale-stacks takes no worktree name and no --discard-ignored',
        }
      : { kind: 'stale-stacks', apply };
  const [target] = targets;
  if (targets.length !== 1 || target === undefined)
    return { kind: 'error', message: 'name one worktree' };
  return { kind: 'run', target, apply, discardIgnored };
}

export function parseWorktrees(porcelain: string): Worktree[] {
  return porcelain
    .split(/\r?\n\r?\n/)
    .map((block) => block.split(/\r?\n/))
    .flatMap((lines) => {
      const first = lines[0];
      if (!first?.startsWith('worktree ')) return [];
      const branch = lines.find((line) => line.startsWith('branch '));
      return [
        {
          path: first.slice('worktree '.length).trim(),
          head: lines.find((line) => line.startsWith('HEAD '))?.slice(5) ?? '',
          branch: branch
            ? branch.slice('branch refs/heads/'.length).trim()
            : null,
        },
      ];
    });
}

const slashes = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '');
const normalize = (path: string) => slashes(path).toLowerCase();

/** Windows paths: slash direction, trailing slashes and case do not matter. */
const samePath = (a: string, b: string) => normalize(a) === normalize(b);
const isStrictlyInside = (path: string, dir: string) =>
  normalize(path).startsWith(`${normalize(dir)}/`);

/** A bare name lives under <main>-worktrees; anything else is a path. */
export function resolveTarget(arg: string, mainRoot: string, cwd: string) {
  if (/[\\/]/.test(arg) || arg === '.' || arg === '..')
    return slashes(resolve(cwd, arg));
  return `${slashes(mainRoot)}-worktrees/${arg}`;
}

/** Where the command moves a worktree before `git worktree remove`. */
export const trashDir = (mainRoot: string) =>
  `${slashes(mainRoot)}-worktrees/.trash`;

/**
 * The trash entry of a worktree: <basename>-<8 hex chars of the sha256 of
 * its path relative to <main>-worktrees, with forward slashes, lowercased>.
 * The basename part is capped at 64 characters. One bounded path component,
 * unique per target: nested worktrees that share
 * a basename never share an entry, so the resume path in worktreeToRemove
 * only matches the worktree that came from this exact target.
 */
export function trashDestination(mainRoot: string, path: string) {
  const full = normalize(path);
  const base = `${normalize(mainRoot)}-worktrees/`;
  const relative = full.startsWith(base) ? full.slice(base.length) : full;
  const hash = createHash('sha256').update(relative).digest('hex').slice(0, 8);
  // 64 + 1 + 8 characters stay far below the 255-character limit of a path
  // component; the hash covers the full path, so the name stays unique.
  const name = (relative.split('/').at(-1) ?? '').slice(0, 64);
  return `${trashDir(mainRoot)}/${name}-${hash}`;
}

export interface WorktreeToRemove {
  worktree: Worktree;
  /** Its folder exists on disk */
  present: boolean;
  /** It continues a removal that stopped after moving it to the trash */
  resumed: boolean;
}

/**
 * The registered worktree that a run removes: the target's, or, when the
 * target is gone and unregistered, the worktree registered at the target's
 * place in the trash. A run that stopped between the move and the removal
 * leaves it there.
 */
export function worktreeToRemove(
  input: Pick<
    CleanInput,
    'target' | 'mainRoot' | 'worktrees' | 'present' | 'trashedPresent'
  >,
): WorktreeToRemove | null {
  const own = input.worktrees.find((wt) => samePath(wt.path, input.target));
  if (own) return { worktree: own, present: input.present, resumed: false };
  if (input.present) return null;
  const dest = trashDestination(input.mainRoot, input.target);
  const trashed = input.worktrees.find((wt) => samePath(wt.path, dest));
  if (!trashed) return null;
  return {
    worktree: trashed,
    present: input.trashedPresent ?? false,
    resumed: true,
  };
}

/** Build, cache and tool folders that a command regenerates. */
const REGENERABLE_FOLDERS = new Set([
  'node_modules',
  '.turbo',
  'dist',
  'coverage',
  '.expo',
  '.expo-shared',
  'web-build',
  'test-results',
  'playwright-report',
  'blob-report',
  '.codegraph',
  '.atl',
]);
const REGENERABLE_PREFIXES = [
  '.husky/_/',
  'supabase/.branches/',
  'supabase/.temp/',
  'apps/mobile/android/',
  'apps/mobile/ios/',
];
const REGENERABLE_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

function isRegenerable(entry: string) {
  const path = entry.replace(/\/+$/, '');
  const segments = path.split('/');
  const last = segments.at(-1) ?? '';
  return (
    segments.some((segment) => REGENERABLE_FOLDERS.has(segment)) ||
    REGENERABLE_PREFIXES.some((prefix) => `${path}/`.startsWith(prefix)) ||
    last.endsWith('.tsbuildinfo') ||
    last.endsWith('.log') ||
    REGENERABLE_FILES.has(last)
  );
}

/** Entries a walk reads at most, across all folders of one worktree. */
export const WALK_BUDGET = 2000;

/** The disk as the walk sees it, with paths relative to the worktree. */
export interface IgnoredFs {
  /** What lstat finds at the path, never following a link; null when unreadable */
  kind(path: string): 'dir' | 'file' | 'link' | null;
  /** The names in the folder, or null when it cannot be read; '' is the top */
  readdir(path: string): string[] | null;
  /** The file holds the same bytes as the main checkout's copy */
  isIdenticalToMain(path: string): boolean;
}

/**
 * Walks folders, in name order, under one budget shared by every walk:
 * collects the links it finds without following them, skips regenerable
 * output by its full path, and returns the files at risk, or null when the
 * folder could not be walked whole within the budget.
 */
function walker(fs: IgnoredFs, budget: number, skipGit: boolean) {
  let left = budget;
  const links: string[] = [];
  const walk = (dir: string): string[] | null => {
    // null: the budget ran out or a folder could not be read, so links past
    // that point were never found.
    if (left <= 0) return null;
    const names = fs.readdir(dir);
    if (names === null) return null;
    const found: string[] = [];
    for (const name of names.toSorted()) {
      if (skipGit && name === '.git') continue;
      if (left <= 0) return null;
      left -= 1;
      const path = dir ? `${dir}/${name}` : name;
      const kind = fs.kind(path);
      if (kind === 'link') links.push(path);
      else if (kind === 'dir') {
        if (isRegenerable(`${path}/`)) continue;
        const inside = walk(path);
        if (inside === null) return null;
        found.push(...inside);
      } else if (!isRegenerable(path) && !fs.isIdenticalToMain(path))
        found.push(path);
    }
    return found;
  };
  return { walk, links };
}

/**
 * Sorts the entries of `git ls-files --others --ignored --exclude-standard
 * --directory` (a folder ends with a slash). A link goes to `links`, without
 * its slash, even when its name is regenerable: git deletes the files of its
 * target. Regenerable output is skipped, and so is a file that
 * isIdenticalToMain finds byte-identical to the main checkout's copy. A
 * folder is walked with the same rules, its links collected and its files at
 * risk listed one by one. A folder it cannot walk whole, past the budget or
 * unreadable, counts at risk as a whole and goes to `unscanned`.
 */
export function classifyIgnored(
  entries: string[],
  fs: IgnoredFs,
  budget = WALK_BUDGET,
): { atRisk: string[]; links: string[]; unscanned: string[] } {
  const { walk, links } = walker(fs, budget, false);
  const atRisk: string[] = [];
  const unscanned: string[] = [];
  for (const entry of entries) {
    const path = entry.replace(/\/+$/, '');
    const kind = fs.kind(path);
    if (kind === 'link') links.push(path);
    else if (isRegenerable(entry)) continue;
    else if (entry.endsWith('/') || kind === 'dir') {
      const inside = walk(path);
      if (inside === null) {
        atRisk.push(`${path}/`);
        unscanned.push(`${path}/`);
      } else atRisk.push(...inside);
    } else if (!fs.isIdenticalToMain(path)) atRisk.push(entry);
  }
  return { atRisk, links, unscanned };
}

/**
 * The links in the worktree, found from its top when git cannot list the
 * ignored files: never inside .git or regenerable output, and only within
 * the budget. `truncated` says the walk stopped at the budget or at a
 * folder it could not read, so links past that point were never found.
 */
export function findLinks(
  fs: Pick<IgnoredFs, 'kind' | 'readdir'>,
  budget = WALK_BUDGET,
): { links: string[]; truncated: boolean } {
  const { walk, links } = walker(
    { ...fs, isIdenticalToMain: () => true },
    budget,
    true,
  );
  const truncated = walk('') === null;
  return { links, truncated };
}

const MAX_LISTED = 10;

const isEnv = (path: string) =>
  (path.replace(/\/+$/, '').split('/').at(-1) ?? '').startsWith('.env');

/** Environment files first, then git's order; at most MAX_LISTED. */
function listIgnored(paths: string[]) {
  const sorted = [
    ...paths.filter(isEnv),
    ...paths.filter((path) => !isEnv(path)),
  ];
  const more = sorted.length - MAX_LISTED;
  return `${sorted.slice(0, MAX_LISTED).join(', ')}${more > 0 ? ` (and ${more} more)` : ''}`;
}

const refused = (blocker: string): CleanPlan => ({
  blockers: [blocker],
  warnings: [],
  steps: [],
});

export function planWorktreeClean(input: CleanInput): CleanPlan {
  const { target, mainRoot } = input;
  if (!samePath(input.currentRoot, mainRoot))
    return refused(
      `run it from the main checkout ${mainRoot}, not from ${input.currentRoot}`,
    );
  if (samePath(target, mainRoot))
    return refused(`${target} is the main checkout`);
  if (!isStrictlyInside(target, `${mainRoot}-worktrees`))
    return refused(`${target} is outside ${mainRoot}-worktrees/`);

  const { leftovers } = input;
  const contained = leftovers.flatMap((entry) =>
    input.worktrees
      .filter((wt) => isStrictlyInside(wt.path, entry))
      .map((wt) => `${entry} contains the worktree ${wt.path}`),
  );
  if (contained.length > 0)
    return { blockers: contained, warnings: [], steps: [] };
  const leftoverWarnings = leftovers.map(
    (entry) =>
      `${entry} is left over from a removal that stopped halfway, after git checked it for uncommitted work`,
  );
  const leftoverSteps = leftovers.map(
    (entry) => `delete the leftover folder ${entry}`,
  );

  const found = worktreeToRemove(input);
  const worktree = found?.worktree;
  if (
    !worktree &&
    (leftovers.some((entry) => samePath(entry, target)) ||
      (!input.present && leftovers.length > 0))
  )
    return {
      blockers: [],
      warnings: leftoverWarnings,
      steps: [...leftoverSteps, 'git worktree prune'],
    };
  if (!worktree && input.present)
    return refused(
      `${target} is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune`,
    );
  if (!found || !worktree)
    return refused(`${target} is not a worktree of this repository`);

  const { present, resumed } = found;
  const blockers: string[] = [];
  const warnings = [...leftoverWarnings];
  if (resumed)
    warnings.push(
      `${target} is gone: continuing a removal that stopped after moving it to ${worktree.path}`,
    );
  const shown = resumed ? worktree.path : target;
  const inTrash = isStrictlyInside(worktree.path, trashDir(mainRoot));
  const dest = trashDestination(mainRoot, worktree.path);
  if (
    present &&
    !inTrash &&
    input.worktrees.some((wt) => samePath(wt.path, dest))
  )
    blockers.push(`${dest} is a registered worktree: remove it first`);
  if (input.status === null)
    blockers.push(`could not read the git status of ${shown}`);
  else if (input.status.length > 0)
    blockers.push(
      `uncommitted changes in ${shown}: ${input.status
        .map((line) => line.slice(3))
        .join(', ')}`,
    );
  // Git could not list the ignored files and the link scan from the top did
  // not finish: only fixing git lets the command check every link.
  const gitCut =
    typeof input.ignored === 'string' && input.unscanned.length > 0;
  if (typeof input.ignored === 'string') {
    if (gitCut)
      blockers.push(
        `could not list the ignored files of ${shown}: ${input.ignored}`,
      );
    else if (input.discardIgnored)
      warnings.push(
        `could not list the ignored files of ${shown}: ${input.ignored}: they are deleted unchecked`,
      );
    else
      blockers.push(
        `could not list the ignored files of ${shown}: ${input.ignored}: add --discard-ignored to delete them unchecked`,
      );
  } else if (input.ignored.length > 0) {
    const listed = listIgnored(input.ignored);
    if (input.discardIgnored)
      warnings.push(
        `deletes ignored files that exist only in ${shown}: ${listed}`,
      );
    else
      blockers.push(
        `ignored files that exist only in ${shown} would be deleted: ${listed}: move them out, or add --discard-ignored to delete them`,
      );
  }
  // Even with --discard-ignored: git follows a link it finds while it
  // removes the worktree, and deletes the files of the link's target.
  if (input.unscanned.length > 0)
    blockers.push(
      `could not check every link in ${shown} within ${WALK_BUDGET} entries: a link git follows during the removal can delete files outside the worktree; ${
        gitCut
          ? 'fix the git error above'
          : `delete the ignored folders by hand (${listIgnored(input.unscanned)})`
      } and run the command again`,
    );
  const { stacks } = input;
  if (typeof stacks === 'string')
    blockers.push(`could not check the Supabase stacks of ${shown}: ${stacks}`);
  else if (stacks.length > 0) warnings.push(destroysData(stacks, shown));
  const { branch } = worktree;
  if (branch === null) {
    if (!input.headMerged)
      blockers.push(
        `detached HEAD ${worktree.head.slice(0, 7)} is not merged into origin/main`,
      );
  } else {
    if (typeof input.openPullRequests === 'string')
      blockers.push(
        `could not check the open pull requests of branch ${branch}: ${input.openPullRequests}`,
      );
    else if (input.openPullRequests.length > 0)
      blockers.push(
        `branch ${branch} has an open pull request: ${input.openPullRequests
          .map((n) => `#${n}`)
          .join(', ')}`,
      );
    if (!input.branchMerged)
      warnings.push(
        `branch ${branch} is not merged into origin/main: it is kept`,
      );
  }

  const removedFrom = inTrash ? worktree.path : dest;
  const unlinks = input.links.map(
    (link) =>
      `unlink ${removedFrom}/${link} (its target outside the worktree is kept)`,
  );
  const removal = !present
    ? []
    : [
        ...(inTrash ? [] : [`git worktree move ${worktree.path} ${dest}`]),
        ...unlinks,
        `git worktree remove ${removedFrom}`,
      ];
  // Before the move: the stack's containers can hold files of the folder.
  const stackSteps =
    typeof stacks === 'string'
      ? []
      : stacks.map(
          (stack) =>
            `${destroyCommand(stack)} (${branchOf(stack)}, ${stack.running ? 'running' : 'stopped'})`,
        );
  const steps = [
    ...leftoverSteps,
    ...stackSteps,
    ...removal,
    'git worktree prune',
    ...(branch && input.branchMerged
      ? [`git branch -D ${branch} (merged into origin/main)`]
      : []),
  ];
  return { blockers, warnings, steps };
}

const destroyCommand = (stack: Stack) =>
  `supabase stack destroy --stack ${stack.id} --yes`;
const branchOf = (stack: Stack) =>
  stack.branch === null ? 'no branch' : `branch ${stack.branch}`;

/** The warning that destroying the stacks deletes their local data. */
function destroysData(stacks: unknown[], owner: string) {
  const one = stacks.length === 1;
  return `destroys ${stacks.length} Supabase ${one ? 'stack' : 'stacks'} of ${owner} with ${one ? 'its' : 'their'} local data: rows added by hand are lost for good, and bun run db:reset rebuilds only what the migrations create`;
}

/**
 * The stacks in the output of `supabase stack list --output-format json`,
 * which is `{"stacks":[{"id","project_root","branch_context","owner"}]}`, or
 * null when the output has another shape. A stack is running when the CLI
 * reached its owner.
 */
export function parseStackList(output: string): Stack[] | null {
  try {
    const listed = fieldOf(JSON.parse(output), 'stacks');
    if (listed === null) return [];
    if (!Array.isArray(listed)) return null;
    const stacks: Stack[] = [];
    for (const entry of listed as unknown[]) {
      const id = fieldOf(entry, 'id');
      const projectRoot = fieldOf(entry, 'project_root');
      if (typeof id !== 'string' || id === '') return null;
      if (typeof projectRoot !== 'string' || projectRoot === '') return null;
      const context = fieldOf(entry, 'branch_context');
      stacks.push({
        id,
        projectRoot,
        branch:
          typeof context === 'string' && context !== ''
            ? context.replace(/^refs\/heads\//, '')
            : null,
        running: fieldOf(entry, 'owner') === 'reachable',
      });
    }
    return stacks;
  } catch {
    return null;
  }
}

/**
 * Marks running the stacks whose id `docker ps --format
 * '{{.Label "com.supabase.stack"}}'` printed: one stack id per container,
 * an empty line for a container of no stack.
 */
export function markRunning(stacks: Stack[], dockerPs: string): Stack[] {
  const ids = new Set(dockerPs.split(/\r?\n/).map((line) => line.trim()));
  return stacks.map((stack) => ({
    ...stack,
    running: stack.running || ids.has(stack.id),
  }));
}

/**
 * The project root is the main checkout or a folder under
 * <main checkout>-worktrees. A project nested in the main checkout, or
 * anywhere else, may belong to someone else and is never touched.
 */
export const inRepositoryScope = (projectRoot: string, mainRoot: string) =>
  samePath(projectRoot, mainRoot) ||
  isStrictlyInside(projectRoot, `${mainRoot}-worktrees`);

export interface StackDecision {
  stack: Stack;
  reason: string;
}

/**
 * Sorts the stacks of this repository, in their order, and leaves out every
 * other stack. A stack is kept when its branch is checked out in its folder,
 * by the main checkout or a worktree whose folder exists, or when it runs.
 * A kept checked-out stack says whether it runs, so a forgotten one shows.
 * Every other stack of this repository is stale.
 */
export function planStaleStacks(input: {
  mainRoot: string;
  worktrees: Worktree[];
  stacks: Stack[];
  folderExists: (path: string) => boolean;
}): { kept: StackDecision[]; stale: StackDecision[] } {
  const kept: StackDecision[] = [];
  const stale: StackDecision[] = [];
  for (const stack of input.stacks) {
    if (!inRepositoryScope(stack.projectRoot, input.mainRoot)) continue;
    const current = input.worktrees.some(
      (wt) =>
        wt.branch === stack.branch &&
        samePath(wt.path, stack.projectRoot) &&
        // git lists a deleted worktree folder until it is pruned
        input.folderExists(wt.path),
    );
    if (current)
      kept.push({
        stack,
        reason: stack.running
          ? `its branch is checked out there, running: stop it with supabase stack stop --stack ${stack.id} when you are done`
          : 'its branch is checked out there, stopped',
      });
    else if (stack.running)
      kept.push({
        stack,
        reason: `running: stop it with supabase stack stop --stack ${stack.id}, then run this command again`,
      });
    else if (!input.folderExists(stack.projectRoot))
      stale.push({ stack, reason: 'its folder no longer exists' });
    else
      stale.push({
        stack,
        reason: 'its branch is no longer checked out there',
      });
  }
  return { kept, stale };
}

export interface ProcessInfo {
  pid: number;
  parentPid: number;
  name: string;
  /** Empty when Windows does not show it */
  commandLine: string;
}

const isPid = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** The property of a parsed JSON object, or undefined. */
const fieldOf = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null && key in value
    ? Reflect.get(value, key)
    : undefined;

/**
 * The PIDs in the output of `FileLocksmithCLI.exe --json <dir>`, which is
 * `{"processes":[{"pid":12204,"name":"bun.exe","user":"...","files":[...]}]}`,
 * or null when the output has another shape.
 */
export function parseLocksmith(output: string): number[] | null {
  try {
    const processes = fieldOf(JSON.parse(output), 'processes');
    if (!Array.isArray(processes)) return null;
    const pids = processes.map((entry: unknown) => fieldOf(entry, 'pid'));
    return pids.every(isPid) ? pids : null;
  } catch {
    return null;
  }
}

/**
 * The processes in the output of `Get-CimInstance Win32_Process | Select
 * ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json`, by PID, or
 * null when the output has another shape. ConvertTo-Json prints a single
 * process as an object instead of a list.
 */
export function parseProcesses(
  output: string,
): Map<number, ProcessInfo> | null {
  try {
    const parsed: unknown = JSON.parse(output);
    const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
    const processes = new Map<number, ProcessInfo>();
    for (const entry of list) {
      const pid = fieldOf(entry, 'ProcessId');
      const parentPid = fieldOf(entry, 'ParentProcessId');
      if (!isPid(pid) || !isPid(parentPid)) return null;
      const name = fieldOf(entry, 'Name');
      const commandLine = fieldOf(entry, 'CommandLine');
      processes.set(pid, {
        pid,
        parentPid,
        name: typeof name === 'string' ? name : '',
        commandLine: typeof commandLine === 'string' ? commandLine : '',
      });
    }
    return processes;
  } catch {
    return null;
  }
}

/**
 * The process and its ancestors by parent PID. The climb stops at a PID it
 * already saw (PID 0 is its own parent) and keeps a parent missing from the
 * snapshot as the last one.
 */
export function ancestryOf(pid: number, processes: Map<number, ProcessInfo>) {
  const seen = new Set<number>();
  let current: number | undefined = pid;
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    current = processes.get(current)?.parentPid;
  }
  return seen;
}

/** `ancestor` is a strict ancestor of `pid` in the snapshot. */
function isAncestor(
  ancestor: number,
  pid: number,
  processes: Map<number, ProcessInfo>,
) {
  return ancestor !== pid && ancestryOf(pid, processes).has(ancestor);
}

/**
 * Every descendant of the process in the snapshot, depth first with children
 * in PID order: what `taskkill /T` closes with it. A cycle ends at a PID it
 * already saw.
 */
export function descendantsOf(
  pid: number,
  processes: Map<number, ProcessInfo>,
): ProcessInfo[] {
  const children = new Map<number, ProcessInfo[]>();
  for (const p of processes.values())
    if (p.pid !== p.parentPid)
      children.set(p.parentPid, [...(children.get(p.parentPid) ?? []), p]);
  const seen = new Set([pid]);
  const found: ProcessInfo[] = [];
  const visit = (parent: number) => {
    const below = (children.get(parent) ?? []).toSorted(
      (a, b) => a.pid - b.pid,
    );
    for (const child of below) {
      if (seen.has(child.pid)) continue;
      seen.add(child.pid);
      found.push(child);
      visit(child.pid);
    }
  };
  visit(pid);
  return found;
}

/** The System Idle Process and System: never closed. */
const SYSTEM_PIDS = new Set([0, 4]);

export interface KillTree {
  /** The process `taskkill /T` closes with its descendants */
  root: ProcessInfo;
  /** Every descendant of the root in the snapshot, locking or not */
  descendants: ProcessInfo[];
}

export interface KillPlan {
  trees: KillTree[];
  /**
   * Lockers never closed: this command, an ancestor, a Windows system
   * process, or in a tree that holds one of them
   */
  refused: ProcessInfo[];
}

/**
 * The process trees to close so that nothing holds the folder. `lockers` are
 * the PIDs File Locksmith reports, `selfAncestry` the PID of this command and
 * its ancestors. From each locker the climb goes up only while the parent
 * also holds the folder, so a host that does not hold it, such as Gentle
 * Shell, is never a root. A root under another root joins that root's tree,
 * because `taskkill /T` closes it too. A tree whose root or a descendant is
 * in `selfAncestry`, or whose root is PID 0 or 4, is refused. A locker
 * missing from the snapshot has exited and is skipped.
 */
export function planKills(
  lockers: number[],
  processes: Map<number, ProcessInfo>,
  selfAncestry: Set<number>,
): KillPlan {
  const holding = new Set(lockers);
  /** The highest ancestor reached through lockers; a cycle ends at its lowest PID. */
  const climb = (pid: number) => {
    const path = [pid];
    for (let current = pid; ; current = path[path.length - 1] ?? pid) {
      const parent = processes.get(current)?.parentPid;
      if (parent === undefined || !holding.has(parent)) return current;
      if (!processes.has(parent)) return current;
      const loop = path.indexOf(parent);
      if (loop !== -1) return Math.min(...path.slice(loop));
      path.push(parent);
    }
  };
  const known = [...new Set(lockers)].filter((pid) => processes.has(pid));
  const climbed = new Map(known.map((pid) => [pid, climb(pid)]));
  const candidates = [...new Set(climbed.values())];
  // Two roots that are each other's ancestor (a cycle) both stay.
  const roots = candidates.filter(
    (root) =>
      !candidates.some(
        (other) =>
          isAncestor(other, root, processes) &&
          !isAncestor(root, other, processes),
      ),
  );
  const rootOf = (pid: number) => {
    const top = climbed.get(pid) ?? pid;
    return roots.includes(top)
      ? top
      : (roots.find((root) => isAncestor(root, top, processes)) ?? top);
  };
  // Every PID here is in the snapshot: `known` keeps only those.
  const info = (pid: number): ProcessInfo =>
    processes.get(pid) ?? { pid, parentPid: -1, name: '', commandLine: '' };
  const trees: KillTree[] = [];
  const notClosed: ProcessInfo[] = [];
  for (const root of roots) {
    const members = known.filter((pid) => rootOf(pid) === root);
    const descendants = descendantsOf(root, processes);
    const kept =
      SYSTEM_PIDS.has(root) ||
      selfAncestry.has(root) ||
      members.some((pid) => selfAncestry.has(pid)) ||
      descendants.some((p) => selfAncestry.has(p.pid));
    if (kept)
      notClosed.push(
        info(root),
        ...members.filter((pid) => pid !== root).map(info),
      );
    else trees.push({ root: info(root), descendants });
  }
  return { trees, refused: notClosed };
}

// ---------------------------------------------------------------------------
// Command line: everything below touches git, gh and the disk.

// Variables that tell git which repository or worktree to use. An inherited
// GIT_DIR would make `git status` in the target read another checkout.
const REPOSITORY_LOCATION = new Set([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_COMMON_DIR',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_PREFIX',
]);
const childEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !REPOSITORY_LOCATION.has(key.toUpperCase()),
  ),
);

function run(cmd: string[], cwd?: string) {
  try {
    const result = Bun.spawnSync(cmd, {
      cwd,
      env: childEnv,
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });
    return {
      ok: result.exitCode === 0,
      // trimEnd: a porcelain status line starts with a meaningful space.
      out: result.stdout.toString().trimEnd(),
      err: result.stderr.toString().trim(),
    };
  } catch (error) {
    // e.g. gh is not installed
    return { ok: false, out: '', err: String(error) };
  }
}

const lines = (text: string) => text.split(/\r?\n/).filter(Boolean);

/** What finds and closes the processes that hold a folder. */
export interface LockTools {
  /** The PIDs that hold the folder, or null without File Locksmith */
  findLockers(dir: string): number[] | null;
  /** The processes and this command's ancestry, or null when unsupported */
  snapshot(): {
    processes: Map<number, ProcessInfo>;
    selfAncestry: Set<number>;
  } | null;
  /** Windows without File Locksmith: the plan says it cannot list them */
  missing(): boolean;
  /** Closes the process and its descendants; the error, or null */
  killTree(pid: number): string | null;
  /** The process is still running */
  isAlive(pid: number): boolean;
  /** Milliseconds, for the waits below */
  now(): number;
  sleep(ms: number): void;
}

/** File Locksmith of a per-user PowerToys install, then a per-machine one. */
function locksmithPath() {
  const candidates = [
    process.env.LOCALAPPDATA
      ? `${slashes(process.env.LOCALAPPDATA)}/PowerToys/FileLocksmithCLI.exe`
      : null,
    'C:/Program Files/PowerToys/FileLocksmithCLI.exe',
  ];
  return (
    candidates.find(
      (path): path is string => path !== null && existsSync(path),
    ) ?? null
  );
}

const windowsLockTools: LockTools = {
  findLockers: (dir) => {
    const exe = process.platform === 'win32' ? locksmithPath() : null;
    if (exe === null) return null;
    const found = run([exe, '--json', dir]);
    return found.ok ? parseLocksmith(found.out) : null;
  },
  snapshot: () => {
    if (process.platform !== 'win32') return null;
    const listed = run([
      'powershell',
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress',
    ]);
    const processes = listed.ok ? parseProcesses(listed.out) : null;
    if (processes === null) return null;
    return { processes, selfAncestry: ancestryOf(process.pid, processes) };
  },
  missing: () => process.platform === 'win32' && locksmithPath() === null,
  killTree: (pid) => {
    // Bun.spawnSync passes the arguments straight to the process, with no
    // shell: no MSYS path conversion turns /T, /F or /PID into paths.
    const killed = run(['taskkill', '/T', '/F', '/PID', String(pid)]);
    return killed.ok ? null : killed.err || killed.out || 'taskkill failed';
  },
  isAlive: (pid) => {
    // On Windows, Bun throws ESRCH for a process that has exited and EPERM
    // for one that runs but cannot be signalled, such as System.
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return fieldOf(error, 'code') === 'EPERM';
    }
  },
  now: () => Date.now(),
  sleep: (ms) => Bun.sleepSync(ms),
};

/**
 * The tools to use. FAKE_LOCKS is for the tests, which never close real
 * processes: `unavailable` acts as a system without the tools, `missing` as
 * Windows without File Locksmith, and any other value names a JSON file with
 * the lockers, the process snapshot in the shape PowerShell prints
 * (`processes`, and `laterProcesses` for every listing after the first), our
 * own ancestry, the PIDs whose closing fails and the PIDs that survive it;
 * each PID it would close is appended to the file named by FAKE_KILL_LOG
 * instead. Its clock is fake: sleeping only moves it forward.
 */
function lockTools(): LockTools {
  const fake = process.env.FAKE_LOCKS;
  if (fake === undefined || fake === '') return windowsLockTools;
  let clock = 0;
  const time = {
    now: () => clock,
    sleep: (ms: number) => {
      clock += ms;
    },
  };
  if (fake === 'unavailable' || fake === 'missing')
    return {
      findLockers: () => null,
      snapshot: () => null,
      missing: () => fake === 'missing',
      killTree: () => 'unavailable',
      isAlive: () => false,
      ...time,
    };
  const data: unknown = JSON.parse(readFileSync(fake, 'utf8'));
  const pids = (key: string) => {
    const value = fieldOf(data, key);
    return Array.isArray(value) ? value.filter(isPid) : [];
  };
  let listings = 0;
  return {
    findLockers: () => pids('lockers'),
    snapshot: () => {
      listings += 1;
      const later = fieldOf(data, 'laterProcesses');
      // The processes come in the shape PowerShell prints.
      const processes = parseProcesses(
        JSON.stringify(
          (listings > 1 && later !== undefined
            ? later
            : fieldOf(data, 'processes')) ?? null,
        ),
      );
      return processes === null
        ? null
        : { processes, selfAncestry: new Set(pids('selfAncestry')) };
    },
    missing: () => false,
    killTree: (pid) => {
      appendFileSync(process.env.FAKE_KILL_LOG ?? '', `${pid}\n`);
      return pids('killFails').includes(pid)
        ? 'ERROR: fake taskkill failure'
        : null;
    },
    isAlive: (pid) => pids('survivors').includes(pid),
    ...time,
  };
}

/** The kill plan for the folder, or null when the tools are unavailable. */
function killPlanFor(dir: string, tools: LockTools): KillPlan | null {
  const lockers = tools.findLockers(dir);
  if (lockers === null) return null;
  if (lockers.length === 0) return { trees: [], refused: [] };
  const snap = tools.snapshot();
  if (snap === null) return null;
  return planKills(lockers, snap.processes, snap.selfAncestry);
}

/** One line per process that closing the tree closes, root first. */
const closeSteps = (members: ProcessInfo[]) =>
  members.map(
    (p) =>
      `close ${p.pid} ${p.name}${p.commandLine ? `: ${p.commandLine}` : ''}`,
  );
const refusedClose = (p: ProcessInfo) =>
  SYSTEM_PIDS.has(p.pid)
    ? `cannot close ${p.pid} ${p.name}: it is a Windows system process`
    : `cannot close ${p.pid} ${p.name}: it runs this command or is one of its ancestors`;

/** Git's error when `git worktree move` fails because a process holds a file. */
const LOCK_ERROR =
  /permission denied|access is denied|device or resource busy|being used by another process|sharing violation/i;
export const isLockError = (error: string) => LOCK_ERROR.test(error);

/** How long to wait for a closed tree to exit, polling every POLL_MS. */
const EXIT_WAIT_MS = 5000;
const POLL_MS = 100;
/** Moves after closing, RETRY_MS apart. */
const MOVE_ATTEMPTS = 3;
const RETRY_MS = 500;

/**
 * Closes one tree of the plan, after checking in a fresh snapshot that its
 * root is the same process and that the tree still leaves this command
 * alone, then waits for every process in it to exit. True when they all did.
 */
function closeTree(
  tree: KillTree,
  tools: LockTools,
  say: (text: string) => void,
): boolean {
  const { root } = tree;
  const fresh = tools.snapshot();
  if (fresh === null) {
    say(
      `warning: could not list the processes again, so ${root.pid} ${root.name} was not closed`,
    );
    return false;
  }
  const now = fresh.processes.get(root.pid);
  if (
    now === undefined ||
    now.name !== root.name ||
    now.commandLine !== root.commandLine
  ) {
    say(
      `warning: ${root.pid} ${root.name} is gone or changed since the plan, so it was not closed`,
    );
    return false;
  }
  // What taskkill /T closes now, which can differ from the plan's snapshot.
  const members = [now, ...descendantsOf(now.pid, fresh.processes)];
  if (members.some((p) => fresh.selfAncestry.has(p.pid))) {
    say(
      `warning: closing ${root.pid} ${root.name} would close this command or one of its ancestors, so it was not closed`,
    );
    return false;
  }
  for (const step of closeSteps(members)) say(`run: ${step}`);
  const error = tools.killTree(root.pid);
  if (error !== null) {
    say(`warning: could not close ${root.pid} ${root.name}: ${error}`);
    return false;
  }
  // Windows releases the folder once the processes have exited.
  const deadline = tools.now() + EXIT_WAIT_MS;
  let alive = members.filter((p) => tools.isAlive(p.pid));
  while (alive.length > 0 && tools.now() < deadline) {
    tools.sleep(POLL_MS);
    alive = alive.filter((p) => tools.isAlive(p.pid));
  }
  for (const p of alive)
    say(`warning: ${p.pid} ${p.name} is still running after taskkill`);
  return alive.length === 0;
}

/**
 * After `git worktree move` failed with `error`: when the error is a lock,
 * closes the process trees that hold `dir` and moves again, up to
 * MOVE_ATTEMPTS times. Closes nothing when the plan refuses any locker,
 * because the move could not work while it holds the folder. Returns the
 * lines to report when the worktree is still not moved, or null.
 */
export function closeHoldersAndRetry(options: {
  dir: string;
  /** The start of the failure line */
  notMoved: string;
  error: string;
  tools: LockTools;
  move: () => { ok: boolean; err: string };
  say: (text: string) => void;
}): string[] | null {
  const { dir, notMoved, error, tools, move, say } = options;
  const failed = (err: string, kept: ProcessInfo[] = []) => [
    `${notMoved}: ${err}`,
    ...kept.map((p) => `failed: ${refusedClose(p)}`),
    MOVE_HINT,
  ];
  if (!isLockError(error)) return failed(error);
  const kills = killPlanFor(dir, tools);
  if (kills === null) return failed(error);
  if (kills.refused.length > 0) return failed(error, kills.refused);
  let closed = 0;
  for (const tree of kills.trees) if (closeTree(tree, tools, say)) closed += 1;
  if (closed === 0) return failed(error);
  let last = error;
  for (let attempt = 0; attempt < MOVE_ATTEMPTS; attempt++) {
    if (attempt > 0) tools.sleep(RETRY_MS);
    const moved = move();
    if (moved.ok) return null;
    last = moved.err;
  }
  return failed(last);
}

const isMerged = (ref: string) =>
  run(['git', 'merge-base', '--is-ancestor', ref, 'origin/main']).ok;

function openPullRequests(branch: string): number[] | string {
  const listed = run([
    'gh',
    'pr',
    'list',
    '--state',
    'open',
    '--head',
    branch,
    '--json',
    'number',
  ]);
  if (!listed.ok) return listed.err || listed.out || 'gh pr list failed';
  try {
    const prs: unknown = JSON.parse(listed.out);
    if (!Array.isArray(prs)) throw new Error('not a list');
    return prs.map((pr: { number?: unknown }) => Number(pr.number));
  } catch {
    return `unexpected gh output: ${listed.out}`;
  }
}

function removeDir(dir: string) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // reported below: the folder still exists
  }
  return !existsSync(dir);
}

const LOCKED_HINT =
  'close terminals, editors and agent sessions in that folder, then run this command again: it finishes the removal';
const MOVE_HINT =
  'close terminals, editors and agent sessions in that folder, then run this command again';

/** Something is at the path, even a link whose target is gone. */
function pathTaken(path: string) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** The real path, or the path itself when it cannot be resolved. */
function realPath(path: string) {
  try {
    return slashes(realpathSync.native(path));
  } catch {
    return slashes(path);
  }
}

/**
 * A worktree is registered at the path or inside it. Compares real paths:
 * when a parent folder is a junction or a symlink, git records the real path.
 */
function holdsRegisteredWorktree(path: string, worktrees: Worktree[]) {
  const real = realPath(path);
  return worktrees.some((wt) => {
    const registered = realPath(wt.path);
    return samePath(registered, real) || isStrictlyInside(registered, real);
  });
}

/** The entries of a folder, or none when it does not exist. */
function entriesOf(dir: string) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * Prunes the registration and deletes the branch when it is merged into
 * origin/main; returns the error of `git branch -D`, or null.
 */
function pruneAndDeleteMergedBranch(branch: string | null) {
  run(['git', 'worktree', 'prune']);
  // `git branch -d` also compares with the branch's upstream, which can lag
  // behind a branch merged into origin/main: -D runs only after this check.
  if (!branch || !isMerged(`refs/heads/${branch}`)) return null;
  const deleted = run(['git', 'branch', '-D', branch]);
  return deleted.ok ? null : `failed: git branch -D ${branch}: ${deleted.err}`;
}

/** Both files exist and hold the same bytes. Never prints them. */
function sameBytes(a: string, b: string) {
  try {
    if (statSync(a).size !== statSync(b).size) return false;
    return readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
}

/** The disk under the worktree at `dir`, read with lstat. */
function diskOf(dir: string, mainRoot: string): IgnoredFs {
  const at = (path: string) => (path ? `${dir}/${path}` : dir);
  return {
    kind: (path) => {
      try {
        const stat = lstatSync(at(path));
        if (stat.isSymbolicLink()) return 'link';
        return stat.isDirectory() ? 'dir' : 'file';
      } catch {
        return null;
      }
    },
    readdir: (path) => {
      try {
        return readdirSync(at(path));
      } catch {
        return null;
      }
    },
    isIdenticalToMain: (path) =>
      sameBytes(at(path), `${slashes(mainRoot)}/${path}`),
  };
}

/**
 * The ignored entries of the worktree at `dir`: the ones at risk (the error
 * of git when it could not list them), the links, and where the link scan
 * did not finish. When git cannot list them, the links still come from a
 * walk from the top of the worktree.
 */
function ignoredOf(
  dir: string,
  mainRoot: string,
): { ignored: string[] | string; links: string[]; unscanned: string[] } {
  const listed = run(
    [
      'git',
      'ls-files',
      '--others',
      '--ignored',
      '--exclude-standard',
      '--directory',
      '-z',
    ],
    dir,
  );
  const disk = diskOf(dir, mainRoot);
  if (!listed.ok) {
    const { links, truncated } = findLinks(disk);
    return {
      ignored: listed.err || listed.out || 'git ls-files failed',
      links,
      unscanned: truncated ? [dir] : [],
    };
  }
  const { atRisk, links, unscanned } = classifyIgnored(
    listed.out.split('\0').filter(Boolean),
    disk,
  );
  return { ignored: atRisk, links, unscanned };
}

const say = (text: string) => console.log(`[worktree-clean] ${text}`);
const fail = (text: string) => console.error(`[worktree-clean] ${text}`);

/**
 * The listed Supabase stacks that `select` picks, marked running, or why
 * they could not be read. Docker answers only when there is a stack to
 * destroy: `supabase stack destroy` needs it, so a Docker that does not
 * answer refuses the run before anything changes.
 */
function readStacks(select: (stack: Stack) => boolean): Stack[] | string {
  // json: the default text table is meant for people
  const listed = run(['supabase', 'stack', 'list', '--output-format', 'json']);
  if (!listed.ok)
    return `supabase stack list failed: ${listed.err || listed.out || 'no output'}`;
  const parsed = parseStackList(listed.out);
  if (parsed === null)
    return `supabase stack list printed an unexpected answer: ${listed.out.slice(0, 200)}`;
  const picked = parsed.filter(select);
  if (picked.length === 0) return [];
  // A Go raw string instead of "...": Bun on Windows refuses a double quote
  // in the arguments of a .cmd shim such as the one the tests use.
  const docker = run([
    'docker',
    'ps',
    '--format',
    '{{.Label `com.supabase.stack`}}',
  ]);
  if (!docker.ok)
    return `Docker did not answer, so the stacks cannot be destroyed: ${docker.err || docker.out || 'docker ps failed'}: start Docker and run the command again`;
  return markRunning(picked, docker.out);
}

/** Destroys the stack with its local data; the error, or null. */
function destroyStack(stack: Stack) {
  const destroyed = run([
    'supabase',
    'stack',
    'destroy',
    '--stack',
    stack.id,
    '--yes',
  ]);
  return destroyed.ok
    ? null
    : destroyed.err || destroyed.out || 'supabase stack destroy failed';
}

const describeStack = (stack: Stack) =>
  `${branchOf(stack)}, ${slashes(stack.projectRoot)}`;

/** Lists and destroys the stale stacks of this repository. */
function cleanStaleStacks(apply: boolean): number {
  const worktrees = parseWorktrees(
    run(['git', 'worktree', 'list', '--porcelain']).out,
  );
  const mainRoot = worktrees[0]?.path;
  if (!mainRoot) {
    fail('refused: run it inside this repository');
    return 1;
  }
  const currentRoot = run(['git', 'rev-parse', '--show-toplevel']).out;
  if (!samePath(currentRoot, mainRoot)) {
    fail(
      `refused: run it from the main checkout ${mainRoot}, not from ${currentRoot}`,
    );
    return 1;
  }
  const stacks = readStacks((stack) =>
    inRepositoryScope(stack.projectRoot, mainRoot),
  );
  if (typeof stacks === 'string') {
    fail(
      `refused: could not check the Supabase stacks of this repository: ${stacks}`,
    );
    return 1;
  }
  const { kept, stale } = planStaleStacks({
    mainRoot,
    worktrees,
    stacks,
    folderExists: existsSync,
  });
  for (const { stack, reason } of kept)
    say(`keep stack ${stack.id} (${describeStack(stack)}): ${reason}`);
  if (stale.length === 0) {
    say('no stale Supabase stacks of this repository');
    return 0;
  }
  say(`warning: ${destroysData(stale, 'this repository')}`);
  for (const { stack, reason } of stale)
    say(
      `${apply ? 'run' : 'would run'}: ${destroyCommand(stack)} (${describeStack(stack)}: ${reason})`,
    );
  if (!apply) {
    say('plan only: add --yes to run it');
    return 0;
  }
  let failed = false;
  for (const { stack } of stale) {
    const error = destroyStack(stack);
    if (error === null) continue;
    failed = true;
    fail(`failed: ${destroyCommand(stack)}: ${error}`);
  }
  if (failed) return 1;
  say('done');
  return 0;
}

function cleanWorktree(
  arg: string,
  apply: boolean,
  discardIgnored: boolean,
  tools: LockTools,
): number {
  const worktrees = parseWorktrees(
    run(['git', 'worktree', 'list', '--porcelain']).out,
  );
  const mainRoot = worktrees[0]?.path;
  if (!mainRoot) {
    fail('refused: run it inside this repository');
    return 1;
  }
  const currentRoot = run(['git', 'rev-parse', '--show-toplevel']).out;
  const target = resolveTarget(arg, mainRoot, process.cwd());
  const trash = trashDir(mainRoot);
  // Only after git listed the worktrees: an entry it registers is no leftover.
  const leftovers = entriesOf(trash)
    .map((name) => `${trash}/${name}`)
    .filter((entry) => !worktrees.some((wt) => samePath(wt.path, entry)));
  const base = {
    target,
    mainRoot,
    currentRoot,
    worktrees,
    leftovers,
    present: existsSync(target),
    trashedPresent: existsSync(trashDestination(mainRoot, target)),
    // Passing values until the checks below read the real ones.
    status: [] as string[] | null,
    headMerged: true,
    branchMerged: false,
    openPullRequests: [] as number[] | string,
    ignored: [] as string[] | string,
    discardIgnored,
    links: [] as string[],
    unscanned: [] as string[],
    stacks: [] as Stack[] | string,
  };
  const found = worktreeToRemove(base);
  const worktree = found?.worktree;
  const present = found?.present ?? false;
  // Only a registered worktree reaches the network and the status checks.
  let plan = planWorktreeClean(base);
  let links: string[] = [];
  let stacks: Stack[] = [];
  if (worktree && plan.blockers.length === 0) {
    const fetched = run(['git', 'fetch', '-q', 'origin']);
    if (!fetched.ok)
      say(
        `warning: git fetch origin failed, comparing with the last fetched origin/main: ${fetched.err}`,
      );
    const dir = found.resumed ? worktree.path : target;
    const status = present
      ? run(['git', 'status', '--porcelain', '--untracked-files=all'], dir)
      : { ok: true, out: '', err: '' };
    const ignored = present
      ? ignoredOf(dir, mainRoot)
      : { ignored: [], links: [], unscanned: [] };
    links = ignored.links;
    // The stacks use the path the worktree had before any move to the trash.
    const roots = [target, worktree.path];
    const own = readStacks((stack) =>
      roots.some((root) => samePath(stack.projectRoot, root)),
    );
    if (typeof own !== 'string') stacks = own;
    plan = planWorktreeClean({
      ...base,
      ...ignored,
      stacks: own,
      status: status.ok ? lines(status.out) : null,
      headMerged: isMerged(worktree.head),
      branchMerged: worktree.branch
        ? isMerged(`refs/heads/${worktree.branch}`)
        : false,
      openPullRequests: worktree.branch
        ? openPullRequests(worktree.branch)
        : [],
    });
  }

  if (plan.blockers.length > 0) {
    for (const blocker of plan.blockers) fail(`refused: ${blocker}`);
    return 1;
  }
  for (const warning of plan.warnings) say(`warning: ${warning}`);
  for (const step of plan.steps) say(`${apply ? 'run' : 'would run'}: ${step}`);
  if (!apply) {
    // What --yes closes if the move fails: only when there is a move.
    if (
      worktree &&
      present &&
      !isStrictlyInside(worktree.path, trashDir(mainRoot))
    ) {
      const kills = killPlanFor(worktree.path, tools);
      if (kills !== null) {
        // --yes closes nothing when it refuses any locker.
        const trees = kills.refused.length > 0 ? [] : kills.trees;
        for (const tree of trees)
          for (const step of closeSteps([tree.root, ...tree.descendants]))
            say(`would run: ${step}`);
        for (const p of kills.refused) say(`warning: ${refusedClose(p)}`);
      } else if (tools.missing())
        say(
          'note: File Locksmith not found, so the plan cannot list the processes that hold the folder',
        );
    }
    say('plan only: add --yes to run it');
    return 0;
  }

  for (const entry of leftovers) {
    // Again just before deleting: another run may have moved a worktree here
    // since the list above.
    const listed = run(['git', 'worktree', 'list', '--porcelain']);
    if (!listed.ok) {
      fail(
        `failed: could not list the worktrees before deleting the leftover ${entry}, so it was kept: ${listed.err}`,
      );
      return 1;
    }
    if (holdsRegisteredWorktree(entry, parseWorktrees(listed.out)))
      say(
        `warning: ${entry} is now a registered worktree or contains one, so it was kept`,
      );
    else if (!removeDir(entry))
      say(`warning: could not delete the leftover ${entry}: ${LOCKED_HINT}`);
  }
  if (!worktree) {
    run(['git', 'worktree', 'prune']);
    // The named leftover itself was kept: that is this run's failure.
    if (pathTaken(target)) {
      fail(`failed: could not delete ${target}`);
      return 1;
    }
    say('done');
    return 0;
  }

  for (const stack of stacks) {
    const error = destroyStack(stack);
    if (error !== null) {
      fail(
        `failed: ${destroyCommand(stack)}: ${error}, so the worktree was not touched`,
      );
      return 1;
    }
  }
  if (present) {
    const failed = removeWorktree(worktree, mainRoot, links, tools);
    if (failed !== null) {
      for (const line of failed) fail(line);
      return 1;
    }
  }
  const branchError = pruneAndDeleteMergedBranch(worktree.branch);
  if (branchError !== null) {
    fail(branchError);
    return 1;
  }
  say('done');
  return 0;
}

/**
 * Moves a present worktree to the trash and removes it there. Returns the
 * lines to report when it fails, or null.
 */
function removeWorktree(
  worktree: Worktree,
  mainRoot: string,
  links: string[],
  tools: LockTools,
): string[] | null {
  const trash = trashDir(mainRoot);
  const inTrash = isStrictlyInside(worktree.path, trash);
  const dest = inTrash
    ? worktree.path
    : trashDestination(mainRoot, worktree.path);
  if (!inTrash) {
    const notMoved = `failed: could not move ${worktree.path} to ${dest}, so the worktree was not touched`;
    // `git worktree move` into an existing folder nests the worktree in it.
    if (pathTaken(dest)) return [`${notMoved}: ${dest} already exists`];
    // A process that holds a file or has its working folder in the worktree
    // makes the move fail, before anything is deleted.
    const move = () => {
      try {
        mkdirSync(trash, { recursive: true });
        return run(['git', 'worktree', 'move', worktree.path, dest]);
      } catch (error) {
        return { ok: false, err: String(error) };
      }
    };
    const moved = move();
    if (!moved.ok) {
      // Every check has passed and nothing is deleted yet: close what holds
      // the folder and try again.
      const failed = closeHoldersAndRetry({
        dir: worktree.path,
        notMoved,
        error: moved.err,
        tools,
        move,
        say,
      });
      if (failed !== null) return failed;
    }
  }
  const moveBack = () => {
    if (inTrash) return null;
    // Same as the move above: never move into a folder that exists.
    const back = pathTaken(worktree.path)
      ? { ok: false, err: `${worktree.path} already exists` }
      : run(['git', 'worktree', 'move', dest, worktree.path]);
    return back.ok ? null : back.err;
  };
  // Git follows a link while it deletes the worktree and deletes the files
  // of its target: unlinkSync deletes only the link. Each link's target and
  // type are kept first, to recreate it if the worktree stays.
  const unlinked: UnlinkedLink[] = [];
  const linkReport = (restoreIn: string | null) =>
    reportLinks(unlinked, restoreIn);
  for (const link of links) {
    const path = `${dest}/${link}`;
    try {
      const target = readlinkSync(path);
      const type = linkType(path, target);
      unlinkSync(path);
      unlinked.push({ link, target, type });
    } catch (error) {
      const unlinkError = `failed: could not unlink ${path}, so git worktree remove did not run: ${String(error)}`;
      const backError = moveBack();
      return backError === null
        ? [unlinkError, ...linkReport(worktree.path)]
        : [
            unlinkError,
            `failed: could not move it back from ${dest}: ${backError}`,
            `the worktree is now at ${dest}`,
            ...linkReport(dest),
          ];
    }
  }
  // core.longpaths: node_modules holds paths over 260 characters, which git
  // on Windows cannot delete without it. No --force: git checks again for
  // uncommitted work, which an editor may have saved since the check above.
  const removed = run([
    'git',
    '-c',
    'core.longpaths=true',
    'worktree',
    'remove',
    dest,
  ]);
  if (removed.ok) return null;
  const removeError = `failed: git worktree remove: ${removed.err}`;
  // Moving back works only while git still registers the worktree, which
  // proves git refused before deleting anything.
  let backError = '';
  if (!inTrash) {
    const back = moveBack();
    if (back === null) return [removeError, ...linkReport(worktree.path)];
    backError = back;
  }
  const listed = run(['git', 'worktree', 'list', '--porcelain']);
  if (!listed.ok)
    return [
      removeError,
      `failed: git worktree list: ${listed.err}`,
      `the worktree is now at ${dest}`,
      ...linkReport(null),
    ];
  if (holdsRegisteredWorktree(dest, parseWorktrees(listed.out)))
    return inTrash
      ? [removeError, ...linkReport(dest)]
      : [
          removeError,
          `failed: could not move it back from ${dest}: ${backError}`,
          `the worktree is now at ${dest}`,
          ...linkReport(dest),
        ];
  // Git dropped the registration and left part of the folder, which it had
  // already found clean: finish deleting it.
  if (removeDir(dest)) return null;
  // The folder stays in the trash for the next run; the branch goes now.
  const branchError = pruneAndDeleteMergedBranch(worktree.branch);
  return [
    removeError,
    ...(branchError === null ? [] : [branchError]),
    LOCKED_HINT,
    ...linkReport(null),
  ];
}

interface UnlinkedLink {
  /** Relative to the worktree */
  link: string;
  target: string;
  type: 'junction' | 'dir' | 'file' | undefined;
}

/**
 * The type to recreate a link with. On Windows a link to a folder by an
 * absolute path becomes a junction, which needs no privilege, and a relative
 * one a folder symlink; elsewhere the type does not matter.
 */
function linkType(path: string, target: string): UnlinkedLink['type'] {
  if (process.platform !== 'win32') return undefined;
  let folder: boolean;
  try {
    folder = statSync(path).isDirectory();
  } catch {
    // The target is gone: a junction always has an absolute target.
    folder = isAbsolute(target);
  }
  if (!folder) return 'file';
  return isAbsolute(target) ? 'junction' : 'dir';
}

/**
 * Names the links unlinked before the removal and, when the worktree stays
 * registered in `restoreIn`, recreates them there and says which failed.
 */
function reportLinks(unlinked: UnlinkedLink[], restoreIn: string | null) {
  if (unlinked.length === 0) return [];
  const named = `unlinked before the removal: ${unlinked
    .map(({ link, target }) => `${link} (to ${target})`)
    .join(', ')}`;
  if (restoreIn === null) return [named];
  const failures = unlinked.flatMap(({ link, target, type }) => {
    try {
      symlinkSync(target, `${restoreIn}/${link}`, type);
      return [];
    } catch (error) {
      return [`${link}: ${String(error)}`];
    }
  });
  return failures.length === 0
    ? [named, `restored them in ${restoreIn}`]
    : [
        named,
        `failed: could not restore these links in ${restoreIn}: ${failures.join('; ')}`,
      ];
}

if (import.meta.main) {
  const parsed = parseArgs(Bun.argv.slice(2));
  if (parsed.kind === 'help') {
    process.stdout.write(HELP);
    process.exit(0);
  }
  if (parsed.kind === 'error') {
    console.error(`[worktree-clean] ${parsed.message}\n${USAGE}`);
    process.exit(2);
  }
  if (parsed.kind === 'stale-stacks')
    process.exit(cleanStaleStacks(parsed.apply));
  process.exit(
    cleanWorktree(
      parsed.target,
      parsed.apply,
      parsed.discardIgnored,
      lockTools(),
    ),
  );
}
