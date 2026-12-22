/** The only `origin` param a mix design route knows: Inicio's "Necesita tu atención". */
const HOME = 'home';

/**
 * The `origin` param to pass on, from a detail to the form that copies it and
 * from there to the copy's detail, so Back still ends at the home (S5). A
 * link may carry anything; only the home counts. It is not `from`, which the
 * new mix design route uses for the mix design it copies.
 */
export const originParams = (origin: unknown): { origin?: typeof HOME } =>
  origin === HOME ? { origin: HOME } : {};

/**
 * Where Back leads from a mix design's detail (S5, S6): the home when its
 * attention item opened it, else the list of its stack. Never the previous
 * screen, which after "Duplicar" is the original.
 */
export const mixDesignBackTarget = ({
  origin,
  inCatalog,
}: {
  /** The route's `origin` param. */
  origin: unknown;
  /** Whether the detail is in the Catálogo tab's stack. */
  inCatalog: boolean;
}): '/' | '/catalog' | '/mix-designs' => {
  if (inCatalog) {
    return '/catalog';
  }
  return origin === HOME ? '/' : '/mix-designs';
};
