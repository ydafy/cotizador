import { formatCents } from '@cotizador/costs/amounts';
import type { MaterialOverview } from '@cotizador/costs/material-overview';
import { drawsLine } from '@cotizador/costs/price-trend';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { useMaterialLabels } from '../hooks/use-material-labels';
import { PriceTrendLine } from './price-trend-line';

/**
 * One material of the grid: its kind, its current price before IVA, the trend
 * and how old the price is. It opens nothing until the drawer exists (T3),
 * which turns the name into the link that covers the card.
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
        <h2 className="material-card__name">{material.name}</h2>
        <span className="pill pill--outline">
          {t(`costs.materials.kinds.${material.kind}`)}
        </span>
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
