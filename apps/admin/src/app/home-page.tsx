import { useMember } from '@/features/auth/hooks/session-provider';
import { HomeScreen } from '@/features/home/screens/home-screen';

/** `/`: Inicio of the owner's company. */
export function HomePage() {
  const member = useMember();
  if (!member) {
    return null;
  }
  return (
    <HomeScreen
      // Another company starts from nothing.
      key={member.companyId}
      companyId={member.companyId}
      displayName={member.displayName}
    />
  );
}
