import costs from '@cotizador/costs/es-MX.json';

import app from './locales/es-MX.json';

/**
 * Every es-MX string of this app: its own copy, and the copy both apps show
 * under the key `costs`. The type rejects a `costs` key in the app's own file,
 * which the shared copy would replace without a warning.
 */
export const esMX = {
  ...(app satisfies { costs?: never } & typeof app),
  costs,
};
