import {
  mixDesignListItems,
  mixDesignsByStrength,
} from '@cotizador/costs/mix-design-rows';
import { Link } from '@tanstack/react-router';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';
import { OptionGroup } from '@/shared/ui/option-group';

import type { MixDesignsRead } from '../hooks/use-mix-designs';
import { shownMixFilter, type MixFilter } from '../logic/mix-design-address';
import { MixDesignsTable } from './mix-designs-table';
import { NoMaterials } from './no-materials';
import { ReadFailure } from './read-failure';

/** The page's heading, which takes the focus when what held it is gone. */
export const MIX_DESIGNS_TITLE_ID = 'mix-designs-title';
/** **Nueva mezcla**, in the head or in the empty list. */
export const NEW_MIX_DESIGN_ID = 'new-mix-design';

/**
 * Mezclas in each state (design/admin-desktop/09-mezclas-lista-y-detalle.html,
 * frames 1, 2 and 7 to 11). `keptScroll` holds how far down the owner was, so
 * coming back from a mix design finds the list where it was.
 */
export function MixDesignsView({
  read,
  filter,
  onFilter,
  keptScroll,
}: {
  read: MixDesignsRead;
  filter: MixFilter;
  onFilter: (filter: MixFilter) => void;
  keptScroll: RefObject<number>;
}) {
  const { t } = useTranslation();
  const { data, error, today } = read;
  const { active, archived } = data
    ? mixDesignListItems(
        mixDesignsByStrength(data.value.mixes),
        data.value.lines,
        data.value.materials,
        data.value.prices,
        today,
      )
    : { active: [], archived: [] };
  const chosen = shownMixFilter(filter, archived.length);

  // The address says what the page shows. It asks again only while they differ.
  const correction = data && chosen !== filter ? chosen : null;
  useEffect(() => {
    if (correction) {
      onFilter(correction);
    }
  }, [correction, onFilter]);

  const frame = (
    content: ReactNode,
    {
      caption,
      busy,
      action = <NewMixDesignLink />,
    }: { caption?: ReactNode; busy?: boolean; action?: ReactNode } = {},
  ) => (
    <ListFrame
      caption={caption}
      busy={busy}
      action={action}
      keptScroll={keptScroll}
    >
      {content}
    </ListFrame>
  );
  const failure = (
    <ReadFailure read={read} nextFocusId={MIX_DESIGNS_TITLE_ID} />
  );

  if (!data) {
    return error
      ? frame(failure)
      : frame(<ListSkeleton />, {
          busy: true,
          caption: (
            <output className="page-caption">{t('mixDesigns.loading')}</output>
          ),
        });
  }
  if (data.value.mixes.length === 0) {
    return frame(
      <>
        {failure}
        {data.value.materials.length === 0 ? <NoMaterials /> : <NoMixDesigns />}
      </>,
      // One button only, in the card.
      { action: null },
    );
  }

  const items = chosen === 'archived' ? archived : active;
  return frame(
    <>
      {failure}
      {archived.length > 0 ? (
        <OptionGroup
          label={t('mixDesigns.filters.label')}
          value={chosen}
          options={(['active', 'archived'] as const).map((side) => ({
            value: side,
            label: t('materials.filters.option', {
              name: t(`mixDesigns.filters.${side}`),
              count: side === 'archived' ? archived.length : active.length,
            }),
          }))}
          onChange={onFilter}
        />
      ) : null}
      {items.length === 0 ? (
        // Only Activas can be empty: Archivadas goes away with its last one.
        <p className="page__text">{t('mixDesigns.noActive')}</p>
      ) : (
        <MixDesignsTable
          items={items}
          caption={
            chosen === 'archived'
              ? t('mixDesigns.table.captionArchived')
              : t('mixDesigns.table.captionActive')
          }
        />
      )}
    </>,
    { caption: <Count filter={chosen} count={items.length} /> },
  );
}

/** "12 activas, de menor a mayor f'c", which the order needs from two on. */
function Count({ filter, count }: { filter: MixFilter; count: number }) {
  const { t } = useTranslation();
  const one =
    filter === 'archived'
      ? t('mixDesigns.archivedOne')
      : t('mixDesigns.activeOne');
  const many =
    filter === 'archived'
      ? t('mixDesigns.archivedMany', { count })
      : t('mixDesigns.activeMany', { count });
  return (
    <p className="page-caption">
      {count === 1
        ? one
        : count === 0
          ? many
          : t('mixDesigns.ordered', { count: many })}
    </p>
  );
}

/** The heading and the line under it, above each state. */
function ListFrame({
  caption,
  busy = false,
  action,
  keptScroll,
  children,
}: {
  caption?: ReactNode;
  busy?: boolean | undefined;
  action: ReactNode;
  keptScroll: RefObject<number>;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const page = useRef<HTMLDivElement>(null);
  // The shell's main area scrolls, not the window. A layout effect cleans up
  // before the list leaves it.
  useLayoutEffect(() => {
    const area = page.current?.closest('main');
    if (!area) {
      return undefined;
    }
    area.scrollTop = keptScroll.current;
    return () => {
      keptScroll.current = area.scrollTop;
    };
  }, [keptScroll]);
  return (
    <div ref={page} className="mix mix--list" aria-busy={busy || undefined}>
      <div className="mix__head">
        <div className="mix__heading">
          <h1 id={MIX_DESIGNS_TITLE_ID} className="page__title" tabIndex={-1}>
            {t('mixDesigns.title')}
          </h1>
          {caption}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function NewMixDesignLink() {
  const { t } = useTranslation();
  return (
    <Link
      id={NEW_MIX_DESIGN_ID}
      className="sillar button button--primary"
      to="/mezclas/nueva"
      state={{ openedFromPage: true }}
    >
      <Icon name="plus" />
      {t('mixDesigns.add')}
    </Link>
  );
}

/** Materials and no mix design yet (frame 7). */
function NoMixDesigns() {
  const { t } = useTranslation();
  return (
    <section
      className="sillar empty-card"
      aria-labelledby="mix-designs-empty-title"
    >
      <h2 id="mix-designs-empty-title" className="empty-card__title">
        {t('mixDesigns.empty.title')}
      </h2>
      <p className="page__text">{t('mixDesigns.empty.message')}</p>
      <p className="page-caption">{t('mixDesigns.empty.caption')}</p>
      <div>
        <NewMixDesignLink />
      </div>
    </section>
  );
}

const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
const SKELETON_CELLS = ['name', 'strength', 'slump', 'size', 'lines'] as const;

/** The shape of the table until the first answer, still and hidden from a screen reader. */
function ListSkeleton() {
  return (
    <div className="sillar row-card" aria-hidden="true">
      {SKELETON_ROWS.map((row, index) => (
        <div key={row} className="mix-skeleton-row">
          {SKELETON_CELLS.map((cell) => (
            <span
              key={cell}
              className={
                cell === 'name' && index % 2 === 0
                  ? 'skeleton-line skeleton-line--long'
                  : 'skeleton-line skeleton-line--medium'
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}
