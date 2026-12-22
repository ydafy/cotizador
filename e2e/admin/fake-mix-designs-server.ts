import type { Page, Route } from '@playwright/test';

import {
  CORS,
  fakeMaterialId,
  SUPABASE_URL,
  type FakeMaterial,
} from './fake-owner-session';

export interface FakeMixDesign {
  name: string;
  strength: string;
  slump: string;
  size: string;
  archived?: boolean;
  /** The quantity per m³ of each material, by its name. */
  lines: Readonly<Record<string, string>>;
}

const wanted = (route: Route, column: string) =>
  new URL(route.request().url()).searchParams.get(column);

/**
 * What happens to an archive or a restore: saved and answered; saved with its
 * answer lost; lost on its way; refused; or held until `release`, then saved
 * and answered.
 */
type UpdateFate = 'answer' | 'loseAnswer' | 'lose' | 'refuse' | 'hold';

const id = (group: string, index: number) =>
  `00000000-0000-4000-8000-${group}${String(index).padStart(8, '0')}`;
/** The id of the mix design at `index` of the list given to fakeMixDesignsServer. */
export const fakeMixDesignId = (index: number) => id('f000', index);
const ARCHIVED_AT = '2026-12-18T15:00:00+00:00';

/**
 * The mix designs of a company and their lines in memory, behind the Data
 * API: the reads, with the filters the panel sends, and the update that
 * archives or restores one. `materials` is the list given to the fake of the
 * materials.
 */
export const fakeMixDesignsServer = async (
  page: Page,
  mixes: readonly FakeMixDesign[],
  materials: readonly FakeMaterial[],
) => {
  const rows = mixes.map((mix, index) => ({
    id: fakeMixDesignId(index),
    name: mix.name,
    strength_kg_cm2: mix.strength,
    slump_cm: mix.slump,
    max_aggregate_size_mm: mix.size,
    archived_at: mix.archived ? ARCHIVED_AT : null,
  }));
  const lines = mixes.flatMap((mix, index) =>
    Object.entries(mix.lines).map(([name, quantity], line) => ({
      id: id('a000', index * 100 + line),
      mix_design_id: fakeMixDesignId(index),
      material_id: fakeMaterialId(
        materials.findIndex((material) => material.name === name),
      ),
      quantity_per_m3: quantity,
    })),
  );
  /** Whether each update that reached the network archives, in order. */
  const updates: { id: string; archives: boolean }[] = [];
  const held: (() => Promise<void>)[] = [];
  const state = { fate: 'answer' as UpdateFate, readsFail: false, reads: 0 };

  const update = (route: Route) => {
    const body: Record<string, unknown> = route.request().postDataJSON();
    const own = rows.filter((row) => wanted(route, 'id') === `eq.${row.id}`);
    updates.push({
      id: own[0]?.id ?? '',
      archives: body.archived_at !== null,
    });
    const { fate } = state;
    if (fate === 'lose') {
      return route.abort('internetdisconnected');
    }
    if (fate === 'refuse') {
      return route.fulfill({
        status: 403,
        json: { code: '42501', message: 'permission denied' },
        headers: CORS,
      });
    }
    const finish = () => {
      for (const row of own) {
        row.archived_at = body.archived_at === null ? null : ARCHIVED_AT;
      }
      return fate === 'loseAnswer'
        ? route.abort('connectionreset')
        : route.fulfill({ json: own, headers: CORS });
    };
    if (fate === 'hold') {
      held.push(finish);
      return undefined;
    }
    return finish();
  };

  const serve = (list: (route: Route) => object[]) => (route: Route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (method === 'PATCH') {
      return update(route);
    }
    state.reads += 1;
    return state.readsFail
      ? route.abort('internetdisconnected')
      : route.fulfill({ json: list(route), headers: CORS });
  };
  await page.route(
    `${SUPABASE_URL}/rest/v1/mix_designs?*`,
    serve((route) =>
      rows.filter(
        (row) =>
          (wanted(route, 'archived_at') !== 'is.null' ||
            row.archived_at === null) &&
          [null, `eq.${row.id}`].includes(wanted(route, 'id')),
      ),
    ),
  );
  await page.route(
    `${SUPABASE_URL}/rest/v1/mix_design_lines?*`,
    serve((route) =>
      lines.filter((line) =>
        [null, `eq.${line.mix_design_id}`].includes(
          wanted(route, 'mix_design_id'),
        ),
      ),
    ),
  );

  return {
    updates,
    state,
    held,
    release: () => Promise.all(held.splice(0).map((finish) => finish())),
  };
};
