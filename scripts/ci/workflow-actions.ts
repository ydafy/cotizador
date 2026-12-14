// Reads the `uses:` lines of a GitHub Actions workflow for the pin guard in
// workflow-actions.test.ts: every third-party action is pinned to a full commit
// SHA with its release tag in a trailing comment, as in `@<sha> # v7.0.1`.

export interface ActionUse {
  line: number;
  // `owner/repo`; a path inside the action's repository is dropped.
  action: string;
  // Empty when the line has no `@`, so the guard fails on it.
  ref: string;
  // The release tag in the trailing comment.
  tag: string | undefined;
}

const USES = /^\s*(?:-\s+)?uses:\s*["']?([^\s"'#]+)["']?\s*(?:#\s*(\S+))?/;
const FULL_SHA = /^[0-9a-f]{40}$/;
const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;

export function parseActionUses(text: string): ActionUse[] {
  const uses: ActionUse[] = [];
  text.split(/\r?\n/).forEach((content, index) => {
    const match = USES.exec(content);
    const target = match?.[1];
    if (match === null || target === undefined) return;
    // Local actions and reusable workflows live in this repository, and Docker
    // images are not actions: neither has a commit to pin.
    if (target.startsWith('./') || target.startsWith('docker://')) return;
    const [path = '', ref = ''] = target.split('@');
    uses.push({
      line: index + 1,
      action: path.split('/').slice(0, 2).join('/'),
      ref,
      tag: match[2],
    });
  });
  return uses;
}

/** One message per action in the workflow that is not pinned with its tag. */
export function findUnpinnedActions(file: string, text: string): string[] {
  return parseActionUses(text)
    .filter(
      (use) => !FULL_SHA.test(use.ref) || !RELEASE_TAG.test(use.tag ?? ''),
    )
    .map(
      (use) =>
        `${file}:${use.line}: ${use.action}@${use.ref} is not pinned to a full commit SHA with "# vX.Y.Z".`,
    );
}
