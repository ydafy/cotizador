import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { NAV_ITEMS } from './nav-items';

/**
 * The side navigation. The router marks the current section with
 * `aria-current="page"`. Below the `breakpoint.wide` token it is an icon rail
 * whose labels stay in the accessible name (shell.css).
 */
export function SideNav() {
  const { t } = useTranslation();
  return (
    <nav className="side-nav" aria-label={t('nav.label')}>
      {NAV_ITEMS.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.exact }}
          className="sillar side-nav__link"
          activeProps={{ className: 'side-nav__link--current' }}
        >
          <Icon name={item.icon} />
          <span className="side-nav__label">{t(item.labelKey)}</span>
        </Link>
      ))}
    </nav>
  );
}
