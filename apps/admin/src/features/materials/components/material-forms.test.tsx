import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import { materialId } from '@cotizador/costs/price-form';
import { renderToStaticMarkup } from 'react-dom/server';

import { NewMaterialForm } from './new-material-form';
import { NewPriceForm } from './new-price-form';

const SAND = materialId.parse('6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f');
const never = () => new Promise<never>(() => undefined);
const ignore = () => undefined;

const text = (html: string) =>
  html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
/** The accessible name of each group and field, in order. */
const labels = (html: string) =>
  [...html.matchAll(/class="field__label"[^>]*>(.*?)</g)].map(
    ([, label]) => label,
  );
const radios = (html: string) =>
  [...html.matchAll(/<span[^>]*role="radio"[^>]*>(.*?)<\/span>/g)].map(
    ([, label]) => label,
  );

describe('the new price form', () => {
  const html = renderToStaticMarkup(
    <NewPriceForm
      formId="form"
      materialId={SAND}
      today="2026-12-20"
      onSave={never}
      onSaved={ignore}
      onState={ignore}
    />,
  );

  test('asks for the price, the purchase unit and the date, as the app does', () => {
    expect(labels(html)).toEqual([
      'Precio sin IVA',
      'Unidad de compra',
      'Aplica desde',
    ]);
    expect(radios(html)).toEqual(['kg', 'tonelada', 'm³', 'litro', 'bulto']);
    expect(html).not.toContain('aria-checked="true"');
    expect(text(html)).toContain('|$|MXN|');
    expect(text(html)).toContain(
      '|No podrás editar este precio; si te equivocas, agrega otro.|',
    );
  });

  test("starts on the browser's local date, with the date in words", () => {
    expect(html).toMatch(/<input[^>]*type="date"[^>]*value="2026-12-20"/);
    expect(text(html)).toContain('|Desde el 20 dic 2026|');
    expect(text(html)).toContain(
      '|Si es una fecha futura, el precio queda programado.|',
    );
  });

  test('starts with no error', () => {
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('aria-invalid');
  });
});

test('the new material form asks for what the app asks', () => {
  const html = renderToStaticMarkup(
    <NewMaterialForm
      formId="form"
      onSave={never}
      onSaved={ignore}
      onState={ignore}
    />,
  );
  expect(labels(html)).toEqual([
    'Nombre',
    'Tipo',
    'Unidad en la mezcla',
    'Densidad (opcional)',
  ]);
  expect(radios(html)).toEqual([
    'Cemento',
    'Agregado',
    'Agua',
    'Aditivo',
    'Fibra',
    'Otro',
    'kg',
    'litros',
  ]);
  expect(html).not.toContain('aria-checked="true"');
  expect(text(html)).toContain(
    '|Las cantidades por m³ de tus mezclas usan esta unidad.|',
  );
  expect(text(html)).toContain('|kg/m³|');
  expect(html).not.toContain('role="alert"');
});
