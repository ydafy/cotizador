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
import { MixDesignScreen } from '@/features/mix-designs/screens/mix-design-screen';
import {
  mixDesignBackTarget,
  originParams,
} from '@/features/navigation/logic/mix-design-origin';

export default function MixDesign() {
  const session = useMember();
  const params = useLocalSearchParams();
  const backTo = mixDesignBackTarget({
    origin: params.origin,
    inCatalog: useSegments().includes('(catalog)'),
  });
  // A link may carry anything; only a uuid opens a mix design.
  const id = parseMixDesignId(params.id);
  if (!session || !canManageMixDesigns(session.member.role)) {
    return <Redirect href="/" />;
  }
  if (!id) {
    return <Redirect href="/mix-designs" />;
  }
  return (
    <MixDesignScreen
      companyId={session.member.companyId}
      mixDesignId={id}
      onBack={() => {
        router.dismissTo(backTo);
      }}
      onEdit={() => {
        router.push({ pathname: '/mix-designs/[id]/edit', params: { id } });
      }}
      onDuplicate={() => {
        router.push({
          pathname: '/mix-designs/new',
          params: { from: id, ...originParams(params.origin) },
        });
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
