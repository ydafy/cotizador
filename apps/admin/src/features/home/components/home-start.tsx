import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

/** A company with no materials: what to do first, and nothing to sum up yet (frame 3). */
export function HomeStart() {
  const { t } = useTranslation();
  return (
    <section className="sillar home-start" aria-labelledby="home-start-title">
      <h2 id="home-start-title" className="home-start__title">
        {t('home.start.title')}
      </h2>
      <p className="home-start__text">{t('home.start.message')}</p>
      <Link
        className="sillar button button--primary"
        to="/insumos"
        search={{ nuevo: 'insumo' }}
        state={{ openedFromPage: true }}
      >
        <Icon name="plus" />
        {t('materials.add')}
      </Link>
      <p className="home__caption">{t('home.start.private')}</p>
    </section>
  );
}
