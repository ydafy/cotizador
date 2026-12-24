import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import { textIn } from '@/shared/testing/markup';

import { Button } from './button';
import { ChoiceField } from './choice-field';
import { DateField } from './date-field';
import { Icon } from './icon';
import { LinkButton } from './link-button';
import { Notice } from './notice';
import { OptionGroup } from './option-group';
import { TextField } from './text-field';

/** The attributes of the first `<tag>` in `html`, as a name-to-value map. */
const attributesOf = (html: string, tag: string): Record<string, string> => {
  const element = new RegExp(`<${tag}\\b([^>]*)>`).exec(html)?.[1] ?? '';
  return Object.fromEntries(
    [...element.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(
      ([, name = '', value = '']) => [name.toLowerCase(), value],
    ),
  );
};

/** The element whose id is `id`, with its inner markup. */
const elementWithId = (html: string, id: string): string =>
  new RegExp(`<(\\w+)[^>]*id="${id}"[^>]*>.*?</\\1>`).exec(html)?.[0] ?? '';

describe('Button', () => {
  test('defaults to a chamfered, non-submitting button', () => {
    const html = renderToStaticMarkup(<Button>Reintentar</Button>);
    const button = attributesOf(html, 'button');
    expect(button.type).toBe('button');
    expect(button.class).toBe('sillar button');
    expect(html).toContain('>Reintentar</button>');
  });

  test('primary and block add their classes; submit is kept', () => {
    const button = attributesOf(
      renderToStaticMarkup(
        <Button variant="primary" block type="submit">
          Enviar código
        </Button>,
      ),
      'button',
    );
    expect(button.class).toBe('sillar button button--primary button--block');
    expect(button.type).toBe('submit');
  });

  test('disabled is a real disabled button', () => {
    const button = attributesOf(
      renderToStaticMarkup(<Button disabled>Entrar</Button>),
      'button',
    );
    expect(button).toHaveProperty('disabled');
    expect(button).toHaveProperty('data-disabled');
  });
});

describe('LinkButton', () => {
  test('is a button styled as a link, without the chamfer', () => {
    const html = renderToStaticMarkup(
      <LinkButton disabled>Reenviar código</LinkButton>,
    );
    const button = attributesOf(html, 'button');
    expect(button.type).toBe('button');
    expect(button.class).toBe('link-button');
    expect(button).toHaveProperty('disabled');
  });

  test('puts an icon before its text, hidden from assistive tech', () => {
    const html = renderToStaticMarkup(
      <LinkButton icon={<Icon name="back" />}>Cambiar número</LinkButton>,
    );
    expect(attributesOf(html, 'svg')['aria-hidden']).toBe('true');
    expect(html.indexOf('<svg')).toBeLessThan(html.indexOf('Cambiar número'));
  });
});

describe('TextField', () => {
  test('labels the input and describes it with the hint', () => {
    const html = renderToStaticMarkup(
      <TextField
        id="phone"
        label="Número de celular"
        hint="Escribe tus 10 dígitos."
        type="tel"
        autoComplete="tel"
      />,
    );
    const input = attributesOf(html, 'input');
    const label = attributesOf(html, 'label');
    // Base UI keeps the label and the input on one id in server markup and
    // moves both to `id` once the page runs.
    expect(label.for).toBeTruthy();
    expect(label.for).toBe(input.id);
    expect(input.type).toBe('tel');
    expect(input.autocomplete).toBe('tel');
    expect(input).not.toHaveProperty('aria-invalid');
    expect(elementWithId(html, input['aria-describedby'] ?? '')).toContain(
      'Escribe tus 10 dígitos.',
    );
    expect(html).not.toContain('role="alert"');
  });

  test('an error marks the input invalid and is announced as an alert', () => {
    const html = renderToStaticMarkup(
      <TextField
        id="code"
        label="Código de 6 dígitos"
        hint="Puedes pegarlo completo."
        error="El código no es correcto o ya venció. Revísalo o pide otro."
        inputMode="numeric"
      />,
    );
    const input = attributesOf(html, 'input');
    expect(input['aria-invalid']).toBe('true');
    expect(input.inputmode).toBe('numeric');
    const describedBy = (input['aria-describedby'] ?? '').split(' ');
    expect(describedBy).toHaveLength(2);
    const [hintId = '', errorId = ''] = describedBy;
    expect(elementWithId(html, hintId)).toContain('Puedes pegarlo completo.');
    const error = elementWithId(html, errorId);
    expect(error).toContain('role="alert"');
    expect(error).toContain(
      'El código no es correcto o ya venció. Revísalo o pide otro.',
    );
    expect(attributesOf(html, 'div').class).toContain('field');
    expect(html).toContain('class="field__box field__box--invalid"');
  });

  test('an empty error is no error: valid input, no alert', () => {
    for (const error of ['', null, undefined, false]) {
      const html = renderToStaticMarkup(
        <TextField id="p" label="Celular" error={error} />,
      );
      const input = attributesOf(html, 'input');
      expect(input).not.toHaveProperty('aria-invalid');
      expect(input).not.toHaveProperty('aria-describedby');
      expect(html).not.toContain('role="alert"');
      expect(html).not.toContain('field__box--invalid');
    }
  });

  test('without a hint or error, the input has no description', () => {
    const input = attributesOf(
      renderToStaticMarkup(<TextField id="name" label="Nombre" />),
      'input',
    );
    expect(input).not.toHaveProperty('aria-describedby');
  });

  test('a prefix icon sits before the input, hidden from assistive tech', () => {
    const html = renderToStaticMarkup(
      <TextField id="p" label="Celular" prefix={<Icon name="phone" />} />,
    );
    expect(html.indexOf('<svg')).toBeLessThan(html.indexOf('<input'));
    expect(html).toContain('<span class="field__prefix" aria-hidden="true">');
  });
});

describe('a field with its unit and its error', () => {
  test('the text after the input is part of its description', () => {
    const html = renderToStaticMarkup(
      <TextField
        id="density"
        label="Densidad"
        suffix="kg/m³"
        hint="Opcional"
      />,
    );
    const input = attributesOf(html, 'input');
    const [suffixId = '', hintId = ''] = (
      input['aria-describedby'] ?? ''
    ).split(' ');
    expect(elementWithId(html, suffixId)).toContain('kg/m³');
    expect(elementWithId(html, hintId)).toContain('Opcional');
    expect(html.indexOf('<input')).toBeLessThan(html.indexOf('kg/m³'));
  });

  test('a choice names its group and points to its hint and its error', () => {
    const html = renderToStaticMarkup(
      <ChoiceField
        id="unit"
        label="Unidad en la mezcla"
        hint="La usan tus mezclas."
        error="Elige kg o litros."
        value=""
        options={[
          { value: 'kg', label: 'kg' },
          { value: 'l', label: 'litros' },
        ]}
        onChange={() => undefined}
      />,
    );
    const group = Object.fromEntries(
      [
        ...(/<div[^>]*role="radiogroup"[^>]*>/.exec(html)?.[0] ?? '').matchAll(
          /([\w-]+)="([^"]*)"/g,
        ),
      ].map(([, name = '', value = '']) => [name, value]),
    );
    expect(elementWithId(html, group['aria-labelledby'] ?? '')).toContain(
      'Unidad en la mezcla',
    );
    expect(group['aria-invalid']).toBe('true');
    const [hintId = '', errorId = ''] = (group['aria-describedby'] ?? '').split(
      ' ',
    );
    expect(elementWithId(html, hintId)).toContain('La usan tus mezclas.');
    expect(elementWithId(html, errorId)).toContain('Elige kg o litros.');
    expect(html).toContain('role="alert"');
    // Nothing is chosen yet.
    expect(html).not.toContain('aria-checked="true"');
  });

  test('a date is a native date field, described by the date in words', () => {
    const html = renderToStaticMarkup(
      <DateField
        id="from"
        label="Aplica desde"
        words="Desde el 1 ene 2027"
        hint="Puede ser futura."
        value="2027-01-01"
        onChange={() => undefined}
      />,
    );
    const input = attributesOf(html, 'input');
    expect(input).toMatchObject({ type: 'date', value: '2027-01-01' });
    const [wordsId = '', hintId = ''] = (input['aria-describedby'] ?? '').split(
      ' ',
    );
    expect(elementWithId(html, wordsId)).toContain('Desde el 1 ene 2027');
    expect(elementWithId(html, hintId)).toContain('Puede ser futura.');
  });
});

describe('OptionGroup', () => {
  test('is a labelled radio group with one option checked', () => {
    const html = renderToStaticMarkup(
      <OptionGroup
        label="Filtrar insumos"
        value="b"
        options={[
          { value: 'a', label: 'Todos · 2' },
          { value: 'b', label: 'Para revisar · 1', icon: 'warn' },
        ]}
        onChange={() => undefined}
      />,
    );
    const group = attributesOf(html, 'div');
    expect(group.role).toBe('radiogroup');
    expect(group['aria-label']).toBe('Filtrar insumos');
    const radios = [
      ...html.matchAll(/<span([^>]*role="radio"[^>]*)>(.*?)<\/span>/g),
    ].map(([, attributes = '', inner = '']) => ({
      text: textIn(inner),
      checked: /aria-checked="(\w+)"/.exec(attributes)?.[1],
      icon: inner.includes('<svg'),
    }));
    expect(radios).toEqual([
      { text: 'Todos · 2', checked: 'false', icon: false },
      { text: 'Para revisar · 1', checked: 'true', icon: true },
    ]);
  });
});

describe('Notice', () => {
  test('danger shows its title and body in a chamfered block', () => {
    const html = renderToStaticMarkup(
      <Notice tone="danger" role="alert" title="No pudimos revisar tu acceso">
        Revisa tu conexión.
      </Notice>,
    );
    const block = attributesOf(html, 'div');
    expect(block.class).toBe('sillar notice notice--danger');
    expect(block.role).toBe('alert');
    expect(html).toContain(
      '<p class="notice__title">No pudimos revisar tu acceso</p>',
    );
    expect(html).toContain('Revisa tu conexión.');
    expect(attributesOf(html, 'svg')['aria-hidden']).toBe('true');
  });

  test('an action sits after the text, in the same block', () => {
    const html = renderToStaticMarkup(
      <Notice
        tone="danger"
        title="No pudimos actualizar la lista"
        action={<Button>Reintentar</Button>}
      >
        Revisa tu conexión.
      </Notice>,
    );
    expect(html).toMatch(/Revisa tu conexión\.<\/div><button[^>]*>Reintentar/);
  });

  test('info has its own tone and no role unless one is given', () => {
    const block = attributesOf(
      renderToStaticMarkup(<Notice tone="info" title="Aviso" />),
      'div',
    );
    expect(block.class).toBe('sillar notice notice--info');
    expect(block).not.toHaveProperty('role');
  });
});
