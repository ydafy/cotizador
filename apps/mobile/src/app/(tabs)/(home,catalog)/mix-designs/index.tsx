import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMixDesigns } from '@/features/mix-designs/logic/mix-design-rules';
import { MixDesignsScreen } from '@/features/mix-designs/screens/mix-designs-screen';

export default function MixDesigns() {
  const session = useMember();
  // The auth gate already keeps a seller out; this covers a role that changes
  // while the screen is open.
  if (!session || !canManageMixDesigns(session.member.role)) {
    return <Redirect href="/" />;
  }
  return (
    <MixDesignsScreen
      companyId={session.member.companyId}
      onBack={() => {
        router.dismissTo('/');
      }}
      onAdd={() => {
        router.push('/mix-designs/new');
      }}
      onOpen={(id) => {
        router.push({ pathname: '/mix-designs/[id]', params: { id } });
      }}
    />
  );
}
