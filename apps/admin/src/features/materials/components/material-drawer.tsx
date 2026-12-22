import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SidePanel } from '@/shared/ui/side-panel';

import { materialLinkId } from './material-card';
import { MaterialDetail } from './material-detail';
import { MATERIALS_TITLE_ID, type MaterialsRead } from './materials-view';

const TITLE_ID = 'material-drawer-title';

/**
 * The drawer of one material (05-a, frames 2, 2b and 2c). It shows what the
 * page already read, so it follows each new read and reads nothing itself.
 */
export function MaterialDrawer({
  read,
  materialId,
  onClose,
}: {
  read: MaterialsRead;
  /** Null while no drawer is open. */
  materialId: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // The last one opened: a drawer that closes keeps its content until it is
  // gone, and gives the focus back to its card.
  const [shownId, setShownId] = useState(materialId);
  if (materialId !== null && materialId !== shownId) {
    setShownId(materialId);
  }
  const material = read.data?.value.materials.find(({ id }) => id === shownId);
  const loading = !read.data && !read.error;

  return (
    <SidePanel
      open={materialId !== null}
      onClose={onClose}
      title={material?.name ?? t('materials.detail.title')}
      titleId={TITLE_ID}
      description={
        material
          ? t('materials.detail.mixesIn', {
              kind: t(`costs.materials.kinds.${material.kind}`),
              unit: t(`costs.materials.quantityUnits.${material.quantityUnit}`),
            })
          : loading
            ? t('materials.detail.loading')
            : undefined
      }
      closeLabel={t('materials.detail.close')}
      returnFocus={() =>
        // No card for it: the filter hides it, or it does not exist.
        document.getElementById(materialLinkId(shownId ?? '')) ??
        document.getElementById(MATERIALS_TITLE_ID)
      }
    >
      <MaterialDetail
        key={shownId}
        read={read}
        materialId={shownId ?? ''}
        focusOnRetry={TITLE_ID}
      />
    </SidePanel>
  );
}
