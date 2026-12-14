// Checks a commit message: a Conventional Commit header of 100 characters or fewer,
// and no Co-Authored-By or AI attribution lines. Runs from the Husky commit-msg hook
// with the path of the message file. Exits 1 with the reason on stderr.
import { readFileSync } from 'node:fs';

const TYPES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
];
const HEADER = new RegExp(`^(${TYPES.join('|')})(\\([^()\\s]+\\))?!?: \\S`);
const MAX_HEADER_LENGTH = 100;
// Headers git writes itself; they are exempt from the format, not from attribution.
const GIT_HEADERS = ['Merge ', 'Revert "'];
const ATTRIBUTION = [/^co-authored-by:/i, /^generated with\b/i, /🤖/u];

export function checkCommitMessage(message: string): string | undefined {
  const lines = message.split(/\r?\n/).filter((line) => !line.startsWith('#'));

  const attribution = lines
    .map((line) => line.trim())
    .find((line) => ATTRIBUTION.some((pattern) => pattern.test(line)));
  if (attribution !== undefined)
    return `commit-msg: remove "${attribution}"; commits carry no Co-Authored-By or AI attribution lines.`;

  const header = lines.find((line) => line.trim() !== '');
  if (header === undefined) return 'commit-msg: the message is empty.';
  if (GIT_HEADERS.some((prefix) => header.startsWith(prefix))) return undefined;
  if (!HEADER.test(header))
    return `commit-msg: the header must follow Conventional Commits, "type(scope)?: subject", with type one of ${TYPES.join(', ')}.`;
  if (header.length > MAX_HEADER_LENGTH)
    return `commit-msg: the header has ${header.length} characters; keep it at ${MAX_HEADER_LENGTH} or fewer.`;
  return undefined;
}

if (import.meta.main) {
  const file = process.argv[2];
  const error =
    file === undefined
      ? 'commit-msg: usage: bun scripts/ci/check-commit-msg.ts <message-file>'
      : checkCommitMessage(readFileSync(file, 'utf8'));
  if (error !== undefined) {
    console.error(error);
    process.exit(1);
  }
}
