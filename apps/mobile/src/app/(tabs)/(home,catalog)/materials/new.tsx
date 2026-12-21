import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { NewMaterialScreen } from '@/features/materials/screens/new-material-screen';

export default function NewMaterial() {
  const session = useMember();
  const params = useLocalSearchParams();
  // Opened from "Configura tu planta": back to the wizard's list after saving.
  const fromSetup = params.flow === 'setup';
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  return (
    <NewMaterialScreen
      companyId={session.member.companyId}
      onSaved={(material) => {
        if (fromSetup) {
          router.back();
          return;
        }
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
