// Side-effect module: `src/app/_layout.tsx` imports it before any screen renders.
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import esMX from './locales/es-MX.json';

// One locale from day 1: Spanish for Mexico, addressing the user with "tú".
export const LOCALE = 'es-MX';

// initReactI18next hands this instance to every useTranslation().
const i18n = createInstance();

void i18n.use(initReactI18next).init({
  resources: { [LOCALE]: { translation: esMX } },
  lng: LOCALE,
  fallbackLng: LOCALE,
  interpolation: { escapeValue: false }, // React escapes.
  react: { useSuspense: false },
});

export default i18n;
