// Two sessions that write the same mix design at the same moment (odd/tasks/
// mix-design-save-conflict.md, S9). It proves what pgTAP, with its one session, cannot:
// the revision check of public.save_mix_design holds when both saves overlap.
// The overlap is forced, not hoped for. One session is a direct connection that writes
// as the owner and keeps its transaction open. The other calls the Data API with the
// owner's token, as the apps do. The first one commits only after Postgres reports that
// the second one waits for it, so a second one that does not wait fails the harness.
// The owner signs in with a test number (auth.sms.test_otp in supabase/config.jsonc).
// Needs the stack's database, auth and rest services. It creates its company, owner,
// materials and mix designs, and deletes them in the end, whether the flow held or not.
import { SQL } from 'bun';
import { join } from 'node:path';
import { runStatus, STATUS_TIMEOUT_MS } from '../dev/database-env';

// bootstrap-company.harness.ts uses this number too. The harnesses run one at a time,
// and each one deletes the account it made.
const OWNER_PHONE = '+525500000003';
const OWNER_CODE = '333333';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
// Shorter than the 8 seconds that a statement of the Data API may take.
const BLOCKED_TIMEOUT_MS = 5_000;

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

type Json = Record<string, unknown>;

function isJson(value: unknown): value is Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readStatus(): { api: string; db: string; key: string } {
  const run = runStatus(join(import.meta.dir, '..', '..'));
  if (run.timedOut) {
    throw new Error(
      `supabase status did not answer within ${STATUS_TIMEOUT_MS / 1000} seconds. Is Docker running?`,
    );
  }
  if (run.exitCode !== 0) {
    throw new Error(
      `supabase status failed (exit ${run.exitCode}). Start the stack first: bun run db:start\n${run.stderr.trim()}`,
    );
  }
  const parsed: unknown = JSON.parse(run.stdout);
  const values = isJson(parsed) ? parsed : {};
  const read = (name: string, local: boolean): string => {
    const value = text(values[name]);
    if (!value) throw new Error(`supabase status printed no ${name}.`);
    if (local && !LOCAL_HOSTS.has(new URL(value).hostname)) {
      throw new Error(`${name} is not a local address; nothing was run.`);
    }
    return value;
  };
  return {
    api: read('API_URL', true),
    db: read('DB_URL', true),
    key: read('PUBLISHABLE_KEY', false),
  };
}

const { api, db, key } = readStatus();
const sql = new SQL(db);

interface Answer {
  status: number;
  body: unknown;
}

async function call(
  method: 'POST' | 'PATCH',
  path: string,
  body: unknown,
  token?: string,
): Promise<Answer> {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      apikey: key,
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  try {
    return { status: response.status, body: JSON.parse(raw) };
  } catch {
    return { status: response.status, body: raw };
  }
}

interface Owner {
  companyId: string;
  userId: string;
  token: string;
}

/** A recipe with one quantity per material, as exact text. Example numbers. */
interface Recipe {
  name: string;
  strength: string;
  quantities: Record<string, string>;
}

const saveArgs = (
  { companyId }: Owner,
  mixDesignId: string | null,
  recipe: Recipe,
) => ({
  company_id: companyId,
  mix_design_id: mixDesignId,
  name: recipe.name,
  strength_kg_cm2: recipe.strength,
  slump_cm: '10',
  max_aggregate_size_mm: '19',
  lines: Object.entries(recipe.quantities).map(([id, quantity]) => ({
    material_id: id,
    quantity_per_m3: quantity,
    quantity_unit: 'kg',
  })),
});

/** A save over the Data API. Without a revision it sends what an older app sends. */
const saveOverApi = (
  owner: Owner,
  mixDesignId: string | null,
  recipe: Recipe,
  expectedRevision?: number,
): Promise<Answer> =>
  call(
    'POST',
    '/rest/v1/rpc/save_mix_design',
    {
      ...saveArgs(owner, mixDesignId, recipe),
      ...(expectedRevision === undefined
        ? {}
        : { expected_revision: expectedRevision }),
    },
    owner.token,
  );

const archiveOverApi = (owner: Owner, mixDesignId: string): Promise<Answer> =>
  call(
    'PATCH',
    `/rest/v1/mix_designs?id=eq.${mixDesignId}`,
    { archived_at: new Date().toISOString() },
    owner.token,
  );

/** The same save on a direct connection. */
async function saveIn(
  tx: SQL,
  owner: Owner,
  mixDesignId: string | null,
  recipe: Recipe,
  expectedRevision: number | null,
): Promise<string> {
  const args = saveArgs(owner, mixDesignId, recipe);
  const [row] = await tx`
    select public.save_mix_design(
      company_id => ${args.company_id}::uuid,
      mix_design_id => ${args.mix_design_id}::uuid,
      name => ${args.name}::text,
      strength_kg_cm2 => ${args.strength_kg_cm2}::text::bigint,
      slump_cm => ${args.slump_cm}::text::numeric,
      max_aggregate_size_mm => ${args.max_aggregate_size_mm}::text::numeric,
      lines => ${JSON.stringify(args.lines)}::text::jsonb,
      expected_revision => ${expectedRevision}::bigint
    ) as id`;
  return row.id;
}

/** Waits until a session waits for a lock that `holder` has, and fails if none does. */
async function untilBlockedBy(
  holder: number,
  answered: () => boolean,
): Promise<void> {
  const deadline = Date.now() + BLOCKED_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const [row] = await sql`
      select count(*)::int as n from pg_stat_activity
      where ${holder}::int = any(pg_blocking_pids(pid))`;
    if (row.n > 0) return;
    if (answered()) {
      throw new Error('The second session did not wait for the first one.');
    }
    await Bun.sleep(20);
  }
  throw new Error(
    `No session waited for the first one within ${BLOCKED_TIMEOUT_MS} ms.`,
  );
}

/**
 * Runs `first` as the owner on a direct connection and, with its transaction still
 * open, `second`. Commits `first` once `second` waits for it, and gives both results.
 */
async function overlap<First>(
  owner: Owner,
  first: (tx: SQL) => Promise<First>,
  second: () => Promise<Answer>,
): Promise<{ first: First; second: Answer }> {
  const claims = JSON.stringify({ sub: owner.userId, role: 'authenticated' });
  let answered = false;
  // In an object: a transaction that returned the promise itself would wait for it.
  const held = await sql.begin(async (tx) => {
    const [session] = await tx`select pg_backend_pid() as pid`;
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    await tx`set local role authenticated`;
    const result = await first(tx);
    const pending = second().finally(() => {
      answered = true;
    });
    // Its failure is read below; until then it is not an unhandled one.
    pending.catch(() => undefined);
    await untilBlockedBy(session.pid, () => answered);
    return { result, pending };
  });
  return { first: held.result, second: await held.pending };
}

interface Stored {
  name: string;
  strength: string;
  revision: number;
  archived: boolean;
  quantities: Record<string, string>;
}

async function stored(mixDesignId: string): Promise<Stored> {
  const [row] = await sql`
    select m.name, m.strength_kg_cm2::text as strength, m.revision::int as revision,
      m.archived_at is not null as archived
    from public.mix_designs m where m.id = ${mixDesignId}`;
  const lines = await sql`
    select material_id, quantity_per_m3::text as quantity
    from public.mix_design_lines where mix_design_id = ${mixDesignId}`;
  const quantities: Record<string, string> = {};
  for (const line of lines) quantities[line.material_id] = line.quantity;
  return {
    name: row.name,
    strength: row.strength,
    revision: row.revision,
    archived: row.archived,
    quantities,
  };
}

/** Whether the stored mix design is exactly `recipe`, its lines included. */
const holds = (
  row: Stored,
  recipe: Recipe,
  state: { revision: number; archived: boolean },
): boolean =>
  Bun.deepEquals(row, { ...recipe, ...state } satisfies Stored, true);

const errorOf = ({ body }: Answer): Json => (isJson(body) ? body : {});

let companyId: string | undefined;
// Set once no account existed for the test phone, so one after that is this run's.
let ownsTestPhone = false;

async function cleanUp(): Promise<void> {
  // Only this harness, as `postgres` on the local stack, removes what it created.
  if (companyId) {
    await sql`delete from public.mix_design_lines where company_id = ${companyId}`;
    await sql`delete from public.mix_designs where company_id = ${companyId}`;
    await sql`delete from public.materials where company_id = ${companyId}`;
    await sql`delete from public.memberships where company_id = ${companyId}`;
    await sql`delete from public.invitations where company_id = ${companyId}`;
  }
  if (ownsTestPhone) {
    await sql`delete from auth.users where phone = ${OWNER_PHONE.slice(1)}`;
  }
  if (companyId) {
    await sql`delete from public.companies where id = ${companyId}`;
  }
}

/** A company and its owner, signed in as the apps do. */
async function signInOwner(): Promise<Owner> {
  // Stop instead of deleting data this run did not create.
  const [users] = await sql`
    select count(*)::int as n from auth.users where phone = ${OWNER_PHONE.slice(1)}`;
  const [pending] = await sql`
    select count(*)::int as n from public.invitations
    where phone_e164 = ${OWNER_PHONE} and status = 'pending'`;
  if (users.n !== 0 || pending.n !== 0) {
    throw new Error(
      `An auth user or a pending invitation for ${OWNER_PHONE} already exists; remove it first.`,
    );
  }
  ownsTestPhone = true;
  const [company] = await sql`
    insert into public.companies (name)
    values ('Harness mix design saves') returning id`;
  const id: string = company.id;
  companyId = id;
  await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${id}, ${OWNER_PHONE}, 'Harness owner', 'owner')`;

  const sent = await call('POST', '/auth/v1/otp', { phone: OWNER_PHONE });
  check(sent.status === 200, 'the owner asks for a code', sent);
  const verified = await call('POST', '/auth/v1/verify', {
    type: 'sms',
    phone: OWNER_PHONE,
    token: OWNER_CODE,
  });
  const session = isJson(verified.body) ? verified.body : {};
  const token = text(session.access_token);
  const userId = text(isJson(session.user) ? session.user.id : '');
  // The status only: the body holds the session.
  check(token !== '' && userId !== '', 'the owner signs in', verified.status);
  const claimed = await call(
    'POST',
    '/rest/v1/rpc/claim_invitation',
    {},
    token,
  );
  check(claimed.status === 200, 'the owner claims the invitation', claimed);
  return { companyId: id, userId, token };
}

async function main(): Promise<void> {
  const owner = await signInOwner();
  const materials = await sql`
    insert into public.materials (company_id, name, kind, quantity_unit)
    values (${owner.companyId}, 'Harness cement', 'cement', 'kg'),
      (${owner.companyId}, 'Harness sand', 'aggregate', 'kg'),
      (${owner.companyId}, 'Harness gravel', 'aggregate', 'kg')
    returning id`;
  const [cement, sand, gravel]: string[] = materials.map(
    (row: { id: string }) => row.id,
  );
  if (!cement || !sand || !gravel)
    throw new Error('The materials are missing.');

  const created = await saveOverApi(owner, null, {
    name: 'Harness mix',
    strength: '250',
    quantities: { [cement]: '350', [sand]: '800' },
  });
  const mixId = text(created.body);
  check(
    created.status === 200 && (await stored(mixId)).revision === 1,
    'a mix design is created at revision 1',
    created,
  );

  // Two edits from the same revision. They change different lines, so a mix of both
  // would show.
  const winner: Recipe = {
    name: 'Harness mix, first',
    strength: '300',
    quantities: { [cement]: '360.5', [sand]: '800' },
  };
  const edits = await overlap(
    owner,
    (tx) => saveIn(tx, owner, mixId, winner, 1),
    () =>
      saveOverApi(
        owner,
        mixId,
        {
          name: 'Harness mix, second',
          strength: '200',
          quantities: { [cement]: '350', [gravel]: '900' },
        },
        1,
      ),
  );
  check(
    edits.first === mixId,
    'of two edits from one revision, the first is saved',
  );
  check(
    edits.second.status === 400 &&
      errorOf(edits.second).code === 'P0001' &&
      errorOf(edits.second).message === 'mix_design_changed',
    'the second one waited, and is refused with mix_design_changed',
    edits.second,
  );
  const afterEdits = await stored(mixId);
  check(
    holds(afterEdits, winner, { revision: 2, archived: false }),
    'the stored recipe is exactly the saved one, at revision 2',
    afterEdits,
  );

  // An older app sends no revision (S3): it waits too, and the last save wins.
  const last: Recipe = {
    name: 'Harness mix, older app',
    strength: '250',
    quantities: { [cement]: '340', [gravel]: '910' },
  };
  const older = await overlap(
    owner,
    (tx) => saveIn(tx, owner, mixId, winner, 2),
    () => saveOverApi(owner, mixId, last),
  );
  check(
    older.second.status === 200 && older.second.body === mixId,
    'a save without a revision goes through after the one it waited for',
    older.second,
  );
  const afterOlder = await stored(mixId);
  check(
    holds(afterOlder, last, { revision: 4, archived: false }),
    'the stored recipe is exactly the last save, at revision 4',
    afterOlder,
  );

  // An edit and an archive, in both orders.
  const edited: Recipe = { ...last, name: 'Harness mix, archived' };
  const archiveFirst = await overlap(
    owner,
    (tx) =>
      tx`update public.mix_designs set archived_at = now() where id = ${mixId}`,
    () => saveOverApi(owner, mixId, edited, 4),
  );
  check(
    archiveFirst.second.status === 200,
    'an edit that waited for an archive is saved',
    archiveFirst.second,
  );
  const afterArchive = await stored(mixId);
  check(
    holds(afterArchive, edited, { revision: 5, archived: true }),
    'the archive and the edit both stay, at revision 5',
    afterArchive,
  );

  await sql`update public.mix_designs set archived_at = null where id = ${mixId}`;
  const editFirst = await overlap(
    owner,
    (tx) => saveIn(tx, owner, mixId, winner, 5),
    () => archiveOverApi(owner, mixId),
  );
  check(
    editFirst.second.status === 204,
    'an archive that waited for an edit is saved',
    editFirst.second,
  );
  const afterEdit = await stored(mixId);
  check(
    holds(afterEdit, winner, { revision: 6, archived: true }),
    'the edit and the archive both stay, at revision 6',
    afterEdit,
  );

  // Two creates with one name, in another case.
  const fresh: Recipe = {
    name: 'Harness new mix',
    strength: '150',
    quantities: { [cement]: '250' },
  };
  const creates = await overlap(
    owner,
    (tx) => saveIn(tx, owner, null, fresh, null),
    () =>
      saveOverApi(owner, null, {
        name: 'HARNESS NEW MIX',
        strength: '400',
        quantities: { [sand]: '700' },
      }),
  );
  check(
    creates.second.status === 409 &&
      errorOf(creates.second).code === '23505' &&
      text(errorOf(creates.second).message).includes(
        '"mix_designs_company_id_lower_name_key"',
      ),
    'of two creates with one name, the second one waited and is refused as a duplicate',
    creates.second,
  );
  const [rows] = await sql`
    select count(*)::int as n from public.mix_designs
    where company_id = ${owner.companyId} and lower(name) = lower(${fresh.name})`;
  const afterCreates = await stored(creates.first);
  check(
    rows.n === 1 &&
      holds(afterCreates, fresh, { revision: 1, archived: false }),
    'one row has that name, exactly as the first create sent it',
    { rows: rows.n, afterCreates },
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
