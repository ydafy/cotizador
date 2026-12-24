import { describe, expect, test } from 'bun:test';

import {
  mixDesignFormSchema,
  type MixDesignInput,
} from '@cotizador/costs/mix-design-form';
import type { MixDesignVersion } from '@cotizador/costs/mix-design-version';

import { createAdminClient } from '@/shared/supabase/create-admin-client';

import { saveMix, unansweredAfter } from './save-mix-design';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const MIX = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const NEW = '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
const AT = '2026-12-22T15:00:00+00:00';

// Invented mix designs and quantities, not partner data.
interface Content {
  name: string;
  quantity: string;
  archivedAt?: string | null;
}
const schema = mixDesignFormSchema(() => 'kg');
const input = ({ name, quantity }: Content): MixDesignInput =>
  schema.parse({
    name,
    strength: '250',
    slump: '12',
    maxAggregateSize: '19',
    lines: [{ materialId: CEMENT, quantity }],
  });
const version = ({
  name,
  quantity,
  archivedAt = null,
}: Content): MixDesignVersion => ({
  mix: {
    id: MIX,
    name,
    strengthKgCm2: '250',
    slumpCm: '12',
    maxAggregateSizeMm: '19',
    archivedAt,
  },
  lines: [
    {
      id: 'line',
      mixDesignId: MIX,
      materialId: CEMENT,
      quantityPerM3: quantity,
    },
  ],
});
const OPENED: Content = { name: 'Losa', quantity: '345' };
const MINE: Content = { name: 'Losa', quantity: '350' };
const THEIRS: Content = { name: 'Losa', quantity: '360' };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Saved and answered; saved with its answer lost, replaced by a gateway's page
 * or unreadable; or not saved: lost, stopped at the gateway, or refused.
 */
type Fate =
  | 'answer'
  | 'loseAnswer'
  | 'gatewayAfter'
  | 'unreadable'
  | 'lose'
  | 'gateway'
  | 'refuse';

const badGateway = () => new Response('<html>502</html>', { status: 502 });

const lost = (): never => {
  throw new TypeError('Failed to fetch');
};

/**
 * The Data API over mix designs in memory. Each save takes the next fate, and
 * each read fails, or gets no answer, while `reads` says so.
 */
const server = (stored: Record<string, Content>, ...fates: Fate[]) => {
  const rows = new Map(Object.entries(stored));
  const sent: { id: unknown; name: unknown; lines: unknown }[] = [];
  const reports: unknown[] = [];
  const state = {
    reads: 'answer' as 'answer' | 'fail' | 'hang' | 'refuse',
    readCount: 0,
  };
  const save = async (init: RequestInit | undefined) => {
    const body = await new Response(init?.body).json();
    sent.push({
      id: body.mix_design_id,
      name: body.name,
      lines: body.lines,
    });
    const fate = fates.shift() ?? 'answer';
    if (fate === 'lose') {
      return lost();
    }
    if (fate === 'gateway') {
      return badGateway();
    }
    if (fate === 'refuse') {
      return json(403, { code: '42501', message: 'secret' });
    }
    const id = body.mix_design_id ?? NEW;
    const taken = [...rows].some(
      ([other, row]) =>
        other !== id && row.name.toLowerCase() === body.name.toLowerCase(),
    );
    if (taken || (body.mix_design_id === null && rows.has(NEW))) {
      return json(409, {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "mix_designs_company_id_lower_name_key"',
      });
    }
    rows.set(id, {
      name: body.name,
      quantity: body.lines[0].quantity_per_m3,
      archivedAt: rows.get(id)?.archivedAt ?? null,
    });
    switch (fate) {
      case 'loseAnswer':
        return lost();
      case 'gatewayAfter':
        return badGateway();
      case 'unreadable':
        return json(200, { id });
      default:
        return json(200, id);
    }
  };
  const read = (url: URL) => {
    const own = (column: string) =>
      [...rows].filter(([id]) =>
        [null, `eq.${id}`].includes(url.searchParams.get(column)),
      );
    switch (url.pathname.split('/').at(-1)) {
      case 'mix_designs':
        state.readCount += 1;
        return own('id').map(([id, row]) => ({
          id,
          name: row.name,
          strength_kg_cm2: '250',
          slump_cm: '12.0',
          max_aggregate_size_mm: '19',
          archived_at: row.archivedAt ?? null,
        }));
      case 'mix_design_lines':
        return own('mix_design_id').map(([id, row]) => ({
          id,
          mix_design_id: id,
          material_id: CEMENT,
          quantity_per_m3: `${row.quantity}.000`,
        }));
      case 'materials':
        return [
          { id: CEMENT, name: 'Cemento', kind: 'cement', quantity_unit: 'kg' },
        ];
      default:
        return [];
    }
  };
  const client = createAdminClient(
    {
      supabaseUrl: 'http://127.0.0.1:1',
      supabasePublishableKey: 'test-placeholder-not-a-credential',
    },
    {
      timeoutMs: 50,
      fetch: async (request, init) => {
        const url = new URL(request instanceof Request ? request.url : request);
        if (init?.method === 'POST') {
          return save(init);
        }
        if (state.reads === 'hang') {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(init.signal?.reason);
            });
          });
        }
        if (state.reads === 'refuse') {
          return json(403, { code: '42501', message: 'secret' });
        }
        // An answer that supabase-js does not ask for again.
        return state.reads === 'fail'
          ? json(400, { code: 'PGRST100', message: 'secret' })
          : json(200, read(url));
      },
    },
  );
  return {
    rows,
    sent,
    reports,
    state,
    save: (
      base: Content | null,
      typed: Content,
      unanswered: readonly Content[] = [],
    ) =>
      saveMix(
        {
          client,
          companyId: COMPANY,
          report: (report) => {
            if (report) {
              reports.push(report);
            }
          },
        },
        { base: base && version(base), unanswered: unanswered.map(input) },
        input(typed),
      ),
  };
};
const saved = (id: string, { name }: Content) => ({
  ok: true,
  row: { mix: { id, name } },
});

describe('a new mix design (S6)', () => {
  test('is sent once with exact text, and nothing is read', async () => {
    const api = server({});
    expect(await api.save(null, MINE)).toMatchObject({
      ok: true,
      row: {
        mix: { id: NEW, name: 'Losa', archivedAt: null },
        lines: [{ mixDesignId: NEW, materialId: CEMENT, quantityPerM3: '350' }],
      },
    });
    expect(api.sent).toEqual([
      {
        id: null,
        name: 'Losa',
        lines: [
          {
            material_id: CEMENT,
            quantity_per_m3: '350',
            quantity_unit: 'kg',
          },
        ],
      },
    ]);
    expect(api.state.readCount).toBe(0);
  });

  test('with its answer lost it is found by its name', async () => {
    const api = server({}, 'loseAnswer');
    expect(await api.save(null, MINE)).toMatchObject(saved(NEW, MINE));
    expect(api.sent).toHaveLength(1);
  });

  test.each<[Fate, number]>([
    ['gatewayAfter', 502],
    ['unreadable', 200],
  ])(
    'with the answer %p it is found too, and reported',
    async (fate, status) => {
      const api = server({}, fate);
      expect(await api.save(null, MINE)).toMatchObject(saved(NEW, MINE));
      expect(api.sent).toHaveLength(1);
      expect(api.reports).toEqual([{ step: 'save', status }]);
    },
  );

  test('that a gateway stopped is not saved', async () => {
    const api = server({}, 'gateway');
    expect(await api.save(null, MINE)).toEqual({ ok: false, error: 'unclear' });
    expect(api.state.readCount).toBe(1);
  });

  test('that never arrived is not saved', async () => {
    const api = server({}, 'lose');
    expect(await api.save(null, MINE)).toEqual({ ok: false, error: 'network' });
  });

  test.each([
    ['active', null],
    ['archived', AT],
  ])(
    'a name that another %s one has is refused, also with no answer',
    async (_label, archivedAt) => {
      const refused = { ok: false, error: 'duplicateName' } as const;
      const stored = { [MIX]: { ...THEIRS, archivedAt } };
      expect(await server(stored).save(null, MINE)).toEqual(refused);
      expect(await server(stored, 'lose').save(null, MINE)).toEqual(refused);
    },
  );

  test('with no answer to the read either, nobody knows, and the safe report goes out', async () => {
    const api = server({}, 'loseAnswer');
    api.state.reads = 'fail';
    expect(await api.save(null, MINE)).toEqual({
      ok: false,
      error: 'unconfirmed',
    });
    expect(api.reports).toEqual([
      { step: 'load', status: 400, code: 'PGRST100' },
    ]);
  });

  describe('sent again after nobody knew', () => {
    test('is saved, and never refused by its own row', async () => {
      const api = server({ [NEW]: MINE });
      expect(await api.save(null, MINE, [MINE])).toMatchObject(
        saved(NEW, MINE),
      );
      expect(api.sent).toEqual([]);
    });

    test.each<[string, Content]>([
      ['a quantity', THEIRS],
      ['the name', { name: 'Losa nueva', quantity: '350' }],
    ])(
      'with %s changed it edits the one that arrived, and makes no second one',
      async (_label, typed) => {
        const api = server({ [NEW]: MINE });
        expect(await api.save(null, typed, [MINE])).toMatchObject(
          saved(NEW, typed),
        );
        expect(api.sent.map(({ id }) => id)).toEqual([NEW]);
        expect([...api.rows.keys()]).toEqual([NEW]);
      },
    );

    test('is created when it had not arrived', async () => {
      const api = server({});
      expect(await api.save(null, MINE, [MINE])).toMatchObject(
        saved(NEW, MINE),
      );
      expect(api.sent.map(({ id }) => id)).toEqual([null]);
    });

    test('is refused by a different one with that name', async () => {
      const api = server({ [MIX]: THEIRS });
      expect(await api.save(null, MINE, [MINE])).toEqual({
        ok: false,
        error: 'duplicateName',
      });
      expect(api.rows.get(MIX)).toEqual(THEIRS);
    });

    test('sends nothing while it cannot read', async () => {
      const api = server({ [NEW]: MINE });
      api.state.reads = 'fail';
      expect(await api.save(null, MINE, [MINE])).toEqual({
        ok: false,
        error: 'unconfirmed',
        sent: false,
      });
      expect(api.sent).toEqual([]);
    });
  });
});

describe('an edit (S5)', () => {
  test('is read again and sent when it is as it was opened', async () => {
    const api = server({ [MIX]: OPENED });
    expect(await api.save(OPENED, MINE)).toMatchObject(saved(MIX, MINE));
    expect(api.sent.map(({ id }) => id)).toEqual([MIX]);
    expect(api.state.readCount).toBe(1);
  });

  test.each<[string, Content]>([
    ['a quantity', THEIRS],
    ['its name', { ...OPENED, name: 'Losa 1' }],
    ['its archive', { ...OPENED, archivedAt: AT }],
  ])(
    'with %s changed somewhere else it asks, and sends nothing',
    async (_label, stored) => {
      const api = server({ [MIX]: stored });
      const result = await api.save(OPENED, MINE);
      expect(result).toMatchObject({
        ok: false,
        error: 'changed',
        stored: {
          mix: {
            id: MIX,
            name: stored.name,
            archivedAt: stored.archivedAt ?? null,
          },
          lines: [{ quantityPerM3: `${stored.quantity}.000` }],
        },
      });
      expect(api.sent).toEqual([]);
      // Over the version it showed, it is sent; over one more, it asks again.
      expect(await api.save(stored, MINE)).toMatchObject(saved(MIX, MINE));
      api.rows.set(MIX, { name: 'Losa', quantity: '1' });
      expect(await api.save(stored, MINE)).toMatchObject({ error: 'changed' });
    },
  );

  test('that somebody else already made is saved', async () => {
    const api = server({ [MIX]: MINE });
    expect(await api.save(OPENED, MINE)).toMatchObject(saved(MIX, MINE));
    expect(api.sent).toEqual([]);
  });

  test('stays archived', async () => {
    const archived = { ...OPENED, archivedAt: AT };
    const api = server({ [MIX]: archived });
    expect(await api.save(archived, MINE)).toMatchObject({
      ok: true,
      row: { mix: { archivedAt: AT } },
    });
  });

  test('sends nothing when it cannot be read again', async () => {
    const api = server({ [MIX]: OPENED });
    api.state.reads = 'fail';
    expect(await api.save(OPENED, MINE)).toEqual({
      ok: false,
      error: 'unknown',
      sent: false,
    });
    expect(api.sent).toEqual([]);
    expect(api.reports).toEqual([
      { step: 'loadOne', status: 400, code: 'PGRST100' },
    ]);
  });

  test('that cannot be read again after one with no answer is not told as not saved', async () => {
    const api = server({ [MIX]: MINE });
    api.state.reads = 'fail';
    expect(await api.save(OPENED, MINE, [MINE])).toEqual({
      ok: false,
      error: 'unconfirmed',
      sent: false,
    });
    expect(api.sent).toEqual([]);
  });

  test.each([
    ['is no longer there', 'answer', 'notFound'],
    ['is refused', 'refuse', 'notAllowed'],
  ] as const)(
    'that %s when it is read again after one with no answer says so',
    async (_label, reads, error) => {
      const api = server({});
      api.state.reads = reads;
      expect(await api.save(OPENED, MINE, [MINE])).toEqual({
        ok: false,
        error,
        sent: false,
      });
      expect(api.sent).toEqual([]);
    },
  );

  test('whose read gets no answer after one with no answer is not told as not saved', async () => {
    const api = server({ [MIX]: MINE });
    api.state.reads = 'hang';
    expect(await api.save(OPENED, MINE, [MINE])).toEqual({
      ok: false,
      error: 'unconfirmed',
      sent: false,
    });
  });

  test('with its answer lost is saved when the read has it, and not when it has not', async () => {
    expect(
      await server({ [MIX]: OPENED }, 'loseAnswer').save(OPENED, MINE),
    ).toMatchObject(saved(MIX, MINE));
    expect(await server({ [MIX]: OPENED }, 'lose').save(OPENED, MINE)).toEqual({
      ok: false,
      error: 'network',
    });
  });

  test('that ends in a gateway error is saved when the read has it, and not when it has not', async () => {
    expect(
      await server({ [MIX]: OPENED }, 'gatewayAfter').save(OPENED, MINE),
    ).toMatchObject(saved(MIX, MINE));
    expect(
      await server({ [MIX]: OPENED }, 'gateway').save(OPENED, MINE),
    ).toEqual({ ok: false, error: 'unclear' });
  });

  test('that arrived with no answer is no change of somebody else', async () => {
    const api = server({ [MIX]: MINE });
    expect(await api.save(OPENED, THEIRS, [MINE])).toMatchObject(
      saved(MIX, THEIRS),
    );
  });

  test('is refused by the name of another one, whatever was sent before', async () => {
    const api = server({
      [MIX]: OPENED,
      [NEW]: { name: 'Firme', quantity: '1' },
    });
    const typed = { ...MINE, name: 'FIRME' };
    expect(await api.save(OPENED, typed, [typed])).toEqual({
      ok: false,
      error: 'duplicateName',
    });
  });

  test('refused, it says why', async () => {
    const api = server({ [MIX]: OPENED }, 'refuse');
    expect(await api.save(OPENED, MINE)).toEqual({
      ok: false,
      error: 'notAllowed',
    });
    expect(api.reports).toEqual([]);
  });
});

describe('what a form sent with no answer', () => {
  const EARLIER = input({ name: 'Losa', quantity: '340' });
  const SENT = input(MINE);

  test.each<Fate>(['lose', 'gateway'])(
    'is a save that was sent and may still arrive: %s',
    async (fate) => {
      const result = await server({ [MIX]: OPENED }, fate).save(OPENED, MINE);
      expect(unansweredAfter([EARLIER], SENT, result)).toEqual([SENT, EARLIER]);
    },
  );

  test('is not an answered one, saved or refused, nor one that asks', async () => {
    const stored = { [MIX]: OPENED };
    for (const result of [
      await server(stored).save(OPENED, MINE),
      await server(stored, 'refuse').save(OPENED, MINE),
      await server({ [MIX]: THEIRS }).save(OPENED, MINE),
    ]) {
      expect(unansweredAfter([EARLIER], SENT, result)).toEqual([EARLIER]);
    }
  });

  test.each<[string, Content | null, readonly Content[]]>([
    ['an edit', OPENED, []],
    ['a new one', null, [OPENED]],
  ])(
    'is not %s whose first read failed: somebody else can store that same one',
    async (_label, base, before) => {
      const api = server({ [MIX]: OPENED });
      api.state.reads = 'hang';
      const result = await api.save(base, MINE, before);
      expect(api.sent).toEqual([]);
      expect(unansweredAfter([EARLIER], SENT, result)).toEqual([EARLIER]);
    },
  );
});
