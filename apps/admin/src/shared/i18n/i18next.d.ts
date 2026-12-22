// Types every `t()` key against the es-MX strings, so a missing key fails the typecheck.
import type { esMX } from './resources';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof esMX };
  }
}
