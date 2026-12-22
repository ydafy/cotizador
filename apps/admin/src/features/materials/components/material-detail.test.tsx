import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import type { MaterialPrice } from '@cotizador/costs/material-rows';
import { renderToStaticMarkup } from 'react-dom/server';

import { MaterialDetail } from './material-detail';
import type { MaterialsRead } from './materials-view';

// Invented prices, not partner data.
const price = (
  validFrom: string,
  priceBeforeIvaCents: number,
  unit: Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'> = {
    purchaseUnit: 't',
    bagKg: null,
  },
): MaterialPrice => ({
  id: validFrom,
  materialId: 'cement',
  priceBeforeIvaCents,
  validFrom,
  ...unit,
});
const bag = (bagKg: string) => ({ purchaseUnit: 'bag' as const, bagKg });

const read = (...prices: MaterialPrice[]): MaterialsRead => ({
  data: {
    value: {
      materials: [
        {
          id: 'cement',
          name: 'Cemento',
          kind: 'cement',
          quantityUnit: 'kg',
          densityKgPerM3: null,
        },
      ],
      // Another material's price never shows here.
      prices: [
        ...prices,
        { ...price('2026-12-02', 77700), id: 'sand', materialId: 'sand' },
      ],
    },
    loadedAt: new Date(2026, 11, 20, 9, 32),
  },
  error: null,
  loading: false,
  failures: 0,
  today: '2026-12-20',
  retry: () => undefined,
});

const render = (state: MaterialsRead, materialId = 'cement') =>
  renderToStaticMarkup(
    <MaterialDetail
      read={state}
      materialId={materialId}
      focusOnRetry="title"
      onAddPrice={() => undefined}
    />,
  );
const text = (html: string) =>
  html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const steps = (html: string) =>
  [...html.matchAll(/<li\b.*?<\/li>/g)].map(([step]) => text(step));

describe('the history of a material', () => {
  test('says the current price and each step, newest first, as pesos', () => {
    const html = render(
      read(
        price('2026-03-01', 330000),
        price('2026-06-03', 315000),
        price('2026-09-01', 315000),
        price('2026-12-01', 345000),
        price('2027-01-01', 359000),
      ),
    );
    expect(text(html)).toContain(
      '|Precio vigente sin IVA|$3,450.00|por tonelada · desde el 1 dic 2026|Precio de hace 19 días|',
    );
    expect(steps(html)).toEqual([
      '|1 ene 2027|Programado|$3,590.00 / t|+$140.00 sobre el anterior|Entra en 12 días|',
      '|1 dic 2026|Vigente|$3,450.00 / t|+$300.00 sobre el anterior|',
      '|1 sep 2026|Anterior|$3,150.00 / t|Igual que el anterior|',
      '|3 jun 2026|Anterior|$3,150.00 / t|−$150.00 bajo el anterior|',
      '|1 mar 2026|Anterior|$3,300.00 / t|Primer precio|',
    ]);
    expect(html).not.toContain('%');
    expect(html).not.toContain('$777.00');
    // Short: no years and nothing to expand, so Agregar precio is the only button.
    expect(html).not.toMatch(/<h4\b/);
    expect(html.match(/<button\b/g)).toHaveLength(1);
    expect(text(html)).toContain('|Agregar precio|Historial|');
  });

  test('a unit change has no amount, also between bags of other kg (S5)', () => {
    expect(
      steps(
        render(
          read(
            price('2026-06-20', 330000),
            price('2026-09-01', 21000, bag('42.5')),
            price('2026-11-01', 24500, bag('50')),
          ),
        ),
      ),
    ).toEqual([
      '|1 nov 2026|Vigente|$245.00 / bulto de 50 kg|Cambió la unidad de compra|',
      '|1 sep 2026|Anterior|$210.00 / bulto de 42.5 kg|Cambió la unidad de compra|',
      '|20 jun 2026|Anterior|$3,300.00 / t|Primer precio|',
    ]);
  });

  test('a price that starts tomorrow is in 1 day', () => {
    const html = render(read(price('2026-12-21', 345000)));
    expect(text(html)).toContain('|Sin precio|');
    expect(steps(html)).toEqual([
      '|21 dic 2026|Programado|$3,450.00 / t|Primer precio|Entra en 1 día|',
    ]);
  });

  test('an old current price asks for a review, as its card does', () => {
    expect(text(render(read(price('2026-06-20', 345000))))).toContain(
      '|Precio de hace 6 meses · revísalo|',
    );
  });

  test('with no price it says so', () => {
    const html = render(read());
    expect(text(html)).toContain('|Sin precio|');
    expect(text(html)).toContain(
      '|Agregar precio|Historial|Aún no tiene precios.|',
    );
    expect(html).not.toMatch(/<li\b/);
  });

  test.each([
    [1, 'Mostrar 1 precio anterior'],
    [2, 'Mostrar 2 precios anteriores'],
  ])('a long history starts with %i older prices collapsed', (older, label) => {
    const html = render(
      read(
        ...['2025-01-01', '2025-02-01']
          .slice(0, older)
          .map((date) => price(date, 100000)),
        price('2026-01-01', 110000),
        price('2026-02-01', 120000),
        price('2026-03-01', 130000),
        price('2026-12-01', 140000),
      ),
    );
    expect(text(html)).toContain('|2026 · 3 precios|');
    expect(text(html)).toContain(`|${label}|`);
    const controls =
      /<button[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+)"/.exec(
        html,
      )?.[1];
    expect(controls).toBeDefined();
    expect(html).toMatch(new RegExp(`<div[^>]*id="${controls}"[^>]*hidden`));
  });
});

describe('the states of the drawer', () => {
  test('its shape while the list loads, hidden from a screen reader', () => {
    const html = render({ ...read(), data: null, loading: true });
    expect(html).toContain('skeleton-line');
    expect(html).toContain('aria-hidden="true"');
  });

  test('a first failure says why, with Reintentar', () => {
    const html = render({ ...read(), data: null, error: 'network' });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain(
      '|No hay conexión. Revisa tu internet e intenta de nuevo.|',
    );
    expect(text(html)).toContain('|Reintentar|');
  });

  test('an id that is not in the list says so', () => {
    expect(text(render(read(), 'nada'))).toContain(
      '|No encontramos este insumo. Regresa a la lista.|',
    );
  });
});
