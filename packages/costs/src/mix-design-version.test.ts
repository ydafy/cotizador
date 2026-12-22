import { describe, expect, test } from 'bun:test';

import { mixDesignInput } from '@cotizador/contracts/mix-designs';

import type { MixDesign, MixDesignLine } from './mix-design-rows';
import {
  sameMixDesign,
  sentMixDesign,
  type MixDesignVersion,
} from './mix-design-version';

const MIX = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const WATER = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
const SAND = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';
const AT = '2026-12-22T15:00:00+00:00';

// An invented recipe, not partner data.
const line = (materialId: string, quantityPerM3: string): MixDesignLine => ({
  id: `line-${materialId}`,
  mixDesignId: MIX,
  materialId,
  quantityPerM3,
});
const version = (
  changes: Partial<MixDesign> = {},
  lines: MixDesignLine[] = [line(CEMENT, '345'), line(WATER, '198.5')],
): MixDesignVersion => ({
  mix: {
    id: MIX,
    name: 'Losa 250',
    strengthKgCm2: '250',
    slumpCm: '14',
    maxAggregateSizeMm: '9.5',
    archivedAt: null,
    ...changes,
  },
  lines,
});

describe('two versions of a mix design (odd/tasks/admin-mix-designs.md, S5)', () => {
  test('decimals compare by value, and the order and ids of the lines say nothing', () => {
    expect(
      sameMixDesign(
        version(),
        version({ strengthKgCm2: '250.0', slumpCm: '14.00' }, [
          { ...line(WATER, '198.500'), id: 'another' },
          line(CEMENT, '345.0'),
        ]),
      ),
    ).toBe(true);
  });

  test.each<[string, Partial<MixDesign>]>([
    ['the name', { name: 'Losa 251' }],
    ['the case of the name', { name: 'LOSA 250' }],
    ["f'c", { strengthKgCm2: '300' }],
    ['the slump', { slumpCm: '14.5' }],
    ['the TMA', { maxAggregateSizeMm: '10' }],
    ['archived', { archivedAt: AT }],
  ])('another one with %s changed', (_label, changes) => {
    expect(sameMixDesign(version(), version(changes))).toBe(false);
    expect(sameMixDesign(version(changes), version())).toBe(false);
  });

  test('two archive times are both archived', () => {
    expect(
      sameMixDesign(
        version({ archivedAt: AT }),
        version({ archivedAt: '2026-12-23T10:00:00+00:00' }),
      ),
    ).toBe(true);
  });

  test.each<[string, MixDesignLine[]]>([
    ['a quantity', [line(CEMENT, '345'), line(WATER, '198.501')]],
    ['one line less', [line(CEMENT, '345')]],
    [
      'one line more',
      [line(CEMENT, '345'), line(WATER, '198.5'), line(SAND, '1')],
    ],
    ['another material', [line(CEMENT, '345'), line(SAND, '198.5')]],
  ])('another one with %s changed', (_label, lines) => {
    expect(sameMixDesign(version(), version({}, lines))).toBe(false);
    expect(sameMixDesign(version({}, lines), version())).toBe(false);
  });
});

describe('what a save leaves stored', () => {
  test('is the input with exact text, in the id and the archive state it had', () => {
    const input = mixDesignInput.parse({
      name: ' Losa 250 ',
      strength_kg_cm2: '250',
      slump_cm: '14',
      max_aggregate_size_mm: '9.5',
      lines: [
        { material_id: WATER, quantity_per_m3: '198.5', quantity_unit: 'l' },
        { material_id: CEMENT, quantity_per_m3: '345', quantity_unit: 'kg' },
      ],
    });
    const sent = sentMixDesign({ id: MIX, archivedAt: AT }, input);
    expect(sent.mix).toEqual(version({ archivedAt: AT }).mix);
    expect(
      sent.lines.map(({ mixDesignId, materialId, quantityPerM3 }) => [
        mixDesignId,
        materialId,
        quantityPerM3,
      ]),
    ).toEqual([
      [MIX, WATER, '198.5'],
      [MIX, CEMENT, '345'],
    ]);
    expect(new Set(sent.lines.map(({ id }) => id)).size).toBe(2);
    expect(sameMixDesign(sent, version({ archivedAt: AT }))).toBe(true);
  });
});
