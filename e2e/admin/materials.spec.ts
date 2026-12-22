import { expect, test, type Page, type Route } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import {
  failMaterials,
  fakeMaterialId,
  fakeMaterials,
  fakeOwnerSession,
  holdMaterials,
  type FakeMaterial,
} from './fake-owner-session';

// Insumos of design/admin-desktop/05-a-fichas-con-tendencia.html, frames 1d
// and 1e (odd/tasks/admin-costs-screens.md, S2, S4, S5, S6 and S10), with the
// browser's clock at the artboard's day.
test.use({ timezoneId: 'America/Mexico_City' });
const NOW = new Date('2026-12-20T09:32:00-06:00');

// Invented names and prices, after the artboard's examples: not partner data.
const MATERIALS: readonly FakeMaterial[] = [
  {
    name: 'Aditivo reductor de agua',
    kind: 'admixture',
    prices: [],
  },
  {
    name: 'Agua',
    kind: 'water',
    prices: [{ validFrom: '2026-06-15', cents: 3800, unit: 'm3' }],
  },
  {
    name: 'Arena de río',
    kind: 'aggregate',
    prices: [
      { validFrom: '2026-05-05', cents: 39500, unit: 'm3' },
      { validFrom: '2026-10-15', cents: 42000, unit: 'm3' },
    ],
  },
  {
    name: 'Arena triturada',
    kind: 'aggregate',
    prices: [
      { validFrom: '2026-08-01', cents: 41000, unit: 'm3' },
      { validFrom: '2026-11-14', cents: 39000, unit: 'm3' },
    ],
  },
  {
    name: 'Cemento CPC 30R',
    kind: 'cement',
    prices: [
      { validFrom: '2026-06-03', cents: 315000, unit: 't' },
      { validFrom: '2026-09-01', cents: 328000, unit: 't' },
      { validFrom: '2026-12-01', cents: 345000, unit: 't' },
      { validFrom: '2027-01-01', cents: 359000, unit: 't' },
    ],
  },
  {
    name: 'Cemento CPC 40',
    kind: 'cement',
    prices: [
      { validFrom: '2026-06-20', cents: 330000, unit: 't' },
      { validFrom: '2026-11-01', cents: 24500, unit: 'bag', bagKg: '50' },
    ],
  },
  {
    name: 'Curador',
    kind: 'admixture',
    prices: [{ validFrom: '2026-08-10', cents: 4500, unit: 'l' }],
  },
  {
    name: 'Fibra de polipropileno',
    kind: 'fiber',
    prices: [
      { validFrom: '2026-06-05', cents: 15000, unit: 'kg' },
      { validFrom: '2026-11-25', cents: 16500, unit: 'kg' },
    ],
  },
  {
    name: 'Gravilla de sello',
    kind: 'aggregate',
    prices: [{ validFrom: '2026-07-10', cents: 53000, unit: 'm3' }],
  },
];

const open = async (
  page: Page,
  baseURL: string | undefined,
  { width, path = '/insumos' }: { width: number; path?: string },
) => {
  await page.setViewportSize({ width, height: 800 });
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await page.clock.setFixedTime(NOW);
  await fakeOwnerSession(page, NOW);
  return {
    blocked,
    goto: () => page.goto(path),
  };
};

const grid = (page: Page) => page.getByRole('list', { name: 'Insumos' });
const names = (page: Page) =>
  grid(page).getByRole('heading', { level: 2 }).allTextContents();
const chip = (page: Page, name: string) =>
  page
    .getByRole('radiogroup', { name: 'Filtrar insumos' })
    .getByRole('radio', { name, exact: true });

/** The owner comes back to the browser tab. */
const showTab = (page: Page) =>
  page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

for (const [width, perRow] of [
  [1280, 4],
  [1024, 3],
] as const) {
  test(`at ${width} px the grid has ${perRow} cards per row, by kind and name`, async ({
    page,
    baseURL,
  }, testInfo) => {
    const panel = await open(page, baseURL, { width });
    await fakeMaterials(page, MATERIALS);
    await panel.goto();

    const cards = grid(page).getByRole('listitem');
    await expect(cards).toHaveCount(MATERIALS.length);
    await expect(page.getByText('9 insumos', { exact: true })).toBeVisible();
    expect(await names(page)).toEqual([
      'Cemento CPC 30R',
      'Cemento CPC 40',
      'Arena de río',
      'Arena triturada',
      'Gravilla de sello',
      'Agua',
      'Aditivo reductor de agua',
      'Curador',
      'Fibra de polipropileno',
    ]);
    const boxes = await cards.evaluateAll((items) =>
      items.map((item) => {
        const { top, left, right } = item.getBoundingClientRect();
        return { top, left, right };
      }),
    );
    const first = boxes[0];
    expect(boxes.filter((box) => box.top === first?.top)).toHaveLength(perRow);
    expect(boxes[perRow]?.left).toBe(first?.left);
    // Nothing is cut at the right of the page.
    expect(Math.max(...boxes.map((box) => box.right))).toBeLessThanOrEqual(
      width,
    );

    const cement = cards.first();
    await expect(cement.getByText('$3,450.00', { exact: true })).toBeVisible();
    await expect(
      cement.getByText('por tonelada sin IVA', { exact: true }),
    ).toBeVisible();
    await expect(
      cement.getByRole('img', {
        name: 'Subió de $3,150.00 a $3,450.00 desde jun 2026. Programado: $3,590.00 desde el 1 ene 2027',
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      cement.getByText('Precio de hace 19 días', { exact: true }),
    ).toBeVisible();
    // Bought by the ton, then by the bag: no amount compares them (S5).
    await expect(
      cards.nth(1).getByText('Cambió la unidad de compra', { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`materials-${width}.png`),
    });
    expect(panel.blocked).toEqual([]);
  });
}

test('the filters choose the cards and stay in the address', async ({
  page,
  baseURL,
}, testInfo) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await fakeMaterials(page, MATERIALS);
  await panel.goto();

  await expect(chip(page, 'Todos · 9')).toBeChecked();
  await expect(page.getByRole('radio')).toHaveText([
    'Todos · 9',
    'Para revisar · 4',
    'Cemento · 2',
    'Agregados · 3',
    'Agua · 1',
    'Aditivos · 2',
    'Fibras · 1',
  ]);
  expect((await chip(page, 'Todos · 9').boundingBox())?.height).toBe(44);

  await chip(page, 'Para revisar · 4').click();
  await expect(page).toHaveURL(/\/insumos\?filtro=revisar$/);
  await expect(
    page.getByText('Precios de hace más de 90 días y sin precio.', {
      exact: true,
    }),
  ).toBeVisible();
  const toReview = [
    'Gravilla de sello',
    'Agua',
    'Aditivo reductor de agua',
    'Curador',
  ];
  expect(await names(page)).toEqual(toReview);
  await page.screenshot({ path: testInfo.outputPath('materials-review.png') });

  await page.reload();
  await expect(chip(page, 'Para revisar · 4')).toBeChecked();
  expect(await names(page)).toEqual(toReview);

  // The arrow keys move and choose, as in any radio group.
  await chip(page, 'Para revisar · 4').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/\/insumos\?filtro=cemento$/);
  await expect(chip(page, 'Cemento · 2')).toBeFocused();
  expect(await names(page)).toEqual(['Cemento CPC 30R', 'Cemento CPC 40']);

  await chip(page, 'Todos · 9').click();
  await expect(page).toHaveURL(/\/insumos$/);
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);
  expect(panel.blocked).toEqual([]);
});

test('a filter the panel does not know shows every material', async ({
  page,
  baseURL,
}) => {
  const panel = await open(page, baseURL, {
    width: 1280,
    path: '/insumos?filtro=nada',
  });
  await fakeMaterials(page, MATERIALS);
  await panel.goto();
  await expect(chip(page, 'Todos · 9')).toBeChecked();
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);
});

test('the page announces that it is loading and shows the shape of the grid', async ({
  page,
  baseURL,
}, testInfo) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await fakeMaterials(page, MATERIALS);
  const held: Route[] = [];
  await page.route('**/rest/v1/materials?*', (route) => {
    held.push(route);
  });
  await panel.goto();
  await expect(page.getByRole('status')).toHaveText('Cargando tus insumos…');
  await expect(page.locator('.material-card--loading')).toHaveCount(8);
  await page.screenshot({ path: testInfo.outputPath('materials-loading.png') });
  await Promise.all(held.map((route) => route.fallback()));
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('a company with no materials sees what goes in the list', async ({
  page,
  baseURL,
}, testInfo) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await panel.goto();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Aún no tienes insumos' }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('materials-empty.png') });
  await expect(page.getByRole('radiogroup')).toHaveCount(0);
  await expect(grid(page)).toHaveCount(0);
  expect(panel.blocked).toEqual([]);
});

test('a first load that fails offers to retry', async ({ page, baseURL }) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await failMaterials(page, 'server');
  await panel.goto();

  const alert = page.getByRole('alert');
  await expect(
    alert.getByText('No pudimos cargar tus insumos', { exact: true }),
  ).toBeVisible();
  await expect(
    alert.getByText('Algo salió mal. Intenta de nuevo.', { exact: true }),
  ).toBeVisible();

  await fakeMaterials(page, MATERIALS);
  await alert.getByRole('button', { name: 'Reintentar' }).click();
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);
  await expect(alert).toHaveCount(0);
});

test('a refresh with no connection keeps the cards and says from when they are', async ({
  page,
  baseURL,
}, testInfo) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await fakeMaterials(page, MATERIALS);
  await panel.goto();
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);

  await page.clock.setFixedTime(new Date('2026-12-20T10:05:00-06:00'));
  await failMaterials(page, 'offline');
  await showTab(page);
  const notice = page
    .getByRole('status')
    .filter({ hasText: 'No pudimos actualizar la lista' });
  // supabase-js tries a read again for about 7 seconds before it gives up.
  await expect(
    notice.getByText(
      'No hay conexión. Revisa tu internet e intenta de nuevo. Ves lo que cargaste a las 9:32.',
      { exact: true },
    ),
  ).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: testInfo.outputPath('materials-stale.png') });
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);

  await fakeMaterials(page, MATERIALS.slice(1));
  await notice.getByRole('button', { name: 'Reintentar' }).click();
  await expect(notice).toHaveCount(0);
  await expect(grid(page).getByRole('listitem')).toHaveCount(8);
});

test('coming back to the tab reads the prices again (S10)', async ({
  page,
  baseURL,
}) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await fakeMaterials(page, MATERIALS.slice(1, 2));
  await panel.goto();
  await expect(
    page.getByText('Precio de hace 6 meses · revísalo', { exact: true }),
  ).toBeVisible();

  // The owner saves today's price on the phone.
  await fakeMaterials(page, [
    {
      name: 'Agua',
      kind: 'water',
      prices: [
        { validFrom: '2026-06-15', cents: 3800, unit: 'm3' },
        { validFrom: '2026-12-20', cents: 4100, unit: 'm3' },
      ],
    },
  ]);
  await showTab(page);
  await expect(page.getByText('$41.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Precio de hoy', { exact: true })).toBeVisible();
});

test('at local midnight a scheduled price becomes the current one', async ({
  page,
  baseURL,
}) => {
  const lateEvening = new Date('2026-12-20T23:59:30-06:00');
  await page.clock.install({ time: lateEvening });
  await blockExternalTraffic(page, baseURL ?? '');
  await fakeOwnerSession(page, lateEvening);
  await fakeMaterials(page, [
    {
      name: 'Agua',
      kind: 'water',
      prices: [
        { validFrom: '2026-12-01', cents: 3800, unit: 'm3' },
        { validFrom: '2026-12-21', cents: 4100, unit: 'm3' },
      ],
    },
  ]);
  await page.goto('/insumos');
  await expect(page.getByText('$38.00', { exact: true })).toBeVisible();
  await page.clock.runFor(31_000);
  await expect(page.getByText('$41.00', { exact: true })).toBeVisible();
});

const heading = (page: Page) =>
  page.getByRole('heading', { level: 1, name: 'Insumos' });

test('retrying a failed first load keeps the focus, then moves it to the heading', async ({
  page,
  baseURL,
}) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await failMaterials(page, 'server');
  await panel.goto();
  const retry = page.getByRole('button', { name: 'Reintentar' });
  await retry.focus();

  await fakeMaterials(page, MATERIALS);
  const { held, release } = await holdMaterials(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => held.length).toBe(1);
  await expect(retry).toBeFocused();
  await expect(retry).toBeDisabled();

  await release();
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);
  await expect(heading(page)).toBeFocused();
});

test('a refresh retry that works moves the focus to the heading, unless it went elsewhere', async ({
  page,
  baseURL,
}) => {
  const panel = await open(page, baseURL, { width: 1280 });
  await fakeMaterials(page, MATERIALS);
  await panel.goto();
  await expect(grid(page).getByRole('listitem')).toHaveCount(9);
  const retry = page.getByRole('button', { name: 'Reintentar' });

  await failMaterials(page, 'server');
  await showTab(page);
  await retry.focus();
  await fakeMaterials(page, MATERIALS);
  await page.keyboard.press('Enter');
  await expect(retry).toHaveCount(0);
  await expect(heading(page)).toBeFocused();

  await failMaterials(page, 'server');
  await showTab(page);
  await retry.focus();
  await fakeMaterials(page, MATERIALS);
  const { held, release } = await holdMaterials(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => held.length).toBe(1);
  await chip(page, 'Todos · 9').focus();
  await release();
  await expect(retry).toHaveCount(0);
  await expect(chip(page, 'Todos · 9')).toBeFocused();
});

test('a kind with no materials leaves the address once the list loaded', async ({
  page,
  baseURL,
}) => {
  const id = fakeMaterialId(0);
  const panel = await open(page, baseURL, {
    width: 1280,
    path: `/insumos?filtro=otros&insumo=${id}`,
  });
  await failMaterials(page, 'server');
  await panel.goto();
  // Nothing says yet which kinds there are.
  await expect(
    page.getByRole('button', { name: 'Reintentar', includeHidden: true }),
  ).not.toHaveCount(0);
  await expect(page).toHaveURL(/filtro=otros/);

  await fakeMaterials(page, MATERIALS);
  const { held, release } = await holdMaterials(page);
  await page.reload();
  await expect.poll(() => held.length).toBe(1);
  await expect(page).toHaveURL(/filtro=otros/);
  await release();
  await expect(page).toHaveURL(new RegExp(`/insumos\\?insumo=${id}$`));

  await page.goto('/insumos?filtro=otros');
  await expect(page).toHaveURL(/\/insumos$/);
  await expect(chip(page, 'Todos · 9')).toBeChecked();
});
