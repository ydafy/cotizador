import { router } from 'expo-router';

import { AccountScreen } from '@/features/account/screens/account-screen';
import { useMember } from '@/features/auth/hooks/session-provider';
import { useSetupMode } from '@/features/navigation/hooks/setup-mode-context';
import { showsTabBar } from '@/features/navigation/logic/tab-rules';

export default function Account() {
  const session = useMember();
  const setupMode = useSetupMode();
  if (!session) {
    return null;
  }
  const { member } = session;
  return (
    <AccountScreen
      displayName={member.displayName}
      companyName={member.companyName}
      role={member.role}
      onSignOut={session.signOut}
      // Reached from the home's initials in setup mode (S4): no tab bar, so
      // the header leads back to Inicio. Perfil is never the first tab.
      onBack={
        showsTabBar(member.role, setupMode, false)
          ? undefined
          : () => {
              router.navigate('/');
            }
      }
    />
  );
}
