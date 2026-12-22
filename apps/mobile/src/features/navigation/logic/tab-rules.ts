import type { CompanyRole } from '@/shared/supabase/types';

/**
 * The bottom tabs (S6, L7): Inicio, Cotizar, Catálogo, Equipo and Perfil.
 * Inicio and Cotizar are the same first tab, the `(home)` stack, named by role.
 */
export type AppTab = 'home' | 'quote' | 'catalog' | 'team' | 'account';

const OWNER_TABS: readonly AppTab[] = ['home', 'catalog', 'team', 'account'];
const SELLER_TABS: readonly AppTab[] = ['quote', 'account'];

/**
 * The tabs a role sees, in their order on the bar (S6, L7): an owner has
 * Inicio, Catálogo, Equipo and Perfil; a seller Cotizar and Perfil.
 */
export const tabsFor = (role: CompanyRole): readonly AppTab[] =>
  role === 'owner' ? OWNER_TABS : SELLER_TABS;

/** What the first tab's stack opens on. */
export type StartScreen = 'home' | 'newQuote';

/**
 * The root of the first tab (S6, L7): an owner's Inicio opens on the home,
 * whose "Nueva cotización" opens the quote in its stack; a seller's Cotizar
 * opens on the new quote itself, with no greeting home.
 */
export const startScreenFor = (role: CompanyRole): StartScreen =>
  role === 'owner' ? 'home' : 'newQuote';

/**
 * What the owner's home reports about the setup, the same values as the setup
 * feature's `SetupMode`.
 */
export type ReportedSetupMode = 'checking' | 'setup' | 'ready' | 'failed';

/**
 * Whether the focused route, as expo-router's `useSegments()` gives it, is in
 * the first tab, the `(home)` stack, whose home reports the setup mode. Before
 * the segments name a tab, the tabs are opening on the first one.
 */
export const isFirstTab = (segments: readonly string[]): boolean =>
  segments[1] === undefined || segments[1] === '(home)';

/**
 * Whether the tab bar shows (S4): an owner sees none while setting up the
 * plant. Before the home knows, it hides only on the first tab, whose home is
 * about to report, so the tabs never flash in; in any other tab, such as after
 * a cold start there, nothing would report, so it shows. A first read that
 * failed shows it, so the owner still reaches the other tabs. A seller never
 * sees setup mode.
 */
export const showsTabBar = (
  role: CompanyRole,
  mode: ReportedSetupMode,
  onFirstTab: boolean,
): boolean => {
  if (role !== 'owner') {
    return true;
  }
  return mode === 'checking' ? !onFirstTab : mode !== 'setup';
};

// A form's route under either stack: `materials/new`, `materials/[id]/price`,
// `mix-designs/new` and `mix-designs/[id]/edit`.
const FORM_ROUTES: readonly (readonly string[])[] = [
  ['materials', 'new'],
  ['materials', '[id]', 'price'],
  ['mix-designs', 'new'],
  ['mix-designs', '[id]', 'edit'],
];

/**
 * Whether the focused route, as expo-router's `useSegments()` gives it, is a
 * form (S11): the new material, new price, and new or edited mix design forms
 * hide the tab bar, so the dock with cancel and save ends the screen.
 */
export const isFormRoute = (segments: readonly string[]): boolean =>
  FORM_ROUTES.some(
    (form) =>
      segments.length >= form.length &&
      form.every(
        (part, index) =>
          segments[segments.length - form.length + index] === part,
      ),
  );
