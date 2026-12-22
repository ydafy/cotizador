import { formatCents } from '@cotizador/costs/amounts';
import {
  materialOverviews,
  type MaterialOverview,
} from '@cotizador/costs/material-overview';
import { priceTimeline } from '@cotizador/costs/price-timeline';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Icon } from '@/shared/ui/icon';
import { Notice } from '@/shared/ui/notice';

import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import type { MaterialsRead } from './materials-view';
import { PriceHistory } from './price-history';
import { ReadFailureNotice } from './read-failure-notice';

/** **Agregar precio**, which takes the focus when its form closes. */
export const ADD_PRICE_ID = 'add-price';

/** What the drawer shows under its head, in each state of the page's read. */
export function MaterialDetail({
  read,
  materialId,
  focusOnRetry,
  onAddPrice,
}: {
  read: MaterialsRead;
  materialId: string;
  /** The id of the element that takes the focus when **Reintentar** works. */
  focusOnRetry: string;
  onAddPrice: () => void;
}) {
  const { t } = useTranslation();
  const { data, error, today } = read;
  if (!data) {
    return error ? (
      <ReadFailureNotice read={read} nextFocusId={focusOnRetry} role="alert" />
    ) : (
      <MaterialDetailSkeleton />
    );
  }

  const prices = data.value.prices.filter(
    (price) => price.materialId === materialId,
  );
  const [overview] = materialOverviews(
    data.value.materials.filter(({ id }) => id === materialId),
    prices,
    today,
  );
  if (!overview) {
    return <MaterialNotFound />;
  }
  return (
    <>
      <CurrentPrice overview={overview} today={today} />
      <div>
        <Button
          id={ADD_PRICE_ID}
          variant="primary"
          icon={<Icon name="plus" />}
          onClick={onAddPrice}
        >
          {t('materials.detail.addPrice')}
        </Button>
      </div>
      <PriceHistory timeline={priceTimeline(prices, today)} today={today} />
    </>
  );
}

/** The id of the address has no material: a wrong link. */
export function MaterialNotFound() {
  const { t } = useTranslation();
  return (
    <Notice
      tone="info"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- `output` cannot hold the paragraphs of a notice
      role="status"
      title={t('costs.materials.errors.notFound')}
    />
  );
}

function CurrentPrice({
  overview: { current, needsReview },
  today,
}: {
  overview: MaterialOverview;
  today: string;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  return (
    <section
      className="sillar material-current"
      aria-labelledby="material-current-title"
    >
      <h3 id="material-current-title" className="material-current__label">
        {t('materials.detail.currentPrice')}
      </h3>
      {current ? (
        <>
          <p className="material-current__amount">
            {formatCents(current.priceBeforeIvaCents)}
          </p>
          <p>{labels.since(current)}</p>
          <p
            className={
              needsReview
                ? 'material-card__note material-card__note--review'
                : 'material-card__note'
            }
          >
            <Icon name={needsReview ? 'warn' : 'clock'} />
            {labels.age(current, today, needsReview)}
          </p>
        </>
      ) : (
        <>
          <p className="pill pill--warning">
            <Icon name="warn" />
            {t('costs.materials.noPrice')}
          </p>
          <p>{t('materials.detail.noCurrentPrice')}</p>
        </>
      )}
    </section>
  );
}

/** Still and hidden from a screen reader: the head says that it is loading. */
function MaterialDetailSkeleton() {
  return (
    <>
      <div className="sillar material-current" aria-hidden="true">
        <span className="skeleton-line skeleton-line--medium" />
        <span className="skeleton-line skeleton-line--short" />
        <span className="skeleton-line skeleton-line--long" />
      </div>
      <div className="price-steps" aria-hidden="true">
        {['a', 'b', 'c'].map((step) => (
          <div key={step} className="price-step">
            <span className="sillar price-step__marker" />
            <div className="price-step__content material-card--loading">
              <span className="skeleton-line skeleton-line--medium" />
              <span className="skeleton-line skeleton-line--long" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
