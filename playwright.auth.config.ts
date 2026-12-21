import { defineConfig, devices } from '@playwright/test';

import { readE2eStack } from './e2e/admin-auth/stack';

/**
 * Admin sign-in end to end against this worktree's local Supabase stack
 * (odd/tasks/admin-auth.md, L5), apart from playwright.config.ts, whose specs
 * reach no network. Start the stack first (`bun run db:start`); CI runs this in
 * the `database` job, after the stack starts. The admin is built with the
 * stack's URL and publishable key from `supabase status`, and
 * e2e/admin-auth/global-setup.ts seeds one company with its invitations and
 * deletes them, and the auth users the specs create, afterwards.
 */
export const ADMIN_AUTH_URL = 'http://127.0.0.1:4176';

// Playwright loads this file again in every worker: `supabase status` runs once
// and the workers read its values from the environment.
if (!process.env.E2E_AUTH_SUPABASE_URL || !process.env.E2E_AUTH_SUPABASE_KEY) {
  const { url, key } = readE2eStack();
  process.env.E2E_AUTH_SUPABASE_URL = url;
  process.env.E2E_AUTH_SUPABASE_KEY = key;
}

const { port } = new URL(ADMIN_AUTH_URL);
const outDir = 'dist/e2e-auth';

export default defineConfig({
  testDir: './e2e/admin-auth',
  testMatch: '**/*.spec.ts',
  globalSetup: './e2e/admin-auth/global-setup.ts',
  // Traces and failure screenshots. ci.yml uploads this folder when the run
  // fails: change both together.
  outputDir: 'test-results/e2e-auth',
  forbidOnly: !!process.env.CI,
  // Auth sends one code per number every 60 s (auth.sms.max_frequency), so a
  // retry within a run would be refused: no retries, one spec at a time.
  retries: 0,
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: ADMIN_AUTH_URL,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'admin-auth-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    // Vite allows one preview process per project unless --bypass-lock, and
    // the no-network builds of playwright.config.ts may run beside this one.
    command: `bun run build --outDir ${outDir} && bun run preview --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    cwd: 'apps/admin',
    url: ADMIN_AUTH_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    // Every variable is set, so a local env file never leaks into the build,
    // and an empty SENTRY_AUTH_TOKEN keeps the source map upload off.
    env: {
      VITE_APP_ENV: 'local',
      VITE_SUPABASE_URL: process.env.E2E_AUTH_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: process.env.E2E_AUTH_SUPABASE_KEY,
      VITE_SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
    },
  },
});
