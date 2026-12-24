import { formatCents } from '@cotizador/costs/amounts';
import type { MaterialOverview } from '@cotizador/costs/material-overview';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import { Icon } from '@/shared/ui/icon';

import { MaterialRow } from './material-row';

/** Enough to act on, with "Tu planta" still in sight below. */
const SHOWN_ROWS = 5;

/** "Necesita tu atención" (S9): one row per material, in the order given. */
export function AttentionList({
  materials,
  today,
}: {
  materials: readonly MaterialOverview[];
  today: string;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  return (
    <section className="page-group" aria-labelledby="home-attention">
      <h2 id="home-attention" className="page-group__title">
        {t('home.attention.title')}
      </h2>
      <div className="sillar row-card">
        {/* oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Safari drops the role with `list-style: none` */}
        <ul className="home-list" role="list">
          {materials
            .slice(0, SHOWN_ROWS)
            .map(({ material, current, scheduled }) => (
              <MaterialRow
                key={material.id}
                linkId={`home-attention-${material.id}`}
                material={material}
                amount={
                  current ? (
                    <>
                      <p className="home-row__price">
                        {formatCents(current.priceBeforeIvaCents)}
                      </p>
                      <p className="page-caption">{labels.perUnit(current)}</p>
                    </>
                  ) : (
                    <span className="pill pill--warning">
                      <Icon name="warn" />
                      {t('costs.materials.noPrice')}
                    </span>
                  )
                }
                detail={
                  current ? (
                    <p className="material-card__note material-card__note--review">
                      <Icon name="warn" />
                      {labels.age(current, today, true)}
                    </p>
                  ) : (
                    <p className="page-caption">
                      {scheduled
                        ? labels.scheduledWithUnit(scheduled)
                        : t('materials.card.noHistory')}
                    </p>
                  )
                }
              />
            ))}
        </ul>
      </div>
      {materials.length > SHOWN_ROWS ? (
        <Link
          className="link-button"
          to="/insumos"
          search={{ filtro: 'revisar' }}
        >
          {t('home.attention.seeAll', { count: materials.length })}
        </Link>
      ) : null}
    </section>
  );
}
