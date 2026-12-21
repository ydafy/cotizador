import { useTranslation } from 'react-i18next';

/** Placeholder home inside the app shell. No product feature yet. */
export function HomeScreen() {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="page__title">{t('home.title')}</h1>
      <p className="page__text">{t('home.placeholder')}</p>
    </>
  );
}
