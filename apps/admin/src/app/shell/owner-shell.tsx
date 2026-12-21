import { AccountMenu } from '@/features/auth/components/account-menu';
import { SignOutFailedNotice } from '@/features/auth/components/sign-out-button';
import { useSession } from '@/features/auth/hooks/session-provider';
import { ownerGate } from '@/features/auth/logic/owner-gate';
import { SessionLoadingScreen } from '@/features/auth/screens/gate-screens';

import { AppShell } from './app-shell';

/**
 * The shell for a signed-in owner, with their name and **Cerrar sesión** in
 * the top bar. While the session is still being checked it shows that it is
 * loading; the router sends anyone else to `/entrar` (src/app/session-auth.ts).
 */
export function OwnerShell() {
  const { state } = useSession();
  if (ownerGate(state) !== 'owner') {
    return (
      <main className="page">
        <SessionLoadingScreen />
      </main>
    );
  }
  return (
    <AppShell headerEnd={<AccountMenu />} notice={<SignOutFailedNotice />} />
  );
}
