import { useTranslation } from 'react-i18next';

/** Insumos: only its heading until #150 builds the section. */
export function MaterialsScreen() {
  const { t } = useTranslation();
  return <h1 className="page__title">{t('materials.title')}</h1>;
}
