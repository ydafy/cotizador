// The owner's team against this worktree's local stack, through the same
// functions the team screen calls (odd/tasks/companies-roles-invitations.md,
// T5: S6, with S4 and S7 as the app sees them). The owner lists, invites
// (and a duplicate is refused), revokes, a seller claims and appears, the
// owner removes the seller and the seller loses access. A seller session can
// neither invite, revoke nor remove. Run from apps/mobile with
// `bun run verify:team`; needs the stack's database, auth and rest services.
// It creates its company and owner invitation as `postgres` and deletes them,
// the memberships, the invitations and the auth users in the end, whether the
// flow held or not.
import { SQL } from 'bun';
import { z } from 'zod';

import {
  resolveMember,
  sendCode,
  verifyCode,
} from '../src/features/auth/lib/auth-api';
import {
  invite,
  loadTeam,
  removeSeller,
  revokeInvitation,
} from '../src/features/team/lib/team-api';
import {
  canRemove,
  canRevoke,
  invitationDisplayStatus,
} from '../src/features/team/logic/team-rules';
import { parsePhone } from '../src/shared/phone';
import { createAppClient } from '../src/shared/supabase/create-app-client';
import {
  createEncryptedStorage,
  type KeyValueStore,
} from '../src/shared/supabase/encrypted-storage';
import type { AppSupabaseClient } from '../src/shared/supabase/types';

// Test numbers with fixed codes (supabase/config.jsonc).
const OWNER = { typed: '55 0000 0003', code: '333333' };
const SELLER = { typed: '55 0000 0001', code: '111111' };
// Invited only, never signed in: no code is sent to them.
const REVOKED = '+525500000091';
const STALE = '+525500000092';
const OTHER_OWNER = '+525500000094';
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

// The app's client options, with in-memory stores in place of SecureStore and
// AsyncStorage (src/shared/supabase/client.ts).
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

async function signIn(
  client: AppSupabaseClient,
  user: { typed: string; code: string },
) {
  const phone = e164(user.typed);
  const sent = await sendCode(client, phone, 'sms');
  const verified = sent.ok ? await verifyCode(client, phone, user.code) : sent;
  if (!verified.ok) {
    throw new Error(`${user.typed} could not sign in: ${verified.error}`);
  }
  return resolveMember(client);
}

const testPhones = [e164(OWNER.typed), e164(SELLER.typed)];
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

  // The bootstrap script's part: the company and its owner invitation.
  const [company] = await sql`
    insert into public.companies (name)
    values ('Harness mobile team') returning id`;
  companyId = company.id;
  const company_id: string = company.id;
  await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${company_id}, ${e164(OWNER.typed)}, 'Olga Harness', 'owner')`;

  const owner = appClient();
  const ownerMember = await signIn(owner, OWNER);
  check(
    ownerMember.kind === 'member' && ownerMember.member.role === 'owner',
    'the owner signs in and claims the owner invitation',
    ownerMember,
  );
  if (ownerMember.kind !== 'member') {
    return;
  }
  const ownerUserId = ownerMember.member.userId;

  // Listing.
  const first = await loadTeam(owner, company_id);
  check(
    first.ok &&
      first.members.length === 1 &&
      first.members[0]?.userId === ownerUserId &&
      first.invitations.length === 1 &&
      first.invitations[0]?.status === 'accepted',
    'the owner lists themselves and their accepted invitation',
    first,
  );
  check(
    first.ok &&
      first.members.every((member) => !canRemove(member, ownerUserId)),
    'the owner is never offered to remove themselves',
  );

  // Inviting.
  const sellerPhone = e164(SELLER.typed);
  const invited = await invite(owner, {
    companyId: company_id,
    phoneE164: sellerPhone,
    displayName: 'Vera Harness',
  });
  check(
    invited.ok &&
      invited.invitation.status === 'pending' &&
      invited.invitation.role === 'seller' &&
      Math.abs(
        invited.invitation.expiresAt -
          invited.invitation.createdAt -
          7 * 24 * 60 * 60 * 1000,
      ) < 1000,
    'the owner invites a seller, pending for 7 days',
    invited,
  );
  const [stamped] = await sql`
    select invited_by from public.invitations
    where company_id = ${company_id} and phone_e164 = ${sellerPhone}`;
  check(
    stamped.invited_by === ownerUserId,
    'the invitation is stamped with the owner as inviter',
  );
  const duplicate = await invite(owner, {
    companyId: company_id,
    phoneE164: sellerPhone,
    displayName: 'Vera Otra',
  });
  check(
    !duplicate.ok && duplicate.error === 'duplicatePending',
    'a second invitation for a pending phone is duplicatePending',
    duplicate,
  );
  const self = await invite(owner, {
    companyId: company_id,
    phoneE164: e164(OWNER.typed),
    displayName: 'Olga Otra',
  });
  check(
    !self.ok && self.error === 'alreadyMember',
    'inviting an active member is alreadyMember',
    self,
  );

  // Revoking.
  const toRevoke = await invite(owner, {
    companyId: company_id,
    phoneE164: REVOKED,
    displayName: 'Rita Harness',
  });
  check(toRevoke.ok, 'the owner invites a second person', toRevoke);
  if (!toRevoke.ok) {
    return;
  }
  check(
    (await revokeInvitation(owner, toRevoke.invitation.id)).ok,
    'the owner revokes the pending invitation',
  );
  const again = await revokeInvitation(owner, toRevoke.invitation.id);
  check(
    !again.ok && again.error === 'changed',
    'revoking it again changes nothing and is changed',
    again,
  );
  const [revoked] = await sql`
    select status, revoked_by from public.invitations
    where id = ${toRevoke.invitation.id}`;
  check(
    revoked.status === 'revoked' && revoked.revoked_by === ownerUserId,
    'the revoked invitation is stamped with the owner',
  );

  // A company with an active owner gets no owner invitation for another
  // phone, even from the bootstrap script's role, so the owner never sees one
  // to revoke. supabase/tests/database/invitations.test.sql proves that the
  // revoke policy refuses one anyway (L10).
  const ownerInvite = await sql`
    insert into public.invitations (company_id, phone_e164, display_name, role)
    values (${company_id}, ${OTHER_OWNER}, 'Otto Harness', 'owner')
    returning id`.then(
    () => 'inserted',
    (error: unknown) =>
      error instanceof Error ? error.message : String(error),
  );
  const [ownerInvitations] = await sql`
    select count(*)::int as count from public.invitations
    where company_id = ${company_id} and phone_e164 = ${OTHER_OWNER}`;
  check(
    ownerInvite === 'company_has_owner' && ownerInvitations.count === 0,
    'a second owner invitation is refused: company_has_owner, and no row',
    ownerInvite,
  );

  // A pending invitation past expires_at shows as expired and cannot be
  // revoked; a new one for the same phone replaces nothing and is accepted.
  await sql`
    insert into public.invitations
      (company_id, phone_e164, display_name, role, invited_by, expires_at)
    values (${company_id}, ${STALE}, 'Sara Harness', 'seller', ${ownerUserId},
      now() - interval '1 day')`;
  const listed = await loadTeam(owner, company_id);
  const stale = listed.ok
    ? listed.invitations.find((row) => row.phoneE164 === STALE)
    : undefined;
  check(
    listed.ok &&
      stale?.status === 'pending' &&
      invitationDisplayStatus(stale, Date.now()) === 'expired' &&
      !canRevoke(stale, Date.now()),
    'a pending invitation past expires_at shows as expired, without revoke',
    stale,
  );
  if (stale) {
    const staleRevoke = await revokeInvitation(owner, stale.id);
    check(
      !staleRevoke.ok && staleRevoke.error === 'changed',
      'revoking an invitation past expires_at changes nothing',
      staleRevoke,
    );
  }
  const reinvited = await invite(owner, {
    companyId: company_id,
    phoneE164: STALE,
    displayName: 'Sara Harness',
  });
  check(
    reinvited.ok && reinvited.invitation.status === 'pending',
    'a phone whose invitation expired is invited again',
    reinvited,
  );

  // The seller claims and appears.
  const seller = appClient();
  const sellerMember = await signIn(seller, SELLER);
  check(
    sellerMember.kind === 'member' &&
      sellerMember.member.role === 'seller' &&
      sellerMember.member.companyId === company_id,
    'the invited seller signs in and claims the invitation',
    sellerMember,
  );
  if (sellerMember.kind !== 'member') {
    return;
  }
  const withSeller = await loadTeam(owner, company_id);
  const sellerRow = withSeller.ok
    ? withSeller.members.find((m) => m.userId === sellerMember.member.userId)
    : undefined;
  const ownerRow = withSeller.ok
    ? withSeller.members.find((m) => m.userId === ownerUserId)
    : undefined;
  check(
    withSeller.ok &&
      withSeller.members.length === 2 &&
      sellerRow !== undefined &&
      canRemove(sellerRow, ownerUserId) &&
      withSeller.invitations.some(
        (row) => row.phoneE164 === sellerPhone && row.status === 'accepted',
      ),
    'the owner sees the seller as a member and the invitation accepted',
    withSeller,
  );
  if (!sellerRow || !ownerRow) {
    return;
  }

  // A seller session cannot do the owner's actions.
  const sellerView = await loadTeam(seller, company_id);
  check(
    sellerView.ok &&
      sellerView.members.length === 1 &&
      sellerView.members[0]?.userId === sellerMember.member.userId &&
      sellerView.invitations.length === 0,
    "a seller lists only their own membership and none of the company's invitations",
    sellerView,
  );
  const sellerInvite = await invite(seller, {
    companyId: company_id,
    phoneE164: REVOKED,
    displayName: 'Rita Otra',
  });
  check(
    !sellerInvite.ok && sellerInvite.error === 'notAllowed',
    'a seller cannot invite (notAllowed)',
    sellerInvite,
  );
  if (reinvited.ok) {
    const sellerRevoke = await revokeInvitation(
      seller,
      reinvited.invitation.id,
    );
    const [still] = await sql`
      select status from public.invitations where id = ${reinvited.invitation.id}`;
    check(
      !sellerRevoke.ok &&
        sellerRevoke.error === 'changed' &&
        still.status === 'pending',
      'a seller cannot revoke: nothing changes and the invitation stays pending',
      sellerRevoke,
    );
  }
  for (const target of [ownerRow, sellerRow]) {
    const sellerRemove = await removeSeller(seller, target.id);
    const [row] = await sql`
      select status from public.memberships where id = ${target.id}`;
    check(
      !sellerRemove.ok &&
        sellerRemove.error === 'changed' &&
        row.status === 'active',
      `a seller cannot remove ${target === ownerRow ? 'the owner' : 'themselves'}`,
      sellerRemove,
    );
  }

  // The owner cannot remove themselves, and removes the seller.
  const removeSelf = await removeSeller(owner, ownerRow.id);
  check(
    !removeSelf.ok && removeSelf.error === 'changed',
    'the owner cannot remove themselves',
    removeSelf,
  );
  check(
    (await removeSeller(owner, sellerRow.id)).ok,
    'the owner removes the seller',
  );
  const removeAgain = await removeSeller(owner, sellerRow.id);
  check(
    !removeAgain.ok && removeAgain.error === 'changed',
    'removing the seller again changes nothing',
    removeAgain,
  );
  const [removed] = await sql`
    select status, removed_by from public.memberships where id = ${sellerRow.id}`;
  check(
    removed.status === 'removed' && removed.removed_by === ownerUserId,
    'the removal is kept, stamped with the owner',
  );
  const afterRemoval = await loadTeam(owner, company_id);
  check(
    afterRemoval.ok &&
      afterRemoval.members.length === 1 &&
      afterRemoval.members[0]?.userId === ownerUserId,
    'the removed seller is no longer listed',
    afterRemoval,
  );

  // The removed seller loses access on the next request, same session (S4).
  const gone = await resolveMember(seller);
  check(
    gone.kind === 'no-membership',
    'the removed seller resolves to no-membership',
    gone,
  );
  const { data: companies } = await seller.from('companies').select('id');
  check(
    Array.isArray(companies) && companies.length === 0,
    'the removed seller reads no company',
    companies,
  );
  const lateInvite = await invite(seller, {
    companyId: company_id,
    phoneE164: REVOKED,
    displayName: 'Rita Otra',
  });
  check(
    !lateInvite.ok && lateInvite.error === 'notAllowed',
    'the removed seller cannot invite',
    lateInvite,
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
