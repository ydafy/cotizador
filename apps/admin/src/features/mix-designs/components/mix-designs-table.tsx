import { formatDecimalText } from '@cotizador/costs/amounts';
import type { MixDesignListItem } from '@cotizador/costs/mix-design-rows';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

/** Where the focus returns when the detail closes. */
export const mixDesignLinkId = (mixDesignId: string) =>
  `mix-design-${mixDesignId}`;

/**
 * The mix designs in the given order, one per row, with their numbers in
 * columns to compare. The name is a link that covers the row. No cost (S9).
 */
export function MixDesignsTable({
  items,
  caption,
}: {
  items: readonly MixDesignListItem[];
  /** Names the table for a screen reader. */
  caption: string;
}) {
  const { t } = useTranslation();
  const withUnit = (fact: 'strength' | 'slump' | 'maxAggregateSize'): string =>
    t('mixDesigns.table.withUnit', {
      name: t(`mixDesigns.facts.${fact}`),
      unit: t(`costs.mixDesigns.units.${fact}Unit`),
    });
  return (
    <div className="sillar home-panel">
      <table className="mix-table mix-table--links">
        <caption className="mix-table__caption">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t('mixDesigns.table.name')}</th>
            <th scope="col" className="mix-table__number">
              {withUnit('strength')}
            </th>
            <th scope="col" className="mix-table__number">
              {withUnit('slump')}
            </th>
            <th scope="col" className="mix-table__number">
              {withUnit('maxAggregateSize')}
            </th>
            <th scope="col" className="mix-table__number">
              {t('mixDesigns.table.materials')}
            </th>
            <th scope="col" className="mix-table__notices">
              {t('mixDesigns.table.notices')}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ mix, lineCount, missingPrices }) => (
            <tr key={mix.id}>
              <th scope="row">
                <Link
                  id={mixDesignLinkId(mix.id)}
                  className="home-link"
                  to="/mezclas/$id"
                  params={{ id: mix.id }}
                  state={{ openedFromPage: true }}
                >
                  {mix.name}
                </Link>
              </th>
              <td className="mix-table__number mix-table__number--main">
                {formatDecimalText(mix.strengthKgCm2)}
              </td>
              <td className="mix-table__number">
                {formatDecimalText(mix.slumpCm)}
              </td>
              <td className="mix-table__number">
                {formatDecimalText(mix.maxAggregateSizeMm)}
              </td>
              <td className="mix-table__number">{lineCount}</td>
              <td className="mix-table__notices">
                {missingPrices > 0 ? (
                  <span className="mix-table__warning">
                    <Icon name="warn" />
                    {missingPrices === 1
                      ? t('mixDesigns.table.missingPricesOne')
                      : t('mixDesigns.table.missingPricesMany', {
                          count: missingPrices,
                        })}
                  </span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
