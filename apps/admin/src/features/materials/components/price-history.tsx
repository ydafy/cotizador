import type { PriceStatus } from '@cotizador/costs/dated-prices';
import type {
  PriceTimeline,
  TimelinePrice,
  TimelineYear,
} from '@cotizador/costs/price-timeline';
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Icon, type IconName } from '@/shared/ui/icon';

import { useMaterialLabels } from '@/shared/materials/use-material-labels';

const STATUS_ICONS = {
  scheduled: 'cal',
  current: 'check',
  previous: 'hist',
} as const satisfies Record<PriceStatus, IconName>;

const STATUS_CLASSES = {
  scheduled: 'pill pill--outline',
  current: 'pill pill--inverse',
  previous: 'price-step__status',
} as const satisfies Record<PriceStatus, string>;

/**
 * The history as a timeline, newest first (05-a, frames 2, 2b and 2c). The
 * older years of a long one open in place, in the drawer's own scroll. There
 * is no edit or delete: a change is a new price (ADR 0004).
 */
export function PriceHistory({
  timeline: { latest, openYears, olderYears, olderCount },
  today,
}: {
  timeline: PriceTimeline;
  today: string;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const olderId = useId();
  const firstOlderYear = useRef<HTMLHeadingElement>(null);
  // Reading goes on from the newest of the years that appeared, with some of
  // its prices in sight. Collapsing leaves the focus on the button after them.
  useEffect(() => {
    if (expanded) {
      firstOlderYear.current?.focus({ preventScroll: true });
      firstOlderYear.current?.scrollIntoView({ block: 'center' });
    }
  }, [expanded]);

  return (
    <section className="price-history" aria-labelledby="price-history-title">
      <h3 id="price-history-title" className="price-history__title">
        {t('materials.detail.history')}
      </h3>
      {latest.length > 0 ? (
        <PriceSteps prices={latest} today={today} />
      ) : openYears.length === 0 ? (
        <p className="page__text">{t('materials.detail.historyEmpty')}</p>
      ) : null}
      {openYears.map((group) => (
        <PriceYear key={group.year} group={group} today={today} />
      ))}
      {olderYears.length > 0 ? (
        <>
          <div id={olderId} className="price-history__years" hidden={!expanded}>
            {olderYears.map((group, index) => (
              <PriceYear
                key={group.year}
                group={group}
                today={today}
                titleRef={index === 0 ? firstOlderYear : undefined}
              />
            ))}
          </div>
          <Button
            block
            aria-expanded={expanded}
            aria-controls={olderId}
            onClick={() => {
              setExpanded(!expanded);
            }}
          >
            {expanded
              ? t('materials.detail.showLess')
              : olderCount === 1
                ? t('materials.detail.showOlderOne')
                : t('materials.detail.showOlderMany', { count: olderCount })}
            <Icon name={expanded ? 'chevUp' : 'chevDown'} />
          </Button>
        </>
      ) : null}
      <p className="price-history__note">
        <Icon name="info" />
        {t('materials.detail.historyNote')}
      </p>
    </section>
  );
}

function PriceYear({
  group: { year, prices },
  today,
  titleRef,
}: {
  group: TimelineYear;
  today: string;
  titleRef?: Ref<HTMLHeadingElement> | undefined;
}) {
  const { t } = useTranslation();
  const titleId = `price-history-${year}`;
  return (
    <section className="price-history__year" aria-labelledby={titleId}>
      <h4
        ref={titleRef}
        id={titleId}
        className="price-history__year-title"
        tabIndex={titleRef ? -1 : undefined}
      >
        {prices.length === 1
          ? t('materials.detail.yearOne', { year })
          : t('materials.detail.yearMany', { year, count: prices.length })}
      </h4>
      <PriceSteps prices={prices} today={today} />
    </section>
  );
}

function PriceSteps({
  prices,
  today,
}: {
  prices: readonly TimelinePrice[];
  today: string;
}) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Safari drops the role with `list-style: none`
    <ol className="price-steps" role="list">
      {prices.map((price) => (
        <PriceStep key={price.id} price={price} today={today} />
      ))}
    </ol>
  );
}

function PriceStep({ price, today }: { price: TimelinePrice; today: string }) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  const { status, change } = price;
  const difference = change.kind === 'changed' ? change.differenceCents : 0;
  return (
    <li className={`price-step price-step--${status}`}>
      <span className="sillar price-step__marker" aria-hidden="true">
        <Icon name={STATUS_ICONS[status]} />
      </span>
      <div
        className={
          status === 'current'
            ? 'sillar price-step__content'
            : 'price-step__content'
        }
      >
        <div className="price-step__line">
          <span className="price-step__date">
            {labels.date(price.validFrom)}
          </span>
          <span className={STATUS_CLASSES[status]}>
            <Icon name={STATUS_ICONS[status]} />
            {t(`costs.materials.status.${status}`)}
          </span>
        </div>
        <div className="price-step__line">
          <span className="price-step__amount">
            {labels.historyPrice(price)}
          </span>
          {change.kind === 'first' ? (
            <span className="price-step__caption">{labels.change(change)}</span>
          ) : (
            <span className="price-step__change">
              {difference === 0 ? null : (
                <Icon name={difference > 0 ? 'up' : 'down'} />
              )}
              {labels.change(change)}
            </span>
          )}
        </div>
        {status === 'scheduled' ? (
          <p className="price-step__caption">{labels.startsIn(price, today)}</p>
        ) : null}
      </div>
    </li>
  );
}
