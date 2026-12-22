import {
  Redirect,
  router,
  useLocalSearchParams,
  useSegments,
} from 'expo-router';

import { materialId } from '@cotizador/contracts/materials';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { NewPriceScreen } from '@/features/materials/screens/new-price-screen';
import { goAfterSave } from '@/features/navigation/lib/go-after-save';
import {
  isAfterNewMaterial,
  returnAfterPrice,
} from '@/features/navigation/logic/save-return';

/**
 * A new price; with `after=new-material`, right after its material was saved
 * (S15), with `flow=setup` when the wizard opened that material.
 */
export default function NewPrice() {
  const session = useMember();
  const params = useLocalSearchParams();
  const inCatalog = useSegments().includes('(catalog)');
  // A link may carry anything; only a uuid opens a material.
  const id = materialId.safeParse(params.id);
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  if (!id.success) {
    return <Redirect href="/materials" />;
  }
  // Back to the detail, the mix design or the wizard step it was opened from,
  // which reads again on focus; after a new material, to where that material
  // was started (S15).
  const leave = () => {
    goAfterSave(
      returnAfterPrice({
        after: params.after,
        flow: params.flow,
        canGoBack: router.canGoBack(),
        inCatalog,
      }),
    );
  };
  return (
    <NewPriceScreen
      companyId={session.member.companyId}
      materialId={id.data}
      afterNewMaterial={isAfterNewMaterial(params.after)}
      onSaved={leave}
      onCancel={leave}
    />
  );
}
