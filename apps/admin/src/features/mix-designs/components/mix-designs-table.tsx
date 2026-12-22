import { formatDecimalText } from '@cotizador/costs/amounts';
import {
  mixDesignStrengthGroups,
  type MixDesignListItem,
} from '@cotizador/costs/mix-design-rows';
import { Link } from '@tanstack/react-router';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

/** Where the focus returns when the detail closes. */
export const mixDesignLinkId = (mixDesignId: string) =>
  `mix-design-${mixDesignId}`;

/**
 * The mix designs in the order of `mixDesignsByStrength`, one per row, with
 * each f'c once beside the rows of its group
 * (design/admin-desktop/12-mezclas-por-resistencia.html, frames 5 and 6). The
 * name is a link that covers its row, and its description is the f'c: a screen
 * reader that goes from link to link never enters the cell that holds it.
 * No cost (S9).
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
  const id = useId();
  const headId = `${id}-strength`;
  return (
    <div className="sillar mix-strength-panel">
      <table className="mix-table mix-table--strength">
        <caption className="visually-hidden">{caption}</caption>
        <TableHead strengthId={headId} />
        {mixDesignStrengthGroups(items).map((group) => {
          const blockId = `${headId}-${group.strengthKgCm2}`;
          return (
            <tbody key={group.strengthKgCm2}>
              {group.items.map(({ mix, lineCount, missingPrices }, index) => (
                <tr key={mix.id}>
                  {index === 0 ? (
                    <th
                      scope="rowgroup"
                      rowSpan={group.items.length}
                      className="mix-table__strength"
                    >
                      <StrengthBlock id={blockId}>
                        <span className="mix-strength__value">
                          {formatDecimalText(group.strengthKgCm2)}
                        </span>{' '}
                        <span className="mix-strength__unit">
                          {t('costs.mixDesigns.units.strengthUnit')}
                        </span>
                      </StrengthBlock>
                    </th>
                  ) : null}
                  <th scope="row">
                    <Link
                      id={mixDesignLinkId(mix.id)}
                      className="cover-link"
                      to="/mezclas/$id"
                      params={{ id: mix.id }}
                      state={{ openedFromPage: true }}
                      aria-describedby={`${headId} ${blockId}`}
                    >
                      {mix.name}
                    </Link>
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
                  </th>
                  <td className="mix-table__number">
                    {formatDecimalText(mix.slumpCm)}{' '}
                    <span className="mix-table__unit">
                      {t('costs.mixDesigns.units.slumpUnit')}
                    </span>
                  </td>
                  <td className="mix-table__number">
                    {formatDecimalText(mix.maxAggregateSizeMm)}{' '}
                    <span className="mix-table__unit">
                      {t('costs.mixDesigns.units.maxAggregateSizeUnit')}
                    </span>
                  </td>
                  <td className="mix-table__number mix-table__last">
                    {lineCount}
                    <Icon name="chev" />
                  </td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function StrengthBlock({
  id,
  children,
}: {
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div id={id} className="sillar mix-strength">
      {children}
    </div>
  );
}

function TableHead({ strengthId }: { strengthId?: string }) {
  const { t } = useTranslation();
  return (
    <thead>
      <tr>
        <th scope="col" id={strengthId}>
          {t('mixDesigns.facts.strength')}
        </th>
        <th scope="col">{t('mixDesigns.table.name')}</th>
        <th scope="col" className="mix-table__number">
          {t('mixDesigns.facts.slump')}
        </th>
        <th scope="col" className="mix-table__number">
          {t('mixDesigns.facts.maxAggregateSize')}
        </th>
        <th scope="col" className="mix-table__number mix-table__last">
          {t('mixDesigns.table.materials')}
        </th>
      </tr>
    </thead>
  );
}

function SkeletonLine({ length }: { length: 'long' | 'medium' }) {
  return <div className={`skeleton-line skeleton-line--${length}`} />;
}

const SKELETON_GROUPS = [['a'], ['b', 'c'], ['d', 'e', 'f']] as const;
const SKELETON_NUMBERS = ['slump', 'size', 'lines'] as const;

/** The shape of the table until the first answer, still and hidden from a screen reader. */
export function MixDesignsTableSkeleton() {
  return (
    <div className="sillar mix-strength-panel" aria-hidden="true">
      <table className="mix-table mix-table--strength">
        <TableHead />
        {SKELETON_GROUPS.map((group) => (
          <tbody key={group[0]}>
            {group.map((row, index) => (
              <tr key={row}>
                {index === 0 ? (
                  <th
                    scope="rowgroup"
                    rowSpan={group.length}
                    className="mix-table__strength"
                  >
                    <StrengthBlock />
                  </th>
                ) : null}
                <th scope="row">
                  <SkeletonLine length={index % 2 === 0 ? 'long' : 'medium'} />
                </th>
                {SKELETON_NUMBERS.map((cell) => (
                  <td
                    key={cell}
                    className={
                      cell === 'lines'
                        ? 'mix-table__number mix-table__last'
                        : 'mix-table__number'
                    }
                  >
                    <SkeletonLine length="medium" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
