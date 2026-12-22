import type { Material } from '@cotizador/costs/material-rows';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MaterialDrawer } from '../components/material-drawer';
import { MaterialsView } from '../components/materials-view';
import { useMaterials } from '../hooks/use-materials';
import type { MaterialFilter, MaterialsPanel } from '../logic/material-filter';

/**
 * Insumos: every material of the company as a card, the drawer of the open
 * one with its history, and the forms of a new material and a new price
 * (odd/tasks/admin-costs-screens.md, S2, S3 and S7).
 */
export function MaterialsScreen({
  companyId,
  filter,
  onFilter,
  panel,
  onClosePanel,
  onCloseForm,
  onAddMaterial,
  onAddPrice,
  onMaterialSaved,
}: {
  companyId: string;
  filter: MaterialFilter;
  onFilter: (filter: MaterialFilter) => void;
  /** Null while no panel is open. */
  panel: MaterialsPanel | null;
  onClosePanel: () => void;
  onCloseForm: () => void;
  onAddMaterial: () => void;
  onAddPrice: () => void;
  onMaterialSaved: (material: Material) => void;
}) {
  const { t } = useTranslation();
  const { read, savePrice, saveMaterial, refreshIfUnsure } =
    useMaterials(companyId);
  // What was just saved, until the owner goes on to something else.
  const [confirmation, setConfirmation] = useState<{
    materialId: string;
    text: string;
  } | null>(null);
  if (panel === null && confirmation !== null) {
    setConfirmation(null);
  }

  const formOpen = panel !== null && panel.kind !== 'detail';
  useEffect(() => {
    if (!formOpen) {
      refreshIfUnsure();
    }
  }, [formOpen, refreshIfUnsure]);

  return (
    <>
      <MaterialsView
        read={read}
        filter={filter}
        onFilter={onFilter}
        onAddMaterial={onAddMaterial}
        panelOpen={panel !== null}
      />
      <MaterialDrawer
        read={read}
        panel={panel}
        confirmation={
          panel !== null &&
          panel.kind !== 'material' &&
          panel.materialId === confirmation?.materialId
            ? confirmation.text
            : null
        }
        onClose={onClosePanel}
        onCloseForm={onCloseForm}
        onAddPrice={() => {
          setConfirmation(null);
          onAddPrice();
        }}
        onSavePrice={savePrice}
        onPriceSaved={(_price, { id, name }) => {
          setConfirmation({
            materialId: id,
            text: t('materials.priceSaved', { name }),
          });
          onCloseForm();
        }}
        onSaveMaterial={saveMaterial}
        onMaterialSaved={(material) => {
          setConfirmation({
            materialId: material.id,
            text: t('materials.saved', { name: material.name }),
          });
          onMaterialSaved(material);
        }}
      />
    </>
  );
}
