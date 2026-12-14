import { createContext, useContext, type ReactNode } from 'react';

import type { Env } from './env';

const EnvContext = createContext<Env | null>(null);

/** Provides the validated environment. The root layout renders it only when the env is valid. */
export function EnvProvider({
  env,
  children,
}: {
  env: Env;
  children: ReactNode;
}) {
  return <EnvContext.Provider value={env}>{children}</EnvContext.Provider>;
}

export function useEnv(): Env {
  const env = useContext(EnvContext);
  if (!env) {
    throw new Error('useEnv must be used inside EnvProvider');
  }
  return env;
}
