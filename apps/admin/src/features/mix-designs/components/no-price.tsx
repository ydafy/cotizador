import type { MixMaterial } from '@cotizador/costs/mix-design-rows';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';
import { LinkButton } from '@/shared/ui/link-button';

/** **Agregar precio** of a line, which takes the focus when its form closes. */
export const addPriceId = (materialId: string) => `add-price-${materialId}`;

/** A material of a recipe with no price today, and the way to its form. */
export function NoPrice({
  material,
  disabled = false,
  onAddPrice,
}: {
  material: Pick<MixMaterial, 'id' | 'name'>;
  disabled?: boolean;
  onAddPrice: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="mix-table__no-price">
      <span className="pill pill--warning">
        <Icon name="warn" />
        {t('costs.mixDesigns.noPrice')}
      </span>
      <LinkButton
        id={addPriceId(material.id)}
        aria-label={t('mixDesigns.detail.addPriceFor', { name: material.name })}
        disabled={disabled}
        onClick={() => {
          onAddPrice(material.id);
        }}
      >
        {t('mixDesigns.detail.addPrice')}
      </LinkButton>
    </div>
  );
}
