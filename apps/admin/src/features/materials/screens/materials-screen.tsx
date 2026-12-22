import { MaterialsView } from '../components/materials-view';
import { useMaterials } from '../hooks/use-materials';
import type { MaterialFilter } from '../logic/material-filter';

/** Insumos: every material of the company as a card (odd/tasks/admin-costs-screens.md, S2). */
export function MaterialsScreen({
  companyId,
  filter,
  onFilter,
}: {
  companyId: string;
  filter: MaterialFilter;
  onFilter: (filter: MaterialFilter) => void;
}) {
  const read = useMaterials(companyId);
  return <MaterialsView read={read} filter={filter} onFilter={onFilter} />;
}
