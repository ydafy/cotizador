import { getRouteApi } from '@tanstack/react-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import {
  materialFilterFromSearch,
  searchForFilter,
} from '@/features/materials/logic/material-filter';
import { MaterialsScreen } from '@/features/materials/screens/materials-screen';

const route = getRouteApi('/_app/insumos');

/** `/insumos`: the owner's company and the filter of the address (`?filtro=`). */
export function MaterialsPage() {
  const member = useMember();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  if (!member) {
    return null;
  }
  return (
    <MaterialsScreen
      // Another company starts from nothing.
      key={member.companyId}
      companyId={member.companyId}
      filter={materialFilterFromSearch(search)}
      onFilter={(filter) => {
        // Replaced, not pushed: Back leaves the page, not one chip at a time.
        void navigate({ search: searchForFilter(filter), replace: true });
      }}
    />
  );
}
