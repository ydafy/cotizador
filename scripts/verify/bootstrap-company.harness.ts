// The bootstrap script against the local stack's Data and Auth APIs (odd/tasks/
// companies-roles-invitations.md, S5). It runs scripts/ops/bootstrap-company.ts as
// the workflow does, but without SUPABASE_URL and SUPABASE_SECRET_KEY, so the
// script finds this worktree's stack itself. It proves that the script creates a
// company and a pending owner invitation, that a second run changes nothing, that
// the invited owner signs in with a test number (auth.sms.test_otp in
// supabase/config.jsonc) and claims an owner membership, and that a later run
// finishes a half-finished first run or replaces a revoked or expired invitation.
// Needs the stack's database, auth and rest services. It deletes every company,
// invitation, membership and auth user it created in the end, whether the flow
// held or not.
import { SQL } from 'bun';
import { join } from 'node:path';
import { runStatus, STATUS_TIMEOUT_MS } from '../dev/database-env';

// phone-sign-in.harness.ts uses the other two test numbers.
const OWNER_PHONE = '+525500000003';
const OWNER_CODE = '333333';
const MASKED_OWNER = '*********0003';
// Never signs in, so it needs no test code.
const SECOND_PHONE = '+525500000004';
// Only ever refused: a company that already has an owner gets no second one.
const THIRD_PHONE = '+525500000005';
const SCRIPT = join(import.meta.dir, '..', 'ops', 'bootstrap-company.ts');
const RUN_ID = crypto.randomUUID();
const PREFIX = `Harness bootstrap ${RUN_ID}`;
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

type Json = Record<string, unknown>;

function isJson(value: unknown): value is Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readStatus(): {
  api: string;
  db: string;
  key: string;
  secret: string;
} {
  const root = join(import.meta.dir, '..', '..');
  const run = runStatus(root);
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
    secret: read('SECRET_KEY', false),
  };
}

const { api, db, key, secret } = readStatus();
const sql = new SQL(db);

// Runs the script with the environment minus the remote variables, so it uses the
// local stack. `--no-env-file` stops Bun from loading a .env file of the working
// directory, which could set the remote variables again in the child. Every run
// must say it used this worktree's stack at the API_URL of `supabase status`.
function bootstrap(company: string, phone: string, owner: string) {
  const env = { ...process.env };
  delete env.SUPABASE_URL;
  delete env.SUPABASE_SECRET_KEY;
  const run = Bun.spawnSync(
    [
      'bun',
      '--no-env-file',
      SCRIPT,
      '--company-name',
      company,
      '--owner-phone',
      phone,
      '--owner-name',
      owner,
    ],
    { env },
  );
  const result = {
    exitCode: run.exitCode,
    stdout: run.stdout.toString(),
    stderr: run.stderr.toString(),
  };
  check(
    result.stdout.startsWith(
      `Using the local stack of this worktree at ${api.replace(/\/+$/, '')}, `,
    ),
    'the script used the local stack of this worktree',
    result,
  );
  const output = result.stdout + result.stderr;
  check(
    !output.includes(secret) && !output.includes(phone.slice(1)),
    'the output holds neither the secret key nor the full phone',
    result,
  );
  return result;
}

async function call(path: string, body: unknown, token?: string) {
  const headers: Record<string, string> = {
    apikey: key,
    'content-type': 'application/json',
  };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(`${api}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    json = undefined;
  }
  const result: { status: number; body: Json } = {
    status: response.status,
    body: isJson(json) ? json : { raw },
  };
  return result;
}

// Every company, invitation and membership row with this name, as one snapshot
// that two runs can compare.
async function snapshot(company: string) {
  const companies = await sql`
    select id, name, created_at from public.companies
    where name = ${company} order by created_at, id`;
  const ids = companies.map((row: { id: string }) => row.id);
  const invitations = ids.length
    ? await sql`
        select id, company_id, phone_e164, display_name, role, status,
          invited_by, expires_at, accepted_by, revoked_at
        from public.invitations where company_id in ${sql(ids)}
        order by created_at, id`
    : [];
  const memberships = ids.length
    ? await sql`
        select id, company_id, user_id, role, status from public.memberships
        where company_id in ${sql(ids)} order by created_at, id`
    : [];
  return { companies, invitations, memberships };
}

async function usersWithPhone(phone: string): Promise<number> {
  const [row] = await sql`
    select count(*)::int as n from auth.users where phone = ${phone.slice(1)}`;
  return row.n;
}

// Set once no account existed for the owner phone, so any account for it after
// that is this run's.
let ownsOwnerPhone = false;

async function cleanUp(): Promise<void> {
  // Rows are history and no role deletes them; only this harness, as `postgres` on
  // the local stack, removes what it created.
  const companies = await sql`
    select id from public.companies where name like ${`${PREFIX}%`}`;
  const ids = companies.map((row: { id: string }) => row.id);
  if (ids.length) {
    const users = await sql`
      select user_id from public.memberships where company_id in ${sql(ids)}`;
    await sql`delete from public.memberships where company_id in ${sql(ids)}`;
    await sql`delete from public.invitations where company_id in ${sql(ids)}`;
    for (const { user_id } of users) {
      await sql`delete from auth.users where id = ${user_id}`;
    }
    await sql`delete from public.companies where id in ${sql(ids)}`;
  }
  if (ownsOwnerPhone) {
    await sql`delete from auth.users where phone = ${OWNER_PHONE.slice(1)}`;
  }
}

async function main(): Promise<void> {
  // A leftover account or invitation for these phones would change what the script
  // finds. Stop instead of deleting data this run did not create.
  for (const phone of [OWNER_PHONE, SECOND_PHONE, THIRD_PHONE]) {
    if ((await usersWithPhone(phone)) !== 0) {
      throw new Error(
        `An auth user with ${phone} already exists; remove it first.`,
      );
    }
    const [pending] = await sql`
      select count(*)::int as n from public.invitations
      where phone_e164 = ${phone} and status = 'pending'`;
    if (pending.n !== 0) {
      throw new Error(
        `A pending invitation for ${phone} already exists; revoke it first.`,
      );
    }
  }
  ownsOwnerPhone = true;

  // S5: the first run creates the company and a pending owner invitation.
  const pilot = `${PREFIX} pilot`;
  const first = bootstrap(pilot, OWNER_PHONE, 'Harness owner');
  check(
    first.exitCode === 0 &&
      first.stdout.includes('Using the local stack of this worktree') &&
      first.stdout.includes(
        `Created a pending owner invitation for ${MASKED_OWNER}`,
      ),
    'the first run exits 0, says it uses the local stack, and masks the phone',
    first,
  );
  const created = await snapshot(pilot);
  const [company] = created.companies;
  const [invitation] = created.invitations;
  check(
    created.companies.length === 1 &&
      created.invitations.length === 1 &&
      invitation.company_id === company.id &&
      invitation.phone_e164 === OWNER_PHONE &&
      invitation.display_name === 'Harness owner' &&
      invitation.role === 'owner' &&
      invitation.status === 'pending' &&
      invitation.invited_by === null &&
      new Date(invitation.expires_at).getTime() > Date.now(),
    'one company and one pending owner invitation without an inviter exist',
    created,
  );

  // Idempotency: a second run changes nothing.
  const second = bootstrap(pilot, OWNER_PHONE, 'Harness owner');
  check(
    second.exitCode === 0 && second.stdout.includes('Nothing to do'),
    'a second run exits 0 and says there is nothing to do',
    second,
  );
  check(
    Bun.deepEquals(await snapshot(pilot), created),
    'the second run changed no row',
  );

  // The invited owner signs in with the test code and claims the owner membership.
  const sent = await call('/auth/v1/otp', { phone: OWNER_PHONE });
  check(
    sent.status === 200,
    'POST /auth/v1/otp for the owner returns 200',
    sent,
  );
  const verified = await call('/auth/v1/verify', {
    type: 'sms',
    phone: OWNER_PHONE,
    token: OWNER_CODE,
  });
  const token = text(verified.body.access_token);
  const user = isJson(verified.body.user) ? verified.body.user : {};
  const userId = text(user.id);
  check(
    verified.status === 200 && token !== '' && userId !== '',
    'POST /auth/v1/verify with the test code returns a session',
    verified,
  );
  const claimed = await call('/rest/v1/rpc/claim_invitation', {}, token);
  check(
    claimed.status === 200 &&
      claimed.body.user_id === userId &&
      claimed.body.company_id === company.id &&
      claimed.body.invitation_id === invitation.id &&
      claimed.body.role === 'owner' &&
      claimed.body.status === 'active',
    'claim_invitation returns the active owner membership of the company',
    claimed,
  );

  // An active owner membership also means nothing to do.
  const claimedSnapshot = await snapshot(pilot);
  const third = bootstrap(pilot, OWNER_PHONE, 'Harness owner');
  check(
    third.exitCode === 0 &&
      third.stdout.includes(
        `Nothing to do: ${MASKED_OWNER} is already an active owner`,
      ),
    'a run after the claim exits 0 and says the phone is already an owner',
    third,
  );
  check(
    Bun.deepEquals(await snapshot(pilot), claimedSnapshot),
    'the run after the claim changed no row',
  );

  // A company with an active owner gets no owner invitation for another phone.
  const secondOwner = bootstrap(pilot, SECOND_PHONE, 'Second owner');
  check(
    secondOwner.exitCode === 1 &&
      secondOwner.stderr.includes('already has an active owner') &&
      !secondOwner.stderr.includes(OWNER_PHONE.slice(1)),
    'another phone for a company with an active owner is refused with exit 1',
    secondOwner,
  );
  check(
    Bun.deepEquals(await snapshot(pilot), claimedSnapshot),
    'the refused run changed no row of that company',
  );

  // A user belongs to one company in v1: the script refuses, and creates nothing.
  const other = `${PREFIX} other`;
  const refused = bootstrap(other, OWNER_PHONE, 'Harness owner');
  check(
    refused.exitCode === 1 &&
      refused.stderr.includes(
        'already has an active membership in another company',
      ),
    'a phone that is active in another company is refused with exit 1',
    refused,
  );
  check(
    (await snapshot(other)).companies.length === 0,
    'the refused run created no company',
  );

  // A first run that stopped after the company: the company exists without its
  // invitation. The next run reuses the company and creates the invitation.
  const halfDone = `${PREFIX} half-finished`;
  await sql`insert into public.companies (name) values (${halfDone})`;
  const resumed = bootstrap(halfDone, SECOND_PHONE, 'Second owner');
  const afterResume = await snapshot(halfDone);
  check(
    resumed.exitCode === 0 &&
      resumed.stdout.includes('already exists') &&
      afterResume.companies.length === 1 &&
      afterResume.invitations.length === 1 &&
      afterResume.invitations[0].status === 'pending' &&
      afterResume.invitations[0].role === 'owner' &&
      afterResume.invitations[0].phone_e164 === SECOND_PHONE,
    'a run after a half-finished one reuses the company and creates the invitation',
    { resumed, afterResume },
  );

  // A company with a pending owner invitation gets no owner invitation for another
  // phone.
  const competing = bootstrap(halfDone, THIRD_PHONE, 'Third owner');
  check(
    competing.exitCode === 1 &&
      competing.stderr.includes(
        'already has a pending owner invitation for another phone',
      ) &&
      !competing.stderr.includes(SECOND_PHONE.slice(1)),
    'another phone for a company with a pending owner invitation is refused with exit 1',
    competing,
  );
  check(
    Bun.deepEquals(await snapshot(halfDone), afterResume),
    'the refused run changed no row of that company',
  );

  // A revoked owner invitation gets a new pending one; the revoked row stays.
  await sql`
    update public.invitations set status = 'revoked'
    where id = ${afterResume.invitations[0].id}`;
  const reinvited = bootstrap(halfDone, SECOND_PHONE, 'Second owner');
  const afterRevoke = await snapshot(halfDone);
  check(
    reinvited.exitCode === 0 &&
      afterRevoke.companies.length === 1 &&
      Bun.deepEquals(
        afterRevoke.invitations.map((row: { status: string }) => row.status),
        ['revoked', 'pending'],
      ),
    'a revoked owner invitation is replaced by a new pending one',
    { reinvited, afterRevoke },
  );

  // A pending invitation past its expiry gets a new one, and the trigger marks the
  // old one expired.
  const stale = `${PREFIX} expired`;
  const [staleCompany] = await sql`
    insert into public.companies (name) values (${stale}) returning id`;
  await sql`
    insert into public.invitations
      (company_id, phone_e164, display_name, role, created_at, expires_at)
    values (${staleCompany.id}, ${SECOND_PHONE}, 'Second owner', 'owner',
      now() - interval '8 days', now() - interval '1 day')`;
  const renewed = bootstrap(stale, SECOND_PHONE, 'Second owner');
  const afterExpiry = await snapshot(stale);
  check(
    renewed.exitCode === 0 &&
      afterExpiry.companies.length === 1 &&
      Bun.deepEquals(
        afterExpiry.invitations.map((row: { status: string }) => row.status),
        ['expired', 'pending'],
      ),
    'an expired owner invitation is replaced by a new pending one',
    { renewed, afterExpiry },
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
