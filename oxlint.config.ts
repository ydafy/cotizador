// Root Oxlint config. Oxlint lints the whole repository from the root and applies
// the nearest nested config to each file, so an app with its own config (the mobile
// app extends Expo's oxlint-config-universe) keeps its rules.
import { defineConfig } from 'oxlint';

export default defineConfig({
  plugins: ['typescript', 'unicorn', 'oxc', 'import'],
  categories: {
    correctness: 'error',
    suspicious: 'warn',
  },
  options: {
    // Type-aware rules through oxlint-tsgolint (TypeScript 7 semantics).
    typeAware: true,
  },
  rules: {
    'typescript/no-floating-promises': 'error',
    'typescript/no-misused-promises': 'error',
    'typescript/await-thenable': 'error',
    'typescript/consistent-type-imports': 'error',
    'import/no-cycle': 'error',
  },
});
