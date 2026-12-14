// `bun run verify:harnesses` runs every `*.harness.ts` in this folder in name
// order and stops at the first one that fails. A folder without harnesses passes.
// What a harness is and when to write one: README.md next to this file.
// The optional argument is the folder to run, for this script's own tests.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? import.meta.dir;
const harnesses = readdirSync(dir)
  .filter((name) => name.endsWith('.harness.ts'))
  .toSorted();

if (harnesses.length === 0) {
  console.log('No harnesses to run.');
}

for (const name of harnesses) {
  const run = Bun.spawnSync(['bun', join(dir, name)], {
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if (run.exitCode !== 0) {
    console.error(`Harness ${name} failed (exit ${run.exitCode}).`);
    process.exit(1);
  }
  console.log(`Harness ${name} passed.`);
}
