import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

/** The way to the first material, which takes the focus when its form closes. */
const ADD_ID = 'home-add-material';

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
        id={ADD_ID}
        className="sillar button button--primary"
        to="/insumos"
        search={{ nuevo: 'insumo' }}
        state={{ openedFromPage: true, openedFromLink: ADD_ID }}
      >
        <Icon name="plus" />
        {t('materials.add')}
      </Link>
      <p className="page-caption">{t('home.start.private')}</p>
    </section>
  );
}
