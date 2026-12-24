import { expect, test } from '@playwright/test';

import { fakeMixDesignsServer } from './fake-mix-designs-server';
import { fakeMaterialId } from './fake-owner-session';
import {
  CEMENT,
  SAND,
  GRAVEL,
  WATER,
  REDUCER,
  RETARDER,
  MATERIALS,
  OPEN,
  LAST,
  OLD,
  MIXES,
  IN_ORDER,
  idOf,
  NO_CONNECTION,
  open,
  mix,
  PUMPED,
  title,
  rowLinks,
  rowLink,
  row,
  listRow,
  strengthBlock,
  chip,
  button,
  back,
  question,
  panel,
  status,
  detailUrl,
  scrollTop,
  showTab,
  confirm,
} from './mix-designs-page';

// Mezclas of design/admin-desktop: the list of 12-mezclas-por-resistencia.html
// and the detail of 09-mezclas-lista-y-detalle.html
// (odd/tasks/admin-mix-designs.md, T3 and T5).
test.use({ timezoneId: 'America/Mexico_City' });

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
        "f'c",
        'Mezcla',
        'Revenimiento',
        'TMA',
        'Insumos',
      ]);
      await expect(listRow(page, OPEN).getByRole('rowheader')).toHaveText(
        `${OPEN}1 insumo sin precio`,
      );
      await expect(listRow(page, OPEN).getByRole('cell')).toHaveText([
        '14 cm',
        '19 mm',
        '6',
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
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.screenshot({
        path: testInfo.outputPath(`mix-list-dark-${width}.png`),
      });
      expect(blocked).toEqual([]);
    });
  }

  test("each f'c shows once, in a block of one size in the middle of its group", async ({
    page,
    baseURL,
  }, testInfo) => {
    const long =
      'Losa de entrepiso 250 bombeable con fibra y retardante para colados largos en temporada de calor';
    await open(page, baseURL, {
      width: 1024,
      mixes: [...MIXES, mix(long, '250', '18', '19', { lines: PUMPED })],
    });
    await expect(rowLinks(page)).toHaveCount(13);
    const groups = await page
      .getByRole('table')
      .locator('tbody')
      .evaluateAll((bodies) =>
        bodies.map((body) => {
          const group = body.getBoundingClientRect();
          const block = body
            .querySelector('.mix-strength')!
            .getBoundingClientRect();
          return {
            rows: body.querySelectorAll('tr').length,
            height: block.height,
            width: block.width,
            above: block.top - group.top,
            below: group.bottom - block.bottom,
          };
        }),
      );
    // 100, 150, 200, 250, 300 and 350.
    expect(groups.map(({ rows }) => rows)).toEqual([1, 2, 2, 4, 2, 2]);
    const [first] = groups;
    for (const { height, width, above, below } of groups) {
      expect(height).toBe(first?.height);
      expect(width).toBe(first?.width);
      // The line between two groups is half in each.
      expect(Math.abs(above - below)).toBeLessThanOrEqual(2);
      expect(above).toBeGreaterThan(0);
    }
    await page.screenshot({ path: testInfo.outputPath('mix-long-name.png') });
  });

  test("a screen reader hears the f'c with the name of every row", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL);
    await expect(rowLinks(page)).toHaveCount(12);
    // As a header of the rows of its group, once.
    await expect(strengthBlock(page, '250')).toHaveCount(1);
    // And with each link, for who goes from one to the next.
    for (const name of ['Zapata 250', 'Losa 250', OPEN]) {
      await expect(rowLink(page, name)).toHaveAccessibleDescription(
        "f'c 250 kg/cm²",
      );
    }
    await expect(rowLink(page, LAST)).toHaveAccessibleDescription(
      "f'c 350 kg/cm²",
    );
  });

  test('the pointer lights a row and its arrow, and never the block', async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL);
    const lit = (name: string) =>
      listRow(page, name).evaluate((element) => {
        const style = (selector: string) => {
          const part = element.querySelector(selector);
          return part && getComputedStyle(part);
        };
        return {
          name: style('[scope="row"]')?.backgroundColor,
          last: style('td:last-child')?.backgroundColor,
          arrow: style('td:last-child svg')?.color,
          strength: style('[scope="rowgroup"]')?.backgroundColor,
        };
      });
    // The first of its group, which holds the block.
    const first = 'Zapata 250';
    const still = await lit(first);
    await listRow(page, first).hover({ position: { x: 700, y: 20 } });
    const hovered = await lit(first);
    expect(hovered.name).not.toBe(still.name);
    expect(hovered.last).toBe(hovered.name);
    expect(hovered.arrow).not.toBe(still.arrow);
    expect(hovered.strength).toBe(still.strength);
    await page.screenshot({ path: testInfo.outputPath('mix-hover.png') });

    // The block is of the group: it lights nothing and opens nothing.
    await strengthBlock(page, '250').hover();
    expect(await lit(first)).toEqual(still);
    await strengthBlock(page, '250').click();
    await expect(page).toHaveURL(/\/mezclas$/);
  });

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
    await listRow(page, LAST).scrollIntoViewIfNeeded();
    const before = await scrollTop(page);
    expect(before).toBeGreaterThan(0);
    // Far from the name, over the last column.
    await listRow(page, LAST).click({ position: { x: 850, y: 20 } });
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
  }, testInfo) => {
    await open(page, baseURL, { path: '/mezclas?ver=archivadas' });
    await rowLink(page, OLD).focus();
    // The whole row shows the focus, up to the block of its f'c.
    const focus = await rowLink(page, OLD).evaluate((element) => {
      const cover = getComputedStyle(element, '::after');
      return { line: cover.outlineStyle, width: parseFloat(cover.width) };
    });
    const whole = await listRow(page, OLD).boundingBox();
    const block = await strengthBlock(page, '250').boundingBox();
    expect(focus.line).toBe('solid');
    expect(focus.width).toBeCloseTo(
      (whole?.width ?? 0) - (block?.width ?? 0),
      0,
    );
    await page.screenshot({ path: testInfo.outputPath('mix-focus.png') });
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

  test('with a gateway error it is read again before anything is told', async ({
    page,
    baseURL,
  }) => {
    const { mixes } = await open(page, baseURL, {
      path: `/mezclas/${idOf(OPEN)}`,
    });
    mixes.state.fate = 'gateway';
    await confirm(page, 'Archivar');
    await expect(page.getByRole('alert')).toContainText(
      'No se guardó el cambioAlgo salió mal. Intenta de nuevo.',
    );
    // Any failure from here on is a flash.
    await page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes) {
          for (const node of addedNodes) {
            if (node.textContent?.includes('No se guardó')) {
              seen.push(node.textContent);
            }
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    mixes.state.fate = 'gatewayAfter';
    await confirm(page, 'Archivar');
    await expect(status(page)).toContainText(`Archivaste «${OPEN}»`);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, 'seen'))).toEqual([]);
    expect(mixes.updates).toHaveLength(2);
  });

  test('answered, it stays archived when the read after it fails', async ({
    page,
    baseURL,
  }) => {
    test.slow();
    const { mixes } = await open(page, baseURL);
    await rowLink(page, OPEN).click();
    mixes.state.readsFail = true;
    await confirm(page, 'Archivar');
    // supabase-js tries a read again for about 7 seconds before it gives up.
    await expect(
      status(page).filter({ hasText: 'No pudimos actualizar tus mezclas' }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Archivada', { exact: true })).toBeVisible();
    await expect(button(page, 'Restaurar')).toBeVisible();
    await expect(
      status(page).filter({ hasText: `Archivaste «${OPEN}»` }),
    ).toBeVisible();
    await back(page).click();
    await expect(chip(page, 'Archivadas · 3')).toBeVisible();
    await expect(rowLinks(page)).toHaveCount(11);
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
