import {
  Redirect,
  router,
  useLocalSearchParams,
  useSegments,
} from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { NewMaterialScreen } from '@/features/materials/screens/new-material-screen';
import { goAfterSave } from '@/features/navigation/lib/go-after-save';
import { returnAfterSave } from '@/features/navigation/logic/save-return';
import { useAnnounceSaved } from '@/shared/just-saved';

export default function NewMaterial() {
  const session = useMember();
  const params = useLocalSearchParams();
  const inCatalog = useSegments().includes('(catalog)');
  const announce = useAnnounceSaved();
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  return (
    <NewMaterialScreen
      companyId={session.member.companyId}
      onSaved={(material) => {
        // Back to the list or the wizard it was opened from, which names the
        // new material and marks its row; its row opens the price form (S9).
        announce({ kind: 'material', id: material.id, name: material.name });
        goAfterSave(
          returnAfterSave({
            kind: 'material',
            flow: params.flow,
            canGoBack: router.canGoBack(),
            inCatalog,
          }),
        );
      }}
      onCancel={() => {
        router.back();
      }}
    />
  );
}
