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
  VITE_SUPABASE_ANON_KEY: z.string().min(1),
  VITE_SENTRY_DSN: optional(z.url({ protocol: /^https$/ })),
});

export type EnvVariable = keyof z.input<typeof schema>;

// In schema order, so the error screen lists them the same way every time.
const ENV_VARIABLES: readonly EnvVariable[] = [
  'VITE_APP_ENV',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SENTRY_DSN',
];

export interface Env {
  appEnv: AppEnv;
  supabaseUrl: string;
  supabaseAnonKey: string;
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
      supabaseAnonKey: data.VITE_SUPABASE_ANON_KEY,
      sentryDsn: data.VITE_SENTRY_DSN,
    },
  };
};

/** The build's variables. Read them through this result, never from `import.meta.env`. */
export const envResult: EnvResult = parseEnv({
  VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_SENTRY_DSN: import.meta.env.VITE_SENTRY_DSN,
});
