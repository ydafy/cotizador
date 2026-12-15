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

function fakeGh(
  result = { exitCode: 0, stdout: 'https://x/issues/1\n', stderr: '' },
) {
  const calls: Call[] = [];
  const gh: GhRunner = (args, stdin) => {
    calls.push({ args, stdin });
    return result;
  };
  return { gh, calls };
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

describe('main', () => {
  const findingForm = loadForm('finding');
  const finding = {
    what: 'It breaks.',
    where: 'file.ts:1',
    impact: 'Users see nothing.',
    priority: firstOption(findingForm, 'priority'),
    area: firstOption(findingForm, 'area'),
  };

  it('creates the issue with gh and prints its URL', () => {
    const { gh, calls } = fakeGh();
    const c = capture();
    const code = main(
      ['finding', '--title', 'Docs drift', '--answers', answersFile(finding)],
      { gh, ...c.io },
    );
    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args).toEqual([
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
    ]);
    expect(calls[0]?.stdin).toBe(
      buildIssue(loadForm('finding'), 'Docs drift', finding).body,
    );
    expect(c.out()).toBe('https://x/issues/1\n');
    expect(c.err()).toBe('');
  });

  const dryRun = (gh: GhRunner) => {
    const c = capture();
    const code = main(
      [
        'finding',
        '--title',
        'Docs drift',
        '--answers',
        answersFile(finding),
        '--dry-run',
      ],
      { gh, ...c.io },
    );
    const issue = buildIssue(loadForm('finding'), 'Docs drift', finding);
    return {
      code,
      out: c.out(),
      err: c.err(),
      preview: `Title: ${issue.title}\nLabels: finding\n\n${issue.body}`,
    };
  };

  it('prints the issue and possible duplicates on --dry-run, without creating it', () => {
    const { gh, calls } = fakeGh({
      exitCode: 0,
      stdout: JSON.stringify([
        {
          number: 796,
          state: 'OPEN',
          title: '[Finding] Docs drift in findings',
        },
        { number: 12, state: 'CLOSED', title: '[Idea] Docs drift check' },
      ]),
      stderr: '',
    });
    const result = dryRun(gh);
    expect(result.code).toBe(0);
    expect(calls).toEqual([
      {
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
      },
    ]);
    expect(result.out).toBe(
      `${result.preview}\nPossible duplicates (open and closed issues with the title words):\n` +
        '  #796 (open) [Finding] Docs drift in findings\n' +
        '  #12 (closed) [Idea] Docs drift check\n',
    );
    expect(result.err).toBe('');
  });

  it('says so when no issue has the title words', () => {
    const { gh } = fakeGh({ exitCode: 0, stdout: '[]\n', stderr: '' });
    const result = dryRun(gh);
    expect(result.code).toBe(0);
    expect(result.out).toBe(
      `${result.preview}\nPossible duplicates: none found.\n`,
    );
  });

  it('still prints the preview when the duplicate search fails', () => {
    const { gh } = fakeGh({
      exitCode: 1,
      stdout: '',
      stderr: 'HTTP 502\nmore\n',
    });
    const result = dryRun(gh);
    expect(result.code).toBe(0);
    expect(result.out).toBe(
      `${result.preview}\nPossible duplicates: could not search (HTTP 502). Search by hand before creating it.\n`,
    );
  });

  it('still prints the preview when gh cannot start', () => {
    const result = dryRun(() => {
      throw new Error('Executable not found in $PATH: "gh"');
    });
    expect(result.code).toBe(0);
    expect(result.out).toBe(
      `${result.preview}\nPossible duplicates: could not search (Executable not found in $PATH: "gh"). Search by hand before creating it.\n`,
    );
  });

  it('reports that gh cannot start when creating the issue, and exits 1', () => {
    const c = capture();
    const code = main(
      ['finding', '--title', 'Docs drift', '--answers', answersFile(finding)],
      {
        gh: () => {
          throw new Error('Executable not found in $PATH: "gh"');
        },
        ...c.io,
      },
    );
    expect(code).toBe(1);
    expect(c.out()).toBe('');
    expect(c.err()).toBe(
      'issue:new: gh issue create failed; check the issue list before retrying.\nExecutable not found in $PATH: "gh"\n',
    );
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
    const { gh } = fakeGh({ exitCode: 1, stdout: '', stderr: 'HTTP 502\n' });
    const c = capture();
    const code = main(
      ['finding', '--title', 'Docs drift', '--answers', answersFile(finding)],
      { gh, ...c.io },
    );
    expect(code).toBe(1);
    expect(c.err()).toBe(
      'issue:new: gh issue create failed; check the issue list before retrying.\nHTTP 502\n',
    );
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
      ['finding', '--title', '-1 retry bug', '--answers', answersFile(finding)],
      { gh, ...c.io },
    );
    expect(code).toBe(0);
    expect(calls[0]?.args).toContain('[Finding] -1 retry bug');
  });
});
