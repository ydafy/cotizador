// Phone sign-in against the local stack's Auth and Data APIs (odd/tasks/
// companies-roles-invitations.md, S2 and S3). It proves what pgTAP cannot: Auth
// calls private.before_user_created for real, so a phone or email without a pending
// invitation gets no account and no code, and an invited phone signs in with its
// fixed test code (auth.sms.test_otp in supabase/config.jsonc) and claims its
// invitation once. Needs the stack's database, auth and rest services.
// It creates one company and one invitation as `postgres`, and deletes them, the
// membership, and the auth user in the end, whether the flow held or not.
import { SQL } from 'bun';
import { join } from 'node:path';
import { STATUS_COMMAND } from '../dev/database-env';

const INVITED_PHONE = '+525500000001';
const INVITED_CODE = '111111';
const UNINVITED_PHONE = '+525500000002';
// private.before_user_created in supabase/schemas/10_companies.sql.
const REFUSAL =
  'Necesitas una invitación vigente para entrar. Pídela al dueño de tu empresa.';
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

function readStatus(): { api: string; db: string; key: string } {
  const root = join(import.meta.dir, '..', '..');
  const run = Bun.spawnSync(STATUS_COMMAND, { cwd: root });
  if (run.exitCode !== 0) {
    throw new Error(
      `supabase status failed (exit ${run.exitCode}). Start the stack first: bun run db:start\n${run.stderr.toString().trim()}`,
    );
  }
  const parsed: unknown = JSON.parse(run.stdout.toString());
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
  // A body that is not a JSON object is kept as `raw` for the failure message.
  const result: { status: number; body: Json } = {
    status: response.status,
    body: isJson(json) ? json : { raw },
  };
  return result;
}

// Auth stores the phone without its leading plus.
async function usersWithPhone(phone: string): Promise<number> {
  const [row] = await sql`
    select count(*)::int as n from auth.users where phone = ${phone.slice(1)}`;
  return row.n;
}

async function usersWithEmail(email: string): Promise<number> {
  const [row] = await sql`
    select count(*)::int as n from auth.users where email = ${email}`;
  return row.n;
}

let companyId: string | undefined;
// Set once no account existed for the test phones, so any account for them after that
// is this run's, for example one that a broken hook let in.
let ownsTestPhones = false;

async function cleanUp(): Promise<void> {
  // Rows are history and no role deletes them; only this harness, as `postgres` on
  // the local stack, removes what it created.
  if (companyId) {
    const users = await sql`
      select user_id from public.memberships where company_id = ${companyId}`;
    await sql`delete from public.memberships where company_id = ${companyId}`;
    await sql`delete from public.invitations where company_id = ${companyId}`;
    for (const { user_id } of users) {
      await sql`delete from auth.users where id = ${user_id}`;
    }
    await sql`delete from public.companies where id = ${companyId}`;
  }
  if (ownsTestPhones) {
    for (const phone of [INVITED_PHONE, UNINVITED_PHONE]) {
      await sql`delete from auth.users where phone = ${phone.slice(1)}`;
    }
  }
}

async function main(): Promise<void> {
  // A leftover account or invitation would let Auth skip the hook. Stop instead of
  // deleting data this run did not create.
  for (const phone of [INVITED_PHONE, UNINVITED_PHONE]) {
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
  ownsTestPhones = true;

  // S3: a phone without an invitation gets no code and no account.
  const refused = await call('/auth/v1/otp', { phone: UNINVITED_PHONE });
  check(
    refused.status === 403 && refused.body.msg === REFUSAL,
    `POST /auth/v1/otp for an uninvited phone returns 403 and the hook's message`,
    refused,
  );
  check(
    (await usersWithPhone(UNINVITED_PHONE)) === 0,
    'no auth user exists for the uninvited phone',
  );

  // S3: an email sign-up gets the same message.
  const email = `harness-${crypto.randomUUID()}@example.com`;
  const emailRefused = await call('/auth/v1/signup', {
    email,
    password: crypto.randomUUID(),
  });
  check(
    emailRefused.status === 403 && emailRefused.body.msg === REFUSAL,
    'POST /auth/v1/signup with an email returns 403 and the same message',
    emailRefused,
  );
  check(
    (await usersWithEmail(email)) === 0,
    'no auth user exists for the email',
  );

  // An invitation, as the bootstrap script would create it.
  const [company] = await sql`
    insert into public.companies (name)
    values ('Harness phone sign-in') returning id`;
  companyId = company.id;
  const [invitation] = await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${companyId}, ${INVITED_PHONE}, 'Harness seller', 'seller')
    returning id`;

  // S2: the invited phone asks for a code and signs in with its fixed test code.
  const sent = await call('/auth/v1/otp', { phone: INVITED_PHONE });
  check(
    sent.status === 200,
    'POST /auth/v1/otp for the invited phone returns 200',
    sent,
  );

  const verified = await call('/auth/v1/verify', {
    type: 'sms',
    phone: INVITED_PHONE,
    token: INVITED_CODE,
  });
  const token = text(verified.body.access_token);
  const user = isJson(verified.body.user) ? verified.body.user : {};
  const userId = text(user.id);
  check(
    verified.status === 200 && token !== '' && userId !== '',
    'POST /auth/v1/verify with the test code returns a session',
    verified,
  );
  check(
    user.phone === INVITED_PHONE.slice(1),
    'the session belongs to the invited phone',
    user,
  );

  // The claim turns the invitation into a membership, once.
  const claimed = await call('/rest/v1/rpc/claim_invitation', {}, token);
  const membership = claimed.body;
  check(
    claimed.status === 200 &&
      membership.user_id === userId &&
      membership.company_id === companyId &&
      membership.invitation_id === invitation.id &&
      membership.role === 'seller' &&
      membership.status === 'active',
    'claim_invitation returns the active seller membership of the company',
    claimed,
  );
  const [accepted] = await sql`
    select status, accepted_by from public.invitations where id = ${invitation.id}`;
  check(
    accepted.status === 'accepted' && accepted.accepted_by === userId,
    'the invitation is accepted by the new user',
    accepted,
  );

  const again = await call('/rest/v1/rpc/claim_invitation', {}, token);
  check(
    again.status === 200 && again.body.id === membership.id,
    'a second claim_invitation returns the same membership',
    again,
  );
  const [count] = await sql`
    select count(*)::int as n from public.memberships where user_id = ${userId}`;
  check(count.n === 1, 'the user has exactly one membership');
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
