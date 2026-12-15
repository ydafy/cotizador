// Guard for the feature documents in odd/tasks: each one says after its title
// whether its work is still open, so an agent does not pick up a finished
// feature or treat an open one as done. A closed document must have a commit
// (or a "no commit: ..." note) for every task. Checked by
// feature-doc-status.test.ts.

export type FeatureDocument = { path: string; text: string };

const STATUS_LINE = /^Status: (active|closed)$/;
const TASK_ID = /^T\d/;

// Only documents directly under odd/tasks; a subfolder holds something else.
export function isFeatureDocument(path: string): boolean {
  return /^odd\/tasks\/[^/]+\.md$/.test(path);
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

// The first task in the `## Tasks` table without a commit, `null` when every
// task has one or there is no task table, or `undefined` when the table has no
// Commit column. Tables in other sections, such as Specs, are not task lists.
function findTaskWithoutCommit(lines: string[]): string | null | undefined {
  const start = lines.findIndex((line) => line.trim() === '## Tasks');
  if (start === -1) return null;
  let commit: number | undefined;
  let sawHeader = false;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    if (!line.trim().startsWith('|')) continue;
    const row = cells(line);
    if (!sawHeader) {
      sawHeader = true;
      const index = row.indexOf('Commit');
      if (index === -1) return undefined;
      commit = index;
      continue;
    }
    const id = row[0] ?? '';
    if (TASK_ID.test(id) && commit !== undefined && !row[commit]) return id;
  }
  return null;
}

export function findStatusProblems(files: FeatureDocument[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    const lines = file.text.split(/\r?\n/);
    const filled = lines.filter((line) => line.trim() !== '');
    if (!filled[0]?.startsWith('# ')) {
      problems.push(`${file.path}: does not start with a "# " title`);
      continue;
    }
    const status = filled[1] ?? '';
    const match = STATUS_LINE.exec(status);
    if (match === null) {
      problems.push(
        `${file.path}: needs "Status: active" or "Status: closed" after the title, found "${status}"`,
      );
      continue;
    }
    if (match[1] !== 'closed') continue;
    const task = findTaskWithoutCommit(lines);
    if (task === undefined) {
      problems.push(
        `${file.path}: is closed but its task table has no Commit column`,
      );
    } else if (task !== null) {
      problems.push(
        `${file.path}: is closed but task ${task} has no commit: keep it active, or fill its Commit cell`,
      );
    }
  }
  return problems;
}
