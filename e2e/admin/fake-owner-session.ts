import type { Page, Route } from '@playwright/test';

/**
 * Signs the page in as an owner without a backend, for the specs of this
 * project, which reach no network (playwright.config.ts). It stores a session
 * the way supabase-js does and answers the two membership reads at the
 * placeholder Supabase URL, so the owner gate lets the page into the panel.
 * The company starts with no materials and no mix designs; fakeMaterials and
 * fakeMixDesigns give it some.
 * Register it after blockExternalTraffic: Playwright tries the newest route
 * first, and any other request still falls through to the block.
 * The sign-in itself, against the local stack, is in e2e/admin-auth.
 */
export const SUPABASE_URL = 'https://supabase-e2e.invalid';
export const OWNER_NAME = 'Laura Méndez';
const COMPANY_NAME = 'Concretos del Bajío';
const USER_ID = '00000000-0000-4000-8000-0000000000a1';
export const COMPANY_ID = '00000000-0000-4000-8000-0000000000a2';
// supabase-js names the key after the first label of the project's host.
const STORAGE_KEY = 'sb-supabase-e2e-auth-token';

const base64Url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

// The panel calls Supabase from another origin, so the answers carry CORS headers.
export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
  // As PostgREST does, so the panel can read a count.
  'access-control-expose-headers': 'Content-Range',
};

const answer = (json: object) => (route: Route) =>
  route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: CORS })
    : route.fulfill({ json, headers: CORS });

/**
 * Answers a select with its rows: none of them with `limit=0`, and how many
 * there are when the request asks for the count.
 */
export const fulfillRows = (route: Route, rows: readonly object[]) => {
  const request = route.request();
  const empty = new URL(request.url()).searchParams.get('limit') === '0';
  const counts = request.headers().prefer?.includes('count=exact');
  return route.fulfill({
    json: empty ? [] : rows,
    headers: {
      ...CORS,
      'content-range': `${empty || rows.length === 0 ? '*' : `0-${rows.length - 1}`}/${counts ? rows.length : '*'}`,
    },
  });
};

export const fakeOwnerSession = async (page: Page, now = new Date()) => {
  // Far from expiry by the page's clock, so supabase-js never asks to refresh it.
  const expiresAt = Math.floor(now.getTime() / 1000) + 24 * 60 * 60;
  const accessToken = [
    base64Url({ alg: 'HS256', typ: 'JWT' }),
    base64Url({ sub: USER_ID, role: 'authenticated', exp: expiresAt }),
    'not-a-signature',
  ].join('.');
  const session = {
    access_token: accessToken,
    refresh_token: 'e2e-refresh-placeholder',
    token_type: 'bearer',
    expires_in: 24 * 60 * 60,
    expires_at: expiresAt,
    user: {
      id: USER_ID,
      aud: 'authenticated',
      role: 'authenticated',
      phone: '525500000000',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
  };
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key, value);
    },
    [STORAGE_KEY, JSON.stringify(session)] as const,
  );
  await page.route(
    `${SUPABASE_URL}/rest/v1/rpc/claim_invitation`,
    answer({
      id: '00000000-0000-4000-8000-0000000000a3',
      company_id: COMPANY_ID,
      user_id: USER_ID,
      role: 'owner',
      status: 'active',
      display_name: OWNER_NAME,
    }),
  );
  await page.route(
    `${SUPABASE_URL}/rest/v1/companies?*`,
    answer({ name: COMPANY_NAME }),
  );
  await fakeMaterials(page, []);
  await fakeMixDesigns(page, 0);
};

export interface FakeMaterial {
  name: string;
  kind: 'cement' | 'aggregate' | 'water' | 'admixture' | 'fiber' | 'other';
  /** Its unit in a mix design, kg unless it says so. */
  mixesIn?: 'kg' | 'l';
  prices: {
    validFrom: string;
    cents: number;
    unit: 'kg' | 't' | 'm3' | 'l' | 'bag';
    bagKg?: string;
  }[];
}

const fakeId = (group: string, index: number) =>
  `00000000-0000-4000-8000-${group}${String(index).padStart(8, '0')}`;

/** The id of the material at `index` of the list given to fakeMaterials. */
export const fakeMaterialId = (index: number) => fakeId('b000', index);

/** The materials and their prices as rows of the Data API. */
export const fakeRows = (materials: readonly FakeMaterial[]) => ({
  materials: materials.map(({ name, kind, mixesIn = 'kg' }, index) => ({
    id: fakeMaterialId(index),
    name,
    kind: kind as string,
    quantity_unit: mixesIn as string,
    density_kg_per_m3: null as string | null,
  })),
  prices: materials
    .flatMap(({ prices }, material) =>
      prices.map((price) => ({ ...price, material })),
    )
    .map(({ material, validFrom, cents, unit, bagKg }, index) => ({
      id: fakeId('c000', index),
      material_id: fakeMaterialId(material),
      price_before_iva_cents: cents,
      purchase_unit: unit as string,
      bag_kg: bagKg ?? null,
      valid_from: validFrom,
    })),
});

/**
 * Answers the reads of the materials and their prices. Call it again to
 * change what the next read gets.
 */
export const fakeMaterials = async (
  page: Page,
  materials: readonly FakeMaterial[],
) => {
  const rows = fakeRows(materials);
  await page.route(
    `${SUPABASE_URL}/rest/v1/materials?*`,
    answer(rows.materials),
  );
  await page.route(
    `${SUPABASE_URL}/rest/v1/material_prices?*`,
    answer(rows.prices),
  );
};

const MATERIALS_URL = `${SUPABASE_URL}/rest/v1/materials?*`;

/** A server error, no connection, or a refusal of the database. */
type ReadFailure = 'server' | 'offline' | 'refused';

const failReads = (page: Page, url: string, failure: ReadFailure) =>
  page.route(url, (route) =>
    failure === 'offline'
      ? route.abort('internetdisconnected')
      : route.fulfill({
          status: failure === 'refused' ? 403 : 500,
          json: failure === 'refused' ? { code: '42501' } : {},
          headers: CORS,
        }),
  );

/** Makes the reads of the materials fail. */
export const failMaterials = async (page: Page, failure: ReadFailure) => {
  await failReads(page, MATERIALS_URL, failure);
};

const holdReads = async (page: Page, url: string) => {
  const held: Route[] = [];
  let released = false;
  await page.route(url, (route) => {
    if (released) {
      return route.fallback();
    }
    held.push(route);
    return undefined;
  });
  return {
    held,
    release: () => {
      released = true;
      return Promise.all(held.map((route) => route.fallback()));
    },
  };
};

/** Holds the reads of the materials until `release`, which answers them and any later one. */
export const holdMaterials = (page: Page) => holdReads(page, MATERIALS_URL);

const MIX_DESIGNS_URL = `${SUPABASE_URL}/rest/v1/mix_designs?*`;

/**
 * Answers the read of the mix designs in use, or their count, with `count`
 * invented ones, with no lines. fake-mix-designs-server.ts gives them some.
 */
export const fakeMixDesigns = async (page: Page, count: number) => {
  const rows = Array.from({ length: count }, (_, index) => ({
    id: fakeId('f000', index),
    name: `Mezcla ${index + 1}`,
    strength_kg_cm2: '250',
    slump_cm: '14',
    max_aggregate_size_mm: '20',
    archived_at: null,
  }));
  await page.route(MIX_DESIGNS_URL, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: CORS })
      : fulfillRows(route, rows),
  );
  await page.route(`${SUPABASE_URL}/rest/v1/mix_design_lines?*`, answer([]));
};

/** Makes the read of the mix designs fail. */
export const failMixDesigns = async (page: Page, failure: ReadFailure) => {
  await failReads(page, MIX_DESIGNS_URL, failure);
};

/** Holds the reads of the mix designs until `release`, as holdMaterials does. */
export const holdMixDesigns = (page: Page) => holdReads(page, MIX_DESIGNS_URL);
