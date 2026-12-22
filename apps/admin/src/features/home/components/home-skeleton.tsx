import { useTranslation } from 'react-i18next';

/**
 * The shape of Inicio until the first answer (frame 5), still and hidden from
 * a screen reader: the page announces that it is loading.
 */
export function HomeSkeleton() {
  const { t } = useTranslation();
  return (
    <>
      <section className="home-group" aria-labelledby="home-plant">
        <h2 id="home-plant" className="home-group__title">
          {t('home.plant.title')}
        </h2>
        <ul className="home-grid" aria-hidden="true">
          {['materials', 'noPrice', 'review', 'mixDesigns'].map((figure) => (
            <li
              key={figure}
              className="sillar home-figure home-figure--loading"
            >
              <span className="skeleton-line skeleton-line--medium" />
              <span className="skeleton-line skeleton-line--figure" />
              <div className="material-card__foot">
                <span className="skeleton-line skeleton-line--long" />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <div className="home-grid" aria-hidden="true">
        <div className="home-group">
          <span className="skeleton-line skeleton-line--long" />
          <div className="sillar material-card material-card--loading">
            <span className="skeleton-line skeleton-line--long" />
            <span className="skeleton-line skeleton-line--short" />
            <span className="skeleton-line skeleton-line--medium" />
            <span className="skeleton-line skeleton-line--trend" />
            <span className="skeleton-line skeleton-line--long" />
          </div>
        </div>
        <div className="home-group home-group--wide">
          <span className="skeleton-line skeleton-line--short" />
          <div className="sillar home-panel">
            {['first', 'second'].map((row) => (
              <div key={row} className="home-row home-row--loading">
                {['name', 'amount', 'detail'].map((cell) => (
                  <div key={cell} className="home-row__cell">
                    <span className="skeleton-line skeleton-line--medium" />
                    <span className="skeleton-line skeleton-line--long" />
                    <span className="skeleton-line skeleton-line--short" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
