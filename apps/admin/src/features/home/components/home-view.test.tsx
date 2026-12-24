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

import { textBlocks as text, textIn } from '@/shared/testing/markup';

import { HomeView, type HomeReads } from './home-view';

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

const at = (hour: number, minute: number) =>
  new Date(2026, 11, 20, hour, minute);
const idle = {
  error: null,
  loading: false,
  failures: 0,
  today: TODAY,
  retry: () => undefined,
};
const materialsRead = (
  materials: Material[],
  prices: MaterialPrice[] = [],
): HomeReads['materials'] => ({
  ...idle,
  data: { value: { materials, prices }, loadedAt: at(9, 32) },
});
const mixesRead = (count: number): HomeReads['mixDesigns'] => ({
  ...idle,
  data: { value: { count }, loadedAt: at(9, 30) },
});
const LOADING = { ...idle, data: null, loading: true };
const failedLoad = (error: 'network' | 'timeout' | 'unclear' | 'unknown') => ({
  ...idle,
  data: null,
  error,
  failures: 1,
});

// Each row links to a drawer, so the view needs a router.
const router = createRouter({
  routeTree: createRootRoute(),
  history: createMemoryHistory({ initialEntries: ['/'] }),
});
const render = (reads: HomeReads) =>
  renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <HomeView displayName="Laura Méndez" reads={reads} />
    </RouterContextProvider>,
  );

const headings = (html: string) =>
  [...html.matchAll(/<h(\d)[^>]*>(.*?)<\/h\1>/g)].map(
    ([, level, inner = '']) => `${level} ${textIn(inner)}`,
  );
const links = (html: string) =>
  [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(
    ([, href, inner = '']) => [textIn(inner), href],
  );
/** The section whose heading is `title`. */
const section = (html: string, title: string) =>
  [...html.matchAll(/<section\b.*?<\/section>/g)].find(([part]) =>
    new RegExp(`<h2[^>]*>${title}`).test(part),
  )?.[0] ?? '';

const MIXED: HomeReads = {
  materials: materialsRead(
    [
      material('Cemento', 'cement'),
      material('Arena'),
      material('Grava'),
      material('Curador', 'admixture'),
    ],
    [
      price('Cemento', '2026-09-28', 328000),
      price('Cemento', '2026-12-01', 345000),
      price('Cemento', '2027-01-01', 359000),
      price('Arena', '2026-06-15', 42000),
      price('Grava', '2026-11-01', 38000),
    ],
  ),
  mixDesigns: mixesRead(3),
};
const HEALTHY: HomeReads = {
  materials: materialsRead(
    [material('Arena')],
    [price('Arena', '2026-12-01', 42000)],
  ),
  mixDesigns: mixesRead(3),
};

describe('Inicio with data', () => {
  test('greets by the first name and goes from what needs attention to what comes', () => {
    expect(headings(render(MIXED))).toEqual([
      '1 Hola, Laura',
      '2 Necesita tu atención',
      '3 Curador',
      '3 Arena',
      '2 Tu planta',
      '3 Insumos',
      '3 Sin precio',
      '3 Para revisar',
      '3 Mezclas activas',
      '2 Último cambio de precio',
      '3 Cemento',
      '2 Próximos precios programados 1 precio',
      '3 Cemento',
    ]);
  });

  test('each row that needs attention is one link to its drawer, and says why', () => {
    const html = section(render(MIXED), 'Necesita tu atención');
    expect(links(html)).toEqual([
      ['Curador', '/insumos?insumo=Curador'],
      ['Arena', '/insumos?insumo=Arena'],
    ]);
    expect(text(html)).toContain(
      '|Curador|Aditivo|Sin precio|Sin historial. Agrega su primer precio.|',
    );
    expect(text(html)).toContain(
      '|Arena|Agregado|$420.00|por m³ sin IVA|Precio de hace 6 meses · revísalo|',
    );
  });

  test('a material with only a scheduled price says when it starts', () => {
    const html = render({
      ...HEALTHY,
      materials: materialsRead(
        [material('Arena')],
        [price('Arena', '2027-01-01', 43500)],
      ),
    });
    expect(text(section(html, 'Necesita tu atención'))).toContain(
      '|Sin precio|Programado: $435.00 por m³ desde el 1 ene 2027|',
    );
    // Nothing is in effect, so nothing changed yet.
    expect(html).not.toContain('Último cambio de precio');
  });

  test.each([
    [5, []],
    [6, [['Ver los 6 por revisar', '/insumos?filtro=revisar']]],
  ])('with %i it shows five and, for more, the way to all', (count, seeAll) => {
    const rows = Array.from({ length: count }, (_, index) =>
      material(`Arena ${index + 1}`),
    );
    const html = section(
      render({ ...HEALTHY, materials: materialsRead(rows) }),
      'Necesita tu atención',
    );
    expect(html.match(/<h3/g)).toHaveLength(5);
    expect(links(html).slice(5)).toEqual(seeAll);
  });

  test('the figures count what the reads say, each with its link', () => {
    const html = section(render(MIXED), 'Tu planta');
    expect(text(html)).toContain(
      '|Insumos|4|Cemento 1 · Agregados 2 · Aditivos 1|',
    );
    expect(text(html)).toContain('|Sin precio|1|Curador|');
    expect(text(html)).toContain(
      '|Para revisar|2|Precios de hace más de 90 días y sin precio.|',
    );
    expect(text(html)).toContain(
      '|Mezclas activas|3|Tus recetas por m³, para verlas o cambiarlas.|',
    );
    expect(links(html)).toEqual([
      ['Insumos', '/insumos'],
      ['Sin precio', '/insumos?insumo=Curador'],
      ['Para revisar', '/insumos?filtro=revisar'],
      ['Mezclas activas', '/mezclas'],
    ]);
  });

  test.each([
    [['Grava', 'Arena'], 'Arena y Grava'],
    [['Grava', 'Arena', 'Cal', 'Balastre'], 'Arena, Balastre y 2 más'],
  ])('several without a price: %j', (names, caption) => {
    const html = section(
      render({
        ...HEALTHY,
        materials: materialsRead(names.map((name) => material(name))),
      }),
      'Tu planta',
    );
    expect(text(html)).toContain(`|Sin precio|${names.length}|${caption}|`);
    expect(links(html)).toContainEqual([
      'Sin precio',
      '/insumos?filtro=revisar',
    ]);
  });

  test('when nothing needs attention it says so, and links only to the lists', () => {
    const html = render(HEALTHY);
    expect(html).not.toContain('Necesita tu atención');
    expect(text(html)).toContain(
      '|Sin precio|0|Todos tus insumos tienen precio vigente.|',
    );
    expect(text(html)).toContain(
      '|Para revisar|0|No tienes insumos por revisar.|',
    );
    expect(links(section(html, 'Tu planta'))).toEqual([
      ['Insumos', '/insumos'],
      ['Mezclas activas', '/mezclas'],
    ]);
    expect(html).not.toContain('Próximos precios programados');
  });

  test('materials with no mix designs: 0, still with the way to the list', () => {
    const html = render({ ...HEALTHY, mixDesigns: mixesRead(0) });
    expect(text(html)).toContain(
      '|Mezclas activas|0|Tus recetas por m³, para verlas o cambiarlas.|',
    );
    expect(links(html)).toContainEqual(['Mezclas activas', '/mezclas']);
    expect(html).not.toContain('Configura tu planta');
  });

  test('the latest change shows its price, its trend and the difference in pesos', () => {
    const html = section(render(MIXED), 'Último cambio de precio');
    expect(text(html)).toContain(
      '|Cemento|Cemento|$3,450.00|por m³ sin IVA · desde el 1 dic 2026|',
    );
    expect(html).toContain(
      'aria-label="Subió de $3,280.00 a $3,450.00 desde sep 2026. Programado: $3,590.00 desde el 1 ene 2027"',
    );
    expect(text(html)).toContain(
      '|Precio de hace 19 días|+$170.00 sobre el anterior|',
    );
    expect(links(html)).toEqual([['Cemento', '/insumos?insumo=Cemento']]);
  });

  test('a change of unit shows no amount (S5)', () => {
    const html = render({
      ...HEALTHY,
      materials: materialsRead(
        [material('Cemento', 'cement')],
        [
          price('Cemento', '2026-06-01', 330000),
          price('Cemento', '2026-12-01', 24500, {
            purchaseUnit: 'bag',
            bagKg: '50',
          }),
          price('Cemento', '2027-01-01', 360000),
        ],
      ),
    });
    for (const title of [
      'Último cambio de precio',
      'Próximos precios programados',
    ]) {
      expect(text(section(html, title))).toContain(
        '|Cambió la unidad de compra|',
      );
      expect(section(html, title)).not.toContain('sobre el anterior');
    }
  });

  test('the scheduled prices say when they start, in words', () => {
    const html = section(render(MIXED), 'Próximos precios programados');
    expect(text(html)).toContain(
      '|Cemento|Cemento|$3,590.00|por m³ sin IVA|+$140.00 sobre el anterior|Programado|desde el 1 ene 2027|Entra en 12 días|',
    );
  });

  test('its lists are lists', () => {
    const html = render(MIXED);
    // Attention, figures and scheduled prices.
    expect(html.match(/<ul[^>]*role="list"/g)).toHaveLength(3);
  });
});

describe('the states', () => {
  test('loading announces itself and hides its shapes from a screen reader', () => {
    const html = render({ materials: LOADING, mixDesigns: LOADING });
    expect(headings(html)).toEqual(['1 Hola, Laura', '2 Tu planta']);
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(
      /<output[^>]*>Cargando los datos de tu planta…<\/output>/,
    );
    expect(html).toMatch(/<ul[^>]*aria-hidden="true"/);
    expect(html).not.toMatch(/<a\b|<button\b/);
    expect(text(html)).not.toMatch(/\|\d+\|/);
  });

  test('a company with no materials sees only where to start', () => {
    const html = render({
      materials: materialsRead([]),
      mixDesigns: mixesRead(0),
    });
    expect(headings(html)).toEqual([
      '1 Hola, Laura',
      '2 Empieza por tus insumos',
    ]);
    expect(links(html)).toEqual([['Agregar insumo', '/insumos?nuevo=insumo']]);
    expect(html).toMatch(/<a[^>]*class="sillar button button--primary"/);
    expect(text(html)).toContain(
      '|Solo tú, como dueño, ves tus costos. Tus vendedores no.|',
    );
  });

  test('both reads fail at once: one notice with the reason, and no figure', () => {
    const html = render({
      materials: failedLoad('network'),
      mixDesigns: failedLoad('network'),
    });
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(text(html)).toContain(
      '|No pudimos cargar los datos de tu planta|No hay conexión. Revisa tu internet e intenta de nuevo.|Reintentar|',
    );
    expect(headings(html)).toEqual(['1 Hola, Laura']);
  });

  test('both reads fail for different reasons: both are told, and no sentence twice', () => {
    const html = render({
      materials: failedLoad('network'),
      mixDesigns: failedLoad('timeout'),
    });
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(text(html)).toContain(
      '|No pudimos cargar los datos de tu planta|Insumos: No hay conexión. Mezclas: La conexión tardó demasiado. Revisa tu internet e intenta de nuevo.|Reintentar|',
    );
  });

  test('reasons with nothing in common, on a refresh, come before the time', () => {
    const html = render({
      materials: { ...MIXED.materials, error: 'unknown' },
      mixDesigns: { ...MIXED.mixDesigns, error: 'network' },
    });
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(text(html)).toContain(
      '|No pudimos actualizar los datos de tu planta|Insumos: Algo salió mal. Intenta de nuevo. Mezclas: No hay conexión. Revisa tu internet e intenta de nuevo. Ves lo que cargaste a las 9:30.|Reintentar|',
    );
  });

  test('two failures that read the same are one reason', () => {
    const html = render({
      materials: failedLoad('unclear'),
      mixDesigns: failedLoad('unknown'),
    });
    expect(text(html)).toContain(
      '|No pudimos cargar los datos de tu planta|Algo salió mal. Intenta de nuevo.|Reintentar|',
    );
  });

  test('both load again after a failure: only the loading page', () => {
    const again = { ...failedLoad('network'), loading: true };
    const html = render({ materials: again, mixDesigns: again });
    expect(html).toBe(render({ materials: LOADING, mixDesigns: LOADING }));
  });

  test('the mix designs load again while the materials show: loading, and no failure', () => {
    const html = render({
      ...MIXED,
      mixDesigns: { ...failedLoad('unknown'), loading: true },
    });
    expect(html).not.toContain('No pudimos');
    expect(html).toMatch(/<output[^>]*>Cargando tus mezclas…<\/output>/);
    expect(html).not.toContain('Cargando los datos');
  });

  test('the materials fail again while the mix designs still load: one state each', () => {
    const html = render({
      materials: failedLoad('network'),
      mixDesigns: { ...failedLoad('network'), loading: true },
    });
    expect(text(html)).toContain('|No pudimos cargar tus insumos|');
    expect(text(html)).not.toContain('No pudimos cargar tus mezclas');
    expect(html).toMatch(/<output[^>]*>Cargando tus mezclas…<\/output>/);
  });

  test('a failed refresh that runs again keeps the page and says that it loads', () => {
    const html = render({
      materials: { ...MIXED.materials, error: 'network', loading: true },
      mixDesigns: { ...MIXED.mixDesigns, error: 'network', loading: true },
    });
    expect(html).not.toContain('No pudimos');
    expect(html).toMatch(
      /<output[^>]*>Cargando los datos de tu planta…<\/output>/,
    );
    expect(html).not.toContain('aria-busy');
    expect(text(html)).toContain('|Insumos|4|');
    expect(text(html)).toContain('|Mezclas activas|3|');
  });

  test('a refresh that never failed says nothing', () => {
    const html = render({
      materials: { ...MIXED.materials, loading: true },
      mixDesigns: { ...MIXED.mixDesigns, loading: true },
    });
    expect(html).toBe(render(MIXED));
  });

  test('only the mix designs fail: everything else shows, and no 0', () => {
    const html = render({ ...MIXED, mixDesigns: failedLoad('unknown') });
    expect(text(html)).toContain(
      '|No pudimos cargar tus mezclas|Algo salió mal. Intenta de nuevo.|Reintentar|',
    );
    expect(text(html)).toContain('|Insumos|4|');
    expect(html).toContain('Necesita tu atención');
    expect(html).not.toContain('Mezclas activas');
  });

  test('only the materials fail: the mix designs still show', () => {
    const html = render({ ...MIXED, materials: failedLoad('timeout') });
    expect(text(html)).toContain(
      '|No pudimos cargar tus insumos|La conexión tardó demasiado. Revisa tu internet e intenta de nuevo.|Reintentar|',
    );
    expect(text(html)).toContain('|Mezclas activas|3|');
    expect(headings(html)).toEqual([
      '1 Hola, Laura',
      '2 Tu planta',
      '3 Mezclas activas',
    ]);
  });

  test('the mix designs still on their way say so, never 0', () => {
    const html = render({ ...MIXED, mixDesigns: LOADING });
    expect(html).toMatch(/<output[^>]*>Cargando tus mezclas…<\/output>/);
    expect(text(html)).toContain('|Insumos|4|');
    expect(text(html)).not.toContain('|Mezclas activas|0|');
  });

  test('a refresh of both that fails keeps the page and says from when it is', () => {
    const html = render({
      materials: { ...MIXED.materials, error: 'network' },
      mixDesigns: { ...MIXED.mixDesigns, error: 'network' },
    });
    expect(html.match(/role="status"/g)).toHaveLength(1);
    // The older of the two answers.
    expect(text(html)).toContain(
      '|No pudimos actualizar los datos de tu planta|No hay conexión. Revisa tu internet e intenta de nuevo. Ves lo que cargaste a las 9:30.|Reintentar|',
    );
    expect(text(html)).toContain('|Insumos|4|');
    expect(text(html)).toContain('|Mezclas activas|3|');
  });

  test.each([
    ['materials', 'No pudimos actualizar tus insumos', '9:32'],
    ['mixDesigns', 'No pudimos actualizar tus mezclas', '9:30'],
  ] as const)('a refresh of the %s alone that fails', (part, title, time) => {
    const html = render({
      ...MIXED,
      [part]: { ...MIXED[part], error: 'network' },
    });
    expect(text(html)).toContain(`|${title}|`);
    expect(text(html)).toContain(`Ves lo que cargaste a las ${time}.`);
    expect(text(html)).toContain('|Mezclas activas|3|');
  });

  test('with no materials, only a failure of the materials matters', () => {
    const empty = materialsRead([]);
    expect(
      render({ materials: empty, mixDesigns: failedLoad('network') }),
    ).not.toContain('No pudimos');
    const html = render({
      materials: { ...empty, error: 'network' },
      mixDesigns: { ...mixesRead(0), error: 'network' },
    });
    expect(text(html)).toContain('|No pudimos actualizar tus insumos|');
    expect(html).toContain('Empieza por tus insumos');
  });
});
