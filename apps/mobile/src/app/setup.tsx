import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { MaterialsPanel } from '@/features/materials/screens/materials-panel';
import { MixDesignsPanel } from '@/features/mix-designs/screens/mix-designs-panel';
import { canSetUpPlant } from '@/features/setup/logic/setup-rules';
import { SetupScreen } from '@/features/setup/screens/setup-screen';

// A form opened from the wizard comes back to it after saving.
const FROM_SETUP = { flow: 'setup' } as const;

const addMaterial = () => {
  router.push({ pathname: '/materials/new', params: FROM_SETUP });
};

/** "Configura tu planta" (S12): the materials and mix designs lists, as its three steps. */
export default function Setup() {
  const session = useMember();
  // The auth gate already keeps a seller out; this covers a role that changes
  // while the screen is open.
  if (!session || !canSetUpPlant(session.member.role)) {
    return <Redirect href="/" />;
  }
  const { companyId } = session.member;
  return (
    <SetupScreen
      companyId={companyId}
      steps={{
        materials: (
          <MaterialsPanel
            companyId={companyId}
            onAdd={addMaterial}
            onOpen={(id) => {
              router.push({ pathname: '/materials/[id]', params: { id } });
            }}
          />
        ),
        // Step 2: a material opens straight on its price form.
        prices: (
          <MaterialsPanel
            companyId={companyId}
            onAdd={addMaterial}
            onOpen={(id) => {
              router.push({
                pathname: '/materials/[id]/price',
                params: { id },
              });
            }}
          />
        ),
        mixDesigns: (
          <MixDesignsPanel
            companyId={companyId}
            onAdd={() => {
              router.push({ pathname: '/mix-designs/new', params: FROM_SETUP });
            }}
            onOpen={(id) => {
              router.push({ pathname: '/mix-designs/[id]', params: { id } });
            }}
          />
        ),
      }}
      onExit={() => {
        router.dismissTo('/');
      }}
      onOpenMaterials={() => {
        router.replace('/materials');
      }}
      onOpenMixDesigns={() => {
        router.replace('/mix-designs');
      }}
    />
  );
}
