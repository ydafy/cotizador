// `bun run tokens` builds generated/ from tokens.json: tokens.css for the admin
// (light in :root, dark colors in a prefers-color-scheme media query) and
// tokens.ts for the mobile theme, without the desktop groups breakpoint and
// layout. TOKENS_OUT_DIR redirects the output and TOKENS_SOURCE the input, for
// the drift and plugin tests.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { defineConfig } from '@terrazzo/cli';
import css from '@terrazzo/plugin-css';

import typescriptTheme from './plugins/typescript-theme';

const outDir = process.env.TOKENS_OUT_DIR;

export default defineConfig({
  tokens: [
    process.env.TOKENS_SOURCE
      ? pathToFileURL(resolve(process.env.TOKENS_SOURCE)).href
      : './tokens.json',
  ],
  // An absolute Windows path is not a valid URL, so pass a file URL.
  outDir: outDir ? `${pathToFileURL(resolve(outDir)).href}/` : './generated/',
  // Keep the authored order (scales read small to large).
  alphabetize: false,
  lint: {
    // Role names match the artboard and the TS module (textPrimary); plugin-css
    // still writes kebab-case variables (--color-text-primary).
    rules: { 'core/consistent-naming': ['warn', { format: 'camelCase' }] },
  },
  plugins: [
    css({
      filename: 'tokens.css',
      legacyHex: true,
      permutations: [
        {
          input: { theme: 'light' },
          prepare: (contents) =>
            `:root {\n  color-scheme: light dark;\n${contents}\n}`,
        },
        {
          input: { theme: 'dark' },
          include: ['color.*'],
          prepare: (contents) =>
            `@media (prefers-color-scheme: dark) {\n  :root {\n${contents}\n  }\n}`,
        },
      ],
    }),
    // The desktop layout groups are for the admin only (#167).
    typescriptTheme({
      filename: 'tokens.ts',
      exclude: ['breakpoint', 'layout'],
    }),
  ],
});
