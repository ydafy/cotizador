/**
 * Public build variables, validated once at startup (odd/tasks/setup.md, S12).
 * The panel gets only public values: Vite inlines `VITE_*` at build time, and
 * only for static `import.meta.env.NAME` reads, so `envResult` lists each one.
 * This module imports nothing from React, so Bun tests can run it.
 */
import { z } from 'zod';

export const APP_ENVS = ['local', 'staging', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

// An unset deploy variable can arrive as an empty string: treat it as missing.
const optional = (schema: z.ZodType<string>) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional(),
  );

const schema = z.object({
  VITE_APP_ENV: z.enum(APP_ENVS),
  VITE_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  VITE_SENTRY_DSN: optional(z.url({ protocol: /^https$/ })),
});

export type EnvVariable = keyof z.input<typeof schema>;

// In schema order, so the error screen lists them the same way every time.
const ENV_VARIABLES: readonly EnvVariable[] = [
  'VITE_APP_ENV',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_SENTRY_DSN',
];

export interface Env {
  appEnv: AppEnv;
  supabaseUrl: string;
  supabasePublishableKey: string;
  sentryDsn: string | undefined;
}

export type EnvResult =
  { ok: true; env: Env } | { ok: false; invalidVariables: EnvVariable[] };

/** Validates the variables. On failure, names the invalid ones, never their values. */
export const parseEnv = (
  source: Partial<Record<EnvVariable, string | undefined>>,
): EnvResult => {
  const result = schema.safeParse(source);
  if (!result.success) {
    const invalid = new Set(result.error.issues.map((issue) => issue.path[0]));
    return {
      ok: false,
      invalidVariables: ENV_VARIABLES.filter((name) => invalid.has(name)),
    };
  }
  const data = result.data;
  return {
    ok: true,
    env: {
      appEnv: data.VITE_APP_ENV,
      supabaseUrl: data.VITE_SUPABASE_URL,
      supabasePublishableKey: data.VITE_SUPABASE_PUBLISHABLE_KEY,
      sentryDsn: data.VITE_SENTRY_DSN,
    },
  };
};

/**
 * The message that stops a deploy build whose variables are invalid, or
 * `undefined` to let the build continue (S12, "a missing variable stops the
 * deploy"). vite.config.ts calls it. Only deploy builds stop: the deploy
 * workflow sets `ADMIN_DEPLOY=1`, on any host. Local and e2e builds go on, so
 * the configuration error screen stays testable.
 */
export const deployEnvError = (
  source: Partial<Record<EnvVariable, string | undefined>>,
  processEnv: Record<string, string | undefined>,
): string | undefined => {
  if (processEnv.ADMIN_DEPLOY !== '1') return undefined;
  const result = parseEnv(source);
  if (result.ok) return undefined;
  return (
    `The deploy stops: these VITE_* variables are missing or invalid: ${result.invalidVariables.join(', ')}. ` +
    'Set them in the GitHub environment of this deploy (docs/go-live.md).'
  );
};

/**
 * The build's variables. Read them through this result, never from `import.meta.env`.
 * vite.config.ts imports this module while Vite loads the config in Node, where
 * `import.meta.env` does not exist yet; the guard keeps that import from throwing.
 */
export const envResult: EnvResult = parseEnv(
  (import.meta.env as ImportMeta['env'] | undefined) === undefined
    ? {}
    : {
        VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
        VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
        VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env
          .VITE_SUPABASE_PUBLISHABLE_KEY,
        VITE_SENTRY_DSN: import.meta.env.VITE_SENTRY_DSN,
      },
);
