import type { Page, Route } from '@playwright/test';

/**
 * Signs the page in as an owner without a backend, for the specs of this
 * project, which reach no network (playwright.config.ts). It stores a session
 * the way supabase-js does and answers the two membership reads at the
 * placeholder Supabase URL, so the owner gate lets the page into the panel.
 * Register it after blockExternalTraffic: Playwright tries the newest route
 * first, and any other request still falls through to the block.
 * The sign-in itself, against the local stack, is in e2e/admin-auth.
 */
export const SUPABASE_URL = 'https://supabase-e2e.invalid';
export const OWNER_NAME = 'Laura Méndez';
const COMPANY_NAME = 'Concretos del Bajío';
const USER_ID = '00000000-0000-4000-8000-0000000000a1';
const COMPANY_ID = '00000000-0000-4000-8000-0000000000a2';
// supabase-js names the key after the first label of the project's host.
const STORAGE_KEY = 'sb-supabase-e2e-auth-token';

const base64Url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

// The panel calls Supabase from another origin, so the answers carry CORS headers.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const answer = (json: object) => (route: Route) =>
  route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: CORS })
    : route.fulfill({ json, headers: CORS });

export const fakeOwnerSession = async (page: Page) => {
  // Far from expiry, so supabase-js never asks to refresh it.
  const expiresAt = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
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
};
