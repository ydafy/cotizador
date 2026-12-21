import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  type ParsedLocation,
  type RouterHistory,
} from '@tanstack/react-router';

import { HomeScreen } from '@/features/home/screens/home-screen';
import { MaterialsScreen } from '@/features/materials/screens/materials-screen';

import { NotFoundScreen } from './not-found-screen';
import { AppShell } from './shell/app-shell';
import { SignInLayout } from './sign-in-layout';

/**
 * The seam where sign-in plugs into the router (odd/tasks/admin-auth.md, S5).
 * T3 passes its own value through `<RouterProvider context={{ auth }} />`.
 */
export interface RouterAuth {
  /**
   * Runs before every route inside the app shell, never for `/entrar`. To keep
   * a visitor out, throw `redirect({ to: '/entrar' })` from
   * `@tanstack/react-router`; to let them in, return.
   */
  beforeAppRoute: (args: { location: ParsedLocation }) => void | Promise<void>;
}

export interface RouterContext {
  auth: RouterAuth;
}

/**
 * Lets everyone in. A placeholder until T3 adds the session and the owner
 * gate: every route except `/entrar` will then require both.
 */
export const openAuth: RouterAuth = { beforeAppRoute: () => undefined };

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: NotFoundScreen,
});

/** Sign-in, without the shell. T3 renders its screens inside the layout. */
const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/entrar',
  component: SignInLayout,
});

/** Every route that needs a signed-in owner, inside the top bar and the side navigation. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: ({ context, location }) =>
    context.auth.beforeAppRoute({ location }),
  component: AppShell,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: HomeScreen,
});

const materialsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'insumos',
  component: MaterialsScreen,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  appRoute.addChildren([homeRoute, materialsRoute]),
]);

/** The panel's router. Tests pass a memory history; the app uses the browser's. */
export function createAppRouter({
  auth = openAuth,
  history,
}: { auth?: RouterAuth; history?: RouterHistory } = {}) {
  return createRouter({
    routeTree,
    context: { auth },
    ...(history ? { history } : {}),
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
