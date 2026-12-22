// Creates a GitHub issue from one of the issue forms in .github/ISSUE_TEMPLATE,
// so its body has the same headings as an issue opened in the browser. Ported
// from ydafy/Selene-project. See docs/findings.md, "Open an issue". It validates the answers
// against the form (required fields, dropdown options, field ids) before it
// calls `gh issue create`, and `--dry-run` prints the issue instead. It also
// attaches the new issue to its roadmap and relates it to other issues.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..', '..');
const FORMS_DIR = '.github/ISSUE_TEMPLATE';
const REPO = 'ydafy/cotizador';
const DUPLICATE_LIMIT = 5;
const ROADMAP_LABEL = 'roadmap';

const USAGE = `Usage: bun run issue:new <form> --title <summary> --answers <file.json> [links] [--dry-run]
  <form>     A form name in ${FORMS_DIR}, e.g. finding, idea, bug.
  --title    The title after the form's prefix, e.g. "Docs drift".
  --answers  A JSON object keyed by field id; each value is the answer text.
  --dry-run  Print the title, labels, body, possible duplicates and links
             without creating the issue.
Links. A finding, idea or bug needs --parent or --no-parent:
  --parent <N>                  The open roadmap the issue belongs to.
  --no-parent <reason>          Why no roadmap covers it.
  --blocked-by "<N>: <reason>"  An open issue that must close first. Repeatable.
  --relates-to "<N>: <reason>"  A connected issue. Repeatable.
`;

// The forms that need a roadmap, or the reason why none covers the issue.
const FORMS_WITH_PARENT = new Set(['finding', 'idea', 'bug']);
const NEEDS_PARENT =
  'needs --parent <N>, or --no-parent "<reason>" when no roadmap covers it.';

export type FormField = {
  type: string;
  id?: string;
  attributes: {
    label?: string;
    options?: string[];
    render?: string;
    value?: string;
  };
  validations?: { required?: boolean };
};

export type IssueForm = {
  name: string;
  title: string;
  labels: string[];
  body: FormField[];
};

export type Issue = { title: string; labels: string[]; body: string };

export type GhRunner = (
  args: string[],
  stdin: string,
) => { exitCode: number; stdout: string; stderr: string };

type Io = { gh: GhRunner; out: (s: string) => void; err: (s: string) => void };

const ANSWER_TYPES = new Set(['textarea', 'input', 'dropdown']);

class InvalidAnswers extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

function formNames(): string[] {
  return readdirSync(join(ROOT, FORMS_DIR))
    .filter((file) => file.endsWith('.yml') && file !== 'config.yml')
    .map((file) => file.slice(0, -'.yml'.length))
    .toSorted();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIssueForm(value: unknown): value is IssueForm {
  return isRecord(value) && Array.isArray(value['body']);
}

export function loadForm(name: string): IssueForm {
  const names = formNames();
  if (!names.includes(name))
    throw new Error(`Unknown form "${name}". Forms: ${names.join(', ')}`);
  const text = readFileSync(join(ROOT, FORMS_DIR, `${name}.yml`), 'utf8');
  const form: unknown = Bun.YAML.parse(text);
  if (!isIssueForm(form))
    throw new Error(`${FORMS_DIR}/${name}.yml has no body of fields.`);
  return form;
}

function fence(value: string, language: string): string {
  const longest = Math.max(
    0,
    ...(value.match(/`+/g) ?? []).map((run) => run.length),
  );
  const ticks = '`'.repeat(Math.max(3, longest + 1));
  return `${ticks}${language}\n${value}\n${ticks}`;
}

// Whether a Markdown answer leaves a code fence open: an open fence would
// swallow the sections appended after it, such as "### Priority".
function hasOpenFence(value: string): boolean {
  let open: { char: string; length: number } | undefined;
  for (const line of value.split('\n')) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!match?.[1]) continue;
    const marker = match[1];
    const char = marker.charAt(0);
    if (open === undefined) {
      // A backtick fence's info string cannot contain a backtick.
      if (char === '`' && match[2]?.includes('`')) continue;
      open = { char, length: marker.length };
    } else if (
      char === open.char &&
      marker.length >= open.length &&
      match[2]?.trim() === ''
    ) {
      open = undefined;
    }
  }
  return open !== undefined;
}

function optionList(options: string[]): string {
  return options.map((option) => `\n  ${option}`).join('');
}

export function buildIssue(
  form: IssueForm,
  summary: string,
  answers: Record<string, unknown>,
): Issue {
  const problems: string[] = [];
  if (summary.trim() === '') problems.push('The title summary is required.');

  const ids: string[] = [];
  const sections: string[] = [];
  for (const field of form.body) {
    if (field.type === 'markdown') continue;
    const id = field.id ?? '';
    const label = field.attributes.label ?? id;
    const name = `"${id}" (${label})`;
    ids.push(id);
    if (!ANSWER_TYPES.has(field.type)) {
      problems.push(
        `${name} has type "${field.type}", which issue:new does not support.`,
      );
      continue;
    }
    const raw = answers[id];
    if (raw !== undefined && typeof raw !== 'string') {
      problems.push(`${name} must be text.`);
      continue;
    }
    const value = (raw ?? '').replace(/^\n+|\s+$/g, '');
    const options = field.attributes.options ?? [];
    if (value.trim() === '') {
      if (field.validations?.required) {
        problems.push(
          field.type === 'dropdown'
            ? `${name} is required. Use exactly one of:${optionList(options)}`
            : `${name} is required.`,
        );
      }
      sections.push(`### ${label}\n\n_No response_`);
      continue;
    }
    if (field.type === 'dropdown' && !options.includes(value)) {
      problems.push(`${name} must be exactly one of:${optionList(options)}`);
      continue;
    }
    // A free-text "### " line would add a section the labeler reads, e.g. a
    // second "### Priority". A rendered field is fenced, so it is safe.
    if (
      field.attributes.render === undefined &&
      /^ {0,3}###(?:[ \t]|$)/m.test(value)
    ) {
      problems.push(
        `${name} has a line that starts with "### ", which the labeler reads as a section heading. Use "####" or plain text.`,
      );
      continue;
    }
    if (field.attributes.render === undefined && hasOpenFence(value)) {
      problems.push(
        `${name} opens a code fence it does not close, which would hide the next sections from the labeler. Close it or remove it.`,
      );
      continue;
    }
    const rendered =
      field.attributes.render !== undefined
        ? fence(value, field.attributes.render)
        : value;
    sections.push(`### ${label}\n\n${rendered}`);
  }
  for (const id of Object.keys(answers)) {
    if (!ids.includes(id))
      problems.push(`Unknown field "${id}". The form has: ${ids.join(', ')}.`);
  }
  if (problems.length > 0) throw new InvalidAnswers(problems);

  const trimmed = summary.trim();
  const prefix = form.title ?? '';
  const title =
    prefix.trim() !== '' && trimmed.startsWith(prefix.trim())
      ? trimmed
      : `${prefix}${trimmed}`;
  return {
    title,
    labels: form.labels ?? [],
    body: `${sections.join('\n\n')}\n`,
  };
}

type Link = { number: number; reason: string };
type LinkArgs = {
  parent: number | undefined;
  noParent: string | undefined;
  blockedBy: Link[];
  relatesTo: Link[];
};
type Args = LinkArgs & {
  form: string;
  title: string;
  answers: string;
  dryRun: boolean;
};

const LINK_FLAGS = new Set([
  '--parent',
  '--no-parent',
  '--blocked-by',
  '--relates-to',
]);
const FLAGS = new Set(['--dry-run', '--title', '--answers', ...LINK_FLAGS]);

// A wrong link option. The message goes before the usage.
class UsageError extends Error {}

function parseNumber(flag: string, text: string): number {
  const number = Number(/^#?([1-9]\d*)$/.exec(text.trim())?.[1]);
  if (!Number.isSafeInteger(number))
    throw new UsageError(
      `${flag} needs an issue number, such as 12 or #12, not "${text}".`,
    );
  return number;
}

function addLink(links: Link[], flag: string, text: string): void {
  const colon = text.indexOf(':');
  const number = parseNumber(flag, colon === -1 ? text : text.slice(0, colon));
  const reason = colon === -1 ? '' : text.slice(colon + 1).trim();
  if (reason === '')
    throw new UsageError(`${flag} needs "<N>: <reason>", with a reason.`);
  if (links.some((link) => link.number === number))
    throw new UsageError(`${flag} names #${number} twice.`);
  links.push({ number, reason });
}

function setLinkOption(links: LinkArgs, flag: string, value: string): void {
  if (flag === '--blocked-by') addLink(links.blockedBy, flag, value);
  else if (flag === '--relates-to') addLink(links.relatesTo, flag, value);
  else if (flag === '--parent') {
    if (links.parent !== undefined)
      throw new UsageError(`${flag} can be used once.`);
    links.parent = parseNumber(flag, value);
  } else {
    if (links.noParent !== undefined)
      throw new UsageError(`${flag} can be used once.`);
    if (value.trim() === '') throw new UsageError(`${flag} needs a reason.`);
    links.noParent = value.trim();
  }
}

function parseArgs(argv: string[]): Args | undefined {
  let form: string | undefined;
  let title: string | undefined;
  let answers: string | undefined;
  let dryRun = false;
  const links: LinkArgs = {
    parent: undefined,
    noParent: undefined,
    blockedBy: [],
    relatesTo: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) break;
    if (arg === '--dry-run') dryRun = true;
    else if (LINK_FLAGS.has(arg)) {
      const value = argv[++i];
      if (value === undefined || FLAGS.has(value))
        throw new UsageError(`${arg} needs a value.`);
      setLinkOption(links, arg, value);
    } else if (arg === '--title' || arg === '--answers') {
      const value = argv[++i];
      // A flag as the value would swallow it: `--title --dry-run` must not
      // create a real issue. A title may still start with a hyphen.
      if (value === undefined || FLAGS.has(value)) return undefined;
      if (arg === '--answers' && value.trim() === '') return undefined;
      if (arg === '--title') title = value;
      else answers = value;
    } else if (arg.startsWith('-') || form !== undefined) return undefined;
    else form = arg;
  }
  if (links.parent !== undefined && links.noParent !== undefined)
    throw new UsageError('Use --parent or --no-parent, not both.');
  if (form === undefined || title === undefined || answers === undefined)
    return undefined;
  return { form, title, answers, dryRun, ...links };
}

function readAnswers(file: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(
      `${file} must hold a JSON object keyed by field id: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (!isRecord(parsed))
    throw new Error(`${file} must hold a JSON object keyed by field id.`);
  return parsed;
}

// A gh that cannot start (not on PATH) throws in Bun.spawnSync; report it as a
// failed run so callers take their failure path instead of crashing.
function runGh(gh: GhRunner, args: string[], stdin: string) {
  try {
    return gh(args, stdin);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      exitCode: 127,
      stdout: '',
      stderr: `${message}
`,
    };
  }
}

type GhResult = ReturnType<GhRunner>;
type Found = { number: number; state: string; title: string };

const UNEXPECTED = 'unexpected answer from gh';

// Reads gh's JSON. Throws with gh's own message when the run failed.
function readJson(result: GhResult): unknown {
  if (result.exitCode !== 0)
    throw new Error(result.stderr.trim() || `gh exit ${result.exitCode}`);
  return JSON.parse(result.stdout);
}

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0]?.trim() ?? '';
}

function isFound(value: unknown): value is Found {
  return (
    isRecord(value) &&
    typeof value['number'] === 'number' &&
    typeof value['state'] === 'string' &&
    typeof value['title'] === 'string'
  );
}

function readFound(value: unknown): Found[] {
  if (!Array.isArray(value) || !value.every(isFound))
    throw new Error(UNEXPECTED);
  return value;
}

// The words of a title, without what GitHub's search reads as syntax: quotes
// (which turn a hybrid search into a lexical one), qualifiers such as "issue:",
// parentheses, a leading hyphen, and the upper-case operators.
function searchWords(summary: string): string {
  return summary
    .trim()
    .replace(/^\[[^\]]*\]\s*/, '')
    .replace(/["“”:()]/g, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/^-+/, ''))
    .map((word) => (/^(?:AND|OR|NOT)$/.test(word) ? word.toLowerCase() : word))
    .filter((word) => word !== '')
    .join(' ');
}

// GitHub's hybrid search also finds issues that use other words. It allows 10
// searches per minute.
function hybridSearch(gh: GhRunner, words: string): Found[] {
  const answer = readJson(
    runGh(
      gh,
      [
        'api',
        '-X',
        'GET',
        'search/issues',
        '-f',
        `q=${words} repo:${REPO} is:issue`,
        '-f',
        'search_type=hybrid',
        '-F',
        `per_page=${DUPLICATE_LIMIT}`,
      ],
      '',
    ),
  );
  if (!isRecord(answer)) throw new Error(UNEXPECTED);
  if (answer['search_type'] !== 'hybrid') {
    const reason = answer['lexical_fallback_reason'];
    throw new Error(
      answer['search_type'] === 'lexical' && Array.isArray(reason)
        ? `GitHub ran a lexical search: ${reason.join(', ')}`
        : 'GitHub did not run a hybrid search',
    );
  }
  return readFound(answer['items']);
}

function titleSearch(gh: GhRunner, words: string): Found[] {
  return readFound(
    readJson(
      runGh(
        gh,
        [
          'issue',
          'list',
          '--repo',
          REPO,
          '--state',
          'all',
          '--search',
          `${words} in:title`,
          '--limit',
          String(DUPLICATE_LIMIT),
          '--json',
          'number,state,title',
        ],
        '',
      ),
    ),
  );
}

function duplicateList(found: Found[], matched: string): string {
  if (found.length === 0) return 'Possible duplicates: none found.\n';
  return (
    `Possible duplicates (open and closed issues ${matched}):\n` +
    found
      .map(
        (issue) =>
          `  #${issue.number} (${issue.state.toLowerCase()}) ${issue.title}\n`,
      )
      .join('')
  );
}

// Lists open and closed issues that may describe the same thing. It only
// warns: GitHub search is fuzzy, so it never blocks a new issue.
function possibleDuplicates(gh: GhRunner, summary: string): string {
  const words = searchWords(summary);
  try {
    if (words === '') throw new Error('the title has no words to search');
    try {
      return duplicateList(
        hybridSearch(gh, words),
        'close in meaning or words',
      );
    } catch (error) {
      const found = titleSearch(gh, words);
      return (
        `Only the title words were searched (${firstLine(error)}).\n` +
        duplicateList(found, 'with the title words')
      );
    }
  } catch (error) {
    return `Possible duplicates: could not search (${firstLine(error)}). Search by hand before creating it.\n`;
  }
}

function openRoadmaps(gh: GhRunner): string {
  const result = runGh(
    gh,
    [
      'issue',
      'list',
      '--repo',
      REPO,
      '--label',
      ROADMAP_LABEL,
      '--state',
      'open',
      '--limit',
      '200',
      '--json',
      'number,title',
    ],
    '',
  );
  try {
    const roadmaps = readJson(result);
    if (!Array.isArray(roadmaps)) throw new Error(UNEXPECTED);
    if (roadmaps.length === 0) return 'No roadmap is open.\n';
    const lines = roadmaps.map((roadmap: unknown) => {
      if (!isRecord(roadmap)) throw new Error(UNEXPECTED);
      return `  #${String(roadmap['number'])} ${String(roadmap['title'])}\n`;
    });
    return `Open roadmaps:\n${lines.join('')}`;
  } catch (error) {
    return `Could not list the open roadmaps (${firstLine(error)}).\n`;
  }
}

type Target = { id: string; url: string; open: boolean; roadmap: boolean };

function readTarget(gh: GhRunner, number: number): Target {
  const issue = readJson(
    runGh(
      gh,
      [
        'issue',
        'view',
        String(number),
        '--repo',
        REPO,
        '--json',
        'id,number,state,url,labels',
      ],
      '',
    ),
  );
  if (
    !isRecord(issue) ||
    typeof issue['id'] !== 'string' ||
    typeof issue['url'] !== 'string' ||
    !Array.isArray(issue['labels'])
  )
    throw new Error(UNEXPECTED);
  return {
    id: issue['id'],
    url: issue['url'],
    open: issue['state'] === 'OPEN',
    roadmap: issue['labels'].some(
      (label: unknown) => isRecord(label) && label['name'] === ROADMAP_LABEL,
    ),
  };
}

type Relation = 'parent' | 'blocked-by' | 'relates-to';

// One link to make on the new issue. `text` is what the command prints and,
// when the link has a reason, the comment it writes.
type Step = {
  text: string;
  comment: boolean;
  target?: { relation: Relation; number: number };
};

function linkSteps(args: LinkArgs): Step[] {
  const steps: Step[] = [];
  if (args.parent !== undefined)
    steps.push({
      text: `Sub-issue of #${args.parent}`,
      comment: false,
      target: { relation: 'parent', number: args.parent },
    });
  if (args.noParent !== undefined)
    steps.push({ text: `No roadmap: ${args.noParent}`, comment: true });
  for (const { number, reason } of args.blockedBy)
    steps.push({
      text: `Blocked by #${number}: ${reason}`,
      comment: true,
      target: { relation: 'blocked-by', number },
    });
  for (const { number, reason } of args.relatesTo)
    steps.push({
      text: `Relates to #${number}: ${reason}`,
      comment: true,
      target: { relation: 'relates-to', number },
    });
  return steps;
}

// Why an issue cannot be the target of a relation, if it cannot.
function targetProblem(target: Target, relation: Relation): string | undefined {
  // `gh issue view` also answers for a pull request.
  if (target.url.includes('/pull/')) return 'is a pull request, not an issue.';
  if (relation === 'parent') {
    if (!target.open) return 'is closed, so it cannot be the parent.';
    if (!target.roadmap)
      return `does not have the "${ROADMAP_LABEL}" label, so it cannot be the parent.`;
  }
  if (relation === 'blocked-by' && !target.open)
    return 'is closed, so it cannot block the new issue.';
  return undefined;
}

// Reads the node id of every target, and collects every problem.
function checkTargets(gh: GhRunner, steps: Step[]) {
  const ids = new Map<number, string>();
  const problems = new Set<string>();
  for (const { target } of steps) {
    if (!target) continue;
    try {
      const issue = readTarget(gh, target.number);
      const problem = targetProblem(issue, target.relation);
      if (problem) problems.add(`#${target.number} ${problem}`);
      ids.set(target.number, issue.id);
    } catch (error) {
      problems.add(
        `#${target.number} could not be read (${firstLine(error)}).`,
      );
    }
  }
  return { ids, problems: [...problems] };
}

// The same mutations as docs/findings.md, "Relate two issues".
function relate(
  gh: GhRunner,
  relation: Relation,
  newId: string,
  targetId: string,
): GhResult {
  const [a, b] = relation === 'parent' ? [targetId, newId] : [newId, targetId];
  const mutation = {
    parent: 'addSubIssue(input:{issueId:$a,subIssueId:$b})',
    'blocked-by': 'addBlockedBy(input:{issueId:$a,blockingIssueId:$b})',
    'relates-to': 'addRelatesTo(input:{issueId:$a,relatedIssueId:$b})',
  }[relation];
  return runGh(
    gh,
    [
      'api',
      'graphql',
      '-f',
      `a=${a}`,
      '-f',
      `b=${b}`,
      '-f',
      `query=mutation($a:ID!,$b:ID!){${mutation}{issue{number}}}`,
    ],
    '',
  );
}

function ghError(result: GhResult): string | undefined {
  if (result.exitCode === 0) return undefined;
  return (
    result.stderr.trim().replace(/\s*\n\s*/g, '; ') ||
    `gh exit ${result.exitCode}`
  );
}

// Makes every link it can on the new issue, and returns what is missing.
function makeLinks(
  gh: GhRunner,
  number: string | undefined,
  steps: Step[],
  ids: Map<number, string>,
): string[] {
  let newId: string | undefined;
  let noId = 'gh printed no issue URL';
  if (number !== undefined && steps.some((step) => step.target)) {
    try {
      newId = readTarget(gh, Number(number)).id;
    } catch (error) {
      noId = firstLine(error);
    }
  }

  const missing: string[] = [];
  for (const { text, comment, target } of steps) {
    if (target) {
      const targetId = ids.get(target.number);
      const error =
        newId === undefined || targetId === undefined
          ? noId
          : ghError(relate(gh, target.relation, newId, targetId));
      if (error !== undefined) {
        const what = comment
          ? 'the relationship and the comment'
          : 'the relationship';
        missing.push(`${what} "${text}": ${error}`);
        continue;
      }
    }
    if (!comment) continue;
    const error =
      number === undefined
        ? noId
        : ghError(
            runGh(
              gh,
              ['issue', 'comment', number, '--repo', REPO, '--body-file', '-'],
              text,
            ),
          );
    if (error !== undefined) missing.push(`the comment "${text}": ${error}`);
  }
  return missing;
}

function bullets(lines: string[]): string {
  return lines.map((line) => `- ${line}\n`).join('');
}

export function main(argv: string[], io: Io): number {
  let args: Args | undefined;
  try {
    args = parseArgs(argv);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    io.err(`issue:new: ${error.message}\n\n`);
  }
  if (!args) {
    io.err(USAGE);
    return 2;
  }

  let issue: Issue;
  try {
    const form = loadForm(args.form);
    issue = buildIssue(form, args.title, readAnswers(args.answers));
  } catch (error) {
    if (error instanceof InvalidAnswers) {
      io.err(
        `issue:new: the answers do not fit ${FORMS_DIR}/${args.form}.yml:\n` +
          bullets(error.problems) +
          'No issue was created.\n',
      );
    } else {
      io.err(
        `issue:new: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
    return 1;
  }

  const steps = linkSteps(args);
  const lacksParent =
    FORMS_WITH_PARENT.has(args.form) &&
    args.parent === undefined &&
    args.noParent === undefined;

  if (args.dryRun) {
    io.out(
      `Title: ${issue.title}\nLabels: ${issue.labels.join(', ')}\n\n${issue.body}`,
    );
    io.out(`\n${possibleDuplicates(io.gh, args.title)}`);
    if (lacksParent)
      io.out(`\nCreating the issue ${NEEDS_PARENT}\n${openRoadmaps(io.gh)}`);
  } else if (lacksParent) {
    io.err(
      `issue:new: creating the issue ${NEEDS_PARENT}\n${openRoadmaps(io.gh)}No issue was created.\n`,
    );
    return 1;
  }

  const { ids, problems } = checkTargets(io.gh, steps);
  if (problems.length > 0) {
    io.err(
      `issue:new: the links cannot be made:\n${bullets(problems)}No issue was created.\n`,
    );
    return 1;
  }
  if (args.dryRun) {
    if (steps.length > 0)
      io.out(
        `\nLinks it would make:\n${steps.map((step) => `  ${step.text}\n`).join('')}`,
      );
    return 0;
  }

  const ghArgs = [
    'issue',
    'create',
    '--repo',
    REPO,
    '--title',
    issue.title,
    ...issue.labels.flatMap((label) => ['--label', label]),
    '--body-file',
    '-',
  ];
  const result = runGh(io.gh, ghArgs, issue.body);
  if (result.exitCode !== 0) {
    io.err(
      `issue:new: gh issue create failed; check the issue list before retrying.\n${result.stderr}`,
    );
    return 1;
  }
  // Printed before the links, so it is not lost if the command is stopped.
  io.out(result.stdout);
  const url = result.stdout.trim();
  const number = /\/issues\/(\d+)$/.exec(url)?.[1];
  const missing = makeLinks(io.gh, number, steps, ids);
  if (missing.length > 0) {
    io.err(
      `issue:new: the issue exists (${number === undefined ? 'find it in the issue list' : url}), but some links are missing. Do not run the command again: it would open the issue twice.\n` +
        bullets(missing) +
        'Add what is missing by hand, as docs/findings.md, "Relate two issues", says.\n',
    );
    return 1;
  }
  io.out(steps.map((step) => `${step.text}\n`).join(''));
  return 0;
}

const spawnGh: GhRunner = (args, stdin) => {
  const run = Bun.spawnSync(['gh', ...args], {
    stdin: Buffer.from(stdin),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: run.exitCode,
    stdout: run.stdout.toString(),
    stderr: run.stderr.toString(),
  };
};

if (import.meta.main) {
  process.exit(
    main(process.argv.slice(2), {
      gh: spawnGh,
      out: (s) => process.stdout.write(s),
      err: (s) => process.stderr.write(s),
    }),
  );
}
