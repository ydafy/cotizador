import { z } from 'zod';

/** Activas or Archivadas (odd/tasks/admin-mix-designs.md, S8). */
export type MixFilter = 'active' | 'archived';

/** The search params of `/mezclas`. The panel's URLs are in Spanish. */
export interface MixDesignsSearch {
  /** Activas has no param. */
  ver?: 'archivadas' | undefined;
}

/** The filter of a page address. A value it does not know is Activas. */
export const mixFilterFromSearch = (search: { ver?: unknown }): MixFilter =>
  search.ver === 'archivadas' ? 'archived' : 'active';

export const searchForMixFilter = (filter: MixFilter): MixDesignsSearch => ({
  // An explicit undefined replaces an unknown value of the address: the router
  // merges this over what it read.
  ver: filter === 'archived' ? 'archivadas' : undefined,
});

/** Validates the route's search params (src/app/router.ts). */
export const mixDesignsSearch = (
  search: Record<string, unknown>,
): MixDesignsSearch => searchForMixFilter(mixFilterFromSearch(search));

/** The filter to show: with nothing archived there is no Archivadas. */
export const shownMixFilter = (
  filter: MixFilter,
  archivedCount: number,
): MixFilter => (archivedCount > 0 ? filter : 'active');

const uuid = z.uuid();

const uuidOrNull = (value: unknown): string | null => {
  const parsed = uuid.safeParse(value);
  // As the database writes it.
  return parsed.success ? parsed.data.toLowerCase() : null;
};

/** The id in `/mezclas/$id`, or null: an address may carry anything. */
export const mixDesignIdFromParam = (id: string): string | null =>
  uuidOrNull(id);

/** The search params of `/mezclas/$id`. */
export interface MixDesignSearch {
  /** The material whose new price form is open over the page. */
  precio?: string | undefined;
}

export const mixDesignSearch = (
  search: Record<string, unknown>,
): MixDesignSearch => ({
  precio: uuidOrNull(search.precio) ?? undefined,
});
