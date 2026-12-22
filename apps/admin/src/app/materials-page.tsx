import {
  getRouteApi,
  useRouter,
  type HistoryLocation,
} from '@tanstack/react-router';
import { useCallback, useRef } from 'react';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  materialFilterFromSearch,
  searchForFilter,
  searchForMaterial,
  type MaterialFilter,
} from '@/features/materials/logic/material-filter';
import { MaterialsScreen } from '@/features/materials/screens/materials-screen';

const route = getRouteApi('/_app/insumos');

/**
 * `/insumos`: the owner's company, the filter of the address (`?filtro=`) and
 * the material whose drawer is open (`?insumo=`).
 */
export function MaterialsPage() {
  const member = useMember();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { history } = useRouter();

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

  // Going back takes a moment, and a second Escape in it would leave the page.
  const closedAt = useRef<HistoryLocation>(null);
  const closeMaterial = () => {
    if (closedAt.current === history.location) {
      return;
    }
    closedAt.current = history.location;
    if (history.location.state.openedFromList) {
      history.back();
      return;
    }
    // A direct link: the entry before it may be another site.
    void navigate({
      search: (previous) => searchForMaterial(previous, null),
      replace: true,
      resetScroll: false,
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
      openMaterialId={search.insumo ?? null}
      onCloseMaterial={closeMaterial}
    />
  );
}
