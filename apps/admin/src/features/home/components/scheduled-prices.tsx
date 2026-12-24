import { formatCents } from '@cotizador/costs/amounts';
import { useTranslation } from 'react-i18next';

import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import { Icon } from '@/shared/ui/icon';

import type { MaterialPriceStep } from '../logic/home-summary';
import { ChangeNote } from './change-note';
import { MaterialRow } from './material-row';

/** "Próximos precios programados": what will change and when, soonest first. */
export function ScheduledPrices({
  steps,
  today,
}: {
  steps: readonly MaterialPriceStep[];
  today: string;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  return (
    <section
      className="page-group page-group--wide"
      aria-labelledby="home-scheduled"
    >
      <h2 id="home-scheduled" className="page-group__title">
        {t('home.scheduled.title')}{' '}
        <span className="page-caption">
          {steps.length === 1
            ? t('home.scheduled.countOne')
            : t('home.scheduled.countMany', { count: steps.length })}
        </span>
      </h2>
      <div className="sillar row-card">
        {/* oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Safari drops the role with `list-style: none` */}
        <ul className="home-list" role="list">
          {steps.map(({ material, price }) => (
            <MaterialRow
              key={price.id}
              linkId={`home-scheduled-${price.id}`}
              material={material}
              amount={
                <>
                  <p className="home-row__price">
                    {formatCents(price.priceBeforeIvaCents)}
                  </p>
                  <p className="page-caption">{labels.perUnit(price)}</p>
                  <ChangeNote change={price.change} />
                </>
              }
              detail={
                <>
                  <span className="pill pill--outline">
                    <Icon name="cal" />
                    {t('costs.materials.status.scheduled')}
                  </span>
                  <p className="home-row__date">
                    {t('home.scheduled.since', {
                      date: labels.date(price.validFrom),
                    })}
                  </p>
                  <p className="page-caption">
                    {labels.startsIn(price, today)}
                  </p>
                </>
              }
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
