import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageTeam } from '@/features/team/logic/team-rules';
import { TeamScreen } from '@/features/team/screens/team-screen';

export default function Team() {
  const session = useMember();
  // The auth gate already keeps a seller out; this covers a role that changes
  // while the screen is open.
  if (!session || !canManageTeam(session.member.role)) {
    return <Redirect href="/" />;
  }
  const { member } = session;
  return (
    <TeamScreen
      companyId={member.companyId}
      companyName={member.companyName}
      currentUserId={member.userId}
      onBack={() => {
        router.dismissTo('/');
      }}
    />
  );
}
