import { expect, test } from '@playwright/test';

import { ADMIN_MISSING_ENV_URL } from '../../playwright.config';
import { blockExternalTraffic } from './block-external-traffic';
import { fakeOwnerSession, OWNER_NAME } from './fake-owner-session';

test('shows the brand header, the environment badge, and Inicio', async ({
  page,
  baseURL,
}) => {
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await fakeOwnerSession(page);
  const response = await page.goto('/');

  expect(response?.ok()).toBe(true);
  const header = page.getByRole('banner');
  await expect(
    header.getByText('Cotizador · Panel', { exact: true }),
  ).toBeVisible();
  await expect(header.getByText('Local', { exact: true })).toBeVisible();
  await expect(header.getByText(OWNER_NAME, { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Hola, Laura' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Empieza por tus insumos' }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Without a DSN, Sentry stays off: the page calls only the faked Supabase reads.
  expect(blocked).toEqual([]);
});

for (const path of ['/insumos', '/no-existe']) {
  test(`sends a visitor without a session from ${path} to /entrar, without calling anyone`, async ({
    page,
    baseURL,
  }) => {
    const blocked = await blockExternalTraffic(page, baseURL ?? '');
    await page.goto(path);

    await expect(page).toHaveURL(/\/entrar$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Entra con tu celular' }),
    ).toBeVisible();
    await expect(page.getByLabel('Número de celular')).toBeFocused();
    await expect(page.getByRole('banner')).toHaveCount(0);
    expect(blocked).toEqual([]);
  });
}

test('stops at the configuration error screen when a required variable is missing', async ({
  page,
}) => {
  await blockExternalTraffic(page, ADMIN_MISSING_ENV_URL);
  await page.goto(ADMIN_MISSING_ENV_URL);

  const alert = page.getByRole('alert');
  await expect(
    alert.getByRole('heading', { name: 'Falta configurar el panel' }),
  ).toBeVisible();
  await expect(
    alert.getByText('Por revisar: VITE_SUPABASE_PUBLISHABLE_KEY', {
      exact: true,
    }),
  ).toBeVisible();
  // The panel itself never renders, and no value is shown.
  await expect(page.getByText('Local', { exact: true })).toHaveCount(0);
  await expect(page.getByText('supabase-e2e.invalid')).toHaveCount(0);
});
