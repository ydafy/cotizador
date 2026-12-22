import type { Material } from '@cotizador/costs/material-rows';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { MaterialLink } from './material-link';

/** One material in a list of Inicio. Its name is a link that covers the row. */
export function MaterialRow({
  material,
  amount,
  detail,
}: {
  material: Material;
  /** The middle column. */
  amount: ReactNode;
  /** The last column. */
  detail: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <li className="home-row">
      <div className="home-row__cell">
        <h3 className="material-card__name">
          <MaterialLink material={material} className="cover-link" />
        </h3>
        <p className="page-caption">
          {t(`costs.materials.kinds.${material.kind}`)}
        </p>
      </div>
      <div className="home-row__cell">{amount}</div>
      <div className="home-row__cell">{detail}</div>
      <Icon name="chev" />
    </li>
  );
}
