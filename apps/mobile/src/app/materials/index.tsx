import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { MaterialsScreen } from '@/features/materials/screens/materials-screen';

export default function Materials() {
  const session = useMember();
  // The auth gate already keeps a seller out; this covers a role that changes
  // while the screen is open.
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  return (
    <MaterialsScreen
      companyId={session.member.companyId}
      onBack={() => {
        router.dismissTo('/');
      }}
      onAdd={() => {
        router.push('/materials/new');
      }}
      onOpen={(id) => {
        router.push({ pathname: '/materials/[id]', params: { id } });
      }}
    />
  );
}
