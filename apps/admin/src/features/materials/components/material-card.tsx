import { formatCents } from '@cotizador/costs/amounts';
import type { MaterialOverview } from '@cotizador/costs/material-overview';
import { drawsLine } from '@cotizador/costs/price-trend';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { useMaterialLabels } from '@/shared/materials/use-material-labels';
import { searchForMaterial } from '../logic/material-filter';
import { PriceTrendLine } from '@/shared/materials/price-trend-line';

/** Where the focus returns when the material's drawer closes. */
export const materialLinkId = (materialId: string) => `material-${materialId}`;

/**
 * One material of the grid: its kind, its current price before IVA, the trend
 * and how old the price is. Its name is a link that covers the card and opens
 * the drawer with the history (S3).
 */
export function MaterialCard({
  overview,
  span,
  today,
}: {
  overview: MaterialOverview;
  span: { from: string; to: string } | null;
  today: string;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  const { material, current, scheduled, trend, needsReview } = overview;
  const scheduledText =
    scheduled &&
    (trend?.scheduled
      ? labels.scheduled(scheduled)
      : labels.scheduledWithUnit(scheduled));
  const scheduledLine = scheduledText ? (
    <p className="material-card__note">
      <Icon name="cal" />
      {scheduledText}
    </p>
  ) : null;

  return (
    <li className="sillar material-card">
      <div className="material-card__head">
        <div className="material-card__heading">
          <h2 className="material-card__name">
            <Link
              id={materialLinkId(material.id)}
              className="material-card__link"
              to="/insumos"
              search={(search) => searchForMaterial(search, material.id)}
              state={{ openedFromPage: true }}
              // The grid stays where it is behind the drawer.
              resetScroll={false}
              activeProps={{ 'aria-current': true }}
            >
              {material.name}
            </Link>
          </h2>
          <span className="pill pill--outline">
            {t(`costs.materials.kinds.${material.kind}`)}
          </span>
        </div>
        <Icon name="chev" />
      </div>
      {current && trend ? (
        <>
          <p className="material-card__price">
            <span className="material-card__amount">
              {formatCents(current.priceBeforeIvaCents)}
            </span>
            <span className="material-card__caption">
              {labels.perUnit(current)}
            </span>
          </p>
          {span && drawsLine(trend) ? (
            <PriceTrendLine trend={trend} span={span} today={today} />
          ) : (
            <p className="trend-single">
              {trend.startsAtUnitChange
                ? t('materials.trend.unitChanged')
                : t('materials.trend.single')}
            </p>
          )}
          <div className="material-card__foot">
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
            {scheduledLine}
          </div>
        </>
      ) : (
        <>
          <p className="material-card__status">
            <span className="pill pill--warning">
              <Icon name="warn" />
              {t('costs.materials.noPrice')}
            </span>
          </p>
          {scheduledLine ?? (
            <p className="material-card__caption">
              {t('materials.card.noHistory')}
            </p>
          )}
        </>
      )}
    </li>
  );
}
