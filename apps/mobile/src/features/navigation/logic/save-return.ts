/** What a new form saved: a material or a mix design. */
export type SavedKind = 'material' | 'mixDesign';

/**
 * Where a new material or mix design form goes after saving (S9): back to the
 * screen it was opened from, the Catálogo list, Inicio's list, or the setup
 * wizard, which shows the notice and the new row. With nothing to go back to,
 * such as a form opened by a link, it opens the list of its stack instead.
 */
export type SaveReturn =
  | { to: 'back' }
  | {
      to: 'list';
      href: '/catalog' | '/materials' | '/mix-designs' | '/setup';
    };

export const returnAfterSave = ({
  kind,
  flow,
  canGoBack,
  inCatalog,
}: {
  kind: SavedKind;
  /** The route's `flow` param: `setup` when the wizard opened the form. */
  flow: unknown;
  canGoBack: boolean;
  /** Whether the form is in the Catálogo tab's stack. */
  inCatalog: boolean;
}): SaveReturn => {
  if (canGoBack) {
    return { to: 'back' };
  }
  if (flow === 'setup') {
    return { to: 'list', href: '/setup' };
  }
  if (inCatalog) {
    return { to: 'list', href: '/catalog' };
  }
  return {
    to: 'list',
    href: kind === 'material' ? '/materials' : '/mix-designs',
  };
};
