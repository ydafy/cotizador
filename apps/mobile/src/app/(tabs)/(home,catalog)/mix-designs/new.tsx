import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  canManageMixDesigns,
  parseMixDesignId,
} from '@/features/mix-designs/logic/mix-design-rules';
import { MixDesignFormScreen } from '@/features/mix-designs/screens/mix-design-form-screen';
import { NewMixDesignScreen } from '@/features/mix-designs/screens/new-mix-design-screen';

const onSaved = (id: string) => {
  // The new mix design opens on its detail.
  router.replace({ pathname: '/mix-designs/[id]', params: { id } });
};
const onSavedInSetup = () => {
  // Opened from "Configura tu planta": back to the wizard's list.
  router.back();
};
const onCancel = () => {
  router.back();
};
const onAddPrice = (id: string) => {
  router.push({ pathname: '/materials/[id]/price', params: { id } });
};

/**
 * A new mix design; with `from`, a copy of that one (Duplicar); with
 * `flow=setup`, opened from the wizard.
 */
export default function NewMixDesign() {
  const session = useMember();
  const params = useLocalSearchParams();
  const from = parseMixDesignId(params.from);
  const fromSetup = params.flow === 'setup';
  if (!session || !canManageMixDesigns(session.member.role)) {
    return <Redirect href="/" />;
  }
  return from ? (
    <MixDesignFormScreen
      mode="duplicate"
      companyId={session.member.companyId}
      mixDesignId={from}
      onSaved={onSaved}
      onCancel={onCancel}
      onAddPrice={onAddPrice}
    />
  ) : (
    <NewMixDesignScreen
      companyId={session.member.companyId}
      onSaved={fromSetup ? onSavedInSetup : onSaved}
      onCancel={onCancel}
      onAddPrice={onAddPrice}
    />
  );
}
