import type { MaterialOverview } from '@cotizador/costs/material-overview';
import { REVIEW_AFTER_DAYS } from '@cotizador/costs/price-review';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { kindCounts, namesToShow } from '../logic/home-summary';
import { MaterialLink } from './material-link';

/**
 * "Tu planta": the figures of the materials, when their read worked, and
 * `children` after them.
 */
export function PlantFigures({
  overviews,
  children,
}: {
  overviews?: readonly MaterialOverview[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section className="page-group" aria-labelledby="home-plant">
      <h2 id="home-plant" className="page-group__title">
        {t('home.plant.title')}
      </h2>
      {/* oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Safari drops the role with `list-style: none` */}
      <ul className="home-grid" role="list">
        {overviews ? <MaterialFigures overviews={overviews} /> : null}
        {children}
      </ul>
    </section>
  );
}

function MaterialFigures({
  overviews,
}: {
  overviews: readonly MaterialOverview[];
}) {
  const { t } = useTranslation();
  const withoutPrice = overviews
    .filter(({ current }) => current === null)
    .map(({ material }) => material);
  const [onlyOne, ...others] = withoutPrice;
  const toReview = overviews.filter(({ needsReview }) => needsReview).length;
  const { names, more } = namesToShow(withoutPrice);
  const noPrice = t('costs.materials.noPrice');
  return (
    <>
      <Figure
        label={
          <Link className="cover-link" to="/insumos">
            {t('materials.title')}
          </Link>
        }
        value={overviews.length}
        opens
      >
        <p className="page-caption">
          {kindCounts(overviews)
            .map(({ kind, count }) =>
              t('home.plant.kind', {
                name: t(`materials.filters.${kind}`),
                count,
              }),
            )
            .join(' · ')}
        </p>
      </Figure>
      {onlyOne ? (
        <Figure
          label={
            others.length === 0 ? (
              <MaterialLink
                id="home-no-price"
                material={onlyOne}
                className="cover-link"
              >
                {noPrice}
              </MaterialLink>
            ) : (
              <ReviewLink>{noPrice}</ReviewLink>
            )
          }
          value={withoutPrice.length}
          opens
          warning
        >
          <p className="material-card__note material-card__note--review">
            <Icon name="warn" />
            {more > 0
              ? t('home.plant.namesMore', {
                  names: names.join(', '),
                  count: more,
                })
              : names.length === 2
                ? t('home.plant.namesTwo', {
                    first: names[0],
                    second: names[1],
                  })
                : names[0]}
          </p>
        </Figure>
      ) : (
        <Figure label={noPrice} value={0}>
          <p className="material-card__note">
            <Icon name="check" />
            {t('home.plant.allPriced')}
          </p>
        </Figure>
      )}
      {toReview > 0 ? (
        <Figure
          label={
            <>
              <Icon name="warn" />
              <ReviewLink>{t('materials.filters.review')}</ReviewLink>
            </>
          }
          value={toReview}
          opens
        >
          <p className="page-caption">
            {t('materials.filters.reviewHint', { days: REVIEW_AFTER_DAYS })}
          </p>
        </Figure>
      ) : (
        <Figure label={t('materials.filters.review')} value={0}>
          <p className="material-card__note">
            <Icon name="check" />
            {t('materials.filters.reviewEmpty')}
          </p>
        </Figure>
      )}
    </>
  );
}

/** Opens Insumos with "Para revisar" chosen. */
function ReviewLink({ children }: { children: string }) {
  return (
    <Link className="cover-link" to="/insumos" search={{ filtro: 'revisar' }}>
      {children}
    </Link>
  );
}

/**
 * How many mix designs are in use, or null while they load, with the way to
 * their list (odd/tasks/admin-mix-designs.md, S10).
 */
export function MixDesignsFigure({ count }: { count: number | null }) {
  const { t } = useTranslation();
  return (
    <Figure
      label={
        <Link className="cover-link" to="/mezclas">
          {t('home.plant.mixDesigns')}
        </Link>
      }
      value={count}
      opens
    >
      {count === null ? (
        <output className="page-caption">
          {t('home.plant.mixDesignsLoading')}
        </output>
      ) : (
        <p className="page-caption">{t('home.plant.mixDesignsCaption')}</p>
      )}
    </Figure>
  );
}

function Figure({
  label,
  value,
  opens = false,
  warning = false,
  children,
}: {
  label: ReactNode;
  /** Null while it is not known. */
  value: number | null;
  /** Its label is a link that covers the card. */
  opens?: boolean;
  warning?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={
        warning
          ? 'sillar home-figure home-figure--warning'
          : 'sillar home-figure'
      }
    >
      <div className="material-card__head">
        <h3 className="home-figure__label">{label}</h3>
        {opens ? <Icon name="chev" /> : null}
      </div>
      {value === null ? (
        <span className="skeleton-line skeleton-line--figure" />
      ) : (
        <p className="home-figure__value">{value}</p>
      )}
      <div className="material-card__foot">{children}</div>
    </li>
  );
}
