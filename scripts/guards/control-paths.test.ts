import { join } from 'node:path';

import { describe, expect, it } from 'bun:test';

import {
  CONTROL_PATHS,
  EMPTY_CONTROL_PATHS,
  LEFT_OUT,
  isControlPath,
} from '../ci/controls-guard';

const REPO_ROOT = join(import.meta.dir, '..', '..');

function trackedFiles() {
  const run = Bun.spawnSync(['git', 'ls-files', '-z'], {
    cwd: REPO_ROOT,
    stdout: 'pipe',
  });
  return run.stdout.toString().split('\0').filter(Boolean);
}

// A control inside a left-out folder such as `scripts/verify/**` is carved
// out by a CONTROL_PATHS entry under that folder: an exact path or a pattern,
// so a new `<name>.harness.ts` does not break the left-out check.
function isCarvedOut(path: string): boolean {
  return Object.keys(LEFT_OUT).some((leftOut) => {
    if (!leftOut.endsWith('/**')) return false;
    const folder = leftOut.slice(0, -2);
    return (
      path.startsWith(folder) &&
      CONTROL_PATHS.some(
        (control) =>
          control.startsWith(folder) && new Bun.Glob(control).match(path),
      )
    );
  });
}

// These read every tracked path, so they run with the guards, which Turbo
// never replays from its cache.
describe('control paths (repository)', () => {
  it('lists only patterns that match a tracked file, other than the ones allowed to be empty', () => {
    const tracked = trackedFiles();
    const unmatched = CONTROL_PATHS.filter(
      (pattern) => !tracked.some((path) => new Bun.Glob(pattern).match(path)),
    );
    expect(unmatched).toEqual(Object.keys(EMPTY_CONTROL_PATHS));
  });

  it('allows a pattern to be empty only while it matches nothing, with a reason', () => {
    const tracked = trackedFiles();
    for (const [pattern, reason] of Object.entries(EMPTY_CONTROL_PATHS)) {
      expect(CONTROL_PATHS).toContain(pattern);
      expect(reason.trim()).not.toBe('');
      expect(
        tracked.filter((path) => new Bun.Glob(pattern).match(path)),
      ).toEqual([]);
    }
  });

  it('carves a control out of a left-out folder by name or by its own pattern', () => {
    expect(isCarvedOut('scripts/verify/run-harnesses.ts')).toBe(true);
    expect(isCarvedOut('scripts/verify/rls-matrix.harness.ts')).toBe(true);
    expect(isCarvedOut('scripts/verify/README.md')).toBe(false);
    expect(isCarvedOut('scripts/dev/review-local.ts')).toBe(true);
    expect(isCarvedOut('scripts/dev/worktree-clean.ts')).toBe(false);
  });

  it('leaves out every tracked file a LEFT_OUT pattern matches, other than a named control', () => {
    const tracked = trackedFiles();
    const leftOut = tracked.filter((path) =>
      Object.keys(LEFT_OUT).some((pattern) =>
        new Bun.Glob(pattern).match(path),
      ),
    );
    expect(leftOut.length).toBeGreaterThan(0);
    expect(
      leftOut.filter((path) => isControlPath(path) && !isCarvedOut(path)),
    ).toEqual([]);
    for (const reason of Object.values(LEFT_OUT))
      expect(reason.trim()).not.toBe('');
  });
});
