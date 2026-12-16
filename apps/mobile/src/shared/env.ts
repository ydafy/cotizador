/**
 * Public build variables, validated once at startup (odd/tasks/setup.md, S12).
 * The app gets only public values: Expo inlines `EXPO_PUBLIC_*` at build time,
 * and only for static `process.env.NAME` reads, so `readEnv` lists each one.
 * This module imports nothing from React Native, so Bun tests can run it.
 */
import { z } from 'zod';

export const APP_ENVS = ['local', 'staging', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

// An unset EAS variable can arrive as an empty string: treat it as missing.
const optional = (schema: z.ZodType<string>) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional(),
  );

const schema = z.object({
  EXPO_PUBLIC_APP_ENV: z.enum(APP_ENVS),
  EXPO_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  EXPO_PUBLIC_SENTRY_DSN: optional(z.url({ protocol: /^https$/ })),
});

export type EnvVariable = keyof z.input<typeof schema>;

// In schema order, so the error screen lists them the same way every time.
const ENV_VARIABLES: readonly EnvVariable[] = [
  'EXPO_PUBLIC_APP_ENV',
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_SENTRY_DSN',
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
      appEnv: data.EXPO_PUBLIC_APP_ENV,
      supabaseUrl: data.EXPO_PUBLIC_SUPABASE_URL,
      supabasePublishableKey: data.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      sentryDsn: data.EXPO_PUBLIC_SENTRY_DSN,
    },
  };
};

/** The build's variables. Read them through this result, never from `process.env`. */
export const envResult: EnvResult = parseEnv({
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
});
