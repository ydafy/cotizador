import { RouterProvider } from '@tanstack/react-router';

import { envResult } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { ConfigErrorScreen } from '@/shared/ui/config-error-screen';

import { createAppRouter } from './router';

const router = createAppRouter();

/**
 * The root: the configuration error screen when the build's variables are
 * invalid, else the panel's routes. T3 passes the session's `auth` here:
 * `<RouterProvider router={router} context={{ auth }} />` (src/app/router.ts).
 */
export function App() {
  if (!envResult.ok) {
    return <ConfigErrorScreen invalidVariables={envResult.invalidVariables} />;
  }
  return (
    <EnvProvider env={envResult.env}>
      <RouterProvider router={router} />
    </EnvProvider>
  );
}
