import { formatCents } from '@cotizador/costs/amounts';
import type { MaterialOverview } from '@cotizador/costs/material-overview';
import { drawsLine } from '@cotizador/costs/price-trend';
import { useTranslation } from 'react-i18next';

import { PriceTrendLine } from '@/shared/materials/price-trend-line';
import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import { Icon } from '@/shared/ui/icon';

import type { MaterialPriceStep } from '../logic/home-summary';
import { ChangeNote } from './change-note';
import { MaterialLink } from './material-link';

/** "Último cambio de precio": only the newest price in effect (S13 of the design). */
export function LatestChange({
  step: { material, price },
  overview: { trend, needsReview },
  span,
  today,
}: {
  step: MaterialPriceStep;
  overview: MaterialOverview;
  span: { from: string; to: string } | null;
  today: string;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  return (
    <section className="page-group" aria-labelledby="home-latest">
      <h2 id="home-latest" className="page-group__title">
        {t('home.latest.title')}
      </h2>
      <div className="sillar material-card">
        <div className="material-card__head">
          <div className="material-card__heading">
            <h3 className="material-card__name">
              <MaterialLink
                id={`home-latest-${material.id}`}
                material={material}
                className="material-card__link"
              />
            </h3>
            <span className="pill pill--outline">
              {t(`costs.materials.kinds.${material.kind}`)}
            </span>
          </div>
          <Icon name="chev" />
        </div>
        <p className="material-card__price">
          <span className="material-card__amount">
            {formatCents(price.priceBeforeIvaCents)}
          </span>
          <span className="material-card__caption">
            {t('materials.detail.since', {
              per: labels.perUnit(price),
              date: labels.date(price.validFrom),
            })}
          </span>
        </p>
        {trend && span && drawsLine(trend) ? (
          <PriceTrendLine trend={trend} span={span} today={today} />
        ) : null}
        <div className="material-card__foot">
          <p
            className={
              needsReview
                ? 'material-card__note material-card__note--review'
                : 'material-card__note'
            }
          >
            <Icon name={needsReview ? 'warn' : 'clock'} />
            {labels.age(price, today, needsReview)}
          </p>
          <ChangeNote change={price.change} />
        </div>
      </div>
    </section>
  );
}
