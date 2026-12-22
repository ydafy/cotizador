import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  type ParsedLocation,
  type RouterHistory,
} from '@tanstack/react-router';

import { HomeScreen } from '@/features/home/screens/home-screen';
import { materialsSearch } from '@/features/materials/logic/material-filter';

import { GatedNotFound } from './gated-not-found';
import { MaterialsPage } from './materials-page';
import { OwnerShell } from './shell/owner-shell';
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
  /**
   * Runs before `/entrar`. To send a visitor elsewhere, such as a signed-in
   * owner to Inicio, throw `redirect({ to: '/' })`; to show sign-in, return.
   */
  beforeSignInRoute: (args: {
    location: ParsedLocation;
  }) => void | Promise<void>;
}

export interface RouterContext {
  auth: RouterAuth;
}

/**
 * Lets everyone in, for tests of the routes themselves. The app passes the
 * owner gate (src/app/session-auth.ts): every route except `/entrar` requires
 * a session and an owner membership.
 */
export const openAuth: RouterAuth = {
  beforeAppRoute: () => undefined,
  beforeSignInRoute: () => undefined,
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: GatedNotFound,
});

/** Sign-in and the screens of who does not get the panel, without the shell. */
const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/entrar',
  beforeLoad: ({ context, location }) =>
    context.auth.beforeSignInRoute({ location }),
  component: SignInLayout,
});

/** Every route that needs a signed-in owner, inside the top bar and the side navigation. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: ({ context, location }) =>
    context.auth.beforeAppRoute({ location }),
  component: OwnerShell,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: HomeScreen,
});

const materialsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'insumos',
  validateSearch: materialsSearch,
  component: MaterialsPage,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  appRoute.addChildren([homeRoute, materialsRoute]),
]);

/**
 * The panel's router. `auth` is required, so a caller cannot build a router
 * without the gate by leaving it out. Tests pass a memory history; the app
 * uses the browser's.
 */
export function createAppRouter({
  auth,
  history,
}: {
  auth: RouterAuth;
  history?: RouterHistory;
}) {
  return createRouter({
    routeTree,
    context: { auth },
    ...(history ? { history } : {}),
  });
}

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The list pushed this entry to open a drawer, so closing it goes back. */
    openedFromList?: boolean | undefined;
    /** The drawer pushed this entry to open its new price form, so closing it goes back. */
    openedFromDrawer?: boolean;
    /** The new price form of the material that was just saved. */
    afterNewMaterial?: boolean;
  }
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
