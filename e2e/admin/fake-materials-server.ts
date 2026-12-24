import type { Page, Route } from '@playwright/test';

import {
  CORS,
  fakeRows,
  SUPABASE_URL,
  type FakeMaterial,
} from './fake-owner-session';

/** The page of a gateway that got no answer from the server behind it. */
export const badGateway = (route: Route) =>
  route.fulfill({
    status: 502,
    contentType: 'text/html',
    body: '<html>Bad gateway</html>',
    headers: CORS,
  });

/**
 * What happens to an insert: saved and answered; saved with its answer lost, or
 * with a gateway error; lost on its way, or stopped at the gateway; or held until
 * `release`, then saved and answered.
 */
type InsertFate =
  'answer' | 'loseAnswer' | 'gatewayAfter' | 'lose' | 'gateway' | 'hold';

export interface FakeInsert {
  table: 'materials' | 'material_prices';
  /** The JSON as it was sent, with its numbers and its text apart. */
  body: Record<string, unknown>;
}

// The columns the grants allow (supabase/schemas/30_costs_mix_designs.sql) and
// how each one travels: cents as an integer, decimals as exact text (ADR 0004).
const isText = (value: unknown) => typeof value === 'string' && value !== '';
const isDecimal = (value: unknown) =>
  value === null || (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value));
const COLUMNS: Record<
  FakeInsert['table'],
  Record<string, (value: unknown) => boolean>
> = {
  materials: {
    company_id: isText,
    name: isText,
    kind: isText,
    quantity_unit: isText,
    density_kg_per_m3: isDecimal,
  },
  material_prices: {
    company_id: isText,
    material_id: isText,
    price_before_iva_cents: Number.isInteger,
    purchase_unit: isText,
    bag_kg: isDecimal,
    valid_from: (value) =>
      typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
  },
};

const hasTheColumns = ({ table, body }: FakeInsert) =>
  Object.keys(body).toSorted().join() ===
    Object.keys(COLUMNS[table]).toSorted().join() &&
  Object.entries(COLUMNS[table]).every(([column, check]) =>
    check(body[column]),
  );

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const newId = (index: number) =>
  `00000000-0000-4000-8000-d000${String(index).padStart(8, '0')}`;

/**
 * The materials and prices of a company in memory, behind the Data API: reads,
 * and inserts with the database's refusals of a repeated name or date.
 */
export const fakeMaterialsServer = async (
  page: Page,
  initial: readonly FakeMaterial[],
) => {
  const rows = fakeRows(initial);
  const inserts: FakeInsert[] = [];
  const held: (() => Promise<void>)[] = [];
  const state = {
    fate: 'answer' as InsertFate,
    readsFail: false,
    reads: 0,
  };

  const save = ({ table, body }: FakeInsert) => {
    const id = newId(inserts.length);
    if (table === 'materials') {
      const name = text(body.name);
      const taken = rows.materials.some(
        (row) => row.name.toLowerCase() === name.toLowerCase(),
      );
      const density = body.density_kg_per_m3;
      const row = {
        id,
        name,
        kind: text(body.kind),
        quantity_unit: text(body.quantity_unit),
        density_kg_per_m3: density === null ? null : text(density),
      };
      if (!taken) {
        rows.materials.push(row);
      }
      return taken ? null : row;
    }
    const taken = rows.prices.some(
      (row) =>
        row.material_id === body.material_id &&
        row.valid_from === body.valid_from,
    );
    const row = {
      id,
      material_id: text(body.material_id),
      price_before_iva_cents: Number(body.price_before_iva_cents),
      purchase_unit: text(body.purchase_unit),
      bag_kg: body.bag_kg === null ? null : text(body.bag_kg),
      valid_from: text(body.valid_from),
    };
    if (!taken) {
      rows.prices.push(row);
    }
    return taken ? null : row;
  };

  const insert = async (route: Route, table: FakeInsert['table']) => {
    const body: Record<string, unknown> = route.request().postDataJSON();
    const sent: FakeInsert = { table, body };
    inserts.push(sent);
    if (!hasTheColumns(sent)) {
      return route.fulfill({
        status: 400,
        json: { code: '42703', message: 'columns' },
        headers: CORS,
      });
    }
    const { fate } = state;
    if (fate === 'lose') {
      return route.abort('internetdisconnected');
    }
    if (fate === 'gateway') {
      return badGateway(route);
    }
    const finish = () => {
      const row = save(sent);
      if (fate === 'loseAnswer') {
        return route.abort('connectionreset');
      }
      if (fate === 'gatewayAfter') {
        return badGateway(route);
      }
      return row
        ? route.fulfill({ status: 201, json: row, headers: CORS })
        : route.fulfill({
            status: 409,
            json: { code: '23505', message: 'duplicate key' },
            headers: CORS,
          });
    };
    if (fate === 'hold') {
      held.push(finish);
      return undefined;
    }
    return finish();
  };

  const serve =
    (table: FakeInsert['table'], list: () => object[]) => (route: Route) => {
      const method = route.request().method();
      if (method === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: CORS });
      }
      if (method === 'POST') {
        return insert(route, table);
      }
      state.reads += 1;
      return state.readsFail
        ? route.abort('internetdisconnected')
        : route.fulfill({ json: list(), headers: CORS });
    };
  await page.route(
    `${SUPABASE_URL}/rest/v1/materials?*`,
    serve('materials', () => rows.materials),
  );
  await page.route(
    `${SUPABASE_URL}/rest/v1/material_prices?*`,
    serve('material_prices', () => rows.prices),
  );

  return {
    /** Every insert that reached the network, in order. */
    inserts,
    state,
    /** A price that another device saves. */
    addPrice: (materialId: string, validFrom: string, cents: number) => {
      rows.prices.push({
        id: `00000000-0000-4000-8000-e000${String(rows.prices.length).padStart(8, '0')}`,
        material_id: materialId,
        price_before_iva_cents: cents,
        purchase_unit: 't',
        bag_kg: null,
        valid_from: validFrom,
      });
    },
    held,
    release: () => Promise.all(held.splice(0).map((finish) => finish())),
  };
};
