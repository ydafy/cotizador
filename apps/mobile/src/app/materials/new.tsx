import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { NewMaterialScreen } from '@/features/materials/screens/new-material-screen';

export default function NewMaterial() {
  const session = useMember();
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  return (
    <NewMaterialScreen
      companyId={session.member.companyId}
      onSaved={(material) => {
        // The new material opens on its detail, where the owner adds a price.
        router.replace({
          pathname: '/materials/[id]',
          params: { id: material.id },
        });
      }}
      onCancel={() => {
        router.back();
      }}
    />
  );
}
