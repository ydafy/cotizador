import { router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { HomeScreen } from '@/features/home/screens/home-screen';
import { useReportSetupMode } from '@/features/navigation/hooks/setup-mode-context';
import { originParams } from '@/features/navigation/logic/mix-design-origin';
import { startScreenFor } from '@/features/navigation/logic/tab-rules';
import { MemberNewQuote } from '@/features/quote/screens/member-new-quote';
import { canSetUpPlant } from '@/features/setup/logic/setup-rules';
import {
  SetupHomeSection,
  type OwnerHomeParts,
} from '@/features/setup/screens/setup-home-section';

// Each pending item opens its fix in Inicio's own stack, so going back
// returns to the home (S5).
const openMaterialPrice = (id: string) => {
  router.push({ pathname: '/materials/[id]/price', params: { id } });
};
const openMaterials = () => {
  router.push('/materials');
};
const openMixDesign = (id: string) => {
  router.push({
    pathname: '/mix-designs/[id]',
    params: { id, ...originParams('home') },
  });
};
const openMixDesigns = () => {
  router.push('/mix-designs');
};

export default function Index() {
  const session = useMember();
  // The owner's setup mode hides the tab bar (S4).
  const reportSetupMode = useReportSetupMode();
  if (!session) {
    return null;
  }
  const { member } = session;
  // A seller's Cotizar tab opens on the new quote, with no home (L7).
  if (startScreenFor(member.role) === 'newQuote') {
    return <MemberNewQuote />;
  }
  const home = (parts: OwnerHomeParts) => (
    <HomeScreen
      displayName={member.displayName}
      companyName={member.companyName}
      role={member.role}
      setup={parts.setup}
      loading={parts.loading}
      onNewQuote={() => {
        router.push('/quote/new');
      }}
      onOpenAccount={() => {
        router.navigate('/account');
      }}
    >
      {parts.sections}
    </HomeScreen>
  );
  if (!canSetUpPlant(member.role)) {
    return home({});
  }
  return (
    <SetupHomeSection
      companyId={member.companyId}
      onOpenSetup={() => {
        router.push('/setup');
      }}
      onOpenMaterial={openMaterialPrice}
      onOpenMaterials={openMaterials}
      onOpenMixDesign={openMixDesign}
      onOpenMixDesigns={openMixDesigns}
      onModeChange={reportSetupMode}
    >
      {home}
    </SetupHomeSection>
  );
}
