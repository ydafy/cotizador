import { useMember } from '@/features/auth/hooks/session-provider';
import { AccountScreen } from '@/features/account/screens/account-screen';

export default function Account() {
  const session = useMember();
  if (!session) {
    return null;
  }
  return <AccountScreen onSignOut={session.signOut} />;
}
