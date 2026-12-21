// The rows of the admin sign-in e2e, on the local stack only, as `postgres`
// (playwright.auth.config.ts). Playwright runs under Node, so global-setup.ts
// starts this file with Bun for its SQL client:
//   E2E_DB_URL=... bun e2e/admin-auth/seed.ts seed    prints {"companyId": "..."}
//   E2E_DB_URL=... E2E_COMPANY_ID=... bun e2e/admin-auth/seed.ts clean
// `seed` creates one company with an invitation per account, as
// scripts/dev/mobile-e2e.ts does, and refuses to start when a number of the
// run already has an account or a pending invitation, instead of deleting rows
// it did not create. `clean` deletes the company's memberships, invitations
// and the company, and the auth users of the run's numbers, which did not
// exist before `seed`. Every delete runs even when an earlier one fails.
import { SQL } from 'bun';

import { COMPANY, INVITED, PHONES } from './accounts';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const localDbUrl = (): string => {
  const url = process.env.E2E_DB_URL ?? '';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    // An empty or broken URL is refused below.
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error('E2E_DB_URL is not a local database; nothing was run.');
  }
  return url;
};

async function seed(sql: SQL): Promise<string> {
  for (const phone of PHONES) {
    // Auth stores the phone without its leading plus.
    const [users] = await sql`
      select count(*)::int as n from auth.users where phone = ${phone.slice(1)}`;
    const [pending] = await sql`
      select count(*)::int as n from public.invitations
      where phone_e164 = ${phone} and status = 'pending'`;
    if (users.n !== 0 || pending.n !== 0) {
      throw new Error(
        `An auth user or pending invitation for ${phone} exists on the local stack. Another e2e run or harness may be using it: wait for it, or remove the rows first.`,
      );
    }
  }
  const [company] = await sql`
    insert into public.companies (name) values (${COMPANY}) returning id`;
  const companyId: string = company.id;
  try {
    for (const { e164, name, role } of INVITED) {
      await sql`
        insert into public.invitations (company_id, phone_e164, display_name, role)
        values (${companyId}, ${e164}, ${name}, ${role})`;
    }
  } catch (error) {
    await clean(sql, companyId);
    throw error;
  }
  return companyId;
}

async function clean(sql: SQL, companyId: string): Promise<void> {
  const deletes = [
    () => sql`delete from public.memberships where company_id = ${companyId}`,
    () => sql`delete from public.invitations where company_id = ${companyId}`,
    ...PHONES.map(
      (phone) => () =>
        sql`delete from auth.users where phone = ${phone.slice(1)}`,
    ),
    () => sql`delete from public.companies where id = ${companyId}`,
  ];
  const errors: unknown[] = [];
  for (const run of deletes) {
    try {
      await run();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) throw errors[0];
}

if (import.meta.main) {
  const [command] = process.argv.slice(2);
  const sql = new SQL(localDbUrl());
  let exitCode = 0;
  try {
    if (command === 'seed') {
      process.stdout.write(
        `${JSON.stringify({ companyId: await seed(sql) })}\n`,
      );
    } else if (command === 'clean') {
      const companyId = process.env.E2E_COMPANY_ID ?? '';
      if (!/^[0-9a-f-]{36}$/.test(companyId)) {
        throw new Error('E2E_COMPANY_ID is not a company id; nothing was run.');
      }
      await clean(sql, companyId);
    } else {
      throw new Error('usage: bun e2e/admin-auth/seed.ts seed|clean');
    }
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    exitCode = 1;
  } finally {
    await sql.close();
  }
  process.exit(exitCode);
}
