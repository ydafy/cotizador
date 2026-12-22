import type { MaterialErrorKey } from '@cotizador/costs/material-error';
import { materialOverviews } from '@cotizador/costs/material-overview';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import { REVIEW_AFTER_DAYS } from '@cotizador/costs/price-review';
import { trendSpan } from '@cotizador/costs/price-trend';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Icon } from '@/shared/ui/icon';
import { OptionGroup } from '@/shared/ui/option-group';
import type { LiveRead } from '@/shared/use-live-read';

import {
  filterMaterials,
  materialFilterOptions,
  shownFilter,
  type MaterialFilter,
} from '../logic/material-filter';
import { MaterialCard } from './material-card';
import { MaterialsSkeleton } from './materials-skeleton';
import { ReadFailureNotice } from './read-failure-notice';

/** The page's heading, which takes the focus when what held it is gone. */
export const MATERIALS_TITLE_ID = 'materials-title';
/** **Agregar insumo**, in the head or in the empty list. */
export const ADD_MATERIAL_ID = 'add-material';

export type MaterialsRead = LiveRead<
  { materials: Material[]; prices: MaterialPrice[] },
  MaterialErrorKey
>;

/**
 * Insumos in each state: loading, the first failure, empty, and the grid with
 * its filters, also while a refresh fails (design/admin-desktop, 05-a frames
 * 1d and 1e, and 02 frames 5 and 6).
 */
export function MaterialsView({
  read,
  filter,
  onFilter,
  onAddMaterial,
  panelOpen,
}: {
  read: MaterialsRead;
  filter: MaterialFilter;
  onFilter: (filter: MaterialFilter) => void;
  onAddMaterial: () => void;
  /** The side panel is open over the page, and tells a failed refresh itself. */
  panelOpen: boolean;
}) {
  const { t } = useTranslation();
  const { data, error, today } = read;
  const overviews = data
    ? materialOverviews(data.value.materials, data.value.prices, today)
    : [];
  const options = materialFilterOptions(overviews);
  const chosen = shownFilter(filter, options);

  // The address says what the page shows, once the list says which kinds have
  // a chip. It asks again only while they differ.
  const correction = data && chosen !== filter ? chosen : null;
  useEffect(() => {
    if (correction) {
      onFilter(correction);
    }
  }, [correction, onFilter]);

  const addButton = (
    <Button
      id={ADD_MATERIAL_ID}
      variant="primary"
      icon={<Icon name="plus" />}
      onClick={onAddMaterial}
    >
      {t('materials.add')}
    </Button>
  );

  if (!data) {
    return error ? (
      <MaterialsFrame action={addButton}>
        <ReadFailureNotice
          read={read}
          nextFocusId={MATERIALS_TITLE_ID}
          role="alert"
        />
      </MaterialsFrame>
    ) : (
      <MaterialsFrame
        busy
        action={addButton}
        caption={
          <output className="materials__caption">
            {t('materials.loading')}
          </output>
        }
      >
        <MaterialsSkeleton />
      </MaterialsFrame>
    );
  }

  const { materials } = data.value;
  const staleNotice = panelOpen ? null : (
    <ReadFailureNotice
      read={read}
      nextFocusId={MATERIALS_TITLE_ID}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- `output` cannot hold the paragraphs of a notice
      role="status"
    />
  );

  if (materials.length === 0) {
    return (
      <MaterialsFrame>
        {staleNotice}
        <section
          className="sillar materials-empty"
          aria-labelledby="materials-empty-title"
        >
          <h2 id="materials-empty-title" className="materials-empty__title">
            {t('materials.empty.title')}
          </h2>
          <p className="page__text">{t('materials.empty.message')}</p>
          <p className="materials__caption">{t('materials.empty.caption')}</p>
          <div>{addButton}</div>
        </section>
      </MaterialsFrame>
    );
  }

  const shown = filterMaterials(overviews, chosen);
  // Every material, not only the shown ones, so a filter never redraws a line.
  const span = trendSpan(
    overviews.flatMap(({ trend }) => (trend ? [trend] : [])),
    today,
  );
  return (
    <MaterialsFrame
      action={addButton}
      caption={
        <p className="materials__caption">
          {materials.length === 1
            ? t('materials.countOne')
            : t('materials.countMany', { count: materials.length })}
        </p>
      }
    >
      {staleNotice}
      <OptionGroup
        label={t('materials.filters.label')}
        value={chosen}
        options={options.map((option) => ({
          value: option.filter,
          label: t('materials.filters.option', {
            name: t(`materials.filters.${option.filter}`),
            count: option.count,
          }),
          ...(option.filter === 'review' ? { icon: 'warn' as const } : {}),
        }))}
        onChange={onFilter}
      />
      {chosen === 'review' ? (
        <p className="materials__caption">
          {t('materials.filters.reviewHint', { days: REVIEW_AFTER_DAYS })}
        </p>
      ) : null}
      {shown.length === 0 ? (
        <p className="page__text">{t('materials.filters.reviewEmpty')}</p>
      ) : (
        <ul
          className="materials-grid"
          // oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Safari drops the role with `list-style: none`
          role="list"
          aria-label={t('materials.title')}
        >
          {shown.map((overview) => (
            <MaterialCard
              key={overview.material.id}
              overview={overview}
              span={span}
              today={today}
            />
          ))}
        </ul>
      )}
    </MaterialsFrame>
  );
}

/** The heading, the line under it and the page's action at its right, above each state. */
function MaterialsFrame({
  busy = false,
  caption,
  action,
  children,
}: {
  busy?: boolean;
  caption?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="materials" aria-busy={busy || undefined}>
      <div className="materials__head">
        <div className="materials__heading">
          <h1 id={MATERIALS_TITLE_ID} className="page__title" tabIndex={-1}>
            {t('materials.title')}
          </h1>
          {caption}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
