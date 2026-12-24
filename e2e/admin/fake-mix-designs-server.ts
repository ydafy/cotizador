import type { Page, Route } from '@playwright/test';

import { badGateway } from './fake-materials-server';
import {
  COMPANY_ID,
  CORS,
  fakeMaterialId,
  SUPABASE_URL,
  type FakeMaterial,
} from './fake-owner-session';

export interface FakeMixDesign {
  name: string;
  strength: string;
  slump: string;
  size: string;
  archived?: boolean;
  /** The quantity per m³ of each material, by its name. */
  lines: Readonly<Record<string, string>>;
}

const wanted = (route: Route, column: string) =>
  new URL(route.request().url()).searchParams.get(column);

/**
 * What happens to a save, an archive or a restore: saved and answered; saved
 * with its answer lost, or with a gateway error; lost on its way, or stopped at
 * the gateway; refused; or held until `release`, then saved and answered.
 */
type UpdateFate =
  | 'answer'
  | 'loseAnswer'
  | 'gatewayAfter'
  | 'lose'
  | 'gateway'
  | 'refuse'
  | 'hold';

const id = (group: string, index: number) =>
  `00000000-0000-4000-8000-${group}${String(index).padStart(8, '0')}`;
/** A save as it was sent, with its numbers as text (ADR 0004). */
interface SaveBody {
  company_id: string;
  mix_design_id: string | null;
  name: string;
  strength_kg_cm2: string;
  slump_cm: string;
  max_aggregate_size_mm: string;
  lines: {
    material_id: string;
    quantity_per_m3: string;
    quantity_unit: string;
  }[];
}
const SAVE_ARGS = [
  'company_id',
  'lines',
  'max_aggregate_size_mm',
  'mix_design_id',
  'name',
  'slump_cm',
  'strength_kg_cm2',
];
const isDecimal = (value: unknown) =>
  typeof value === 'string' && /^\d+(\.\d+)?$/.test(value);
const nameKey = (name: string) => name.toLowerCase();

/** The id of the mix design at `index` of the list given to fakeMixDesignsServer. */
export const fakeMixDesignId = (index: number) => id('f000', index);
const ARCHIVED_AT = '2026-12-18T15:00:00+00:00';

/**
 * The mix designs of a company and their lines in memory, behind the Data
 * API: the reads, with the filters the panel sends, the update that archives
 * or restores one, and save_mix_design with the database's refusals of a
 * repeated name, a repeated material or another unit. `materials` is the list
 * given to the fake of the materials.
 */
export const fakeMixDesignsServer = async (
  page: Page,
  mixes: readonly FakeMixDesign[],
  materials: readonly FakeMaterial[],
) => {
  const rows = mixes.map((mix, index) => ({
    id: fakeMixDesignId(index),
    name: mix.name,
    strength_kg_cm2: mix.strength,
    slump_cm: mix.slump,
    max_aggregate_size_mm: mix.size,
    archived_at: mix.archived ? ARCHIVED_AT : null,
  }));
  let lines = mixes.flatMap((mix, index) =>
    Object.entries(mix.lines).map(([name, quantity], line) => ({
      id: id('a000', index * 100 + line),
      mix_design_id: fakeMixDesignId(index),
      material_id: fakeMaterialId(
        materials.findIndex((material) => material.name === name),
      ),
      quantity_per_m3: quantity,
    })),
  );
  /** Whether each update that reached the network archives, in order. */
  const updates: { id: string; archives: boolean }[] = [];
  /** Each save that reached the network, in order. */
  const saves: SaveBody[] = [];
  const held: (() => Promise<void>)[] = [];
  const state = { fate: 'answer' as UpdateFate, readsFail: false, reads: 0 };

  /** Runs a change of the data with the fate of the moment. */
  const change = (route: Route, apply: () => object) => {
    const { fate } = state;
    if (fate === 'lose') {
      return route.abort('internetdisconnected');
    }
    if (fate === 'gateway') {
      return badGateway(route);
    }
    if (fate === 'refuse') {
      return route.fulfill({
        status: 403,
        json: { code: '42501', message: 'permission denied' },
        headers: CORS,
      });
    }
    const finish = () => {
      const answer = apply();
      if (fate === 'gatewayAfter') {
        return badGateway(route);
      }
      return fate === 'loseAnswer'
        ? route.abort('connectionreset')
        : route.fulfill({ headers: CORS, ...answer });
    };
    if (fate === 'hold') {
      held.push(finish);
      return undefined;
    }
    return finish();
  };

  const update = (route: Route) => {
    const body: Record<string, unknown> = route.request().postDataJSON();
    const own = rows.filter((row) => wanted(route, 'id') === `eq.${row.id}`);
    updates.push({
      id: own[0]?.id ?? '',
      archives: body.archived_at !== null,
    });
    return change(route, () => {
      for (const row of own) {
        row.archived_at = body.archived_at === null ? null : ARCHIVED_AT;
      }
      return { json: own };
    });
  };

  const refusal = (body: SaveBody): object | null => {
    if (
      Object.keys(body).toSorted().join() !== SAVE_ARGS.join() ||
      body.company_id !== COMPANY_ID ||
      ![
        body.strength_kg_cm2,
        body.slump_cm,
        body.max_aggregate_size_mm,
        ...body.lines.map((line) => line.quantity_per_m3),
      ].every(isDecimal)
    ) {
      return { code: 'PGRST202', message: 'no such function' };
    }
    if (body.lines.length === 0 || body.lines.length > 50) {
      return { code: '22023', message: 'mix_design_lines_too_many' };
    }
    if (
      new Set(body.lines.map((line) => line.material_id)).size !==
      body.lines.length
    ) {
      return { code: '22023', message: 'mix_design_duplicate_material' };
    }
    if (
      body.lines.some(
        (line) =>
          (materials.find(
            (_, index) => fakeMaterialId(index) === line.material_id,
          )?.mixesIn ?? 'kg') !== line.quantity_unit,
      )
    ) {
      return { code: '22023', message: 'mix_design_line_unit_mismatch' };
    }
    return rows.some(
      (row) =>
        row.id !== body.mix_design_id &&
        nameKey(row.name) === nameKey(body.name),
    )
      ? {
          code: '23505',
          message:
            'duplicate key value violates unique constraint "mix_designs_company_id_lower_name_key"',
        }
      : null;
  };

  /** Writes it as save_mix_design does. */
  const write = (body: SaveBody): string => {
    const values = {
      name: body.name,
      strength_kg_cm2: body.strength_kg_cm2,
      slump_cm: body.slump_cm,
      max_aggregate_size_mm: body.max_aggregate_size_mm,
    };
    let row = rows.find((known) => known.id === body.mix_design_id);
    if (row) {
      Object.assign(row, values);
    } else {
      row = {
        id: fakeMixDesignId(rows.length),
        archived_at: null,
        ...values,
      };
      rows.push(row);
    }
    const { id: mixId } = row;
    lines = [
      ...lines.filter((line) => line.mix_design_id !== mixId),
      ...body.lines.map((line, index) => ({
        id: id('a000', rows.indexOf(row) * 100 + index),
        mix_design_id: mixId,
        material_id: line.material_id,
        quantity_per_m3: line.quantity_per_m3,
      })),
    ];
    return mixId;
  };

  await page.route(`${SUPABASE_URL}/rest/v1/rpc/save_mix_design`, (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    const body: SaveBody = route.request().postDataJSON();
    saves.push(body);
    return change(route, () => {
      const refused = refusal(body);
      return refused ? { status: 409, json: refused } : { json: write(body) };
    });
  });

  const serve = (list: (route: Route) => object[]) => (route: Route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (method === 'PATCH') {
      return update(route);
    }
    state.reads += 1;
    return state.readsFail
      ? route.abort('internetdisconnected')
      : route.fulfill({ json: list(route), headers: CORS });
  };
  await page.route(
    `${SUPABASE_URL}/rest/v1/mix_designs?*`,
    serve((route) =>
      rows.filter(
        (row) =>
          (wanted(route, 'archived_at') !== 'is.null' ||
            row.archived_at === null) &&
          [null, `eq.${row.id}`].includes(wanted(route, 'id')),
      ),
    ),
  );
  await page.route(
    `${SUPABASE_URL}/rest/v1/mix_design_lines?*`,
    serve((route) =>
      lines.filter((line) =>
        [null, `eq.${line.mix_design_id}`].includes(
          wanted(route, 'mix_design_id'),
        ),
      ),
    ),
  );

  return {
    updates,
    saves,
    rows,
    /** The quantities of a mix design by material id, as they are saved. */
    quantities: (mixId: string) =>
      Object.fromEntries(
        lines
          .filter((line) => line.mix_design_id === mixId)
          .map((line) => [line.material_id, line.quantity_per_m3]),
      ),
    /** Somebody else changes one quantity, for example on the phone. */
    setQuantity: (mixId: string, materialId: string, quantity: string) => {
      lines = lines.map((line) =>
        line.mix_design_id === mixId && line.material_id === materialId
          ? { ...line, quantity_per_m3: quantity }
          : line,
      );
    },
    state,
    held,
    release: () => Promise.all(held.splice(0).map((finish) => finish())),
  };
};
