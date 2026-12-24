import { expect, test, type Page } from '@playwright/test';

import { fakeMixDesignId, type FakeMixDesign } from './fake-mix-designs-server';
import { fakeMaterialId, type FakeMaterial } from './fake-owner-session';
import {
  back,
  button,
  CEMENT,
  detailUrl,
  GRAVEL,
  idOf,
  MATERIALS,
  MIXES,
  NO_CONNECTION,
  OPEN,
  open,
  panel,
  PUMPED,
  question,
  REDUCER,
  RETARDER,
  row,
  rowLink,
  rowLinks,
  SAND,
  scrollTop,
  showTab,
  status,
  title,
  WATER,
} from './mix-designs-page';

// The editor of design/admin-desktop/11-b-editor-con-insumos-al-lado.html, with
// the dialogs and the answers of 10-a-editor-en-tabla.html, frames 7 to 11
// (odd/tasks/admin-mix-designs.md, T4). Every name and quantity is invented:
// not partner data and not a recommendation.
test.use({ timezoneId: 'America/Mexico_City' });

const NEW_NAME = 'Guarnición 200';
const EDIT = `/mezclas/${idOf(OPEN)}/editar`;
const materialId = (name: string) =>
  fakeMaterialId(MATERIALS.findIndex((material) => material.name === name));
const byId = (quantities: Readonly<Record<string, string>>) =>
  Object.fromEntries(
    Object.entries(quantities).map(([name, value]) => [
      materialId(name),
      value,
    ]),
  );
const NEW_ID = fakeMixDesignId(MIXES.length);

const field = (page: Page, name: string) =>
  page.getByRole('textbox', { name, exact: true });
const quantity = (page: Page, material: string) =>
  field(page, `${material} por m³`);
const pick = (page: Page, material: string) =>
  button(page, `Agregar ${material}`);
const picks = (page: Page) =>
  page
    .getByRole('region', { name: 'Insumos que la mezcla no tiene' })
    .getByRole('button');
const save = (page: Page) => button(page, 'Guardar mezcla');
const answer = (page: Page, name: string) =>
  question(page).getByRole('button', { name, exact: true });
const alertWith = (page: Page, words: string) =>
  page.getByRole('alert').filter({ hasText: words });

const fillHeader = async (page: Page, name = NEW_NAME) => {
  await field(page, 'Nombre').fill(name);
  await field(page, "f'c").fill('200');
  await field(page, 'Revenimiento').fill('12.5');
  await field(page, 'TMA').fill('19');
};
const fillNew = async (page: Page, name = NEW_NAME) => {
  await fillHeader(page, name);
  await pick(page, CEMENT).click();
  await quantity(page, CEMENT).fill('300.250');
  await pick(page, WATER).click();
  await quantity(page, WATER).fill('190');
};
/** Nothing is cut at the right, and the bar is on the screen. */
const expectItFits = async (page: Page) => {
  await expect(save(page)).toBeInViewport({ ratio: 1 });
  expect(
    await page
      .locator('main')
      .evaluate((main) => main.scrollWidth <= main.clientWidth),
  ).toBe(true);
};

test.describe('a new mix design', () => {
  test('is created with the mouse from the list, and Back does not return to the form', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { mixes, blocked } = await open(page, baseURL, { height: 768 });
    await page.getByRole('link', { name: 'Nueva mezcla' }).click();
    await expect(page).toHaveURL(/\/mezclas\/nueva$/);
    await expect(title(page, 'Nueva mezcla')).toBeVisible();
    await expect(field(page, 'Nombre')).toBeFocused();
    await expectItFits(page);
    await page.screenshot({ path: testInfo.outputPath('mix-new-empty.png') });

    await fillHeader(page);
    await pick(page, CEMENT).click();
    await expect(quantity(page, CEMENT)).toBeFocused();
    // In the recipe, so no longer beside it.
    await expect(pick(page, CEMENT)).toHaveCount(0);
    await expect(status(page)).toHaveText(`Agregaste ${CEMENT} a la mezcla.`);
    await page.keyboard.type('300.250');
    await pick(page, REDUCER).click();
    await expect(quantity(page, REDUCER)).toBeFocused();
    await page.keyboard.type('1.7');
    await expect(row(page, REDUCER)).toContainText('Sin precio');
    await pick(page, WATER).click();
    await expect(quantity(page, WATER)).toBeFocused();
    await page.keyboard.type('190');
    await expectItFits(page);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath('mix-new-1280.png') });
    await page.setViewportSize({ width: 1024, height: 768 });
    await expectItFits(page);
    await page.screenshot({ path: testInfo.outputPath('mix-new-1024.png') });

    await save(page).click();
    await expect(title(page, NEW_NAME)).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`/mezclas/${NEW_ID}$`));
    await expect(status(page)).toHaveText(`Guardaste la mezcla ${NEW_NAME}`);
    // Its numbers travel as text, without the zero that adds nothing.
    expect(mixes.saves).toHaveLength(1);
    expect(mixes.saves[0]).toMatchObject({
      mix_design_id: null,
      name: NEW_NAME,
      strength_kg_cm2: '200',
      slump_cm: '12.5',
      max_aggregate_size_mm: '19',
    });
    expect(mixes.quantities(NEW_ID)).toEqual(
      byId({ [CEMENT]: '300.25', [REDUCER]: '1.7', [WATER]: '190' }),
    );
    await page.goBack();
    await expect(page).toHaveURL(/\/mezclas$/);
    await expect(rowLinks(page)).toHaveCount(13);
    await expect(rowLink(page, NEW_NAME)).toBeVisible();
    await expect(question(page)).toHaveCount(0);
    expect(blocked).toEqual([]);
  });

  test('is created with the keyboard alone', async ({ page, baseURL }) => {
    const { mixes } = await open(page, baseURL);
    const link = page.getByRole('link', { name: 'Nueva mezcla' });
    await link.focus();
    await page.keyboard.press('Enter');
    const press = async (...keys: string[]) => {
      for (const key of keys) {
        await page.keyboard.press(key);
      }
    };
    await expect(field(page, 'Nombre')).toBeFocused();
    for (const value of [NEW_NAME, '200', '12', '19']) {
      await page.keyboard.type(value);
      await press('Tab');
    }
    await expect(pick(page, CEMENT)).toBeFocused();
    await press('Enter');
    await expect(quantity(page, CEMENT)).toBeFocused();
    await page.keyboard.type('300');
    // Its button to remove it, and then the materials again.
    await press('Tab');
    await expect(button(page, `Quitar ${CEMENT}`)).toBeFocused();
    await press('Tab', 'Space');
    await expect(quantity(page, SAND)).toBeFocused();
    await page.keyboard.type('800');
    await press('Enter');
    await expect(title(page, NEW_NAME)).toBeFocused();
    expect(mixes.quantities(NEW_ID)).toEqual(
      byId({ [CEMENT]: '300', [SAND]: '800' }),
    );
  });

  test('each control is reached once with Tab, in the order of the page', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { path: '/mezclas/nueva' });
    await pick(page, REDUCER).click();
    await field(page, 'Nombre').focus();
    const names: string[] = [];
    for (let index = 0; index < 14; index += 1) {
      names.push(
        await page.evaluate(() => {
          const element = document.activeElement;
          const labels =
            element instanceof HTMLInputElement
              ? [...(element.labels ?? [])].map((label) => label.textContent)
              : [];
          return (
            element?.getAttribute('aria-label') ??
            labels[0] ??
            element?.textContent ??
            ''
          );
        }),
      );
      await page.keyboard.press('Tab');
    }
    expect(names).toEqual([
      'Nombre',
      "f'c",
      'Revenimiento',
      'TMA',
      `Agregar precio de ${REDUCER}`,
      `${REDUCER} por m³`,
      `Quitar ${REDUCER}`,
      `Agregar ${CEMENT}`,
      `Agregar ${SAND}`,
      `Agregar ${GRAVEL}`,
      `Agregar ${WATER}`,
      `Agregar ${RETARDER}`,
      'Cancelar',
      'Guardar mezcla',
    ]);
  });

  test('an incomplete one says what is missing beside each field, and the focus goes to the first', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { mixes } = await open(page, baseURL, {
      path: '/mezclas/nueva',
      height: 980,
    });
    await save(page).click();
    await expect(field(page, 'Nombre')).toBeFocused();
    await expect(field(page, 'Nombre')).toHaveAccessibleDescription(
      'Escribe el nombre de la mezcla.',
    );
    await expect(alertWith(page, 'Agrega al menos un insumo.')).toBeVisible();

    await fillHeader(page);
    await save(page).click();
    // Only the lines are missing: the materials to add take the focus.
    await expect(pick(page, CEMENT)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(alertWith(page, 'Agrega al menos un insumo.')).toHaveCount(0);
    await pick(page, SAND).click();
    await quantity(page, SAND).fill('800.1234');
    await field(page, 'Revenimiento').fill('14.25');
    await field(page, 'Nombre').fill('');
    await save(page).click();
    await expect(field(page, 'Nombre')).toBeFocused();
    await expect(field(page, 'Revenimiento')).toHaveAccessibleDescription(
      'cm Usa hasta 1 decimal.',
    );
    await expect(quantity(page, CEMENT)).toHaveAccessibleDescription(
      'kg Escribe este dato.',
    );
    await expect(quantity(page, SAND)).toHaveAccessibleDescription(
      'kg Usa hasta 3 decimales.',
    );
    await page.screenshot({ path: testInfo.outputPath('mix-errors.png') });
    await field(page, 'Nombre').fill(NEW_NAME);
    await field(page, 'Revenimiento').fill('14');
    await save(page).click();
    await expect(quantity(page, CEMENT)).toBeFocused();
    expect(mixes.saves).toEqual([]);
  });

  test('a name that is taken, also by an archived one in another case, is said under it', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { mixes } = await open(page, baseURL, { path: '/mezclas/nueva' });
    await fillNew(page, '  losa 250 INVIERNO 2025 ');
    await save(page).click();
    await expect(field(page, 'Nombre')).toHaveAccessibleDescription(
      'Ya tienes una mezcla con ese nombre.',
    );
    await expect(field(page, 'Nombre')).toBeFocused();
    await expect(page.getByText('No se guardó la mezcla')).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath('mix-duplicate-name.png'),
    });
    await field(page, 'Nombre').fill(NEW_NAME);
    await expect(
      alertWith(page, 'Ya tienes una mezcla con ese nombre.'),
    ).toHaveCount(0);
    await save(page).click();
    await expect(title(page, NEW_NAME)).toBeVisible();
    expect(mixes.saves).toHaveLength(2);
    expect(mixes.rows).toHaveLength(MIXES.length + 1);
  });

  test('without materials it starts by them', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL, {
      path: '/mezclas/nueva',
      mixes: [],
      materials: [],
      height: 500,
    });
    const start = page.getByRole('region', { name: 'Empieza por tus insumos' });
    await expect(start).toBeVisible();
    await expect(save(page)).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath('mix-new-no-materials.png'),
    });
    await start.getByRole('link', { name: 'Ir a Insumos' }).click();
    await expect(page).toHaveURL(/\/insumos\?nuevo=insumo$/);
  });
});

test.describe('the lines', () => {
  test('one that is removed goes back to the materials, and can be added again empty', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { path: EDIT });
    await expect(quantity(page, CEMENT)).toHaveValue('345');
    await expect(
      page.getByText('Ya usaste todos tus insumos en esta mezcla.'),
    ).toBeVisible();
    await button(page, `Quitar ${SAND}`).click();
    // The next line takes the focus, and the one before it at the end.
    await expect(quantity(page, GRAVEL)).toBeFocused();
    await expect(status(page)).toHaveText(`Quitaste ${SAND} de la mezcla.`);
    await button(page, `Quitar ${RETARDER}`).click();
    await expect(quantity(page, REDUCER)).toBeFocused();
    await expect(picks(page)).toHaveCount(2);
    await pick(page, SAND).click();
    await expect(quantity(page, SAND)).toBeFocused();
    await expect(quantity(page, SAND)).toHaveValue('');
    await expect(
      page.getByRole('table').getByRole('rowheader').last(),
    ).toContainText(SAND);
    // The others keep what they had.
    await expect(quantity(page, GRAVEL)).toHaveValue('905');
  });

  test('with the last one gone, the focus goes to its material', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { path: '/mezclas/nueva' });
    await pick(page, WATER).click();
    await button(page, `Quitar ${WATER}`).click();
    await expect(pick(page, WATER)).toBeFocused();
    await expect(page.getByText('Aún no tiene renglones.')).toBeVisible();
  });

  const MANY: readonly FakeMaterial[] = Array.from(
    { length: 60 },
    (_, index) => ({
      name: `Insumo ${String(index + 1).padStart(2, '0')}`,
      kind: 'other',
      prices: [{ validFrom: '2026-12-01', cents: 10000, unit: 'kg' }],
    }),
  );
  const FULL: FakeMixDesign = {
    name: 'Mezcla llena',
    strength: '250',
    slump: '14',
    size: '19',
    lines: Object.fromEntries(MANY.slice(0, 50).map(({ name }) => [name, '1'])),
  };

  test('50 are the most, and typing stays quick with them', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL, {
      path: `/mezclas/${fakeMixDesignId(0)}/editar`,
      mixes: [FULL],
      materials: MANY,
    });
    const reason = page.getByText(
      'Una mezcla lleva hasta 50 insumos. Quita uno para agregar otro.',
    );
    await expect(reason).toBeVisible();
    await expect(picks(page)).toHaveCount(10);
    for (const item of await picks(page).all()) {
      await expect(item).toBeDisabled();
    }
    await page.screenshot({ path: testInfo.outputPath('mix-50-lines.png') });

    // Each key is on the page well under a tenth of a second.
    const last = quantity(page, 'Insumo 50');
    await last.focus();
    const worst = await last.evaluate(async (input: HTMLInputElement) => {
      let slowest = 0;
      for (let index = 0; index < 20; index += 1) {
        const start = performance.now();
        input.setRangeText('1', input.value.length, input.value.length, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((resolve) => {
          requestAnimationFrame(() => {
            setTimeout(resolve);
          });
        });
        slowest = Math.max(slowest, performance.now() - start);
      }
      return slowest;
    });
    testInfo.annotations.push({
      type: 'slowest key',
      description: `${worst.toFixed(1)} ms`,
    });
    expect(worst).toBeLessThan(100);

    // The field with the focus is not under the bar.
    const bar = await save(page).boundingBox();
    const box = await last.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(bar?.y ?? 0);

    await button(page, 'Quitar Insumo 07').click();
    await expect(reason).toHaveCount(0);
    await expect(pick(page, 'Insumo 60')).toBeEnabled();
    await pick(page, 'Insumo 60').click();
    await expect(quantity(page, 'Insumo 60')).toBeFocused();
    await expect(reason).toBeVisible();
  });

  test('a material with no price gets it without losing what was typed', async ({
    page,
    baseURL,
  }) => {
    const { materials, mixes } = await open(page, baseURL);
    await page.getByRole('link', { name: 'Nueva mezcla' }).click();
    await fillHeader(page);
    await pick(page, REDUCER).click();
    await quantity(page, REDUCER).fill('1.7');
    const add = button(page, `Agregar precio de ${REDUCER}`);
    await add.click();
    await expect(question(page)).toHaveCount(0);
    await expect(panel(page)).toBeVisible();
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    await expect(question(page)).toHaveCount(0);
    await expect(add).toBeFocused();
    await add.click();
    await panel(page).getByLabel('Precio sin IVA').fill('18.50');
    await panel(page)
      .getByRole('radio', { name: 'litro', exact: true })
      .click();
    await panel(page).getByRole('button', { name: 'Guardar precio' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(add).toHaveCount(0);
    await expect(quantity(page, REDUCER)).toBeFocused();
    await expect(quantity(page, REDUCER)).toHaveValue('1.7');
    await expect(field(page, 'Nombre')).toHaveValue(NEW_NAME);
    expect(materials.inserts).toHaveLength(1);
    await save(page).click();
    await expect(title(page, NEW_NAME)).toBeVisible();
    expect(mixes.saves).toHaveLength(1);
  });
});

test.describe('an edit', () => {
  test('changes what is saved and returns to its detail', async ({
    page,
    baseURL,
  }, testInfo) => {
    const { mixes } = await open(page, baseURL, { height: 1050 });
    await rowLink(page, OPEN).click();
    await page.getByRole('link', { name: 'Editar', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${EDIT}$`));
    await expect(title(page, 'Editar mezcla')).toBeFocused();
    await expect(field(page, 'Nombre')).toHaveValue(OPEN);
    await expect(field(page, "f'c")).toHaveValue('250');
    await expect(field(page, 'TMA')).toHaveValue('19');
    await expect(quantity(page, REDUCER)).toHaveValue('1.7');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({ path: testInfo.outputPath('mix-edit-dark.png') });
    await page.emulateMedia({ colorScheme: 'light' });

    await button(page, `Quitar ${RETARDER}`).click();
    await quantity(page, CEMENT).fill('350');
    await save(page).click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(status(page)).toHaveText(`Guardaste la mezcla ${OPEN}`);
    await expect(title(page, OPEN)).toBeFocused();
    await expect(row(page, CEMENT)).toContainText('350 kg');
    await expect(row(page, RETARDER)).toHaveCount(0);
    const { [RETARDER]: _removed, ...kept } = PUMPED;
    expect(mixes.quantities(idOf(OPEN))).toEqual(
      byId({ ...kept, [CEMENT]: '350' }),
    );
    expect(mixes.saves.map((saved) => saved.mix_design_id)).toEqual([
      idOf(OPEN),
    ]);
    await back(page).click();
    await expect(rowLinks(page)).toHaveCount(12);
  });

  test('from a direct link closes to its detail', async ({ page, baseURL }) => {
    await open(page, baseURL, { path: EDIT });
    await button(page, 'Cancelar').click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(
      page.getByRole('link', { name: 'Editar', exact: true }),
    ).toBeFocused();
  });

  for (const path of [
    '/mezclas/00000000-0000-4000-8000-0000000000ff/editar',
    '/mezclas/12/editar',
    '/mezclas/nueva?copia=00000000-0000-4000-8000-0000000000ff',
  ]) {
    test(`${path} says that it is not there`, async ({ page, baseURL }) => {
      await open(page, baseURL, { path });
      await expect(
        page.getByText('No encontramos esta mezcla. Regresa a la lista.'),
      ).toBeVisible();
      await back(page).click();
      await expect(rowLinks(page)).toHaveCount(12);
    });
  }
});

test('a copy starts with the data of the other one and writes nothing until it is saved', async ({
  page,
  baseURL,
}, testInfo) => {
  const { mixes } = await open(page, baseURL, { height: 1070 });
  await rowLink(page, OPEN).click();
  await page.getByRole('link', { name: 'Duplicar' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/mezclas/nueva\\?copia=${idOf(OPEN)}$`),
  );
  await expect(title(page, 'Nueva mezcla (copia)')).toBeVisible();
  await expect(field(page, 'Nombre')).toBeFocused();
  await expect(field(page, 'Nombre')).toHaveValue(`${OPEN} (copia)`);
  await expect(quantity(page, SAND)).toHaveValue('815');
  await page.screenshot({ path: testInfo.outputPath('mix-copy.png') });
  // Nothing was changed, so nothing is asked.
  await page.goBack();
  await expect(page).toHaveURL(detailUrl(OPEN));
  await expect(page.getByRole('link', { name: 'Duplicar' })).toBeFocused();
  expect(mixes.saves).toEqual([]);

  await page.keyboard.press('Enter');
  await save(page).click();
  await expect(title(page, `${OPEN} (copia)`)).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/mezclas/${NEW_ID}$`));
  expect(mixes.quantities(NEW_ID)).toEqual(byId(PUMPED));
  expect(mixes.quantities(idOf(OPEN))).toEqual(byId(PUMPED));
  await page.goBack();
  await expect(title(page, OPEN)).toBeVisible();
});

test.describe('leaving with changes', () => {
  test('asks for the link, for Cancelar, for the navigation and for Back', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL);
    await page.getByRole('link', { name: 'Nueva mezcla' }).click();
    await field(page, 'Nombre').fill('Losa');
    const exits = [
      () => back(page).click(),
      () => button(page, 'Cancelar').click(),
      () => page.getByRole('link', { name: 'Insumos', exact: true }).click(),
      () => page.goBack(),
    ];
    for (const leave of exits) {
      await leave();
      await expect(question(page)).toHaveAccessibleName(
        '¿Descartar lo que capturaste?',
      );
      await expect(answer(page, 'Seguir editando')).toBeFocused();
      if (leave === exits[0]) {
        await page.screenshot({
          path: testInfo.outputPath('mix-leave-question.png'),
        });
      }
      await page.keyboard.press('Escape');
      await expect(question(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/mezclas\/nueva$/);
      await expect(field(page, 'Nombre')).toHaveValue('Losa');
    }
    await page.goBack();
    await answer(page, 'Descartar').click();
    await expect(page).toHaveURL(/\/mezclas$/);
    await expect(
      page.getByRole('link', { name: 'Nueva mezcla' }),
    ).toBeFocused();
  });

  test('closing the browser tab shows its own question', async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, { path: '/mezclas/nueva' });
    const asked: string[] = [];
    page.on('dialog', (dialog) => {
      asked.push(dialog.type());
      void dialog.dismiss();
    });
    await field(page, 'Nombre').pressSequentially('Losa');
    await page.close({ runBeforeUnload: true });
    await expect.poll(() => asked).toEqual(['beforeunload']);
  });

  test('an untouched form asks nothing', async ({ page, baseURL }) => {
    await open(page, baseURL);
    await page.getByRole('link', { name: 'Nueva mezcla' }).click();
    await expect(field(page, 'Nombre')).toBeFocused();
    await page.goBack();
    await expect(rowLinks(page)).toHaveCount(12);
    await expect(question(page)).toHaveCount(0);
  });
});

test.describe('reading again', () => {
  test('coming back to the tab keeps what was typed, also when the read fails', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const { mixes } = await open(page, baseURL, { path: EDIT });
    await quantity(page, CEMENT).fill('351.5');
    const { reads } = mixes.state;
    mixes.setQuantity(idOf(OPEN), materialId(WATER), '200');
    await showTab(page);
    await expect.poll(() => mixes.state.reads).toBeGreaterThan(reads);
    await expect(quantity(page, CEMENT)).toHaveValue('351.5');
    await expect(quantity(page, WATER)).toHaveValue('198');
    mixes.state.readsFail = true;
    await showTab(page);
    await expect(
      page.getByText('No pudimos actualizar tus mezclas'),
    ).toBeVisible({ timeout: 20_000 });
    await expect(quantity(page, CEMENT)).toHaveValue('351.5');
  });

  test('an untouched form follows what was saved somewhere else', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, { path: EDIT });
    await expect(quantity(page, WATER)).toHaveValue('198');
    mixes.setQuantity(idOf(OPEN), materialId(WATER), '200');
    await showTab(page);
    await expect(quantity(page, WATER)).toHaveValue('200');
    await quantity(page, CEMENT).fill('350');
    await save(page).click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    expect(mixes.saves).toHaveLength(1);
  });

  test('a first load that fails offers to retry', async ({ page, baseURL }) => {
    test.slow();
    const { mixes } = await open(page, baseURL, {
      path: '/mezclas/nueva',
      ready: (servers) => {
        servers.mixes.state.readsFail = true;
      },
    });
    const alert = alertWith(page, 'No pudimos cargar tus mezclas');
    await expect(alert).toBeVisible({ timeout: 20_000 });
    mixes.state.readsFail = false;
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(save(page)).toBeVisible();
  });
});

/** An edit whose save finds that somebody else changed the water. */
const saveOverAChange = async (page: Page, baseURL: string | undefined) => {
  const { mixes } = await open(page, baseURL, { height: 1050 });
  await rowLink(page, OPEN).click();
  await page.getByRole('link', { name: 'Editar', exact: true }).click();
  await quantity(page, CEMENT).fill('350');
  mixes.setQuantity(idOf(OPEN), materialId(WATER), '200');
  await save(page).click();
  await expect(question(page)).toHaveAccessibleName(
    'Esta mezcla cambió mientras la editabas',
  );
  await expect(answer(page, 'Seguir editando')).toBeFocused();
  expect(mixes.saves).toEqual([]);
  return mixes;
};

test.describe('changed somewhere else', () => {
  test('the owner keeps editing, and is asked again on the next save', async ({
    page,
    baseURL,
  }, testInfo) => {
    const mixes = await saveOverAChange(page, baseURL);
    await page.screenshot({ path: testInfo.outputPath('mix-changed.png') });
    await answer(page, 'Seguir editando').click();
    await expect(save(page)).toBeFocused();
    await expect(quantity(page, CEMENT)).toHaveValue('350');
    await save(page).click();
    await expect(question(page)).toBeVisible();
    expect(mixes.saves).toEqual([]);
  });

  test('or opens the saved one and drops what was typed', async ({
    page,
    baseURL,
  }) => {
    const mixes = await saveOverAChange(page, baseURL);
    await answer(page, 'Abrir la guardada').click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(title(page, OPEN)).toBeFocused();
    await expect(row(page, WATER)).toContainText('200 L');
    await expect(row(page, CEMENT)).toContainText('345 kg');
    await expect(status(page)).toHaveText('');
    await expect(question(page)).toHaveCount(0);
    expect(mixes.saves).toEqual([]);
  });

  test('or saves theirs, and one more change asks again', async ({
    page,
    baseURL,
  }) => {
    const mixes = await saveOverAChange(page, baseURL);
    mixes.setQuantity(idOf(OPEN), materialId(WATER), '205');
    const { reads } = mixes.state;
    await answer(page, 'Guardar la mía').click();
    await expect.poll(() => mixes.state.reads).toBeGreaterThan(reads);
    await expect(answer(page, 'Seguir editando')).toBeFocused();
    expect(mixes.saves).toEqual([]);
    await answer(page, 'Guardar la mía').click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    await expect(status(page)).toHaveText(`Guardaste la mezcla ${OPEN}`);
    expect(mixes.saves).toHaveLength(1);
    expect(mixes.quantities(idOf(OPEN))).toEqual(
      byId({ ...PUMPED, [CEMENT]: '350' }),
    );
  });

  test('when nobody can tell, nothing is saved and it says so', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const { mixes } = await open(page, baseURL, { path: EDIT });
    await quantity(page, CEMENT).fill('350');
    mixes.state.readsFail = true;
    await save(page).click();
    await expect(alertWith(page, 'No se guardó la mezcla')).toContainText(
      `${NO_CONNECTION} Lo que capturaste sigue aquí.`,
      { timeout: 20_000 },
    );
    expect(mixes.saves).toEqual([]);
  });

  test('a save that sent nothing does not make the version of somebody else its own', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const { mixes } = await open(page, baseURL, { path: EDIT });
    await quantity(page, CEMENT).fill('350');
    mixes.state.readsFail = true;
    await save(page).click();
    await expect(alertWith(page, 'No se guardó la mezcla')).toBeVisible({
      timeout: 20_000,
    });
    // Somebody else stores what that save would have stored.
    mixes.state.readsFail = false;
    mixes.setQuantity(idOf(OPEN), materialId(CEMENT), '350');
    await quantity(page, CEMENT).fill('355');
    await save(page).click();
    await expect(question(page)).toHaveAccessibleName(
      'Esta mezcla cambió mientras la editabas',
    );
    expect(mixes.saves).toEqual([]);
    expect(mixes.quantities(idOf(OPEN))).toEqual(
      byId({ ...PUMPED, [CEMENT]: '350' }),
    );
  });
});

test.describe('a save with no answer', () => {
  test('that a gateway answered is saved when the server has it', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, { path: '/mezclas/nueva' });
    await fillNew(page);
    mixes.state.fate = 'gatewayAfter';
    await save(page).click();
    await expect(title(page, NEW_NAME)).toBeVisible();
    await expect(status(page)).toHaveText(`Guardaste la mezcla ${NEW_NAME}`);
    expect(mixes.saves).toHaveLength(1);
  });

  test('that a gateway stopped says so, and a retry of the edit saves it', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, { path: EDIT });
    await quantity(page, CEMENT).fill('350');
    mixes.state.fate = 'gateway';
    await save(page).click();
    await expect(alertWith(page, 'No se guardó la mezcla')).toContainText(
      'Algo salió mal. Intenta de nuevo. Lo que capturaste sigue aquí.',
    );
    mixes.state.fate = 'answer';
    await save(page).click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    expect(mixes.quantities(idOf(OPEN))).toEqual(
      byId({ ...PUMPED, [CEMENT]: '350' }),
    );
  });

  test('that arrived counts as saved', async ({ page, baseURL }) => {
    const { mixes } = await open(page, baseURL, { path: '/mezclas/nueva' });
    await fillNew(page);
    mixes.state.fate = 'loseAnswer';
    await save(page).click();
    await expect(title(page, NEW_NAME)).toBeVisible();
    await expect(status(page)).toHaveText(`Guardaste la mezcla ${NEW_NAME}`);
    expect(mixes.saves).toHaveLength(1);
  });

  test('that never arrived says so, keeps what was typed and can be sent again', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, { path: EDIT });
    await quantity(page, CEMENT).fill('350');
    mixes.state.fate = 'lose';
    await save(page).click();
    await expect(alertWith(page, 'No se guardó la mezcla')).toContainText(
      `${NO_CONNECTION} Lo que capturaste sigue aquí.`,
    );
    await expect(quantity(page, CEMENT)).toHaveValue('350');
    mixes.state.fate = 'answer';
    await save(page).click();
    await expect(page).toHaveURL(detailUrl(OPEN));
    expect(mixes.quantities(idOf(OPEN))).toEqual(
      byId({ ...PUMPED, [CEMENT]: '350' }),
    );
  });

  test('that nobody can tell about says so, and a retry with other data makes no second one', async ({
    page,
    baseURL,
  }, testInfo) => {
    test.slow();
    const { mixes } = await open(page, baseURL, { path: '/mezclas/nueva' });
    await fillNew(page);
    mixes.state.fate = 'loseAnswer';
    mixes.state.readsFail = true;
    await save(page).click();
    await expect(
      alertWith(page, 'No sabemos si se guardó la mezcla'),
    ).toBeVisible({ timeout: 20_000 });
    // At the start of the page, also when the owner saved from its end.
    await expect(
      alertWith(page, 'No sabemos si se guardó la mezcla'),
    ).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('mix-unknown.png') });
    mixes.state.fate = 'answer';
    mixes.state.readsFail = false;
    await quantity(page, WATER).fill('195');
    await save(page).click();
    await expect(title(page, NEW_NAME)).toBeVisible();
    expect(mixes.rows).toHaveLength(MIXES.length + 1);
    expect(mixes.saves.map((saved) => saved.mix_design_id)).toEqual([
      null,
      NEW_ID,
    ]);
    expect(mixes.quantities(NEW_ID)).toEqual(
      byId({ [CEMENT]: '300.25', [WATER]: '195' }),
    );
  });
});

test('while it saves, a double click sends once, nothing changes and nobody leaves', async ({
  page,
  baseURL,
}) => {
  const { mixes } = await open(page, baseURL);
  await page.getByRole('link', { name: 'Nueva mezcla' }).click();
  await fillNew(page);
  mixes.state.fate = 'hold';
  await save(page).dblclick();
  const saving = button(page, 'Guardando…');
  await expect(saving).toBeDisabled();
  await expect(field(page, 'Nombre')).not.toBeEditable();
  await expect(button(page, `Quitar ${WATER}`)).toBeDisabled();
  await expect(pick(page, SAND)).toBeDisabled();
  await page.goBack();
  await back(page).click();
  await expect(page).toHaveURL(/\/mezclas\/nueva$/);
  await expect(question(page)).toHaveCount(0);
  await expect.poll(() => mixes.held.length).toBe(1);
  await mixes.release();
  await expect(title(page, NEW_NAME)).toBeFocused();
  expect(mixes.saves).toHaveLength(1);
});

test('a refused save from the end of a long recipe shows why', async ({
  page,
  baseURL,
}) => {
  const { mixes } = await open(page, baseURL, { path: EDIT, height: 500 });
  await quantity(page, RETARDER).fill('0.7');
  expect(await scrollTop(page)).toBeGreaterThan(0);
  mixes.state.fate = 'refuse';
  await save(page).click();
  await expect(alertWith(page, 'No se guardó la mezcla')).toBeInViewport();
  await expect(alertWith(page, 'No se guardó la mezcla')).toContainText(
    'No tienes permiso para hacer esto.',
  );
});
