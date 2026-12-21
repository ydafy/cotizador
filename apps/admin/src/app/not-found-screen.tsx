import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

/** A path the panel does not have. */
export function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <main className="page">
      <h1 className="page__title">{t('notFound.title')}</h1>
      <Link to="/" className="link-button">
        {t('notFound.home')}
      </Link>
    </main>
  );
}
