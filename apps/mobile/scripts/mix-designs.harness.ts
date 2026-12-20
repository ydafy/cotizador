// The owner's mix designs against this worktree's local stack, through the
// same functions the mix design screens call (odd/tasks/costs-mix-designs.md,
// T4: S5, S8, S11). It proves what the unit tests fake and pgTAP cannot see:
// PostgREST takes the exact numbers as text in the save_mix_design call and
// returns them as text through the `::text` selects, and the archive update
// passes the grants and RLS. The owner adds two materials, creates a mix
// design, edits its lines, is refused a duplicate name in another case,
// duplicates it under a new name, archives and restores it. Anonymous gets
// nothing. Run from apps/mobile with `bun scripts/mix-designs.harness.ts`;
// needs the stack's database, auth and rest services. It creates its company
// and owner invitation as `postgres` and deletes everything it created in the
// end, whether the flow held or not.
import {
  newMaterialInput,
  type QuantityUnit,
} from '@cotizador/contracts/materials';
import { mixDesignInput } from '@cotizador/contracts/mix-designs';
import { SQL } from 'bun';
import { z } from 'zod';

import {
  resolveMember,
  sendCode,
  verifyCode,
} from '../src/features/auth/lib/auth-api';
import { addMaterial } from '../src/features/materials/lib/materials-api';
import {
  loadMixDesign,
  loadMixDesigns,
  loadMixMaterials,
  saveMixDesign,
  setMixDesignArchived,
} from '../src/features/mix-designs/lib/mix-designs-api';
import { mixDesignListItems } from '../src/features/mix-designs/logic/mix-design-rows';
import { localIsoDate } from '../src/shared/local-date';
import { parsePhone } from '../src/shared/phone';
import { createAppClient } from '../src/shared/supabase/create-app-client';
import {
  createEncryptedStorage,
  type KeyValueStore,
} from '../src/shared/supabase/encrypted-storage';
import type { AppSupabaseClient } from '../src/shared/supabase/types';

// A test number with a fixed code (supabase/config.jsonc).
const OWNER = { typed: '55 0000 0003', code: '333333' };
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function check(condition: boolean, message: string, detail?: unknown): void {
  if (!condition) {
    throw new Error(
      detail === undefined
        ? message
        : `${message}\n${JSON.stringify(detail, null, 2)}`,
    );
  }
  console.log(`ok - ${message}`);
}

function e164(typed: string): string {
  const phone = parsePhone(typed);
  if (!phone.ok) {
    throw new Error(`parsePhone refused ${typed}`);
  }
  return phone.e164;
}

function readStatus(): { api: string; db: string; key: string } {
  const run = Bun.spawnSync(
    ['supabase', 'status', '--env', '--output-format', 'json'],
    { cwd: `${import.meta.dir}/../../..` },
  );
  if (run.exitCode !== 0) {
    throw new Error(
      `supabase status failed (exit ${run.exitCode}). Start the stack first: bun run db:start`,
    );
  }
  const status = z
    .object({
      API_URL: z.url(),
      DB_URL: z.string().min(1),
      PUBLISHABLE_KEY: z.string().min(1),
    })
    .safeParse(JSON.parse(run.stdout.toString()));
  if (!status.success) {
    throw new Error(
      'supabase status printed no API_URL, DB_URL or PUBLISHABLE_KEY.',
    );
  }
  const { API_URL, DB_URL, PUBLISHABLE_KEY } = status.data;
  for (const url of [API_URL, DB_URL]) {
    if (!LOCAL_HOSTS.has(new URL(url).hostname)) {
      throw new Error('The stack is not at a local address; nothing was run.');
    }
  }
  return { api: API_URL, db: DB_URL, key: PUBLISHABLE_KEY };
}

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return {
    getItem: async (name) => data.get(name) ?? null,
    setItem: async (name, value) => {
      data.set(name, value);
    },
    removeItem: async (name) => {
      data.delete(name);
    },
  };
};

const { api, db, key } = readStatus();
const sql = new SQL(db);

const appClient = (): AppSupabaseClient =>
  createAppClient({
    url: api,
    key,
    storage: createEncryptedStorage({
      keys: memoryStore(),
      values: memoryStore(),
      randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    }),
    autoRefreshToken: false,
  });

const ownerPhone = e164(OWNER.typed);
let companyId: string | undefined;
let ownsTestPhone = false;

async function cleanUp(): Promise<void> {
  // Only this harness, as `postgres` on the local stack, removes what it created.
  if (companyId) {
    await sql`delete from public.mix_design_lines where company_id = ${companyId}`;
    await sql`delete from public.mix_designs where company_id = ${companyId}`;
    await sql`delete from public.materials where company_id = ${companyId}`;
    await sql`delete from public.memberships where company_id = ${companyId}`;
    await sql`delete from public.invitations where company_id = ${companyId}`;
    await sql`delete from public.companies where id = ${companyId}`;
  }
  if (ownsTestPhone) {
    await sql`delete from auth.users where phone = ${ownerPhone.slice(1)}`;
  }
}

// A mix design with example numbers, not partner data.
const input = (name: string, lines: [string, string, QuantityUnit][]) =>
  mixDesignInput.parse({
    name,
    strength_kg_cm2: '250',
    slump_cm: '12.5',
    max_aggregate_size_mm: '9.5',
    lines: lines.map(([material_id, quantity_per_m3, quantity_unit]) => ({
      material_id,
      quantity_per_m3,
      quantity_unit,
    })),
  });

async function main(): Promise<void> {
  const [users] = await sql`
    select count(*)::int as n from auth.users where phone = ${ownerPhone.slice(1)}`;
  const [pending] = await sql`
    select count(*)::int as n from public.invitations
    where phone_e164 = ${ownerPhone} and status = 'pending'`;
  if (users.n !== 0 || pending.n !== 0) {
    throw new Error(
      `An auth user or pending invitation for ${ownerPhone} exists; remove it first.`,
    );
  }
  ownsTestPhone = true;

  const [company] = await sql`
    insert into public.companies (name)
    values ('Harness mobile mix designs') returning id`;
  companyId = company.id;
  const company_id: string = company.id;
  await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${company_id}, ${ownerPhone}, 'Olga Harness', 'owner')`;

  const owner = appClient();
  const sent = await sendCode(owner, ownerPhone, 'sms');
  const verified = sent.ok
    ? await verifyCode(owner, ownerPhone, OWNER.code)
    : sent;
  check(verified.ok, 'the owner signs in', verified);
  const member = await resolveMember(owner);
  check(
    member.kind === 'member' && member.member.role === 'owner',
    'the owner claims the owner invitation',
    member,
  );

  // Example materials, not partner data.
  const cement = await addMaterial(
    owner,
    company_id,
    newMaterialInput.parse({
      name: 'Cemento harness',
      kind: 'cement',
      quantity_unit: 'kg',
      density_kg_per_m3: null,
    }),
  );
  const water = await addMaterial(
    owner,
    company_id,
    newMaterialInput.parse({
      name: 'Agua harness',
      kind: 'water',
      quantity_unit: 'l',
      density_kg_per_m3: null,
    }),
  );
  const sand = await addMaterial(
    owner,
    company_id,
    newMaterialInput.parse({
      name: 'Arena harness',
      kind: 'aggregate',
      quantity_unit: 'kg',
      density_kg_per_m3: null,
    }),
  );
  check(
    cement.ok && water.ok && sand.ok,
    'the owner adds three materials through the materials calls',
    { cement, water, sand },
  );
  if (!cement.ok || !water.ok || !sand.ok) {
    return;
  }
  const materials = await loadMixMaterials(owner, company_id);
  check(
    materials.ok && materials.materials.length === 3,
    'a new mix design reads the three materials',
    materials,
  );

  const created = await saveMixDesign(
    owner,
    company_id,
    null,
    input('  Mezcla harness  ', [
      [cement.material.id, '330.125', 'kg'],
      [sand.material.id, '800', 'kg'],
    ]),
  );
  check(created.ok, 'the owner creates a mix design with two lines', created);
  if (!created.ok) {
    return;
  }
  const read = await loadMixDesign(owner, company_id, created.id);
  check(
    read.ok &&
      read.mix.name === 'Mezcla harness' &&
      read.mix.strengthKgCm2 === '250' &&
      read.mix.slumpCm === '12.5' &&
      read.mix.maxAggregateSizeMm === '9.5' &&
      read.lines
        .map((line) => line.quantityPerM3)
        .sort()
        .join(',') === '330.125,800',
    'the mix design reads back with its name trimmed and exact numbers as text',
    read,
  );

  const edited = await saveMixDesign(
    owner,
    company_id,
    created.id,
    input('Mezcla harness', [
      [cement.material.id, '345.5', 'kg'],
      [water.material.id, '205', 'l'],
    ]),
  );
  const afterEdit = await loadMixDesign(owner, company_id, created.id);
  check(
    edited.ok &&
      edited.id === created.id &&
      afterEdit.ok &&
      afterEdit.lines
        .map((line) => `${line.materialId}=${line.quantityPerM3}`)
        .sort()
        .join(',') ===
        [`${cement.material.id}=345.5`, `${water.material.id}=205`]
          .sort()
          .join(','),
    'an edit changes a quantity, removes the sand and adds the water in place',
    afterEdit,
  );

  const taken = await saveMixDesign(
    owner,
    company_id,
    null,
    input('MEZCLA HARNESS', [[cement.material.id, '1', 'kg']]),
  );
  check(
    !taken.ok && taken.error === 'duplicateName',
    'a name the company has, in another case, is duplicateName',
    taken,
  );

  // The cement is in kg; a line typed while it showed liters is refused.
  const staleUnit = await saveMixDesign(
    owner,
    company_id,
    created.id,
    input('Mezcla harness', [[cement.material.id, '345.5', 'l']]),
  );
  const afterStale = await loadMixDesign(owner, company_id, created.id);
  check(
    !staleUnit.ok &&
      staleUnit.error === 'unitMismatch' &&
      afterStale.ok &&
      afterStale.lines.length === 2,
    'a line in a unit its material no longer takes is unitMismatch and changes nothing',
    { staleUnit, afterStale },
  );

  const copy = await saveMixDesign(
    owner,
    company_id,
    null,
    input('Mezcla harness (copia)', [
      [cement.material.id, '345.5', 'kg'],
      [water.material.id, '205', 'l'],
    ]),
  );
  check(
    copy.ok && copy.id !== created.id,
    'a duplicate is saved as a new mix design',
    copy,
  );

  const archived = await setMixDesignArchived(
    owner,
    company_id,
    created.id,
    true,
  );
  const list = await loadMixDesigns(owner, company_id);
  const items = list.ok
    ? mixDesignListItems(
        list.mixes,
        list.lines,
        list.materials,
        list.prices,
        localIsoDate(new Date()),
      )
    : null;
  check(
    archived.ok &&
      archived.mix.archivedAt !== null &&
      items?.active.map((item) => item.mix.name).join() ===
        'Mezcla harness (copia)' &&
      items.archived.map((item) => item.mix.name).join() === 'Mezcla harness',
    'archiving moves the mix design to the archived ones; the database stamps the time',
    { archived, items },
  );
  check(
    items?.active[0]?.missingPrices === 2,
    'the list counts the two materials without a price',
    items,
  );

  const restored = await setMixDesignArchived(
    owner,
    company_id,
    created.id,
    false,
  );
  check(
    restored.ok && restored.mix.archivedAt === null,
    'restoring brings it back',
    restored,
  );

  const anonymous = appClient();
  const anonSave = await saveMixDesign(
    anonymous,
    company_id,
    null,
    input('Anónima', [[cement.material.id, '1', 'kg']]),
  );
  const anonList = await loadMixDesigns(anonymous, company_id);
  check(
    !anonSave.ok &&
      anonSave.error === 'notAllowed' &&
      !anonList.ok &&
      anonList.error === 'notAllowed',
    'anonymous can neither save nor read mix designs',
    { anonSave, anonList },
  );
}

let failed = false;
try {
  await main();
} catch (error) {
  failed = true;
  console.error(
    `not ok - ${error instanceof Error ? error.message : String(error)}`,
  );
} finally {
  try {
    await cleanUp();
  } catch (error) {
    failed = true;
    console.error(
      `Clean-up failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  await sql.close();
}
process.exit(failed ? 1 : 0);
