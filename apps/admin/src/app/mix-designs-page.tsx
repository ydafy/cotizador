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
  type MixPage,
} from '@/features/mix-designs/logic/mix-design-address';
import { MixDesignsScreen } from '@/features/mix-designs/screens/mix-designs-screen';

import { useCloseOnce } from './use-close-once';

/** The page of the address, or null for the list. */
const useMixPage = (): MixPage | null => {
  const add = useSearch({ from: '/_app/mezclas/nueva', shouldThrow: false });
  const edit = useParams({
    from: '/_app/mezclas/$id/editar',
    shouldThrow: false,
  });
  const editSearch = useSearch({
    from: '/_app/mezclas/$id/editar',
    shouldThrow: false,
  });
  const detail = useParams({ from: '/_app/mezclas/$id', shouldThrow: false });
  const detailSearch = useSearch({
    from: '/_app/mezclas/$id',
    shouldThrow: false,
  });
  if (add) {
    return {
      kind: 'new',
      copyOf: add.copia ?? null,
      priceOf: add.precio ?? null,
    };
  }
  if (edit) {
    return {
      kind: 'edit',
      id: mixDesignIdFromParam(edit.id),
      priceOf: editSearch?.precio ?? null,
    };
  }
  return detail
    ? {
        kind: 'detail',
        id: mixDesignIdFromParam(detail.id),
        priceOf: detailSearch?.precio ?? null,
      }
    : null;
};

/**
 * `/mezclas` with its filter (`?ver=`), a mix design in `/mezclas/$id`, its
 * editor in `/mezclas/$id/editar`, and a new one in `/mezclas/nueva` or a copy
 * with `?copia=`. The new price form opens over the last three (`?precio=`).
 * One component for all, so what was read stays while the owner moves.
 */
export function MixDesignsPage() {
  const member = useMember();
  const { history } = useRouter();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_app/mezclas' });
  const page = useMixPage();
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

  /** The same page with the new price form of `precio` open, or closed without one. */
  const showPrice = (
    precio: string | undefined,
    options: Pick<
      Parameters<typeof navigate>[0],
      'state' | 'replace' | 'ignoreBlocker'
    >,
  ) => {
    const over = { ...options, resetScroll: false };
    if (page?.kind === 'new') {
      const copia = page.copyOf ?? undefined;
      void navigate({
        to: '/mezclas/nueva',
        search: { copia, precio },
        ...over,
      });
    } else if (page?.id) {
      void navigate({
        to: page.kind === 'edit' ? '/mezclas/$id/editar' : '/mezclas/$id',
        params: { id: page.id },
        search: { precio },
        ...over,
      });
    }
  };

  /** To the detail of a mix design, or the list, in the place of this page. */
  const replaceWith = (id: string | null, fromPage = false) => {
    const options = {
      state: { openedFromPage: fromPage },
      replace: true,
      ignoreBlocker: true,
    };
    void (id === null
      ? navigate({ to: '/mezclas', ...options })
      : navigate({ to: '/mezclas/$id', params: { id }, ...options }));
  };

  // The forms asked about unsaved changes before they call any of these, so
  // they pass the blocker that asks for the rest (use-leave-form.ts).
  const closeEditor = () => {
    closeOnce(() => {
      if (history.location.state.openedFromPage) {
        history.back({ ignoreBlocker: true });
        return;
      }
      // A direct link: the entry before it may be another site.
      replaceWith(page?.kind === 'new' ? page.copyOf : (page?.id ?? null));
    });
  };

  return (
    <MixDesignsScreen
      // Another company starts from nothing.
      key={member.companyId}
      companyId={member.companyId}
      filter={mixFilterFromSearch(search)}
      onFilter={chooseFilter}
      page={page}
      onBack={
        openedFromPage
          ? () => {
              closeOnce(() => {
                history.back();
              });
            }
          : undefined
      }
      onAddPrice={(materialId) => {
        showPrice(materialId, { state: { openedFromPage: true } });
      }}
      onClosePrice={() => {
        closeOnce(() => {
          if (history.location.state.openedFromPage) {
            history.back({ ignoreBlocker: true });
            return;
          }
          showPrice(undefined, { replace: true, ignoreBlocker: true });
        });
      }}
      onCloseEditor={closeEditor}
      onSaved={(id) => {
        if (page?.kind !== 'new') {
          closeEditor();
          return;
        }
        closeOnce(() => {
          // In the place of the form, so Back never returns to it filled. Only
          // the list goes back from it: a copy was opened from another one.
          replaceWith(
            id,
            page.copyOf === null &&
              history.location.state.openedFromPage === true,
          );
        });
      }}
    />
  );
}
