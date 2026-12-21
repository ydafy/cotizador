import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { CatalogScreen } from '@/features/catalog/screens/catalog-screen';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { MaterialsPanel } from '@/features/materials/screens/materials-panel';
import { canManageMixDesigns } from '@/features/mix-designs/logic/mix-design-rules';
import { MixDesignsPanel } from '@/features/mix-designs/screens/mix-designs-panel';

/** The Catálogo tab (S7): the mix designs and the materials lists. */
export default function Catalog() {
  const session = useMember();
  // The tabs layout already keeps a seller out; this covers a role that
  // changes while the screen is open.
  if (
    !session ||
    !canManageMaterials(session.member.role) ||
    !canManageMixDesigns(session.member.role)
  ) {
    return <Redirect href="/" />;
  }
  const { companyId } = session.member;
  return (
    <CatalogScreen
      sections={{
        mixDesigns: (
          <MixDesignsPanel
            companyId={companyId}
            onAdd={() => {
              router.push('/mix-designs/new');
            }}
            onOpen={(id) => {
              router.push({ pathname: '/mix-designs/[id]', params: { id } });
            }}
          />
        ),
        materials: (
          <MaterialsPanel
            companyId={companyId}
            onAdd={() => {
              router.push('/materials/new');
            }}
            onOpen={(id) => {
              router.push({ pathname: '/materials/[id]', params: { id } });
            }}
          />
        ),
      }}
    />
  );
}
