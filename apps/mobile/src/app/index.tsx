import { useMember } from '@/features/auth/hooks/session-provider';
import { HomeScreen } from '@/features/home/screens/home-screen';

export default function Index() {
  const session = useMember();
  if (!session) {
    return null;
  }
  const { member, signOut } = session;
  return (
    <HomeScreen
      displayName={member.displayName}
      companyName={member.companyName}
      role={member.role}
      onSignOut={signOut}
    />
  );
}
