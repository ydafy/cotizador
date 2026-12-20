// Oxlint applies the nearest config to each file and does not merge it with the
// root one, so this config extends both: the repository rules and Expo's
// oxlint-config-universe native preset.
import { defineConfig } from 'oxlint';
import native from 'oxlint-config-universe/native';

import root from '../../oxlint.config.ts';

export default defineConfig({
  extends: [root, native],
  rules: {
    // The root categories turn on React rules that do not fit this app.
    // The automatic JSX runtime needs no React import.
    'react/react-in-jsx-scope': 'off',
    // expo-status-bar takes its style as a string.
    'react/style-prop-object': ['warn', { allow: ['StatusBar'] }],
    // `void promise` is how a statement marks a promise it does not await,
    // which the root rule typescript/no-floating-promises requires.
    'no-void': ['warn', { allowAsStatement: true }],
    // The rule asks for Array#toSorted, which Hermes lacks: the app crashed on
    // it (odd/tasks/costs-mix-designs.md, L20). Sort a copy instead.
    'unicorn/no-array-sort': 'off',
  },
});
