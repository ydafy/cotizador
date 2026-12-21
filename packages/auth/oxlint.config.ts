// Oxlint applies the nearest config to each file and does not merge it with the
// root one, so this config extends the repository rules.
import { defineConfig } from 'oxlint';

import root from '../../oxlint.config.ts';

export default defineConfig({
  extends: [root],
});
