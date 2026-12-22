import { expect, test, type Page } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import { fakeMaterialsServer } from './fake-materials-server';
import {
  fakeMixDesignId,
  fakeMixDesignsServer,
  type FakeMixDesign,
} from './fake-mix-designs-server';
import {
  fakeMaterialId,
  fakeOwnerSession,
  type FakeMaterial,
} from './fake-owner-session';

// Mezclas of design/admin-desktop/09-mezclas-lista-y-detalle.html
// (odd/tasks/admin-mix-designs.md, T3), with the browser's clock at the
// artboard's day.
test.use({ timezoneId: 'America/Mexico_City' });
const NOW = new Date('2026-12-22T09:32:00-06:00');

// Invented names, prices and quantities, after the artboard's: not partner
// data and not a recommendation.
const priced = (
  name: string,
  kind: FakeMaterial['kind'],
  validFrom = '2026-12-01',
): FakeMaterial => ({
  name,
  kind,
  prices: [{ validFrom, cents: 10000, unit: 'kg' }],
});
const CEMENT = 'Cemento CPC 30R';
const SAND = 'Arena de río';
const GRAVEL = 'Grava 3/4"';
const WATER = 'Agua';
const REDUCER = 'Aditivo reductor de agua';
const RETARDER = 'Retardante de fraguado';
const MATERIALS: readonly FakeMaterial[] = [
  priced(CEMENT, 'cement'),
  priced(SAND, 'aggregate'),
  priced(GRAVEL, 'aggregate'),
  { ...priced(WATER, 'water'), mixesIn: 'l' },
  { name: REDUCER, kind: 'admixture', mixesIn: 'l', prices: [] },
  { ...priced(RETARDER, 'admixture'), mixesIn: 'l' },
];
const BASE = {
  [CEMENT]: '300',
  [SAND]: '800',
  [GRAVEL]: '900',
  [WATER]: '190',
};
const PUMPED = {
  [RETARDER]: '0.6',
  [WATER]: '198',
  [CEMENT]: '345',
  [REDUCER]: '1.7',
  [GRAVEL]: '905',
  [SAND]: '815',
};
const mix = (
  name: string,
  strength: string,
  slump: string,
  size = '19',
  changes: Partial<FakeMixDesign> = {},
): FakeMixDesign => ({ name, strength, slump, size, lines: BASE, ...changes });
const OPEN = 'Losa 250 bombeable';
const LAST = 'Muro 350';
const OLD = 'Losa 250 invierno 2025';
const MIXES: readonly FakeMixDesign[] = [
  mix('Banqueta 150', '150', '12', '9.5'),
  mix('Columna 300', '300', '12'),
  mix('Firme 150', '150', '10'),
  mix('Losa 200', '200', '12'),
  mix('Losa 200 bombeable', '200', '14', '19', { lines: PUMPED }),
  mix('Losa 200 con arena triturada', '200', '12', '19', { archived: true }),
  mix('Losa 250', '250', '12'),
  mix(OPEN, '250', '14', '19', { lines: PUMPED }),
  mix(OLD, '250', '12', '19', { archived: true, lines: PUMPED }),
  mix(LAST, '350', '14'),
  mix('Piso industrial 350 con fibra', '350', '10'),
  mix('Plantilla 100', '100', '10'),
  mix('Trabe 300 bombeable', '300', '16', '9.5', { lines: PUMPED }),
  mix('Zapata 250', '250', '10', '38'),
];
const IN_ORDER = [
  'Plantilla 100',
  'Firme 150',
  'Banqueta 150',
  'Losa 200',
  'Losa 200 bombeable',
  'Zapata 250',
  'Losa 250',
  OPEN,
  'Columna 300',
  'Trabe 300 bombeable',
  'Piso industrial 350 con fibra',
  LAST,
];
const idOf = (name: string) =>
  fakeMixDesignId(MIXES.findIndex((row) => row.name === name));
const NO_CONNECTION = 'No hay conexión. Revisa tu internet e intenta de nuevo.';

const open = async (
  page: Page,
  baseURL: string | undefined,
  {
    path = '/mezclas',
    width = 1280,
    height = 940,
    mixes = MIXES,
    materials = MATERIALS,
    ready,
  }: {
    path?: string;
    width?: number;
    height?: number;
    mixes?: readonly FakeMixDesign[];
    materials?: readonly FakeMaterial[];
    /** Runs before the page opens. */
    ready?: (server: Servers) => void;
  } = {},
) => {
  await page.setViewportSize({ width, height });
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await page.clock.setFixedTime(NOW);
  await fakeOwnerSession(page, NOW);
  const servers: Servers = {
    materials: await fakeMaterialsServer(page, materials),
    mixes: await fakeMixDesignsServer(page, mixes, materials),
    blocked,
  };
  ready?.(servers);
  await page.goto(path);
  return servers;
};
interface Servers {
  materials: Awaited<ReturnType<typeof fakeMaterialsServer>>;
  mixes: Awaited<ReturnType<typeof fakeMixDesignsServer>>;
  blocked: string[];
}

const title = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });
const rowLinks = (page: Page) =>
  page.getByRole('table').getByRole('rowheader').getByRole('link');
const rowLink = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true });
const row = (page: Page, name: string) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) });
const chip = (page: Page, name: string) =>
  page.getByRole('radio', { name, exact: true });
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const back = (page: Page) =>
  page.getByRole('main').getByRole('link', { name: 'Mezclas', exact: true });
const question = (page: Page) => page.getByRole('alertdialog');
const panel = (page: Page) =>
  page.getByRole('dialog', { name: 'Nuevo precio' });
const status = (page: Page) => page.getByRole('main').getByRole('status');
const detailUrl = (name: string) => new RegExp(`/mezclas/${idOf(name)}$`);
const scrollTop = (page: Page) =>
  page.locator('main').evaluate((main) => main.scrollTop);

/** The owner comes back to the browser tab. */
const showTab = (page: Page) =>
  page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

const confirm = async (page: Page, action: 'Archivar' | 'Restaurar') => {
  await button(page, action).click();
  await question(page)
    .getByRole('button', { name: `${action} mezcla`, exact: true })
    .click();
};

test.describe('the list', () => {
  for (const width of [1280, 1024]) {
    test(`at ${width} px shows every active one by f'c, with its numbers in columns`, async ({
      page,
      baseURL,
    }, testInfo) => {
      const { blocked } = await open(page, baseURL, { width });
      await expect(rowLinks(page)).toHaveText(IN_ORDER);
      await expect(
        page.getByText("12 activas, de menor a mayor f'c", { exact: true }),
      ).toBeVisible();
      const table = page.getByRole('table', { name: 'Mezclas activas' });
      await expect(table.getByRole('columnheader')).toHaveText([
        'Mezcla',
        "f'c (kg/cm²)",
        'Revenimiento (cm)',
        'TMA (mm)',
        'Insumos',
        'Avisos',
      ]);
      await expect(row(page, OPEN).getByRole('cell')).toHaveText([
        '250',
        '14',
        '19',
        '6',
        '1 insumo sin precio',
      ]);
      // Nothing is cut at the right.
      const box = await table.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator('main')
          .evaluate((main) => main.scrollWidth <= main.clientWidth),
      ).toBe(true);
      await expect(
        page
          .getByRole('navigation', { name: 'Secciones' })
          .getByRole('link', { name: 'Mezclas' }),
      ).toHaveAttribute('aria-current', 'page');
      await page.screenshot({
        path: testInfo.outputPath(`mix-list-${width}.png`),
      });
      expect(blocked).toEqual([]);
    });
  }

  test('the filter is in the address, survives a reload and adds no entry', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL);
    await expect(rowLinks(page)).toHaveCount(12);
    const entries = await page.evaluate(() => window.history.length);
    await chip(page, 'Archivadas · 2').click();
    await expect(page).toHaveURL(/\/mezclas\?ver=archivadas$/);
    await expect(rowLinks(page)).toHaveText([
      'Losa 200 con arena triturada',
      OLD,
    ]);
    await page.reload();
    await expect(chip(page, 'Archivadas · 2')).toBeChecked();
    await expect(rowLinks(page)).toHaveCount(2);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath('mix-archived.png') });
    await chip(page, 'Activas · 12').click();
    await expect(page).toHaveURL(/\/mezclas$/);
    expect(await page.evaluate(() => window.history.length)).toBe(entries);
  });

  test('asked for archived ones that do not exist, it shows the active ones', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, {
      path: '/mezclas?ver=archivadas',
      mixes: MIXES.slice(0, 3),
    });
    await expect(rowLinks(page)).toHaveCount(3);
    await expect(page).toHaveURL(/\/mezclas$/);
    await expect(page.getByRole('radiogroup')).toHaveCount(0);
  });

  test('a click anywhere on a row opens it, and Back finds the list where it was', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { height: 500 });
    await row(page, LAST).scrollIntoViewIfNeeded();
    const before = await scrollTop(page);
    expect(before).toBeGreaterThan(0);
    // Far from the name, over the last column.
    await row(page, LAST).click({ position: { x: 850, y: 20 } });
    await expect(page).toHaveURL(detailUrl(LAST));
    await expect(title(page, LAST)).toBeFocused();
    expect(await scrollTop(page)).toBe(0);
    await page.goBack();
    await expect(rowLink(page, LAST)).toBeFocused();
    expect(await scrollTop(page)).toBe(before);
  });

  test('the keyboard opens a row and its link comes back with the filter', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { path: '/mezclas?ver=archivadas' });
    await rowLink(page, OLD).focus();
    // The whole row shows the focus.
    expect(
      await row(page, OLD).evaluate(
        (element) => getComputedStyle(element).outlineStyle,
      ),
    ).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(title(page, OLD)).toBeFocused();
    const entries = await page.evaluate(() => window.history.length);
    await back(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/mezclas\?ver=archivadas$/);
    await expect(rowLink(page, OLD)).toBeFocused();
    await expect(chip(page, 'Archivadas · 2')).toBeChecked();
    // One step back, not a new entry.
    expect(await page.evaluate(() => window.history.length)).toBe(entries);
    await page.goForward();
    await expect(title(page, OLD)).toBeVisible();
  });
});

test.describe('the detail', () => {
  test('shows its facts and its lines, and which material has no price', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { blocked } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OPEN)}`,
      height: 800,
    });
    await expect(title(page, OPEN)).toBeVisible();
    await expect(page.getByRole('definition')).toHaveText([
      '250 kg/cm²',
      '14 cm',
      '19 mm',
    ]);
    const lines = page.getByRole('table', {
      name: `Insumos por m³ de ${OPEN}`,
    });
    await expect(lines.getByRole('rowheader')).toHaveText([
      CEMENT,
      SAND,
      GRAVEL,
      WATER,
      REDUCER,
      RETARDER,
    ]);
    await expect(row(page, WATER).getByRole('cell').nth(1)).toHaveText('198 L');
    await expect(row(page, REDUCER)).toContainText('Sin precio');
    await expect(lines.getByRole('button')).toHaveCount(1);
    await expect(
      page
        .getByRole('navigation', { name: 'Secciones' })
        .getByRole('link', { name: 'Mezclas' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: testInfo.outputPath('mix-detail.png') });
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({
      path: testInfo.outputPath('mix-detail-dark-1024.png'),
    });
    // Nothing before it in the panel: its link opens the list.
    await back(page).click();
    await expect(page).toHaveURL(/\/mezclas$/);
    await expect(rowLinks(page)).toHaveCount(12);
    expect(blocked).toEqual([]);
  });

  for (const id of ['00000000-0000-4000-8000-0000000000ff', '12']) {
    test(`with the id ${id} says that it is not there`, async ({
      page,
      baseURL,
    }) => {
      await open(page, baseURL, { path: `/mezclas/${id}` });
      await expect(
        page.getByText('No encontramos esta mezcla. Regresa a la lista.'),
      ).toBeVisible();
      await back(page).click();
      await expect(rowLinks(page)).toHaveCount(12);
    });
  }

  test('the price it misses is added over it, and the notice goes away', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { materials } = await open(page, baseURL, { height: 800 });
    await rowLink(page, OPEN).click();
    await button(page, `Agregar precio de ${REDUCER}`).click();
    await expect(page).toHaveURL(
      new RegExp(`/mezclas/${idOf(OPEN)}\\?precio=${fakeMaterialId(4)}$`),
    );
    await expect(panel(page)).toHaveAccessibleDescription(
      `${REDUCER} · sin precio vigente`,
    );
    const price = panel(page).getByLabel('Precio sin IVA');
    await expect(price).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('mix-add-price.png') });

    // Back closes it, and asks when something was typed.
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(button(page, `Agregar precio de ${REDUCER}`)).toBeFocused();
    await page.keyboard.press('Enter');
    await price.fill('18.50');
    await page.goBack();
    await question(page)
      .getByRole('button', { name: 'Seguir editando' })
      .click();
    await expect(price).toHaveValue('18.50');
    await page.keyboard.press('Escape');
    await question(page)
      .getByRole('button', { name: 'Seguir editando' })
      .click();

    await panel(page)
      .getByRole('radio', { name: 'litro', exact: true })
      .click();
    await panel(page).getByRole('button', { name: 'Guardar precio' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(status(page)).toHaveText(`Guardaste el precio de ${REDUCER}`);
    await expect(page.getByText('Sin precio')).toHaveCount(0);
    await expect(title(page, OPEN)).toBeFocused();
    expect(materials.inserts.map(({ body }) => body.material_id)).toEqual([
      fakeMaterialId(4),
    ]);

    await back(page).click();
    await expect(rowLinks(page)).toHaveCount(12);
    await expect(page.getByText('1 insumo sin precio')).toHaveCount(0);
  });

  test('the open form survives a reload, and a direct link closes to the mix design', async ({
    page,
    baseURL,
  }) => {
    const path = `/mezclas/${idOf(OPEN)}?precio=`;
    await open(page, baseURL, { path: `${path}${fakeMaterialId(4)}` });
    await expect(panel(page)).toBeVisible();
    await page.reload();
    await expect(panel(page)).toBeVisible();
    await panel(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(panel(page)).toHaveCount(0);

    // A material that is not in it opens nothing.
    await page.goto(`${path}${fakeMaterialId(99)}`);
    await expect(title(page, OPEN)).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
  });

  test('a price with no answer is found by reading again', async ({
    page,
    baseURL,
  }) => {
    const { materials } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OPEN)}?precio=${fakeMaterialId(4)}`,
    });
    await panel(page).getByLabel('Precio sin IVA').fill('18.50');
    await panel(page)
      .getByRole('radio', { name: 'litro', exact: true })
      .click();
    materials.state.fate = 'loseAnswer';
    await panel(page).getByRole('button', { name: 'Guardar precio' }).click();
    await expect(status(page)).toHaveText(`Guardaste el precio de ${REDUCER}`);
    expect(materials.inserts).toHaveLength(1);
  });
});

test.describe('archive and restore', () => {
  test('asks first, says what happened, and can be undone', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { mixes } = await open(page, baseURL, { height: 870 });
    await rowLink(page, OPEN).click();
    await button(page, 'Archivar').click();
    await expect(question(page)).toHaveAccessibleName('¿Archivar esta mezcla?');
    await expect(question(page)).toHaveAccessibleDescription(
      `«${OPEN}» deja de aparecer en tu lista de mezclas. No se borra.`,
    );
    const cancel = question(page).getByRole('button', { name: 'Cancelar' });
    await expect(cancel).toBeFocused();
    await page.screenshot({
      path: testInfo.outputPath('mix-archive-question.png'),
    });
    await cancel.click();
    await expect(button(page, 'Archivar')).toBeFocused();
    expect(mixes.updates).toEqual([]);

    await confirm(page, 'Archivar');
    await expect(status(page)).toHaveText(
      `Archivaste «${OPEN}». Ya no aparece en tu lista de mezclas; no se borró.`,
    );
    await expect(page.getByText('Archivada', { exact: true })).toBeVisible();
    await expect(button(page, 'Restaurar')).toBeFocused();
    await page.screenshot({
      path: testInfo.outputPath('mix-archived-detail.png'),
    });
    await back(page).click();
    await expect(chip(page, 'Archivadas · 3')).toBeVisible();
    await expect(rowLinks(page)).toHaveCount(11);
    // Its row is gone, so the focus goes to the page.
    await expect(title(page, 'Mezclas')).toBeFocused();

    await chip(page, 'Archivadas · 3').click();
    await rowLink(page, OPEN).click();
    // What was said does not come back.
    await expect(status(page)).toHaveText('');
    await button(page, 'Restaurar').click();
    await expect(question(page)).toHaveAccessibleName(
      '¿Restaurar esta mezcla?',
    );
    await question(page)
      .getByRole('button', { name: 'Restaurar mezcla' })
      .click();
    await expect(status(page)).toHaveText(
      `Restauraste «${OPEN}». Ya aparece de nuevo en tu lista de mezclas.`,
    );
    await expect(button(page, 'Archivar')).toBeVisible();
    await back(page).click();
    await expect(chip(page, 'Activas · 12')).toBeVisible();
    expect(mixes.updates).toEqual([
      { id: idOf(OPEN), archives: true },
      { id: idOf(OPEN), archives: false },
    ]);
  });

  test('while it saves, a second click sends nothing and nobody leaves', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL);
    await rowLink(page, OPEN).click();
    mixes.state.fate = 'hold';
    await button(page, 'Archivar').click();
    await question(page)
      .getByRole('button', { name: 'Archivar mezcla' })
      .dblclick();
    const saving = button(page, 'Guardando…');
    await expect(saving).toBeFocused();
    await expect(saving).toBeDisabled();
    await page.keyboard.press('Enter');
    await back(page).click();
    await page.goBack();
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(question(page)).toHaveCount(0);
    await expect.poll(() => mixes.held.length).toBe(1);
    await mixes.release();
    await expect(status(page)).toContainText('Archivaste');
    expect(mixes.updates).toHaveLength(1);
    // And then the way back works.
    await back(page).click();
    await expect(page).toHaveURL(/\/mezclas$/);
  });

  test('with its answer lost it is read again, and it is saved', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OPEN)}`,
    });
    mixes.state.fate = 'loseAnswer';
    await confirm(page, 'Archivar');
    await expect(status(page)).toContainText(`Archivaste «${OPEN}»`);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(mixes.updates).toHaveLength(1);
  });

  test('that never arrived says so and can be sent again', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OPEN)}`,
    });
    mixes.state.fate = 'lose';
    await confirm(page, 'Archivar');
    await expect(page.getByRole('alert')).toContainText(
      `No se guardó el cambio${NO_CONNECTION}`,
    );
    await expect(button(page, 'Archivar')).toBeFocused();
    mixes.state.fate = 'answer';
    await confirm(page, 'Archivar');
    await expect(status(page)).toContainText(`Archivaste «${OPEN}»`);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('with no answer to the read either, says that nobody knows until a read works', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const { mixes } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OPEN)}`,
    });
    await expect(title(page, OPEN)).toBeVisible();
    mixes.state.fate = 'loseAnswer';
    mixes.state.readsFail = true;
    await confirm(page, 'Archivar');
    // supabase-js tries a read again for about 7 seconds before it gives up.
    await expect(page.getByRole('alert')).toContainText(
      'No sabemos si se guardó el cambio',
      { timeout: 20_000 },
    );
    mixes.state.readsFail = false;
    await showTab(page);
    await expect(status(page).first()).toContainText(`Archivaste «${OPEN}»`);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('refused, it says why and nothing changes', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OLD)}`,
    });
    mixes.state.fate = 'refuse';
    await confirm(page, 'Restaurar');
    await expect(page.getByRole('alert')).toContainText(
      'No se guardó el cambioNo tienes permiso para hacer esto. Si cambió tu rol, vuelve a entrar.',
    );
    await expect(page.getByText('Archivada', { exact: true })).toBeVisible();
    await expect(button(page, 'Restaurar')).toBeEnabled();
    expect(mixes.updates).toHaveLength(1);
  });
});

test.describe('the other states', () => {
  test('no mix designs yet', async ({ page, baseURL }, testInfo) => {
    await open(page, baseURL, { mixes: [], height: 500 });
    await expect(
      page.getByRole('region', { name: 'Aún no tienes mezclas' }),
    ).toBeVisible();
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('mix-empty.png') });
  });

  test('no materials: the first one comes before', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL, { mixes: [], materials: [], height: 500 });
    const start = page.getByRole('region', { name: 'Empieza por tus insumos' });
    await expect(start).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('mix-no-materials.png'),
    });
    await start.getByRole('link', { name: 'Ir a Insumos' }).click();
    await expect(page).toHaveURL(/\/insumos\?nuevo=insumo$/);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Cancelar' })
      .click();
    await expect(start).toBeVisible();
  });

  test('only archived ones', async ({ page, baseURL }) => {
    await open(page, baseURL, {
      mixes: MIXES.filter(({ archived }) => archived),
    });
    await expect(chip(page, 'Activas · 0')).toBeChecked();
    await expect(
      page.getByText(
        'No tienes mezclas activas. Crea una nueva o restaura una archivada.',
      ),
    ).toBeVisible();
  });

  test('a first load that fails offers to retry, then moves the focus', async ({
    page,
    baseURL,
  }, testInfo) => {
    test.slow();
    const { mixes } = await open(page, baseURL, {
      height: 500,
      ready: (servers) => {
        servers.mixes.state.readsFail = true;
      },
    });
    await expect(status(page)).toHaveText('Cargando tus mezclas…');
    await page.screenshot({ path: testInfo.outputPath('mix-loading.png') });
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(
      `No pudimos cargar tus mezclas${NO_CONNECTION}`,
      { timeout: 20_000 },
    );
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('mix-failed.png') });
    mixes.state.readsFail = false;
    await alert.getByRole('button', { name: 'Reintentar' }).focus();
    await page.keyboard.press('Enter');
    await expect(rowLinks(page)).toHaveCount(12);
    await expect(alert).toHaveCount(0);
    await expect(title(page, 'Mezclas')).toBeFocused();
  });

  test('a refresh that fails keeps the table and says from when it is', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const { mixes } = await open(page, baseURL);
    await expect(rowLinks(page)).toHaveCount(12);
    await page.clock.setFixedTime(new Date('2026-12-22T10:05:00-06:00'));
    mixes.state.readsFail = true;
    await showTab(page);
    const notice = status(page).filter({
      hasText: 'No pudimos actualizar tus mezclas',
    });
    await expect(notice).toContainText(
      `${NO_CONNECTION} Ves lo que cargaste a las 9:32.`,
      { timeout: 20_000 },
    );
    await expect(rowLinks(page)).toHaveCount(12);
    // The detail shows the same read, and says it too.
    await rowLink(page, OPEN).click();
    await expect(notice).toBeVisible();
    mixes.state.readsFail = false;
    await notice.getByRole('button', { name: 'Reintentar' }).click();
    await expect(notice).toHaveCount(0);
    await expect(title(page, OPEN)).toBeFocused();
  });

  test('coming back to the tab shows what was archived on the phone', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL);
    await expect(rowLinks(page)).toHaveCount(12);
    await fakeMixDesignsServer(page, MIXES.slice(0, 9), MATERIALS);
    await showTab(page);
    await expect(rowLinks(page)).toHaveCount(7);
  });
});
