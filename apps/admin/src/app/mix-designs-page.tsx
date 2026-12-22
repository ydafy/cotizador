import {
  useLocation,
  useNavigate,
  useParams,
  useRouter,
  useSearch,
} from '@tanstack/react-router';
import { useCallback } from 'react';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  mixDesignIdFromParam,
  mixFilterFromSearch,
  searchForMixFilter,
  type MixFilter,
} from '@/features/mix-designs/logic/mix-design-address';
import { MixDesignsScreen } from '@/features/mix-designs/screens/mix-designs-screen';

import { useCloseOnce } from './use-close-once';

/**
 * `/mezclas` with its filter (`?ver=`), and `/mezclas/$id` with the open new
 * price form (`?precio=`). One component for both, so the list keeps what it
 * read while a mix design is open.
 */
export function MixDesignsPage() {
  const member = useMember();
  const { history } = useRouter();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_app/mezclas' });
  const params = useParams({ from: '/_app/mezclas/$id', shouldThrow: false });
  const { precio } =
    useSearch({ from: '/_app/mezclas/$id', shouldThrow: false }) ?? {};
  const openedFromPage = useLocation({
    select: ({ state }) => state.openedFromPage === true,
  });
  const closeOnce = useCloseOnce();

  const chooseFilter = useCallback(
    (filter: MixFilter) => {
      void navigate({
        to: '/mezclas',
        search: searchForMixFilter(filter),
        // Replaced, not pushed: Back leaves the page, not one chip at a time.
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  if (!member) {
    return null;
  }
  return (
    <MixDesignsScreen
      // Another company starts from nothing.
      key={member.companyId}
      companyId={member.companyId}
      filter={mixFilterFromSearch(search)}
      onFilter={chooseFilter}
      open={
        params
          ? { id: mixDesignIdFromParam(params.id), priceOf: precio ?? null }
          : null
      }
      onBack={
        openedFromPage
          ? () => {
              closeOnce(() => {
                history.back();
              });
            }
          : undefined
      }
      onAddPrice={(id, materialId) => {
        void navigate({
          to: '/mezclas/$id',
          params: { id },
          search: { precio: materialId },
          state: { openedFromPage: true },
          resetScroll: false,
        });
      }}
      // The panel asked about unsaved changes before it calls this, so it
      // passes the blocker that asks for the rest (use-leave-form.ts).
      onClosePrice={() => {
        closeOnce(() => {
          if (history.location.state.openedFromPage) {
            history.back({ ignoreBlocker: true });
            return;
          }
          // A direct link: the entry before it may be another site.
          void navigate({
            to: '/mezclas/$id',
            params: { id: params?.id ?? '' },
            replace: true,
            resetScroll: false,
            ignoreBlocker: true,
          });
        });
      }}
    />
  );
}
