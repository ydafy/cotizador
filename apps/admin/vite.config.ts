import { execSync } from 'node:child_process';

import { sentryVitePlugin } from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

import { deployEnvError } from './src/shared/env';

/** The built commit: Vercel's variable, else local git, else `unknown`. */
function builtCommit(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return process.env.VERCEL_GIT_COMMIT_SHA;
  }
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

/**
 * Source map upload to Sentry (odd/tasks/setup.md, S11). Off unless the build
 * has `SENTRY_AUTH_TOKEN`, and then `SENTRY_ORG` and `SENTRY_PROJECT` are
 * required. Maps are built `hidden` (no `sourceMappingURL` in the bundle),
 * matched to events by debug ids, and deleted from `dist/` after the upload
 * so the site never serves them. The plugin always names a release for the
 * upload; release names are global per organization, so it is prefixed.
 */
function sentrySourceMaps(env: Record<string, string>) {
  const authToken = env.SENTRY_AUTH_TOKEN;
  if (!authToken) {
    return { plugins: [], sourcemap: false as const };
  }
  const missing = ['SENTRY_ORG', 'SENTRY_PROJECT'].filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`SENTRY_AUTH_TOKEN is set but not: ${missing.join(', ')}`);
  }
  return {
    plugins: [
      sentryVitePlugin({
        org: env.SENTRY_ORG,
        project: env.SENTRY_PROJECT,
        authToken,
        telemetry: false,
        release: {
          name: `cotizador-admin@${builtCommit()}`,
          create: false,
          finalize: false,
          inject: false,
          setCommits: false,
        },
        sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      }),
    ],
    sourcemap: 'hidden' as const,
  };
}

export default defineConfig(({ mode }) => {
  // '' loads every variable, not only VITE_*, from the env files and the process.
  const env = loadEnv(mode, process.cwd(), '');
  const envError = deployEnvError(env, process.env);
  if (envError) {
    throw new Error(envError);
  }
  const sentry = sentrySourceMaps(env);
  return {
    // Sentry's plugin goes last so it sees the final bundle.
    plugins: [react(), ...sentry.plugins],
    build: { sourcemap: sentry.sourcemap },
    // `@/` resolves from the `paths` in tsconfig.json.
    resolve: { tsconfigPaths: true },
  };
});
