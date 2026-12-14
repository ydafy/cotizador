// Keeps the root rules for this package and skips the generated types, which
// `bun run db:types` rewrites from the database (the generator's output trips
// typescript/no-redundant-type-constituents).
import { defineConfig } from 'oxlint';

import root from '../../oxlint.config.ts';

export default defineConfig({
  extends: [root],
  ignorePatterns: ['src/database.types.ts'],
});
