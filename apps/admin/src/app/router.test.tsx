import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import {
  createMemoryHistory,
  redirect,
  RouterProvider,
} from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';

import {
  SessionContext,
  type SessionValue,
} from '@/features/auth/hooks/session-provider';
import type { OwnerGate } from '@/features/auth/logic/owner-gate';
import type { Env } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { createAdminClient } from '@/shared/supabase/create-admin-client';
import { SupabaseProvider } from '@/shared/supabase/supabase-context';
import { textIn } from '@/shared/testing/markup';

import { createAppRouter, openAuth, type RouterAuth } from './router';
import { createGatedAuth } from './session-auth';
import { NAV_ITEMS } from './shell/nav-items';

const TEST_ENV: Env = {
  appEnv: 'local',
  supabaseUrl: 'https://supabase-test.invalid',
  supabasePublishableKey: 'test-placeholder-not-a-credential',
  sentryDsn: undefined,
};

const OWNER_SESSION: SessionValue = {
  state: {
    status: 'member',
    member: {
      id: '00000000-0000-4000-8000-000000000001',
      companyId: '00000000-0000-4000-8000-000000000002',
      userId: '00000000-0000-4000-8000-000000000003',
      role: 'owner',
      displayName: 'Laura Méndez',
      companyName: 'Concretos del Bajío',
    },
  },
  signOut: () => undefined,
  retry: () => undefined,
  signOutFailed: false,
};

const MATERIAL = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';

const routerAt = (path: string, auth: RouterAuth = openAuth) =>
  createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    auth,
  });

// The gate fails closed: a router built without its auth does not compile.
const ungatedRouter = () =>
  // @ts-expect-error auth is required
  createAppRouter({});

test('createAppRouter requires its auth', () => {
  expect(ungatedRouter).toBeInstanceOf(Function);
});

/**
 * The ids of the routes that match `path`, outermost first, after the router
 * loads it. Bun has no `document`, so the router would act as a server and
 * keep a redirect for the response; this one navigates like the browser does.
 */
const browserRouterAt = (path: string, auth?: RouterAuth) => {
  const router = routerAt(path, auth);
  router.update({
    ...router.options,
    isServer: false,
    origin: 'http://panel.test',
  });
  return router;
};

const currentRoute = (router: ReturnType<typeof routerAt>) => ({
  pathname: router.state.location.pathname,
  routeIds: router.state.matches.map((match) => match.routeId),
});

const matchedRouteIds = async (path: string, auth?: RouterAuth) => {
  const router = browserRouterAt(path, auth);
  await router.load();
  return currentRoute(router);
};

describe('admin routes', () => {
  test('/ renders Inicio inside the app shell', async () => {
    expect(await matchedRouteIds('/')).toEqual({
      pathname: '/',
      routeIds: ['__root__', '/_app', '/_app/'],
    });
  });

  test('/insumos renders Insumos inside the app shell', async () => {
    expect(await matchedRouteIds('/insumos')).toEqual({
      pathname: '/insumos',
      routeIds: ['__root__', '/_app', '/_app/insumos'],
    });
  });

  test.each([
    ['/mezclas', ['/_app/mezclas']],
    ['/mezclas/12', ['/_app/mezclas', '/_app/mezclas/$id']],
    // Never the mix design "nueva".
    ['/mezclas/nueva', ['/_app/mezclas', '/_app/mezclas/nueva']],
    ['/mezclas/12/editar', ['/_app/mezclas', '/_app/mezclas/$id/editar']],
  ] as const)('%s renders Mezclas inside the app shell', async (path, own) => {
    expect(await matchedRouteIds(path)).toEqual({
      pathname: path,
      routeIds: ['__root__', '/_app', ...own],
    });
  });

  test('/entrar renders outside the app shell', async () => {
    expect(await matchedRouteIds('/entrar')).toEqual({
      pathname: '/entrar',
      routeIds: ['__root__', '/entrar'],
    });
  });

  test('an unknown path matches no route and shows the not-found page', async () => {
    expect((await matchedRouteIds('/no-existe')).routeIds).toEqual([
      '__root__',
    ]);
    expect(await renderAt('/no-existe')).toContain(
      '<h1 class="page__title">No encontramos esta página</h1>',
    );
  });
});

describe('the auth hook for T3', () => {
  test('runs before every route in the app shell, with the location', async () => {
    const seen: string[] = [];
    const auth: RouterAuth = {
      ...openAuth,
      beforeAppRoute: ({ location }) => {
        seen.push(location.pathname);
      },
    };
    await matchedRouteIds('/', auth);
    await matchedRouteIds('/insumos', auth);
    expect(seen).toEqual(['/', '/insumos']);
  });

  test('never runs for /entrar', async () => {
    const seen: string[] = [];
    await matchedRouteIds('/entrar', {
      ...openAuth,
      beforeAppRoute: ({ location }) => {
        seen.push(location.pathname);
      },
    });
    expect(seen).toEqual([]);
  });

  test('a redirect it throws sends the visitor to /entrar', async () => {
    const result = await matchedRouteIds('/insumos', {
      ...openAuth,
      beforeAppRoute: () => {
        throw redirect({ to: '/entrar' });
      },
    });
    expect(result.pathname).toBe('/entrar');
    expect(result.routeIds).toEqual(['__root__', '/entrar']);
  });
});

const gateAt = (gate: OwnerGate) => createGatedAuth(gate).auth;

describe('the owner gate at the router', () => {
  test.each<[OwnerGate, string]>([
    ['owner', '/insumos'],
    ['wait', '/insumos'],
    ['sign-in', '/entrar'],
    ['seller', '/entrar'],
    ['no-access', '/entrar'],
    ['check-failed', '/entrar'],
  ])('a %s visitor of /insumos ends at %s', async (gate, pathname) => {
    expect((await matchedRouteIds('/insumos', gateAt(gate))).pathname).toBe(
      pathname,
    );
  });

  test.each<[string, SessionValue['state'], boolean]>([
    ['an owner', OWNER_SESSION.state, true],
    ['a signed-out visitor', { status: 'signed-out' }, false],
    ['a user with no company', { status: 'no-membership' }, false],
    ['a session still being checked', { status: 'checking' }, false],
  ])(
    'a path that matches no route: the not-found page for %s is shown: %#',
    async (_label, state, shown) => {
      const html = await renderAt('/no-existe', state);
      expect(html.includes('No encontramos esta página')).toBe(shown);
    },
  );

  test.each<[OwnerGate, string]>([
    ['owner', '/'],
    ['wait', '/entrar'],
    ['sign-in', '/entrar'],
    ['seller', '/entrar'],
    ['no-access', '/entrar'],
    ['check-failed', '/entrar'],
  ])('a %s visitor of /entrar ends at %s', async (gate, pathname) => {
    expect((await matchedRouteIds('/entrar', gateAt(gate))).pathname).toBe(
      pathname,
    );
  });

  test('checks again when the session changes and the router is invalidated', async () => {
    const { auth, setGate } = createGatedAuth('wait');
    const router = browserRouterAt('/', auth);
    await router.load();
    expect(currentRoute(router).pathname).toBe('/');
    expect(setGate('sign-in')).toBe(true);
    await router.invalidate();
    expect(currentRoute(router)).toEqual({
      pathname: '/entrar',
      routeIds: ['__root__', '/entrar'],
    });
    expect(setGate('owner')).toBe(true);
    await router.invalidate();
    expect(currentRoute(router).pathname).toBe('/');
    // The same gate again is no change, so the app does not invalidate.
    expect(setGate('owner')).toBe(false);
  });
});

describe('side navigation', () => {
  test('lists Inicio, Insumos and Mezclas, in that order', () => {
    expect(NAV_ITEMS.map((item) => [item.to, item.labelKey])).toEqual([
      ['/', 'nav.home'],
      ['/insumos', 'nav.materials'],
      ['/mezclas', 'nav.mixDesigns'],
    ]);
  });

  test('every item points to a route of the app shell', async () => {
    for (const item of NAV_ITEMS) {
      const { pathname, routeIds } = await matchedRouteIds(item.to);
      expect(pathname).toBe(item.to);
      expect(routeIds.slice(0, 2)).toEqual(['__root__', '/_app']);
      expect(routeIds).toHaveLength(3);
    }
  });

  test.each([
    ['/', 'Inicio'],
    ['/insumos', 'Insumos'],
    ['/mezclas', 'Mezclas'],
    ['/mezclas?ver=archivadas', 'Mezclas'],
    ['/mezclas/7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', 'Mezclas'],
    ['/mezclas/nueva', 'Mezclas'],
  ])('at %s only %s has aria-current="page"', async (path, activeLabel) => {
    const html = await renderAt(path);
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    const current = [...nav.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)];
    expect(current).toHaveLength(1);
    const links = [...nav.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)].map(
      ([, attributes = '', inner = '']) => ({
        label: textIn(inner),
        current: attributes.includes('aria-current="page"'),
      }),
    );
    expect(links).toEqual([
      { label: 'Inicio', current: activeLabel === 'Inicio' },
      { label: 'Insumos', current: activeLabel === 'Insumos' },
      { label: 'Mezclas', current: activeLabel === 'Mezclas' },
    ]);
  });
});

describe('the app shell', () => {
  test('wraps Inicio in the top bar and the side navigation', async () => {
    const html = await renderAt('/');
    expect(html).toContain('<header class="app-header"');
    expect(html).toContain('Cotizador · Panel');
    expect(html).toContain('<nav class="side-nav" aria-label="Secciones"');
    expect(html).toMatch(/<h1[^>]*>Hola, Laura<\/h1>/);
  });

  test("shows the owner's name and Cerrar sesión at the right of the top bar", async () => {
    const html = await renderAt('/');
    const header = html.slice(
      html.indexOf('<header'),
      html.indexOf('</header>'),
    );
    expect(header).toContain('<span class="account__name">Laura Méndez</span>');
    expect(header).toMatch(
      /<button[^>]*class="header-action"[^>]*>.*Cerrar sesión<\/button>/,
    );
  });

  test('renders Insumos with its heading, loading until the first answer', async () => {
    const html = await renderAt('/insumos');
    expect(html).toMatch(/<h1[^>]* class="page__title"[^>]*>Insumos<\/h1>/);
    expect(html).toContain('Cargando tus insumos…');
  });

  test('renders Mezclas with its heading, loading until the first answer', async () => {
    const html = await renderAt('/mezclas');
    expect(html).toMatch(/<h1[^>]* class="page__title"[^>]*>Mezclas<\/h1>/);
    expect(html).toContain('Cargando tus mezclas…');
  });

  test('an address with no mix design id says so, inside the shell', async () => {
    for (const path of ['/mezclas/12', '/mezclas/12/editar']) {
      const html = await renderAt(path);
      expect(html).toContain('No encontramos esta mezcla. Regresa a la lista.');
      expect(html).toContain('<nav class="side-nav"');
    }
    // No text at all: the router has no such page.
    expect(await renderAt('/mezclas/%E0%A4%A')).toContain(
      'No encontramos esta página',
    );
  });

  test.each([
    ['/insumos?filtro=agua', { filtro: 'agua' }],
    ['/insumos?filtro=nada', {}],
    ['/insumos', {}],
    ['/insumos?filtro=agua&insumo=12', { filtro: 'agua', insumo: '12' }],
    ['/insumos?filtro=nada&insumo=', {}],
    ['/insumos?insumo=12&nuevo=precio', { insumo: '12', nuevo: 'precio' }],
    ['/insumos?insumo=12&nuevo=insumo', { nuevo: 'insumo' }],
    ['/insumos?nuevo=precio', {}],
    ['/insumos?insumo=12&nuevo=otro', { insumo: '12' }],
    ['/mezclas?ver=archivadas', { ver: 'archivadas' }],
    ['/mezclas?ver=nada', {}],
    ['/mezclas/12?precio=12', {}],
    [`/mezclas/12?precio=${MATERIAL}`, { precio: MATERIAL }],
    [`/mezclas/12/editar?precio=${MATERIAL}`, { precio: MATERIAL }],
    [`/mezclas/nueva?copia=${MATERIAL}&ver=x`, { copia: MATERIAL }],
    ['/mezclas/nueva?copia=12&precio=12', {}],
  ])('%s keeps only the params the page has', async (path, search) => {
    const router = browserRouterAt(path);
    await router.load();
    expect(router.state.matches.at(-1)?.search).toEqual(search);
  });

  test('leaves /entrar without the top bar and the side navigation', async () => {
    const html = await renderAt('/entrar');
    expect(html).not.toContain('<header');
    expect(html).not.toContain('<nav');
    expect(html).toContain('class="sign-in"');
  });
});

/** The server-rendered markup of the panel at `path`, inside the providers the app gives it. */
async function renderAt(
  path: string,
  state: SessionValue['state'] = OWNER_SESSION.state,
): Promise<string> {
  const router = routerAt(path);
  await router.load();
  return renderToString(
    <EnvProvider env={TEST_ENV}>
      <SupabaseProvider client={createAdminClient(TEST_ENV)}>
        <SessionContext.Provider value={{ ...OWNER_SESSION, state }}>
          <RouterProvider router={router} />
        </SessionContext.Provider>
      </SupabaseProvider>
    </EnvProvider>,
  );
}

describe('the shell for anyone but an owner', () => {
  const seller: SessionValue['state'] =
    OWNER_SESSION.state.status === 'member'
      ? {
          status: 'member',
          member: { ...OWNER_SESSION.state.member, role: 'seller' },
        }
      : OWNER_SESSION.state;

  test.each<[string, SessionValue['state']]>([
    ['the stored session is read', { status: 'loading' }],
    ['the membership is checked', { status: 'checking' }],
    ['nobody is signed in', { status: 'signed-out' }],
    ['a seller is signed in', seller],
    ['the user has no company', { status: 'no-membership' }],
    ['the check failed', { status: 'failed', error: 'network' }],
  ])('renders no shell or route while %s', async (_label, state) => {
    for (const path of ['/', '/insumos']) {
      const html = await renderAt(path, state);
      expect(html).not.toContain('<header');
      expect(html).not.toContain('<nav');
      expect(html).not.toContain('class="page__title"');
    }
  });
});
