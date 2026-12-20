import { router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { HomeScreen } from '@/features/home/screens/home-screen';
import { canManageMaterials } from '@/features/materials/logic/material-rules';
import { canManageMixDesigns } from '@/features/mix-designs/logic/mix-design-rules';
import { canSetUpPlant } from '@/features/setup/logic/setup-rules';
import { SetupHomeSection } from '@/features/setup/screens/setup-home-section';
import { canManageTeam } from '@/features/team/logic/team-rules';

export default function Index() {
  const session = useMember();
  if (!session) {
    return null;
  }
  const { member, signOut } = session;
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
          />
        ) : undefined
      }
      onOpenTeam={
        canManageTeam(member.role)
          ? () => {
              router.push('/team');
            }
          : undefined
      }
      onNewQuote={() => {
        router.push('/quote/new');
      }}
      onOpenMaterials={
        canManageMaterials(member.role)
          ? () => {
              router.push('/materials');
            }
          : undefined
      }
      onOpenMixDesigns={
        canManageMixDesigns(member.role)
          ? () => {
              router.push('/mix-designs');
            }
          : undefined
      }
      onSignOut={signOut}
    />
  );
}
