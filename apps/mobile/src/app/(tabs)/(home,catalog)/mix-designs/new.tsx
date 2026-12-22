import {
  Redirect,
  router,
  useLocalSearchParams,
  useSegments,
} from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  canManageMixDesigns,
  parseMixDesignId,
} from '@/features/mix-designs/logic/mix-design-rules';
import { MixDesignFormScreen } from '@/features/mix-designs/screens/mix-design-form-screen';
import { NewMixDesignScreen } from '@/features/mix-designs/screens/new-mix-design-screen';
import { goAfterSave } from '@/features/navigation/lib/go-after-save';
import { originParams } from '@/features/navigation/logic/mix-design-origin';
import { returnAfterSave } from '@/features/navigation/logic/save-return';
import { useAnnounceSaved } from '@/shared/just-saved';

const onCancel = () => {
  router.back();
};
const onAddPrice = (id: string) => {
  router.push({ pathname: '/materials/[id]/price', params: { id } });
};

/**
 * A new mix design; with `from`, a copy of that one (Duplicar), and with
 * `origin=home`, a copy of one opened from the home; with `flow=setup`, opened
 * from the wizard.
 */
export default function NewMixDesign() {
  const session = useMember();
  const params = useLocalSearchParams();
  const inCatalog = useSegments().includes('(catalog)');
  const announce = useAnnounceSaved();
  const from = parseMixDesignId(params.from);
  if (!session || !canManageMixDesigns(session.member.role)) {
    return <Redirect href="/" />;
  }
  return from ? (
    <MixDesignFormScreen
      mode="duplicate"
      companyId={session.member.companyId}
      mixDesignId={from}
      onSaved={(id) => {
        // A copy opens on its detail, not on the mix design it was copied from.
        router.replace({
          pathname: '/mix-designs/[id]',
          params: { id, ...originParams(params.origin) },
        });
      }}
      onCancel={onCancel}
      onAddPrice={onAddPrice}
    />
  ) : (
    <NewMixDesignScreen
      companyId={session.member.companyId}
      onSaved={(id, name) => {
        // Back to the list or the wizard it was opened from, which names the
        // new mix design and marks its row (S9).
        announce({ kind: 'mixDesign', id, name });
        goAfterSave(
          returnAfterSave({
            kind: 'mixDesign',
            flow: params.flow,
            canGoBack: router.canGoBack(),
            inCatalog,
          }),
        );
      }}
      onCancel={onCancel}
      onAddPrice={onAddPrice}
    />
  );
}
