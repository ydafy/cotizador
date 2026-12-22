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
  /** The open form: a new price of `insumo`, or a new material. */
  nuevo?: 'precio' | 'insumo' | undefined;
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

type SearchWith<Search, Key extends keyof MaterialsSearch> = Omit<Search, Key> &
  Pick<MaterialsSearch, Key>;

/** The address with the drawer of a material open, or with none (null), and no form. */
export const searchForMaterial = <Search extends object>(
  search: Search,
  materialId: string | null,
): SearchWith<Search, 'insumo' | 'nuevo'> => ({
  ...search,
  insumo: materialId ?? undefined,
  nuevo: undefined,
});

/** The address with the new price form of the open material. */
export const searchForNewPrice = <Search extends object>(
  search: Search,
): SearchWith<Search, 'nuevo'> => ({ ...search, nuevo: 'precio' });

/** The address with the new material form, which opens over the list. */
export const searchForNewMaterial = <Search extends object>(
  search: Search,
): SearchWith<Search, 'insumo' | 'nuevo'> => ({
  ...searchForMaterial(search, null),
  nuevo: 'insumo',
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
): MaterialsSearch => {
  const filter = searchForFilter(materialFilterFromSearch(search));
  if (search.nuevo === 'insumo') {
    return searchForNewMaterial(filter);
  }
  const materialId = materialIdFromSearch(search.insumo);
  const withMaterial = searchForMaterial(filter, materialId);
  return search.nuevo === 'precio' && materialId !== null
    ? searchForNewPrice(withMaterial)
    : withMaterial;
};

/** What the side panel shows. */
export type MaterialsPanel =
  | { kind: 'detail'; materialId: string }
  | {
      kind: 'price';
      materialId: string;
      /** Right after its material was saved: the form offers "Ahora no". */
      afterNewMaterial: boolean;
    }
  | { kind: 'material' };

/** The panel of a validated address, or null while none is open. */
export const panelFromSearch = (
  { insumo, nuevo }: MaterialsSearch,
  afterNewMaterial: boolean,
): MaterialsPanel | null => {
  if (nuevo === 'insumo') {
    return { kind: 'material' };
  }
  if (insumo === undefined) {
    return null;
  }
  return nuevo === 'precio'
    ? { kind: 'price', materialId: insumo, afterNewMaterial }
    : { kind: 'detail', materialId: insumo };
};

/** Whether two addresses, as they come, show the same form: only a filter may change. */
export const sameForm = (a: object, b: object): boolean => {
  const from = materialsSearch({ ...a });
  const to = materialsSearch({ ...b });
  return from.nuevo === to.nuevo && from.insumo === to.insumo;
};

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
