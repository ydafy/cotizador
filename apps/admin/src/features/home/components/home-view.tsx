import type { MaterialErrorKey } from '@cotizador/costs/material-error';
import { materialOverviews } from '@cotizador/costs/material-overview';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import { trendSpan } from '@cotizador/costs/price-trend';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { LiveRead } from '@/shared/use-live-read';

import {
  failedParts,
  firstName,
  hasFailed,
  materialsToAttend,
  priceSteps,
} from '../logic/home-summary';
import { AttentionList } from './attention-list';
import { HomeFailures, HOME_TITLE_ID } from './home-failures';
import { HomeSkeleton } from './home-skeleton';
import { HomeStart } from './home-start';
import { LatestChange } from './latest-change';
import { MixDesignsFigure, PlantFigures } from './plant-figures';
import { ScheduledPrices } from './scheduled-prices';

export interface HomeReads {
  materials: LiveRead<
    { materials: Material[]; prices: MaterialPrice[] },
    MaterialErrorKey
  >;
  /** How many mix designs are in use. */
  mixDesigns: LiveRead<{ count: number }, MixDesignErrorKey>;
}

/**
 * Inicio in each state (design/admin-desktop/07-inicio.html, frames 1 and 3
 * to 6), with "Necesita tu atención" in the place of the setup card of
 * frame 2 (odd/tasks/admin-costs-screens.md, S9). A part whose read failed
 * is left out and its notice says so; one that loads again says only that.
 */
export function HomeView({
  displayName,
  reads,
}: {
  displayName: string;
  reads: HomeReads;
}) {
  const { t } = useTranslation();
  const { materials, mixDesigns } = reads;
  const frame = (content: ReactNode, loading = false) => (
    <div className="home" aria-busy={(loading && !materials.data) || undefined}>
      <div className="home__head">
        <h1 id={HOME_TITLE_ID} className="page__title" tabIndex={-1}>
          {t('home.greeting', { name: firstName(displayName) })}
        </h1>
        {loading ? (
          <output className="page-caption">{t('home.loading')}</output>
        ) : null}
      </div>
      {content}
    </div>
  );

  const mixDesignsFigure = mixDesigns.data ? (
    <MixDesignsFigure count={mixDesigns.data.value.count} />
  ) : hasFailed(mixDesigns) ? null : (
    <MixDesignsFigure count={null} />
  );

  if (!materials.data) {
    // Nothing says yet whether the company has anything to sum up.
    return hasFailed(materials)
      ? frame(
          <>
            <HomeFailures
              reads={reads}
              parts={failedParts(materials, mixDesigns)}
            />
            {mixDesignsFigure ? (
              <PlantFigures>{mixDesignsFigure}</PlantFigures>
            ) : null}
          </>,
        )
      : frame(<HomeSkeleton />, true);
  }

  const { value } = materials.data;
  const { today } = materials;
  if (value.materials.length === 0) {
    return frame(
      <>
        {/* No figure to show, so only the materials' read matters. */}
        <HomeFailures
          reads={reads}
          parts={hasFailed(materials) ? ['materials'] : []}
        />
        <HomeStart />
      </>,
      refreshesAgain(materials),
    );
  }

  const overviews = materialOverviews(value.materials, value.prices, today);
  const attention = materialsToAttend(overviews);
  const { latest, scheduled } = priceSteps(
    value.materials,
    value.prices,
    today,
  );
  const latestOverview = overviews.find(
    ({ material }) => material.id === latest?.material.id,
  );
  return frame(
    <>
      <HomeFailures reads={reads} parts={failedParts(materials, mixDesigns)} />
      {attention.length > 0 ? (
        <AttentionList materials={attention} today={today} />
      ) : null}
      <PlantFigures overviews={overviews}>{mixDesignsFigure}</PlantFigures>
      {latest || scheduled.length > 0 ? (
        <div className="home-grid">
          {latest && latestOverview ? (
            <LatestChange
              step={latest}
              overview={latestOverview}
              // The span of Insumos, so the line is the one of its card there.
              span={trendSpan(
                overviews.flatMap(({ trend }) => (trend ? [trend] : [])),
                today,
              )}
              today={today}
            />
          ) : null}
          {scheduled.length > 0 ? (
            <ScheduledPrices steps={scheduled} today={today} />
          ) : null}
        </div>
      ) : null}
    </>,
    refreshesAgain(materials) || refreshesAgain(mixDesigns),
  );
}

/** A refresh that failed runs again: the page is not up to date yet. */
const refreshesAgain = ({ data, error, loading }: LiveRead<unknown, unknown>) =>
  data !== null && error !== null && loading;
