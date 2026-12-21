import { expect, test } from '@playwright/test';

import { ADMIN_MISSING_ENV_URL } from '../../playwright.config';
import { blockExternalTraffic } from './block-external-traffic';

test('shows the brand header, the environment badge, and the placeholder', async ({
  page,
  baseURL,
}) => {
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  const response = await page.goto('/');

  expect(response?.ok()).toBe(true);
  const header = page.getByRole('banner');
  await expect(
    header.getByText('Cotizador · Panel', { exact: true }),
  ).toBeVisible();
  await expect(header.getByText('Local', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Inicio' }),
  ).toBeVisible();
  await expect(
    page.getByText('Estamos preparando el panel.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Without a DSN, Sentry stays off: the page calls nobody.
  expect(blocked).toEqual([]);
});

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
