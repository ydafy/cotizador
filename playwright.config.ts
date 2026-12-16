import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (odd/tasks/setup.md, T5). Vite inlines the `VITE_*`
 * variables at build time, so each environment under test is its own build,
 * served by `vite preview`: one with every variable set (port 4174) and one
 * without a required variable (port 4175) to show the configuration error
 * screen. The values are placeholders, not credentials; every variable is set
 * explicitly, so a local env file never leaks into a test build, and an empty
 * `SENTRY_AUTH_TOKEN` keeps the source map upload off.
 */
export const ADMIN_URL = 'http://127.0.0.1:4174';
export const ADMIN_MISSING_ENV_URL = 'http://127.0.0.1:4175';

const adminEnv = {
  VITE_APP_ENV: 'local',
  VITE_SUPABASE_URL: 'https://supabase-e2e.invalid',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'e2e-public-placeholder-not-a-credential',
  VITE_SENTRY_DSN: '',
  SENTRY_AUTH_TOKEN: '',
};

const adminServer = (
  name: string,
  url: string,
  env: Record<string, string>,
) => {
  const outDir = `dist/e2e-${name}`;
  const { port } = new URL(url);
  // Vite allows one preview process per project unless --bypass-lock: the
  // two builds run side by side on purpose.
  return {
    command: `bun run build --outDir ${outDir} && bun run preview --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    cwd: 'apps/admin',
    url,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  };
};

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  // Traces and failure screenshots. ci.yml uploads this folder when e2e fails:
  // change both together.
  outputDir: 'test-results/e2e',
  // A committed test.only fails CI instead of silently skipping the rest.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: ADMIN_URL,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'admin-chromium',
      testMatch: 'admin/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    adminServer('valid', ADMIN_URL, adminEnv),
    adminServer('missing-env', ADMIN_MISSING_ENV_URL, {
      ...adminEnv,
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    }),
  ],
});
