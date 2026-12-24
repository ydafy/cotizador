import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router';
import { renderToStaticMarkup } from 'react-dom/server';

import { textBlocks } from '@/shared/testing/markup';

import type { MaterialFilter } from '../logic/material-filter';
import { MaterialsView, type MaterialsRead } from './materials-view';

const TODAY = '2026-12-20';

// Invented materials and prices, not partner data.
const material = (
  name: string,
  kind: Material['kind'] = 'aggregate',
): Material => ({
  id: name,
  name,
  kind,
  quantityUnit: 'kg',
  densityKgPerM3: null,
});
const price = (
  materialId: string,
  validFrom: string,
  priceBeforeIvaCents: number,
  unit: Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'> = {
    purchaseUnit: 'm3',
    bagKg: null,
  },
): MaterialPrice => ({
  id: `${materialId}-${validFrom}`,
  materialId,
  priceBeforeIvaCents,
  validFrom,
  ...unit,
});

const loaded = (
  materials: Material[],
  prices: MaterialPrice[] = [],
  loadedAt = new Date(2026, 11, 20, 9, 32),
): MaterialsRead => ({
  data: { value: { materials, prices }, loadedAt },
  error: null,
  loading: false,
  failures: 0,
  today: TODAY,
  retry: () => undefined,
});

// Each card links to its drawer, so the view needs a router.
const router = createRouter({
  routeTree: createRootRoute(),
  history: createMemoryHistory({
    initialEntries: ['/insumos?filtro=agregados'],
  }),
});

const render = (
  read: MaterialsRead,
  filter: MaterialFilter = 'all',
  panelOpen = false,
) =>
  renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <MaterialsView
        read={read}
        filter={filter}
        onFilter={() => undefined}
        onAddMaterial={() => undefined}
        panelOpen={panelOpen}
      />
    </RouterContextProvider>,
  );

// The text a reader gets, block by block.
const text = (html: string) => textBlocks(html).replaceAll('&quot;', '"');

const cards = (html: string) =>
  [...html.matchAll(/<li\b.*?<\/li>/g)].map(([card]) => card);

const renderCard = (...prices: MaterialPrice[]) => {
  const [html = ''] = cards(render(loaded([material('Arena')], prices)));
  return html;
};

describe('a material card', () => {
  test('shows the name, the kind, the price with its unit, the trend and the age', () => {
    const html = renderCard(
      price('Arena', '2026-05-05', 39500),
      price('Arena', '2026-12-01', 42000),
    );
    expect(text(html)).toContain('|Agregado|');
    expect(text(html)).toContain('|$420.00|por m³ sin IVA|');
    expect(html).toMatch(
      /<svg[^>]*role="img"[^>]*aria-label="Subió de \$395\.00 a \$420\.00 desde may 2026"/,
    );
    expect(text(html)).toContain('|may 2026|dic 2026|');
    expect(text(html)).toContain('|Precio de hace 19 días|');
  });

  test('its name is its only link, which opens the drawer and keeps the filter', () => {
    const html = renderCard();
    expect(html.match(/<a\b|<button\b/g)).toEqual(['<a']);
    expect(html).toMatch(
      /<h2[^>]*><a[^>]*href="\/insumos\?filtro=agregados&amp;insumo=Arena"[^>]*>Arena<\/a><\/h2>/,
    );
  });

  test.each([
    ['fell', 41000, 39000, 'Bajó de $410.00 a $390.00 desde ago 2026'],
    ['equal', 41000, 41000, 'Está en $410.00, igual que en ago 2026'],
  ])('the trend text when the price %s', (_label, before, now, label) => {
    expect(
      renderCard(
        price('Arena', '2026-08-01', before),
        price('Arena', '2026-12-01', now),
      ),
    ).toContain(`aria-label="${label}"`);
  });

  test('one price says so instead of drawing a line', () => {
    const html = renderCard(price('Arena', '2026-12-01', 42000));
    expect(text(html)).toContain('|Un solo precio|');
    expect(html).not.toContain('role="img"');
  });

  test('a price after a unit change says the unit changed, with no amount (S5)', () => {
    const html = renderCard(
      price('Arena', '2026-08-01', 25000, { purchaseUnit: 't', bagKg: null }),
      price('Arena', '2026-12-01', 42000),
    );
    expect(text(html)).toContain('|Cambió la unidad de compra|');
    expect(html).not.toContain('$250.00');
    expect(html).not.toContain('role="img"');
  });

  test('a scheduled price is in the trend and in the text', () => {
    const html = renderCard(
      price('Arena', '2026-05-05', 39500),
      price('Arena', '2026-12-01', 42000),
      price('Arena', '2027-01-01', 43500),
    );
    expect(html).toContain(
      'aria-label="Subió de $395.00 a $420.00 desde may 2026. Programado: $435.00 desde el 1 ene 2027"',
    );
    expect(text(html)).toContain('|Programado: $435.00 desde el 1 ene 2027|');
    expect(text(html)).toContain('|may 2026|ene 2027|');
  });

  test('a scheduled price in another unit says its unit and stays out of the trend', () => {
    const html = renderCard(
      price('Arena', '2026-05-05', 39500),
      price('Arena', '2026-12-01', 42000),
      price('Arena', '2027-01-01', 28000, { purchaseUnit: 't', bagKg: null }),
    );
    expect(html).toContain(
      'aria-label="Subió de $395.00 a $420.00 desde may 2026"',
    );
    expect(text(html)).toContain(
      '|Programado: $280.00 por tonelada desde el 1 ene 2027|',
    );
  });

  test('without a price it says Sin precio and what to do', () => {
    const html = renderCard();
    expect(text(html)).toContain('|Sin precio|');
    expect(text(html)).toContain('|Sin historial. Agrega su primer precio.|');
    expect(html).not.toContain('revísalo');
  });

  test('with only a scheduled price it says Sin precio and when it starts', () => {
    const html = renderCard(price('Arena', '2027-01-01', 43500));
    expect(text(html)).toContain('|Sin precio|');
    expect(text(html)).toContain(
      '|Programado: $435.00 por m³ desde el 1 ene 2027|',
    );
    expect(text(html)).not.toContain('Sin historial');
  });

  test.each([
    [TODAY, 'Precio de hoy'],
    ['2026-12-19', 'Precio de hace 1 día'],
    ['2026-11-21', 'Precio de hace 29 días'],
    ['2026-11-20', 'Precio de hace 1 mes'],
    ['2026-09-21', 'Precio de hace 2 meses'],
    ['2026-09-20', 'Precio de hace 3 meses · revísalo'],
  ])('a price since %s: %s', (validFrom, age) => {
    expect(text(renderCard(price('Arena', validFrom, 42000)))).toContain(
      `|${age}|`,
    );
  });

  test('a bag says its kg', () => {
    expect(
      text(
        renderCard(
          price('Arena', '2026-12-01', 24500, {
            purchaseUnit: 'bag',
            bagKg: '50',
          }),
        ),
      ),
    ).toContain('|$245.00|por bulto de 50 kg sin IVA|');
  });
});

describe('the grid and its filters', () => {
  const read = loaded(
    [
      material('Curador', 'admixture'),
      material('Arena'),
      material('Cemento', 'cement'),
    ],
    [
      price('Arena', '2026-12-01', 42000),
      price('Cemento', '2026-12-01', 345000),
    ],
  );

  test('counts the materials, offers the filters and orders the cards', () => {
    const html = render(read);
    expect(text(html)).toContain('|Insumos|3 insumos|');
    expect(text(html)).toContain(
      '|Todos · 3|Para revisar · 1|Cemento · 1|Agregados · 1|Aditivos · 1|',
    );
    expect(
      cards(html).map((card) => /<h2[^>]*><a[^>]*>(.*?)</.exec(card)?.[1]),
    ).toEqual(['Cemento', 'Arena', 'Curador']);
    expect(html).not.toContain('Precios de hace más de');
  });

  test('Para revisar says what it counts and keeps those cards', () => {
    const html = render(read, 'review');
    expect(text(html)).toContain(
      '|Precios de hace más de 90 días y sin precio.|',
    );
    expect(cards(html)).toHaveLength(1);
    expect(text(html)).toContain('|Insumos|3 insumos|');
  });

  test('Para revisar with none says so', () => {
    const html = render(
      loaded([material('Arena')], [price('Arena', '2026-12-01', 42000)]),
      'review',
    );
    expect(text(html)).toContain('|No tienes insumos por revisar.|');
    expect(cards(html)).toHaveLength(0);
  });

  test('a kind with no materials shows Todos', () => {
    expect(cards(render(read, 'fiber'))).toHaveLength(3);
  });

  test('one material is "1 insumo"', () => {
    expect(text(render(loaded([material('Arena')])))).toContain('|1 insumo|');
  });
});

describe('the states', () => {
  test('loading announces itself and hides its shapes from a screen reader', () => {
    const html = render({ ...loaded([]), data: null, loading: true });
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/<output[^>]*>Cargando tus insumos…<\/output>/);
    expect(html).toMatch(/<ul[^>]*aria-hidden="true"/);
    expect(html).not.toContain('role="radiogroup"');
  });

  test('empty says what goes in the list', () => {
    const html = render(loaded([]));
    expect(text(html)).toContain('|Aún no tienes insumos|');
    expect(text(html)).toContain(
      '|Tu lista empieza vacía para que quede igual a tu planta.|',
    );
    expect(html).not.toContain('role="radiogroup"');
    // The card has the only action.
    expect(html).not.toMatch(/<a\b/);
    expect(html.match(/<button\b/g)).toHaveLength(1);
    expect(text(html)).toMatch(/igual a tu planta\.\|Agregar insumo\|/);
  });

  test('every other state adds a material from the head', () => {
    for (const read of [
      loaded([material('Arena')]),
      { ...loaded([]), data: null, loading: true },
      { ...loaded([]), data: null, error: 'network' as const },
    ]) {
      expect(render(read)).toMatch(
        /<h1.*<button[^>]*button--primary[^>]*>.*?Agregar insumo<\/button>/,
      );
    }
  });

  test('with a panel open the failed refresh is told there, not here too', () => {
    const read = { ...loaded([material('Arena')]), error: 'network' as const };
    expect(render(read)).toContain('No pudimos actualizar la lista');
    expect(render(read, 'all', true)).not.toContain(
      'No pudimos actualizar la lista',
    );
  });

  test('a first failure says why, with Reintentar', () => {
    const html = render({ ...loaded([]), data: null, error: 'network' });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain('|No pudimos cargar tus insumos|');
    expect(text(html)).toContain(
      '|No hay conexión. Revisa tu internet e intenta de nuevo.|',
    );
    expect(text(html)).toContain('|Reintentar|');
    expect(text(html)).not.toContain('Aún no tienes insumos');
  });

  test.each([
    ['a first load', null],
    ['a refresh', loaded([material('Arena')]).data],
  ])(
    'while it retries %s, the notice stays with its button disabled',
    (_l, data) => {
      const html = render({
        ...loaded([]),
        data,
        error: 'network',
        loading: true,
      });
      // Focusable, so a keyboard user keeps the place.
      expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Reintentar/);
      expect(html).not.toMatch(/<button[^>]* disabled=/);
    },
  );

  test.each([
    [new Date(2026, 11, 20, 9, 32), 'Ves lo que cargaste a las 9:32.'],
    [new Date(2026, 11, 20, 13, 5), 'Ves lo que cargaste a las 13:05.'],
    [new Date(2026, 11, 20, 1, 7), 'Ves lo que cargaste a la 1:07.'],
    [
      new Date(2026, 11, 19, 18, 0),
      'Ves lo que cargaste el 19 dic 2026 a las 18:00.',
    ],
  ])('a failed refresh keeps the cards: %#', (loadedAt, stale) => {
    const html = render({
      ...loaded([material('Arena')], [], loadedAt),
      error: 'network',
    });
    expect(html).toContain('role="status"');
    expect(text(html)).toContain('|No pudimos actualizar la lista|');
    expect(text(html)).toContain(
      `|No hay conexión. Revisa tu internet e intenta de nuevo. ${stale}|`,
    );
    expect(text(html)).toContain('|Reintentar|');
    expect(cards(html)).toHaveLength(1);
  });
});
