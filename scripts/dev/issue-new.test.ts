import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildIssue,
  type GhRunner,
  type IssueForm,
  loadForm,
  main,
} from './issue-new';

const FORM: IssueForm = {
  name: 'Sample',
  title: '[Sample] ',
  labels: ['sample'],
  body: [
    { type: 'markdown', attributes: { value: 'Guidance, not an answer.' } },
    {
      type: 'textarea',
      id: 'what',
      attributes: { label: 'What happens' },
      validations: { required: true },
    },
    {
      type: 'dropdown',
      id: 'priority',
      attributes: { label: 'Priority', options: ['High (one)', 'Low (two)'] },
      validations: { required: true },
    },
    {
      type: 'textarea',
      id: 'evidence',
      attributes: { label: 'Evidence', render: 'text' },
    },
    { type: 'input', id: 'found', attributes: { label: 'Found while' } },
  ],
};

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function answersFile(answers: unknown): string {
  const root = mkdtempSync(join(tmpdir(), 'issue-new-'));
  roots.push(root);
  const file = join(root, 'answers.json');
  writeFileSync(file, JSON.stringify(answers));
  return file;
}

function problemsOf(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    if (
      error instanceof Error &&
      'problems' in error &&
      Array.isArray(error.problems)
    )
      return error.problems.map(String);
    return [String(error)];
  }
  throw new Error('expected the answers to be refused');
}

type Call = { args: string[]; stdin: string };
type Reply = ReturnType<GhRunner>;
type Command =
  'hybrid' | 'titles' | 'roadmaps' | 'view' | 'create' | 'graphql' | 'comment';

const ok = (value: unknown): Reply => ({
  exitCode: 0,
  stdout: typeof value === 'string' ? value : JSON.stringify(value),
  stderr: '',
});
const failed = (stderr: string): Reply => ({ exitCode: 1, stdout: '', stderr });

function commandOf(args: string[]): Command {
  const [group, verb] = args;
  if (group === 'api') return verb === 'graphql' ? 'graphql' : 'hybrid';
  if (verb === 'list') return args.includes('--label') ? 'roadmaps' : 'titles';
  if (verb === 'view' || verb === 'create' || verb === 'comment') return verb;
  throw new Error(`unexpected gh ${args.join(' ')}`);
}

const NEW_URL = 'https://github.com/ydafy/cotizador/issues/900';

// What `gh issue view` answers for each number; any other number does not exist.
const EXISTING: Record<
  string,
  { state: string; kind: string; labels: string[] }
> = {
  12: { state: 'OPEN', kind: 'issues', labels: ['finding'] },
  13: { state: 'OPEN', kind: 'issues', labels: [] },
  14: { state: 'OPEN', kind: 'issues', labels: ['roadmap'] },
  20: { state: 'CLOSED', kind: 'issues', labels: ['finding'] },
  21: { state: 'CLOSED', kind: 'issues', labels: ['roadmap'] },
  30: { state: 'OPEN', kind: 'pull', labels: ['roadmap'] },
  900: { state: 'OPEN', kind: 'issues', labels: ['finding'] },
};

function viewReply(args: string[]): Reply {
  const number = args[2] ?? '';
  const issue = EXISTING[number];
  if (!issue)
    return failed(`GraphQL: Could not resolve to an issue (#${number})\n`);
  return ok({
    id: `ID_${number}`,
    number: Number(number),
    state: issue.state,
    url: `https://github.com/ydafy/cotizador/${issue.kind}/${number}`,
    labels: issue.labels.map((name) => ({ name })),
  });
}

function fakeGh(
  replies: Partial<Record<Command, (args: string[]) => Reply>> = {},
) {
  const calls: Call[] = [];
  const answers: Record<Command, (args: string[]) => Reply> = {
    hybrid: () => ok({ total_count: 0, search_type: 'hybrid', items: [] }),
    titles: () => ok([]),
    roadmaps: () =>
      ok([
        { number: 216, title: 'Roadmap: workflow' },
        { number: 14, title: 'Roadmap: v1 pilot' },
      ]),
    view: viewReply,
    create: () => ok(`${NEW_URL}\n`),
    graphql: () => ok({ data: {} }),
    comment: () => ok('https://github.com/comment\n'),
    ...replies,
  };
  const gh: GhRunner = (args, stdin) => {
    calls.push({ args, stdin });
    return answers[commandOf(args)](args);
  };
  const commands = () => calls.map((call) => commandOf(call.args));
  return { gh, calls, commands };
}

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) },
    out: () => out.join(''),
    err: () => err.join(''),
  };
}

describe('buildIssue', () => {
  it('renders each answer field in form order, with the title prefix and labels', () => {
    const issue = buildIssue(FORM, 'Something breaks', {
      what: 'It breaks.\nTwice.',
      priority: 'High (one)',
      evidence: 'log line',
    });
    expect(issue.title).toBe('[Sample] Something breaks');
    expect(issue.labels).toEqual(['sample']);
    expect(issue.body).toBe(
      [
        '### What happens',
        '',
        'It breaks.\nTwice.',
        '',
        '### Priority',
        '',
        'High (one)',
        '',
        '### Evidence',
        '',
        '```text',
        'log line',
        '```',
        '',
        '### Found while',
        '',
        '_No response_',
        '',
      ].join('\n'),
    );
  });

  it('keeps a summary that already has the prefix', () => {
    const issue = buildIssue(FORM, '[Sample] Already', {
      what: 'x',
      priority: 'Low (two)',
    });
    expect(issue.title).toBe('[Sample] Already');
  });

  it('fences a rendered answer with a fence longer than any it contains', () => {
    const issue = buildIssue(FORM, 's', {
      what: 'x',
      priority: 'Low (two)',
      evidence: '```\ninner\n```',
    });
    expect(issue.body).toContain('````text\n```\ninner\n```\n````');
  });

  it('refuses a missing or blank required answer', () => {
    expect(problemsOf(() => buildIssue(FORM, 's', { what: '  \n' }))).toEqual([
      '"what" (What happens) is required.',
      '"priority" (Priority) is required. Use exactly one of:\n  High (one)\n  Low (two)',
    ]);
  });

  it('refuses a dropdown answer that is not exactly one option', () => {
    expect(
      problemsOf(() => buildIssue(FORM, 's', { what: 'x', priority: 'High' })),
    ).toEqual([
      '"priority" (Priority) must be exactly one of:\n  High (one)\n  Low (two)',
    ]);
  });

  it('refuses a free-text line that would add a section heading', () => {
    expect(
      problemsOf(() =>
        buildIssue(FORM, 's', {
          what: 'It breaks.\n### Priority\n\nHigh (one)',
          priority: 'Low (two)',
        }),
      ),
    ).toEqual([
      '"what" (What happens) has a line that starts with "### ", which the labeler reads as a section heading. Use "####" or plain text.',
    ]);
  });

  it('refuses a free-text answer with an unclosed code fence', () => {
    for (const what of ['Steps:\n```text\nlog', 'Steps:\n~~~\nlog']) {
      expect(
        problemsOf(() =>
          buildIssue(FORM, 's', { what, priority: 'Low (two)' }),
        ),
      ).toEqual([
        '"what" (What happens) opens a code fence it does not close, which would hide the next sections from the labeler. Close it or remove it.',
      ]);
    }
  });

  it('keeps a free-text answer with a closed code fence', () => {
    const issue = buildIssue(FORM, 's', {
      what: 'Steps:\n```text\nlog\n```',
      priority: 'Low (two)',
    });
    expect(issue.body).toContain('Steps:\n```text\nlog\n```');
    expect(issue.body).toContain('### Priority\n\nLow (two)\n');
  });

  it('keeps "###" inside a line and inside a rendered block', () => {
    const issue = buildIssue(FORM, 's', {
      what: 'The parser reads ### Priority headings.',
      priority: 'Low (two)',
      evidence: '### Priority\nHigh (one)',
    });
    expect(issue.body).toContain('The parser reads ### Priority headings.');
    expect(issue.body).toContain('```text\n### Priority\nHigh (one)\n```');
    expect(issue.body).toContain('### Priority\n\nLow (two)\n');
  });

  it('refuses unknown field ids and non-text answers', () => {
    expect(
      problemsOf(() =>
        buildIssue(FORM, 's', {
          what: 'x',
          priority: 'Low (two)',
          suggestion: 'y',
          found: 3,
        }),
      ),
    ).toEqual([
      '"found" (Found while) must be text.',
      'Unknown field "suggestion". The form has: what, priority, evidence, found.',
    ]);
  });

  it('refuses a blank summary', () => {
    expect(
      problemsOf(() =>
        buildIssue(FORM, ' ', { what: 'x', priority: 'Low (two)' }),
      ),
    ).toEqual(['The title summary is required.']);
  });
});

describe('loadForm', () => {
  it('reads a form from .github/ISSUE_TEMPLATE', () => {
    const form = loadForm('finding');
    expect(form.title).toBe('[Finding] ');
    expect(form.labels).toEqual(['finding']);
  });

  it('names the forms that exist when the name is unknown', () => {
    expect(() => loadForm('nope')).toThrow(
      /Unknown form "nope"\. Forms: agent-mistake, bug, finding, idea/,
    );
  });
});

// Dropdown answers come from the form itself, so a change to the options of a
// form does not break tests that are about the command, not the options.
function firstOption(form: IssueForm, id: string): string {
  const field = form.body.find((f) => f.id === id);
  const option = field?.attributes.options?.[0];
  if (option === undefined) throw new Error(`no options for "${id}"`);
  return option;
}

// The Priority and Area options every Finding, Idea, and Bug asks for
// (odd/tasks/issue-workflow.md, S5).
const PRIORITY_OPTIONS = [
  'Critical (money, data loss, or production broken)',
  'High (wrong behavior users will hit)',
  'Medium (edge case or degraded experience)',
  'Low (cleanup, tooling, docs)',
];
const AREA_OPTIONS = [
  'mobile',
  'admin',
  'db',
  'pricing',
  'ci',
  'docs',
  'tooling',
];

const headings = (body: string) =>
  body.split('\n').filter((line) => line.startsWith('### '));

describe('the repository forms', () => {
  it('renders a Finding with its prefix, label, and headings in form order', () => {
    const form = loadForm('finding');
    const issue = buildIssue(form, 'Docs drift', {
      what: 'x',
      where: 'y',
      impact: 'z',
      'done-when': 'The guard test passes.',
      priority: firstOption(form, 'priority'),
      area: firstOption(form, 'area'),
    });
    expect(issue.title).toBe('[Finding] Docs drift');
    expect(issue.labels).toEqual(['finding']);
    expect(headings(issue.body)).toEqual([
      '### What happens',
      '### Where',
      '### Why it matters',
      '### Done when',
      '### Priority',
      '### Area',
      '### Evidence',
      '### Found while',
    ]);
    expect(issue.body).toContain('### Done when\n\nThe guard test passes.\n');
  });

  it('renders an Idea with its prefix, label, and headings in form order', () => {
    const form = loadForm('idea');
    const issue = buildIssue(form, 'Offline quotes', {
      what: 'Quote without signal.',
      why: 'Plants have poor coverage.',
      when: 'second company',
      priority: firstOption(form, 'priority'),
      area: firstOption(form, 'area'),
    });
    expect(issue.title).toBe('[Idea] Offline quotes');
    expect(issue.labels).toEqual(['idea']);
    expect(headings(issue.body)).toEqual([
      '### Idea',
      '### Why',
      '### When to revisit',
      '### Priority',
      '### Area',
      '### Notes',
    ]);
  });

  it('requires what an Idea is, why, when to revisit it, its priority, and its area', () => {
    expect(problemsOf(() => buildIssue(loadForm('idea'), 's', {}))).toEqual([
      '"what" (Idea) is required.',
      '"why" (Why) is required.',
      '"when" (When to revisit) is required.',
      `"priority" (Priority) is required. Use exactly one of:\n  ${PRIORITY_OPTIONS.join('\n  ')}`,
      `"area" (Area) is required. Use exactly one of:\n  ${AREA_OPTIONS.join('\n  ')}`,
    ]);
  });

  it('renders a Bug with its prefix, label, and headings in form order', () => {
    const form = loadForm('bug');
    const issue = buildIssue(form, 'Quote total blank', {
      steps: '1. Open a quote.',
      expected: 'A total.',
      actual: 'Blank.',
      where: firstOption(form, 'where'),
      priority: firstOption(form, 'priority'),
      area: firstOption(form, 'area'),
    });
    expect(issue.title).toBe('[Bug] Quote total blank');
    expect(issue.labels).toEqual(['bug']);
    expect(headings(issue.body)).toEqual([
      '### Steps to reproduce',
      '### Expected',
      '### Actual',
      '### Where',
      '### Priority',
      '### Area',
      '### App version and environment',
      '### Sentry issue',
    ]);
  });

  it('renders an agent mistake with its prefix, label, and headings in form order', () => {
    const issue = buildIssue(loadForm('agent-mistake'), 'Skipped the RED run', {
      did: 'Wrote the code before the test.',
      expected: 'A failing test first.',
      evidence: 'odd/tasks/<feature>.md, L3',
    });
    expect(issue.title).toBe('[Agent mistake] Skipped the RED run');
    expect(issue.labels).toEqual(['agent-mistake']);
    expect(headings(issue.body)).toEqual([
      '### What the agent did',
      '### What the maintainer expected',
      '### Evidence',
      '### Why no check caught it',
      '### Proposed fix',
    ]);
  });

  it('asks every Finding, Idea, and Bug for the same Priority and Area options', () => {
    for (const name of ['finding', 'idea', 'bug']) {
      const form = loadForm(name);
      const options = (id: string) =>
        form.body.find((field) => field.id === id)?.attributes.options;
      expect({ name, priority: options('priority') }).toEqual({
        name,
        priority: PRIORITY_OPTIONS,
      });
      expect({ name, area: options('area') }).toEqual({
        name,
        area: AREA_OPTIONS,
      });
    }
  });
});

function runMain(argv: string[], gh: GhRunner) {
  const c = capture();
  const code = main(argv, { gh, ...c.io });
  return { code, out: c.out(), err: c.err() };
}

const notANumber = (flag: string, value: string) =>
  `${flag} needs an issue number, such as 12 or #12, not "${value}".`;
const noReason = (flag: string) =>
  `${flag} needs "<N>: <reason>", with a reason.`;

// What was sent after `gh issue create`: each mutation as its name and
// variables, and each comment as its issue and body.
const sentAfterCreate = (calls: Call[]) =>
  calls
    .slice(calls.findIndex((call) => call.args[1] === 'create') + 1)
    .map(({ args, stdin }) => {
      if (args[1] === 'graphql') {
        const mutation = /\{(\w+)\(input/.exec(args[7] ?? '')?.[1];
        return `${mutation} ${args[3]} ${args[5]}`;
      }
      return args[1] === 'comment' ? `#${args[2]} ${stdin}` : args[1];
    });

const missing = (where: string, ...lines: string[]) =>
  `issue:new: the issue exists (${where}), but some links are missing. Do not run the command again: it would open the issue twice.\n` +
  lines.map((line) => `- ${line}\n`).join('') +
  'Add what is missing by hand, as docs/findings.md, "Relate two issues", says.\n';

describe('main', () => {
  const findingForm = loadForm('finding');
  const finding = {
    what: 'It breaks.',
    where: 'file.ts:1',
    impact: 'Users see nothing.',
    priority: firstOption(findingForm, 'priority'),
    area: firstOption(findingForm, 'area'),
  };
  const NO_PARENT = ['--no-parent', 'no roadmap covers it'];
  const ROADMAPS =
    'Open roadmaps:\n  #216 Roadmap: workflow\n  #14 Roadmap: v1 pilot\n';

  const create = (gh: GhRunner, ...options: string[]) =>
    runMain(
      [
        'finding',
        '--title',
        'Docs drift',
        '--answers',
        answersFile(finding),
        ...options,
      ],
      gh,
    );

  // `preview` is the part of a --dry-run that shows the issue itself.
  const dryRunTitled = (title: string, gh: GhRunner, ...options: string[]) => {
    const result = runMain(
      [
        'finding',
        '--title',
        title,
        '--answers',
        answersFile(finding),
        '--dry-run',
        ...options,
      ],
      gh,
    );
    const issue = buildIssue(findingForm, title, finding);
    return {
      ...result,
      preview: `Title: ${issue.title}\nLabels: finding\n\n${issue.body}`,
    };
  };
  const dryRun = (gh: GhRunner, ...options: string[]) =>
    dryRunTitled('Docs drift', gh, ...options);
  const NO_PARENT_LINK =
    '\nLinks it would make:\n  No roadmap: no roadmap covers it\n';

  it('creates the issue with gh and prints its URL', () => {
    const { gh, calls } = fakeGh();
    const result = create(gh, '--parent', '14');
    const created = calls.find((call) => call.args[1] === 'create');
    expect(created).toEqual({
      args: [
        'issue',
        'create',
        '--repo',
        'ydafy/cotizador',
        '--title',
        '[Finding] Docs drift',
        '--label',
        'finding',
        '--body-file',
        '-',
      ],
      stdin: buildIssue(findingForm, 'Docs drift', finding).body,
    });
    expect(result).toEqual({
      code: 0,
      out: `${NEW_URL}\nSub-issue of #14\n`,
      err: '',
    });
  });

  describe('possible duplicates', () => {
    const titleSearch = {
      args: [
        'issue',
        'list',
        '--repo',
        'ydafy/cotizador',
        '--state',
        'all',
        '--search',
        'Docs drift in:title',
        '--limit',
        '5',
        '--json',
        'number,state,title',
      ],
      stdin: '',
    };

    it('lists what the hybrid search finds, without creating the issue', () => {
      const { gh, calls } = fakeGh({
        hybrid: () =>
          ok({
            total_count: 2,
            incomplete_results: false,
            search_type: 'hybrid',
            items: [
              { number: 796, state: 'open', title: '[Finding] Stale pages' },
              { number: 12, state: 'closed', title: '[Idea] Docs drift check' },
            ],
          }),
      });
      const result = dryRun(gh, ...NO_PARENT);
      expect(calls).toEqual([
        {
          args: [
            'api',
            '-X',
            'GET',
            'search/issues',
            '-f',
            'q=Docs drift repo:ydafy/cotizador is:issue',
            '-f',
            'search_type=hybrid',
            '-F',
            'per_page=5',
          ],
          stdin: '',
        },
      ]);
      expect(result.code).toBe(0);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates (open and closed issues close in meaning or words):\n` +
          '  #796 (open) [Finding] Stale pages\n' +
          '  #12 (closed) [Idea] Docs drift check\n' +
          NO_PARENT_LINK,
      );
      expect(result.err).toBe('');
    });

    it('says so when the search finds nothing', () => {
      const result = dryRun(fakeGh().gh, ...NO_PARENT);
      expect(result.code).toBe(0);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates: none found.\n${NO_PARENT_LINK}`,
      );
    });

    it('drops the prefix and the search syntax from the title', () => {
      for (const [title, words] of [
        ['[Finding] Docs drift', 'Docs drift'],
        ['issue:new misses "other words"', 'issue new misses other words'],
        ['-1 retry and --dry-run re-run', '1 retry and dry-run re-run'],
        [
          'Price AND floor OR rate NOT (saved)',
          'Price and floor or rate not saved',
        ],
      ] as const) {
        const { gh, calls } = fakeGh();
        dryRunTitled(title, gh, ...NO_PARENT);
        expect(calls[0]?.args[5]).toBe(
          `q=${words} repo:ydafy/cotizador is:issue`,
        );
      }
    });

    it('does not search when the title has only search syntax', () => {
      const { gh, calls } = fakeGh();
      const result = dryRunTitled('":"', gh, ...NO_PARENT);
      expect(calls).toEqual([]);
      expect(result.code).toBe(0);
      expect(result.out).toContain(
        'Possible duplicates: could not search (the title has no words to search). Search by hand before creating it.\n',
      );
    });

    it('falls back to the title words, and says why, when the hybrid search does not run', () => {
      for (const [reply, reason] of [
        [
          failed('gh: API rate limit exceeded (HTTP 403)\nmore\n'),
          'gh: API rate limit exceeded (HTTP 403)',
        ],
        [failed(''), 'gh exit 1'],
        [
          ok({
            search_type: 'lexical',
            lexical_fallback_reason: ['quoted_text'],
            items: [],
          }),
          'GitHub ran a lexical search: quoted_text',
        ],
        [ok({ items: [] }), 'GitHub did not run a hybrid search'],
        [
          ok({ search_type: 'hybrid', items: [{ number: 1 }] }),
          'unexpected answer from gh',
        ],
      ] as const) {
        const { gh, calls } = fakeGh({
          hybrid: () => reply,
          titles: () =>
            ok([{ number: 796, state: 'OPEN', title: '[Finding] Docs drift' }]),
        });
        const result = dryRun(gh, ...NO_PARENT);
        expect(calls[1]).toEqual(titleSearch);
        expect(result.code).toBe(0);
        expect(result.out).toBe(
          `${result.preview}\nOnly the title words were searched (${reason}).\n` +
            'Possible duplicates (open and closed issues with the title words):\n' +
            `  #796 (open) [Finding] Docs drift\n${NO_PARENT_LINK}`,
        );
      }
    });

    it('falls back when the hybrid answer is not JSON or gh throws', () => {
      for (const hybrid of [
        () => ok('<html>'),
        () => {
          throw new Error('spawn failed');
        },
      ]) {
        const result = dryRun(fakeGh({ hybrid }).gh, ...NO_PARENT);
        expect(result.code).toBe(0);
        expect(result.out).toMatch(
          /\nOnly the title words were searched \(.+\)\.\nPossible duplicates: none found\.\n/,
        );
      }
    });

    it('still prints the preview when both searches fail', () => {
      const { gh } = fakeGh({
        hybrid: () => failed('HTTP 403\n'),
        titles: () => failed('HTTP 502\nmore\n'),
      });
      const result = dryRun(gh, ...NO_PARENT);
      expect(result.code).toBe(0);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates: could not search (HTTP 502). Search by hand before creating it.\n${NO_PARENT_LINK}`,
      );
    });

    it('still prints the preview when gh cannot start', () => {
      const result = dryRun(
        () => {
          throw new Error('Executable not found in $PATH: "gh"');
        },
        ...NO_PARENT,
      );
      expect(result.code).toBe(0);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates: could not search (Executable not found in $PATH: "gh"). Search by hand before creating it.\n${NO_PARENT_LINK}`,
      );
    });
  });

  describe('link options', () => {
    it('refuses wrong link options with the reason and the usage, before calling gh', () => {
      for (const [options, message] of [
        [
          ['--parent', '14', '--no-parent', 'x'],
          'Use --parent or --no-parent, not both.',
        ],
        [['--parent', '14', '--parent', '14'], '--parent can be used once.'],
        [
          ['--no-parent', 'x', '--no-parent', 'y'],
          '--no-parent can be used once.',
        ],
        [['--parent', '0'], notANumber('--parent', '0')],
        [['--parent', '-3'], notANumber('--parent', '-3')],
        [['--parent', '1.5'], notANumber('--parent', '1.5')],
        [['--parent', 'pilot'], notANumber('--parent', 'pilot')],
        [['--parent', '9'.repeat(20)], notANumber('--parent', '9'.repeat(20))],
        [['--blocked-by', 'x: why'], notANumber('--blocked-by', 'x')],
        [['--relates-to', '0: why'], notANumber('--relates-to', '0')],
        [['--no-parent', ' '], '--no-parent needs a reason.'],
        [['--blocked-by', '12'], noReason('--blocked-by')],
        [['--relates-to', '12:  '], noReason('--relates-to')],
        [
          ['--blocked-by', '12: a', '--blocked-by', '#12: b'],
          '--blocked-by names #12 twice.',
        ],
        [
          ['--relates-to', '12: a', '--relates-to', '12: b'],
          '--relates-to names #12 twice.',
        ],
        [['--parent'], '--parent needs a value.'],
        [['--no-parent', '--dry-run'], '--no-parent needs a value.'],
        [['--blocked-by', '--parent', '14'], '--blocked-by needs a value.'],
        [['--relates-to', '--title'], '--relates-to needs a value.'],
      ] as const) {
        const { gh, calls } = fakeGh();
        const result = create(gh, ...options);
        expect(result.code).toBe(2);
        expect(result.out).toBe('');
        expect(result.err).toStartWith(
          `issue:new: ${message}\n\nUsage: bun run issue:new <form>`,
        );
        expect(calls).toHaveLength(0);
      }
    });

    it('describes the link options in the usage', () => {
      const { err } = runMain([], fakeGh().gh);
      for (const option of [
        '--parent <N>',
        '--no-parent <reason>',
        '--blocked-by "<N>: <reason>"',
        '--relates-to "<N>: <reason>"',
      ])
        expect(err).toContain(option);
    });

    it('refuses to create a finding, idea, or bug without a roadmap or a reason', () => {
      const text = 'x';
      const byForm: Record<string, Record<string, string>> = {
        finding,
        idea: {
          what: text,
          why: text,
          when: text,
          priority: firstOption(loadForm('idea'), 'priority'),
          area: firstOption(loadForm('idea'), 'area'),
        },
        bug: {
          steps: text,
          expected: text,
          actual: text,
          where: firstOption(loadForm('bug'), 'where'),
          priority: firstOption(loadForm('bug'), 'priority'),
          area: firstOption(loadForm('bug'), 'area'),
        },
      };
      for (const [form, answers] of Object.entries(byForm)) {
        const { gh, calls } = fakeGh();
        const result = runMain(
          [form, '--title', 't', '--answers', answersFile(answers)],
          gh,
        );
        expect(calls.map((call) => call.args)).toEqual([
          [
            'issue',
            'list',
            '--repo',
            'ydafy/cotizador',
            '--label',
            'roadmap',
            '--state',
            'open',
            '--limit',
            '200',
            '--json',
            'number,title',
          ],
        ]);
        expect(result).toEqual({
          code: 1,
          out: '',
          err:
            `issue:new: creating the issue needs --parent <N>, or --no-parent "<reason>" when no roadmap covers it.\n${ROADMAPS}` +
            'No issue was created.\n',
        });
      }
    });

    it('still refuses when the roadmaps cannot be listed or none is open', () => {
      for (const [reply, line] of [
        [failed('HTTP 502\n'), 'Could not list the open roadmaps (HTTP 502).'],
        [ok([]), 'No roadmap is open.'],
      ] as const) {
        const { gh, commands } = fakeGh({ roadmaps: () => reply });
        const result = create(gh);
        expect(commands()).toEqual(['roadmaps']);
        expect(result.code).toBe(1);
        expect(result.out).toBe('');
        expect(result.err).toEndWith(`\n${line}\nNo issue was created.\n`);
      }
    });

    it('creates an agent mistake without a roadmap', () => {
      const { gh, commands } = fakeGh();
      const answers = answersFile({ did: 'x', expected: 'y', evidence: 'z' });
      const argv = ['agent-mistake', '--title', 't', '--answers', answers];
      expect(runMain(argv, gh)).toEqual({
        code: 0,
        out: `${NEW_URL}\n`,
        err: '',
      });
      expect(commands()).toEqual(['create']);
      expect(runMain([...argv, '--dry-run'], gh).out).toEndWith(
        'Possible duplicates: none found.\n',
      );
    });

    it('lists the roadmaps on --dry-run without a roadmap, and exits 0', () => {
      const { gh, commands } = fakeGh();
      const result = dryRun(gh);
      expect(commands()).toEqual(['hybrid', 'roadmaps']);
      expect(result.code).toBe(0);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates: none found.\n` +
          `\nCreating the issue needs --parent <N>, or --no-parent "<reason>" when no roadmap covers it.\n${ROADMAPS}`,
      );
      expect(result.err).toBe('');
    });

    const BAD_LINKS = [
      '--parent',
      '21',
      '--blocked-by',
      '20: a',
      '--blocked-by',
      '30: b',
      '--relates-to',
      '99: c',
      '--relates-to',
      '30: d',
    ];
    const BAD_LINKS_ERROR =
      'issue:new: the links cannot be made:\n' +
      '- #21 is closed, so it cannot be the parent.\n' +
      '- #20 is closed, so it cannot block the new issue.\n' +
      '- #30 is a pull request, not an issue.\n' +
      '- #99 could not be read (GraphQL: Could not resolve to an issue (#99)).\n' +
      'No issue was created.\n';

    it('reports every wrong target at once and creates nothing', () => {
      const { gh, calls, commands } = fakeGh();
      expect(create(gh, ...BAD_LINKS)).toEqual({
        code: 1,
        out: '',
        err: BAD_LINKS_ERROR,
      });
      expect(new Set(commands())).toEqual(new Set(['view']));
      expect(calls[0]?.args).toEqual([
        'issue',
        'view',
        '21',
        '--repo',
        'ydafy/cotizador',
        '--json',
        'id,number,state,url,labels',
      ]);
    });

    it('refuses a parent without the roadmap label, a pull request, and an unreadable answer', () => {
      for (const [number, reply, problem] of [
        [
          '12',
          undefined,
          '#12 does not have the "roadmap" label, so it cannot be the parent.',
        ],
        ['30', undefined, '#30 is a pull request, not an issue.'],
        [
          '14',
          ok({ id: 1 }),
          '#14 could not be read (unexpected answer from gh).',
        ],
      ] as const) {
        const { gh, commands } = fakeGh(reply ? { view: () => reply } : {});
        const result = create(gh, '--parent', number);
        expect(result.code).toBe(1);
        expect(result.err).toBe(
          `issue:new: the links cannot be made:\n- ${problem}\nNo issue was created.\n`,
        );
        expect(commands()).toEqual(['view']);
      }
    });

    it('prints the preview, then the wrong targets, on --dry-run', () => {
      const { gh, commands } = fakeGh();
      const result = dryRun(gh, ...BAD_LINKS);
      expect(result.code).toBe(1);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates: none found.\n`,
      );
      expect(result.err).toBe(BAD_LINKS_ERROR);
      expect(commands()).not.toContain('create');
    });

    const LINKS = [
      '--relates-to',
      '20: same file',
      '--parent',
      '#14',
      '--blocked-by',
      '#12: needs the table: first',
      '--blocked-by',
      '13:needs the key',
    ];

    it('prints the links it would make on --dry-run', () => {
      const { gh, commands } = fakeGh();
      const result = dryRun(gh, ...LINKS);
      expect(result.code).toBe(0);
      expect(result.out).toBe(
        `${result.preview}\nPossible duplicates: none found.\n` +
          '\nLinks it would make:\n' +
          '  Sub-issue of #14\n' +
          '  Blocked by #12: needs the table: first\n' +
          '  Blocked by #13: needs the key\n' +
          '  Relates to #20: same file\n',
      );
      expect(result.err).toBe('');
      expect(commands()).toEqual(['hybrid', 'view', 'view', 'view', 'view']);
    });

    it('makes each link and comments each reason on the new issue', () => {
      const { gh, calls } = fakeGh();
      expect(create(gh, ...LINKS)).toEqual({
        code: 0,
        out:
          `${NEW_URL}\n` +
          'Sub-issue of #14\n' +
          'Blocked by #12: needs the table: first\n' +
          'Blocked by #13: needs the key\n' +
          'Relates to #20: same file\n',
        err: '',
      });
      expect(sentAfterCreate(calls)).toEqual([
        'view',
        'addSubIssue a=ID_14 b=ID_900',
        'addBlockedBy a=ID_900 b=ID_12',
        '#900 Blocked by #12: needs the table: first',
        'addBlockedBy a=ID_900 b=ID_13',
        '#900 Blocked by #13: needs the key',
        'addRelatesTo a=ID_900 b=ID_20',
        '#900 Relates to #20: same file',
      ]);
      expect(calls.at(-2)?.args).toEqual([
        'api',
        'graphql',
        '-f',
        'a=ID_900',
        '-f',
        'b=ID_20',
        '-f',
        'query=mutation($a:ID!,$b:ID!){addRelatesTo(input:{issueId:$a,relatedIssueId:$b}){issue{number}}}',
      ]);
      expect(calls.at(-1)?.args).toEqual([
        'issue',
        'comment',
        '900',
        '--repo',
        'ydafy/cotizador',
        '--body-file',
        '-',
      ]);
    });

    it('comments why no roadmap covers the issue', () => {
      const { gh, calls } = fakeGh();
      expect(create(gh, ...NO_PARENT)).toEqual({
        code: 0,
        out: `${NEW_URL}\nNo roadmap: no roadmap covers it\n`,
        err: '',
      });
      expect(sentAfterCreate(calls)).toEqual([
        '#900 No roadmap: no roadmap covers it',
      ]);
    });

    it('continues after a failed link and lists exactly what is missing', () => {
      const { gh, calls } = fakeGh({
        graphql: (args) =>
          args.includes('b=ID_12') ? failed('gh: Boom\ngh: Twice\n') : ok({}),
        comment: () => failed('HTTP 502\n'),
      });
      expect(
        create(
          gh,
          '--parent',
          '14',
          '--blocked-by',
          '12: a',
          '--relates-to',
          '13: b',
        ),
      ).toEqual({
        code: 1,
        out: `${NEW_URL}\n`,
        err: missing(
          NEW_URL,
          'the relationship and the comment "Blocked by #12: a": gh: Boom; gh: Twice',
          'the comment "Relates to #13: b": HTTP 502',
        ),
      });
      expect(sentAfterCreate(calls)).toEqual([
        'view',
        'addSubIssue a=ID_14 b=ID_900',
        'addBlockedBy a=ID_900 b=ID_12',
        'addRelatesTo a=ID_900 b=ID_13',
        '#900 Relates to #13: b',
      ]);
    });

    it('still comments the missing roadmap when the new issue cannot be read', () => {
      const { gh, calls } = fakeGh({
        view: (args) =>
          args[2] === '900' ? failed('HTTP 502\n') : viewReply(args),
      });
      expect(create(gh, ...NO_PARENT, '--blocked-by', '12: a')).toEqual({
        code: 1,
        out: `${NEW_URL}\n`,
        err: missing(
          NEW_URL,
          'the relationship and the comment "Blocked by #12: a": HTTP 502',
        ),
      });
      expect(sentAfterCreate(calls)).toEqual([
        'view',
        '#900 No roadmap: no roadmap covers it',
      ]);
    });

    it('treats every link as missing when gh prints no issue URL', () => {
      const { gh, calls } = fakeGh({ create: () => ok('created\n') });
      const why = 'gh printed no issue URL';
      expect(create(gh, '--parent', '14', '--relates-to', '12: a')).toEqual({
        code: 1,
        out: 'created\n',
        err: missing(
          'find it in the issue list',
          `the relationship "Sub-issue of #14": ${why}`,
          `the relationship and the comment "Relates to #12: a": ${why}`,
        ),
      });
      expect(sentAfterCreate(calls)).toEqual([]);
    });
  });

  it('reports that gh cannot start when creating the issue, and exits 1', () => {
    const result = create(
      () => {
        throw new Error('Executable not found in $PATH: "gh"');
      },
      ...NO_PARENT,
    );
    expect(result).toEqual({
      code: 1,
      out: '',
      err: 'issue:new: gh issue create failed; check the issue list before retrying.\nExecutable not found in $PATH: "gh"\n',
    });
  });

  it('refuses invalid answers before calling gh', () => {
    const { gh, calls } = fakeGh();
    const c = capture();
    const code = main(
      [
        'finding',
        '--title',
        'Docs drift',
        '--answers',
        answersFile({ ...finding, priority: 'Low' }),
      ],
      { gh, ...c.io },
    );
    expect(code).toBe(1);
    expect(calls).toHaveLength(0);
    expect(c.out()).toBe('');
    expect(c.err()).toBe(
      'issue:new: the answers do not fit .github/ISSUE_TEMPLATE/finding.yml:\n' +
        '- "priority" (Priority) must be exactly one of:\n' +
        (findingForm.body
          .find((f) => f.id === 'priority')
          ?.attributes.options?.map((o) => `  ${o}\n`)
          .join('') ?? '') +
        'No issue was created.\n',
    );
  });

  it('refuses an answers file that is not a JSON object', () => {
    const { gh, calls } = fakeGh();
    const c = capture();
    const code = main(
      ['finding', '--title', 't', '--answers', answersFile(['x'])],
      {
        gh,
        ...c.io,
      },
    );
    expect(code).toBe(1);
    expect(calls).toHaveLength(0);
    expect(c.err()).toContain('must hold a JSON object keyed by field id');
  });

  it('reports a gh failure and exits 1', () => {
    const { gh, commands } = fakeGh({ create: () => failed('HTTP 502\n') });
    const result = create(gh, '--parent', '14');
    expect(result).toEqual({
      code: 1,
      out: '',
      err: 'issue:new: gh issue create failed; check the issue list before retrying.\nHTTP 502\n',
    });
    expect(commands()).toEqual(['view', 'create']);
  });

  it('prints the usage and exits 2 without a form, a title, or answers', () => {
    for (const argv of [
      [],
      ['finding', '--answers', 'a.json'],
      ['finding', '--title', 't'],
    ]) {
      const { gh, calls } = fakeGh();
      const c = capture();
      expect(main(argv, { gh, ...c.io })).toBe(2);
      expect(calls).toHaveLength(0);
      expect(c.err()).toStartWith('Usage: bun run issue:new <form>');
    }
  });

  it('refuses a flag or an empty path as the value of --title or --answers', () => {
    const file = answersFile(finding);
    for (const argv of [
      ['finding', '--title', '--dry-run', '--answers', file],
      ['finding', '--answers', '--title', 't'],
      ['finding', '--title', 't', '--answers', ''],
      ['finding', '--title', '--parent', '--answers', file],
    ]) {
      const { gh, calls } = fakeGh();
      const c = capture();
      expect(main(argv, { gh, ...c.io })).toBe(2);
      expect(calls).toHaveLength(0);
      expect(c.out()).toBe('');
      expect(c.err()).toStartWith('Usage: bun run issue:new <form>');
    }
  });

  it('accepts a title that starts with a hyphen', () => {
    const { gh, calls } = fakeGh();
    const c = capture();
    const code = main(
      [
        'finding',
        '--title',
        '-1 retry bug',
        '--answers',
        answersFile(finding),
        ...NO_PARENT,
      ],
      { gh, ...c.io },
    );
    expect(code).toBe(0);
    expect(calls[0]?.args).toContain('[Finding] -1 retry bug');
  });
});
