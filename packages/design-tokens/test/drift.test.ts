// The committed files in generated/ must equal a fresh build of tokens.json.
// Builds into a temp directory, formats with the repository's Prettier config
// (resolved for the committed path, as `bun run tokens` does), and compares bytes.
import { afterAll, beforeAll, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { format, resolveConfig } from 'prettier';

const packageDir = join(import.meta.dir, '..');
const generatedDir = join(packageDir, 'generated');
const FIX_HINT =
  'is out of date with tokens.json. Run `bun run tokens` and commit the result.';

let outDir = '';

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'design-tokens-'));
  const build = Bun.spawnSync([process.execPath, 'x', 'tz', 'build'], {
    cwd: packageDir,
    env: { ...process.env, TOKENS_OUT_DIR: outDir },
  });
  if (build.exitCode !== 0) {
    throw new Error(`tz build failed:\n${build.stderr.toString()}`);
  }
}, 60_000);

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

test.each(['tokens.css', 'tokens.ts'])(
  'generated/%s matches a fresh build of tokens.json',
  async (filename) => {
    const committedPath = join(generatedDir, filename);
    const options = (await resolveConfig(committedPath)) ?? {};
    const fresh = await format(readFileSync(join(outDir, filename), 'utf8'), {
      ...options,
      filepath: committedPath,
    });
    const committed = existsSync(committedPath)
      ? readFileSync(committedPath, 'utf8')
      : null;

    if (committed !== fresh) {
      throw new Error(`generated/${filename} ${FIX_HINT}`);
    }
  },
);
