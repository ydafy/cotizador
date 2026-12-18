import { describe, expect, it } from 'bun:test';

import { buildIssue, loadForm } from '../dev/issue-new';
import {
  AREA_OPTIONS,
  type GhRunner,
  main,
  MARKER,
  PRIORITY_OPTIONS,
} from './issue-labels';

type Call = { args: string[]; stdin: string };

type Fixture = {
  body: string;
  labels?: string[];
  comments?: { author: string; body: string }[];
  // The gh subcommand ("view", "edit" or "comment") that fails.
  fail?: string;
  viewStdout?: string;
};

// Answers `gh issue view` from the fixture and records every other call.
function fakeGh(fixture: Fixture) {
  const calls: Call[] = [];
  const gh: GhRunner = (args, stdin) => {
    calls.push({ args, stdin });
    if (args[1] === fixture.fail)
      return {
        exitCode: 1,
        stdout: '',
        stderr: `fake gh: ${args[1]} failed\n`,
      };
    if (args[1] === 'view') {
      const stdout =
        fixture.viewStdout ??
        JSON.stringify({
          body: fixture.body,
          labels: (fixture.labels ?? []).map((name) => ({ name })),
          comments: (fixture.comments ?? []).map((comment) => ({
            author: { login: comment.author },
            body: comment.body,
          })),
        });
      return { exitCode: 0, stdout, stderr: '' };
    }
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  return { gh, calls };
}

function run(args: string[], fixture: Fixture) {
  const { gh, calls } = fakeGh(fixture);
  const out: string[] = [];
  const err: string[] = [];
  const exitCode = main(args, {
    gh,
    out: (s) => out.push(s),
    err: (s) => err.push(s),
    botLogin: 'github-actions',
  });
  return {
    exitCode,
    stdout: out.join(''),
    stderr: err.join(''),
    calls,
    writes: calls.filter((call) => call.args[1] !== 'view'),
  };
}

function formBody(priority: string | null, area: string | null): string {
  const sections = ['### What happens', '', 'Something breaks.', ''];
  if (priority !== null) sections.push('### Priority', '', priority, '');
  if (area !== null) sections.push('### Area', '', area, '');
  sections.push('### Evidence', '', '_No response_', '');
  return sections.join('\n');
}

const HIGH = 'High (wrong behavior users will hit)';
const LOW = 'Low (cleanup, tooling, docs)';

const COMMENT_OPTIONS = {
  Priority: PRIORITY_OPTIONS.map((option) => `- ${option}`).join('\n'),
  Area: AREA_OPTIONS.map((option) => `- ${option}`).join('\n'),
};

describe('the label tables', () => {
  it('offer exactly the Priority and Area options of the issue forms (S5)', () => {
    expect(PRIORITY_OPTIONS).toEqual([
      'Critical (money, data loss, or production broken)',
      'High (wrong behavior users will hit)',
      'Medium (edge case or degraded experience)',
      'Low (cleanup, tooling, docs)',
    ]);
    expect(AREA_OPTIONS).toEqual([
      'mobile',
      'admin',
      'db',
      'pricing',
      'ci',
      'docs',
      'tooling',
    ]);
    for (const name of ['finding', 'idea', 'bug']) {
      const form = loadForm(name);
      const options = (id: string) =>
        form.body.find((field) => field.id === id)?.attributes.options;
      expect({ name, priority: options('priority') }).toEqual({
        name,
        priority: [...PRIORITY_OPTIONS],
      });
      expect({ name, area: options('area') }).toEqual({
        name,
        area: [...AREA_OPTIONS],
      });
    }
  });
});

describe('main', () => {
  it('labels each priority option by its first word', () => {
    const expected = [
      'priority:critical',
      'priority:high',
      'priority:medium',
      'priority:low',
    ];
    PRIORITY_OPTIONS.forEach((option, index) => {
      const result = run(['7'], { body: formBody(option, 'db') });
      expect(result.exitCode).toBe(0);
      expect(result.writes).toEqual([
        {
          args: [
            'issue',
            'edit',
            '7',
            '--add-label',
            `${expected[index]},area:db`,
          ],
          stdin: '',
        },
      ]);
    });
  });

  it('labels each area option as area:<option>', () => {
    for (const option of AREA_OPTIONS) {
      const result = run(['7'], { body: formBody(LOW, option) });
      expect(result.writes.map((call) => call.args)).toEqual([
        ['issue', 'edit', '7', '--add-label', `priority:low,area:${option}`],
      ]);
    }
  });

  it('labels the bodies that issue:new renders from the Finding, Idea, and Bug forms', () => {
    const answers: Record<string, Record<string, string>> = {
      finding: { what: 'x', where: 'y', impact: 'z' },
      idea: { what: 'x', why: 'y', when: 'z' },
      bug: { steps: 'x', expected: 'y', actual: 'z', where: 'Admin' },
    };
    for (const [name, base] of Object.entries(answers)) {
      const { body } = buildIssue(loadForm(name), 'Summary', {
        ...base,
        priority: HIGH,
        area: 'pricing',
      });
      const result = run(['3'], { body, labels: [name] });
      expect({ name, exitCode: result.exitCode }).toEqual({
        name,
        exitCode: 0,
      });
      expect(result.writes.map((call) => call.args)).toEqual([
        ['issue', 'edit', '3', '--add-label', 'priority:high,area:pricing'],
      ]);
      expect(result.stdout).toBe(
        '#3: priority=priority:high area=area:pricing add=[priority:high,area:pricing] remove=[]\n',
      );
    }
  });

  it('reads the issue with one gh call by number', () => {
    const result = run(['42'], { body: formBody(HIGH, 'db') });
    expect(result.calls[0]?.args).toEqual([
      'issue',
      'view',
      '42',
      '--json',
      'body,labels,comments',
    ]);
  });

  it('replaces another label of each group and keeps unrelated labels', () => {
    const result = run(['5'], {
      body: formBody(HIGH, 'admin'),
      labels: ['finding', 'priority:low', 'area:db', 'area:ci', 'roadmap'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.writes.map((call) => call.args)).toEqual([
      [
        'issue',
        'edit',
        '5',
        '--add-label',
        'priority:high,area:admin',
        '--remove-label',
        'priority:low,area:db,area:ci',
      ],
    ]);
  });

  it('makes no edit when the labels already match', () => {
    const result = run(['5'], {
      body: formBody(HIGH, 'admin'),
      labels: ['idea', 'priority:high', 'area:admin'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toEqual([]);
    expect(result.stdout).toBe(
      '#5: priority=priority:high area=area:admin add=[] remove=[]\n',
    );
  });

  it('reads a body with CRLF line endings and blank lines around the answer', () => {
    const body = formBody(`  ${HIGH}  `, 'db').replaceAll('\n', '\r\n');
    const result = run(['5'], { body });
    expect(result.writes.map((call) => call.args)).toEqual([
      ['issue', 'edit', '5', '--add-label', 'priority:high,area:db'],
    ]);
  });

  it('never adds a label from a hostile area answer and never repeats it in the comment', () => {
    for (const area of [
      '$(curl evil); rm -rf /',
      'mobile,admin',
      'area:db',
      '__proto__',
    ]) {
      const result = run(['9'], { body: formBody(HIGH, area) });
      expect(result.exitCode).toBe(0);
      expect(result.writes[0]?.args).toEqual([
        'issue',
        'edit',
        '9',
        '--add-label',
        'priority:high',
      ]);
      expect(result.writes[1]?.args).toEqual([
        'issue',
        'comment',
        '9',
        '--body-file',
        '-',
      ]);
      expect(result.writes[1]?.stdin).not.toContain(area);
    }
  });

  it('fails without editing when gh returns a null body', () => {
    const result = run(['9'], {
      body: '',
      viewStdout: '{"body":null,"labels":[],"comments":[]}',
    });
    expect(result.exitCode).toBe(1);
    expect(result.writes).toEqual([]);
  });

  it('counts a marker comment with no author as not posted by the labeler', () => {
    const viewStdout = JSON.stringify({
      body: formBody(null, 'db'),
      labels: [{ name: 'area:db' }],
      comments: [{ author: null, body: MARKER }],
    });
    const result = run(['9'], { body: '', viewStdout });
    expect(result.writes.map((call) => call.args[1])).toEqual(['comment']);
  });

  it('leaves a group unchanged and comments once when its heading is missing', () => {
    const result = run(['9'], {
      body: formBody(null, 'docs'),
      labels: ['finding'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toEqual([
      { args: ['issue', 'edit', '9', '--add-label', 'area:docs'], stdin: '' },
      {
        args: ['issue', 'comment', '9', '--body-file', '-'],
        stdin: [
          MARKER,
          'The issue labeler could not read every answer it needs from this issue body:',
          '',
          '- The `### Priority` heading is missing.',
          '',
          'Under each heading, put one of the lines below exactly as written, then edit the issue. The labeler runs again when the body changes.',
          '',
          '`### Priority`:',
          '',
          COMMENT_OPTIONS.Priority,
          '',
        ].join('\n'),
      },
    ]);
    expect(result.stdout).toBe(
      '#9: priority=unmatched area=area:docs add=[area:docs] remove=[]\n' +
        '#9: commented on missing answers\n',
    );
  });

  it('names an answer with several lines and an answer that is not an option', () => {
    const body = formBody(`${HIGH}\n${LOW}`, 'Database');
    const result = run(['9'], { body });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toEqual([
      {
        args: ['issue', 'comment', '9', '--body-file', '-'],
        stdin: [
          MARKER,
          'The issue labeler could not read every answer it needs from this issue body:',
          '',
          '- The `### Priority` heading must keep exactly one option.',
          '- The `### Area` answer is not one of the options.',
          '',
          'Under each heading, put one of the lines below exactly as written, then edit the issue. The labeler runs again when the body changes.',
          '',
          '`### Priority`:',
          '',
          COMMENT_OPTIONS.Priority,
          '',
          '`### Area`:',
          '',
          COMMENT_OPTIONS.Area,
          '',
        ].join('\n'),
      },
    ]);
  });

  it('leaves a group unchanged when its heading appears twice', () => {
    const body = `### What happens\n\nSteps\n\n### Priority\n\n${HIGH}\n\n${formBody(LOW, 'db')}`;
    const result = run(['9'], { body });
    expect(result.exitCode).toBe(0);
    expect(result.writes[0]?.args).toEqual([
      'issue',
      'edit',
      '9',
      '--add-label',
      'area:db',
    ]);
    expect(result.writes[1]?.stdin).toContain(
      "- The `### Priority` heading appears more than once. Keep only the form's own heading.",
    );
  });

  it('ignores a heading inside a fenced code block of another answer', () => {
    const inner = `### Priority\n\n${HIGH}\n### Area`;
    for (const evidence of [
      `\`\`\`text\n${inner}\n\`\`\``,
      `~~~\n${inner}\n~~~`,
      // A shorter fence inside a longer one does not close it.
      `\`\`\`\`md\n\`\`\`\n${inner}\n\`\`\`\n\`\`\`\``,
      `~~~\n\`\`\`\n${inner}\n~~~`,
      // A no-break space after a fence does not close it, as in CommonMark.
      `\`\`\`\n${inner}\n\`\`\` \n### Area\n\`\`\``,
    ]) {
      const body = formBody(LOW, 'db').replace('_No response_', evidence);
      const result = run(['9'], { body });
      expect(result.exitCode).toBe(0);
      expect(result.writes).toEqual([
        {
          args: ['issue', 'edit', '9', '--add-label', 'priority:low,area:db'],
          stdin: '',
        },
      ]);
    }
  });

  it('reads no heading after a fence that never closes, as GitHub renders it', () => {
    const body = formBody(LOW, 'db').replace(
      'Something breaks.',
      'Something breaks.\n```\nlog line\n```not a close',
    );
    const result = run(['9'], { body, labels: ['finding', 'priority:low'] });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toHaveLength(1);
    expect(result.writes[0]?.stdin).toContain(
      '- The `### Area` heading is missing.',
    );
  });

  it('does not comment when the issue already has a label in each group it cannot read', () => {
    const result = run(['9'], {
      body: formBody(null, 'Dependencies and tooling'),
      labels: ['finding', 'priority:low', 'area:ci'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toEqual([]);
    expect(result.stdout).toBe(
      '#9: priority=unmatched area=unmatched add=[] remove=[]\n' +
        '#9: kept the labels already set for the answers it could not read\n',
    );
  });

  it('comments only on the groups that have no label yet', () => {
    const result = run(['9'], {
      body: formBody(null, 'Database'),
      labels: ['finding', 'priority:low'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toHaveLength(1);
    const comment = result.writes[0]?.stdin ?? '';
    expect(comment).toContain(
      '- The `### Area` answer is not one of the options.',
    );
    expect(comment).not.toContain('### Priority');
  });

  it('treats an empty answer as not one of the options', () => {
    const result = run(['9'], { body: formBody('', 'db') });
    expect(result.writes[1]?.stdin).toContain(
      '- The `### Priority` answer is not one of the options.',
    );
  });

  it('does not comment again when the labeler already commented', () => {
    const result = run(['9'], {
      body: formBody(null, 'db'),
      labels: ['area:db'],
      comments: [{ author: 'github-actions', body: `${MARKER}\nold` }],
    });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toEqual([]);
    expect(result.stdout).toBe(
      '#9: priority=unmatched area=area:db add=[] remove=[]\n' +
        '#9: missing-answers comment already posted\n',
    );
  });

  it('ignores the marker in a comment by someone else', () => {
    const result = run(['9'], {
      body: formBody(null, 'db'),
      labels: ['area:db'],
      comments: [{ author: 'someone', body: MARKER }],
    });
    expect(result.writes.map((call) => call.args[1])).toEqual(['comment']);
  });

  it('prints the edit and the comment on --dry-run without making them', () => {
    const result = run(['--dry-run', '9'], { body: formBody(null, 'ci') });
    expect(result.exitCode).toBe(0);
    expect(result.writes).toEqual([]);
    expect(result.stdout).toStartWith(
      '#9: priority=unmatched area=area:ci add=[area:ci] remove=[]\n' +
        `#9: would comment:\n${MARKER}\n`,
    );
  });

  it('fails without editing when gh cannot read the issue', () => {
    const result = run(['9'], { body: '', fail: 'view' });
    expect(result.exitCode).toBe(1);
    expect(result.writes).toEqual([]);
    expect(result.stderr).toBe(
      'issue-labels: gh issue view 9 failed.\nfake gh: view failed\n',
    );
  });

  it('fails without editing when gh returns something other than an issue', () => {
    const result = run(['9'], { body: '', viewStdout: '{"body": 3}' });
    expect(result.exitCode).toBe(1);
    expect(result.writes).toEqual([]);
    expect(result.stderr).toBe(
      'issue-labels: gh issue view 9 did not return a body, labels, and comments.\n',
    );
  });

  it('fails when the edit fails, before it comments', () => {
    const result = run(['9'], { body: formBody(null, 'db'), fail: 'edit' });
    expect(result.exitCode).toBe(1);
    expect(result.writes.map((call) => call.args[1])).toEqual(['edit']);
    expect(result.stderr).toBe(
      'issue-labels: gh issue edit 9 failed.\nfake gh: edit failed\n',
    );
  });

  it('fails when the comment fails', () => {
    const result = run(['9'], {
      body: formBody(null, 'db'),
      labels: ['area:db'],
      fail: 'comment',
    });
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe(
      'issue-labels: gh issue comment 9 failed.\nfake gh: comment failed\n',
    );
  });

  it('fails when gh cannot start', () => {
    const out: string[] = [];
    const err: string[] = [];
    const exitCode = main(['9'], {
      gh: () => {
        throw new Error('spawn gh ENOENT');
      },
      out: (s) => out.push(s),
      err: (s) => err.push(s),
      botLogin: 'github-actions',
    });
    expect(exitCode).toBe(1);
    expect(err.join('')).toBe(
      'issue-labels: gh issue view 9 failed.\nspawn gh ENOENT\n',
    );
  });

  it('prints the usage and exits 2 without a numeric issue number', () => {
    for (const args of [[], ['abc'], ['--dry-run'], ['1', '2'], ['-1']]) {
      const result = run(args, { body: '' });
      expect({ args, exitCode: result.exitCode }).toEqual({
        args,
        exitCode: 2,
      });
      expect(result.calls).toEqual([]);
      expect(result.stderr).toBe(
        'Usage: bun scripts/ci/issue-labels.ts [--dry-run] <issue-number>\n',
      );
    }
  });
});
