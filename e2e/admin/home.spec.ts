import { expect, test, type Page } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import { fakeMaterialsServer } from './fake-materials-server';
import {
  failMaterials,
  failMixDesigns,
  fakeMaterialId,
  fakeMaterials,
  fakeMixDesigns,
  fakeOwnerSession,
  holdMaterials,
  holdMixDesigns,
  type FakeMaterial,
} from './fake-owner-session';

// Inicio of design/admin-desktop/07-inicio.html with "Necesita tu atención"
// (odd/tasks/admin-costs-screens.md, S4, S5, S9 and S10), with the browser's
// clock at the artboard's day.
test.use({ timezoneId: 'America/Mexico_City' });
const NOW = new Date('2026-12-20T09:32:00-06:00');

// Invented names and prices, after the artboard's examples: not partner data.
const NO_PRICE: FakeMaterial = {
  name: 'Aditivo reductor de agua',
  kind: 'admixture',
  prices: [],
};
const UP_TO_DATE: readonly FakeMaterial[] = [
  {
    name: 'Cemento CPC 30R',
    kind: 'cement',
    prices: [
      { validFrom: '2026-06-03', cents: 315000, unit: 't' },
      { validFrom: '2026-12-01', cents: 345000, unit: 't' },
      { validFrom: '2027-01-01', cents: 359000, unit: 't' },
    ],
  },
  {
    name: 'Fibra metálica',
    kind: 'fiber',
    prices: [
      { validFrom: '2026-09-15', cents: 3600, unit: 'kg' },
      { validFrom: '2026-12-10', cents: 3800, unit: 'kg' },
    ],
  },
  {
    name: 'Superfluidificante',
    kind: 'admixture',
    prices: [
      { validFrom: '2026-11-05', cents: 9200, unit: 'l' },
      { validFrom: '2027-01-01', cents: 9600, unit: 'l' },
    ],
  },
];
const MIXED: readonly FakeMaterial[] = [
  NO_PRICE,
  {
    name: 'Agua',
    kind: 'water',
    prices: [{ validFrom: '2026-06-15', cents: 3800, unit: 'm3' }],
  },
  {
    name: 'Gravilla de sello',
    kind: 'aggregate',
    prices: [{ validFrom: '2026-07-10', cents: 53000, unit: 'm3' }],
  },
  ...UP_TO_DATE,
];

const open = async (
  page: Page,
  baseURL: string | undefined,
  {
    width = 1280,
    mixDesigns = 3,
  }: { width?: number; mixDesigns?: number } = {},
) => {
  await page.setViewportSize({ width, height: 900 });
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await page.clock.setFixedTime(NOW);
  await fakeOwnerSession(page, NOW);
  await fakeMixDesigns(page, mixDesigns);
  return blocked;
};

const title = (page: Page) =>
  page.getByRole('heading', { level: 1, name: 'Hola, Laura' });
const attention = (page: Page) =>
  page.getByRole('region', { name: 'Necesita tu atención' });
const plant = (page: Page) => page.getByRole('region', { name: 'Tu planta' });
const figure = (page: Page, name: string) =>
  plant(page)
    .getByRole('listitem')
    .filter({
      has: page.getByRole('heading', { level: 3, name, exact: true }),
    });
const drawer = (page: Page) => page.getByRole('dialog');

/** The owner comes back to the browser tab. */
const showTab = (page: Page) =>
  page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

for (const width of [1280, 1024]) {
  test(`at ${width} px Inicio shows what needs attention, the figures and the prices`, async ({
    page,
    baseURL,
  }, testInfo) => {
    const blocked = await open(page, baseURL, { width });
    await fakeMaterials(page, MIXED);
    await page.goto('/');

    await expect(title(page)).toBeVisible();
    await expect(attention(page).getByRole('heading', { level: 3 })).toHaveText(
      ['Aditivo reductor de agua', 'Agua', 'Gravilla de sello'],
    );
    for (const [name, value] of [
      ['Insumos', '6'],
      ['Sin precio', '1'],
      ['Para revisar', '3'],
      ['Mezclas activas', '3'],
    ] as const) {
      await expect(
        figure(page, name).getByText(value, { exact: true }),
      ).toBeVisible();
    }
    // The four figures share one row, and nothing is cut at the right.
    const boxes = await plant(page)
      .getByRole('listitem')
      .evaluateAll((items) =>
        items.map((item) => {
          const { top, right } = item.getBoundingClientRect();
          return { top, right };
        }),
      );
    expect(new Set(boxes.map((box) => box.top)).size).toBe(1);
    expect(Math.max(...boxes.map((box) => box.right))).toBeLessThanOrEqual(
      width,
    );
    const latest = page.getByRole('region', {
      name: 'Último cambio de precio',
    });
    await expect(
      latest.getByText('por kg sin IVA · desde el 10 dic 2026', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      latest.getByText('+$2.00 sobre el anterior', { exact: true }),
    ).toBeVisible();
    const scheduled = page.getByRole('region', {
      name: 'Próximos precios programados 2 precios',
    });
    await expect(scheduled.getByRole('heading', { level: 3 })).toHaveText([
      'Cemento CPC 30R',
      'Superfluidificante',
    ]);
    await page.screenshot({
      path: testInfo.outputPath(`home-${width}.png`),
    });
    expect(blocked).toEqual([]);
  });
}

test('a row opens its drawer; Back and the close button both return to Inicio', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await fakeMaterials(page, MIXED);
  await page.goto('/');

  const row = attention(page).getByRole('listitem').nth(1);
  // Anywhere on the row, far from the name.
  await row.click({ position: { x: 500, y: 20 } });
  await expect(
    page.getByRole('dialog', { name: 'Agua', exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(
    new RegExp(`/insumos\\?insumo=${fakeMaterialId(1)}$`),
  );
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(attention(page).getByRole('listitem')).toHaveCount(3);

  await attention(page)
    .getByRole('link', { name: 'Agua', exact: true })
    .click();
  await drawer(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(drawer(page)).toHaveCount(0);
  await expect(attention(page).getByRole('listitem')).toHaveCount(3);

  // The other ways in come back too.
  await figure(page, 'Sin precio').getByRole('link').click();
  await expect(
    page.getByRole('dialog', { name: NO_PRICE.name, exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  await figure(page, 'Para revisar').getByRole('link').click();
  await expect(page).toHaveURL(/\/insumos\?filtro=revisar$/);
  await page.goBack();
  await expect(title(page)).toBeVisible();
  await figure(page, 'Mezclas activas').getByRole('link').click();
  await expect(page).toHaveURL(/\/mezclas$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Mezclas' }),
  ).toBeVisible();
  await page.goBack();
  await expect(title(page)).toBeVisible();
});

const region = (page: Page, name: string) => page.getByRole('region', { name });
/** Every kind of link of Inicio that opens a material, and where it is. */
const OPENERS = {
  'a row that needs attention': (page: Page) =>
    attention(page).getByRole('link', { name: 'Agua', exact: true }),
  'the latest change': (page: Page) =>
    region(page, 'Último cambio de precio').getByRole('link'),
  // The same material as in other parts: the focus returns to this one.
  'a scheduled price': (page: Page) =>
    region(page, 'Próximos precios programados').getByRole('link', {
      name: 'Superfluidificante',
    }),
  'the figure of the only one without a price': (page: Page) =>
    figure(page, 'Sin precio').getByRole('link'),
};
const CLOSES = {
  'the close button': (page: Page) =>
    drawer(page).getByRole('button', { name: 'Cerrar' }).click(),
  Escape: (page: Page) => page.keyboard.press('Escape'),
  Back: (page: Page) => page.goBack(),
};

for (const [way, close] of Object.entries(CLOSES)) {
  test(`${way} returns the focus to the link of Inicio that opened the material`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL);
    await fakeMaterials(page, MIXED);
    await page.goto('/');
    for (const [name, opener] of Object.entries(OPENERS)) {
      await test.step(name, async () => {
        await opener(page).focus();
        await page.keyboard.press('Enter');
        await expect(drawer(page)).toBeVisible();
        await close(page);
        await expect(page).toHaveURL(/\/$/);
        await expect(opener(page)).toBeFocused();
        await expect(opener(page)).toBeInViewport();
      });
    }
  });
}

test('while Inicio reads again the focus waits on its title, and never moves on its own later', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await fakeMaterials(page, MIXED);
  await page.goto('/');
  const opener = OPENERS['a row that needs attention'](page);
  await opener.click();
  await expect(drawer(page)).toBeVisible();
  const { release } = await holdMaterials(page);
  await page.keyboard.press('Escape');
  await expect(title(page)).toBeFocused();
  await release();
  await expect(opener).toBeFocused();

  // A page opened from the navigation takes no focus.
  const nav = page.getByRole('navigation', { name: 'Secciones' });
  await nav.getByRole('link', { name: 'Insumos' }).click();
  await nav.getByRole('link', { name: 'Inicio' }).click();
  await expect(opener).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Inicio' })).toBeFocused();
});

test('Cancelar returns to the material, and then to its row; a row that is gone gives the focus to the title', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await fakeMaterialsServer(page, MIXED);
  await page.goto('/');
  const row = attention(page).getByRole('link', { name: NO_PRICE.name });
  await row.click();
  const add = drawer(page).getByRole('button', { name: 'Agregar precio' });
  await add.click();
  await drawer(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(add).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(row).toBeFocused();

  await row.click();
  await add.click();
  await drawer(page).getByLabel('Precio sin IVA').fill('18.50');
  await drawer(page).getByRole('radio', { name: 'litro', exact: true }).click();
  await drawer(page).getByRole('button', { name: 'Guardar precio' }).click();
  await expect(
    drawer(page).getByText(`Guardaste el precio de ${NO_PRICE.name}`),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(attention(page).getByRole('listitem')).toHaveCount(2);
  await expect(title(page)).toBeFocused();
});

test('a drawer opened by its address closes to Insumos, not out of the panel', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await fakeMaterials(page, MIXED);
  await page.goto('/');
  await expect(title(page)).toBeVisible();
  await page.goto(`/insumos?insumo=${fakeMaterialId(1)}`);
  await drawer(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(page).toHaveURL(/\/insumos$/);
});

test('a missing price is added from Inicio and leaves the list', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await fakeMaterialsServer(page, MIXED);
  await page.goto('/');
  await attention(page).getByRole('link', { name: NO_PRICE.name }).click();
  await drawer(page).getByRole('button', { name: 'Agregar precio' }).click();
  await drawer(page).getByLabel('Precio sin IVA').fill('18.50');
  await drawer(page).getByRole('radio', { name: 'litro', exact: true }).click();
  await drawer(page).getByRole('button', { name: 'Guardar precio' }).click();
  await expect(
    drawer(page).getByText(`Guardaste el precio de ${NO_PRICE.name}`),
  ).toBeVisible();
  await drawer(page).getByRole('button', { name: 'Cerrar' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(attention(page).getByRole('heading', { level: 3 })).toHaveText([
    'Agua',
    'Gravilla de sello',
  ]);
  await expect(
    figure(page, 'Sin precio').getByText(
      'Todos tus insumos tienen precio vigente.',
      { exact: true },
    ),
  ).toBeVisible();
});

test('nothing needs attention', async ({ page, baseURL }, testInfo) => {
  const blocked = await open(page, baseURL);
  await fakeMaterials(page, UP_TO_DATE);
  await page.goto('/');
  await expect(
    figure(page, 'Sin precio').getByText(
      'Todos tus insumos tienen precio vigente.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    figure(page, 'Para revisar').getByText('No tienes insumos por revisar.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(attention(page)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('home-nothing-pending.png'),
  });
  expect(blocked).toEqual([]);
});

test('a company with no materials starts with the first one', async ({
  page,
  baseURL,
}, testInfo) => {
  const blocked = await open(page, baseURL, { mixDesigns: 0 });
  const server = await fakeMaterialsServer(page, []);
  await page.goto('/');
  const start = page.getByRole('region', { name: 'Empieza por tus insumos' });
  await expect(start).toBeVisible();
  await expect(plant(page)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('home-no-materials.png') });

  const add = start.getByRole('link', { name: 'Agregar insumo' });
  expect((await add.boundingBox())?.height).toBe(44);
  await add.click();
  await expect(page).toHaveURL(/\/insumos\?nuevo=insumo$/);
  await drawer(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(start).toBeVisible();
  await expect(add).toBeFocused();

  await add.click();
  await drawer(page).getByLabel('Nombre').fill('Arena de río');
  await drawer(page)
    .getByRole('radio', { name: 'Agregado', exact: true })
    .click();
  await drawer(page).getByRole('radio', { name: 'kg', exact: true }).click();
  await drawer(page).getByRole('button', { name: 'Guardar insumo' }).click();
  await drawer(page).getByRole('button', { name: 'Ahora no' }).click();
  await drawer(page).getByRole('button', { name: 'Cerrar' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    attention(page).getByRole('link', { name: 'Arena de río' }),
  ).toBeVisible();
  // Where to start is gone, now that there is something to sum up.
  await expect(title(page)).toBeFocused();
  await expect(
    figure(page, 'Mezclas activas').getByText('0', { exact: true }),
  ).toBeVisible();
  expect(server.inserts).toHaveLength(1);
  expect(blocked).toEqual([]);
});

test('Inicio announces that it is loading and shows its shape', async ({
  page,
  baseURL,
}, testInfo) => {
  await open(page, baseURL);
  await fakeMaterials(page, MIXED);
  const { release } = await holdMaterials(page);
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText(
    'Cargando los datos de tu planta…',
  );
  await page.screenshot({ path: testInfo.outputPath('home-loading.png') });
  await release();
  await expect(attention(page)).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('a first load that fails offers to retry both reads, then moves the focus', async ({
  page,
  baseURL,
}, testInfo) => {
  await open(page, baseURL);
  await failMaterials(page, 'server');
  await failMixDesigns(page, 'server');
  await page.goto('/');
  const alert = page.getByRole('alert');
  await expect(
    alert.getByText('No pudimos cargar los datos de tu planta', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(plant(page)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('home-failed.png') });

  await fakeMaterials(page, MIXED);
  await fakeMixDesigns(page, 3);
  const retry = alert.getByRole('button', { name: 'Reintentar' });
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(
    figure(page, 'Insumos').getByText('6', { exact: true }),
  ).toBeVisible();
  await expect(
    figure(page, 'Mezclas activas').getByText('3', { exact: true }),
  ).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(title(page)).toBeFocused();
});

test('Reintentar never tells the failure of a part that is loading again', async ({
  page,
  baseURL,
}, testInfo) => {
  await open(page, baseURL);
  await failMaterials(page, 'server');
  await failMixDesigns(page, 'server');
  await page.goto('/');
  const alert = page.getByRole('alert');
  await expect(alert).toHaveCount(1);

  await fakeMaterials(page, MIXED);
  await fakeMixDesigns(page, 3);
  const { release } = await holdMixDesigns(page);
  await alert.getByRole('button', { name: 'Reintentar' }).click();
  await expect(figure(page, 'Insumos')).toContainText('6');
  await expect(figure(page, 'Mezclas activas')).toContainText(
    'Cargando tus mezclas…',
  );
  await expect(page.getByText(/No pudimos/)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('home-retrying.png') });
  await release();
  await expect(figure(page, 'Mezclas activas')).toContainText('3');
  await expect(page.getByText(/No pudimos/)).toHaveCount(0);
});

test('two reads that fail for different reasons tell both', async ({
  page,
  baseURL,
}, testInfo) => {
  await open(page, baseURL);
  await failMaterials(page, 'refused');
  await failMixDesigns(page, 'server');
  await page.goto('/');
  const alert = page.getByRole('alert');
  await expect(
    alert.getByText(
      'Insumos: No tienes permiso para hacer esto. Si cambió tu rol, vuelve a entrar. Mezclas: Algo salió mal. Intenta de nuevo.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(alert).toHaveCount(1);
  await expect(alert.getByRole('button', { name: 'Reintentar' })).toHaveCount(
    1,
  );
  await page.screenshot({
    path: testInfo.outputPath('home-two-reasons.png'),
  });
});

// At the size of frame 4 of the drawing, to compare them side by side.
test('Inicio shows in the dark theme', async ({ page, baseURL }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, baseURL, { width: 1024 });
  for (const [name, materials] of [
    ['home-dark-1024', UP_TO_DATE],
    ['home-dark-attention-1024', MIXED],
  ] as const) {
    await fakeMaterials(page, materials);
    await page.goto('/');
    await expect(figure(page, 'Insumos')).toContainText(
      String(materials.length),
    );
    // --color-background and --color-text-primary of the dark theme.
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      'rgb(23, 22, 20)',
    );
    await expect(title(page)).toHaveCSS('color', 'rgb(242, 238, 227)');
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
  }
});

test('a refresh with no connection keeps Inicio and says from when it is', async ({
  page,
  baseURL,
}, testInfo) => {
  await open(page, baseURL);
  await fakeMaterials(page, MIXED);
  await page.goto('/');
  await expect(attention(page).getByRole('listitem')).toHaveCount(3);
  await expect(figure(page, 'Mezclas activas')).toContainText('3');

  await page.clock.setFixedTime(new Date('2026-12-20T10:05:00-06:00'));
  await failMaterials(page, 'offline');
  await failMixDesigns(page, 'offline');
  await showTab(page);
  const notice = page
    .getByRole('status')
    .filter({ hasText: 'No pudimos actualizar los datos de tu planta' });
  // supabase-js tries a read again for about 7 seconds before it gives up.
  await expect(
    notice.getByText(
      'No hay conexión. Revisa tu internet e intenta de nuevo. Ves lo que cargaste a las 9:32.',
      { exact: true },
    ),
  ).toBeVisible({ timeout: 15_000 });
  await expect(attention(page).getByRole('listitem')).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('home-stale.png') });

  await fakeMaterials(page, UP_TO_DATE);
  await fakeMixDesigns(page, 4);
  await notice.getByRole('button', { name: 'Reintentar' }).click();
  await expect(notice).toHaveCount(0);
  await expect(attention(page)).toHaveCount(0);
  await expect(figure(page, 'Mezclas activas')).toContainText('4');
});

test('a read of the mix designs that fails hides nothing else', async ({
  page,
  baseURL,
}, testInfo) => {
  await open(page, baseURL);
  await fakeMaterials(page, MIXED);
  await failMixDesigns(page, 'server');
  await page.goto('/');
  const alert = page.getByRole('alert');
  await expect(
    alert.getByText('No pudimos cargar tus mezclas', { exact: true }),
  ).toBeVisible();
  await expect(attention(page).getByRole('listitem')).toHaveCount(3);
  await expect(figure(page, 'Insumos')).toContainText('6');
  await expect(figure(page, 'Mezclas activas')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('home-one-failed.png') });

  await fakeMixDesigns(page, 3);
  await alert.getByRole('button', { name: 'Reintentar' }).click();
  await expect(figure(page, 'Mezclas activas')).toContainText('3');
  await expect(alert).toHaveCount(0);
});

test('coming back to the tab reads what was saved on the phone, once per visit (S10)', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  const server = await fakeMaterialsServer(page, MIXED);
  await page.goto('/');
  await expect(attention(page).getByRole('listitem')).toHaveCount(3);
  // The materials and their prices.
  expect(server.state.reads).toBe(2);

  server.addPrice(fakeMaterialId(0), '2026-12-20', 185000);
  await fakeMixDesigns(page, 4);
  await showTab(page);
  await expect(attention(page).getByRole('listitem')).toHaveCount(2);
  await expect(figure(page, 'Mezclas activas')).toContainText('4');
  await expect(
    page
      .getByRole('region', { name: 'Último cambio de precio' })
      .getByRole('link', { name: NO_PRICE.name }),
  ).toBeVisible();
  expect(server.state.reads).toBe(4);
});
