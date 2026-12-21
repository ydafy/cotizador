import { Navigate } from '@tanstack/react-router';

import { useSession } from '@/features/auth/hooks/session-provider';
import { appRouteRedirect, ownerGate } from '@/features/auth/logic/owner-gate';
import { SessionLoadingScreen } from '@/features/auth/screens/gate-screens';

import { NotFoundScreen } from './not-found-screen';

/**
 * A path that matches no route gets the gate of the panel's routes: only an
 * owner sees the not-found page, everyone else goes to `/entrar`. The page
 * holds no data either way. The router's `beforeLoad` cannot do it here: one
 * on the root route makes the route tree's type refer to itself.
 */
export function GatedNotFound() {
  const { state } = useSession();
  const gate = ownerGate(state);
  if (gate === 'owner') {
    return <NotFoundScreen />;
  }
  if (appRouteRedirect(gate)) {
    return <Navigate to="/entrar" replace />;
  }
  return (
    <main className="page">
      <SessionLoadingScreen />
    </main>
  );
}
