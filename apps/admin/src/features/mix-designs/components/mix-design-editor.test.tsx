import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import type {
  MixDesign,
  MixDesignLine,
  MixMaterial,
} from '@cotizador/costs/mix-design-rows';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router';
import { renderToStaticMarkup } from 'react-dom/server';

import type { MixDesignsRead } from '../hooks/use-mix-designs';
import { MixDesignEditor, type MixEditorPage } from './mix-design-editor';

const TODAY = '2026-12-22';

// Invented mix designs, materials and quantities, not partner data.
const LOSA: MixDesign = {
  id: 'losa',
  name: 'Losa 250',
  strengthKgCm2: '250',
  slumpCm: '14',
  maxAggregateSizeMm: '9.5',
  archivedAt: null,
};
const MATERIALS: MixMaterial[] = [
  { id: 'agua', name: 'Agua', kind: 'water', quantityUnit: 'l' },
  { id: 'aditivo', name: 'Aditivo', kind: 'admixture', quantityUnit: 'l' },
  { id: 'fibra', name: 'Fibra', kind: 'fiber', quantityUnit: 'kg' },
  { id: 'cemento', name: 'Cemento', kind: 'cement', quantityUnit: 'kg' },
  { id: 'arena', name: 'Arena', kind: 'aggregate', quantityUnit: 'kg' },
];
const line = (
  materialId: string,
  quantityPerM3: string,
  mixDesignId = LOSA.id,
): MixDesignLine => ({
  id: `${mixDesignId}-${materialId}`,
  mixDesignId,
  materialId,
  quantityPerM3,
});
const LINES = [
  line('agua', '198'),
  line('aditivo', '1.70'),
  line('cemento', '1345.5'),
  line('fibra', '3', 'otra'),
];
const idle = {
  error: null,
  loading: false,
  failures: 0,
  today: TODAY,
  retry: () => undefined,
};
const read = (
  materials: MixMaterial[] = MATERIALS,
  lines: MixDesignLine[] = LINES,
): MixDesignsRead => ({
  ...idle,
  data: {
    value: {
      mixes: [LOSA],
      lines,
      materials,
      // Everything but the admixture and the fiber.
      prices: materials
        .filter(({ id }) => id !== 'aditivo' && id !== 'fibra')
        .map(({ id }) => ({ materialId: id, validFrom: '2026-01-01' })),
    },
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

const NEW: MixEditorPage = { kind: 'new', copyOf: null, priceOf: null };
const COPY: MixEditorPage = { kind: 'new', copyOf: LOSA.id, priceOf: null };
const EDIT: MixEditorPage = { kind: 'edit', id: LOSA.id, priceOf: null };

const router = createRouter({
  routeTree: createRootRoute(),
  history: createMemoryHistory({ initialEntries: ['/'] }),
});
const ignore = () => undefined;
const never = () => new Promise<never>(() => undefined);
const render = (state: MixDesignsRead, page: MixEditorPage) =>
  renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <MixDesignEditor
        read={state}
        page={page}
        onSave={never}
        onSaved={ignore}
        onOpenStored={ignore}
        onClose={ignore}
        onAddPrice={ignore}
        onClosePrice={ignore}
        onSavePrice={never}
      />
    </RouterContextProvider>,
  ).replaceAll('&#x27;', "'");

const text = (html: string) =>
  html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const headings = (html: string) =>
  [...html.matchAll(/<h([12])[^>]*>(.*?)<\/h\1>/g)].map(([, , name]) => name);
/**
 * The label and the unit of each field, in order. What each one holds shows
 * only in a browser (e2e/admin/mix-design-editor.spec.ts).
 */
const fields = (html: string) =>
  [
    ...html.matchAll(
      /<label[^>]*>(.*?)<\/label>.*?<input[^>]*>(?:<span[^>]*class="field__suffix"[^>]*>(.*?)<\/span>)?/g,
    ),
  ].map(([, label, unit = '']) => [label, unit]);
/** The accessible name of each material to pick, by its group. */
const picks = (html: string) =>
  [...html.matchAll(/<div role="group" aria-label="([^"]*)">(.*?)<\/ul>/g)].map(
    ([, kind, group = '']) => [
      kind,
      [...group.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map(
        ([, name]) => name,
      ),
    ],
  );

describe('a new mix design', () => {
  const html = render(read(), NEW);

  test('asks for its data, with nothing typed', () => {
    expect(headings(html)).toEqual([
      'Nueva mezcla',
      'Datos',
      'Insumos',
      'Elige un insumo',
    ]);
    expect(fields(html)).toEqual([
      ['Nombre', ''],
      ["f'c", 'kg/cm²'],
      ['Revenimiento', 'cm'],
      ['TMA', 'mm'],
    ]);
    expect(text(html)).toContain(
      '|Aún no tiene renglones. Agrega cada insumo con su cantidad por m³.|',
    );
    expect(html).not.toMatch(/<table|role="alert"|aria-invalid/);
  });

  test('every material waits beside it, by kind, with its unit', () => {
    expect(picks(html)).toEqual([
      ['Cemento', ['Agregar Cemento']],
      ['Agregados', ['Agregar Arena']],
      ['Agua', ['Agregar Agua']],
      ['Aditivos', ['Agregar Aditivo']],
      ['Fibras', ['Agregar Fibra']],
    ]);
    expect(text(html)).toContain('|Aditivo|Sin precio|L|');
    expect(text(html)).toContain('|Cemento|kg|');
  });

  test('goes back to the list, and is saved or canceled', () => {
    expect(html).toMatch(/<a[^>]*href="\/mezclas"[^>]*>.*?Mezclas<\/a>/);
    expect(text(html)).toContain('|Cancelar|Guardar mezcla|');
    expect(html).toMatch(/<button[^>]*type="submit"/);
  });

  test('has no cost and no place for one (S9)', () => {
    expect(render(read(), EDIT)).not.toMatch(/\$|[Cc]osto/);
  });

  test('without materials it starts by them', () => {
    const empty = render(read([], []), NEW);
    expect(headings(empty)).toEqual([
      'Nueva mezcla',
      'Empieza por tus insumos',
    ]);
    expect(empty).toMatch(
      /<a[^>]*href="\/insumos\?nuevo=insumo"[^>]*>Ir a Insumos<\/a>/,
    );
    expect(empty).not.toMatch(/<form|<input/);
  });
});

describe('an edit', () => {
  const html = render(read(), EDIT);

  test('shows its lines in the order of the detail, each field named by its material', () => {
    expect(headings(html)[0]).toBe('Editar mezcla');
    expect(fields(html)).toEqual([
      ['Nombre', ''],
      ["f'c", 'kg/cm²'],
      ['Revenimiento', 'cm'],
      ['TMA', 'mm'],
      ['Cemento por m³', 'kg'],
      ['Agua por m³', 'L'],
      ['Aditivo por m³', 'L'],
    ]);
    expect(html).toMatch(/<caption[^>]*>Insumos de la mezcla<\/caption>/);
    for (const name of ['Cemento', 'Agua', 'Aditivo']) {
      expect(html).toContain(`aria-label="Quitar ${name}"`);
    }
  });

  test('a material is in one place only', () => {
    expect(picks(html)).toEqual([
      ['Agregados', ['Agregar Arena']],
      ['Fibras', ['Agregar Fibra']],
    ]);
  });

  test('a line with no price today says so and offers its form', () => {
    expect(html.match(/pill--warning/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Agregar precio de Aditivo"');
  });

  test('goes back to its detail, by its name', () => {
    expect(html).toMatch(/<a[^>]*href="\/mezclas\/losa"[^>]*>.*?Losa 250<\/a>/);
  });

  test('with every material used there is nothing to add', () => {
    const all = render(
      read(
        MATERIALS.slice(0, 1),
        LINES.filter(({ materialId }) => materialId === 'agua'),
      ),
      EDIT,
    );
    expect(picks(all)).toEqual([]);
    expect(text(all)).toContain(
      '|Ya usaste todos tus insumos en esta mezcla.|',
    );
  });

  test('with 50 lines adding waits, and says why', () => {
    const many = Array.from({ length: 52 }, (_, index): MixMaterial => ({
      id: `m${index}`,
      name: `Insumo ${index}`,
      kind: 'other',
      quantityUnit: 'kg',
    }));
    const withLines = (count: number) =>
      render(
        read(
          many,
          many.slice(0, count).map(({ id }) => line(id, '1')),
        ),
        EDIT,
      );
    const REASON =
      '|Una mezcla lleva hasta 50 insumos. Quita uno para agregar otro.|';
    const full = withLines(50);
    expect(text(full)).toContain(REASON);
    expect(
      full.match(/<button[^>]*disabled=""[^>]*aria-label="Agregar Insumo/g) ??
        full.match(/<button[^>]*aria-label="Agregar Insumo[^>]*disabled=""/g),
    ).toHaveLength(2);
    const room = withLines(49);
    expect(text(room)).not.toContain(REASON);
    expect(room).not.toContain('disabled=""');
  });
});

describe('a copy', () => {
  test('starts with the lines of the other one and says whose they are', () => {
    const html = render(read(), COPY);
    expect(headings(html)[0]).toBe('Nueva mezcla (copia)');
    expect(fields(html).slice(4)).toEqual([
      ['Cemento por m³', 'kg'],
      ['Agua por m³', 'L'],
      ['Aditivo por m³', 'L'],
    ]);
    expect(text(html)).toContain(
      '|Copiamos los 3 renglones de «Losa 250». Ponle otro nombre: debe ser único.|',
    );
    expect(html).toContain('href="/mezclas/losa"');
  });
});

describe('the other states of the editor', () => {
  test.each<[string, MixEditorPage]>([
    ['an edit of an unknown one', { ...EDIT, id: 'nada' }],
    ['an edit with no id', { ...EDIT, id: null }],
    ['a copy of an unknown one', { ...COPY, copyOf: 'nada' }],
  ])('%s says that it is not there', (_label, page) => {
    const html = render(read(), page);
    expect(text(html)).toContain(
      '|No encontramos esta mezcla. Regresa a la lista.|',
    );
    expect(html).toMatch(/<a[^>]*href="\/mezclas"/);
    expect(html).not.toMatch(/<form|<input/);
  });

  test.each([
    ['Cargando tus insumos…', NEW],
    ['Cargando la mezcla…', EDIT],
    ['Cargando la mezcla…', COPY],
  ])('while it loads it says so, with its shape: %s', (words, page) => {
    const html = render(LOADING, page);
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(new RegExp(`<output[^>]*>${words}</output>`));
    expect(html).toMatch(/aria-hidden="true"[^>]*>.*skeleton-line/);
    expect(html).not.toMatch(/<form|<input/);
  });

  test('a first load that fails offers to retry', () => {
    const html = render(FAILED, NEW);
    expect(text(html)).toContain(
      '|No pudimos cargar tus mezclas|No hay conexión. Revisa tu internet e intenta de nuevo.|Reintentar|',
    );
    expect(html).not.toContain('<form');
  });

  test('a refresh that fails keeps the form and says from when it is', () => {
    const html = render({ ...read(), error: 'network', failures: 1 }, EDIT);
    expect(text(html)).toContain('Ves lo que cargaste a las 9:32.');
    expect(fields(html)).toHaveLength(7);
  });
});
