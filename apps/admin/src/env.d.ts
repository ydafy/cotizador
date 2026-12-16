// The public variables Vite inlines into the bundle. Only `VITE_*` names reach
// the browser; read them through src/shared/env.ts, never directly.
interface ImportMetaEnv {
  readonly VITE_APP_ENV?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_SENTRY_DSN?: string;
}

// Stylesheets imported for their side effect: Vite bundles them.
declare module '*.css';
