import { expect, test, type Page } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import { fakeMaterialsServer } from './fake-materials-server';
import {
  COMPANY_ID,
  fakeMaterialId,
  fakeMaterials,
  fakeOwnerSession,
  type FakeMaterial,
} from './fake-owner-session';

// The new price and new material forms of
// design/admin-desktop/02-lista-y-panel-lateral.html, frames 3 to 6
// (odd/tasks/admin-costs-screens.md, S7 and S8), with the browser's clock at
// the artboard's day.
test.use({ timezoneId: 'America/Mexico_City' });
const NOW = new Date('2026-12-20T09:32:00-06:00');

// Invented names and prices, after the artboard's examples: not partner data.
const CEMENT = 'Cemento CPC 30R';
const SAND = 'Arena de río';
const NO_PRICE = 'Aditivo reductor de agua';
const MATERIALS: readonly FakeMaterial[] = [
  {
    name: CEMENT,
    kind: 'cement',
    prices: [
      { validFrom: '2026-12-01', cents: 345000, unit: 't' },
      { validFrom: '2026-09-01', cents: 328000, unit: 't' },
    ],
  },
  {
    name: SAND,
    kind: 'aggregate',
    prices: [{ validFrom: '2026-10-15', cents: 42000, unit: 'm3' }],
  },
  { name: NO_PRICE, kind: 'admixture', prices: [] },
];
const idOf = (name: string) =>
  fakeMaterialId(MATERIALS.findIndex((material) => material.name === name));

const open = async (
  page: Page,
  baseURL: string | undefined,
  {
    path = '/insumos',
    width = 1280,
    materials = MATERIALS,
  }: {
    path?: string;
    width?: number;
    materials?: readonly FakeMaterial[];
  } = {},
) => {
  await page.setViewportSize({ width, height: 800 });
  await blockExternalTraffic(page, baseURL ?? '');
  await page.clock.setFixedTime(NOW);
  await fakeOwnerSession(page, NOW);
  const server = await fakeMaterialsServer(page, materials);
  await page.goto(path);
  return server;
};

const panel = (page: Page) => page.getByRole('dialog');
const question = (page: Page) => page.getByRole('alertdialog');
const button = (page: Page, name: string) =>
  panel(page).getByRole('button', { name, exact: true });
const price = (page: Page) => panel(page).getByLabel('Precio sin IVA');
const date = (page: Page) => panel(page).getByLabel('Aplica desde');
const nameField = (page: Page) => panel(page).getByLabel('Nombre');
const choose = (page: Page, name: string) =>
  panel(page).getByRole('radio', { name, exact: true }).click();
const steps = (page: Page) => panel(page).getByRole('listitem');
const status = (page: Page) => panel(page).getByRole('status');
const cardLink = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true });
const addMaterial = (page: Page) =>
  page.getByRole('button', { name: 'Agregar insumo', exact: true });
const historyLength = (page: Page) =>
  page.evaluate(() => window.history.length);

/** The owner comes back to the browser tab. */
const showTab = (page: Page) =>
  page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

const drawerUrl = (name: string) =>
  new RegExp(`/insumos\\?insumo=${idOf(name)}$`);
const priceUrl = (name: string) =>
  new RegExp(`/insumos\\?insumo=${idOf(name)}&nuevo=precio$`);
const NEW_MATERIAL_URL = /\/insumos\?nuevo=insumo$/;

/** Opens the material's drawer from the list, then its new price form. */
const openPriceForm = async (page: Page, name = CEMENT) => {
  await cardLink(page, name).click();
  await button(page, 'Agregar precio').click();
  await expect(price(page)).toBeFocused();
};
const fillPrice = async (page: Page, amount = '3,620', unit = 'tonelada') => {
  await price(page).fill(amount);
  await choose(page, unit);
};
const fillMaterial = async (page: Page, name: string) => {
  await nameField(page).fill(name);
  await choose(page, 'Agregado');
  await choose(page, 'kg');
};

test.describe('a new price', () => {
  test('is saved with its exact cents and shows in the drawer', async ({
    page,
    baseURL,
  }, testInfo) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await expect(page).toHaveURL(priceUrl(CEMENT));
    await expect(panel(page)).toHaveAccessibleName('Nuevo precio');
    await expect(panel(page)).toHaveAccessibleDescription(
      `${CEMENT} · hoy $3,450.00 por tonelada sin IVA`,
    );
    await expect(date(page)).toHaveValue('2026-12-20');
    await expect(date(page)).toHaveAccessibleDescription(
      'Desde el 20 dic 2026 Si es una fecha futura, el precio queda programado.',
    );
    await page.screenshot({ path: testInfo.outputPath('price-empty.png') });

    await fillPrice(page, '3,450.50');
    // Any skeleton or missing card from here on is a flash.
    await page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      new MutationObserver(() => {
        if (document.querySelector('.skeleton-line')) {
          seen.push('skeleton');
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    const reads = server.state.reads;
    await price(page).press('Enter');

    await expect(page).toHaveURL(drawerUrl(CEMENT));
    await expect(steps(page)).toHaveCount(3);
    await expect(steps(page).nth(0)).toContainText('20 dic 2026Vigente');
    await expect(steps(page).nth(0)).toContainText('$3,450.50 / t');
    await expect(steps(page).nth(0)).toContainText('+$0.50 sobre el anterior');
    await expect(status(page)).toHaveText(`Guardaste el precio de ${CEMENT}`);
    await expect(button(page, 'Agregar precio')).toBeFocused();
    await page.screenshot({
      path: testInfo.outputPath('drawer-after-saving.png'),
    });
    expect(server.inserts).toEqual([
      {
        table: 'material_prices',
        body: {
          company_id: COMPANY_ID,
          material_id: idOf(CEMENT),
          price_before_iva_cents: 345050,
          purchase_unit: 't',
          bag_kg: null,
          valid_from: '2026-12-20',
        },
      },
    ]);
    // The list was read again, and nothing blinked.
    await expect.poll(() => server.state.reads).toBeGreaterThan(reads);
    await expect(steps(page)).toHaveCount(3);
    expect(await page.evaluate(() => Reflect.get(window, 'seen'))).toEqual([]);

    // Its card has it too, and the panel closes in one step.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/insumos$/);
    await expect(cardLink(page, CEMENT)).toBeFocused();
    await expect(page.getByText('$3,450.50', { exact: true })).toBeVisible();
    // The confirmation does not come back.
    await cardLink(page, CEMENT).click();
    await expect(status(page)).toHaveText('');
  });

  test('shows even when the list cannot be read again', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.readsFail = true;
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(3);
    await expect(status(page)).toContainText('No pudimos actualizar la lista', {
      timeout: 15_000,
    });
    await expect(steps(page)).toHaveCount(3);
  });

  test('of a later date is scheduled, and an older one goes to the history', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page, '3,590');
    await date(page).fill('2027-01-01');
    await expect(panel(page).getByText('Desde el 1 ene 2027')).toBeVisible();
    await button(page, 'Guardar precio').click();
    await expect(steps(page).nth(0)).toContainText('1 ene 2027Programado');
    await expect(steps(page).nth(0)).toContainText('Entra en 12 días');
    await expect(steps(page).nth(1)).toContainText('Vigente');

    await button(page, 'Agregar precio').click();
    await expect(status(page)).toHaveText('');
    await fillPrice(page, '3,150');
    await date(page).fill('2026-06-03');
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(4);
    await expect(steps(page).nth(3)).toContainText('3 jun 2026Anterior');
  });

  test('by the bag asks for its kg and sends them as text', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page, NO_PRICE);
    await expect(panel(page)).toHaveAccessibleDescription(
      `${NO_PRICE} · sin precio vigente`,
    );
    const kg = panel(page).getByLabel('Kg por bulto');
    await expect(kg).toHaveCount(0);
    await fillPrice(page, '245', 'bulto');
    await button(page, 'Guardar precio').click();
    await expect(kg).toBeFocused();
    await expect(kg).toHaveAccessibleDescription(
      'kg Escribe cuántos kg trae el bulto.',
    );
    await kg.fill('42.50');
    await kg.press('Enter');
    await expect(steps(page)).toContainText('$245.00 / bulto de 42.5 kg');
    expect(server.inserts.map(({ body }) => body)).toEqual([
      {
        company_id: COMPANY_ID,
        material_id: idOf(NO_PRICE),
        price_before_iva_cents: 24500,
        purchase_unit: 'bag',
        bag_kg: '42.5',
        valid_from: '2026-12-20',
      },
    ]);
  });

  test('says what is wrong in each field and goes to the first one', async ({
    page,
    baseURL,
  }, testInfo) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await date(page).fill('');
    await button(page, 'Guardar precio').click();
    await expect(price(page)).toBeFocused();
    await expect(price(page)).toHaveAccessibleDescription(
      'MXN Escribe el precio.',
    );
    const units = panel(page).getByRole('radiogroup', {
      name: 'Unidad de compra',
    });
    await expect(units).toHaveAttribute('aria-invalid', 'true');
    await expect(units).toHaveAccessibleDescription(
      'Elige la unidad en que lo compras.',
    );
    await expect(date(page)).toHaveAccessibleDescription(/Revisa la fecha\.$/);
    await page.screenshot({ path: testInfo.outputPath('price-errors.png') });

    await price(page).fill('3,20');
    await expect(price(page)).toHaveAccessibleDescription(
      'MXN Escribe el precio en pesos, con punto para los centavos, como 3,200.50.',
    );
    await price(page).fill('3,200');
    await price(page).press('Enter');
    // The first chip of the group: nothing is chosen, and focus chooses nothing.
    await expect(
      units.getByRole('radio', { name: 'kg', exact: true }),
    ).toBeFocused();
    await expect(units.getByRole('radio', { checked: true })).toHaveCount(0);

    await page.keyboard.press('Space');
    await button(page, 'Guardar precio').click();
    await expect(date(page)).toBeFocused();
    await expect(date(page)).toHaveAccessibleDescription(/Revisa la fecha\.$/);
    expect(server.inserts).toEqual([]);
  });

  test('of a date before 2020 is refused at the date, and the first day is not', async ({
    page,
    baseURL,
  }, testInfo) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    // The year typed by hand with its digits in disorder.
    for (const early of ['0202-12-20', '2019-12-31']) {
      await date(page).fill(early);
      await button(page, 'Guardar precio').click();
      await expect(date(page)).toBeFocused();
      await expect(date(page)).toHaveAccessibleDescription(
        /Usa una fecha desde el 1 de enero de 2020\.$/,
      );
    }
    await page.screenshot({ path: testInfo.outputPath('price-too-early.png') });
    expect(server.inserts).toEqual([]);
    await date(page).fill('2020-01-01');
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(3);
    await expect(steps(page).nth(2)).toContainText('1 ene 2020');
    expect(server.inserts).toHaveLength(1);
  });

  test('on a day that has one says so at the date', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    // The same price saved from the phone: a first refusal is a duplicate.
    server.addPrice(idOf(CEMENT), '2026-12-20', 362000);
    await fillPrice(page);
    await button(page, 'Guardar precio').click();
    await expect(date(page)).toBeFocused();
    await expect(date(page)).toHaveAccessibleDescription(
      /Este insumo ya tiene un precio desde ese día\. Elige otra fecha\.$/,
    );
    await expect(price(page)).toHaveValue('3,620');
    // The panel knows that price by now.
    await expect(panel(page)).toHaveAccessibleDescription(
      `${CEMENT} · hoy $3,620.00 por tonelada sin IVA`,
    );
    await date(page).fill('2026-12-21');
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(4);
    expect(server.inserts).toHaveLength(2);
  });

  test('a double click or an Enter while it saves sends one insert, and nothing closes', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'hold';
    await button(page, 'Guardar precio').dblclick();
    const saving = button(page, 'Guardando…');
    await expect(saving).toBeFocused();
    await expect(saving).toBeDisabled();
    await price(page).press('Enter');
    await page.keyboard.press('Escape');
    await page.mouse.click(300, 400);
    await button(page, 'Cerrar').click();
    await page.goBack();
    await expect(page).toHaveURL(priceUrl(CEMENT));
    await expect(question(page)).toHaveCount(0);
    await expect(price(page)).toHaveValue('3,620');
    expect(server.held).toHaveLength(1);

    await server.release();
    await expect(steps(page)).toHaveCount(3);
    await expect(page).toHaveURL(drawerUrl(CEMENT));
    expect(server.inserts).toHaveLength(1);
  });
});

test.describe('a save with no answer (S8)', () => {
  test('that reached the server is saved', async ({ page, baseURL }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'loseAnswer';
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(3);
    await expect(status(page)).toHaveText(`Guardaste el precio de ${CEMENT}`);
    expect(server.inserts).toHaveLength(1);
  });

  test('that did not reach it keeps the values and can be sent again', async ({
    page,
    baseURL,
  }, testInfo) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'lose';
    await button(page, 'Guardar precio').click();
    const alert = panel(page).getByRole('alert');
    await expect(alert).toContainText('No se guardó el precio');
    await expect(alert).toContainText(
      'No hay conexión. Revisa tu internet e intenta de nuevo. Lo que capturaste sigue aquí.',
    );
    await expect(button(page, 'Guardar precio')).toBeFocused();
    await expect(price(page)).toHaveValue('3,620');
    await page.screenshot({
      path: testInfo.outputPath('price-not-saved.png'),
    });

    server.state.fate = 'answer';
    await page.keyboard.press('Enter');
    await expect(steps(page)).toHaveCount(3);
    expect(server.inserts).toHaveLength(2);
  });

  test('that a gateway answered is saved when the server has it', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'gatewayAfter';
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(3);
    await expect(status(page)).toHaveText(`Guardaste el precio de ${CEMENT}`);
    expect(server.inserts).toHaveLength(1);
  });

  test('that a gateway stopped says so, and a retry saves one', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'gateway';
    await button(page, 'Guardar precio').click();
    await expect(panel(page).getByRole('alert')).toHaveText(
      'No se guardó el precioAlgo salió mal. Intenta de nuevo. Lo que capturaste sigue aquí.',
    );
    await expect(price(page)).toHaveValue('3,620');
    server.state.fate = 'answer';
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(3);
    expect(server.inserts).toHaveLength(2);
  });

  test('with another price on that day says that the day is taken', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.addPrice(idOf(CEMENT), '2026-12-20', 361900);
    server.state.fate = 'lose';
    await button(page, 'Guardar precio').click();
    await expect(date(page)).toBeFocused();
    await expect(date(page)).toHaveAccessibleDescription(
      /Este insumo ya tiene un precio desde ese día/,
    );
    await expect(panel(page).getByText('No se guardó')).toHaveCount(0);
  });

  test('and no read either says that it may be saved, and a retry finds it', async ({
    page,
    baseURL,
  }, testInfo) => {
    test.slow();
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'loseAnswer';
    server.state.readsFail = true;
    await button(page, 'Guardar precio').click();
    const alert = panel(page).getByRole('alert');
    // supabase-js tries a read again for about 7 seconds before it gives up.
    await expect(alert).toContainText('No sabemos si se guardó el precio', {
      timeout: 20_000,
    });
    await expect(alert).toContainText(
      'Revisa el historial antes de intentar de nuevo. Lo que capturaste sigue aquí.',
    );
    await page.screenshot({
      path: testInfo.outputPath('price-unconfirmed.png'),
    });

    // The connection is back. The server refuses the date, because of this
    // very price.
    server.state.fate = 'answer';
    server.state.readsFail = false;
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(3);
    await expect(status(page)).toHaveText(`Guardaste el precio de ${CEMENT}`);
  });

  test('leaving after it reads the history again', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await fillPrice(page);
    server.state.fate = 'loseAnswer';
    server.state.readsFail = true;
    await button(page, 'Guardar precio').click();
    await expect(panel(page).getByRole('alert')).toContainText(
      'No sabemos si se guardó el precio',
      { timeout: 20_000 },
    );
    server.state.readsFail = false;
    await button(page, 'Cancelar').click();
    await question(page).getByRole('button', { name: 'Descartar' }).click();
    await expect(steps(page)).toHaveCount(3);
  });

  test('of a material is checked by its name', async ({ page, baseURL }) => {
    const server = await open(page, baseURL, { path: '/insumos?nuevo=insumo' });
    await fillMaterial(page, 'Grava 3/4"');
    server.state.fate = 'lose';
    await button(page, 'Guardar insumo').click();
    const alert = panel(page).getByRole('alert');
    await expect(alert).toContainText('No se guardó el insumo');
    await expect(nameField(page)).toHaveValue('Grava 3/4"');

    server.state.fate = 'loseAnswer';
    await button(page, 'Guardar insumo').click();
    await expect(status(page)).toHaveText('Guardaste el insumo Grava 3/4"');
    await expect(panel(page)).toHaveAccessibleName('Nuevo precio');
  });

  test('of a material that a gateway answered is checked too', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL, { path: '/insumos?nuevo=insumo' });
    await fillMaterial(page, 'Grava');
    server.state.fate = 'gateway';
    await button(page, 'Guardar insumo').click();
    await expect(panel(page).getByRole('alert')).toContainText(
      'No se guardó el insumo',
    );
    server.state.fate = 'gatewayAfter';
    await button(page, 'Guardar insumo').click();
    await expect(status(page)).toHaveText('Guardaste el insumo Grava');
    expect(server.inserts).toHaveLength(2);
  });
});

test.describe('a new material', () => {
  test('is saved, then its price is offered and saved', async ({
    page,
    baseURL,
  }, testInfo) => {
    const server = await open(page, baseURL);
    const entries = await historyLength(page);
    await addMaterial(page).click();
    await expect(page).toHaveURL(NEW_MATERIAL_URL);
    await expect(nameField(page)).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('material-empty.png') });
    await fillMaterial(page, '  Grava 3/4"  ');
    await panel(page).getByLabel('Densidad (opcional)').fill('1550.50');
    await page.screenshot({ path: testInfo.outputPath('material-filled.png') });
    await button(page, 'Guardar insumo').click();

    await expect(panel(page)).toHaveAccessibleName('Nuevo precio');
    await expect(page).toHaveURL(/insumo=00000000-/);
    await expect(page).toHaveURL(/nuevo=precio/);
    await expect(status(page)).toHaveText('Guardaste el insumo Grava 3/4"');
    await expect(price(page)).toBeFocused();
    await expect(button(page, 'Ahora no')).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('price-after-material.png'),
    });
    await fillPrice(page, '480', 'm³');
    await button(page, 'Guardar precio').click();
    await expect(steps(page)).toHaveCount(1);
    await expect(status(page)).toHaveText('Guardaste el precio de Grava 3/4"');
    expect(server.inserts[0]).toEqual({
      table: 'materials',
      body: {
        company_id: COMPANY_ID,
        name: 'Grava 3/4"',
        kind: 'aggregate',
        quantity_unit: 'kg',
        density_kg_per_m3: '1550.5',
      },
    });
    expect(server.inserts[1]?.body).toMatchObject({
      price_before_iva_cents: 48000,
      purchase_unit: 'm3',
    });

    // The three screens took one step from the list.
    expect(await historyLength(page)).toBe(entries + 1);
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/insumos$/);
    await expect(cardLink(page, 'Grava 3/4"')).toBeFocused();
  });

  test('"Ahora no" leaves it without a price, also after a reload', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL, { materials: [] });
    // The empty list has the only button.
    await addMaterial(page).click();
    await fillMaterial(page, 'Grava');
    await button(page, 'Guardar insumo').click();
    await expect(button(page, 'Ahora no')).toBeVisible();
    await page.reload();
    await button(page, 'Ahora no').click();
    await expect(
      panel(page).getByText('Aún no tiene precios.', { exact: true }),
    ).toBeVisible();
    await expect(button(page, 'Agregar precio')).toBeFocused();
    expect(server.inserts).toHaveLength(1);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/insumos$/);
    await expect(cardLink(page, 'Grava')).toBeFocused();
  });

  test('with a repeated name says so at the name', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL);
    await addMaterial(page).click();
    await fillMaterial(page, 'arena de RÍO');
    await button(page, 'Guardar insumo').click();
    await expect(nameField(page)).toBeFocused();
    await expect(nameField(page)).toHaveAccessibleDescription(
      'Ya tienes un insumo con ese nombre.',
    );
    await page.screenshot({
      path: testInfo.outputPath('material-duplicate.png'),
    });
    await nameField(page).fill('Arena triturada');
    await expect(
      panel(page).getByText('Ya tienes un insumo con ese nombre.'),
    ).toHaveCount(0);
  });

  test('says what is missing and goes to the first field', async ({
    page,
    baseURL,
  }) => {
    const server = await open(page, baseURL, { path: '/insumos?nuevo=insumo' });
    await expect(nameField(page)).toBeFocused();
    await panel(page).getByLabel('Densidad (opcional)').fill('1,550');
    await button(page, 'Guardar insumo').click();
    await expect(nameField(page)).toBeFocused();
    await expect(panel(page).getByRole('alert')).toHaveText([
      'Escribe el nombre del insumo.',
      'Elige el tipo.',
      'Elige kg o litros.',
      'Escribe solo números, con punto para los decimales, como 1550.5.',
    ]);
    expect(server.inserts).toEqual([]);
  });

  test('closing it goes back to the button that opened it', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL);
    await addMaterial(page).click();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/insumos$/);
    await expect(addMaterial(page)).toBeFocused();
  });
});

test.describe('unsaved changes', () => {
  const exits: [string, (page: Page) => Promise<void>][] = [
    ['Escape', (page) => page.keyboard.press('Escape')],
    ['Cancelar', (page) => button(page, 'Cancelar').click()],
    ['Cerrar', (page) => button(page, 'Cerrar').click()],
    ['the link to the material', (page) => button(page, CEMENT).click()],
    ['a press outside', (page) => page.mouse.click(300, 400)],
    [
      'Back',
      async (page) => {
        await page.evaluate(() => {
          window.history.back();
        });
      },
    ],
  ];
  for (const [label, leave] of exits) {
    test(`${label} asks first, and leaves at once without changes`, async ({
      page,
      baseURL,
    }, testInfo) => {
      const server = await open(page, baseURL);
      await openPriceForm(page);
      await leave(page);
      await expect(page).toHaveURL(drawerUrl(CEMENT));
      await expect(button(page, 'Agregar precio')).toBeFocused();

      await button(page, 'Agregar precio').click();
      await price(page).fill('3,620');
      await leave(page);
      await expect(question(page)).toHaveAccessibleName(
        '¿Descartar lo que capturaste?',
      );
      await expect(
        question(page).getByRole('button', { name: 'Seguir editando' }),
      ).toBeFocused();
      if (label === 'Escape') {
        await page.screenshot({
          path: testInfo.outputPath('unsaved-changes.png'),
        });
      }
      await page.keyboard.press('Escape');
      await expect(question(page)).toHaveCount(0);
      await expect(page).toHaveURL(priceUrl(CEMENT));
      await expect(price(page)).toHaveValue('3,620');

      await leave(page);
      await question(page).getByRole('button', { name: 'Descartar' }).click();
      await expect(page).toHaveURL(drawerUrl(CEMENT));
      await expect(steps(page)).toHaveCount(2);
      await expect(button(page, 'Agregar precio')).toBeFocused();
      expect(server.inserts).toEqual([]);
      // The next close is one step, to the list.
      await page.keyboard.press('Escape');
      await expect(panel(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/insumos$/);
    });
  }

  test('a value typed and erased is no change', async ({ page, baseURL }) => {
    await open(page, baseURL);
    await addMaterial(page).click();
    await nameField(page).fill('Grava');
    await nameField(page).fill('');
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
  });

  test('leaving the site asks with the browser, only with changes', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, {
      path: `/insumos?insumo=${idOf(CEMENT)}&nuevo=precio`,
    });
    const asked: string[] = [];
    page.on('dialog', (dialog) => {
      asked.push(dialog.type());
      void dialog.accept();
    });
    await page.reload();
    await expect(price(page)).toBeFocused();
    expect(asked).toEqual([]);
    // Typed by hand: the browser asks only after a real interaction.
    await price(page).click();
    await page.keyboard.type('3620');
    await expect(price(page)).toHaveValue('3620');
    await page.evaluate(() => {
      window.location.reload();
    });
    await expect(price(page)).toHaveValue('');
    expect(asked).toEqual(['beforeunload']);
  });

  test('a filter that leaves the address does not ask', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, {
      path: `/insumos?filtro=agregados&insumo=${idOf(CEMENT)}&nuevo=precio`,
    });
    await price(page).fill('3,620');
    // The only aggregate is gone, and the owner comes back to the tab.
    await fakeMaterials(page, MATERIALS.slice(0, 1));
    await showTab(page);
    await expect(page).toHaveURL(priceUrl(CEMENT));
    await expect(question(page)).toHaveCount(0);
    await expect(price(page)).toHaveValue('3,620');
  });
});

test.describe('the form in the address', () => {
  test('a reload keeps it, and a direct link closes to the drawer, then to the list', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, {
      path: `/insumos?insumo=${idOf(CEMENT)}&nuevo=precio`,
    });
    await expect(price(page)).toBeFocused();
    await page.reload();
    await expect(price(page)).toBeFocused();
    const entries = await historyLength(page);
    await button(page, 'Cancelar').click();
    await expect(page).toHaveURL(drawerUrl(CEMENT));
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/insumos$/);
    await expect(panel(page)).toHaveCount(0);
    expect(await historyLength(page)).toBe(entries);
  });

  test('a new price of no known material says so and closes to the list', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { path: '/insumos?insumo=12&nuevo=precio' });
    await expect(
      panel(page).getByText('No encontramos este insumo. Regresa a la lista.'),
    ).toBeVisible();
    await expect(price(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/insumos$/);
    await expect(panel(page)).toHaveCount(0);
  });

  test('at 1024 px it fits, with its buttons in sight', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL, {
      path: `/insumos?insumo=${idOf(CEMENT)}&nuevo=precio`,
      width: 1024,
    });
    await fillPrice(page, '245', 'bulto');
    await expect(button(page, 'Guardar precio')).toBeInViewport();
    expect(
      await panel(page).evaluate((element) =>
        [...element.querySelectorAll('.field__box, .button')].every(
          (box) => box.scrollWidth <= box.clientWidth + 1,
        ),
      ),
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('price-1024.png') });
  });
});

test.describe('a refresh that fails with the panel open', () => {
  test('is told once, inside the panel, with its time and Reintentar', async ({
    page,
    baseURL,
  }, testInfo) => {
    test.slow();
    const server = await open(page, baseURL);
    await openPriceForm(page);
    await price(page).fill('3,620');
    await page.clock.setFixedTime(new Date('2026-12-20T10:05:00-06:00'));
    server.state.readsFail = true;
    await showTab(page);
    const notice = status(page).getByText('No pudimos actualizar la lista');
    await expect(notice).toBeVisible({ timeout: 15_000 });
    await expect(status(page)).toContainText(
      'No hay conexión. Revisa tu internet e intenta de nuevo. Ves lo que cargaste a las 9:32.',
    );
    // Not on the page behind it too, not even hidden.
    await expect(page.getByText('No pudimos actualizar la lista')).toHaveCount(
      1,
    );
    await expect(price(page)).toHaveValue('3,620');
    await page.screenshot({ path: testInfo.outputPath('price-stale.png') });

    server.state.readsFail = false;
    await button(page, 'Reintentar').click();
    await expect(notice).toHaveCount(0);
    await expect(
      panel(page).getByRole('heading', { name: 'Nuevo precio' }),
    ).toBeFocused();
    await expect(price(page)).toHaveValue('3,620');
  });

  test('closed, the page tells it', async ({ page, baseURL }) => {
    test.slow();
    const server = await open(page, baseURL);
    await cardLink(page, CEMENT).click();
    server.state.readsFail = true;
    await showTab(page);
    await expect(status(page)).toContainText('No pudimos actualizar la lista', {
      timeout: 15_000,
    });
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(
      page.getByRole('status').getByText('No pudimos actualizar la lista'),
    ).toBeVisible();
  });

  test('a second failure is announced again, and the button keeps the focus', async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const server = await open(page, baseURL, { path: '/entrar' });
    server.state.readsFail = true;
    await page.goto('/insumos');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('No hay conexión.', { timeout: 15_000 });
    // What a screen reader hears: text that a change puts in the alert.
    await alert.evaluate((element) => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes) {
          for (const node of addedNodes) {
            heard.push(node.textContent ?? '');
          }
        }
      }).observe(element, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    const heard = () => page.evaluate(() => Reflect.get(window, 'heard'));
    const retry = alert.getByRole('button', { name: 'Reintentar' });
    await retry.focus();
    await page.keyboard.press('Enter');
    await expect(retry).toBeDisabled();
    expect(await heard()).toEqual([]);
    await expect(retry).toBeEnabled({ timeout: 15_000 });
    expect(await heard()).toEqual([
      'No hay conexión. Revisa tu internet e intenta de nuevo.',
    ]);
    await expect(retry).toBeFocused();
  });
});
