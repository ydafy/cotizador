// Oxlint applies the nearest config to each file and does not merge it with the
// root one, so this config extends the repository rules and adds React's.
import { defineConfig } from 'oxlint';

import root from '../../oxlint.config.ts';

export default defineConfig({
  extends: [root],
  plugins: ['typescript', 'unicorn', 'oxc', 'import', 'react', 'jsx-a11y'],
  rules: {
    'react/rules-of-hooks': 'error',
    'react/exhaustive-deps': 'error',
    // The automatic JSX runtime needs no React import.
    'react/react-in-jsx-scope': 'off',
  },
});
