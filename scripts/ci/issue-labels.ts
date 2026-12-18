// Sets one `priority:*` and one `area:*` label on an issue from its form answers,
// the `### Priority` and `### Area` sections of the body. Issue forms can only add
// fixed labels, so .github/workflows/issue-labels.yml runs this on every Finding,
// Idea, and Bug. Ported from ydafy/Selene-project scripts/ci/label-finding.sh.
//
// An answer is the non-empty lines between its `### ` heading and the next one.
// It matches only when it is exactly one line equal to a form option. An answer
// that does not match leaves that label group unchanged, and the script comments
// once (marked with MARKER) with the valid options. Any gh failure exits 1, so the
// workflow run fails instead of leaving wrong labels unnoticed.
// The body is untrusted input. It is read as JSON and only selects labels from
// the fixed tables below. It never reaches a command line.
// Imports nothing outside scripts/ci: the workflow checks out only this folder.
//
// Usage: bun scripts/ci/issue-labels.ts [--dry-run] <issue-number>
// Runs with gh and GH_REPO from the workflow; also usable locally with gh.
// Only comments by ISSUE_LABELS_BOT_LOGIN (default github-actions, the login gh
// reports for github.token) count as already posted.

export type GhRunner = (
  args: string[],
  stdin: string,
) => { exitCode: number; stdout: string; stderr: string };

type Io = {
  gh: GhRunner;
  out: (s: string) => void;
  err: (s: string) => void;
  botLogin: string;
};

const USAGE =
  'Usage: bun scripts/ci/issue-labels.ts [--dry-run] <issue-number>\n';

export const MARKER = '<!-- issue-labels:missing-answers -->';

// In the order of the forms in .github/ISSUE_TEMPLATE. issue-labels.test.ts
// fails when a form's options drift from these.
export const PRIORITY_OPTIONS = [
  'Critical (money, data loss, or production broken)',
  'High (wrong behavior users will hit)',
  'Medium (edge case or degraded experience)',
  'Low (cleanup, tooling, docs)',
] as const;
export const AREA_OPTIONS = [
  'mobile',
  'admin',
  'db',
  'pricing',
  'ci',
  'docs',
  'tooling',
] as const;

type Group = {
  heading: 'Priority' | 'Area';
  prefix: string;
  options: readonly string[];
  label: (option: string) => string;
};

const GROUPS: Group[] = [
  {
    heading: 'Priority',
    prefix: 'priority:',
    options: PRIORITY_OPTIONS,
    // "High (wrong behavior users will hit)" is `priority:high`.
    label: (option) => `priority:${option.split(' ')[0]?.toLowerCase()}`,
  },
  {
    heading: 'Area',
    prefix: 'area:',
    options: AREA_OPTIONS,
    label: (option) => `area:${option}`,
  },
];

type Problem = 'missing' | 'repeated' | 'many' | 'unmatched';
type Resolved =
  { group: Group; label: string } | { group: Group; problem: Problem };

// Blanks every line inside a fenced code block, so a `### ` line typed into a
// free-text answer (such as Evidence, which the form renders as a fence) is
// never read as a heading. A fence closes only with the same character, at
// least as long, and nothing after it, as in CommonMark. An unclosed fence
// runs to the end of the body.
function outsideFences(lines: string[]): string[] {
  let open: { char: string; length: number } | undefined;
  return lines.map((line) => {
    const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open === undefined) {
      if (fence?.[1] === undefined) return line;
      const char = fence[1][0] ?? '`';
      if (char === '`' && fence[2]?.includes('`')) return line;
      open = { char, length: fence[1].length };
      return '';
    }
    const marker = fence?.[1];
    if (
      marker !== undefined &&
      marker[0] === open.char &&
      marker.length >= open.length &&
      /^[ \t]*$/.test(fence?.[2] ?? '')
    )
      open = undefined;
    return '';
  });
}

function answerLines(lines: string[], heading: string): string[] | undefined {
  const start = lines.indexOf(`### ${heading}`);
  if (start === -1) return undefined;
  const answer: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('### ')) break;
    if (line.trim() !== '') answer.push(line.trim());
  }
  return answer;
}

function resolve(lines: string[], group: Group): Resolved {
  // A heading typed into a free-text answer would add a second section, and
  // either copy could be the dropdown's, so neither one is trusted.
  const headings = lines.filter((line) => line === `### ${group.heading}`);
  if (headings.length > 1) return { group, problem: 'repeated' };
  const answer = answerLines(lines, group.heading);
  if (answer === undefined) return { group, problem: 'missing' };
  if (answer.length > 1) return { group, problem: 'many' };
  const option = group.options.find((candidate) => candidate === answer[0]);
  if (option === undefined) return { group, problem: 'unmatched' };
  return { group, label: group.label(option) };
}

type IssueData = {
  body: string;
  labels: string[];
  comments: { author: string; body: string }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseIssue(stdout: string): IssueData | undefined {
  let data: unknown;
  try {
    data = JSON.parse(stdout);
  } catch {
    return undefined;
  }
  if (!isRecord(data) || typeof data['body'] !== 'string') return undefined;
  const { labels, comments } = data;
  if (!Array.isArray(labels) || !Array.isArray(comments)) return undefined;
  const names = labels.map((label) =>
    isRecord(label) && typeof label['name'] === 'string' ? label['name'] : null,
  );
  const parsedComments = comments.map((comment) => {
    if (!isRecord(comment) || typeof comment['body'] !== 'string') return null;
    const author = comment['author'];
    const login =
      isRecord(author) && typeof author['login'] === 'string'
        ? author['login']
        : '';
    return { author: login, body: comment['body'] };
  });
  if (names.includes(null) || parsedComments.includes(null)) return undefined;
  return {
    body: data['body'],
    labels: names.filter((name) => name !== null),
    comments: parsedComments.filter((comment) => comment !== null),
  };
}

function missingAnswersComment(failed: { group: Group; problem: Problem }[]) {
  const reasons = failed.map(({ group, problem }) => {
    if (problem === 'missing')
      return `- The \`### ${group.heading}\` heading is missing.`;
    if (problem === 'repeated')
      return `- The \`### ${group.heading}\` heading appears more than once. Keep only the form's own heading.`;
    if (problem === 'many')
      return `- The \`### ${group.heading}\` heading must keep exactly one option.`;
    return `- The \`### ${group.heading}\` answer is not one of the options.`;
  });
  const options = failed.flatMap(({ group }) => [
    '',
    `\`### ${group.heading}\`:`,
    '',
    ...group.options.map((option) => `- ${option}`),
  ]);
  return [
    MARKER,
    'The issue labeler could not read every answer it needs from this issue body:',
    '',
    ...reasons,
    '',
    'Under each heading, put one of the lines below exactly as written, then edit the issue. The labeler runs again when the body changes.',
    ...options,
    '',
  ].join('\n');
}

function runGh(io: Io, args: string[], stdin: string) {
  try {
    return io.gh(args, stdin);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 1, stdout: '', stderr: `${message}\n` };
  }
}

function parseArgs(argv: string[]) {
  const dryRun = argv[0] === '--dry-run';
  const rest = dryRun ? argv.slice(1) : argv;
  const [issue] = rest;
  if (rest.length !== 1 || issue === undefined || !/^[0-9]+$/.test(issue))
    return undefined;
  return { dryRun, issue };
}

export function main(argv: string[], io: Io): number {
  const args = parseArgs(argv);
  if (!args) {
    io.err(USAGE);
    return 2;
  }
  const { dryRun, issue } = args;
  const fail = (command: string, stderr: string) => {
    io.err(`issue-labels: gh issue ${command} ${issue} failed.\n${stderr}`);
    return 1;
  };

  const view = runGh(
    io,
    ['issue', 'view', issue, '--json', 'body,labels,comments'],
    '',
  );
  if (view.exitCode !== 0) return fail('view', view.stderr);
  const data = parseIssue(view.stdout);
  if (!data) {
    io.err(
      `issue-labels: gh issue view ${issue} did not return a body, labels, and comments.\n`,
    );
    return 1;
  }

  const lines = outsideFences(data.body.split(/\r?\n/));
  const resolved = GROUPS.map((group) => resolve(lines, group));
  const add: string[] = [];
  const remove: string[] = [];
  for (const result of resolved) {
    if (!('label' in result)) continue;
    if (!data.labels.includes(result.label)) add.push(result.label);
    for (const name of data.labels)
      if (name.startsWith(result.group.prefix) && name !== result.label)
        remove.push(name);
  }
  const [priority, area] = resolved.map((result) =>
    'label' in result ? result.label : 'unmatched',
  );
  io.out(
    `#${issue}: priority=${priority} area=${area} add=[${add.join(',')}] remove=[${remove.join(',')}]\n`,
  );

  if (!dryRun && add.length + remove.length > 0) {
    const edit = runGh(
      io,
      [
        'issue',
        'edit',
        issue,
        ...(add.length > 0 ? ['--add-label', add.join(',')] : []),
        ...(remove.length > 0 ? ['--remove-label', remove.join(',')] : []),
      ],
      '',
    );
    if (edit.exitCode !== 0) return fail('edit', edit.stderr);
  }

  // A label already in the group wins over an answer the labeler cannot read,
  // such as an issue opened from an older form, so it comments only on the
  // groups that would stay without a label.
  const unreadable = resolved.filter((result) => 'problem' in result);
  const failed = unreadable.filter(
    ({ group }) => !data.labels.some((name) => name.startsWith(group.prefix)),
  );
  if (failed.length === 0) {
    if (unreadable.length > 0)
      io.out(
        `#${issue}: kept the labels already set for the answers it could not read\n`,
      );
    return 0;
  }

  const posted = data.comments.some(
    (comment) =>
      comment.author === io.botLogin && comment.body.includes(MARKER),
  );
  if (posted) {
    io.out(`#${issue}: missing-answers comment already posted\n`);
    return 0;
  }
  const comment = missingAnswersComment(failed);
  if (dryRun) {
    io.out(`#${issue}: would comment:\n${comment}`);
    return 0;
  }
  const result = runGh(
    io,
    ['issue', 'comment', issue, '--body-file', '-'],
    comment,
  );
  if (result.exitCode !== 0) return fail('comment', result.stderr);
  io.out(`#${issue}: commented on missing answers\n`);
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
      botLogin: process.env['ISSUE_LABELS_BOT_LOGIN'] ?? 'github-actions',
    }),
  );
}
