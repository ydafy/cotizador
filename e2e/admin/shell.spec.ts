import { expect, test, type Page } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import { fakeOwnerSession } from './fake-owner-session';

// The app shell of design/admin-desktop/05-a-fichas-con-tendencia.html
// (odd/tasks/admin-auth.md, S3): full side navigation from the breakpoint.wide
// token, an icon rail below it.

/** The width of a layout token, read from the page's own CSS variables. */
const tokenWidth = (page: Page, name: string) =>
  page.evaluate(
    (variable) =>
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(variable),
      ),
    name,
  );

const navigation = (page: Page) =>
  page.getByRole('navigation', { name: 'Secciones' });

test('at 1280 px the side navigation shows its labels and marks Inicio', async ({
  page,
  baseURL,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await fakeOwnerSession(page);
  await page.goto('/');

  const nav = navigation(page);
  const home = nav.getByRole('link', { name: 'Inicio', exact: true });
  const materials = nav.getByRole('link', { name: 'Insumos', exact: true });
  const mixDesigns = nav.getByRole('link', { name: 'Mezclas', exact: true });
  await expect(nav.getByRole('link')).toHaveCount(3);
  await expect(home).toHaveAttribute('aria-current', 'page');
  await expect(materials).not.toHaveAttribute('aria-current');
  for (const label of ['Inicio', 'Insumos', 'Mezclas']) {
    const box = await nav.getByText(label, { exact: true }).boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(1);
  }
  const navBox = await nav.boundingBox();
  expect(navBox?.width).toBe(await tokenWidth(page, '--layout-nav-width'));
  for (const link of [home, materials, mixDesigns]) {
    expect((await link.boundingBox())?.height).toBe(44);
  }
  await page.screenshot({ path: testInfo.outputPath('shell-1280.png') });

  await materials.click();
  await expect(page).toHaveURL(/\/insumos$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Insumos' }),
  ).toBeVisible();
  await expect(materials).toHaveAttribute('aria-current', 'page');
  await expect(home).not.toHaveAttribute('aria-current');

  await mixDesigns.click();
  await expect(page).toHaveURL(/\/mezclas$/);
  await expect(mixDesigns).toHaveAttribute('aria-current', 'page');
  await expect(materials).not.toHaveAttribute('aria-current');
  expect(blocked).toEqual([]);
});

test('at 1024 px the navigation is an icon rail with accessible names', async ({
  page,
  baseURL,
}, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await fakeOwnerSession(page);
  await page.goto('/insumos');

  const nav = navigation(page);
  const home = nav.getByRole('link', { name: 'Inicio', exact: true });
  const materials = nav.getByRole('link', { name: 'Insumos', exact: true });
  const mixDesigns = nav.getByRole('link', { name: 'Mezclas', exact: true });
  await expect(home).toBeVisible();
  await expect(materials).toBeVisible();
  await expect(materials).toHaveAttribute('aria-current', 'page');
  // The labels leave the screen but still name the links.
  for (const label of ['Inicio', 'Insumos', 'Mezclas']) {
    const box = await nav.getByText(label, { exact: true }).boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(1);
  }
  const navBox = await nav.boundingBox();
  expect(navBox?.width).toBe(await tokenWidth(page, '--layout-rail-width'));
  for (const link of [home, materials, mixDesigns]) {
    expect((await link.boundingBox())?.height).toBe(44);
  }
  await page.screenshot({ path: testInfo.outputPath('shell-1024.png') });
  expect(blocked).toEqual([]);
});
