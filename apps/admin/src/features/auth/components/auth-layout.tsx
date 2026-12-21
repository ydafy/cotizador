import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * `/entrar` (design/admin-desktop/01-entrar.html): the brand at the left and
 * one centered card at the right, outside the app shell.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="sign-in">
      <aside className="sign-in__brand">
        <div className="sign-in__mark">
          <p className="sign-in__brand-name">{t('signIn.brand.name')}</p>
          <p className="sign-in__brand-lead">{t('signIn.brand.lead')}</p>
        </div>
        <p className="sign-in__brand-foot">{t('signIn.brand.foot')}</p>
      </aside>
      <main className="sign-in__main">{children}</main>
    </div>
  );
}

/** The heading and the text at the top of a sign-in card. */
export function AuthLead({
  titleId,
  title,
  children,
}: {
  titleId: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="sign-in__lead">
      <h1 className="sign-in__title" id={titleId}>
        {title}
      </h1>
      {children ? <p className="sign-in__text">{children}</p> : null}
    </div>
  );
}
