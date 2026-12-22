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

/** The search params of `/mezclas/nueva`. */
export interface NewMixDesignSearch extends MixDesignSearch {
  /** The mix design that it copies. */
  copia?: string | undefined;
}

export const newMixDesignSearch = (
  search: Record<string, unknown>,
): NewMixDesignSearch => ({
  ...mixDesignSearch(search),
  copia: uuidOrNull(search.copia) ?? undefined,
});

/** The page of a mix design that is open: its detail or its editor. */
export type MixPage = {
  /** The material whose new price form is open over it. */
  priceOf: string | null;
} &
  /** The id is null when the address has none. */
  (
    | { kind: 'detail'; id: string | null }
    | { kind: 'edit'; id: string | null }
    | {
        kind: 'new';
        /** The mix design it starts from, or null for an empty one. */
        copyOf: string | null;
      }
  );

/** The same for one page whether its price form is open or not. Null is the list. */
export const mixPageKey = (page: MixPage | null): string =>
  page === null
    ? 'list'
    : `${page.kind} ${(page.kind === 'new' ? page.copyOf : page.id) ?? ''}`;

interface Address {
  pathname: string;
  search: object;
}

const editorOf = ({ pathname, search }: Address): string =>
  `${pathname.replace(/\/$/, '')} ${newMixDesignSearch({ ...search }).copia ?? ''}`;

/** Whether two addresses show the same editor: only its price form may open or close. */
export const sameEditor = (current: Address, next: Address): boolean =>
  editorOf(current) === editorOf(next);
