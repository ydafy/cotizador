import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';

import { useMember } from '@/features/auth/hooks/session-provider';
import { HomeScreen } from '@/features/home/screens/home-screen';

/** `/`: Inicio of the owner's company. */
export function HomePage() {
  const member = useMember();
  const router = useRouter();
  // The router still holds the page before this one while this one mounts.
  const [cameBackFrom] = useState(
    () => router.state.resolvedLocation?.state.openedFromLink,
  );
  if (!member) {
    return null;
  }
  return (
    <HomeScreen
      // Another company starts from nothing.
      key={member.companyId}
      companyId={member.companyId}
      displayName={member.displayName}
      cameBackFrom={cameBackFrom}
    />
  );
}
