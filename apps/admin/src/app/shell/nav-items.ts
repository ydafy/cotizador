import type { IconName } from '@/shared/ui/icon';

/** One section of the side navigation. */
export interface NavItem {
  to: '/' | '/insumos';
  labelKey: 'nav.home' | 'nav.materials';
  icon: IconName;
  /** Active only on this exact path, not on the paths below it. */
  exact: boolean;
}

/**
 * Only the sections that exist (odd/tasks/admin-auth.md, S3). A new section
 * adds its route in src/app/router.ts and its item here.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', labelKey: 'nav.home', icon: 'home', exact: true },
  { to: '/insumos', labelKey: 'nav.materials', icon: 'box', exact: false },
];
