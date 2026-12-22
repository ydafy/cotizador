import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

/** No material to make a mix design with (frame 8): it opens the form of the first one. */
export function NoMaterials() {
  const { t } = useTranslation();
  return (
    <section
      className="sillar empty-card"
      aria-labelledby="mix-designs-empty-title"
    >
      <h2 id="mix-designs-empty-title" className="empty-card__title">
        {t('mixDesigns.noMaterials.title')}
      </h2>
      <p className="page__text">{t('mixDesigns.noMaterials.message')}</p>
      <div>
        <Link
          className="sillar button button--primary"
          to="/insumos"
          search={{ nuevo: 'insumo' }}
          state={{ openedFromPage: true }}
        >
          {t('mixDesigns.noMaterials.action')}
        </Link>
      </div>
    </section>
  );
}
