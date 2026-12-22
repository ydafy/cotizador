import type { MaterialOverview } from '@cotizador/costs/material-overview';
import type { Material } from '@cotizador/costs/material-rows';

/** Todos, Para revisar, or one kind (S2). */
export type MaterialFilter = 'all' | 'review' | Material['kind'];

// The value of `?filtro=` for each filter but Todos, which has no param. The
// panel's URLs are in Spanish. The type asks for every kind.
const FILTER_SLUGS = {
  review: 'revisar',
  cement: 'cemento',
  aggregate: 'agregados',
  water: 'agua',
  admixture: 'aditivos',
  fiber: 'fibras',
  other: 'otros',
} as const satisfies Record<Exclude<MaterialFilter, 'all'>, string>;

type FilterSlug = (typeof FILTER_SLUGS)[keyof typeof FILTER_SLUGS];

/** The search params of `/insumos`. */
export interface MaterialsSearch {
  filtro?: FilterSlug | undefined;
  /** The id of the material whose drawer is open. It can be one that does not exist. */
  insumo?: string | undefined;
}

const FILTER_KEYS = [
  'review',
  'cement',
  'aggregate',
  'water',
  'admixture',
  'fiber',
  'other',
] as const satisfies readonly (keyof typeof FILTER_SLUGS)[];

/** The filter of a page address. A value it does not know is Todos. */
export const materialFilterFromSearch = (search: {
  filtro?: unknown;
}): MaterialFilter =>
  FILTER_KEYS.find((key) => FILTER_SLUGS[key] === search.filtro) ?? 'all';

/** Only the filter's param: spread it over the others of the address. */
export const searchForFilter = (
  filter: MaterialFilter,
): Pick<MaterialsSearch, 'filtro'> => ({
  // An explicit undefined replaces an unknown value of the address: the router
  // merges this over what it read.
  filtro: filter === 'all' ? undefined : FILTER_SLUGS[filter],
});

/** The address with the drawer of a material open, or with none (null). */
export const searchForMaterial = <Search extends object>(
  search: Search,
  materialId: string | null,
): Omit<Search, 'insumo'> & Pick<MaterialsSearch, 'insumo'> => ({
  ...search,
  insumo: materialId ?? undefined,
});

// A value that is no id stays as text: the drawer opens and says that the
// material is not there.
const materialIdFromSearch = (insumo: unknown): string | null => {
  if (insumo === undefined || insumo === '') {
    return null;
  }
  return typeof insumo === 'string' ? insumo : JSON.stringify(insumo);
};

/** Validates the route's search params (src/app/router.ts). */
export const materialsSearch = (
  search: Record<string, unknown>,
): MaterialsSearch =>
  searchForMaterial(
    searchForFilter(materialFilterFromSearch(search)),
    materialIdFromSearch(search.insumo),
  );

type Filterable = Pick<MaterialOverview, 'needsReview'> & {
  material: Pick<Material, 'kind'>;
};

export const filterMaterials = <Row extends Filterable>(
  rows: readonly Row[],
  filter: MaterialFilter,
): Row[] =>
  rows.filter(
    (row) =>
      filter === 'all' ||
      (filter === 'review' ? row.needsReview : row.material.kind === filter),
  );

export interface MaterialFilterOption {
  filter: MaterialFilter;
  count: number;
}

/** The chips with their counts: Todos and Para revisar always, a kind only with materials. */
export const materialFilterOptions = (
  rows: readonly Filterable[],
): MaterialFilterOption[] =>
  (['all', ...FILTER_KEYS] as const)
    .map((filter) => ({ filter, count: filterMaterials(rows, filter).length }))
    .filter(
      ({ filter, count }) =>
        filter === 'all' || filter === 'review' || count > 0,
    );

/** The filter to show: Todos when the one of the address has no chip. */
export const shownFilter = (
  filter: MaterialFilter,
  options: readonly MaterialFilterOption[],
): MaterialFilter =>
  options.some((option) => option.filter === filter) ? filter : 'all';
