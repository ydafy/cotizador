import { describe, expect, test } from 'bun:test';

import { textBlocks, textIn } from './markup';

describe('textIn', () => {
  test('gives the words without the tags', () => {
    expect(textIn('<p>Losa <b>250</b></p>kg<br/>')).toBe('Losa 250kg');
    expect(textIn('Losa')).toBe('Losa');
    expect(textIn('')).toBe('');
  });

  test('puts the gap in the place of each tag', () => {
    expect(textIn('<td>Losa</td><td>250</td>', ' ')).toBe(' Losa  250 ');
  });

  test('leaves no tag behind, not even one that a removal would join', () => {
    expect(textIn('<<b>script>x')).not.toContain('<');
  });
});

describe('textBlocks', () => {
  test('marks where the tags were with one bar, however many there are', () => {
    expect(textBlocks('<ul><li>Losa</li><li><b>250</b> kg</li></ul>')).toBe(
      '|Losa|250| kg|',
    );
  });
});
