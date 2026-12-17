// The mobile sign-in against this worktree's local stack, through the same
// functions the app calls (odd/tasks/companies-roles-invitations.md, T4: S2, S3,
// S4). A simulator is not needed: the screens only call these functions.
// Run from apps/mobile with `bun run verify:sign-in`; needs the stack's
// database, auth and rest services. It creates its company and invitations as
// `postgres` and deletes them, the memberships and the auth users in the end,
// whether the flow held or not.
import { SQL } from 'bun';
import { z } from 'zod';

import {
  resolveMember,
  sendCode,
  sendFirstCode,
  signOut,
  verifyCode,
} from '../src/features/auth/lib/auth-api';
import { parsePhone } from '../src/features/auth/logic/phone';
import { initialChannel } from '../src/features/auth/logic/send-channel';
import { createAppClient } from '../src/shared/supabase/create-app-client';
import {
  createEncryptedStorage,
  type KeyValueStore,
} from '../src/shared/supabase/encrypted-storage';

const SELLER = { typed: '55 0000 0001', code: '111111' };
const REMOVED = { typed: '55 0000 0002', code: '222222' };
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

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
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

// The app's client options, with in-memory stores in place of SecureStore and
// AsyncStorage (src/shared/supabase/client.ts).
function appClient() {
  const keys = memoryStore();
  const values = memoryStore();
  const client = createAppClient({
    url: api,
    key,
    storage: createEncryptedStorage({
      keys,
      values,
      randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    }),
    autoRefreshToken: false,
  });
  return { client, keys, values };
}

const testPhones = [e164(SELLER.typed), e164(REMOVED.typed)];
let companyId: string | undefined;
let ownsTestPhones = false;

async function cleanUp(): Promise<void> {
  // Rows are history and no role deletes them; only this harness, as `postgres`
  // on the local stack, removes what it created.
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
    for (const phone of testPhones) {
      await sql`delete from auth.users where phone = ${phone.slice(1)}`;
    }
  }
}

async function main(): Promise<void> {
  // A leftover account or invitation would change what Auth does. Stop instead
  // of deleting data this run did not create.
  for (const phone of testPhones) {
    const [users] = await sql`
      select count(*)::int as n from auth.users where phone = ${phone.slice(1)}`;
    const [pending] = await sql`
      select count(*)::int as n from public.invitations
      where phone_e164 = ${phone} and status = 'pending'`;
    if (users.n !== 0 || pending.n !== 0) {
      throw new Error(
        `An auth user or pending invitation for ${phone} exists; remove it first.`,
      );
    }
  }
  ownsTestPhones = true;

  const channel = initialChannel('local');
  check(channel === 'sms', 'the local stack sends the first code by SMS');

  // S3: a number without an invitation gets the hook's refusal and no account.
  const { client: stranger } = appClient();
  const refused = await sendCode(stranger, e164(REMOVED.typed), channel);
  check(
    !refused.ok && refused.error === 'notInvited',
    'an uninvited number is refused with notInvited',
    refused,
  );

  const [company] = await sql`
    insert into public.companies (name)
    values ('Harness mobile sign-in') returning id, name`;
  companyId = company.id;
  await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${companyId}, ${e164(SELLER.typed)}, 'Ana Harness', 'seller')`;

  const { client, keys, values } = appClient();
  const seller = e164(SELLER.typed);

  // Without Twilio, Auth refuses the whatsapp channel (400 validation_failed).
  const whatsapp = await sendCode(client, seller, 'whatsapp');
  check(
    !whatsapp.ok && whatsapp.error === 'unknown',
    'the whatsapp channel is refused on the local stack (no provider)',
    whatsapp,
  );

  // The app's first send: WhatsApp, which fails here, then SMS once (S2).
  const sent = await sendFirstCode(client, seller, 'whatsapp');
  check(
    sent.ok && sent.channel === 'sms',
    'a failed WhatsApp send falls back to SMS and the code is sent',
    sent,
  );

  const again = await sendCode(client, seller, channel);
  check(
    !again.ok && again.error === 'rateLimited',
    'a second code within 60 s is rateLimited',
    again,
  );

  const wrong = await verifyCode(client, seller, '000000');
  check(
    !wrong.ok && wrong.error === 'invalidCode',
    'a wrong code is invalidCode',
    wrong,
  );

  const verified = await verifyCode(client, seller, SELLER.code);
  check(verified.ok, 'the test code signs the user in', verified);
  const { data: session } = await client.auth.getSession();
  check(
    session.session?.user.phone === seller.slice(1),
    'the session belongs to the invited phone',
  );
  const storedKey = [...values.data.keys()][0] ?? '';
  const stored = values.data.get(storedKey) ?? '';
  check(
    values.data.size === 1 &&
      keys.data.has(storedKey) &&
      stored !== '' &&
      !stored.includes(session.session?.access_token ?? '\u0000'),
    'the session is stored encrypted, with its key in the key store',
  );

  const first = await resolveMember(client);
  check(
    first.kind === 'member' &&
      first.member.companyId === companyId &&
      first.member.companyName === company.name &&
      first.member.role === 'seller' &&
      first.member.displayName === 'Ana Harness' &&
      first.member.userId === session.session?.user.id,
    'claim_invitation gives the seller membership with the company name',
    first,
  );
  const second = await resolveMember(client);
  check(
    second.kind === 'member' &&
      first.kind === 'member' &&
      second.member.id === first.member.id,
    'resolving again returns the same membership',
    second,
  );
  const [count] = await sql`
    select count(*)::int as n from public.memberships
    where user_id = ${session.session?.user.id ?? null}`;
  check(count.n === 1, 'the user has exactly one membership');

  const out = await signOut(client);
  const { data: after } = await client.auth.getSession();
  check(
    out.ok &&
      after.session === null &&
      values.data.size === 0 &&
      keys.data.size === 0,
    'sign-out clears the session and both stores',
    out,
  );

  // S4: a removed seller signs in again and sees no access.
  await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${companyId}, ${e164(REMOVED.typed)}, 'Beto Harness', 'seller')`;
  const { client: removed } = appClient();
  const removedPhone = e164(REMOVED.typed);
  check(
    (await sendCode(removed, removedPhone, channel)).ok &&
      (await verifyCode(removed, removedPhone, REMOVED.code)).ok,
    'a second invited seller signs in',
  );
  const before = await resolveMember(removed);
  check(before.kind === 'member', 'the second seller is a member', before);
  await sql`
    update public.memberships set status = 'removed'
    where company_id = ${companyId} and phone_e164 = ${removedPhone}`;
  const gone = await resolveMember(removed);
  check(
    gone.kind === 'no-membership',
    'after removal the same session resolves to no-membership',
    gone,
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
