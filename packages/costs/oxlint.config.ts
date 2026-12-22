// Oxlint applies the nearest config to each file and does not merge it with the
// root one, so this config extends the repository rules.
import { defineConfig } from 'oxlint';

import root from '../../oxlint.config.ts';

export default defineConfig({
  extends: [root],
  rules: {
    // The rule asks for Array#toSorted, which Hermes lacks (apps/mobile runs
    // this package). Sort a copy instead (src/sorted-copy.ts).
    'unicorn/no-array-sort': 'off',
  },
});
