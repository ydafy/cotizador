import { RouterProvider } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import {
  SessionProvider,
  useSession,
} from '@/features/auth/hooks/session-provider';
import { ownerGate } from '@/features/auth/logic/owner-gate';
import { envResult, type Env } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { createAdminClient } from '@/shared/supabase/create-admin-client';
import { SupabaseProvider } from '@/shared/supabase/supabase-context';
import { ConfigErrorScreen } from '@/shared/ui/config-error-screen';

import { createAppRouter } from './router';
import { createGatedAuth } from './session-auth';

/**
 * The root: the configuration error screen when the build's variables are
 * invalid, else the Supabase client, the session and the panel's routes.
 */
export function App() {
  if (!envResult.ok) {
    return <ConfigErrorScreen invalidVariables={envResult.invalidVariables} />;
  }
  return <Panel env={envResult.env} />;
}

function Panel({ env }: { env: Env }) {
  const [client] = useState(() => createAdminClient(env));
  return (
    <EnvProvider env={env}>
      <SupabaseProvider client={client}>
        <SessionProvider>
          <GatedRouter />
        </SessionProvider>
      </SupabaseProvider>
    </EnvProvider>
  );
}

/** The router, with the owner gate checked again on every session change. */
function GatedRouter() {
  const { state } = useSession();
  const gate = ownerGate(state);
  const [{ router, setGate }] = useState(() => {
    const gated = createGatedAuth(gate);
    return {
      router: createAppRouter({ auth: gated.auth }),
      setGate: gated.setGate,
    };
  });

  useEffect(() => {
    if (setGate(gate)) {
      void router.invalidate();
    }
  }, [router, setGate, gate]);

  return <RouterProvider router={router} />;
}
