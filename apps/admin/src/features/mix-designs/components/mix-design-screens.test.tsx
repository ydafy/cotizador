import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import type {
  MixDesign,
  MixDesignLine,
  MixMaterial,
  MixMaterialPrice,
} from '@cotizador/costs/mix-design-rows';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { MixDesignsRead } from '../hooks/use-mix-designs';
import type { MixDesignNews } from '../logic/mix-design-news';
import { MixDesignDetail } from './mix-design-detail';
import { MixDesignsView } from './mix-designs-view';

const TODAY = '2026-12-22';

// Invented mix designs, materials and quantities, not partner data.
const mix = (
  name: string,
  strengthKgCm2: string,
  slumpCm: string,
  archivedAt: string | null = null,
): MixDesign => ({
  id: name,
  name,
  strengthKgCm2,
  slumpCm,
  maxAggregateSizeMm: '19',
  archivedAt,
});
const AT = '2026-12-18T09:00:00+00:00';
const MATERIALS: MixMaterial[] = [
  { id: 'agua', name: 'Agua', kind: 'water', quantityUnit: 'l' },
  { id: 'aditivo', name: 'Aditivo', kind: 'admixture', quantityUnit: 'l' },
  { id: 'fibra', name: 'Fibra', kind: 'fiber', quantityUnit: 'kg' },
  { id: 'cemento', name: 'Cemento', kind: 'cement', quantityUnit: 'kg' },
];
// The admixture has no price, and the fiber only one that starts tomorrow.
const PRICES: MixMaterialPrice[] = [
  { materialId: 'agua', validFrom: '2026-01-01' },
  { materialId: 'cemento', validFrom: TODAY },
  { materialId: 'fibra', validFrom: '2026-12-23' },
];
const line = (
  mixDesignId: string,
  materialId: string,
  quantityPerM3: string,
): MixDesignLine => ({
  id: `${mixDesignId}-${materialId}`,
  mixDesignId,
  materialId,
  quantityPerM3,
});
const MIXES = [
  mix('Trabe', '300', '16'),
  mix('Losa', '250', '14'),
  mix('Losa vieja', '250', '12', AT),
  mix('Firme', '90', '10'),
];
const LINES = [
  line('Losa', 'agua', '198'),
  line('Losa', 'aditivo', '1.7'),
  line('Losa', 'fibra', '0.6'),
  line('Losa', 'cemento', '1345.5'),
  line('Firme', 'cemento', '200'),
  line('Trabe', 'cemento', '400'),
  line('Trabe', 'aditivo', '2'),
  line('Losa vieja', 'cemento', '300'),
];

const idle = {
  error: null,
  loading: false,
  failures: 0,
  today: TODAY,
  retry: () => undefined,
};
const read = (
  mixes: MixDesign[] = MIXES,
  materials: MixMaterial[] = MATERIALS,
): MixDesignsRead => ({
  ...idle,
  data: {
    value: { mixes, lines: LINES, materials, prices: PRICES },
    loadedAt: new Date(2026, 11, 22, 9, 32),
  },
});
const LOADING: MixDesignsRead = { ...idle, data: null, loading: true };
const FAILED: MixDesignsRead = {
  ...idle,
  data: null,
  error: 'network',
  failures: 1,
};

// The rows and the way back are links, so the pages need a router.
const router = createRouter({
  routeTree: createRootRoute(),
  history: createMemoryHistory({ initialEntries: ['/'] }),
});
const render = (page: ReactNode) =>
  renderToStaticMarkup(
    <RouterContextProvider router={router}>{page}</RouterContextProvider>,
  );
const ignore = () => undefined;
const list = (
  state: MixDesignsRead,
  filter: 'active' | 'archived' = 'active',
) =>
  render(
    <MixDesignsView
      read={state}
      filter={filter}
      onFilter={ignore}
      keptScroll={{ current: 0 }}
    />,
  );
const detail = (
  state: MixDesignsRead,
  mixDesignId: string | null,
  {
    news = null,
    archiving = false,
  }: { news?: MixDesignNews | null; archiving?: boolean } = {},
) =>
  render(
    <MixDesignDetail
      read={state}
      mixDesignId={mixDesignId}
      news={news}
      archiving={archiving}
      onArchive={ignore}
      onAddPrice={ignore}
      onBack={undefined}
    />,
  );

const text = (html: string) =>
  html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const unescaped = (html: string) => html.replaceAll('&#x27;', "'");
/** The cells of each row of the table, the head first. */
const rows = (html: string) =>
  [...html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/g)].map(([, row = '']) =>
    [...row.matchAll(/<(?:th|td)\b[^>]*>(.*?)<\/(?:th|td)>/g)].map(
      ([, cell = '']) =>
        unescaped(cell.replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim(),
    ),
  );
const radios = (html: string) =>
  [
    ...html.matchAll(
      /<span[^>]*role="radio"[^>]*aria-checked="(\w+)"[^>]*>(.*?)<\/span>/g,
    ),
  ].map(([, checked, label]) => [label, checked === 'true']);
const buttons = (html: string) =>
  [...html.matchAll(/<button\b[^>]*>(.*?)<\/button>/g)].map(([, inner = '']) =>
    inner.replace(/<[^>]+>/g, ''),
  );

/** The words between the tags. */
const textIn = (html: string) =>
  html
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1))
    .join('');

/** The links that look like buttons, with where they go. */
const actions = (html: string) =>
  [
    ...html.matchAll(/<a\b[^>]*class="sillar button[^"]*"[^>]*>(.*?)<\/a>/g),
  ].map(([link, inner = '']) => [
    textIn(inner),
    /href="([^"]*)"/.exec(link)?.[1],
  ]);
const newLinks = (html: string) =>
  actions(html)
    .filter(([name]) => name === 'Nueva mezcla')
    .map(([, href]) => href);

const HEAD = ["f'c", 'Mezcla', 'Revenimiento', 'TMA', 'Insumos'];

describe('the list', () => {
  test("is a table by f'c and then slump, with what each one misses under its name", () => {
    const html = list(read());
    expect(rows(html)).toEqual([
      HEAD,
      ['90 kg/cm²', 'Firme', '10 cm', '19 mm', '1'],
      ['250 kg/cm²', 'Losa 2 insumos sin precio', '14 cm', '19 mm', '4'],
      ['300 kg/cm²', 'Trabe 1 insumo sin precio', '16 cm', '19 mm', '2'],
    ]);
    expect(html).toMatch(/<caption[^>]*>Mezclas activas<\/caption>/);
    expect(unescaped(text(html))).toContain(
      "|3 activas, de menor a mayor f'c|",
    );
  });

  test("each f'c shows once, as the header of the rows of its group", () => {
    const html = list(
      read([
        mix('Trabe', '300', '16'),
        mix('Losa', '250', '14'),
        mix('Zapata', '250', '10'),
        mix('Firme', '250', '12'),
      ]),
    );
    expect(rows(html).map(([first]) => first)).toEqual([
      "f'c",
      '250 kg/cm²',
      'Firme',
      'Losa 2 insumos sin precio',
      '300 kg/cm²',
    ]);
    expect(
      [...html.matchAll(/<tbody\b[^>]*>(.*?)<\/tbody>/g)].map(
        ([, body = '']) => [
          body.match(/<tr\b/g)?.length,
          /<th[^>]*scope="rowgroup"[^>]*>/.exec(body)?.[0].match(/\d+/)?.[0],
        ],
      ),
    ).toEqual([
      [3, '3'],
      [1, '1'],
    ]);
  });

  test("the link of each row is described by its f'c, also below the first of the group", () => {
    const html = list(
      read([mix('Losa', '1250', '14'), mix('Zapata', '1250', '10')]),
    );
    const textOf = (id: string) => {
      const [, tag, inner = ''] =
        new RegExp(`<(\\w+)[^>]* id="${id}"[^>]*>(.*?)</\\1>`).exec(html) ?? [];
      return tag && unescaped(inner.replace(/<[^>]+>/g, ''));
    };
    expect(
      [...html.matchAll(/<a[^>]*aria-describedby="([^"]*)"[^>]*>/g)].map(
        ([, ids = '']) => ids.split(' ').map(textOf).join(' '),
      ),
    ).toEqual(["f'c 1,250 kg/cm²", "f'c 1,250 kg/cm²"]);
  });

  test('each row is one link to its mix design, named by it', () => {
    const html = list(read());
    expect(
      [...html.matchAll(/<th scope="row"><a[^>]*href="([^"]*)"[^>]*>/g)].map(
        ([, href]) => href,
      ),
    ).toEqual(['/mezclas/Firme', '/mezclas/Losa', '/mezclas/Trabe']);
    // Those and the one of a new mix design.
    expect(html.match(/<a\b/g)).toHaveLength(4);
  });

  test('offers a new one, also while it loads or fails', () => {
    for (const state of [read(), LOADING, FAILED]) {
      expect(newLinks(list(state))).toEqual(['/mezclas/nueva']);
    }
  });

  test('the filter counts both sides and shows only the chosen one', () => {
    expect(radios(list(read()))).toEqual([
      ['Activas · 3', true],
      ['Archivadas · 1', false],
    ]);
    const html = list(read(), 'archived');
    expect(radios(html)).toEqual([
      ['Activas · 3', false],
      ['Archivadas · 1', true],
    ]);
    expect(rows(html).slice(1)).toEqual([
      ['250 kg/cm²', 'Losa vieja', '12 cm', '19 mm', '1'],
    ]);
    expect(html).toMatch(/<caption[^>]*>Mezclas archivadas<\/caption>/);
    expect(text(html)).toContain('|1 archivada|');
  });

  test('there is no filter with nothing archived, whatever the address asks', () => {
    const html = list(read([mix('Losa', '250', '14')]), 'archived');
    expect(radios(html)).toEqual([]);
    expect(rows(html)).toHaveLength(2);
    expect(text(html)).toContain('|1 activa|');
  });

  test('with only archived ones Activas says so', () => {
    const html = list(read([mix('Losa vieja', '250', '12', AT)]));
    expect(radios(html)).toEqual([
      ['Activas · 0', true],
      ['Archivadas · 1', false],
    ]);
    expect(html).not.toContain('<table');
    expect(text(html)).toContain(
      '|No tienes mezclas activas. Crea una nueva o restaura una archivada.|',
    );
  });

  test('with no mix designs it says what one is, and offers the first one in the card', () => {
    const html = list(read([]));
    expect(html).toMatch(/<h2[^>]*>Aún no tienes mezclas<\/h2>/);
    expect(text(html)).toContain(
      '|Si te falta un insumo, agrégalo primero en Insumos.|',
    );
    expect(newLinks(html)).toEqual(['/mezclas/nueva']);
    expect(newLinks(html.slice(html.indexOf('<section')))).toHaveLength(1);
    expect(html).not.toMatch(/<table|<button|role="radio"/);
  });

  test('with no materials either it starts by them', () => {
    const html = list(read([], []));
    expect(html).toMatch(/<h2[^>]*>Empieza por tus insumos<\/h2>/);
    expect(html).toMatch(
      /<a[^>]*href="\/insumos\?nuevo=insumo"[^>]*>Ir a Insumos<\/a>/,
    );
    expect(html).not.toContain('Aún no tienes mezclas');
    expect(newLinks(html)).toEqual([]);
  });

  test('loading announces itself, with the shape of the table and no number', () => {
    const html = list(LOADING);
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/<output[^>]*>Cargando tus mezclas…<\/output>/);
    expect(html).toMatch(/aria-hidden="true"[^>]*>.*skeleton-line/);
    // The heads and the groups of the table, with nothing in them yet.
    const [head, ...body] = rows(html);
    expect(head).toEqual(HEAD);
    expect(body.length).toBeGreaterThan(1);
    expect(body.flat().join('')).toBe('');
    expect(html).toContain('scope="rowgroup"');
    expect(html).not.toMatch(/role="radio"|<caption/);
  });

  test('a first load that fails is an error, never an empty list', () => {
    const html = list(FAILED);
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain(
      '|No pudimos cargar tus mezclas|No hay conexión. Revisa tu internet e intenta de nuevo.|Reintentar|',
    );
    expect(html).not.toMatch(/<table|Aún no tienes/);
  });

  test('a refresh that fails keeps the table and says from when it is', () => {
    const html = list({ ...read(), error: 'network', failures: 1 });
    expect(html).toContain('role="status"');
    expect(text(html)).toContain(
      '|No pudimos actualizar tus mezclas|No hay conexión. Revisa tu internet e intenta de nuevo. Ves lo que cargaste a las 9:32.|Reintentar|',
    );
    expect(rows(html)).toHaveLength(4);
  });
});

describe('the detail', () => {
  test("shows f'c, slump and TMA with their units", () => {
    const html = detail(read(), 'Losa');
    expect(html).toMatch(/<h1[^>]*>Losa<\/h1>/);
    expect(
      [...html.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(
        ([, name = '', value]) => [unescaped(name), value],
      ),
    ).toEqual([
      ["f'c", '250 kg/cm²'],
      ['Revenimiento', '14 cm'],
      ['TMA', '19 mm'],
    ]);
  });

  test('its lines go by kind, in the unit of each material, and say what has no price today', () => {
    const html = detail(read(), 'Losa');
    expect(rows(html)).toEqual([
      ['Insumo', 'Tipo', 'Por m³', 'Avisos'],
      ['Cemento', 'Cemento', '1,345.5 kg', ''],
      ['Agua', 'Agua', '198 L', ''],
      ['Aditivo', 'Aditivo', '1.7 L', 'Sin precio Agregar precio'],
      ['Fibra', 'Fibra', '0.6 kg', 'Sin precio Agregar precio'],
    ]);
    expect(html).toMatch(/<caption[^>]*>Insumos por m³ de Losa<\/caption>/);
    expect(html).toContain('aria-label="Agregar precio de Aditivo"');
    expect(text(html)).toContain('|4 insumos por m³|');
  });

  test('goes back to the list, and offers only what works', () => {
    const html = detail(read(), 'Trabe');
    expect(html).toMatch(/<a[^>]*href="\/mezclas"[^>]*>.*?Mezclas<\/a>/);
    expect(buttons(html)).toEqual(['Archivar', 'Agregar precio']);
    expect(actions(html)).toEqual([
      ['Duplicar', '/mezclas/nueva?copia=Trabe'],
      ['Editar', '/mezclas/Trabe/editar'],
    ]);
    expect(html).not.toContain('Archivada');
    // S9: no cost, and no place for it.
    expect(html).not.toMatch(/\$|[Cc]osto/);
  });

  test('an archived one says so and is restored', () => {
    const html = detail(read(), 'Losa vieja');
    expect(html).toMatch(/class="pill pill--inverse"[^>]*>Archivada</);
    expect(buttons(html)).toEqual(['Restaurar']);
    expect(actions(html).map(([name]) => name)).toEqual(['Duplicar', 'Editar']);
    expect(text(html)).toContain('|1 insumo por m³|');
  });

  test('while it saves, the button waits', () => {
    const html = detail(read(), 'Losa vieja', { archiving: true });
    expect(html).toMatch(
      /<button[^>]*aria-disabled="true"[^>]*>Guardando…<\/button>/,
    );
  });

  test.each<[MixDesignNews, string, string]>([
    [
      { kind: 'archived' },
      'status',
      '|Archivaste «Losa». Ya no aparece en tu lista de mezclas; no se borró.|',
    ],
    [
      { kind: 'restored' },
      'status',
      '|Restauraste «Losa». Ya aparece de nuevo en tu lista de mezclas.|',
    ],
    [{ kind: 'saved' }, 'status', '|Guardaste la mezcla Losa|'],
    [
      { kind: 'priceSaved', material: 'Aditivo' },
      'status',
      '|Guardaste el precio de Aditivo|',
    ],
    [
      { kind: 'failed', error: 'notAllowed' },
      'alert',
      '|No se guardó el cambio|No tienes permiso para hacer esto. Si cambió tu rol, vuelve a entrar.|',
    ],
    [
      { kind: 'failed', error: 'unconfirmed' },
      'alert',
      '|No sabemos si se guardó el cambio|Se perdió la conexión y el cambio pudo haberse guardado. Cuando tengas internet, inténtalo otra vez.|',
    ],
  ])('says %o', (news, role, words) => {
    const html = detail(read(), 'Losa', { news });
    expect(text(html)).toContain(words);
    expect(html).toMatch(new RegExp(`role="${role}"[^>]*>.*notice__title`));
  });

  test.each([
    ['unknown', 'nada', read()],
    ['malformed', null, read()],
    ['malformed, before any answer', null, LOADING],
  ] as const)('an id that is %s says so', (_label, id, state) => {
    const html = detail(state, id);
    expect(html).toMatch(/<h1[^>]*>Mezcla<\/h1>/);
    expect(text(html)).toContain(
      '|No encontramos esta mezcla. Regresa a la lista.|',
    );
    expect(html).toContain('href="/mezclas"');
    expect(html).not.toMatch(/<button|<table|skeleton/);
  });

  test('loading shows its shape, and the way back', () => {
    const html = detail(LOADING, 'Losa');
    expect(html).toMatch(/<output[^>]*>Cargando la mezcla…<\/output>/);
    expect(html).toContain('skeleton-line');
    expect(html).toContain('href="/mezclas"');
  });

  test('a first load that fails offers to retry, and a failed refresh keeps the recipe', () => {
    expect(text(detail(FAILED, 'Losa'))).toContain(
      '|No pudimos cargar tus mezclas|No hay conexión. Revisa tu internet e intenta de nuevo.|Reintentar|',
    );
    const html = detail({ ...read(), error: 'network', failures: 1 }, 'Losa');
    expect(text(html)).toContain('Ves lo que cargaste a las 9:32.');
    expect(rows(html)).toHaveLength(5);
  });
});
