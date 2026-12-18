import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  canManageMixDesigns,
  parseMixDesignId,
} from '@/features/mix-designs/logic/mix-design-rules';
import { MixDesignFormScreen } from '@/features/mix-designs/screens/mix-design-form-screen';

export default function EditMixDesign() {
  const session = useMember();
  const params = useLocalSearchParams();
  // A link may carry anything; only a uuid opens a mix design.
  const id = parseMixDesignId(params.id);
  if (!session || !canManageMixDesigns(session.member.role)) {
    return <Redirect href="/" />;
  }
  if (!id) {
    return <Redirect href="/mix-designs" />;
  }
  return (
    <MixDesignFormScreen
      mode="edit"
      companyId={session.member.companyId}
      mixDesignId={id}
      onSaved={() => {
        // Back to the detail, which reads the mix design again on focus.
        router.back();
      }}
      onCancel={() => {
        router.back();
      }}
      onAddPrice={(materialId) => {
        router.push({
          pathname: '/materials/[id]/price',
          params: { id: materialId },
        });
      }}
    />
  );
}
