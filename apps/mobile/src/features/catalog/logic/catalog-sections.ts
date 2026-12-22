/** The sections of the Catálogo tab, in the selector's order (S7). */
export const CATALOG_SECTIONS = ['mixDesigns', 'materials'] as const;
export type CatalogSection = (typeof CATALOG_SECTIONS)[number];

/** The tab opens on Mezclas (S7, L2). */
export const INITIAL_CATALOG_SECTION: CatalogSection = 'mixDesigns';
