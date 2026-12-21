import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { materialId } from '@cotizador/contracts/materials';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { NewPriceScreen } from '@/features/materials/screens/new-price-screen';

export default function NewPrice() {
  const session = useMember();
  const params = useLocalSearchParams();
  // A link may carry anything; only a uuid opens a material.
  const id = materialId.safeParse(params.id);
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  if (!id.success) {
    return <Redirect href="/materials" />;
  }
  return (
    <NewPriceScreen
      companyId={session.member.companyId}
      materialId={id.data}
      onSaved={() => {
        // Back to the detail, which reads the history again on focus.
        router.back();
      }}
      onCancel={() => {
        router.back();
      }}
    />
  );
}
