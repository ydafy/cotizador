/** What a new form saved: a material or a mix design. */
export type SavedKind = 'material' | 'mixDesign';

/**
 * Where a new mix design form goes after saving (S9), and where the price form
 * that follows a new material goes (S15): back to the screen it was opened
 * from, the Catálogo list, Inicio's list, or the setup wizard, which marks the
 * new row. With nothing to go back to, such as a form opened by a link, it
 * opens the list of its stack instead.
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

/** The `after` param of a price form opened right after its material was saved (S15). */
const AFTER_NEW_MATERIAL = 'new-material';

/**
 * The price form a new material opens right away (S15). It replaces the new
 * material form in the same stack, so going back from it returns to where the
 * material was started; the wizard's flow goes along.
 */
export const priceFormAfterNewMaterial = ({
  materialId,
  flow,
}: {
  materialId: string;
  /** The new material route's `flow` param. */
  flow: unknown;
}): {
  pathname: '/materials/[id]/price';
  params: { id: string; after: string; flow?: 'setup' };
} => ({
  pathname: '/materials/[id]/price',
  params:
    flow === 'setup'
      ? { id: materialId, after: AFTER_NEW_MATERIAL, flow: 'setup' }
      : { id: materialId, after: AFTER_NEW_MATERIAL },
});

/** Whether the price form's `after` param says its material was just saved, so it offers "Ahora no" (S15). */
export const isAfterNewMaterial = (after: unknown): boolean =>
  after === AFTER_NEW_MATERIAL;

/**
 * Where the price form goes after saving, or after "Ahora no" (S15). Right
 * after a new material, as the new material form would have gone
 * (`returnAfterSave`). Otherwise back to the material, the mix design or the
 * wizard step it was opened from, or the materials of its stack.
 */
export const returnAfterPrice = ({
  after,
  flow,
  canGoBack,
  inCatalog,
}: {
  /** The route's `after` param. */
  after: unknown;
  /** The route's `flow` param. */
  flow: unknown;
  canGoBack: boolean;
  /** Whether the form is in the Catálogo tab's stack. */
  inCatalog: boolean;
}): SaveReturn => {
  if (isAfterNewMaterial(after)) {
    return returnAfterSave({ kind: 'material', flow, canGoBack, inCatalog });
  }
  if (canGoBack) {
    return { to: 'back' };
  }
  return { to: 'list', href: inCatalog ? '/catalog' : '/materials' };
};
