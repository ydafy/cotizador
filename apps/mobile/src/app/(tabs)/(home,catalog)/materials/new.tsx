import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { NewMaterialScreen } from '@/features/materials/screens/new-material-screen';
import { priceFormAfterNewMaterial } from '@/features/navigation/logic/save-return';
import { useAnnounceSaved } from '@/shared/just-saved';

export default function NewMaterial() {
  const session = useMember();
  const params = useLocalSearchParams();
  const announce = useAnnounceSaved();
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  return (
    <NewMaterialScreen
      companyId={session.member.companyId}
      onSaved={(material) => {
        // Its price form takes this form's place (S15), so leaving it returns
        // to the list or the wizard the material was started from, which
        // marks its row (S9).
        announce({ kind: 'material', id: material.id, name: material.name });
        router.replace(
          priceFormAfterNewMaterial({
            materialId: material.id,
            flow: params.flow,
          }),
        );
      }}
      onCancel={() => {
        router.back();
      }}
    />
  );
}
