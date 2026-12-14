// Types every `t()` key against the es-MX locale, so a missing key fails the typecheck.
import type esMX from './locales/es-MX.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof esMX };
  }
}
