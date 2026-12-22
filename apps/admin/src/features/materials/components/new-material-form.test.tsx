import { expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import { renderToStaticMarkup } from 'react-dom/server';

import { NewMaterialForm } from './new-material-form';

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
