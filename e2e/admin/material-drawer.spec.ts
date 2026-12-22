import { expect, test, type Page } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import {
  failMaterials,
  fakeMaterialId,
  fakeMaterials,
  fakeOwnerSession,
  holdMaterials,
  type FakeMaterial,
} from './fake-owner-session';

// The drawer of design/admin-desktop/05-a-fichas-con-tendencia.html, frames 2,
// 2b and 2c (odd/tasks/admin-costs-screens.md, S3 and S5), with the browser's
// clock at the artboard's day.
test.use({ timezoneId: 'America/Mexico_City' });
const NOW = new Date('2026-12-20T09:32:00-06:00');

const perTon = (validFrom: string, cents: number) => ({
  validFrom,
  cents,
  unit: 't' as const,
});

// Invented names and prices, after the artboard's examples: not partner data.
const LONG = 'Cemento CPC 30R';
const SHORT = 'Cemento CPC 30R RS';
const UNIT_CHANGE = 'Cemento CPC 40';
const NO_PRICE =
  'Aditivo reductor de agua de alto rango con retardante para clima cálido';
const LAST = 'Fibra 9';
const MATERIALS: readonly FakeMaterial[] = [
  {
    name: LONG,
    kind: 'cement',
    prices: [
      perTon('2027-01-01', 359000),
      perTon('2026-12-01', 345000),
      perTon('2026-09-01', 328000),
      perTon('2026-06-03', 315000),
      perTon('2026-03-01', 315000),
      perTon('2025-12-01', 308000),
      perTon('2025-09-01', 312000),
      perTon('2025-06-02', 301000),
      perTon('2025-03-03', 294000),
      perTon('2024-12-02', 288000),
      perTon('2024-09-02', 283000),
      perTon('2024-06-03', 278000),
      perTon('2024-04-01', 274000),
      perTon('2024-02-01', 270000),
    ],
  },
  {
    name: SHORT,
    kind: 'cement',
    prices: [
      perTon('2027-01-01', 359000),
      perTon('2026-12-01', 345000),
      perTon('2026-09-01', 328000),
      perTon('2026-06-03', 315000),
    ],
  },
  {
    name: UNIT_CHANGE,
    kind: 'cement',
    prices: [
      perTon('2026-06-20', 330000),
      { validFrom: '2026-11-01', cents: 24500, unit: 'bag', bagKg: '50' },
    ],
  },
  { name: NO_PRICE, kind: 'admixture', prices: [] },
  // Enough cards for the page to scroll.
  ...Array.from({ length: 9 }, (_, index): FakeMaterial => ({
    name: `Fibra ${index + 1}`,
    kind: 'fiber',
    prices: [{ validFrom: '2026-12-01', cents: 15000, unit: 'kg' }],
  })),
];
const idOf = (name: string) =>
  fakeMaterialId(MATERIALS.findIndex((material) => material.name === name));

const openPanel = async (
  page: Page,
  baseURL: string | undefined,
  path = '/insumos',
  width = 1280,
) => {
  await page.setViewportSize({ width, height: 800 });
  await blockExternalTraffic(page, baseURL ?? '');
  await page.clock.setFixedTime(NOW);
  await fakeOwnerSession(page, NOW);
  await fakeMaterials(page, MATERIALS);
  await page.goto(path);
};

const drawer = (page: Page) => page.getByRole('dialog');
const cardLink = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true });
const closeButton = (page: Page) =>
  drawer(page).getByRole('button', { name: 'Cerrar' });
const steps = (page: Page) => drawer(page).getByRole('listitem');

test('a click anywhere on a card opens its history', async ({
  page,
  baseURL,
}, testInfo) => {
  await openPanel(page, baseURL);
  const card = page.getByRole('listitem').filter({
    has: cardLink(page, SHORT),
  });
  // The corner of the card, far from the name.
  await card.click({ position: { x: 20, y: 150 } });

  await expect(
    page.getByRole('dialog', { name: SHORT, exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`\\?insumo=${idOf(SHORT)}$`));
  await expect(closeButton(page)).toBeFocused();
  await expect(drawer(page)).toHaveAccessibleDescription(
    'Cemento · se mezcla en kg',
  );
  await expect(
    drawer(page).getByText('por tonelada · desde el 1 dic 2026', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(steps(page)).toHaveCount(4);
  await expect(steps(page).nth(0)).toContainText('Entra en 12 días');
  await expect(steps(page).nth(1)).toContainText('+$170.00 sobre el anterior');
  await expect(steps(page).nth(3)).toContainText('Primer precio');
  await expect(drawer(page).getByText('%')).toHaveCount(0);
  // Nothing to collapse, and Agregar precio comes with its form (T4).
  await expect(drawer(page).getByRole('button')).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('drawer-short.png') });
});

test('the keyboard opens it, stays inside and returns to the card', async ({
  page,
  baseURL,
}) => {
  await openPanel(page, baseURL);
  await cardLink(page, LONG).focus();
  await page.keyboard.press('Enter');
  await expect(closeButton(page)).toBeFocused();
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.press('Tab');
    await expect(drawer(page).locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await expect(cardLink(page, LONG)).toBeFocused();
  await expect(page).toHaveURL(/\/insumos$/);
});

test('closing, Back and Forward keep the filter and the scroll position', async ({
  page,
  baseURL,
}) => {
  await openPanel(page, baseURL, '/insumos?filtro=fibras', 1024);
  // Low enough for the last card to need a scroll.
  await page.setViewportSize({ width: 1024, height: 500 });
  const scrollTop = () =>
    page.locator('main').evaluate((main) => main.scrollTop);
  await cardLink(page, LAST).scrollIntoViewIfNeeded();
  const before = await scrollTop();
  expect(before).toBeGreaterThan(0);
  const withDrawer = new RegExp(`\\?filtro=fibras&insumo=${idOf(LAST)}$`);

  await cardLink(page, LAST).click();
  await expect(page).toHaveURL(withDrawer);
  await expect(drawer(page)).toBeVisible();
  // Outside: the dimmed page, not the drawer.
  await page.mouse.click(300, 300);
  await expect(drawer(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/insumos\?filtro=fibras$/);
  await expect(cardLink(page, LAST)).toBeFocused();
  expect(await scrollTop()).toBe(before);

  await page.goForward();
  await expect(page.getByRole('dialog', { name: LAST })).toBeVisible();
  await expect(page).toHaveURL(withDrawer);
  await page.goBack();
  await expect(drawer(page)).toHaveCount(0);
  await expect(cardLink(page, LAST)).toBeFocused();
  expect(await scrollTop()).toBe(before);

  // Opened again and closed from inside: still one step back.
  await page.goForward();
  await closeButton(page).click();
  await expect(page).toHaveURL(/\/insumos\?filtro=fibras$/);

  // Another filter does not bring the drawer back.
  await page.getByRole('radio', { name: 'Todos · 13' }).click();
  await expect(page).toHaveURL(/\/insumos$/);
  await expect(drawer(page)).toHaveCount(0);
});

test('a reload keeps the drawer, and closing it still goes back', async ({
  page,
  baseURL,
}) => {
  await openPanel(page, baseURL);
  await cardLink(page, SHORT).click();
  await expect(drawer(page)).toBeVisible();
  const entries = await page.evaluate(() => window.history.length);
  await page.reload();
  await expect(page.getByRole('dialog', { name: SHORT })).toBeVisible();
  // Twice in a row leaves only one step.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/insumos$/);
  await expect(cardLink(page, SHORT)).toBeFocused();
  expect(await page.evaluate(() => window.history.length)).toBe(entries);
  await page.goForward();
  await expect(page.getByRole('dialog', { name: SHORT })).toBeVisible();
});

test('closing a direct link stays in the panel', async ({ page, baseURL }) => {
  await openPanel(
    page,
    baseURL,
    `/insumos?filtro=cemento&insumo=${idOf(SHORT)}`,
  );
  await expect(page.getByRole('dialog', { name: SHORT })).toBeVisible();
  const entries = await page.evaluate(() => window.history.length);
  await closeButton(page).click();
  await expect(drawer(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/insumos\?filtro=cemento$/);
  await expect(cardLink(page, SHORT)).toBeFocused();
  expect(await page.evaluate(() => window.history.length)).toBe(entries);
});

for (const [label, id] of [
  ['unknown', '00000000-0000-4000-8000-0000000000ff'],
  ['malformed', '12'],
] as const) {
  test(`${label} id: the drawer says that the material is not there`, async ({
    page,
    baseURL,
  }) => {
    await openPanel(page, baseURL, `/insumos?insumo=${id}`);
    await expect(
      drawer(page).getByText('No encontramos este insumo. Regresa a la lista.'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/insumos$/);
    // There is no card to return to.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Insumos' }),
    ).toBeFocused();
  });
}

test('it shows its shape while the list loads, and a failure with Reintentar', async ({
  page,
  baseURL,
}) => {
  await openPanel(page, baseURL, '/entrar');
  await failMaterials(page, 'server');
  const { release } = await holdMaterials(page);
  await page.goto(`/insumos?insumo=${idOf(SHORT)}`);
  await expect(drawer(page)).toHaveAccessibleDescription('Cargando el insumo…');
  await expect(drawer(page).locator('.skeleton-line')).not.toHaveCount(0);
  await release();

  const retry = drawer(page).getByRole('button', { name: 'Reintentar' });
  await retry.focus();
  await fakeMaterials(page, MATERIALS);
  await page.keyboard.press('Enter');
  await expect(
    drawer(page).getByRole('heading', { level: 2, name: SHORT }),
  ).toBeFocused();
  await expect(steps(page)).toHaveCount(4);
});

test('it follows the live read and keeps its data when a refresh fails', async ({
  page,
  baseURL,
}) => {
  await openPanel(page, baseURL, `/insumos?insumo=${idOf(NO_PRICE)}`);
  await expect(
    drawer(page).getByText('Aún no tiene precios.', { exact: true }),
  ).toBeVisible();
  const showTab = () =>
    page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  // The owner saves its first price on the phone.
  await fakeMaterials(
    page,
    MATERIALS.map((material) =>
      material.name === NO_PRICE
        ? {
            ...material,
            prices: [{ validFrom: '2026-12-20', cents: 9900, unit: 'l' }],
          }
        : material,
    ),
  );
  await showTab();
  await expect(steps(page)).toHaveCount(1);
  await expect(steps(page)).toContainText('$99.00 / L');

  await failMaterials(page, 'server');
  await showTab();
  await expect(page.getByText('No pudimos actualizar la lista')).toBeAttached();
  await expect(steps(page)).toContainText('$99.00 / L');
});

test('a filter that loses its materials leaves the address, not the drawer', async ({
  page,
  baseURL,
}) => {
  await openPanel(page, baseURL, '/insumos?filtro=fibras');
  await cardLink(page, LAST).click();
  await expect(drawer(page)).toBeVisible();
  // The fibers are gone, and the owner comes back to the tab.
  await fakeMaterials(page, MATERIALS.slice(0, 4));
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page).toHaveURL(new RegExp(`/insumos\\?insumo=${idOf(LAST)}$`));
  await expect(drawer(page)).toBeVisible();
  // The list opened it, so closing it is still one step back.
  await page.keyboard.press('Escape');
  await expect(drawer(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/insumos$/);
  await page.goForward();
  await expect(drawer(page)).toBeVisible();
});

test('a long history expands by year in place and collapses again', async ({
  page,
  baseURL,
}, testInfo) => {
  await openPanel(page, baseURL);
  await cardLink(page, LONG).click();
  const year = (name: string) =>
    drawer(page).getByRole('heading', { level: 4, name, exact: true });
  await expect(year('2026 · 3 precios')).toBeVisible();
  await expect(year('2025 · 4 precios')).toHaveCount(0);
  await expect(steps(page)).toHaveCount(5);
  await page.screenshot({
    path: testInfo.outputPath('drawer-long-collapsed.png'),
  });

  const more = drawer(page).getByRole('button', {
    name: 'Mostrar 9 precios anteriores',
  });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(year('2025 · 4 precios')).toBeFocused();
  await expect(year('2024 · 5 precios')).toBeVisible();
  await expect(steps(page).filter({ hasText: '3 mar 2025' })).toBeInViewport();
  await expect(steps(page)).toHaveCount(14);
  await expect(steps(page).filter({ hasText: '1 dic 2025' })).toContainText(
    '−$40.00 bajo el anterior',
  );
  await expect(steps(page).filter({ hasText: '3 jun 2026' })).toContainText(
    'Igual que el anterior',
  );
  // The whole body scrolls: no list has a scroll of its own.
  expect(
    await drawer(page)
      .locator('ol, section')
      .evaluateAll((blocks) =>
        blocks.every((block) => block.scrollHeight <= block.clientHeight + 1),
      ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('drawer-long-expanded.png'),
  });

  const less = drawer(page).getByRole('button', { name: 'Mostrar menos' });
  await expect(less).toHaveAttribute('aria-expanded', 'true');
  await less.click();
  await expect(steps(page)).toHaveCount(5);
  await expect(more).toBeFocused();
  await expect(more).toBeInViewport();
});

test('a unit change has no amount, and each price says its unit (S5)', async ({
  page,
  baseURL,
}, testInfo) => {
  await openPanel(page, baseURL);
  await cardLink(page, UNIT_CHANGE).click();
  await expect(steps(page)).toHaveCount(2);
  await expect(steps(page).nth(0)).toContainText('$245.00 / bulto de 50 kg');
  await expect(steps(page).nth(0)).toContainText('Cambió la unidad de compra');
  await expect(steps(page).nth(1)).toContainText('$3,300.00 / t');
  await expect(drawer(page).getByText(/el anterior/)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('drawer-unit-change.png'),
  });
});

test('at 1024 px it fits, and a long name wraps', async ({
  page,
  baseURL,
}, testInfo) => {
  await openPanel(page, baseURL, `/insumos?insumo=${idOf(LONG)}`, 1024);
  await expect(steps(page)).toHaveCount(5);
  expect(await drawer(page).boundingBox()).toEqual({
    x: 1024 - 480,
    y: 56,
    width: 480,
    height: 800 - 56,
  });
  await page.screenshot({ path: testInfo.outputPath('drawer-1024.png') });

  await page.goto(`/insumos?insumo=${idOf(NO_PRICE)}`);
  const title = drawer(page).getByRole('heading', { level: 2, name: NO_PRICE });
  await expect(title).toBeVisible();
  expect(
    await title.evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth &&
        element.clientHeight >
          2 * parseFloat(getComputedStyle(element).fontSize),
    ),
  ).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('drawer-no-price.png') });
});
