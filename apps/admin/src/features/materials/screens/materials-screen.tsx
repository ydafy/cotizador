import { MaterialDrawer } from '../components/material-drawer';
import { MaterialsView } from '../components/materials-view';
import { useMaterials } from '../hooks/use-materials';
import type { MaterialFilter } from '../logic/material-filter';

/**
 * Insumos: every material of the company as a card, and the drawer of the open
 * one with its history (odd/tasks/admin-costs-screens.md, S2 and S3).
 */
export function MaterialsScreen({
  companyId,
  filter,
  onFilter,
  openMaterialId,
  onCloseMaterial,
}: {
  companyId: string;
  filter: MaterialFilter;
  onFilter: (filter: MaterialFilter) => void;
  /** Null while no drawer is open. */
  openMaterialId: string | null;
  onCloseMaterial: () => void;
}) {
  const read = useMaterials(companyId);
  return (
    <>
      <MaterialsView read={read} filter={filter} onFilter={onFilter} />
      <MaterialDrawer
        read={read}
        materialId={openMaterialId}
        onClose={onCloseMaterial}
      />
    </>
  );
}
