import {
  Redirect,
  router,
  useLocalSearchParams,
  useSegments,
} from 'expo-router';

import { materialId } from '@cotizador/contracts/materials';

import { useMember } from '@/features/auth/hooks/session-provider';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { MaterialScreen } from '@/features/materials/screens/material-screen';

export default function Material() {
  const session = useMember();
  const params = useLocalSearchParams();
  // In the Catálogo tab the list is the tab's first screen.
  const backTo = useSegments().includes('(catalog)')
    ? '/catalog'
    : '/materials';
  // A link may carry anything; only a uuid opens a material.
  const id = materialId.safeParse(params.id);
  if (!session || !canManageMaterials(session.member.role)) {
    return <Redirect href="/" />;
  }
  if (!id.success) {
    return <Redirect href="/materials" />;
  }
  return (
    <MaterialScreen
      companyId={session.member.companyId}
      materialId={id.data}
      onBack={() => {
        router.dismissTo(backTo);
      }}
      onAddPrice={() => {
        router.push({
          pathname: '/materials/[id]/price',
          params: { id: id.data },
        });
      }}
    />
  );
}
