import { router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { HomeScreen } from '@/features/home/screens/home-screen';
import { useReportSetupMode } from '@/features/navigation/hooks/setup-mode-context';
import { canSetUpPlant } from '@/features/setup/logic/setup-rules';
import { SetupHomeSection } from '@/features/setup/screens/setup-home-section';

export default function Index() {
  const session = useMember();
  // The owner's setup mode hides the tab bar (S4).
  const reportSetupMode = useReportSetupMode();
  if (!session) {
    return null;
  }
  const { member } = session;
  return (
    <HomeScreen
      displayName={member.displayName}
      companyName={member.companyName}
      role={member.role}
      ownerSection={
        canSetUpPlant(member.role) ? (
          <SetupHomeSection
            companyId={member.companyId}
            onOpenSetup={() => {
              router.push('/setup');
            }}
            onModeChange={reportSetupMode}
          />
        ) : undefined
      }
      onNewQuote={() => {
        router.push('/quote/new');
      }}
    />
  );
}
