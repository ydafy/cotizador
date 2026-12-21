import type { CompanyRole } from '@/shared/supabase/types';

/** The bottom tabs (S6), in their order on the bar. */
export type AppTab = 'home' | 'catalog' | 'team' | 'account';

const OWNER_TABS: readonly AppTab[] = ['home', 'catalog', 'team', 'account'];
const SELLER_TABS: readonly AppTab[] = ['home', 'account'];

/** The tabs a role sees: Catálogo and Equipo are the owner's only (S6). */
export const tabsFor = (role: CompanyRole): readonly AppTab[] =>
  role === 'owner' ? OWNER_TABS : SELLER_TABS;

/**
 * What the owner's home reports about the setup, the same values as the setup
 * feature's `SetupMode`.
 */
export type ReportedSetupMode = 'checking' | 'setup' | 'ready' | 'failed';

/**
 * Whether the tab bar shows (S4): an owner sees none while setting up the
 * plant, nor before the home knows, so the tabs never flash in. A first read
 * that failed shows it, so the owner still reaches the other tabs. A seller
 * never sees setup mode.
 */
export const showsTabBar = (
  role: CompanyRole,
  mode: ReportedSetupMode,
): boolean => role !== 'owner' || mode === 'ready' || mode === 'failed';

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
