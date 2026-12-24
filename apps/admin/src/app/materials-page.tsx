import { getRouteApi, useLocation, useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  materialFilterFromSearch,
  panelFromSearch,
  searchForFilter,
  searchForMaterial,
  searchForNewMaterial,
  searchForNewPrice,
  type MaterialFilter,
} from '@/features/materials/logic/material-filter';
import { MaterialsScreen } from '@/features/materials/screens/materials-screen';

import { useCloseOnce } from './use-close-once';

const route = getRouteApi('/_app/insumos');

/**
 * `/insumos`: the owner's company, the filter of the address (`?filtro=`), the
 * material whose drawer is open (`?insumo=`) and the open form (`?nuevo=`).
 */
export function MaterialsPage() {
  const member = useMember();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { history } = useRouter();
  const afterNewMaterial = useLocation({
    select: ({ state }) => state.afterNewMaterial === true,
  });

  const chooseFilter = useCallback(
    (filter: MaterialFilter) => {
      void navigate({
        search: (previous) => ({ ...previous, ...searchForFilter(filter) }),
        // Replaced, not pushed: Back leaves the page, not one chip at a time.
        replace: true,
        // An open drawer still knows that the list opened it.
        state: true,
      });
    },
    [navigate],
  );

  const closeOnce = useCloseOnce();
  // The panel asked about unsaved changes before it calls any of these, so
  // they pass the blocker that asks for the rest (use-leave-form.ts).
  const closePanel = () => {
    closeOnce(() => {
      if (history.location.state.openedFromPage) {
        history.back({ ignoreBlocker: true });
        return;
      }
      // A direct link: the entry before it may be another site.
      void navigate({
        search: (previous) => searchForMaterial(previous, null),
        replace: true,
        resetScroll: false,
        ignoreBlocker: true,
      });
    });
  };
  const closeNewPrice = () => {
    closeOnce(() => {
      const { openedFromDrawer, openedFromPage, openedFromLink } =
        history.location.state;
      if (openedFromDrawer) {
        history.back({ ignoreBlocker: true });
        return;
      }
      // A direct link, or the form after a new material, which took the place
      // of that material's form: the drawer takes its place in turn.
      void navigate({
        search: (previous) =>
          searchForMaterial(previous, previous.insumo ?? null),
        state: { openedFromPage, openedFromLink },
        replace: true,
        resetScroll: false,
        ignoreBlocker: true,
      });
    });
  };

  if (!member) {
    return null;
  }
  return (
    <MaterialsScreen
      // Another company starts from nothing.
      key={member.companyId}
      companyId={member.companyId}
      filter={materialFilterFromSearch(search)}
      onFilter={chooseFilter}
      panel={panelFromSearch(search, afterNewMaterial)}
      onClosePanel={closePanel}
      onCloseForm={closeNewPrice}
      onAddMaterial={() => {
        void navigate({
          search: searchForNewMaterial,
          state: { openedFromPage: true },
          resetScroll: false,
        });
      }}
      onAddPrice={() => {
        void navigate({
          search: searchForNewPrice,
          state: { openedFromDrawer: true },
          resetScroll: false,
        });
      }}
      onMaterialSaved={({ id }) => {
        const { openedFromPage, openedFromLink } = history.location.state;
        void navigate({
          search: (previous) =>
            searchForNewPrice(searchForMaterial(previous, id)),
          state: {
            openedFromPage,
            openedFromLink,
            afterNewMaterial: true,
          },
          replace: true,
          resetScroll: false,
          ignoreBlocker: true,
        });
      }}
    />
  );
}
